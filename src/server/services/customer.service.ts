import { prisma } from "../db/prisma.ts";
import { ensureSeeded } from "../db/seed.ts";
import { normalizePhone } from "../../lib/domain/validation.ts";
import {
  serializeCakeOrder,
  serializeCoupon,
  serializeCustomer,
  serializeCustomerAddress,
  serializeOrder,
  serializeReservation,
  serializeReview,
} from "./serializers.ts";

export async function getCustomerPortalData(customerId: number) {
  await ensureSeeded();
  const customer = await prisma.customerProfile.findUnique({
    where: { id: customerId },
    include: { addresses: { orderBy: [{ isDefault: "desc" }, { id: "desc" }] } },
  });
  if (!customer) return null;

  const [orders, reservations, cakes] = await Promise.all([
    prisma.order.findMany({
      where: { customerId: customer.id },
      include: { items: true, events: true, review: true },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.tableReservation.findMany({
      where: { customerPhoneNormalized: customer.phoneNormalized },
      include: { table: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    prisma.cakeCustomOrder.findMany({
      where: { customerPhoneNormalized: customer.phoneNormalized },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  return {
    customer: serializeCustomer(customer),
    orders: orders.map(serializeOrder),
    reservations: reservations.map(serializeReservation),
    cakes: cakes.map(serializeCakeOrder),
  };
}

export async function listCustomersAdmin() {
  await ensureSeeded();
  const rows = await prisma.customerProfile.findMany({
    include: { addresses: true },
    orderBy: { totalSpent: "desc" },
  });
  return rows.map(serializeCustomer);
}

export async function upsertCustomerAddress(
  customerId: number,
  data: {
    label: string;
    zipCode?: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    reference?: string;
    zoneId?: number | null;
    isDefault?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.customerAddress.updateMany({
        where: { customerId },
        data: { isDefault: false },
      });
    }
    const created = await tx.customerAddress.create({
      data: {
        customerId,
        label: data.label.trim(),
        zipCode: data.zipCode?.trim() || null,
        street: data.street.trim(),
        number: data.number.trim(),
        complement: data.complement?.trim() || null,
        neighborhood: data.neighborhood.trim(),
        reference: data.reference?.trim() || null,
        zoneId: data.zoneId ?? null,
        isDefault: Boolean(data.isDefault),
      },
    });
    return serializeCustomerAddress(created);
  });
}

export async function listCouponsAdmin() {
  await ensureSeeded();
  const rows = await prisma.promoCoupon.findMany({
    orderBy: [{ isActive: "desc" }, { code: "asc" }],
  });
  return rows.map(serializeCoupon);
}

export async function listReviewsAdmin() {
  await ensureSeeded();
  const rows = await prisma.orderReview.findMany({
    include: { order: { select: { code: true, channel: true } } },
    orderBy: { createdAt: "desc" },
    take: 60,
  });
  return rows.map(serializeReview);
}

export async function findCustomerByPhone(phone: string) {
  const normalized = normalizePhone(phone);
  if (normalized.length < 8) return null;
  return prisma.customerProfile.findUnique({
    where: { phoneNormalized: normalized },
    include: { addresses: true },
  });
}
