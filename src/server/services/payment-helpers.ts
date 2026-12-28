import crypto from "node:crypto";
import { safeEqualString } from "../auth/crypto.ts";

export function mapMercadoPagoPaymentMethod(
  paymentTypeId?: string | null,
  paymentMethodId?: string | null,
): "PIX" | "CREDITO" | "DEBITO" {
  const method = (paymentMethodId ?? "").trim().toLowerCase();
  const type = (paymentTypeId ?? "").trim().toLowerCase();
  if (method === "pix" || type === "bank_transfer") {
    return "PIX";
  }
  if (type === "debit_card") {
    return "DEBITO";
  }
  if (type === "credit_card") {
    return "CREDITO";
  }
  return "PIX";
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
  secret: string;
}): boolean {
  const secret = params.secret.trim();
  if (!secret || !params.xSignature || !params.dataId) return false;

  const parts = params.xSignature.split(",");
  let ts = "";
  let v1 = "";
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === "ts") ts = val;
    if (key === "v1") v1 = val;
  }
  if (!ts || !v1) return false;

  const manifest = `id:${params.dataId.trim()};request-id:${(params.xRequestId ?? "").trim()};ts:${ts};`;
  const expected = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqualString(v1.toLowerCase(), expected.toLowerCase());
}

export function isPublicHttpsOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
