/**
 * Análises gerenciais puras: Curva ABC e comparação de períodos.
 * Sem dependências de Node/DB — seguro para uso em testes e no cliente.
 */

export interface AbcInput {
  id: number;
  name: string;
  qty: number;
  revenue: number;
  cost: number;
}

export interface AbcRow extends AbcInput {
  margin: number;
  marginPct: number;
  sharePct: number;
  cumulativePct: number;
  klass: "A" | "B" | "C";
}

/** Classifica produtos por faturamento: A = até 80% acumulado, B = até 95%, C = restante. */
export function computeAbcCurve(items: AbcInput[]): AbcRow[] {
  const sorted = [...items].filter((i) => i.revenue > 0).sort((a, b) => b.revenue - a.revenue);
  const total = sorted.reduce((s, i) => s + i.revenue, 0);
  if (total <= 0) return [];
  let acc = 0;
  return sorted.map((i) => {
    const before = acc;
    acc += i.revenue;
    const margin = Math.round((i.revenue - i.cost * i.qty) * 100) / 100;
    return {
      ...i,
      margin,
      marginPct: i.revenue > 0 ? Math.round((margin / i.revenue) * 1000) / 10 : 0,
      sharePct: Math.round((i.revenue / total) * 1000) / 10,
      cumulativePct: Math.round((acc / total) * 1000) / 10,
      // item pertence à classe pelo acumulado ANTES dele (o primeiro sempre é A)
      klass: before < total * 0.8 ? "A" : before < total * 0.95 ? "B" : "C",
    };
  });
}

export interface PeriodComparison {
  current: number;
  previous: number;
  deltaPct: number | null;
}

export function comparePeriods(current: number, previous: number): PeriodComparison {
  const c = Math.round(current * 100) / 100;
  const p = Math.round(previous * 100) / 100;
  return {
    current: c,
    previous: p,
    deltaPct: p > 0 ? Math.round(((c - p) / p) * 1000) / 10 : null,
  };
}

export interface CashCloseTotals {
  byMethod: Record<string, number>;
  sangrias: number;
  suprimentos: number;
  estornos: number;
  salesTotal: number;
}

/** Totais para o comprovante de fechamento de caixa. */
export function summarizeCashMovements(
  movements: Array<{ type: string; paymentMethod: string; amount: number }>,
): CashCloseTotals {
  const out: CashCloseTotals = { byMethod: {}, sangrias: 0, suprimentos: 0, estornos: 0, salesTotal: 0 };
  for (const m of movements) {
    if (m.type === "SANGRIA") out.sangrias += m.amount;
    else if (m.type === "SUPRIMENTO") out.suprimentos += m.amount;
    else if (m.type === "ESTORNO") out.estornos += m.amount;
    else {
      out.byMethod[m.paymentMethod] = (out.byMethod[m.paymentMethod] ?? 0) + m.amount;
      out.salesTotal += m.amount;
    }
  }
  return out;
}
