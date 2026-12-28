import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { CategorySchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { createCategory, getAdminMenuCatalog } from "@/server/services/menu.service";
import { serializeCategory } from "@/server/services/serializers";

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
    const parsed = CategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da categoria inválidos." }, { status: 400 });
    }
    const category = await createCategory(parsed.data);
    eventBus.publish({ type: "store.updated", summary: `Categoria ${category.name} criada` });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao criar categoria.";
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
    const parsed = CategorySchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const row = await prisma.category.update({ where: { id }, data: parsed.data });
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ category: serializeCategory(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar categoria.";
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
  await prisma.category.delete({ where: { id } });
  eventBus.publish({ type: "store.updated" });
  return NextResponse.json({ ok: true });
}
