import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPixBrCode,
  verifyPixBrCodeCrc,
  calculateItemTotal,
  calculateOrderTotals,
  resolveDeliveryFee,
  evaluateCoupon,
  validateSplitPayments,
  computeIngredientDeductions,
  nextDeliveryStatus,
  getDeliveryFlow,
  deriveOrderStatusFromItems,
  evaluateStoreOpenStatus,
  computeFinancialDre,
  calculateProductRecipeCost,
  calculateMarginPercentage,
  buildOrderWhatsAppMessage,
  normalizePhone,
  isSafeProductImageUrl,
  csvCell,
} from "../domain/index.ts";
import {
  hashSecret,
  verifySecret,
  signSessionPayload,
  verifySessionPayload,
  checkRateLimit,
} from "../../server/auth/crypto.ts";
import crypto from "node:crypto";
import { resolveRoutePolicy, sanitizeNextPath } from "../../server/auth/route-policy.ts";
import {
  mapMercadoPagoPaymentMethod,
  verifyMercadoPagoWebhookSignature,
} from "../../server/services/payment-helpers.ts";
import { canAccessSection, hasAnyRole, defaultRouteForRole } from "../rbac.ts";

test("calculateItemTotal e calculateOrderTotals calculam modificadores e taxa de servico", () => {
  const line = calculateItemTotal({
    qty: 2,
    unitPrice: 15,
    modifiers: [{ priceDelta: 4.5 }, { priceDelta: 3.5 }],
  });
  assert.equal(line.modifiersTotal, 8);
  assert.equal(line.totalPrice, 46);

  const totals = calculateOrderTotals({
    items: [{ qty: 2, unitPrice: 15, modifiersTotal: 8 }, { qty: 1, unitPrice: 20 }],
    discount: 10,
    applyServiceFee: true,
    serviceFeeRate: 0.1,
    deliveryFee: 5,
  });
  assert.equal(totals.subtotal, 66);
  assert.equal(totals.discount, 10);
  assert.equal(totals.serviceFee, 5.6);
  assert.equal(totals.deliveryFee, 5);
  assert.equal(totals.total, 66.6);
});

test("evaluateCoupon valida expiracao, limite de uso, canal e primeiro pedido", () => {
  const baseCoupon = {
    code: "VIP10",
    label: "10% OFF",
    type: "PERCENT",
    value: 10,
    maxDiscount: 20,
    minOrder: 50,
    applicableChannel: "DELIVERY",
    firstOrderOnly: true,
    maxUses: 10,
    usageCount: 2,
    expiresAt: new Date(Date.now() + 86400000),
    isActive: true,
  };

  const ok = evaluateCoupon({ coupon: baseCoupon, subtotal: 100, channel: "DELIVERY", isFirstOrder: true });
  assert.equal(ok.valid, true);
  assert.equal(ok.discount, 10);

  const wrongChannel = evaluateCoupon({ coupon: baseCoupon, subtotal: 100, channel: "RETIRADA", isFirstOrder: true });
  assert.equal(wrongChannel.valid, false);

  const notFirst = evaluateCoupon({ coupon: baseCoupon, subtotal: 100, channel: "DELIVERY", isFirstOrder: false });
  assert.equal(notFirst.valid, false);

  const expired = evaluateCoupon({
    coupon: { ...baseCoupon, expiresAt: new Date(Date.now() - 1000) },
    subtotal: 100,
    channel: "DELIVERY",
    isFirstOrder: true,
  });
  assert.equal(expired.valid, false);

  const maxed = evaluateCoupon({
    coupon: { ...baseCoupon, usageCount: 10 },
    subtotal: 100,
    channel: "DELIVERY",
    isFirstOrder: true,
  });
  assert.equal(maxed.valid, false);

  assert.equal(resolveDeliveryFee({ zoneFee: 8, subtotal: 160, freeAbove: 150 }), 0);
  assert.equal(resolveDeliveryFee({ zoneFee: 8, subtotal: 100, freeAbove: 150 }), 8);
});

test("buildPixBrCode gera BR Code EMVCo valido com CRC-16/CCITT-FALSE", () => {
  const payload = buildPixBrCode({
    key: "contato@fornoemesa.com.br",
    merchantName: "Forno & Mesa Ltda",
    merchantCity: "São Paulo",
    amount: 70.9,
    txid: "PED-0004",
    description: "Pedido PED-0004",
  });
  assert.ok(payload.startsWith("000201"));
  assert.ok(payload.includes("br.gov.bcb.pix"));
  assert.ok(payload.includes("540570.90"));
  assert.ok(payload.includes("5303986"));
  assert.ok(payload.includes("5802BR"));
  assert.equal(verifyPixBrCodeCrc(payload), true);
  assert.equal(verifyPixBrCodeCrc(`${payload.slice(0, -1)}0`), false);
});

