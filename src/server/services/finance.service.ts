import { prisma, toNum } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import {
  calculateProductRecipeCost,
  computeFinancialDre,
  computeAbcCurve,
  comparePeriods,
  roundMoney,
} from "../../lib/domain/index.ts";
import { getCourierSettlements } from "./delivery.service.ts";
import { getOrCreateSettings, serializeCashSession, serializeFinancialEntry } from "./serializers.ts";

export async function getCashStatus() {
  await ensureSeeded();
  const [openSession, history] = await Promise.all([
    prisma.cashRegisterSession.findFirst({
      where: { status: "ABERTO" },
      include: { movements: { orderBy: { createdAt: "desc" } } },
      orderBy: { openedAt: "desc" },
    }),
    prisma.cashRegisterSession.findMany({
      include: { movements: { orderBy: { createdAt: "desc" }, take: 30 } },
      orderBy: { openedAt: "desc" },
      take: 15,
    }),
  ]);
  return {
    openSession: openSession ? serializeCashSession(openSession) : null,
    sessions: history.map(serializeCashSession),
  };
}

export async function performCashAction(
  params: {
    action: "OPEN" | "CLOSE" | "MOVEMENT";
    openingAmount?: number;
    closingAmount?: number;
    notes?: string;
    movementType?: "SANGRIA" | "SUPRIMENTO";
    amount?: number;
    description?: string;
  },
  actorName: string,
) {
  return prisma.$transaction(async (tx) => {
    if (params.action === "OPEN") {
      const existing = await tx.cashRegisterSession.findFirst({ where: { status: "ABERTO" } });
      if (existing) throw new Error("Já existe um turno de caixa aberto.");
      const opening = roundMoney(params.openingAmount ?? 0);
      const created = await tx.cashRegisterSession.create({
        data: {
          openedBy: actorName,
          openingAmount: opening,
          expectedAmount: opening,
          status: "ABERTO",
        },
        include: { movements: true },
      });
      return serializeCashSession(created);
    }

    const open = await tx.cashRegisterSession.findFirst({
      where: { status: "ABERTO" },
      orderBy: { openedAt: "desc" },
    });
    if (!open) throw new Error("Nenhum caixa aberto no momento.");

    if (params.action === "MOVEMENT") {
      if (!params.movementType || !params.amount || params.amount <= 0) {
        throw new Error("Informe tipo e valor da movimentação.");
      }
      const amt = roundMoney(params.amount);
      await tx.cashMovement.create({
        data: {
          sessionId: open.id,
          type: params.movementType,
          paymentMethod: "DINHEIRO",
          amount: amt,
          description: params.description?.trim() || params.movementType,
          actorName,
        },
      });
      const nextExpected =
        params.movementType === "SUPRIMENTO"
          ? roundMoney(toNum(open.expectedAmount) + amt)
          : Math.max(0, roundMoney(toNum(open.expectedAmount) - amt));
      const updated = await tx.cashRegisterSession.update({
        where: { id: open.id },
        data: { expectedAmount: nextExpected },
        include: { movements: { orderBy: { createdAt: "desc" } } },
      });
      return serializeCashSession(updated);
    }

    // Blind close
    const closing = roundMoney(params.closingAmount ?? toNum(open.expectedAmount));
    const diff = roundMoney(closing - toNum(open.expectedAmount));
    const closed = await tx.cashRegisterSession.update({
      where: { id: open.id },
      data: {
        status: "FECHADO",
        closedBy: actorName,
        closingAmount: closing,
        difference: diff,
        notes: params.notes?.trim() || null,
        closedAt: new Date(),
      },
      include: { movements: { orderBy: { createdAt: "desc" } } },
    });
    return serializeCashSession(closed);
  });
}

