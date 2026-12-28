import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/server/auth/crypto";
import { trackOrderPublic } from "@/server/services/order.service";
import { syncOrderPaymentStatus } from "@/server/services/payment.service";

export const dynamic = "force-dynamic";

const SyncPaymentSchema = z.object({
  code: z.string().trim().min(3).max(32),
  token: z.string().trim().min(4).max(128),
});

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`pay-sync:${ip}`, 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Aguarde ${rl.retryAfterSec}s e tente novamente.` },
      { status: 429 },
    );
  }

  try {
    const body = await request.json();
    const parsed = SyncPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de consulta inválidos." }, { status: 400 });
    }

    const tracked = await trackOrderPublic(parsed.data.code, parsed.data.token);
    if (!tracked) {
      return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
    }

    const result = await syncOrderPaymentStatus(tracked.id);
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao verificar pagamento.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
