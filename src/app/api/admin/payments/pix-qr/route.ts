import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOperatorSession } from "@/server/auth/session";
import { generateDirectPixQr } from "@/server/services/payment.service";

export const dynamic = "force-dynamic";

const PixQrSchema = z.object({
  amount: z.number().positive().max(500000),
  txid: z.string().trim().max(32).optional(),
  description: z.string().trim().max(60).optional(),
});

export async function POST(request: Request) {
  const auth = await requireOperatorSession(["ADMIN", "GERENTE", "CAIXA", "GARCOM"]);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = PixQrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valor inválido para gerar QR Code PIX." }, { status: 400 });
    }
    const pix = await generateDirectPixQr(parsed.data);
    return NextResponse.json(pix);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao gerar QR Code PIX.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
