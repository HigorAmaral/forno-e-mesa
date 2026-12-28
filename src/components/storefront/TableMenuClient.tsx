"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  QrCode,
  Receipt,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ProductCustomizerModal } from "./ProductCustomizerModal";
import { formatBRL, roundMoney, splitBillAmount } from "@/lib/domain";
import type {
  CategoryDto,
  DiningTableDto,
  PixQrPayloadDto,
  ProductDto,
  SelectedModifierSnapshot,
} from "@/lib/types";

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
  initialPixPayment = null,
}: {
  initialTable: DiningTableDto;
  qrToken: string;
  categories: CategoryDto[];
  storeName: string;
  initialPixPayment?: PixQrPayloadDto | null;
}) {
  const [table, setTable] = useState<DiningTableDto>(initialTable);
  const [pixPayment, setPixPayment] = useState<PixQrPayloadDto | null>(initialPixPayment);
  const [pixModalOpen, setPixModalOpen] = useState(false);
  const [splitPeople, setSplitPeople] = useState(1);
  const [copiedPix, setCopiedPix] = useState(false);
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
      if ("pixPayment" in json) setPixPayment((json.pixPayment as PixQrPayloadDto | null) ?? null);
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
    setTimeout(() => setFeedback(null), 3500);
  }

  async function callAction(action: "CALL_WAITER" | "REQUEST_BILL", customMsg?: string) {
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
        customMsg ??
          (action === "CALL_WAITER"
            ? "Garçom chamado! Já estamos indo até sua mesa."
            : "Conta solicitada! Levaremos a maquininha em instantes."),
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

  function copyPix() {
    if (!pixPayment?.pixPayload) return;
    void navigator.clipboard?.writeText(pixPayment.pixPayload);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2500);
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
      <header className="sticky top-0 z-20 border-b border-[var(--border-warm)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-4">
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
            className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold ${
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
          <section className="surface-card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <UtensilsCrossed className="h-4 w-4 text-[var(--accent-primary)]" />
                Sua Comanda ({openOrder.code})
              </div>
              <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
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
            {pixPayment && (
              <button
                type="button"
                onClick={() => setPixModalOpen(true)}
                className="btn-primary h-9 w-full text-xs"
              >
                <QrCode className="h-4 w-4" />
                Pagar com PIX · {formatBRL(openOrder.total)}
              </button>
            )}
          </section>
        )}

        {/* Underlined Category tabs */}
        <div className="flex gap-5 overflow-x-auto border-b border-[var(--border-warm)] no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveCat("ALL")}
            className={`shrink-0 border-b-2 pb-2.5 text-[13px] transition-colors ${
              activeCat === "ALL"
                ? "border-[var(--accent-primary)] font-semibold text-[var(--accent-primary)]"
                : "border-transparent font-medium text-[var(--text-secondary)]"
            }`}
          >
            Todo o Cardápio
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCat(c.id)}
              className={`shrink-0 border-b-2 pb-2.5 text-[13px] transition-colors ${
                activeCat === c.id
                  ? "border-[var(--accent-primary)] font-semibold text-[var(--accent-primary)]"
                  : "border-transparent font-medium text-[var(--text-secondary)]"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Products */}
        {shownCats.map((cat) => (
          <section key={cat.id} className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight">{cat.name}</h2>
            <div className="space-y-2.5">
              {(cat.products ?? []).map((p) => (
                <article
                  key={p.id}
                  onClick={() => setCustomizing(p)}
                  className="surface-card-interactive group flex cursor-pointer gap-3.5 p-3.5"
                >
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h3 className="text-[15px] font-semibold leading-snug">{p.name}</h3>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[var(--text-secondary)]">{p.description}</p>
                    </div>
                    <span className="font-mono-num mt-2 text-[15px] font-bold text-[var(--text-primary)]">
                      {formatBRL(p.price)}
                    </span>
                  </div>
                  <div className="relative h-24 w-24 shrink-0 sm:w-28">
                    <ProductPhoto src={p.imageUrl} alt={p.name} sector={cat.sector} className="h-full w-full" />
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
                      className="absolute bottom-1.5 right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-sm transition-colors hover:bg-[var(--accent-primary)] hover:text-white"
                      aria-label={`Adicionar ${p.name}`}
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.5} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>

      {/* Sticky send bar */}
      {cart.length > 0 && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-warm)] bg-[var(--bg-surface)] p-3.5 shadow-lg">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="flex-1">
              <p className="text-xs text-[var(--text-secondary)]">
                {cart.length} {cart.length === 1 ? "item" : "itens"} no pedido
              </p>
              <p className="font-mono-num text-base font-bold text-[var(--text-primary)]">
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

      {/* Table PIX Modal */}
      {pixModalOpen && openOrder && pixPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setPixModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pagamento PIX da mesa"
            className="surface-card animate-modal max-h-[92vh] w-full max-w-sm space-y-4 overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Pagar {table.name} com PIX</h3>
                <p className="font-mono-num text-xs text-[var(--text-muted)]">
                  Comanda {openOrder.code} · {pixPayment.merchantName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPixModalOpen(false)}
                aria-label="Fechar"
                className="btn-secondary h-8 w-8 p-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)]/60 p-3 text-center">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Total da comanda</p>
              <p className="font-mono-num text-2xl font-bold text-[var(--accent-primary)]">
                {formatBRL(openOrder.total)}
              </p>
              <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px]">
                <span className="text-[var(--text-secondary)]">Dividir:</span>
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSplitPeople(n)}
                    className={`rounded border px-2 py-0.5 font-mono-num font-semibold ${
                      splitPeople === n
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                        : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {n === 1 ? "Total" : `${n}p`}
                  </button>
                ))}
              </div>
              {splitPeople > 1 && (
                <p className="font-mono-num text-xs font-semibold text-[var(--text-primary)]">
                  {formatBRL(splitBillAmount(openOrder.total, splitPeople))} por pessoa
                </p>
              )}
            </div>

            {pixPayment.qrDataUrl && (
              <div className="mx-auto w-fit rounded-lg border border-[var(--border-warm)] bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pixPayment.qrDataUrl}
                  alt={`QR Code PIX ${table.name}`}
                  className="h-44 w-44"
                />
              </div>
            )}

            <div className="font-mono break-all rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-2.5 text-[10px] text-[var(--text-secondary)]">
              {pixPayment.pixPayload}
            </div>

            <div className="space-y-2">
              <button type="button" onClick={copyPix} className="btn-primary h-10 w-full text-xs">
                {copiedPix ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedPix ? "Código PIX copiado!" : "Copiar PIX Copia e Cola"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setPixModalOpen(false);
                  await callAction(
                    "REQUEST_BILL",
                    "Garçom avisado do seu pagamento PIX! Agradecemos a preferência.",
                  );
                }}
                className="btn-secondary h-10 w-full text-xs"
              >
                <CheckCircle2 className="h-4 w-4 text-[var(--accent-success)]" />
                Já paguei — Avisar garçom
              </button>
            </div>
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
