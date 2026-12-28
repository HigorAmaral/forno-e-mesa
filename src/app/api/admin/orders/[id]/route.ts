import { NextResponse } from "next/server";
import { UpdateOrderActionSchema } from "@/lib/schemas";
import { hasAnyRole } from "@/lib/rbac";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import {
  acceptOrder,
  cancelOrRejectOrder,
  getOrderById,
  transferTableOrder,
  updateDeliveryOrder,
} from "@/server/services/order.service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const order = await getOrderById(Number(id));
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  return NextResponse.json({ order });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "ID do pedido inválido." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = UpdateOrderActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ação inválida.", details: parsed.error.flatten() }, { status: 400 });
    }

    const data = parsed.data;
    const actor = auth.session.name;
    let order;

    if (data.action === "ACCEPT") {
      order = await acceptOrder(orderId, actor);
    } else if (data.action === "REJECT") {
      if (!hasAnyRole(auth.session.role, ["ADMIN", "GERENTE", "CAIXA"])) {
        return NextResponse.json({ error: "Sem permissão para recusar pedidos." }, { status: 403 });
      }
      order = await cancelOrRejectOrder(orderId, actor, data.reason, true);
    } else if (data.action === "CANCEL") {
      if (!hasAnyRole(auth.session.role, ["ADMIN", "GERENTE", "CAIXA"])) {
        return NextResponse.json({ error: "Sem permissão para cancelar pedidos." }, { status: 403 });
      }
      order = await cancelOrRejectOrder(orderId, actor, data.reason ?? "Cancelado pelo operador", false);
    } else if (data.action === "TRANSFER_TABLE") {
      if (!hasAnyRole(auth.session.role, ["ADMIN", "GERENTE", "CAIXA", "GARCOM"])) {
        return NextResponse.json({ error: "Sem permissão para transferir mesa." }, { status: 403 });
      }
      order = await transferTableOrder(orderId, data.targetTableNumber, actor);
    } else {
      order = await updateDeliveryOrder(
        orderId,
        {
          deliveryStatus: data.deliveryStatus,
          advance: data.advance,
          courierId: data.courierId,
          courierName: data.courierName,
        },
        actor,
      );
    }

    await recordAuditLog({
      actorName: actor,
      actorRole: auth.session.role,
      action: `PEDIDO_${data.action}`,
      entity: "Order",
      entityId: order.code,
      details: "reason" in data && data.reason ? data.reason : order.deliveryStatus ?? order.status,
    });

    return NextResponse.json({ order });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar pedido.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
