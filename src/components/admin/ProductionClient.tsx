"use client";

import { useState } from "react";
import { CakeSlice, CheckCircle2, Flame, Plus } from "lucide-react";
import { calculateCakeBalanceDue, formatBRL, roundMoney } from "@/lib/domain";
import type { BakeryBatchDto, CakeCustomOrderDto, ProductDto } from "@/lib/types";

export function ProductionClient({
  initialBatches,
  initialCakes,
  products,
}: {
  initialBatches: BakeryBatchDto[];
  initialCakes: CakeCustomOrderDto[];
  products: ProductDto[];
}) {
  const [batches, setBatches] = useState<BakeryBatchDto[]>(initialBatches);
  const [cakes, setCakes] = useState<CakeCustomOrderDto[]>(initialCakes);
  const [batchForm, setBatchForm] = useState({ productId: String(products[0]?.id ?? ""), plannedQty: "20", bakeTime: "17:00" });
  const [busyCakeId, setBusyCakeId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function flash(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3200);
  }

  async function refresh() {
    const [bRes, cRes] = await Promise.all([
      fetch("/api/admin/batches", { cache: "no-store" }),
      fetch("/api/admin/cakes", { cache: "no-store" }),
    ]);
    if (bRes.ok) setBatches((await bRes.json()).batches ?? []);
    if (cRes.ok) setCakes((await cRes.json()).cakes ?? []);
  }

  async function addBatch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: Number(batchForm.productId),
        plannedQty: Number(batchForm.plannedQty) || 10,
        bakeTime: batchForm.bakeTime,
      }),
    });
    if (res.ok) await refresh();
  }

  async function advanceBatch(b: BakeryBatchDto, nextStatus: "NO_FORNO" | "PRONTA") {
    await fetch("/api/admin/batches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: b.id, status: nextStatus, producedQty: b.plannedQty }),
    });
    await refresh();
  }

  async function updateCake(
    c: CakeCustomOrderDto,
    status: string,
    depositPaid?: number,
    msg?: string,
  ) {
    setBusyCakeId(c.id);
    try {
      const res = await fetch("/api/admin/cakes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: c.id,
          status,
          ...(depositPaid !== undefined ? { depositPaid } : {}),
        }),
      });
      if (res.ok) {
        await refresh();
        if (msg) flash(msg);
      }
    } finally {
      setBusyCakeId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Fornadas &amp; Encomendas de Bolos</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Concluir uma fornada repõe automaticamente o estoque do produto com registro auditável.
        </p>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl bg-[var(--accent-success-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent-success)]">
          <CheckCircle2 className="h-4 w-4" />
          {feedback}
        </div>
      )}

      {/* Batches */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold">
            <Flame className="h-5 w-5 text-[var(--accent-primary)]" /> Fornadas do Dia
          </h2>
          <form onSubmit={addBatch} className="flex flex-wrap gap-2">
            <select value={batchForm.productId} onChange={(e) => setBatchForm({ ...batchForm, productId: e.target.value })} className="input-field w-48 py-2 text-xs">
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input type="number" value={batchForm.plannedQty} onChange={(e) => setBatchForm({ ...batchForm, plannedQty: e.target.value })} className="input-field font-mono-num w-20 py-2 text-xs" />
            <input type="time" value={batchForm.bakeTime} onChange={(e) => setBatchForm({ ...batchForm, bakeTime: e.target.value })} className="input-field font-mono-num w-28 py-2 text-xs" />
            <button type="submit" className="btn-primary h-9 px-3 text-xs"><Plus className="h-3.5 w-3.5" /> Agendar</button>
          </form>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {batches.map((b) => (
            <article key={b.id} className="surface-card space-y-2.5 p-4 text-xs">
              <div className="flex justify-between">
                <span className="font-bold">{b.productName}</span>
                <span className="badge bg-[var(--bg-elevated)]">{b.status}</span>
              </div>
              <p className="font-mono-num text-[var(--text-secondary)]">
                Horário: {b.bakeTime} · Planejado: {b.plannedQty}
              </p>
              <div className="flex gap-2">
                {b.status === "AGENDADA" && (
                  <button type="button" onClick={() => advanceBatch(b, "NO_FORNO")} className="btn-secondary flex-1 py-1.5 text-xs">Colocar no Forno</button>
                )}
                {b.status !== "PRONTA" && (
                  <button type="button" onClick={() => advanceBatch(b, "PRONTA")} className="btn-primary flex-1 py-1.5 text-xs">Finalizar (+Estoque)</button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Cake Custom Orders */}
      <section className="space-y-4">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold">
          <CakeSlice className="h-5 w-5 text-[var(--accent-primary)]" /> Encomendas de Confeitaria
        </h2>
        <div className="surface-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Cliente / Tema</th>
                <th>Entrega</th>
                <th>Valor / Saldo</th>
                <th>Status</th>
                <th>Pagamento</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              {cakes.map((c) => {
                const due = calculateCakeBalanceDue(c.totalPrice, c.depositPaid);
                const halfDeposit = roundMoney(c.totalPrice * 0.5);
                const canConfirmDeposit =
                  c.status !== "CANCELADA" && c.depositPaid < halfDeposit - 0.01;
                const canSettleFull =
                  c.status !== "CANCELADA" && c.depositPaid < c.totalPrice - 0.01;
                return (
                  <tr key={c.id}>
                    <td className="font-mono-num font-bold">{c.code}</td>
                    <td>
                      <p className="font-bold">{c.title} ({c.weightKg}kg)</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{c.customerName} · {c.flavor}</p>
                    </td>
                    <td className="font-mono-num whitespace-nowrap">{c.deliveryDate} {c.deliverySlot}</td>
                    <td className="font-mono-num text-xs whitespace-nowrap">
                      <p>{formatBRL(c.totalPrice)}</p>
                      <p className={due <= 0.01 ? "text-[var(--accent-success)] font-semibold" : "text-[var(--accent-warning)]"}>
                        {due <= 0.01 ? "Quitado" : `Pago: ${formatBRL(c.depositPaid)} · Resta: ${formatBRL(due)}`}
                      </p>
                    </td>
                    <td><span className="badge bg-[var(--bg-elevated)]">{c.status}</span></td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {canConfirmDeposit && (
                          <button
                            type="button"
                            disabled={busyCakeId === c.id}
                            onClick={() =>
                              updateCake(
                                c,
                                c.status === "ORCAMENTO" ? "CONFIRMADA" : c.status,
                                halfDeposit,
                                `Sinal de 50% (${formatBRL(halfDeposit)}) confirmado em ${c.code}!`,
                              )
                            }
                            className="btn-secondary h-7 px-2 text-[11px] whitespace-nowrap"
                          >
                            Confirmar Sinal (50%)
                          </button>
                        )}
                        {canSettleFull && (
                          <button
                            type="button"
                            disabled={busyCakeId === c.id}
                            onClick={() =>
                              updateCake(
                                c,
                                c.status === "ORCAMENTO" ? "CONFIRMADA" : c.status,
                                c.totalPrice,
                                `Encomenda ${c.code} quitada integralmente!`,
                              )
                            }
                            className="btn-primary h-7 px-2 text-[11px] whitespace-nowrap"
                          >
                            Quitar Total
                          </button>
                        )}
                        {!canSettleFull && (
                          <span className="badge bg-[var(--accent-success-soft)] text-[var(--accent-success)]">
                            Pago 100%
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <select
                        value={c.status}
                        disabled={busyCakeId === c.id}
                        onChange={(e) => updateCake(c, e.target.value)}
                        className="input-field py-1 text-xs"
                      >
                        <option value="ORCAMENTO">Orçamento</option>
                        <option value="CONFIRMADA">Confirmada</option>
                        <option value="PRODUCAO">Produção</option>
                        <option value="PRONTA">Pronta</option>
                        <option value="ENTREGUE">Entregue</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
