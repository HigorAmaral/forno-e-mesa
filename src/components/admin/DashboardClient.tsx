"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BellRing,
  ClipboardList,
  DollarSign,
  Plus,
  ShoppingBag,
  Star,
  Target,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { channelLabel, formatBRL, paymentMethodLabel } from "@/lib/domain";
import type { DashboardSnapshotDto } from "@/lib/types";

export function DashboardClient({ initialData }: { initialData: DashboardSnapshotDto }) {
  const [data, setData] = useState<DashboardSnapshotDto>(initialData);
  const [noteAuthor, setNoteAuthor] = useState("Gerência");
  const [noteContent, setNoteContent] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
    if (res.ok) {
      setData((await res.json()) as DashboardSnapshotDto);
    }
  }, []);

  useEffect(() => {
    const onSse = () => void refresh();
    window.addEventListener("fm-sse-update", onSse);
    const poll = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 20_000);
    return () => {
      window.removeEventListener("fm-sse-update", onSse);
      clearInterval(poll);
    };
  }, [refresh]);

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setNoteBusy(true);
    try {
      await fetch("/api/admin/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: noteAuthor, content: noteContent.trim(), priority: "NORMAL" }),
      });
      setNoteContent("");
      await refresh();
    } finally {
      setNoteBusy(false);
    }
  }

  async function toggleNote(id: number, isDone: boolean) {
    await fetch("/api/admin/notes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isDone }),
    });
    await refresh();
  }

  async function deleteNote(id: number) {
    await fetch(`/api/admin/notes?id=${id}`, { method: "DELETE" });
    await refresh();
  }

  const { metrics, storeSettings, salesByHour, channelBreakdown, paymentBreakdown, topProducts, lowIngredients, lowProducts, awaitingOrders, waiterTables, shiftNotes } = data;
  const goalPct = storeSettings.dailyGoal > 0 ? Math.min(100, Math.round((metrics.revenueToday / storeSettings.dailyGoal) * 100)) : 0;
  const peakHourVal = Math.max(1, ...salesByHour);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Visão Geral</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Operação em tempo real · {storeSettings.storeName}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/pedidos" className="btn-primary h-9 px-3.5 text-xs">
            <ClipboardList className="h-4 w-4" />
            Gestor de Pedidos ({metrics.awaitingConfirmCount} {metrics.awaitingConfirmCount === 1 ? "novo" : "novos"})
          </Link>
          <Link href="/admin/pdv" className="btn-secondary h-9 px-3.5 text-xs">
            Abrir PDV
          </Link>
        </div>
      </div>

      {/* Live operational alerts */}
      {(metrics.awaitingConfirmCount > 0 || waiterTables.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {metrics.awaitingConfirmCount > 0 && (
            <Link
              href="/admin/pedidos"
              className="flex items-center justify-between rounded-lg border border-[var(--border-warm)] border-l-4 border-l-[var(--accent-primary)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              <span className="flex items-center gap-2.5">
                <BellRing className="h-4 w-4 text-[var(--accent-primary)]" />
                {metrics.awaitingConfirmCount} {metrics.awaitingConfirmCount === 1 ? "pedido aguardando" : "pedidos aguardando"} confirmação
              </span>
              <span className="font-semibold text-[var(--accent-primary)]">Aceitar agora</span>
            </Link>
          )}
          {waiterTables.length > 0 && (
            <Link
              href="/admin/mesas"
              className="flex items-center justify-between rounded-lg border border-[var(--border-warm)] border-l-4 border-l-[var(--accent-warning)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              <span className="flex items-center gap-2.5">
                <UtensilsCrossed className="h-4 w-4 text-[var(--accent-warning)]" />
                {waiterTables.map((t) => t.name).join(", ")} solicitando atendimento
              </span>
              <span className="font-semibold text-[var(--accent-warning)]">Ver mesas</span>
            </Link>
          )}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card space-y-1 p-4">
          <p className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            Receita Paga
            <DollarSign className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </p>
          <p className="font-mono-num text-2xl font-bold tracking-tight">{formatBRL(metrics.revenueToday)}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {metrics.paidCount} {metrics.paidCount === 1 ? "venda" : "vendas"} · Ticket {formatBRL(metrics.avgTicket)}
          </p>
        </div>

        <div className="surface-card space-y-1 p-4">
          <p className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            Meta Diária ({goalPct}%)
            <Target className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </p>
          <p className="font-mono-num text-2xl font-bold tracking-tight">{formatBRL(storeSettings.dailyGoal)}</p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div className="h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${goalPct}%` }} />
          </div>
        </div>

        <div className="surface-card space-y-1 p-4">
          <p className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            Operação ao Vivo
            <ShoppingBag className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </p>
          <p className="font-mono-num text-2xl font-bold tracking-tight">
            {metrics.activeOrdersCount} {metrics.activeOrdersCount === 1 ? "pedido" : "pedidos"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {metrics.activeDeliveriesCount} delivery · {metrics.kdsPendingCount} {metrics.kdsPendingCount === 1 ? "item" : "itens"} no KDS
          </p>
        </div>

        <div className="surface-card space-y-1 p-4">
          <p className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            Salão &amp; Reputação
            <Star className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </p>
          <p className="font-mono-num text-2xl font-bold tracking-tight">
            {metrics.occupiedTables}/{metrics.totalTables} mesas
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Nota {metrics.averageRating.toFixed(1).replace(".", ",")} ({metrics.reviewsCount} {metrics.reviewsCount === 1 ? "avaliação" : "avaliações"})
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-3.5 lg:grid-cols-3">
        <section className="surface-card p-5 lg:col-span-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Vendas por Hora</h2>
          <p className="text-xs text-[var(--text-muted)]">Distribuição de pedidos pagos (horário de Brasília)</p>
          <div className="mt-5 flex h-44 items-end gap-1.5">
            {salesByHour.slice(7, 23).map((val, idx) => {
              const hour = idx + 7;
              const pct = Math.max(4, Math.round((val / peakHourVal) * 100));
              return (
                <div key={hour} className="flex h-full flex-1 flex-col items-center gap-1.5" title={`${hour}h: ${formatBRL(val)}`}>
                  <div className="relative flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t transition-all ${
                        val > 0 ? "bg-[var(--accent-primary)]" : "bg-[var(--bg-elevated)]"
                      }`}
                      style={{ height: `${val > 0 ? pct : 6}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)]">{hour}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="surface-card space-y-4 p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Mix de Canais &amp; Pagamento</h2>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[var(--text-muted)]">Por Canal</p>
            {channelBreakdown.length === 0 ? (
              <p className="text-[var(--text-muted)]">Sem vendas pagas ainda.</p>
            ) : (
              channelBreakdown.map((c) => (
                <div key={c.channel} className="flex justify-between">
                  <span>{channelLabel(c.channel)} ({c.count})</span>
                  <span className="font-mono-num font-semibold">{formatBRL(c.total)}</span>
                </div>
              ))
            )}
          </div>
          <div className="space-y-2 border-t border-[var(--border-warm)] pt-3 text-xs">
            <p className="font-semibold text-[var(--text-muted)]">Por Pagamento</p>
            {paymentBreakdown.map((p) => (
              <div key={p.method} className="flex justify-between">
                <span>{paymentMethodLabel(p.method)} ({p.count})</span>
                <span className="font-mono-num font-semibold">{formatBRL(p.total)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom grid */}
      <div className="grid gap-3.5 lg:grid-cols-3">
        {/* Top 5 */}
        <section className="surface-card space-y-3 p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Mais Vendidos</h2>
          {topProducts.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Aguardando primeiras vendas.</p>
          ) : (
            <div className="space-y-2.5">
              {topProducts.map((p, idx) => (
                <div key={p.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">
                    {idx + 1}. {p.name} <span className="text-[var(--text-muted)]">({p.qty})</span>
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                    {formatBRL(p.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Low Stock */}
        <section className="surface-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
              <AlertTriangle className="h-4 w-4 text-[var(--accent-warning)]" />
              Alertas de Estoque
            </h2>
            <Link href="/admin/estoque" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              Repor
            </Link>
          </div>
          {lowIngredients.length === 0 && lowProducts.length === 0 ? (
            <p className="text-xs font-semibold text-[var(--accent-success)]">Estoque saudável.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {lowIngredients.map((i) => (
                <div key={i.id} className="flex justify-between rounded-md border border-[var(--accent-warning)]/25 bg-[var(--accent-warning-soft)] px-3 py-2 text-[var(--accent-warning)]">
                  <span className="font-semibold">{i.name}</span>
                  <span className="font-mono-num font-bold">{i.currentQty}/{i.minQty} {i.unit}</span>
                </div>
              ))}
              {lowProducts.map((p) => (
                <div key={p.id} className="flex justify-between rounded-md border border-[var(--accent-warning)]/25 bg-[var(--accent-warning-soft)] px-3 py-2 text-[var(--accent-warning)]">
                  <span className="font-semibold">{p.name}</span>
                  <span className="font-mono-num font-bold">{p.stockQty}/{p.minStockQty} {p.unit}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Shift Notes */}
        <section className="surface-card space-y-3 p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Mural do Turno</h2>
          <form onSubmit={addNote} className="flex gap-2">
            <input
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Novo recado rápido..."
              className="input-field py-2 text-xs"
            />
            <button type="submit" disabled={noteBusy} className="btn-primary h-9 w-9 shrink-0 p-0" aria-label="Adicionar recado">
              <Plus className="h-4 w-4" />
            </button>
          </form>
          <div className="space-y-2 text-xs">
            {shiftNotes.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-warm)] p-2.5">
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={n.isDone}
                    onChange={(e) => toggleNote(n.id, e.target.checked)}
                    className="mt-0.5 accent-[var(--accent-primary)]"
                  />
                  <span className={n.isDone ? "line-through text-[var(--text-muted)]" : ""}>
                    <strong>{n.author}:</strong> {n.content}
                  </span>
                </label>
                <button type="button" onClick={() => deleteNote(n.id)} className="text-[var(--text-muted)] hover:text-[var(--accent-danger)]" aria-label="Excluir recado">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <input type="hidden" value={noteAuthor} onChange={(e) => setNoteAuthor(e.target.value)} />
        </section>
      </div>

      {/* Preview of awaiting orders if any */}
      {awaitingOrders.length > 0 && (
        <section className="surface-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Pedidos Aguardando Aceite</h2>
            <Link href="/admin/pedidos" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              Gerenciar todos →
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {awaitingOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-lg border border-[var(--border-warm)] border-l-4 border-l-[var(--accent-primary)] bg-[var(--bg-surface)] p-3.5 text-xs">
                <div>
                  <p className="font-mono-num font-semibold text-[var(--text-primary)]">{o.code} · {o.customerName}</p>
                  <p className="text-[var(--text-secondary)]">
                    {channelLabel(o.channel)} · {o.items.length} {o.items.length === 1 ? "item" : "itens"}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                  {formatBRL(o.total)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
