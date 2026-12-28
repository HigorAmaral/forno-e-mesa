import { NextResponse } from "next/server";
import { ModifierGroupInputSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { eventBus } from "@/server/events/bus";
import { updateProductModifiers } from "@/server/services/menu.service";

export async function PUT(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = ModifierGroupInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Configuração de adicionais inválida." }, { status: 400 });
    }
    const product = await updateProductModifiers(parsed.data.productId, parsed.data.groups);
    eventBus.publish({ type: "store.updated" });
    return NextResponse.json({ product });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao salvar complementos.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
