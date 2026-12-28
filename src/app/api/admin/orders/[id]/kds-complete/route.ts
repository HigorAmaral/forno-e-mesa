import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";
import { completeOrderKds } from "@/server/services/order.service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }

  try {
    const order = await completeOrderKds(orderId, auth.session.name);
    return NextResponse.json({ order });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao finalizar pedido no KDS.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
