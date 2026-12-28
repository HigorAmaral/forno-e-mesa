import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { ProductSchema, UpdateProductSchema } from "@/lib/schemas";
import { recordAuditLog, requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { createProduct, getAdminMenuCatalog } from "@/server/services/menu.service";
import { serializeProduct } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession();
  if (auth.error) return auth.error;
  const data = await getAdminMenuCatalog();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = ProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados do produto inválidos.", details: parsed.error.flatten() }, { status: 400 });
    }
    const product = await createProduct(parsed.data);
    await recordAuditLog({
      actorName: auth.session.name,
      actorRole: auth.session.role,
      action: "CRIAR_PRODUTO",
      entity: "Product",
      entityId: product.id,
      details: `${product.name} · R$ ${product.price.toFixed(2)}`,
    });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar produto.";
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
    const parsed = UpdateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados do produto inválidos." }, { status: 400 });
    }
    const row = await prisma.product.update({
      where: { id },
      data: parsed.data,
      include: {
        category: true,
        modifierGroups: { include: { options: true } },
        recipeItems: { include: { ingredient: true } },
      },
    });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ product: serializeProduct(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar produto.";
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
  await prisma.product.delete({ where: { id } });
  eventBus.publish({ type: "store.updated" });
  return NextResponse.json({ ok: true });
}
