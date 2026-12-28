"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, CheckCircle2, Plus, Receipt, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ProductCustomizerModal } from "./ProductCustomizerModal";
import { formatBRL, roundMoney } from "@/lib/domain";
import type { CategoryDto, DiningTableDto, ProductDto, SelectedModifierSnapshot } from "@/lib/types";

interface TableCartLine {
  product: ProductDto;
  qty: number;
  notes: string;
  modifiers: SelectedModifierSnapshot[];
}

export function TableMenuClient({
  initialTable,
  qrToken,
  categories,
  storeName,
}: {
  initialTable: DiningTableDto;
  qrToken: string;
  categories: CategoryDto[];
  storeName: string;
}) {
  const [table, setTable] = useState<DiningTableDto>(initialTable);
  const [cart, setCart] = useState<TableCartLine[]>([]);
  const [customizing, setCustomizing] = useState<ProductDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [activeCat, setActiveCat] = useState<number | "ALL">("ALL");

  const refreshTable = useCallback(async () => {
    const res = await fetch(`/api/tables/${table.number}?token=${encodeURIComponent(qrToken)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      if (json.table) setTable(json.table as DiningTableDto);
    }
  }, [table.number, qrToken]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return;
      void refreshTable();
    }, 8000);
    return () => clearInterval(t);
  }, [refreshTable]);

  function flash(ok: boolean, text: string) {
    setFeedback({ ok, text });
    setTimeout(() => setFeedback(null), 3200);
  }

  async function callAction(action: "CALL_WAITER" | "REQUEST_BILL") {
    setBusy(true);
    try {
      const res = await fetch(`/api/tables/${table.number}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, qrToken }),
      });
      const json = await res.json();
      if (!res.ok) {
        flash(false, json.error ?? "Erro ao enviar solicitação.");
        return;
      }
      setTable(json.table as DiningTableDto);
      flash(
        true,
        action === "CALL_WAITER"
          ? "Garçom chamado! Já estamos indo até sua mesa."
          : "Conta solicitada! Levaremos a maquininha em instantes.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendOrder() {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "QR_MESA",
          tableNumber: table.number,
          qrToken,
          items: cart.map((line) => ({
            productId: line.product.id,
            qty: line.qty,
            notes: line.notes || undefined,
            selectedOptionIds: line.modifiers.map((m) => m.optionId),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        flash(false, json.error ?? "Erro ao enviar pedido.");
        return;
      }
      setCart([]);
      flash(true, "Pedido enviado para a cozinha!");
      await refreshTable();
    } finally {
      setBusy(false);
    }
  }

  const cartTotal = roundMoney(
    cart.reduce(
      (s, l) => s + (l.product.price + l.modifiers.reduce((ms, m) => ms + m.priceDelta, 0)) * l.qty,
      0,
    ),
  );
  const openOrder = table.activeOrders?.[0] ?? null;
  const shownCats = categories.filter((c) => activeCat === "ALL" || c.id === activeCat);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-28">
      <header className="sticky top-0 z-20 border-b border-[var(--border-warm)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <BrandLogo storeName={storeName} subtitle={`${table.name} · ${table.area}`} compact />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => callAction("CALL_WAITER")}
              className="btn-secondary h-9 px-2.5 text-xs"
            >
              <BellRing className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span className="hidden sm:inline">Garçom</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => callAction("REQUEST_BILL")}
              className="btn-secondary h-9 px-2.5 text-xs"
            >
              <Receipt className="h-3.5 w-3.5 text-[var(--brand-gold)]" />
              <span className="hidden sm:inline">Conta</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-5">
        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
              feedback.ok
                ? "border-[var(--accent-success)]/40 bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                : "border-[var(--accent-danger)]/40 bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback.text}
          </div>
        )}

        {/* Active tab summary */}
        {openOrder && (
          <section className="surface-card space-y-2 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <UtensilsCrossed className="h-4 w-4 text-[var(--accent-primary)]" />
                Sua Comanda ({openOrder.code})
              </div>
              <span className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
                {formatBRL(openOrder.total)}
              </span>
            </div>
            <div className="space-y-1 text-xs text-[var(--text-secondary)]">
              {openOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.qty}× {it.productName} ({it.itemStatus})
                  </span>
                  <span className="font-mono-num">{formatBRL(it.totalPrice)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Category filter */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveCat("ALL")}
            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              activeCat === "ALL"
                ? "bg-[var(--accent-primary)] text-white"
                : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-warm)]"
            }`}
          >
            Todo o Cardápio
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCat(c.id)}
              className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                activeCat === c.id
                  ? "bg-[var(--accent-primary)] text-white"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-warm)]"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Products */}
        {shownCats.map((cat) => (
          <section key={cat.id} className="space-y-3">
            <h2 className="font-display text-xl font-bold">{cat.name}</h2>
            <div className="space-y-2.5">
              {(cat.products ?? []).map((p) => (
                <article
                  key={p.id}
                  onClick={() => setCustomizing(p)}
                  className="surface-card-interactive flex cursor-pointer gap-3 p-3"
                >
                  <ProductPhoto src={p.imageUrl} alt={p.name} sector={cat.sector} className="h-20 w-24" />
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-bold">{p.name}</h3>
                      <p className="line-clamp-1 text-xs text-[var(--text-secondary)]">{p.description}</p>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
                        {formatBRL(p.price)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if ((p.modifierGroups?.length ?? 0) > 0) {
                            setCustomizing(p);
                          } else {
                            setCart((prev) => [...prev, { product: p, qty: 1, notes: "", modifiers: [] }]);
                          }
                        }}
                        className="btn-primary h-8 w-8 rounded-full p-0"
                        aria-label={`Adicionar ${p.name}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>

      {/* Sticky send bar */}
      {cart.length > 0 && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-warm)] bg-[var(--bg-surface)] p-4 shadow-2xl">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="flex-1">
              <p className="text-xs text-[var(--text-secondary)]">{cart.length} item(ns) no pedido</p>
              <p className="font-mono-num text-base font-bold text-[var(--accent-primary)]">
                {formatBRL(cartTotal)}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={sendOrder}
              className="btn-primary h-11 px-5 text-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              {busy ? "Enviando..." : "Enviar para Cozinha"}
            </button>
          </div>
        </div>
      )}

      <ProductCustomizerModal
        key={customizing?.id ?? "none"}
        product={customizing}
        onClose={() => setCustomizing(null)}
        onConfirm={({ product, qty, notes, selectedModifiers }) => {
          setCart((prev) => [...prev, { product, qty, notes, modifiers: selectedModifiers }]);
        }}
      />
    </div>
  );
}
