import { NextResponse } from "next/server";
import { UpdateOrderItemStatusSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { updateOrderItemStatus } from "@/server/services/order.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> },
) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;

  const { id, itemId } = await context.params;
  const orderId = Number(id);
  const parsedItemId = Number(itemId);
  if (!Number.isInteger(orderId) || !Number.isInteger(parsedItemId)) {
    return NextResponse.json({ error: "IDs inválidos." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = UpdateOrderItemStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Status do item inválido." }, { status: 400 });
    }
    const order = await updateOrderItemStatus(
      orderId,
      parsedItemId,
      parsed.data.itemStatus,
      auth.session.name,
    );
    return NextResponse.json({ order });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar item.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
