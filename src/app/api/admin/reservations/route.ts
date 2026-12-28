import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { ReservationSchema, UpdateReservationSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { createReservation, listReservations } from "@/server/services/table.service";
import { serializeReservation } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;
  const reservations = await listReservations();
  return NextResponse.json({ reservations });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = ReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da reserva inválidos." }, { status: 400 });
    }
    const reservation = await createReservation({ ...parsed.data, status: "CONFIRMADA" });
    return NextResponse.json({ reservation }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar reserva.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = UpdateReservationSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const row = await prisma.tableReservation.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.tableId !== undefined ? { tableId: parsed.data.tableId } : {}),
      },
      include: { table: { select: { name: true } } },
    });
    return NextResponse.json({ reservation: serializeReservation(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar reserva.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }
  await prisma.tableReservation.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
