import QRCode from "qrcode";
import { prisma, toNum } from "../db/prisma.ts";
import { recordAuditLog } from "../auth/session.ts";
import { buildPixBrCode, roundMoney } from "../../lib/domain/index.ts";
import type {
  OrderDto,
  PaymentGatewayStatusDto,
  PixQrPayloadDto,
} from "../../lib/types.ts";
import { getOrCreateSettings, serializeOrder } from "./serializers.ts";
import { checkoutOrder } from "./order.service.ts";
import {
  isPublicHttpsOrigin,
  mapMercadoPagoPaymentMethod,
} from "./payment-helpers.ts";

const ORDER_INCLUDE = {
  table: { select: { number: true, name: true } },
  items: { orderBy: { id: "asc" as const } },
  events: { orderBy: { createdAt: "asc" as const } },
  review: true,
};

function getMercadoPagoToken(): string {
  return process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() || "";
}

export function getPaymentGatewayStatus(): PaymentGatewayStatusDto {
  const token = getMercadoPagoToken();
  const webhookSecretConfigured = Boolean(process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim());
  if (!token) {
    return {
      provider: "PIX_DIRECT",
      configured: false,
      mode: "DIRECT_ONLY",
      onlineCardEnabled: false,
      webhookSecretConfigured,
    };
  }
  const mode = token.startsWith("TEST-") ? "SANDBOX" : "PRODUCTION";
  return {
    provider: "MERCADO_PAGO",
    configured: true,
    mode,
    onlineCardEnabled: true,
    webhookSecretConfigured,
  };
}

