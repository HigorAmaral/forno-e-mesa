import { prisma } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import { generateOpaqueToken, safeEqualString } from "../auth/crypto.ts";
import { eventBus } from "../events/bus.ts";
import { normalizePhone } from "../../lib/domain/validation.ts";
import { serializeReservation, serializeTable } from "./serializers.ts";

export async function listTablesWithActiveOrders() {
  await ensureSeeded();
  const rows = await prisma.diningTable.findMany({
    orderBy: { number: "asc" },
    include: {
      orders: {
        where: {
          status: { not: "CANCELADO" },
          paymentStatus: { not: "PAGO" },
        },
        include: {
          items: { orderBy: { id: "asc" } },
          events: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  return rows.map(serializeTable);
}

export async function getTableByNumberPublic(tableNumber: number, token: string) {
  await ensureSeeded();
  const table = await prisma.diningTable.findUnique({
    where: { number: tableNumber },
    include: {
      orders: {
        where: {
          status: { not: "CANCELADO" },
          paymentStatus: { not: "PAGO" },
        },
        include: {
          items: { orderBy: { id: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!table || !safeEqualString(table.qrToken, token)) return null;
  return serializeTable(table);
}

export async function updateTableAction(params: {
  tableNumber: number;
  status?: string;
  action?: "CALL_WAITER" | "DISMISS_WAITER" | "REQUEST_BILL" | "DISMISS_BILL" | "ROTATE_QR";
}) {
  const table = await prisma.diningTable.findUnique({ where: { number: params.tableNumber } });
  if (!table) throw new Error("Mesa não encontrada.");

  const data: Record<string, unknown> = {};
  if (params.status) data.status = params.status;
  if (params.action === "CALL_WAITER") data.waiterCalledAt = new Date();
  if (params.action === "DISMISS_WAITER") data.waiterCalledAt = null;
  if (params.action === "REQUEST_BILL") {
    data.billRequestedAt = new Date();
    data.status = "CONTA";
  }
  if (params.action === "DISMISS_BILL") data.billRequestedAt = null;
  if (params.action === "ROTATE_QR") {
    data.qrToken = `mesa-${String(table.number).padStart(2, "0")}-${generateOpaqueToken(6)}`;
  }

  const updated = await prisma.diningTable.update({
    where: { id: table.id },
    data,
    include: {
      orders: {
        where: { status: { not: "CANCELADO" }, paymentStatus: { not: "PAGO" } },
        include: { items: true },
      },
    },
  });

  eventBus.publish({
    type: "table.updated",
    tableNumber: updated.number,
    summary:
      params.action === "CALL_WAITER"
        ? `${updated.name} chamou o garçom`
        : params.action === "REQUEST_BILL"
          ? `${updated.name} pediu a conta`
          : undefined,
  });

  return serializeTable(updated);
}

export async function listReservations() {
  await ensureSeeded();
  const rows = await prisma.tableReservation.findMany({
    include: { table: { select: { name: true } } },
    orderBy: [{ reservedFor: "asc" }, { id: "desc" }],
    take: 60,
  });
  return rows.map(serializeReservation);
}

export async function createReservation(data: {
  tableId?: number | null;
  customerName: string;
  customerPhone: string;
  partySize: number;
  reservedFor: string;
  notes?: string;
  status?: string;
}) {
  await ensureSeeded();
  const last = await prisma.tableReservation.findFirst({ orderBy: { id: "desc" }, select: { id: true } });
  const code = `RES-${String((last?.id ?? 0) + 1).padStart(4, "0")}`;

  const row = await prisma.tableReservation.create({
    data: {
      code,
      tableId: data.tableId ?? null,
      customerName: data.customerName.trim(),
      customerPhone: data.customerPhone.trim(),
      customerPhoneNormalized: normalizePhone(data.customerPhone),
      partySize: data.partySize,
      reservedFor: data.reservedFor.trim(),
      status: data.status ?? "PENDENTE",
      notes: data.notes?.trim() || null,
    },
    include: { table: { select: { name: true } } },
  });

  eventBus.publish({
    type: "reservation.created",
    summary: `Nova reserva ${row.code} — ${row.customerName} (${row.partySize} pessoas)`,
  });

  return serializeReservation(row);
}
