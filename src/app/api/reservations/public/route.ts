import { NextResponse } from "next/server";
import { ReservationSchema } from "@/lib/schemas";
import { createReservation } from "@/server/services/table.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Verifique os dados da reserva." }, { status: 400 });
    }
    const reservation = await createReservation({ ...parsed.data, status: "PENDENTE" });
    return NextResponse.json({ reservation }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao solicitar reserva.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
