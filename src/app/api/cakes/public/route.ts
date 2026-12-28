import { NextResponse } from "next/server";
import { CakeOrderSchema } from "@/lib/schemas";
import { createCakeOrder } from "@/server/services/production.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CakeOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Verifique os dados da encomenda." }, { status: 400 });
    }
    // Public requests always start as ORCAMENTO with 0 deposit paid until store confirms
    const cakeOrder = await createCakeOrder({
      ...parsed.data,
      depositPaid: 0,
      status: "ORCAMENTO",
    });
    return NextResponse.json({ cakeOrder }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao registrar encomenda.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
