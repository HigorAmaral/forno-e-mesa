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

export async function listCustomerAddresses(customerId: number) {
  const rows = await prisma.customerAddress.findMany({
    where: { customerId },
    orderBy: [{ isDefault: "desc" }, { id: "desc" }],
  });
  return rows.map(serializeCustomerAddress);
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
    const existingCount = await tx.customerAddress.count({
      where: { customerId },
    });
    const shouldBeDefault = existingCount === 0 ? true : Boolean(data.isDefault);
    if (shouldBeDefault) {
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
        isDefault: shouldBeDefault,
      },
    });
    return serializeCustomerAddress(created);
  });
}

export async function setDefaultCustomerAddress(
  customerId: number,
  addressId: number,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.customerAddress.findFirst({
      where: { id: addressId, customerId },
      select: { id: true },
    });
    if (!existing) return null;

    await tx.customerAddress.updateMany({
      where: { customerId },
      data: { isDefault: false },
    });
    await tx.customerAddress.update({
      where: { id: addressId },
      data: { isDefault: true },
    });

    const rows = await tx.customerAddress.findMany({
      where: { customerId },
      orderBy: [{ isDefault: "desc" }, { id: "desc" }],
    });
    return rows.map(serializeCustomerAddress);
  });
}

export async function deleteCustomerAddress(
  customerId: number,
  addressId: number,
) {
  return prisma.$transaction(async (tx) => {
    await tx.customerAddress.deleteMany({
      where: { id: addressId, customerId },
    });

    const remaining = await tx.customerAddress.findMany({
      where: { customerId },
      orderBy: [{ isDefault: "desc" }, { id: "desc" }],
    });

    if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      const newest = remaining.reduce((acc, cur) => (cur.id > acc.id ? cur : acc));
      await tx.customerAddress.update({
        where: { id: newest.id },
        data: { isDefault: true },
      });
      const updated = await tx.customerAddress.findMany({
        where: { customerId },
        orderBy: [{ isDefault: "desc" }, { id: "desc" }],
      });
      return updated.map(serializeCustomerAddress);
    }

    return remaining.map(serializeCustomerAddress);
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