export function resolveAppOrigin(request?: Request): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }
  if (request) {
    const proto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (request.url.startsWith("https://") ? "https" : "http");
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim();
    if (host) {
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return (vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`).replace(/\/+$/, "");
  }
  return "http://localhost:3001";
}

export async function generateQrDataUrl(payload: string): Promise<string | null> {
  if (!payload.trim()) return null;
  try {
    return await QRCode.toDataURL(payload, {
      width: 280,
      margin: 2,
      color: { dark: "#18181B", light: "#FFFFFF" },
    });
  } catch {
    return null;
  }
}

export async function generateDirectPixQr(params: {
  amount: number;
  txid?: string;
  description?: string;
  settings?: {
    pixKey: string;
    pixMerchantName: string;
    pixMerchantCity: string;
  };
}): Promise<PixQrPayloadDto> {
  const settings = params.settings ?? (await getOrCreateSettings());
  const normalizedAmount = roundMoney(Math.max(0, params.amount));
  const pixPayload = buildPixBrCode({
    key: settings.pixKey,
    merchantName: settings.pixMerchantName,
    merchantCity: settings.pixMerchantCity,
    amount: normalizedAmount > 0 ? normalizedAmount : undefined,
    txid: params.txid,
    description: params.description,
  });
  const qrDataUrl = await generateQrDataUrl(pixPayload);
  return {
    pixPayload,
    qrDataUrl,
    merchantName: settings.pixMerchantName,
    pixKey: settings.pixKey,
    amount: normalizedAmount,
  };
}

interface MercadoPagoPaymentResponse {
  id?: number | string;
  status?: string;
  transaction_amount?: number;
  external_reference?: string;
  payment_type_id?: string;
  payment_method_id?: string;
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      ticket_url?: string;
    };
  };
}

interface MercadoPagoPreferenceResponse {
  id?: string;
  init_point?: string;
  sandbox_init_point?: string;
}

export async function initiateOrderOnlinePayment(params: {
  orderId: number;
  customerEmail?: string | null;
  origin: string;
}): Promise<OrderDto> {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: ORDER_INCLUDE,
  });
  if (!order) {
    throw new Error("Pedido não encontrado.");
  }
  if (order.paymentTiming !== "ONLINE" || order.paymentStatus === "PAGO") {
    return serializeOrder(order);
  }

  const settings = await getOrCreateSettings();
  const token = getMercadoPagoToken();
  const gatewayStatus = getPaymentGatewayStatus();
  const total = toNum(order.total);
  const fullName = (order.customerName || "Cliente").trim();
  const nameParts = fullName.split(/\s+/);
  const firstName = nameParts[0] || "Cliente";
  const lastName = nameParts.slice(1).join(" ") || "FornoMesa";
  const payerEmail =
    params.customerEmail?.trim() ||
    settings.email?.trim() ||
    "cliente@fornoemesa.com.br";

  if (order.paymentMethod === "PIX") {
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    if (token && total > 0) {
      try {
        const body: Record<string, unknown> = {
          transaction_amount: total,
          description: `${settings.storeName} - Pedido ${order.code}`,
          payment_method_id: "pix",
          external_reference: order.code,
          date_of_expiration: expiresAt.toISOString(),
          payer: {
            email: payerEmail,
            first_name: firstName,
            last_name: lastName,
          },
        };
        if (isPublicHttpsOrigin(params.origin)) {
          body.notification_url = `${params.origin}/api/webhooks/mercadopago`;
        }

        const res = await fetch("https://api.mercadopago.com/v1/payments", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "X-Idempotency-Key": `forno-pix-${order.code}-${order.id}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10_000),
        });

        if (res.ok) {
          const mp = (await res.json()) as MercadoPagoPaymentResponse;
          const qrCode = mp.point_of_interaction?.transaction_data?.qr_code;
          if (mp.id && qrCode) {
            const updated = await prisma.order.update({
              where: { id: order.id },
              data: {
                gatewayProvider: "MERCADO_PAGO",
                gatewayPaymentId: String(mp.id),
                pixPayload: qrCode,
                gatewayCheckoutUrl:
                  mp.point_of_interaction?.transaction_data?.ticket_url ?? null,
                gatewayStatus: mp.status ?? "pending",
                pixExpiresAt: expiresAt,
              },
              include: ORDER_INCLUDE,
            });
            return serializeOrder(updated);
          }
        }
      } catch {
        // Transient Mercado Pago failure falls back seamlessly to PIX Direto (Banco Central)
      }
    }

    let pixPayload = order.pixPayload;
    if (!pixPayload && settings.pixKey) {
      try {
        pixPayload = buildPixBrCode({
          key: settings.pixKey,
          merchantName: settings.pixMerchantName,
          merchantCity: settings.pixMerchantCity,
          amount: total,
          txid: order.code.replace(/[^A-Za-z0-9]/g, ""),
          description: `Pedido ${order.code}`,
        });
      } catch {
        pixPayload = null;
      }
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        gatewayProvider: "PIX_DIRECT",
        gatewayStatus: "pending",
        pixPayload,
        pixExpiresAt: expiresAt,
      },
      include: ORDER_INCLUDE,
    });
    return serializeOrder(updated);
  }

  if (order.paymentMethod === "CREDITO" || order.paymentMethod === "DEBITO") {
    if (!token) {
      throw new Error(
        "Pagamento online com cartão requer Mercado Pago configurado. Selecione PIX ou pagamento na entrega.",
      );
    }

    const trackingQuery = order.trackingToken
      ? `?t=${encodeURIComponent(order.trackingToken)}`
      : "";
    const baseTrack = `${params.origin}/acompanhar/${encodeURIComponent(order.code)}${trackingQuery}`;
    const sep = trackingQuery ? "&" : "?";

    const prefBody: Record<string, unknown> = {
      items: [
        {
          id: order.code,
          title: `Pedido ${order.code} — ${settings.storeName}`,
          quantity: 1,
          currency_id: "BRL",
          unit_price: total,
        },
      ],
      external_reference: order.code,
      payer: {
        name: firstName,
        surname: lastName,
        email: payerEmail,
      },
      back_urls: {
        success: `${baseTrack}${sep}payment=success`,
        pending: `${baseTrack}${sep}payment=pending`,
        failure: `${baseTrack}${sep}payment=failure`,
      },
      statement_descriptor: settings.storeName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9 ]/g, "")
        .trim()
        .slice(0, 22),
    };

    if (isPublicHttpsOrigin(params.origin)) {
      prefBody.auto_return = "approved";
      prefBody.notification_url = `${params.origin}/api/webhooks/mercadopago`;
    }

    const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(prefBody),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      throw new Error(
        "Não foi possível iniciar o checkout de cartão no Mercado Pago. Tente novamente ou use PIX.",
      );
    }

    const pref = (await res.json()) as MercadoPagoPreferenceResponse;
    const checkoutUrl =
      gatewayStatus.mode === "SANDBOX"
        ? pref.sandbox_init_point || pref.init_point || null
        : pref.init_point || pref.sandbox_init_point || null;

    if (!checkoutUrl) {
      throw new Error("Mercado Pago não retornou link de pagamento.");
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        gatewayProvider: "MERCADO_PAGO",
        gatewayPaymentId: pref.id ? String(pref.id) : null,
        gatewayCheckoutUrl: checkoutUrl,
        gatewayStatus: "pending",
      },
      include: ORDER_INCLUDE,
    });
    return serializeOrder(updated);
  }

  return serializeOrder(order);
}

