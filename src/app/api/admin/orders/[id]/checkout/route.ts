import { NextResponse } from "next/server";
import { CheckoutOrderSchema } from "@/lib/schemas";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { checkoutOrder } from "@/server/services/order.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "ID do pedido inválido." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = CheckoutOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de pagamento inválidos." }, { status: 400 });
    }
    const order = await checkoutOrder(orderId, parsed.data, auth.session.name);
    await recordAuditLog({
      actorName: auth.session.name,
      actorRole: auth.session.role,
      action: "FECHAR_CONTA",
      entity: "Order",
      entityId: order.code,
      details: `${order.paymentMethod} · R$ ${order.total.toFixed(2)}`,
    });
    return NextResponse.json({ order });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao finalizar pagamento.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
