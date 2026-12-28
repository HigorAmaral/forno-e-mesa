"use client";

import { useState } from "react";
import { Bike, CheckCircle2, Download, Plus } from "lucide-react";
import { formatBRL, type AbcRow, type FinancialDreSummary, type PeriodComparison } from "@/lib/domain";
import type { CourierSettlementSummary, FinancialEntryDto } from "@/lib/types";

export interface FinanceAnalytics {
  abc: AbcRow[];
  comparison: { week: PeriodComparison; month: PeriodComparison };
  losses: Array<{ id: number; name: string; qty: number; cost: number; reason: string; createdAt: string }>;
  lossesTotal: number;
}

function DeltaBadge({ label, c }: { label: string; c: PeriodComparison }) {
  const up = (c.deltaPct ?? 0) >= 0;
  return (
    <div className="surface-card p-5">
      <p className="text-xs font-bold uppercase text-[var(--text-muted)]">{label}</p>
      <p className="font-mono-num mt-1 text-2xl font-bold">{formatBRL(c.current)}</p>
      <p className="text-[11px] text-[var(--text-secondary)]">
        Anterior: {formatBRL(c.previous)} ·{" "}
        <strong className={up ? "text-[var(--accent-success)]" : "text-[var(--accent-danger)]"}>
          {c.deltaPct === null ? "sem base" : `${up ? "▲" : "▼"} ${Math.abs(c.deltaPct).toFixed(1)}%`}
        </strong>
      </p>
    </div>
  );
}