export async function reconcileMercadoPagoPayment(mpPaymentId: string): Promise<{
  matched: boolean;
  paid: boolean;
  order: OrderDto | null;
  gatewayStatus: string | null;
}> {
  const token = getMercadoPagoToken();
  if (!token) {
    return { matched: false, paid: false, order: null, gatewayStatus: null };
  }

  const res = await fetch(
    `https://api.mercadopago.com/v1/payments/${encodeURIComponent(mpPaymentId)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) {
    return { matched: false, paid: false, order: null, gatewayStatus: null };
  }

  const mp = (await res.json()) as MercadoPagoPaymentResponse;
  const paymentIdStr = mp.id ? String(mp.id) : mpPaymentId;
  const statusStr = String(mp.status ?? "pending");

  let order = await prisma.order.findFirst({
    where: { gatewayPaymentId: paymentIdStr },
    include: ORDER_INCLUDE,
  });

  if (!order && mp.external_reference) {
    order = await prisma.order.findUnique({
      where: { code: String(mp.external_reference).trim().toUpperCase() },
      include: ORDER_INCLUDE,
    });
  }

  if (!order) {
    return { matched: false, paid: false, order: null, gatewayStatus: statusStr };
  }

  const mpAmount = Number(mp.transaction_amount ?? 0);
  const orderTotal = toNum(order.total);
  if (Number.isFinite(mpAmount) && mpAmount > 0 && Math.abs(mpAmount - orderTotal) > 0.05) {
    return {
      matched: true,
      paid: order.paymentStatus === "PAGO",
      order: serializeOrder(order),
      gatewayStatus: statusStr,
    };
  }

  await prisma.order.update({
    where: { id: order.id },
    data: {
      gatewayProvider: "MERCADO_PAGO",
      gatewayPaymentId: paymentIdStr,
      gatewayStatus: statusStr,
    },
  });

  if (
    statusStr === "approved" &&
    order.paymentStatus !== "PAGO" &&
    order.status !== "CANCELADO"
  ) {
    const mappedMethod = mapMercadoPagoPaymentMethod(
      mp.payment_type_id,
      mp.payment_method_id,
    );
    const paidOrder = await checkoutOrder(
      order.id,
      { paymentMethod: mappedMethod },
      "Mercado Pago (Automático)",
    );
    await recordAuditLog({
      actorName: "Mercado Pago",
      actorRole: "SISTEMA",
      action: "PAGAMENTO_GATEWAY_APROVADO",
      entity: "Order",
      entityId: order.code,
      details: `MP #${paymentIdStr} · ${mp.payment_method_id ?? mp.payment_type_id ?? mappedMethod}`,
    });
    return { matched: true, paid: true, order: paidOrder, gatewayStatus: statusStr };
  }

  const refreshed = await prisma.order.findUnique({
    where: { id: order.id },
    include: ORDER_INCLUDE,
  });

  return {
    matched: true,
    paid: refreshed?.paymentStatus === "PAGO",
    order: refreshed ? serializeOrder(refreshed) : null,
    gatewayStatus: statusStr,
  };
}

