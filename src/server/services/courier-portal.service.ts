import { prisma, toNum } from "../db/prisma.ts";
import { generateOpaqueToken } from "../auth/crypto.ts";
import { checkoutOrder, updateDeliveryOrder } from "./order.service.ts";
import { getOrCreateSettings } from "./serializers.ts";

export async function ensureCourierPortalToken(courierId: number, regenerate = false): Promise<string> {
  const courier = await prisma.courier.findUnique({ where: { id: courierId } });
  if (!courier) throw new Error("Entregador não encontrado.");
  if (courier.portalToken && !regenerate) return courier.portalToken;
  const token = generateOpaqueToken(18);
  await prisma.courier.update({ where: { id: courierId }, data: { portalToken: token } });
  return token;
}

export async function findCourierByToken(token: string) {
  if (!token || token.length < 12) return null;
  const courier = await prisma.courier.findFirst({ where: { portalToken: token, isActive: true } });
  return courier;
}

export interface CourierDeliveryDto {
  id: number;
  code: string;
  customerName: string | null;
  customerPhone: string | null;
  address: string | null;
  neighborhood: string | null;
  deliveryStatus: string;
  paymentStatus: string;
  paymentMethod: string | null;
  changeFor: number | null;
  total: number;
  courierFee: number;
  itemsCount: number;
}

export async function getCourierPortalData(token: string) {
  const courier = await findCourierByToken(token);
  if (!courier) return null;
  const [settings, orders] = await Promise.all([
    getOrCreateSettings(),
    prisma.order.findMany({
      where: {
        courierId: courier.id,
        status: { not: "CANCELADO" },
        deliveryStatus: { in: ["EM_PREPARO", "PRONTO", "SAIU_ENTREGA"] },
      },
      include: { items: { select: { qty: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const deliveries: CourierDeliveryDto[] = orders.map((o) => ({
    id: o.id,
    code: o.code,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    address: o.deliveryAddress,
    neighborhood: o.deliveryNeighborhood,
    deliveryStatus: o.deliveryStatus ?? "PRONTO",
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    changeFor: o.changeFor ? toNum(o.changeFor) : null,
    total: toNum(o.total),
    courierFee: toNum(o.courierFee),
    itemsCount: o.items.reduce((s, i) => s + toNum(i.qty), 0),
  }));
  const pendingFee = await prisma.order.aggregate({
    where: { courierId: courier.id, courierPaid: false, status: { not: "CANCELADO" } },
    _sum: { courierFee: true },
  });
  return {
    courier: { id: courier.id, name: courier.name, vehicle: courier.vehicle },
    city: settings.city,
    storeName: settings.storeName,
    pendingTotal: toNum(pendingFee._sum.courierFee),
    deliveries,
  };
}

export async function courierAct(
  token: string,
  params: { orderId: number; action: "DISPATCH" | "DELIVER"; collectMethod?: "DINHEIRO" | "PIX" | "CREDITO" | "DEBITO" },
) {
  const courier = await findCourierByToken(token);
  if (!courier) throw new Error("Link inválido ou desativado.");
  const order = await prisma.order.findUnique({ where: { id: params.orderId } });
  if (!order || order.courierId !== courier.id) throw new Error("Entrega não encontrada para este entregador.");
  const actor = `Entregador ${courier.name}`;

  if (params.action === "DISPATCH") {
    return updateDeliveryOrder(order.id, { deliveryStatus: "SAIU_ENTREGA" }, actor);
  }
  if (order.paymentStatus !== "PAGO") {
    if (!params.collectMethod) throw new Error("Informe a forma de pagamento recebida.");
    await checkoutOrder(order.id, { paymentMethod: params.collectMethod }, actor);
  }
  return updateDeliveryOrder(order.id, { deliveryStatus: "ENTREGUE" }, actor);
}
