"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCheck, ChefHat, Clock } from "lucide-react";
import { channelLabel, getKdsUrgencyLevel, minutesSince, PREP_STATION_LABELS } from "@/lib/domain";
import type { OrderDto } from "@/lib/types";

const STATIONS = ["ALL", "FORNO", "COZINHA", "CONFEITARIA", "BAR", "BALCAO"];

export function KdsClient({ initialOrders }: { initialOrders: OrderDto[] }) {
  const [orders, setOrders] = useState<OrderDto[]>(initialOrders);
  const [station, setStation] = useState("ALL");
  const [busyId, setBusyId] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/admin/orders?take=100", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setOrders(json.orders ?? []);
    }
  }, []);

  useEffect(() => {
    const onSse = () => void refresh();
    window.addEventListener("fm-sse-update", onSse);
    const poll = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 10_000);
    return () => {
      window.removeEventListener("fm-sse-update", onSse);
      clearInterval(poll);
    };
  }, [refresh]);

  const activeTickets = useMemo(() => {
    return orders
      .filter((o) => o.status !== "CANCELADO" && o.status !== "ENTREGUE")
      .map((o) => {
        const items = o.items.filter(
          (i) =>
            i.itemStatus !== "ENTREGUE" &&
            i.itemStatus !== "CANCELADO" &&
            (station === "ALL" || i.prepStation === station),
        );
        return { ...o, visibleItems: items };
      })
      .filter((o) => o.visibleItems.length > 0);
  }, [orders, station]);

  async function advanceItem(orderId: number, itemId: number, current: string) {
    const next =
      current === "PENDENTE"
        ? "PREPARANDO"
        : current === "PREPARANDO"
          ? "PRONTO"
          : "ENTREGUE";
    setBusyId(itemId);
    try {
      await fetch(`/api/admin/orders/${orderId}/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemStatus: next }),
      });
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function finishTicket(orderId: number) {
    setBusyId(orderId);
    try {
      await fetch(`/api/admin/orders/${orderId}/kds-complete`, { method: "POST" });
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-3xl font-bold">
            <ChefHat className="h-7 w-7 text-[var(--accent-primary)]" />
            KDS — Tela de Cozinha &amp; Forno
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Acompanhamento ao vivo por praça de preparo com cronômetro SLA.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-1">
          {STATIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStation(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                station === st ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm" : "text-[var(--text-secondary)]"
              }`}
            >
              {st === "ALL" ? "Todas" : PREP_STATION_LABELS[st] ?? st}
            </button>
          ))}
        </div>
      </div>

      {activeTickets.length === 0 ? (
        <div className="surface-card p-14 text-center">
          <p className="font-display text-xl font-bold text-[var(--accent-success)]">
            Fila zerada! Tudo em dia na cozinha.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeTickets.map((t) => {
            const elapsed = minutesSince(t.createdAt);
            const urgency = getKdsUrgencyLevel(t.createdAt);
            const borderCls =
              urgency === "urgent"
                ? "border-[var(--accent-danger)] ring-2 ring-[var(--accent-danger)]/25"
                : urgency === "warning"
                  ? "border-[var(--accent-warning)]"
                  : "border-[var(--border-warm)]";

            return (
              <article key={t.id} className={`surface-card flex flex-col justify-between gap-4 border-2 p-4 ${borderCls}`}>
                <div>
                  <header className="flex items-center justify-between border-b border-[var(--border-warm)] pb-2.5">
                    <div>
                      <p className="font-mono-num text-base font-bold">{t.code}</p>
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        {t.tableName ? t.tableName : channelLabel(t.channel)} · {t.customerName}
                      </p>
                    </div>
                    <span
                      className={`badge font-mono-num ${
                        urgency === "urgent"
                          ? "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                          : urgency === "warning"
                            ? "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"
                            : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <Clock className="h-3 w-3" /> {elapsed}m
                    </span>
                  </header>

                  <ul className="mt-3 space-y-2">
                    {t.visibleItems.map((it) => (
                      <li key={it.id} className="flex items-start justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs">
                        <div>
                          <p className="font-bold">
                            {it.qty}× {it.productName}
                          </p>
                          <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                            {PREP_STATION_LABELS[it.prepStation] ?? it.prepStation}
                          </p>
                          {it.modifiers.length > 0 && (
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              + {it.modifiers.map((m) => m.optionName).join(", ")}
                            </p>
                          )}
                          {it.notes && <p className="font-bold text-[var(--accent-primary)]">OBS: {it.notes}</p>}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === it.id}
                          onClick={() => advanceItem(t.id, it.id, it.itemStatus)}
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase ${
                            it.itemStatus === "PENDENTE"
                              ? "bg-[var(--accent-warning-soft)] text-[var(--accent-warning)]"
                              : it.itemStatus === "PREPARANDO"
                                ? "bg-[var(--accent-primary)] text-white"
                                : "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                          }`}
                        >
                          {it.itemStatus === "PENDENTE" ? "Iniciar" : it.itemStatus === "PREPARANDO" ? "Pronto" : "Entregue"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={busyId === t.id}
                  onClick={() => finishTicket(t.id)}
                  className="btn-primary h-10 w-full text-xs"
                >
                  <CheckCheck className="h-4 w-4" />
                  Finalizar Pedido Inteiro
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
