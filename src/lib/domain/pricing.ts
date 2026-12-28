import { formatBRL, roundMoney } from "./money.ts";

export interface SelectedModifierInput {
  priceDelta: number;
}

export interface OrderLineInput {
  qty: number;
  unitPrice: number;
  modifiersTotal?: number;
}

export interface OrderTotalsResult {
  subtotal: number;
  discount: number;
  serviceFee: number;
  deliveryFee: number;
  total: number;
}

export const FREE_DELIVERY_ABOVE_DEFAULT = 150;

export function calculateModifiersTotal(modifiers: SelectedModifierInput[]): number {
  return roundMoney(
    modifiers.reduce((sum, mod) => sum + Math.max(0, mod.priceDelta), 0),
  );
}

export function calculateItemTotal(params: {
  qty: number;
  unitPrice: number;
  modifiers?: SelectedModifierInput[];
  modifiersTotal?: number;
}): { unitPrice: number; modifiersTotal: number; totalPrice: number } {
  const unitPrice = roundMoney(Math.max(0, params.unitPrice));
  const modifiersTotal =
    params.modifiers !== undefined
      ? calculateModifiersTotal(params.modifiers)
      : roundMoney(Math.max(0, params.modifiersTotal ?? 0));
  const qty = Math.max(0, params.qty);
  const totalPrice = roundMoney((unitPrice + modifiersTotal) * qty);
  return { unitPrice, modifiersTotal, totalPrice };
}

export function calculateOrderTotals(params: {
  items: OrderLineInput[];
  discount?: number;
  applyServiceFee?: boolean;
  serviceFeeRate?: number;
  deliveryFee?: number;
}): OrderTotalsResult {
  const subtotal = roundMoney(
    params.items.reduce((acc, item) => {
      const unitWithMods = Math.max(0, item.unitPrice) + Math.max(0, item.modifiersTotal ?? 0);
      return acc + Math.max(0, item.qty) * unitWithMods;
    }, 0),
  );
  const rawDiscount = Math.max(0, params.discount ?? 0);
  const discount = roundMoney(Math.min(rawDiscount, subtotal));
  const netAfterDiscount = roundMoney(subtotal - discount);
  const rate = params.serviceFeeRate ?? 0.1;
  const serviceFee = params.applyServiceFee ? roundMoney(netAfterDiscount * rate) : 0;
  const deliveryFee = roundMoney(Math.max(0, params.deliveryFee ?? 0));
  const total = roundMoney(netAfterDiscount + serviceFee + deliveryFee);

  return { subtotal, discount, serviceFee, deliveryFee, total };
}

export function resolveDeliveryFee(params: {
  zoneFee: number;
  subtotal: number;
  freeAbove?: number | null;
}): number {
  if (params.freeAbove && params.freeAbove > 0 && params.subtotal >= params.freeAbove) {
    return 0;
  }
  return roundMoney(Math.max(0, params.zoneFee));
}

export function missingForMinimumOrder(subtotal: number, minOrder: number): number {
  return roundMoney(Math.max(0, minOrder - subtotal));
}

export function estimateDeliveryMinutes(params: {
  prepMinutes: number[];
  zoneEtaMinutes?: number;
  isPickup?: boolean;
  defaultPrepMinutes?: number;
}): number {
  const prep = params.prepMinutes.length
    ? Math.max(...params.prepMinutes)
    : (params.defaultPrepMinutes ?? 15);
  const travel = params.isPickup ? 0 : Math.max(0, params.zoneEtaMinutes ?? 30);
  return Math.max(10, Math.round(prep + travel));
}

export interface CouponCandidate {
  code: string;
  label: string;
  type: string; // PERCENT | FIXED | FREE_DELIVERY
  value: number;
  maxDiscount?: number | null;
  minOrder?: number;
  applicableChannel?: string; // ALL | DELIVERY | RETIRADA
  firstOrderOnly?: boolean;
  maxUses?: number | null;
  usageCount?: number;
  expiresAt?: string | Date | null;
  isActive: boolean;
}

export interface CouponEvaluationResult {
  valid: boolean;
  code: string;
  discount: number;
  freeDelivery: boolean;
  label: string;
  error?: string;
}

