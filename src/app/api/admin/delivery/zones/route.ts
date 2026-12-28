import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { DeliveryZoneSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { listDeliveryZones } from "@/server/services/delivery.service";
import { serializeDeliveryZone } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;
  const zones = await listDeliveryZones();
  return NextResponse.json({ zones });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = DeliveryZoneSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da região inválidos." }, { status: 400 });
    }
    const row = await prisma.deliveryZone.create({ data: parsed.data });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ zone: serializeDeliveryZone(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar região.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }
    const parsed = DeliveryZoneSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const row = await prisma.deliveryZone.update({ where: { id }, data: parsed.data });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ zone: serializeDeliveryZone(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar região.";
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
  await prisma.deliveryZone.delete({ where: { id } });
  eventBus.publish({ type: "store.updated" });
  return NextResponse.json({ ok: true });
}
