import { formatBRL } from "./money.ts";
import { DELIVERY_STATUS_LABELS, paymentMethodLabel, type DeliveryStatus } from "./order-lifecycle.ts";

export function normalizePhoneDigits(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) {
    return digits.slice(2);
  }
  return digits;
}

export function buildWhatsAppLink(
  phone: string | null | undefined,
  message: string,
): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

export function buildOrderWhatsAppMessage(params: {
  storeName: string;
  code: string;
  channel: string;
  customerName?: string | null;
  deliveryStatus?: string | null;
  items: Array<{
    qty: number;
    productName: string;
    totalPrice: number;
    modifiersText?: string;
    notes?: string | null;
  }>;
  addressLine?: string | null;
  neighborhood?: string | null;
  reference?: string | null;
  paymentMethod?: string | null;
  changeFor?: number | null;
  total: number;
  trackingUrl?: string | null;
}): string {
  const lines: string[] = [];
  lines.push(`*${params.storeName} — Pedido ${params.code}*`);
  if (params.customerName) lines.push(`Cliente: ${params.customerName}`);
  if (params.deliveryStatus) {
    const label = DELIVERY_STATUS_LABELS[params.deliveryStatus as DeliveryStatus] ?? params.deliveryStatus;
    lines.push(`Status: *${label}*`);
  }
  lines.push("");
  lines.push("*Itens:*");
  for (const item of params.items) {
    lines.push(`• ${item.qty}x ${item.productName} (${formatBRL(item.totalPrice)})`);
    if (item.modifiersText) lines.push(`   + ${item.modifiersText}`);
    if (item.notes) lines.push(`   Obs: ${item.notes}`);
  }
  lines.push("");
  if (params.channel === "DELIVERY" && params.addressLine) {
    lines.push(`*Entrega:* ${params.addressLine}${params.neighborhood ? ` — ${params.neighborhood}` : ""}`);
    if (params.reference) lines.push(`Ref: ${params.reference}`);
  } else if (params.channel === "RETIRADA") {
    lines.push("*Modalidade:* Retirada no balcão");
  }
  lines.push(`*Pagamento:* ${paymentMethodLabel(params.paymentMethod)}`);
  if (params.paymentMethod === "DINHEIRO" && params.changeFor && params.changeFor > 0) {
    lines.push(`Troco para: ${formatBRL(params.changeFor)}`);
  }
  lines.push(`*Total: ${formatBRL(params.total)}*`);
  if (params.trackingUrl) {
    lines.push("");
    lines.push(`Acompanhe ao vivo: ${params.trackingUrl}`);
  }
  return lines.join("\n");
}
