import { NextResponse } from "next/server";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { emitOrderNfce } from "@/server/services/fiscal.service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const orderId = Number(body.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    }
    const result = await emitOrderNfce(orderId);
    if (result.ok) {
      await recordAuditLog({
        actorName: auth.session.name,
        actorRole: auth.session.role,
        action: "EMITIR_NFCE",
        entity: "Order",
        entityId: orderId,
        details: result.number ?? undefined,
      });
    }
    return NextResponse.json(result, { status: result.ok ? 200 : 422 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao emitir NFC-e.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
