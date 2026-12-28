import { NextResponse } from "next/server";
import { verifyMercadoPagoWebhookSignature } from "@/server/services/payment-helpers";
import { reconcileMercadoPagoPayment } from "@/server/services/payment.service";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, provider: "MERCADO_PAGO" });
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const bodyData = (body.data ?? null) as { id?: string | number } | null;
    const topic = String(
      body.type ?? body.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "",
    ).toLowerCase();
    const rawId =
      bodyData?.id ??
      url.searchParams.get("data.id") ??
      url.searchParams.get("id") ??
      null;
    const paymentId = rawId !== null && rawId !== undefined ? String(rawId).trim() : "";

    const webhookSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim() || "";
    if (webhookSecret && paymentId) {
      const valid = verifyMercadoPagoWebhookSignature({
        xSignature: request.headers.get("x-signature"),
        xRequestId: request.headers.get("x-request-id"),
        dataId: paymentId,
        secret: webhookSecret,
      });
      if (!valid) {
        return NextResponse.json({ error: "Assinatura de webhook inválida." }, { status: 401 });
      }
    }

    if (!paymentId || (topic && !topic.includes("payment"))) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const result = await reconcileMercadoPagoPayment(paymentId);
    return NextResponse.json({
      received: true,
      matched: result.matched,
      paid: result.paid,
      gatewayStatus: result.gatewayStatus,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao processar webhook.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
