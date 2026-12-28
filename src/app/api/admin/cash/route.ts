import { NextResponse } from "next/server";
import { CashActionSchema } from "@/lib/schemas";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { getCashStatus, performCashAction } from "@/server/services/finance.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  const data = await getCashStatus();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = CashActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de caixa inválidos." }, { status: 400 });
    }
    const session = await performCashAction(parsed.data, auth.session.name);
    await recordAuditLog({
      actorName: auth.session.name,
      actorRole: auth.session.role,
      action: `CAIXA_${parsed.data.action}`,
      entity: "CashRegisterSession",
      entityId: session.id,
      details: parsed.data.movementType ?? session.status,
    });
    return NextResponse.json({ session });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro na operação de caixa.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
