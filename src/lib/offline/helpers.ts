import {
  buildPixBrCode,
  calculateItemTotal,
  calculateOrderTotals,
  roundMoney,
} from "../domain/index.ts";
import type {
  OrderDto,
  OrderItemDto,
  PendingOfflineSale,
  ProductDto,
  SelectedModifierSnapshot,
  SplitPaymentPart,
  StoreSettingsDto,
} from "../types.ts";

export function generateClientTxId(): string {
  const ts = Date.now().toString(36);
  let rand = "";
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } else {
    rand = `${Math.floor(Math.random() * 1e9).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  }
  return `off_${ts}_${rand}`.slice(0, 64);
}

export function formatOfflineCode(seq: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  return `OFF-${String(safe).padStart(4, "0")}`;
}

export interface OfflinePreviewLineInput {
  productId: number;
  productName: string;
  prepStation: string;
  qty: number;
  unitPrice: number;
  modifiers: SelectedModifierSnapshot[];
  notes?: string;
}

export interface BuildOfflinePreviewParams {
  clientTxId: string;
  offlineCode: string;
  createdAt: string;
  channel: "PDV_BALCAO" | "MESA" | "RETIRADA";
  payNow: boolean;
  paymentMethod?: "PIX" | "CREDITO" | "DEBITO" | "DINHEIRO" | "VALE_REFEICAO" | "MISTO";
  splitPayments?: SplitPaymentPart[];
  receivedCash?: number;
  discount?: number;
  loyaltyDiscount?: number;
  applyServiceFee?: boolean;
  tableNumber?: number | null;
  tableName?: string | null;
  customerId?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  operatorName?: string | null;
  storeSettings: Pick<
    StoreSettingsDto,
    "defaultServiceFeePct" | "pixKey" | "pixMerchantName" | "pixMerchantCity"
  >;
  lines: OfflinePreviewLineInput[];
}

export function buildOfflinePreviewOrder(params: BuildOfflinePreviewParams): OrderDto {
  const items: OrderItemDto[] = params.lines.map((line, index) => {
    const calc = calculateItemTotal({
      qty: line.qty,
      unitPrice: line.unitPrice,
      modifiers: line.modifiers.map((m) => ({ priceDelta: m.priceDelta })),
    });
    return {
      id: -(index + 1),
      orderId: 0,
      productId: line.productId,
      productName: line.productName,
      prepStation: line.prepStation,
      qty: line.qty,
      unitPrice: calc.unitPrice,
      modifiersTotal: calc.modifiersTotal,
      totalPrice: calc.totalPrice,
      itemStatus: params.payNow && line.prepStation === "BALCAO" ? "ENTREGUE" : "PENDENTE",
      notes: line.notes?.trim() || null,
      modifiers: line.modifiers,
    };
  });

  const combinedDiscount = roundMoney((params.discount ?? 0) + (params.loyaltyDiscount ?? 0));
  const totals = calculateOrderTotals({
    items: items.map((it) => ({
      qty: it.qty,
      unitPrice: it.unitPrice,
      modifiersTotal: it.modifiersTotal,
    })),
    discount: combinedDiscount,
    applyServiceFee: Boolean(params.applyServiceFee),
    serviceFeeRate: params.storeSettings.defaultServiceFeePct / 100,
  });

  const effectiveMethod = params.payNow ? (params.paymentMethod ?? null) : null;

  let pixPayload: string | null = null;
  if (effectiveMethod === "PIX" && totals.total > 0 && params.storeSettings.pixKey) {
    try {
      pixPayload = buildPixBrCode({
        key: params.storeSettings.pixKey,
        merchantName: params.storeSettings.pixMerchantName,
        merchantCity: params.storeSettings.pixMerchantCity,
        amount: totals.total,
        txid: params.offlineCode.replace(/[^A-Za-z0-9]/g, ""),
        description: `Pedido ${params.offlineCode}`,
      });
    } catch {
      pixPayload = null;
    }
  }

  const changeFor =
    effectiveMethod === "DINHEIRO" &&
    params.receivedCash !== undefined &&
    Number.isFinite(params.receivedCash) &&
    params.receivedCash > 0
      ? roundMoney(params.receivedCash)
      : null;

  return {
    id: 0,
    code: params.offlineCode,
    clientTxId: params.clientTxId,
    channel: params.channel,
    status: params.payNow ? "ENTREGUE" : "ABERTO",
    paymentStatus: params.payNow ? "PAGO" : "PENDENTE",
    paymentMethod: effectiveMethod,
    paymentTiming: "ON_DELIVERY",
    gatewayProvider: effectiveMethod === "PIX" && pixPayload ? "PIX_DIRECT" : null,
    gatewayPaymentId: null,
    gatewayCheckoutUrl: null,
    gatewayStatus: null,
    pixExpiresAt: null,
    splitPayments: params.payNow && params.splitPayments ? params.splitPayments : [],
    pixPayload,
    subtotal: totals.subtotal,
    discount: totals.discount,
    serviceFee: totals.serviceFee,
    deliveryFee: 0,
    total: totals.total,
    loyaltyPointsRedeemed: 0,
    loyaltyPointsEarned: 0,
    tableId: null,
    tableNumber: params.tableNumber ?? null,
    tableName: params.tableName ?? null,
    customerId: params.customerId ?? null,
    customerName:
      params.customerName?.trim() ||
      (params.tableName ? params.tableName : "Cliente Balcão"),
    customerPhone: params.customerPhone?.trim() || null,
    deliveryStatus: null,
    deliveryZoneId: null,
    courierId: null,
    courierName: null,
    courierFee: 0,
    courierPaid: false,
    deliveryZipCode: null,
    deliveryAddress: null,
    deliveryNumber: null,
    deliveryComplement: null,
    deliveryNeighborhood: null,
    deliveryReference: null,
    changeFor,
    estimatedMinutes: null,
    trackingToken: null,
    scheduledFor: null,
    couponCode: null,
    cancelReason: null,
    notes: "Registrado em modo contingência offline (aguardando sincronização).",
    operatorName: params.operatorName ?? null,
    confirmedAt: params.createdAt,
    readyAt: null,
    dispatchedAt: null,
    deliveredAt: params.payNow ? params.createdAt : null,
    paidAt: params.payNow ? params.createdAt : null,
    canceledAt: null,
    createdAt: params.createdAt,
    updatedAt: params.createdAt,
    items,
  };
}

export function applyPendingSalesToProducts(
  products: ProductDto[],
  queue: PendingOfflineSale[],
): ProductDto[] {
  const deductions = new Map<number, number>();
  for (const sale of queue) {
    if (sale.status === "SYNCED") continue;
    for (const item of sale.previewOrder.items) {
      if (!item.productId || item.qty <= 0) continue;
      deductions.set(item.productId, roundMoney((deductions.get(item.productId) ?? 0) + item.qty));
    }
  }
  if (deductions.size === 0) return products;

  return products.map((product) => {
    if (!product.trackStock) return product;
    const used = deductions.get(product.id);
    if (!used) return product;
    return {
      ...product,
      stockQty: Math.max(0, Number((product.stockQty - used).toFixed(3))),
    };
  });
}

export function classifySyncFailure(
  status?: number,
  error?: unknown,
): "NETWORK" | "AUTH" | "VALIDATION" {
  if (status === 401 || status === 403) return "AUTH";
  if (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  ) {
    return "VALIDATION";
  }
  if (error instanceof TypeError) return "NETWORK";
  if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return "NETWORK";
  }
  return "NETWORK";
}
