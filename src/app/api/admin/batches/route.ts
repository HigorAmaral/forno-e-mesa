import { NextResponse } from "next/server";
import { BatchSchema, UpdateBatchSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { createBatch, listProductionData, updateBatchStatus } from "@/server/services/production.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;
  const data = await listProductionData();
  return NextResponse.json({ batches: data.batches });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "COZINHA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = BatchSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados da fornada inválidos." }, { status: 400 });
    const batch = await createBatch(parsed.data);
    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao agendar fornada.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "COZINHA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = UpdateBatchSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const batch = await updateBatchStatus(
      parsed.data.id,
      parsed.data.status,
      parsed.data.producedQty,
      auth.session.name,
    );
    return NextResponse.json({ batch });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar fornada.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
