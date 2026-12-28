import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { CourierSchema } from "@/lib/schemas";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { ensureCourierPortalToken } from "@/server/services/courier-portal.service";
import { getCourierSettlements, listCouriers, settleCourierOrders } from "@/server/services/delivery.service";
import { serializeCourier } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;
  const [couriers, settlements] = await Promise.all([listCouriers(), getCourierSettlements()]);
  return NextResponse.json({ couriers, settlements });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    if (body.action === "PORTAL_LINK") {
      const courierId = Number(body.courierId);
      if (!Number.isInteger(courierId) || courierId <= 0) {
        return NextResponse.json({ error: "ID do entregador inválido." }, { status: 400 });
      }
      const token = await ensureCourierPortalToken(courierId, Boolean(body.regenerate));
      return NextResponse.json({ path: `/entregador/${token}` });
    }
    if (body.action === "SETTLE") {
      const courierId = Number(body.courierId);
      if (!Number.isInteger(courierId) || courierId <= 0) {
        return NextResponse.json({ error: "ID do entregador inválido." }, { status: 400 });
      }
      const result = await settleCourierOrders(courierId, auth.session.name);
      await recordAuditLog({
        actorName: auth.session.name,
        actorRole: auth.session.role,
        action: "ACERTO_ENTREGADOR",
        entity: "Courier",
        entityId: courierId,
        details: `${result.courierName} · ${result.count} corrida(s) · R$ ${result.total.toFixed(2)}`,
      });
      return NextResponse.json({ result });
    }
    const parsed = CourierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados do entregador inválidos." }, { status: 400 });
    }
    const row = await prisma.courier.create({ data: parsed.data });
    return NextResponse.json({ courier: serializeCourier(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro na operação de entregadores.";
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
    const parsed = CourierSchema.partial().safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const row = await prisma.courier.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ courier: serializeCourier(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar entregador.";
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
  await prisma.courier.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
