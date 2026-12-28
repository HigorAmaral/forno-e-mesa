import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { FinancialEntrySchema, UpdateFinancialEntrySchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { getFinanceOverview } from "@/server/services/finance.service";
import { serializeFinancialEntry } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  const data = await getFinanceOverview();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = FinancialEntrySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Lançamento inválido." }, { status: 400 });
    const row = await prisma.financialEntry.create({
      data: {
        ...parsed.data,
        paidAt: parsed.data.status === "PAGO" ? new Date() : null,
      },
    });
    return NextResponse.json({ entry: serializeFinancialEntry(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar lançamento.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = UpdateFinancialEntrySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const row = await prisma.financialEntry.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        paymentMethod: parsed.data.paymentMethod,
        paidAt: parsed.data.status === "PAGO" ? new Date() : null,
      },
    });
    return NextResponse.json({ entry: serializeFinancialEntry(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar lançamento.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  await prisma.financialEntry.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
