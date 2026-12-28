import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { ShiftNoteSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { serializeShiftNote } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireOperatorSession();
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = ShiftNoteSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Recado inválido." }, { status: 400 });
    const row = await prisma.shiftNote.create({ data: parsed.data });
    return NextResponse.json({ note: serializeShiftNote(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar recado.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession();
  if (auth.error) return auth.error;
  const body = await request.json();
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  const row = await prisma.shiftNote.update({
    where: { id },
    data: { isDone: Boolean(body.isDone) },
  });
  return NextResponse.json({ note: serializeShiftNote(row) });
}

export async function DELETE(request: Request) {
  const auth = await requireOperatorSession();
  if (auth.error) return auth.error;
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  await prisma.shiftNote.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
