import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { IngredientSchema, StockMovementInputSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { listInventoryAndMovements, registerStockMovement } from "@/server/services/production.service";
import { serializeIngredient } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  const data = await listInventoryAndMovements();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    if (body.kind === "movement") {
      const parsedMv = StockMovementInputSchema.safeParse(body);
      if (!parsedMv.success) {
        return NextResponse.json({ error: "Dados da movimentação inválidos." }, { status: 400 });
      }
      const movement = await registerStockMovement({
        ...parsedMv.data,
        actorName: auth.session.name,
      });
      return NextResponse.json({ movement }, { status: 201 });
    }
    const parsed = IngredientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados do insumo inválidos." }, { status: 400 });
    }
    const row = await prisma.ingredient.create({ data: parsed.data });
    return NextResponse.json({ ingredient: serializeIngredient(row) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro no estoque.";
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
  await prisma.ingredient.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
