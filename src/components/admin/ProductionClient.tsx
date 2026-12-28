"use client";

import { useState } from "react";
import { CakeSlice, Flame, Plus } from "lucide-react";
import { calculateCakeBalanceDue, formatBRL } from "@/lib/domain";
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

  async function updateCake(c: CakeCustomOrderDto, status: string) {
    await fetch("/api/admin/cakes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, status }),
    });
    await refresh();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Fornadas &amp; Encomendas de Bolos</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Concluir uma fornada repõe automaticamente o estoque do produto com registro auditável.
        </p>
      </div>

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
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              {cakes.map((c) => {
                const due = calculateCakeBalanceDue(c.totalPrice, c.depositPaid);
                return (
                  <tr key={c.id}>
                    <td className="font-mono-num font-bold">{c.code}</td>
                    <td>
                      <p className="font-bold">{c.title} ({c.weightKg}kg)</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{c.customerName} · {c.flavor}</p>
                    </td>
                    <td className="font-mono-num">{c.deliveryDate} {c.deliverySlot}</td>
                    <td className="font-mono-num text-xs">
                      <p>{formatBRL(c.totalPrice)}</p>
                      <p className="text-[var(--accent-warning)]">Resta: {formatBRL(due)}</p>
                    </td>
                    <td><span className="badge bg-[var(--bg-elevated)]">{c.status}</span></td>
                    <td>
                      <select
                        value={c.status}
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
