import { prisma, toNum } from "../db/prisma.ts";
import { verifySecret } from "../auth/crypto.ts";
import { ensureSeeded } from "../db/seed.ts";
import { computeSalesByHour, roundMoney } from "../../lib/domain/index.ts";
import type { DashboardSnapshotDto } from "../../lib/types.ts";
import {
  getOrCreateSettings,
  serializeIngredient,
  serializeOrder,
  serializeShiftNote,
  serializeStaffUser,
  serializeStoreSettings,
} from "./serializers.ts";

export async function getDashboardSnapshot(): Promise<DashboardSnapshotDto> {
  await ensureSeeded();

  const [
    settingsRow,
    orders,
    tables,
    ingredients,
    products,
    cakes,
    reviews,
    notes,
  ] = await Promise.all([
    getOrCreateSettings(),
    prisma.order.findMany({
      include: {
        table: { select: { number: true, name: true } },
        items: true,
        events: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.diningTable.findMany({ orderBy: { number: "asc" } }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
    prisma.product.findMany({ where: { trackStock: true } }),
    prisma.cakeCustomOrder.findMany({ where: { status: { notIn: ["ENTREGUE", "CANCELADA"] } } }),
    prisma.orderReview.aggregate({ _avg: { rating: true }, _count: { id: true } }),
    prisma.shiftNote.findMany({ orderBy: [{ isDone: "asc" }, { createdAt: "desc" }], take: 20 }),
  ]);

  const validOrders = orders.filter((o) => o.status !== "CANCELADO");
  const paidOrders = validOrders.filter((o) => o.paymentStatus === "PAGO");
  const activeOrders = validOrders.filter(
    (o) =>
      o.status === "AGUARDANDO_CONFIRMACAO" ||
      o.status === "ABERTO" ||
      o.status === "EM_PREPARO" ||
      o.status === "PRONTO" ||
      (o.deliveryStatus && !["ENTREGUE", "CANCELADO"].includes(o.deliveryStatus)),
  );
  const awaitingOrders = validOrders.filter((o) => o.status === "AGUARDANDO_CONFIRMACAO");
  const activeDeliveriesCount = validOrders.filter(
    (o) =>
      (o.channel === "DELIVERY" || o.channel === "RETIRADA") &&
      o.deliveryStatus &&
      !["ENTREGUE", "CANCELADO"].includes(o.deliveryStatus),
  ).length;

  const revenueToday = roundMoney(paidOrders.reduce((s, o) => s + toNum(o.total), 0));
  const avgTicket = paidOrders.length > 0 ? roundMoney(revenueToday / paidOrders.length) : 0;

  const occupiedTables = tables.filter((t) => t.status === "OCUPADA" || t.status === "CONTA").length;
  const waiterTables = tables
    .filter((t) => Boolean(t.waiterCalledAt) || Boolean(t.billRequestedAt))
    .map((t) => ({
      id: t.id,
      number: t.number,
      name: t.name,
      waiterCalledAt: t.waiterCalledAt?.toISOString() ?? null,
      billRequestedAt: t.billRequestedAt?.toISOString() ?? null,
    }));

  const kdsPendingCount = activeOrders.reduce(
    (sum, o) =>
      sum + o.items.filter((i) => i.itemStatus === "PENDENTE" || i.itemStatus === "PREPARANDO").length,
    0,
  );

  const lowIngredients = ingredients
    .filter((i) => toNum(i.currentQty) <= toNum(i.minQty))
    .map(serializeIngredient);

  const lowProducts = products
    .filter((p) => toNum(p.stockQty) <= toNum(p.minStockQty))
    .map((p) => ({
      id: p.id,
      name: p.name,
      stockQty: toNum(p.stockQty),
      minStockQty: toNum(p.minStockQty),
      unit: p.unit,
    }));

  const salesByHour = computeSalesByHour(
    orders.map((o) => ({
      status: o.status,
      paymentStatus: o.paymentStatus,
      total: toNum(o.total),
      paidAt: o.paidAt,
      createdAt: o.createdAt,
    })),
  );

  const channelMap = new Map<string, { count: number; total: number }>();
  const paymentMap = new Map<string, { count: number; total: number }>();
  const productMap = new Map<string, { qty: number; revenue: number }>();

  for (const o of paidOrders) {
    const ch = channelMap.get(o.channel) ?? { count: 0, total: 0 };
    ch.count += 1;
    ch.total = roundMoney(ch.total + toNum(o.total));
    channelMap.set(o.channel, ch);

    const pm = o.paymentMethod ?? "OUTROS";
    const pmEntry = paymentMap.get(pm) ?? { count: 0, total: 0 };
    pmEntry.count += 1;
    pmEntry.total = roundMoney(pmEntry.total + toNum(o.total));
    paymentMap.set(pm, pmEntry);

    for (const it of o.items) {
      if (it.itemStatus === "CANCELADO") continue;
      const prev = productMap.get(it.productName) ?? { qty: 0, revenue: 0 };
      prev.qty = roundMoney(prev.qty + toNum(it.qty));
      prev.revenue = roundMoney(prev.revenue + toNum(it.totalPrice));
      productMap.set(it.productName, prev);
    }
  }

  const topProducts = [...productMap.entries()]
    .map(([name, val]) => ({ name, qty: val.qty, revenue: val.revenue }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  return {
    storeSettings: serializeStoreSettings(settingsRow),
    metrics: {
      revenueToday,
      paidCount: paidOrders.length,
      avgTicket,
      activeOrdersCount: activeOrders.length,
      awaitingConfirmCount: awaitingOrders.length,
      activeDeliveriesCount,
      occupiedTables,
      totalTables: tables.length,
      waiterCallsCount: tables.filter((t) => Boolean(t.waiterCalledAt)).length,
      billRequestsCount: tables.filter((t) => Boolean(t.billRequestedAt)).length,
      kdsPendingCount,
      lowStockCount: lowIngredients.length + lowProducts.length,
      activeCakeOrders: cakes.length,
      averageRating: reviews._avg.rating ? Number(reviews._avg.rating.toFixed(1)) : 5,
      reviewsCount: reviews._count.id,
    },
    salesByHour,
    channelBreakdown: [...channelMap.entries()].map(([channel, v]) => ({ channel, ...v })),
    paymentBreakdown: [...paymentMap.entries()].map(([method, v]) => ({ method, ...v })),
    topProducts,
    lowIngredients,
    lowProducts,
    shiftNotes: notes.map(serializeShiftNote),
    awaitingOrders: awaitingOrders.map(serializeOrder),
    waiterTables,
  };
}

export async function listStaffUsersAdmin() {
  await ensureSeeded();
  const rows = await prisma.staffUser.findMany({
    orderBy: [{ isActive: "desc" }, { id: "asc" }],
  });
  return rows.map(serializeStaffUser);
}

export async function listAuditLogsAdmin() {
  await ensureSeeded();
  const rows = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

const DEFAULT_SEED_PASSWORDS = ["forno2026", "caixa2026", "garcom2026", "cozinha2026", "123456"];
const DEFAULT_SEED_PINS = ["1010", "2020", "3030", "2026", "1234"];

export async function detectDefaultStaffCredentials(): Promise<
  Array<{ id: number; name: string; role: string; defaultPassword: boolean; defaultPin: boolean }>
> {
  await ensureSeeded();
  const users = await prisma.staffUser.findMany({
    where: { isActive: true },
    select: { id: true, name: true, role: true, passwordHash: true, pinHash: true },
    orderBy: { id: "asc" },
  });
  const warnings: Array<{ id: number; name: string; role: string; defaultPassword: boolean; defaultPin: boolean }> = [];
  for (const u of users) {
    const defaultPassword = DEFAULT_SEED_PASSWORDS.some((p) => verifySecret(p, u.passwordHash));
    const defaultPin = u.pinHash ? DEFAULT_SEED_PINS.some((p) => verifySecret(p, u.pinHash)) : false;
    if (defaultPassword || defaultPin) {
      warnings.push({ id: u.id, name: u.name, role: u.role, defaultPassword, defaultPin });
    }
  }
  return warnings;
}
