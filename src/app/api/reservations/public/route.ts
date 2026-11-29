import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth-crypto";
import { prisma } from "@/lib/prisma";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

const PublicReservationSchema = z.object({
  customerName: z.string().min(2, "Informe seu nome completo.").max(120),
  customerPhone: z.string().min(8, "Informe um telefone válido.").max(40),
  partySize: z.number().int().min(1).max(24),
  reservedFor: z.string().min(6, "Selecione data e horário.").max(40),
  preferredArea: z.enum(["QUALQUER", "SALAO", "VARANDA", "BALCAO"]).optional(),
  notes: z.string().max(300).optional(),
});

function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`pub-reservation:${ip}`, 8, 60_000 * 10);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Muitas solicitações seguidas. Tente novamente em alguns minutos." },
      { status: 429 },
    );
  }

  try {
    await ensureSeeded();
    const parsed = PublicReservationSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados da reserva inválidos." },
        { status: 400 },
      );
    }

    const { customerName, customerPhone, partySize, reservedFor, preferredArea, notes } =
      parsed.data;

    // Best-effort match to an available table with sufficient capacity
    const tables = await prisma.diningTable.findMany({
      where: {
        status: "LIVRE",
        capacity: { gte: Math.min(partySize, 8) },
        ...(preferredArea && preferredArea !== "QUALQUER"
          ? { area: preferredArea }
          : {}),
      },
      orderBy: [{ capacity: "asc" }, { number: "asc" }],
      take: 1,
    });

    const matchedTable = tables[0] ?? null;
    const areaNote =
      preferredArea && preferredArea !== "QUALQUER"
        ? `Preferência: ${preferredArea}`
        : null;
    const fullNotes = [areaNote, notes?.trim()].filter(Boolean).join(" · ") || null;

    const reservation = await prisma.tableReservation.create({
      data: {
        tableId: matchedTable?.id ?? null,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        partySize,
        reservedFor: reservedFor.trim(),
        notes: fullNotes,
        status: "CONFIRMADA",
      },
      include: { table: true },
    });

    return NextResponse.json(
      {
        reservation: {
          id: reservation.id,
          code: `RES-${String(reservation.id).padStart(4, "0")}`,
          customerName: reservation.customerName,
          customerPhone: reservation.customerPhone,
          partySize: reservation.partySize,
          reservedFor: reservation.reservedFor,
          status: reservation.status,
          notes: reservation.notes,
          tableName: reservation.table?.name ?? "A confirmar na recepção",
          tableArea: reservation.table?.area ?? preferredArea ?? "SALAO",
        },
      },
      { status: 201 },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao registrar sua reserva.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
