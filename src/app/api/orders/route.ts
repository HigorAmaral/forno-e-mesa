import { NextResponse } from "next/server";
import { CreateOrderSchema } from "@/lib/schemas";
import { hasAnyRole } from "@/lib/rbac";
import { prisma } from "@/server/db/prisma";
import {
  getServerCustomerSession,
  getServerOperatorSession,
  recordAuditLog,
} from "@/server/auth/session";
import { createOrAppendOrder } from "@/server/services/order.service";
import {
  initiateOrderOnlinePayment,
  resolveAppOrigin,
} from "@/server/services/payment.service";

const PUBLIC_CHANNELS = new Set(["QR_MESA", "DELIVERY", "RETIRADA"]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados do pedido inválidos.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const operator = await getServerOperatorSession();
    const isOperator = operator !== null;

    if (!isOperator && !PUBLIC_CHANNELS.has(parsed.data.channel)) {
      return NextResponse.json(
        { error: "Autenticação obrigatória para pedidos internos." },
        { status: 401 },
      );
    }
    if (
      isOperator &&
      !PUBLIC_CHANNELS.has(parsed.data.channel) &&
      !hasAnyRole(operator.role, ["ADMIN", "GERENTE", "CAIXA", "GARCOM"])
    ) {
      return NextResponse.json(
        { error: "Seu perfil não tem permissão para lançar pedidos neste canal." },
        { status: 403 },
      );
    }

    const customer = !isOperator ? await getServerCustomerSession() : null;

    let order = await createOrAppendOrder(parsed.data, {
      isPublic: !isOperator,
      customerSessionId: customer?.customerId ?? null,
      operatorName: operator?.name ?? null,
    });

    if (
      !isOperator &&
      order.paymentTiming === "ONLINE" &&
      order.paymentStatus !== "PAGO"
    ) {
      let customerEmail: string | null = null;
      if (customer?.customerId) {
        const dbCust = await prisma.customerProfile.findUnique({
          where: { id: customer.customerId },
          select: { email: true },
        });
        customerEmail = dbCust?.email ?? null;
      }
      order = await initiateOrderOnlinePayment({
        orderId: order.id,
        customerEmail,
        origin: resolveAppOrigin(request),
      });
    }

    if (isOperator) {
      await recordAuditLog({
        actorName: operator.name,
        actorRole: operator.role,
        action: "CRIAR_PEDIDO",
        entity: "Order",
        entityId: order.code,
        details: `${order.channel} · R$ ${order.total.toFixed(2)}${parsed.data.offlineCode ? ` · Sync ${parsed.data.offlineCode}` : ""}`,
      });
    }

    return NextResponse.json(
      {
        order,
        trackingUrl: order.trackingToken
          ? `/acompanhar/${order.code}?t=${order.trackingToken}`
          : null,
        checkoutUrl: order.gatewayCheckoutUrl ?? null,
      },
      { status: 201 },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao registrar pedido.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