test("delivery state machine e KDS status derivation", () => {
  assert.deepEqual(getDeliveryFlow(true), [
    "AGUARDANDO_CONFIRMACAO",
    "CONFIRMADO",
    "EM_PREPARO",
    "PRONTO",
    "ENTREGUE",
  ]);
  assert.equal(nextDeliveryStatus("AGUARDANDO_CONFIRMACAO", false), "CONFIRMADO");
  assert.equal(nextDeliveryStatus("PRONTO", false), "SAIU_ENTREGA");
  assert.equal(nextDeliveryStatus("PRONTO", true), "ENTREGUE");
  assert.equal(deriveOrderStatusFromItems(["PENDENTE", "PREPARANDO"]), "EM_PREPARO");
  assert.equal(deriveOrderStatusFromItems(["PRONTO", "ENTREGUE"]), "PRONTO");
  assert.equal(deriveOrderStatusFromItems(["ENTREGUE", "ENTREGUE"]), "ENTREGUE");
  assert.equal(deriveOrderStatusFromItems(["CANCELADO", "PRONTO"]), "PRONTO");
});

test("schedule evaluator respeita pausa manual e janela semanal", () => {
  const paused = evaluateStoreOpenStatus({
    manualOpen: false,
    closedMessage: "Voltamos às 18h",
  });
  assert.equal(paused.isOpen, false);
  assert.equal(paused.reason, "MANUAL_PAUSE");
  assert.equal(paused.message, "Voltamos às 18h");

  // Tuesday 2026-12-29 14:00 UTC => 11:00 America/Sao_Paulo (open)
  const schedule = JSON.stringify({
    mon: { enabled: false, open: "07:00", close: "22:00" },
    tue: { enabled: true, open: "08:00", close: "20:00" },
    wed: { enabled: true, open: "08:00", close: "20:00" },
    thu: { enabled: true, open: "08:00", close: "20:00" },
    fri: { enabled: true, open: "08:00", close: "20:00" },
    sat: { enabled: true, open: "08:00", close: "20:00" },
    sun: { enabled: true, open: "08:00", close: "20:00" },
  });
  const openNow = evaluateStoreOpenStatus({
    manualOpen: true,
    businessHoursJson: schedule,
    now: new Date("2026-12-29T14:00:00Z"),
  });
  assert.equal(openNow.isOpen, true);

  // Tuesday 2026-12-29 03:30 UTC => 00:30 America/Sao_Paulo (closed)
  const closedNow = evaluateStoreOpenStatus({
    manualOpen: true,
    businessHoursJson: schedule,
    now: new Date("2026-12-29T03:30:00Z"),
  });
  assert.equal(closedNow.isOpen, false);
  assert.equal(closedNow.reason, "OUTSIDE_HOURS");
});

test("computeFinancialDre filtra por paymentStatus PAGO e inclui repasse de motoboys", () => {
  const cost = calculateProductRecipeCost([{ qtyRequired: 0.2, costPerUnit: 50 }]);
  assert.equal(cost, 10);
  assert.equal(calculateMarginPercentage(40, cost), 75);

  const dre = computeFinancialDre({
    orders: [
      {
        status: "ENTREGUE",
        paymentStatus: "PAGO",
        paymentMethod: "CREDITO",
        subtotal: 100,
        discount: 0,
        serviceFee: 0,
        deliveryFee: 10,
        total: 110,
        courierId: 1,
        courierFee: 6,
        courierPaid: false,
        items: [{ productId: 1, qty: 2, totalPrice: 100 }],
      },
      {
        status: "AGUARDANDO_CONFIRMACAO",
        paymentStatus: "PENDENTE",
        paymentMethod: "PIX",
        subtotal: 50,
        discount: 0,
        serviceFee: 0,
        deliveryFee: 5,
        total: 55,
        items: [{ productId: 1, qty: 1, totalPrice: 50 }],
      },
    ],
    productCostById: new Map([[1, 10]]),
    cakeOrders: [{ totalPrice: 300, depositPaid: 100, status: "CONFIRMADA" }],
    entries: [{ type: "DESPESA", amount: 40, status: "PAGO" }],
  });

  assert.equal(dre.ordersRevenue, 110);
  assert.equal(dre.estimatedCmv, 20);
  assert.equal(dre.courierPayoutsPending, 6);
  assert.equal(dre.cakeDepositsReceived, 100);
  assert.equal(dre.operatingExpensesPaid, 40);
  assert.equal(dre.receivablesPending, 255); // 200 cake balance + 55 open order
});

test("split payments, ingredient deductions, whatsapp e validation", () => {
  assert.equal(
    validateSplitPayments(100, [
      { method: "PIX", amount: 60 },
      { method: "DINHEIRO", amount: 40 },
    ]).valid,
    true,
  );
  assert.equal(validateSplitPayments(100, [{ method: "PIX", amount: 50 }]).valid, false);

  const ded = computeIngredientDeductions(
    [{ productId: 1, qty: 3 }],
    [{ productId: 1, ingredientId: 5, qtyRequired: 0.15 }],
  );
  assert.equal(ded.get(5), 0.45);

  const msg = buildOrderWhatsAppMessage({
    storeName: "Forno & Mesa",
    code: "PED-0010",
    channel: "DELIVERY",
    items: [{ qty: 1, productName: "Cappuccino", totalPrice: 15, modifiersText: "Leite de Aveia" }],
    paymentMethod: "PIX",
    total: 20,
  });
  assert.ok(msg.includes("PED-0010"));
  assert.ok(msg.includes("Leite de Aveia"));
  assert.equal(normalizePhone("+55 (11) 98888-7777"), "11988887777");
  assert.equal(isSafeProductImageUrl("/images/products/croissant.jpg"), true);
  assert.equal(isSafeProductImageUrl("javascript:alert(1)"), false);
  assert.equal(csvCell("=SUM(A1:A2)"), "\"'=SUM(A1:A2)\"");
});

