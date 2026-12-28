import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { CakeOrderSchema, UpdateCakeOrderSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { createCakeOrder, listProductionData } from "@/server/services/production.service";
import { serializeCakeOrder } from "@/server/services/serializers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM", "COZINHA"]);
  if (auth.error) return auth.error;
  const data = await listProductionData();
  return NextResponse.json({ cakes: data.cakes });
}

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "COZINHA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = CakeOrderSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const cake = await createCakeOrder({ ...parsed.data, status: "CONFIRMADA" });
    return NextResponse.json({ cake }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao registrar encomenda.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "COZINHA"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = UpdateCakeOrderSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const row = await prisma.cakeCustomOrder.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.depositPaid !== undefined ? { depositPaid: parsed.data.depositPaid } : {}),
      },
    });
    return NextResponse.json({ cake: serializeCakeOrder(row) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar encomenda.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
