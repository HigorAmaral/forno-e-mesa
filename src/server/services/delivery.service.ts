import { prisma, toNum } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import { roundMoney } from "../../lib/domain/money.ts";
import type { CourierSettlementSummary } from "../../lib/types.ts";
import { serializeCourier, serializeDeliveryZone } from "./serializers.ts";

export async function listDeliveryZones() {
  await ensureSeeded();
  const rows = await prisma.deliveryZone.findMany({
    orderBy: [{ isActive: "desc" }, { fee: "asc" }],
  });
  return rows.map(serializeDeliveryZone);
}

export async function listCouriers() {
  await ensureSeeded();
  const rows = await prisma.courier.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  return rows.map(serializeCourier);
}

export async function getCourierSettlements(): Promise<CourierSettlementSummary[]> {
  await ensureSeeded();
  const [couriers, orders] = await Promise.all([
    prisma.courier.findMany({ orderBy: { name: "asc" } }),
    prisma.order.findMany({
      where: {
        courierId: { not: null },
        status: { not: "CANCELADO" },
      },
      select: { id: true, courierId: true, courierFee: true, courierPaid: true },
    }),
  ]);

  return couriers.map((c) => {
    const mine = orders.filter((o) => o.courierId === c.id);
    const pending = mine.filter((o) => !o.courierPaid);
    const paid = mine.filter((o) => o.courierPaid);
    return {
      courierId: c.id,
      courierName: c.name,
      phone: c.phone,
      vehicle: c.vehicle,
      pendingOrdersCount: pending.length,
      pendingTotal: roundMoney(pending.reduce((s, o) => s + toNum(o.courierFee), 0)),
      paidTotal: roundMoney(paid.reduce((s, o) => s + toNum(o.courierFee), 0)),
      orderIds: pending.map((o) => o.id),
    };
  });
}

export async function settleCourierOrders(courierId: number, actorName: string) {
  return prisma.$transaction(async (tx) => {
    const courier = await tx.courier.findUnique({ where: { id: courierId } });
    if (!courier) throw new Error("Entregador não encontrado.");

    const pending = await tx.order.findMany({
      where: { courierId, courierPaid: false, status: { not: "CANCELADO" } },
    });
    if (pending.length === 0) {
      throw new Error("Não há repasses pendentes para este entregador.");
    }

    const total = roundMoney(pending.reduce((s, o) => s + toNum(o.courierFee), 0));

    await tx.order.updateMany({
      where: { id: { in: pending.map((o) => o.id) } },
      data: { courierPaid: true },
    });

    if (total > 0) {
      await tx.financialEntry.create({
        data: {
          type: "DESPESA",
          category: "ENTREGADORES",
          description: `Acerto de entregas — ${courier.name} (${pending.length} corrida(s))`,
          counterparty: courier.name,
          amount: total,
          dueDate: new Date().toISOString().slice(0, 10),
          status: "PAGO",
          paymentMethod: "PIX",
          paidAt: new Date(),
          notes: `Acerto registrado por ${actorName}`,
        },
      });
    }

    return { courierName: courier.name, count: pending.length, total };
  });
}