export async function getFinanceOverview() {
  await ensureSeeded();
  const lossSince = new Date(Date.now() - 30 * 86400000);
  const [settings, orders, products, cakes, entries, courierSettlements, lossRows] = await Promise.all([
    getOrCreateSettings(),
    prisma.order.findMany({
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.product.findMany({
      include: { recipeItems: { include: { ingredient: true } } },
    }),
    prisma.cakeCustomOrder.findMany(),
    prisma.financialEntry.findMany({
      orderBy: [{ dueDate: "asc" }, { id: "desc" }],
      take: 150,
    }),
    getCourierSettlements(),
    prisma.stockMovement.findMany({
      where: { type: "PERDA", createdAt: { gte: lossSince } },
      include: { ingredient: { select: { name: true, costPerUnit: true } }, product: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const productCostById = new Map<number, number>();
  for (const p of products) {
    const cost = calculateProductRecipeCost(
      p.recipeItems.map((r) => ({
        qtyRequired: toNum(r.qtyRequired),
        costPerUnit: toNum(r.ingredient.costPerUnit),
      })),
    );
    productCostById.set(p.id, cost);
  }

  const dre = computeFinancialDre({
    orders: orders.map((o) => ({
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      splitPaymentsJson: o.splitPaymentsJson,
      subtotal: toNum(o.subtotal),
      discount: toNum(o.discount),
      serviceFee: toNum(o.serviceFee),
      deliveryFee: toNum(o.deliveryFee),
      total: toNum(o.total),
      courierFee: toNum(o.courierFee),
      courierPaid: o.courierPaid,
      courierId: o.courierId,
      items: o.items.map((i) => ({
        productId: i.productId,
        qty: toNum(i.qty),
        totalPrice: toNum(i.totalPrice),
      })),
    })),
    productCostById,
    cakeOrders: cakes.map((c) => ({
      totalPrice: toNum(c.totalPrice),
      depositPaid: toNum(c.depositPaid),
      status: c.status,
    })),
    entries: entries.map((e) => ({
      type: e.type,
      amount: toNum(e.amount),
      status: e.status,
    })),
    creditCardFeeRate: toNum(settings.creditCardFeePct, 3.2) / 100,
    debitCardFeeRate: toNum(settings.debitCardFeePct, 1.6) / 100,
  });

  const menuEngineering = products
    .map((p) => {
      const price = toNum(p.price);
      const cost = productCostById.get(p.id) ?? 0;
      const margin = price > 0 ? roundMoney(((price - cost) / price) * 100) : 0;
      return {
        id: p.id,
        name: p.name,
        price,
        cost,
        marginPct: margin,
      };
    })
    .sort((a, b) => b.marginPct - a.marginPct);

  // ---- Curva ABC (últimos 30 dias, pedidos não cancelados) ----
  const nameById = new Map(products.map((p) => [p.id, p.name] as const));
  const now = Date.now();
  const DAY = 86400000;
  const abcAcc = new Map<number, { qty: number; revenue: number }>();
  const revenueIn = (fromDays: number, toDays: number) =>
    orders
      .filter((o) => o.status !== "CANCELADO" && now - o.createdAt.getTime() >= fromDays * DAY && now - o.createdAt.getTime() < toDays * DAY)
      .reduce((s, o) => s + toNum(o.total), 0);
  for (const o of orders) {
    if (o.status === "CANCELADO" || now - o.createdAt.getTime() > 30 * DAY) continue;
    for (const it of o.items) {
      if (it.productId === null) continue;
      const cur = abcAcc.get(it.productId) ?? { qty: 0, revenue: 0 };
      cur.qty += toNum(it.qty);
      cur.revenue += toNum(it.totalPrice);
      abcAcc.set(it.productId, cur);
    }
  }
  const abc = computeAbcCurve(
    [...abcAcc.entries()].map(([id, v]) => ({
      id,
      name: nameById.get(id) ?? `Produto #${id}`,
      qty: v.qty,
      revenue: v.revenue,
      cost: productCostById.get(id) ?? 0,
    })),
  );
  const comparison = {
    week: comparePeriods(revenueIn(0, 7), revenueIn(7, 14)),
    month: comparePeriods(revenueIn(0, 30), revenueIn(30, 60)),
  };
  const losses = lossRows.map((m) => {
    const qty = Math.abs(toNum(m.qtyDelta));
    const unit = m.unitCost ? toNum(m.unitCost) : m.ingredient ? toNum(m.ingredient.costPerUnit) : (m.productId !== null ? productCostById.get(m.productId) ?? 0 : 0);
    return {
      id: m.id,
      name: m.ingredient?.name ?? m.product?.name ?? "—",
      qty,
      cost: roundMoney(qty * unit),
      reason: m.reason,
      createdAt: m.createdAt.toISOString(),
    };
  });
  const lossesTotal = roundMoney(losses.reduce((s, l) => s + l.cost, 0));

  return {
    dre,
    abc,
    comparison,
    losses,
    lossesTotal,
    entries: entries.map(serializeFinancialEntry),
    courierSettlements,
    menuEngineering,
  };
}
