import { roundMoney } from "./money.ts";
import { calculateCakeBalanceDue } from "./order-lifecycle.ts";

export function calculateCardFeeRate(
  paymentMethod: string | null | undefined,
  creditRate = 0.032,
  debitRate = 0.016,
): number {
  if (paymentMethod === "CREDITO") return creditRate;
  if (paymentMethod === "DEBITO") return debitRate;
  if (paymentMethod === "VALE_REFEICAO") return 0.049;
  return 0;
}

export function calculateProductRecipeCost(
  recipeItems: Array<{ qtyRequired: number; costPerUnit: number }>,
): number {
  return roundMoney(
    recipeItems.reduce(
      (sum, item) => sum + Math.max(0, item.qtyRequired) * Math.max(0, item.costPerUnit),
      0,
    ),
  );
}

export function calculateMarginPercentage(price: number, cost: number): number {
  if (price <= 0) return 0;
  return roundMoney(((price - Math.max(0, cost)) / price) * 100);
}

export interface FinancialDreSummary {
  ordersRevenue: number;
  extraRevenuePaid: number;
  cakeDepositsReceived: number;
  grossRevenue: number;
  discountsTotal: number;
  serviceFeesTotal: number;
  deliveryFeesTotal: number;
  cardFeesEstimated: number;
  estimatedCmv: number;
  courierPayoutsPending: number;
  contributionMargin: number;
  operatingExpensesPaid: number;
  operatingExpensesPending: number;
  receivablesPending: number;
  netProfit: number;
  netMarginPct: number;
}

