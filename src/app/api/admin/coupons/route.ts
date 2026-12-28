import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { CouponSchema, UpdateCouponSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { listCouponsAdmin } from "@/server/services/customer.service";
import { serializeCoupon } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;
  const coupons = await listCouponsAdmin();
  return NextResponse.json({ coupons });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = CouponSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados do cupom inválidos." }, { status: 400 });
    const row = await prisma.promoCoupon.create({
      data: {
        ...parsed.data,
        code: parsed.data.code.trim().toUpperCase(),
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      },
    });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ coupon: serializeCoupon(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar cupom.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = UpdateCouponSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const { id, expiresAt, code, ...rest } = parsed.data;
    const row = await prisma.promoCoupon.update({
      where: { id },
      data: {
        ...rest,
        ...(code ? { code: code.trim().toUpperCase() } : {}),
        ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
      },
    });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ coupon: serializeCoupon(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar cupom.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  await prisma.promoCoupon.delete({ where: { id } });
  eventBus.publish({ type: "store.updated" });
  return NextResponse.json({ ok: true });
}