test("auth crypto, rate limit e RBAC route policy", () => {
  const hash = hashSecret("segredo2026");
  assert.equal(verifySecret("segredo2026", hash), true);
  assert.equal(verifySecret("errada", hash), false);

  const token = signSessionPayload({ userId: 1, role: "ADMIN", exp: Date.now() + 60000 });
  const parsed = verifySessionPayload<{ userId: number; role: string; exp?: number }>(token);
  assert.equal(parsed?.userId, 1);
  assert.equal(verifySessionPayload(`${token}x`), null);

  const rlKey = `test-${Date.now()}`;
  assert.equal(checkRateLimit(rlKey, 2, 10000).allowed, true);
  assert.equal(checkRateLimit(rlKey, 2, 10000).allowed, true);
  assert.equal(checkRateLimit(rlKey, 2, 10000).allowed, false);

  assert.equal(resolveRoutePolicy("/").access, "public");
  assert.equal(resolveRoutePolicy("/admin/login").access, "public");
  assert.equal(resolveRoutePolicy("/admin/financeiro").access, "operator");
  const finPolicy = resolveRoutePolicy("/api/admin/finance", "GET");
  assert.equal(finPolicy.access, "operator");
  assert.deepEqual(
    finPolicy.access === "operator" ? finPolicy.allowedRoles : [],
    ["ADMIN", "GERENTE"],
  );
  assert.equal(resolveRoutePolicy("/api/orders", "POST").access, "public");
  assert.equal(resolveRoutePolicy("/api/unknown-private", "GET").access, "operator");
  assert.equal(sanitizeNextPath("//evil.com"), "/admin");
  assert.equal(canAccessSection("COZINHA", "financeiro"), false);
  assert.equal(canAccessSection("COZINHA", "kds"), true);
  assert.equal(hasAnyRole("CAIXA", ["ADMIN", "GERENTE"]), false);
  assert.equal(defaultRouteForRole("COZINHA"), "/admin/kds");
});

test("pagamento online: assinatura webhook Mercado Pago, mapeamento e RBAC", () => {
  assert.equal(mapMercadoPagoPaymentMethod("bank_transfer", "pix"), "PIX");
  assert.equal(mapMercadoPagoPaymentMethod("credit_card", "visa"), "CREDITO");
  assert.equal(mapMercadoPagoPaymentMethod("debit_card", "master"), "DEBITO");
  assert.equal(mapMercadoPagoPaymentMethod(null, "pix"), "PIX");

  const secret = "webhook-secret-test-2026";
  const dataId = "123456789";
  const requestId = "req-abc-123";
  const ts = "1735390000";
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const v1 = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  const xSignature = `ts=${ts},v1=${v1}`;

  assert.equal(
    verifyMercadoPagoWebhookSignature({ xSignature, xRequestId: requestId, dataId, secret }),
    true,
  );
  assert.equal(
    verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${v1.slice(0, -1)}${v1.endsWith("0") ? "1" : "0"}`,
      xRequestId: requestId,
      dataId,
      secret,
    }),
    false,
  );
  assert.equal(
    verifyMercadoPagoWebhookSignature({ xSignature, xRequestId: requestId, dataId, secret: "wrong" }),
    false,
  );

  assert.equal(resolveRoutePolicy("/api/webhooks/mercadopago", "POST").access, "public");
  assert.equal(resolveRoutePolicy("/api/payments/sync", "POST").access, "public");

  const qrPolicy = resolveRoutePolicy("/api/admin/payments/pix-qr", "POST");
  assert.equal(qrPolicy.access, "operator");
  assert.deepEqual(
    qrPolicy.access === "operator" ? qrPolicy.allowedRoles : [],
    ["ADMIN", "GERENTE", "CAIXA", "GARCOM"],
  );

  const testGwPolicy = resolveRoutePolicy("/api/admin/payments/test-gateway", "POST");
  assert.equal(testGwPolicy.access, "operator");
  assert.deepEqual(
    testGwPolicy.access === "operator" ? testGwPolicy.allowedRoles : [],
    ["ADMIN", "GERENTE"],
  );

  const cakePatchPolicy = resolveRoutePolicy("/api/admin/cakes", "PATCH");
  assert.equal(cakePatchPolicy.access, "operator");
  assert.equal(
    cakePatchPolicy.access === "operator" ? hasAnyRole("CAIXA", cakePatchPolicy.allowedRoles) : false,
    true,
  );
});
