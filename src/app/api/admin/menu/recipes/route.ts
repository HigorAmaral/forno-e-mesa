import { NextResponse } from "next/server";
import { RecipeInputSchema } from "@/lib/schemas";
import { requireOperatorSession } from "@/server/auth/session";
import { updateProductRecipe } from "@/server/services/menu.service";

export async function PUT(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE"]);
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const parsed = RecipeInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ficha técnica inválida." }, { status: 400 });
    }
    const product = await updateProductRecipe(parsed.data.productId, parsed.data.items);
    return NextResponse.json({ product });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao salvar ficha técnica.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
