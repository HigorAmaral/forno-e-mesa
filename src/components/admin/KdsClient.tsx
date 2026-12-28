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
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ChefHat className="h-6 w-6 text-[var(--accent-primary)]" />
            KDS — Cozinha &amp; Forno
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Acompanhamento ao vivo por praça de preparo com cronômetro SLA.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-0.5">
          {STATIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStation(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                station === st ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
            const headerCls =
              urgency === "urgent"
                ? "bg-red-600 text-white"
                : urgency === "warning"
                  ? "bg-amber-500 text-white"
                  : "bg-[var(--bg-elevated)] text-[var(--text-primary)] border-b border-[var(--border-warm)]";
            const subTextCls =
              urgency === "urgent" || urgency === "warning"
                ? "text-white/90"
                : "text-[var(--text-secondary)]";

            return (
              <article key={t.id} className="surface-card flex flex-col justify-between overflow-hidden">
                <div>
                  <header className={`flex items-center justify-between px-4 py-3 ${headerCls}`}>
                    <div>
                      <p className="font-mono-num text-base font-bold leading-tight">{t.code}</p>
                      <p className={`text-xs font-medium ${subTextCls}`}>
                        {t.tableName ? t.tableName : channelLabel(t.channel)} · {t.customerName}
                      </p>
                    </div>
                    <span className="font-mono-num inline-flex items-center gap-1 rounded bg-black/15 px-2 py-0.5 text-xs font-bold">
                      <Clock className="h-3 w-3" /> {elapsed}m
                    </span>
                  </header>

                  <ul className="divide-y divide-[var(--border-warm)] px-4">
                    {t.visibleItems.map((it) => (
                      <li key={it.id} className="flex items-start justify-between gap-2 py-3 text-xs">
                        <div>
                          <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                            {it.qty}× {it.productName}
                          </p>
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            {PREP_STATION_LABELS[it.prepStation] ?? it.prepStation}
                          </p>
                          {it.modifiers.length > 0 && (
                            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                              + {it.modifiers.map((m) => m.optionName).join(", ")}
                            </p>
                          )}
                          {it.notes && <p className="mt-0.5 font-semibold text-[var(--accent-primary)]">OBS: {it.notes}</p>}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === it.id}
                          onClick={() => advanceItem(t.id, it.id, it.itemStatus)}
                          className={`shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                            it.itemStatus === "PENDENTE"
                              ? "border border-[var(--border-warm)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                              : it.itemStatus === "PREPARANDO"
                                ? "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary-dark)]"
                                : "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                          }`}
                        >
                          {it.itemStatus === "PENDENTE" ? "Iniciar" : it.itemStatus === "PREPARANDO" ? "Pronto" : "Entregue"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-[var(--border-warm)] p-3">
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => finishTicket(t.id)}
                    className="btn-primary h-9 w-full text-xs"
                  >
                    <CheckCheck className="h-4 w-4" />
                    Finalizar Pedido Inteiro
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
