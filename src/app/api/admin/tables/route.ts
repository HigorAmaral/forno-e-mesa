import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { TableSchema } from "@/lib/schemas";
import { generateOpaqueToken } from "@/server/auth/crypto";
import { requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { listTablesWithActiveOrders } from "@/server/services/table.service";
import { serializeTable } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;
  const tables = await listTablesWithActiveOrders();
  return NextResponse.json({ tables });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = TableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da mesa inválidos." }, { status: 400 });
    }
    const row = await prisma.diningTable.create({
      data: {
        ...parsed.data,
        status: "LIVRE",
        qrToken: `mesa-${String(parsed.data.number).padStart(2, "0")}-${generateOpaqueToken(6)}`,
      },
    });
    eventBus.publish({ type: "table.updated", tableNumber: row.number });
    return NextResponse.json({ table: serializeTable(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar mesa.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }
  await prisma.diningTable.delete({ where: { id } });
  eventBus.publish({ type: "table.updated" });
  return NextResponse.json({ ok: true });
}