export function evaluateCoupon(params: {
  coupon: CouponCandidate | null | undefined;
  subtotal: number;
  channel: string;
  isFirstOrder?: boolean;
  now?: Date;
}): CouponEvaluationResult {
  const { coupon, channel } = params;
  const now = params.now ?? new Date();

  if (!coupon) {
    return {
      valid: false,
      code: "",
      discount: 0,
      freeDelivery: false,
      label: "",
      error: "Cupom inválido ou não encontrado.",
    };
  }

  const normalized = coupon.code.trim().toUpperCase();
  if (!coupon.isActive) {
    return {
      valid: false,
      code: normalized,
      discount: 0,
      freeDelivery: false,
      label: coupon.label,
      error: "Este cupom está inativo no momento.",
    };
  }

  if (coupon.expiresAt) {
    const exp = typeof coupon.expiresAt === "string" ? new Date(coupon.expiresAt) : coupon.expiresAt;
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < now.getTime()) {
      return {
        valid: false,
        code: normalized,
        discount: 0,
        freeDelivery: false,
        label: coupon.label,
        error: `O cupom ${normalized} expirou.`,
      };
    }
  }

  if (
    coupon.maxUses !== null &&
    coupon.maxUses !== undefined &&
    coupon.maxUses > 0 &&
    (coupon.usageCount ?? 0) >= coupon.maxUses
  ) {
    return {
      valid: false,
      code: normalized,
      discount: 0,
      freeDelivery: false,
      label: coupon.label,
      error: `O cupom ${normalized} atingiu o limite máximo de usos.`,
    };
  }

  const applicable = (coupon.applicableChannel ?? "ALL").toUpperCase();
  if (applicable !== "ALL" && applicable !== channel.toUpperCase()) {
    return {
      valid: false,
      code: normalized,
      discount: 0,
      freeDelivery: false,
      label: coupon.label,
      error: `O cupom ${normalized} é válido apenas para ${applicable === "DELIVERY" ? "Delivery" : "Retirada"}.`,
    };
  }

  if (coupon.firstOrderOnly && params.isFirstOrder === false) {
    return {
      valid: false,
      code: normalized,
      discount: 0,
      freeDelivery: false,
      label: coupon.label,
      error: `O cupom ${normalized} é exclusivo para o primeiro pedido.`,
    };
  }

  const sub = Math.max(0, roundMoney(params.subtotal));
  const minOrder = Math.max(0, coupon.minOrder ?? 0);
  if (sub < minOrder) {
    return {
      valid: false,
      code: normalized,
      discount: 0,
      freeDelivery: false,
      label: coupon.label,
      error: `Cupom ${normalized} exige pedido mínimo de ${formatBRL(minOrder)}.`,
    };
  }

  if (coupon.type === "FREE_DELIVERY") {
    return {
      valid: true,
      code: normalized,
      discount: 0,
      freeDelivery: true,
      label: coupon.label || "Frete Grátis",
    };
  }

  if (coupon.type === "PERCENT") {
    let discount = roundMoney((sub * Math.max(0, coupon.value)) / 100);
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
    return {
      valid: true,
      code: normalized,
      discount: Math.min(sub, roundMoney(discount)),
      freeDelivery: false,
      label: coupon.label,
    };
  }

  const fixedDiscount = Math.min(sub, roundMoney(Math.max(0, coupon.value)));
  return {
    valid: true,
    code: normalized,
    discount: fixedDiscount,
    freeDelivery: false,
    label: coupon.label,
  };
}

export interface SplitPaymentValidation {
  valid: boolean;
  sum: number;
  remaining: number;
  error?: string;
}

export function validateSplitPayments(
  total: number,
  payments: Array<{ method: string; amount: number }>,
): SplitPaymentValidation {
  const safeTotal = roundMoney(Math.max(0, total));
  if (payments.length === 0) {
    return {
      valid: false,
      sum: 0,
      remaining: safeTotal,
      error: "Informe ao menos uma forma de pagamento.",
    };
  }
  for (const part of payments) {
    if (!Number.isFinite(part.amount) || part.amount <= 0) {
      return {
        valid: false,
        sum: 0,
        remaining: safeTotal,
        error: "Todos os valores do pagamento dividido devem ser maiores que zero.",
      };
    }
  }
  const sum = roundMoney(payments.reduce((acc, p) => acc + p.amount, 0));
  const remaining = roundMoney(safeTotal - sum);
  if (Math.abs(remaining) > 0.02) {
    return {
      valid: false,
      sum,
      remaining,
      error:
        remaining > 0
          ? `Faltam ${formatBRL(remaining)} para completar o total.`
          : `Valor informado excede o total em ${formatBRL(Math.abs(remaining))}.`,
    };
  }
  return { valid: true, sum, remaining: 0 };
}

export function computeIngredientDeductions(
  orderedItems: Array<{ productId: number | null; qty: number }>,
  recipes: Array<{ productId: number; ingredientId: number; qtyRequired: number }>,
): Map<number, number> {
  const deductions = new Map<number, number>();
  for (const line of orderedItems) {
    if (!line.productId || line.qty <= 0) continue;
    for (const recipe of recipes) {
      if (recipe.productId !== line.productId) continue;
      const prev = deductions.get(recipe.ingredientId) ?? 0;
      deductions.set(recipe.ingredientId, Number((prev + recipe.qtyRequired * line.qty).toFixed(4)));
    }
  }
  return deductions;
}
