import { NextResponse } from "next/server";
import { CakeOrderSchema } from "@/lib/schemas";
import { roundMoney } from "@/lib/domain";
import { createCakeOrder } from "@/server/services/production.service";
import { generateDirectPixQr } from "@/server/services/payment.service";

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

    const depositAmount = roundMoney(cakeOrder.totalPrice * 0.5);
    let depositPix = null;
    if (depositAmount > 0) {
      try {
        depositPix = await generateDirectPixQr({
          amount: depositAmount,
          txid: cakeOrder.code,
          description: `Sinal ${cakeOrder.code}`,
        });
      } catch {
        depositPix = null;
      }
    }

    return NextResponse.json({ cakeOrder, depositAmount, depositPix }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao registrar encomenda.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
