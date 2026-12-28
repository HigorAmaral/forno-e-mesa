export type OrderChannel =
  | "PDV_BALCAO"
  | "MESA"
  | "QR_MESA"
  | "DELIVERY"
  | "RETIRADA"
  | "ENCOMENDA";

export type OrderStatus =
  | "AGUARDANDO_CONFIRMACAO"
  | "ABERTO"
  | "EM_PREPARO"
  | "PRONTO"
  | "ENTREGUE"
  | "CANCELADO";

export type PaymentStatus = "PENDENTE" | "PAGO" | "PARCIAL" | "ESTORNADO";

export type PaymentMethod =
  | "DINHEIRO"
  | "PIX"
  | "CREDITO"
  | "DEBITO"
  | "VALE_REFEICAO"
  | "MISTO";

export type DeliveryStatus =
  | "AGUARDANDO_CONFIRMACAO"
  | "CONFIRMADO"
  | "EM_PREPARO"
  | "PRONTO"
  | "SAIU_ENTREGA"
  | "ENTREGUE"
  | "CANCELADO";

export type ItemStatus = "PENDENTE" | "PREPARANDO" | "PRONTO" | "ENTREGUE" | "CANCELADO";

export const DELIVERY_FLOW: DeliveryStatus[] = [
  "AGUARDANDO_CONFIRMACAO",
  "CONFIRMADO",
  "EM_PREPARO",
  "PRONTO",
  "SAIU_ENTREGA",
  "ENTREGUE",
];

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  AGUARDANDO_CONFIRMACAO: "Aguardando confirmação",
  CONFIRMADO: "Confirmado",
  EM_PREPARO: "Em preparo",
  PRONTO: "Pronto p/ envio",
  SAIU_ENTREGA: "Saiu para entrega",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  AGUARDANDO_CONFIRMACAO: "Aguardando",
  ABERTO: "Aberto",
  EM_PREPARO: "Em preparo",
  PRONTO: "Pronto",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
};

export const CHANNEL_LABELS: Record<string, string> = {
  PDV_BALCAO: "Balcão",
  MESA: "Mesa",
  QR_MESA: "QR Mesa",
  DELIVERY: "Delivery",
  RETIRADA: "Retirada",
  ENCOMENDA: "Encomenda",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "PIX",
  CREDITO: "Crédito",
  DEBITO: "Débito",
  VALE_REFEICAO: "Vale Refeição",
  MISTO: "Misto",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDENTE: "Pendente",
  PAGO: "Pago",
  PARCIAL: "Parcial",
  ESTORNADO: "Estornado",
};

export const PAYMENT_TIMING_LABELS: Record<string, string> = {
  ONLINE: "Pago online",
  ON_DELIVERY: "Na entrega / retirada",
};

export const GATEWAY_STATUS_LABELS: Record<string, string> = {
  pending: "Aguardando pagamento",
  in_process: "Em análise",
  approved: "Aprovado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
};

export const PREP_STATION_LABELS: Record<string, string> = {
  BALCAO: "Balcão",
  FORNO: "Forno",
  CONFEITARIA: "Confeitaria",
  COZINHA: "Cozinha",
  BAR: "Bar / Cafeteria",
};

export function channelLabel(channel: string): string {
  return CHANNEL_LABELS[channel] ?? channel;
}

export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return "A definir";
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

export function getDeliveryFlow(isPickup: boolean): DeliveryStatus[] {
  return isPickup ? DELIVERY_FLOW.filter((s) => s !== "SAIU_ENTREGA") : DELIVERY_FLOW;
}

export function nextDeliveryStatus(
  current: string | null | undefined,
  isPickup = false,
): DeliveryStatus | null {
  const flow = getDeliveryFlow(isPickup);
  const idx = flow.indexOf((current ?? "AGUARDANDO_CONFIRMACAO") as DeliveryStatus);
  if (idx < 0 || idx >= flow.length - 1) return null;
  return flow[idx + 1];
}

export function isDeliveryTransitionValid(
  from: string | null | undefined,
  to: DeliveryStatus,
  isPickup = false,
): boolean {
  const current = (from ?? "AGUARDANDO_CONFIRMACAO") as DeliveryStatus;
  if (current === "ENTREGUE" || current === "CANCELADO") return false;
  if (to === "CANCELADO") return true;
  if (current === to) return true;
  const flow = getDeliveryFlow(isPickup);
  const fromIdx = flow.indexOf(current);
  const toIdx = flow.indexOf(to);
  if (fromIdx < 0 || toIdx < 0) return false;
  return toIdx > fromIdx;
}

export function deriveOrderStatusFromItems(
  statuses: ItemStatus[],
  currentStatus?: OrderStatus,
): OrderStatus {
  if (currentStatus === "CANCELADO") return "CANCELADO";
  const active = statuses.filter((s) => s !== "CANCELADO");
  if (active.length === 0) return currentStatus === "AGUARDANDO_CONFIRMACAO" ? "AGUARDANDO_CONFIRMACAO" : "ABERTO";
  if (active.every((s) => s === "ENTREGUE")) return "ENTREGUE";
  if (active.every((s) => s === "PRONTO" || s === "ENTREGUE")) return "PRONTO";
  if (active.some((s) => s === "PREPARANDO" || s === "PRONTO" || s === "ENTREGUE")) {
    return "EM_PREPARO";
  }
  return currentStatus === "AGUARDANDO_CONFIRMACAO" ? "AGUARDANDO_CONFIRMACAO" : "ABERTO";
}

export function minutesSince(iso: string | Date, now: Date = new Date()): number {
  const t = typeof iso === "string" ? new Date(iso).getTime() : iso.getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((now.getTime() - t) / 60000));
}

export type KdsUrgencyLevel = "normal" | "warning" | "urgent";

export function getKdsUrgencyLevel(
  createdAt: string | Date,
  now: Date = new Date(),
  warnAtMinutes = 8,
  urgentAtMinutes = 15,
): KdsUrgencyLevel {
  const mins = minutesSince(createdAt, now);
  if (mins >= urgentAtMinutes) return "urgent";
  if (mins >= warnAtMinutes) return "warning";
  return "normal";
}

export function calculateCakeBalanceDue(totalPrice: number, depositPaid: number): number {
  return Math.round((Math.max(0, totalPrice - Math.max(0, depositPaid)) + Number.EPSILON) * 100) / 100;
}