export function computeFinancialDre(params: {
  orders: Array<{
    status: string;
    paymentStatus: string;
    paymentMethod: string | null;
    splitPaymentsJson?: string | null;
    subtotal: number;
    discount: number;
    serviceFee: number;
    deliveryFee: number;
    total: number;
    courierFee?: number;
    courierPaid?: boolean;
    courierId?: number | null;
    items: Array<{ productId: number | null; qty: number; totalPrice: number }>;
  }>;
  productCostById: Map<number, number>;
  cakeOrders: Array<{
    totalPrice: number;
    depositPaid: number;
    status: string;
  }>;
  entries: Array<{
    type: string;
    amount: number;
    status: string;
  }>;
  creditCardFeeRate?: number;
  debitCardFeeRate?: number;
}): FinancialDreSummary {
  const creditRate = params.creditCardFeeRate ?? 0.032;
  const debitRate = params.debitCardFeeRate ?? 0.016;

  const validOrders = params.orders.filter((o) => o.status !== "CANCELADO");
  const paidOrders = validOrders.filter((o) => o.paymentStatus === "PAGO");
  const openOrders = validOrders.filter((o) => o.paymentStatus !== "PAGO");

  const ordersRevenue = roundMoney(paidOrders.reduce((s, o) => s + o.total, 0));
  const discountsTotal = roundMoney(paidOrders.reduce((s, o) => s + o.discount, 0));
  const serviceFeesTotal = roundMoney(paidOrders.reduce((s, o) => s + o.serviceFee, 0));
  const deliveryFeesTotal = roundMoney(paidOrders.reduce((s, o) => s + o.deliveryFee, 0));

  const cardFeesEstimated = roundMoney(
    paidOrders.reduce((sum, o) => {
      if (o.paymentMethod === "MISTO" && o.splitPaymentsJson) {
        try {
          const parts = JSON.parse(o.splitPaymentsJson) as Array<{ method: string; amount: number }>;
          if (Array.isArray(parts)) {
            return (
              sum +
              parts.reduce(
                (ps, p) => ps + p.amount * calculateCardFeeRate(p.method, creditRate, debitRate),
                0,
              )
            );
          }
        } catch {
          // ignore malformed split json
        }
      }
      return sum + o.total * calculateCardFeeRate(o.paymentMethod, creditRate, debitRate);
    }, 0),
  );

  let estimatedCmv = 0;
  for (const order of paidOrders) {
    for (const item of order.items) {
      const unitCost =
        item.productId !== null ? (params.productCostById.get(item.productId) ?? 0) : 0;
      if (unitCost > 0) {
        estimatedCmv += unitCost * item.qty;
      } else {
        estimatedCmv += item.totalPrice * 0.3;
      }
    }
  }
  estimatedCmv = roundMoney(estimatedCmv);

  const courierPayoutsPending = roundMoney(
    validOrders
      .filter((o) => o.courierId && !o.courierPaid && (o.courierFee ?? 0) > 0)
      .reduce((s, o) => s + (o.courierFee ?? 0), 0),
  );

  const cakeDepositsReceived = roundMoney(
    params.cakeOrders
      .filter((c) => c.status !== "CANCELADA")
      .reduce((s, c) => s + Math.max(0, c.depositPaid), 0),
  );
  const cakePendingBalance = roundMoney(
    params.cakeOrders
      .filter((c) => c.status !== "ENTREGUE" && c.status !== "CANCELADA")
      .reduce((s, c) => s + calculateCakeBalanceDue(c.totalPrice, c.depositPaid), 0),
  );

  const extraRevenuePaid = roundMoney(
    params.entries
      .filter((e) => e.type === "RECEITA" && e.status === "PAGO")
      .reduce((s, e) => s + e.amount, 0),
  );
  const extraRevenuePending = roundMoney(
    params.entries
      .filter((e) => e.type === "RECEITA" && e.status !== "PAGO")
      .reduce((s, e) => s + e.amount, 0),
  );

  const operatingExpensesPaid = roundMoney(
    params.entries
      .filter((e) => e.type === "DESPESA" && e.status === "PAGO")
      .reduce((s, e) => s + e.amount, 0),
  );
  const operatingExpensesPending = roundMoney(
    params.entries
      .filter((e) => e.type === "DESPESA" && e.status !== "PAGO")
      .reduce((s, e) => s + e.amount, 0),
  );

  const openOrdersPending = roundMoney(openOrders.reduce((s, o) => s + o.total, 0));

  const grossRevenue = roundMoney(ordersRevenue + extraRevenuePaid + cakeDepositsReceived);
  const contributionMargin = roundMoney(
    grossRevenue - cardFeesEstimated - estimatedCmv - courierPayoutsPending,
  );
  const netProfit = roundMoney(contributionMargin - operatingExpensesPaid);
  const netMarginPct = grossRevenue > 0 ? roundMoney((netProfit / grossRevenue) * 100) : 0;
  const receivablesPending = roundMoney(
    extraRevenuePending + cakePendingBalance + openOrdersPending,
  );

  return {
    ordersRevenue,
    extraRevenuePaid,
    cakeDepositsReceived,
    grossRevenue,
    discountsTotal,
    serviceFeesTotal,
    deliveryFeesTotal,
    cardFeesEstimated,
    estimatedCmv,
    courierPayoutsPending,
    contributionMargin,
    operatingExpensesPaid,
    operatingExpensesPending,
    receivablesPending,
    netProfit,
    netMarginPct,
  };
}

export function computeSalesByHour(
  orders: Array<{
    status: string;
    paymentStatus: string;
    total: number;
    paidAt: string | Date | null;
    createdAt: string | Date;
  }>,
  timeZone = "America/Sao_Paulo",
): number[] {
  const buckets = Array.from({ length: 24 }, () => 0);
  const hourFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    hour12: false,
  });
  for (const o of orders) {
    if (o.status === "CANCELADO" || o.paymentStatus !== "PAGO") continue;
    const d = new Date(o.paidAt ?? o.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const hourRaw = Number(hourFormatter.format(d));
    const hour = Number.isFinite(hourRaw) ? hourRaw % 24 : d.getHours();
    buckets[hour] = roundMoney(buckets[hour] + o.total);
  }
  return buckets;
}
