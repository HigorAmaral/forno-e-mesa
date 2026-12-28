import test from "node:test";
import assert from "node:assert/strict";
import { computeAbcCurve, comparePeriods, summarizeCashMovements } from "../domain/analytics.ts";

test("Curva ABC classifica por faturamento acumulado", () => {
  const rows = computeAbcCurve([
    { id: 1, name: "A", qty: 10, revenue: 800, cost: 20 },
    { id: 2, name: "B", qty: 5, revenue: 150, cost: 10 },
    { id: 3, name: "C", qty: 2, revenue: 50, cost: 10 },
    { id: 4, name: "Zero", qty: 0, revenue: 0, cost: 1 },
  ]);
  assert.deepEqual(rows.map((r) => r.klass), ["A", "B", "C"]);
  assert.equal(rows[0].margin, 600);
  assert.equal(rows[2].cumulativePct, 100);
});

test("comparePeriods calcula variação e evita divisão por zero", () => {
  assert.equal(comparePeriods(150, 100).deltaPct, 50);
  assert.equal(comparePeriods(50, 0).deltaPct, null);
});

test("summarizeCashMovements separa formas de pagamento e sangrias", () => {
  const t = summarizeCashMovements([
    { type: "VENDA", paymentMethod: "PIX", amount: 30 },
    { type: "VENDA", paymentMethod: "DINHEIRO", amount: 20 },
    { type: "SANGRIA", paymentMethod: "DINHEIRO", amount: 10 },
    { type: "SUPRIMENTO", paymentMethod: "DINHEIRO", amount: 5 },
  ]);
  assert.equal(t.salesTotal, 50);
  assert.equal(t.byMethod.PIX, 30);
  assert.equal(t.sangrias, 10);
  assert.equal(t.suprimentos, 5);
});