export async function syncOrderPaymentStatus(orderId: number): Promise<{
  order: OrderDto;
  synced: boolean;
  paid: boolean;
  gatewayStatus: string | null;
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: ORDER_INCLUDE,
  });
  if (!order) {
    throw new Error("Pedido não encontrado.");
  }

  if (order.paymentStatus === "PAGO") {
    return {
      order: serializeOrder(order),
      synced: true,
      paid: true,
      gatewayStatus: "approved",
    };
  }

  const token = getMercadoPagoToken();
  if (order.gatewayProvider !== "MERCADO_PAGO" || !token) {
    return {
      order: serializeOrder(order),
      synced: false,
      paid: false,
      gatewayStatus: order.gatewayStatus,
    };
  }

  if (order.gatewayPaymentId && /^\d+$/.test(order.gatewayPaymentId)) {
    const rec = await reconcileMercadoPagoPayment(order.gatewayPaymentId);
    if (rec.order) {
      return {
        order: rec.order,
        synced: rec.matched,
        paid: rec.paid,
        gatewayStatus: rec.gatewayStatus,
      };
    }
  }

  const searchUrl =
    `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(order.code)}` +
    `&sort=date_created&criteria=desc&limit=5`;
  const res = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });

  if (res.ok) {
    const data = (await res.json()) as { results?: MercadoPagoPaymentResponse[] };
    const results = Array.isArray(data.results) ? data.results : [];
    const match =
      results.find((r) => r.status === "approved") ?? results[0] ?? null;
    if (match?.id) {
      const rec = await reconcileMercadoPagoPayment(String(match.id));
      if (rec.order) {
        return {
          order: rec.order,
          synced: rec.matched,
          paid: rec.paid,
          gatewayStatus: rec.gatewayStatus,
        };
      }
    }
  }

  return {
    order: serializeOrder(order),
    synced: true,
    paid: false,
    gatewayStatus: order.gatewayStatus,
  };
}

export async function testMercadoPagoConnection(): Promise<{
  ok: boolean;
  mode: "PRODUCTION" | "SANDBOX" | "DIRECT_ONLY";
  accountName: string | null;
  email: string | null;
  siteId: string | null;
  error?: string;
}> {
  const status = getPaymentGatewayStatus();
  const token = getMercadoPagoToken();
  if (!token) {
    return {
      ok: false,
      mode: "DIRECT_ONLY",
      accountName: null,
      email: null,
      siteId: null,
      error: "Variável MERCADO_PAGO_ACCESS_TOKEN não configurada.",
    };
  }

  try {
    const res = await fetch("https://api.mercadopago.com/users/me", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      return {
        ok: false,
        mode: status.mode,
        accountName: null,
        email: null,
        siteId: null,
        error: `Mercado Pago respondeu HTTP ${res.status}. Verifique o Access Token.`,
      };
    }
    const me = (await res.json()) as {
      nickname?: string;
      first_name?: string;
      last_name?: string;
      email?: string;
      site_id?: string;
    };
    const accountName =
      [me.first_name, me.last_name].filter(Boolean).join(" ").trim() ||
      me.nickname ||
      null;
    return {
      ok: true,
      mode: status.mode,
      accountName,
      email: me.email ?? null,
      siteId: me.site_id ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      mode: status.mode,
      accountName: null,
      email: null,
      siteId: null,
      error: err instanceof Error ? err.message : "Erro ao conectar ao Mercado Pago.",
    };
  }
}
