import { NextResponse } from "next/server";
import { requireOperatorSession } from "@/server/auth/session";
import { syncOrderPaymentStatus } from "@/server/services/payment.service";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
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
    const result = await syncOrderPaymentStatus(orderId);
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao sincronizar pagamento.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