export function FinanceClient({
  initialDre,
  initialEntries,
  initialSettlements,
  menuEngineering,
  analytics,
}: {
  initialDre: FinancialDreSummary;
  initialEntries: FinancialEntryDto[];
  initialSettlements: CourierSettlementSummary[];
  menuEngineering: Array<{ id: number; name: string; price: number; cost: number; marginPct: number }>;
  analytics: FinanceAnalytics;
}) {
  const [dre, setDre] = useState(initialDre);
  const [entries, setEntries] = useState(initialEntries);
  const [settlements, setSettlements] = useState(initialSettlements);
  const [form, setForm] = useState({
    type: "DESPESA",
    category: "FORNECEDOR",
    description: "",
    amount: "",
    dueDate: new Date().toISOString().slice(0, 10),
    status: "PENDENTE",
  });
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  async function refresh() {
    const res = await fetch("/api/admin/finance", { cache: "no-store" });
    if (res.ok) {
      const j = await res.json();
      setDre(j.dre);
      setEntries(j.entries ?? []);
      setSettlements(j.courierSettlements ?? []);
    }
  }

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, amount: Number(form.amount) || 0 }),
    });
    if (res.ok) {
      setForm({ ...form, description: "", amount: "" });
      flash("Lançamento registrado.");
      await refresh();
    }
  }

  async function markEntryPaid(id: number) {
    await fetch("/api/admin/finance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "PAGO", paymentMethod: "PIX" }),
    });
    flash("Baixa realizada!");
    await refresh();
  }

  async function settleCourier(courierId: number) {
    const res = await fetch("/api/admin/delivery/couriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SETTLE", courierId }),
    });
    const j = await res.json();
    if (!res.ok) {
      flash(j.error ?? "Erro ao quitar entregador.");
      return;
    }
    flash(`Acerto concluído: ${j.result.courierName} (${formatBRL(j.result.total)})`);
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Financeiro, DRE &amp; Repasses</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Demonstrativo em tempo real (CMV, taxas de cartão, repasses de entregadores) e contas a pagar/receber.
          </p>
        </div>
        <div className="flex gap-2">
          <a href="/api/admin/reports/export?kind=orders" className="btn-secondary px-3 py-2 text-xs">
            <Download className="h-3.5 w-3.5" /> CSV Pedidos
          </a>
          <a href="/api/admin/reports/export?kind=finance" className="btn-secondary px-3 py-2 text-xs">
            <Download className="h-3.5 w-3.5" /> CSV Financeiro
          </a>
        </div>
      </div>

      {toast && <div className="rounded-xl bg-[var(--accent-success-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent-success)]">{toast}</div>}

      {/* DRE Summary */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card p-5">
          <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Receita Bruta</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-success)]">{formatBRL(dre.grossRevenue)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Pedidos: {formatBRL(dre.ordersRevenue)} · Sinais: {formatBRL(dre.cakeDepositsReceived)}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs font-bold uppercase text-[var(--text-muted)]">CMV + Taxas</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-warning)]">{formatBRL(dre.estimatedCmv + dre.cardFeesEstimated)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">CMV: {formatBRL(dre.estimatedCmv)} · Cartões: {formatBRL(dre.cardFeesEstimated)}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Repasses &amp; Despesas</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-danger)]">{formatBRL(dre.operatingExpensesPaid + dre.courierPayoutsPending)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Motoboys pend.: {formatBRL(dre.courierPayoutsPending)}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Lucro Líquido ({dre.netMarginPct.toFixed(1)}%)</p>
          <p className={`font-mono-num mt-1 text-2xl font-bold ${dre.netProfit >= 0 ? "text-[var(--accent-success)]" : "text-[var(--accent-danger)]"}`}>
            {formatBRL(dre.netProfit)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">A receber: {formatBRL(dre.receivablesPending)}</p>
        </div>
      </div>

      {/* Comparativos semanal/mensal + perdas */}
      <div className="grid gap-4 sm:grid-cols-3">
        <DeltaBadge label="Faturamento 7 dias vs. 7 anteriores" c={analytics.comparison.week} />
        <DeltaBadge label="Faturamento 30 dias vs. 30 anteriores" c={analytics.comparison.month} />
        <div className="surface-card p-5">
          <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Perdas &amp; quebras (30 dias)</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-danger)]">{formatBRL(analytics.lossesTotal)}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">{analytics.losses.length} lançamento(s) · registre em Estoque</p>
        </div>
      </div>

      {/* Curva ABC */}
      <section className="surface-card overflow-x-auto">
        <div className="border-b border-[var(--border-warm)] px-4 py-3">
          <h2 className="font-display text-lg font-bold">Curva ABC de Produtos (30 dias)</h2>
          <p className="text-[11px] text-[var(--text-secondary)]">A = 80% do faturamento · B = próximos 15% · C = cauda. Priorize estoque dos A e reveja os C de baixa margem.</p>
        </div>
        <table className="data-table">
          <thead><tr><th>Classe</th><th>Produto</th><th>Qtd</th><th>Faturamento</th><th>% Acum.</th><th>Margem</th></tr></thead>
          <tbody>
            {analytics.abc.length === 0 && <tr><td colSpan={6} className="text-center text-xs text-[var(--text-muted)]">Sem vendas no período.</td></tr>}
            {analytics.abc.slice(0, 25).map((r) => (
              <tr key={r.id}>
                <td><span className={`badge ${r.klass === "A" ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]" : r.klass === "B" ? "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]" : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"}`}>{r.klass}</span></td>
                <td className="font-bold">{r.name}</td>
                <td className="font-mono-num">{r.qty}</td>
                <td className="font-mono-num">{formatBRL(r.revenue)}</td>
                <td className="font-mono-num text-[var(--text-secondary)]">{r.cumulativePct.toFixed(1)}%</td>
                <td className="font-mono-num font-bold">{formatBRL(r.margin)} ({r.marginPct.toFixed(0)}%)</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Courier Settlements */}
      <section className="surface-card space-y-3 p-5">
        <h2 className="font-display flex items-center gap-2 text-lg font-bold">
          <Bike className="h-5 w-5 text-[var(--accent-primary)]" /> Acerto de Entregadores
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {settlements.map((s) => (
            <div key={s.courierId} className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-4 text-xs">
              <div>
                <p className="font-bold text-[var(--text-primary)]">{s.courierName} ({s.vehicle})</p>
                <p className="text-[var(--text-secondary)]">{s.pendingOrdersCount} corrida(s) em aberto</p>
                <p className="font-mono-num mt-1 text-base font-bold text-[var(--accent-primary)]">
                  A pagar: {formatBRL(s.pendingTotal)}
                </p>
              </div>
              <button
                type="button"
                disabled={s.pendingTotal <= 0}
                onClick={() => settleCourier(s.courierId)}
                className="btn-primary h-9 w-full text-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Quitar Repasses
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Entries + Form */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card overflow-x-auto lg:col-span-8">
          <table className="data-table">
            <thead>
              <tr>
                <th>Descrição</th>
                <th>Vencimento</th>
                <th>Status</th>
                <th>Valor</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td>
                    <p className="font-bold">{e.description}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{e.type} · {e.category}</p>
                  </td>
                  <td className="font-mono-num text-xs">{e.dueDate}</td>
                  <td><span className={`badge ${e.status === "PAGO" ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]" : "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"}`}>{e.status}</span></td>
                  <td className={`font-mono-num font-bold ${e.type === "RECEITA" ? "text-[var(--accent-success)]" : "text-[var(--accent-danger)]"}`}>
                    {e.type === "RECEITA" ? "+" : "-"}{formatBRL(e.amount)}
                  </td>
                  <td>
                    {e.status !== "PAGO" && (
                      <button type="button" onClick={() => markEntryPaid(e.id)} className="btn-secondary h-7 px-2 text-[11px]">Baixar</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={addEntry} className="surface-card space-y-3 p-5 lg:col-span-4">
          <h3 className="font-display text-lg font-bold">Novo Lançamento</h3>
          <div className="grid grid-cols-2 gap-2">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="input-field py-2 text-xs">
              <option value="DESPESA">Despesa</option>
              <option value="RECEITA">Receita</option>
            </select>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input-field py-2 text-xs">
              <option value="FORNECEDOR">Fornecedor</option>
              <option value="ALUGUEL">Aluguel</option>
              <option value="FOLHA">Folha</option>
              <option value="ENERGIA">Energia/Gás</option>
              <option value="IMPOSTOS">Impostos</option>
              <option value="VENDAS_EXTRA">Venda Extra</option>
              <option value="OUTROS">Outros</option>
            </select>
          </div>
          <input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Descrição" className="input-field py-2 text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Valor R$" className="input-field font-mono-num py-2 text-xs" />
            <input type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="input-field font-mono-num py-2 text-xs" />
          </div>
          <button type="submit" className="btn-primary h-10 w-full text-xs"><Plus className="h-4 w-4" /> Salvar Lançamento</button>
        </form>
      </div>

      {/* Menu Engineering preview */}
      <section className="surface-card overflow-x-auto">
        <div className="border-b border-[var(--border-warm)] px-4 py-3">
          <h2 className="font-display text-lg font-bold">Engenharia de Cardápio (Margem por Produto)</h2>
        </div>
        <table className="data-table">
          <thead>
            <tr><th>Produto</th><th>Preço</th><th>CMV Ficha</th><th>Margem Bruta</th></tr>
          </thead>
          <tbody>
            {menuEngineering.slice(0, 8).map((m) => (
              <tr key={m.id}>
                <td className="font-bold">{m.name}</td>
                <td className="font-mono-num">{formatBRL(m.price)}</td>
                <td className="font-mono-num text-[var(--text-secondary)]">{formatBRL(m.cost)}</td>
                <td className="font-mono-num font-bold text-[var(--accent-success)]">{m.marginPct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
