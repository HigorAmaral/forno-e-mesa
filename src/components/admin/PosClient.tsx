"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CloudOff,
  CloudUpload,
  Copy,
  Database,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { calculateCashChange, calculateOrderTotals, formatBRL, roundMoney } from "@/lib/domain";
import { applyPendingSalesToProducts, generateClientTxId } from "@/lib/offline/helpers";
import { generateOfflinePixQr } from "@/lib/offline/pix-client";
import { loadPdvSnapshot, savePdvSnapshot } from "@/lib/offline/storage";
import { ProductPhoto } from "@/components/ui/ProductPhoto";
import { ReceiptPrintModal } from "@/components/ui/ReceiptPrintModal";
import { ProductCustomizerModal } from "@/components/storefront/ProductCustomizerModal";
import { OFFLINE_SYNCED_EVENT, useOfflineSync } from "./OfflineSyncProvider";
import type {
  CategoryDto,
  CustomerProfileDto,
  DiningTableDto,
  OrderDto,
  PdvOfflineSnapshotDto,
  PixQrPayloadDto,
  ProductDto,
  SelectedModifierSnapshot,
  StoreSettingsDto,
} from "@/lib/types";

interface PosLine {
  key: string;
  product: ProductDto;
  qty: number;
  notes: string;
  modifiers: SelectedModifierSnapshot[];
}

export function PosClient({
  categories,
  products,
  tables,
  customers,
  storeSettings,
}: {
  categories: CategoryDto[];
  products: ProductDto[];
  tables: DiningTableDto[];
  customers: CustomerProfileDto[];
  storeSettings: StoreSettingsDto;
}) {
  const {
    isOnline,
    queue,
    pendingCount,
    pendingTotal,
    isSyncing,
    snapshotMeta,
    enqueueSale,
    syncNow,
    refreshSnapshot,
    reportNetworkFailure,
    syncSnapshotMetaFromData,
    setQueueDrawerOpen,
  } = useOfflineSync();

  const [catalogCategories, setCatalogCategories] = useState<CategoryDto[]>(categories);
  const [catalogProducts, setCatalogProducts] = useState<ProductDto[]>(products);
  const [catalogTables, setCatalogTables] = useState<DiningTableDto[]>(tables);
  const [catalogCustomers, setCatalogCustomers] = useState<CustomerProfileDto[]>(customers);
  const [catalogSettings, setCatalogSettings] = useState<StoreSettingsDto>(storeSettings);

  const [channel, setChannel] = useState<"PDV_BALCAO" | "MESA" | "RETIRADA">("PDV_BALCAO");
  const [tableNumber, setTableNumber] = useState<number>(tables[0]?.number ?? 1);
  const [customerId, setCustomerId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState<number | "ALL">("ALL");
  const [cart, setCart] = useState<PosLine[]>([]);
  const [discount, setDiscount] = useState("0");
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDITO" | "DEBITO" | "DINHEIRO" | "VALE_REFEICAO" | "MISTO">("PIX");
  const [splitParts, setSplitParts] = useState<Array<{ method: "PIX" | "CREDITO" | "DEBITO" | "DINHEIRO" | "VALE_REFEICAO"; amount: string }>>([
    { method: "PIX", amount: "" },
    { method: "DINHEIRO", amount: "" },
  ]);
  const [receivedCash, setReceivedCash] = useState("");
  const [customizing, setCustomizing] = useState<ProductDto | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<OrderDto | null>(null);
  const [pixModal, setPixModal] = useState<PixQrPayloadDto | null>(null);
  const [pixBusy, setPixBusy] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Persist fresh SSR snapshot to IndexedDB when online, or hydrate newer cache when offline
  useEffect(() => {
    let active = true;
    const serverCachedAt = new Date().toISOString();
    const initialSnapshot: PdvOfflineSnapshotDto = {
      categories,
      products,
      tables,
      customers,
      storeSettings,
      cachedAt: serverCachedAt,
    };

    void (async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cached = await loadPdvSnapshot();
        if (active && cached) {
          setCatalogCategories(cached.categories);
          setCatalogProducts(cached.products);
          setCatalogTables(cached.tables);
          setCatalogCustomers(cached.customers);
          setCatalogSettings(cached.storeSettings);
          syncSnapshotMetaFromData(cached);
          return;
        }
      }
      await savePdvSnapshot(initialSnapshot);
      if (active) {
        syncSnapshotMetaFromData(initialSnapshot);
      }
    })();

    return () => {
      active = false;
    };
  }, [categories, products, tables, customers, storeSettings, syncSnapshotMetaFromData]);

  // Refresh catalog after queued offline sales finish syncing
  useEffect(() => {
    const onSynced = () => {
      void (async () => {
        const updated = await refreshSnapshot();
        if (!updated) return;
        setCatalogCategories(updated.categories);
        setCatalogProducts(updated.products);
        setCatalogTables(updated.tables);
        setCatalogCustomers(updated.customers);
        setCatalogSettings(updated.storeSettings);
      })();
    };
    window.addEventListener(OFFLINE_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(OFFLINE_SYNCED_EVENT, onSynced);
  }, [refreshSnapshot]);

  const displayProducts = useMemo(
    () => applyPendingSalesToProducts(catalogProducts, queue),
    [catalogProducts, queue],
  );

  const selectedCustomer = useMemo(
    () => catalogCustomers.find((c) => String(c.id) === customerId) ?? null,
    [catalogCustomers, customerId],
  );
  const canRedeemLoyalty = Boolean(
    selectedCustomer && selectedCustomer.loyaltyPoints >= catalogSettings.loyaltyRedeemPoints,
  );
  const loyaltyDiscount = canRedeemLoyalty && redeemPoints ? catalogSettings.loyaltyRedeemValue : 0;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return displayProducts.filter((p) => {
      if (!p.isAvailable) return false;
      if (activeCat !== "ALL" && p.categoryId !== activeCat) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [displayProducts, activeCat, search]);

  const totals = useMemo(() => {
    return calculateOrderTotals({
      items: cart.map((l) => ({
        qty: l.qty,
        unitPrice: l.product.price,
        modifiersTotal: l.modifiers.reduce((s, m) => s + m.priceDelta, 0),
      })),
      discount: (Number(discount) || 0) + loyaltyDiscount,
      applyServiceFee: channel === "MESA",
      serviceFeeRate: catalogSettings.defaultServiceFeePct / 100,
    });
  }, [cart, discount, loyaltyDiscount, channel, catalogSettings.defaultServiceFeePct]);

  const splitSum = useMemo(
    () => roundMoney(splitParts.reduce((s, p) => s + (Number(p.amount) || 0), 0)),
    [splitParts],
  );
  const splitRemaining = roundMoney(totals.total - splitSum);

  const changeDue =
    paymentMethod === "DINHEIRO" && Number(receivedCash) > 0
      ? calculateCashChange(totals.total, Number(receivedCash))
      : 0;

  function addLine(product: ProductDto, qty: number, notes = "", modifiers: SelectedModifierSnapshot[] = []) {
    const key = `${product.id}-${modifiers.map((m) => m.optionId).sort().join(",")}-${notes}`;
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, qty: roundMoney(x.qty + qty) } : x));
      }
      return [...prev, { key, product, qty, notes, modifiers }];
    });
  }

  async function finalizeSale(payNow: boolean) {
    if (cart.length === 0) return;
    if (payNow && paymentMethod === "MISTO" && Math.abs(splitRemaining) > 0.02) {
      setFeedback({ ok: false, text: `Ajuste as parcelas do pagamento misto (restam ${formatBRL(splitRemaining)}).` });
      return;
    }

    setBusy(true);
    setFeedback(null);

    const activeSplits =
      payNow && paymentMethod === "MISTO"
        ? splitParts
            .filter((p) => (Number(p.amount) || 0) > 0)
            .map((p) => ({ method: p.method, amount: Number(p.amount) }))
        : undefined;

    const clientTxId = generateClientTxId();
    const createdAt = new Date().toISOString();
    const selectedTable = channel === "MESA" ? catalogTables.find((t) => t.number === tableNumber) ?? null : null;

    const orderPayload: Record<string, unknown> = {
      channel,
      tableNumber: channel === "MESA" ? tableNumber : undefined,
      customerId: customerId ? Number(customerId) : undefined,
      redeemLoyaltyPoints: canRedeemLoyalty && redeemPoints,
      discount: Number(discount) || 0,
      applyServiceFee: channel === "MESA",
      payNow,
      paymentMethod: payNow ? paymentMethod : undefined,
      splitPayments: activeSplits,
      items: cart.map((l) => ({
        productId: l.product.id,
        qty: l.qty,
        notes: l.notes || undefined,
        selectedOptionIds: l.modifiers.map((m) => m.optionId),
      })),
      clientTxId,
    };

    const resetFormState = () => {
      setCart([]);
      setDiscount("0");
      setRedeemPoints(false);
      setReceivedCash("");
      setPixModal(null);
      setSplitParts([
        { method: "PIX", amount: "" },
        { method: "DINHEIRO", amount: "" },
      ]);
    };

    const saveSaleOffline = async (reasonPrefix?: string) => {
      const saved = await enqueueSale({
        clientTxId,
        createdAt,
        payload: orderPayload,
        previewParams: {
          channel,
          payNow,
          paymentMethod: payNow ? paymentMethod : undefined,
          splitPayments: activeSplits,
          receivedCash: paymentMethod === "DINHEIRO" ? Number(receivedCash) || 0 : undefined,
          discount: Number(discount) || 0,
          loyaltyDiscount,
          applyServiceFee: channel === "MESA",
          tableNumber: channel === "MESA" ? tableNumber : null,
          tableName: selectedTable?.name ?? null,
          customerId: selectedCustomer?.id ?? null,
          customerName: selectedCustomer?.name ?? null,
          customerPhone: selectedCustomer?.phone ?? null,
          storeSettings: catalogSettings,
          lines: cart.map((l) => ({
            productId: l.product.id,
            productName: l.product.name,
            prepStation: l.product.prepStation,
            qty: l.qty,
            unitPrice: l.product.price,
            modifiers: l.modifiers,
            notes: l.notes || undefined,
          })),
        },
      });
      resetFormState();
      setReceiptOrder(saved.previewOrder);
      setFeedback({
        ok: true,
        text: `${reasonPrefix ? `${reasonPrefix} · ` : ""}Venda salva em contingência (${saved.offlineCode})! Será sincronizada automaticamente.`,
      });
    };

    try {
      if (!isOnline) {
        await saveSaleOffline("Sem conexão");
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);

      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(orderPayload),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status >= 500 || res.status === 408) {
          reportNetworkFailure();
          await saveSaleOffline("Servidor indisponível");
          return;
        }

        const json = await res.json();
        if (!res.ok) {
          setFeedback({ ok: false, text: json.error ?? "Erro ao lançar venda." });
          return;
        }

        resetFormState();
        setReceiptOrder(json.order as OrderDto);
        setFeedback({ ok: true, text: `Pedido ${json.order.code} registrado com sucesso!` });
      } catch {
        clearTimeout(timer);
        reportNetworkFailure();
        await saveSaleOffline("Conexão caiu durante o envio");
      }
    } finally {
      setBusy(false);
    }
  }

  async function showPixQr() {
    if (cart.length === 0 || totals.total <= 0) return;
    setPixBusy(true);
    setFeedback(null);
    const txid = `PDV${Date.now().toString().slice(-6)}`;
    const description = `PDV ${catalogSettings.storeName}`;

    const buildLocalPix = async () => {
      const localQr = await generateOfflinePixQr({
        amount: totals.total,
        storeSettings: catalogSettings,
        txid,
        description,
      });
      setPixModal(localQr);
    };

    try {
      if (!isOnline) {
        await buildLocalPix();
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);

      try {
        const res = await fetch("/api/admin/payments/pix-qr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: totals.total,
            txid,
            description,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status >= 500 || res.status === 408) {
          reportNetworkFailure();
          await buildLocalPix();
          return;
        }

        const json = await res.json();
        if (!res.ok) {
          setFeedback({ ok: false, text: json.error ?? "Erro ao gerar QR PIX." });
          return;
        }
        setPixModal(json as PixQrPayloadDto);
      } catch {
        clearTimeout(timer);
        reportNetworkFailure();
        await buildLocalPix();
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erro ao gerar QR PIX offline.",
      });
    } finally {
      setPixBusy(false);
    }
  }

  function copyPix() {
    if (!pixModal?.pixPayload) return;
    void navigator.clipboard?.writeText(pixModal.pixPayload);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2500);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Catalog */}
      <div className="space-y-4 lg:col-span-8">
        <div>
          <h1 className="font-display text-3xl font-bold">PDV Balcão &amp; Comandas</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Lançamento rápido com baixa automática de estoque, troco, PIX offline e cupom 80mm.
          </p>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
            !isOnline
              ? "border-amber-500/40 bg-amber-500/15 text-amber-900 dark:text-amber-200"
              : pendingCount > 0
                ? "border-sky-500/35 bg-sky-500/10 text-sky-900 dark:text-sky-200"
                : "border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 font-medium">
            {!isOnline ? (
              <CloudOff className="h-3.5 w-3.5 shrink-0" />
            ) : pendingCount > 0 ? (
              <CloudUpload className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Database className="h-3.5 w-3.5 shrink-0 text-[var(--accent-success)]" />
            )}
            <span>
              {!isOnline
                ? `Operando offline · vendas salvas como OFF-XXXX`
                : snapshotMeta
                  ? `Cache offline pronto · ${snapshotMeta.productsCount} produtos`
                  : "Preparando cache offline..."}
            </span>
            {pendingCount > 0 && (
              <span className="font-mono-num rounded-full bg-amber-600/15 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                {pendingCount} pendente(s) · {formatBRL(pendingTotal)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isOnline && pendingCount > 0 && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void syncNow({ includeErrors: true })}
                className="rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
              >
                {isSyncing ? "Sincronizando..." : "Sincronizar agora"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setQueueDrawerOpen(true)}
              className="btn-secondary h-7 px-2.5 text-[11px]"
            >
              Contingência / Fila
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto ou SKU..."
              className="input-field py-2 pl-9"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCat("ALL")}
              className={`rounded-xl px-3 py-2 text-xs font-bold ${
                activeCat === "ALL" ? "bg-[var(--accent-primary)] text-white" : "btn-secondary"
              }`}
            >
              Todos
            </button>
            {catalogCategories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCat(c.id)}
                className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold ${
                  activeCat === c.id ? "bg-[var(--accent-primary)] text-white" : "btn-secondary"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredProducts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if ((p.modifierGroups?.length ?? 0) > 0) setCustomizing(p);
                else addLine(p, p.unit === "KG" ? 0.5 : 1);
              }}
              className="surface-card-interactive flex flex-col gap-2 p-3 text-left"
            >
              <ProductPhoto src={p.imageUrl} alt={p.name} sector={p.category?.sector} className="h-24 w-full" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{p.name}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {p.sku} · Est: {p.stockQty} {p.unit}
                </p>
              </div>
              <p className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
                {formatBRL(p.price)} <span className="text-[10px] font-normal text-[var(--text-muted)]">/{p.unit}</span>
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Cart & Checkout Panel */}
      <aside className="surface-card flex h-fit flex-col space-y-4 p-5 lg:sticky lg:top-20 lg:col-span-4">
        <h2 className="font-display flex items-center gap-2 text-lg font-bold">
          <ShoppingCart className="h-5 w-5 text-[var(--accent-primary)]" />
          Comanda Atual
        </h2>

        {feedback && (
          <div className={`rounded-xl px-3 py-2 text-xs font-bold ${feedback.ok ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]" : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"}`}>
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-elevated)] p-1 text-xs font-bold">
          {[
            { id: "PDV_BALCAO", label: "Balcão" },
            { id: "MESA", label: "Mesa" },
            { id: "RETIRADA", label: "Retirada" },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannel(c.id as typeof channel)}
              className={`rounded-lg py-1.5 ${channel === c.id ? "bg-[var(--bg-surface)] shadow-sm" : "text-[var(--text-secondary)]"}`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {channel === "MESA" && (
          <label className="field-label">
            Mesa
            <select value={tableNumber} onChange={(e) => setTableNumber(Number(e.target.value))} className="input-field py-2">
              {catalogTables.map((t) => (
                <option key={t.id} value={t.number}>{t.name} ({t.status})</option>
              ))}
            </select>
          </label>
        )}

        <label className="field-label">
          Cliente Fidelidade (opcional)
          <select
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setRedeemPoints(false);
            }}
            className="input-field py-2 normal-case font-normal"
          >
            <option value="">Sem vínculo</option>
            {catalogCustomers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.loyaltyPoints} pts)</option>
            ))}
          </select>
        </label>

        {canRedeemLoyalty && (
          <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--brand-gold)]/40 bg-[var(--brand-gold-soft)] px-3 py-2 text-xs">
            <span>
              Resgatar <strong>{catalogSettings.loyaltyRedeemPoints} pts</strong> ({formatBRL(catalogSettings.loyaltyRedeemValue)} OFF)
            </span>
            <input
              type="checkbox"
              checked={redeemPoints}
              onChange={(e) => setRedeemPoints(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
        )}

        <div className="max-h-60 space-y-2 overflow-y-auto border-y border-[var(--border-warm)] py-3">
          {cart.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">Clique em um item para adicionar</p>
          ) : (
            cart.map((l) => (
              <div key={l.key} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{l.product.name}</p>
                  {l.modifiers.length > 0 && (
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {l.modifiers.map((m) => m.optionName).join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((x) => (x.key === l.key ? { ...x, qty: roundMoney(x.qty - (l.product.unit === "KG" ? 0.25 : 1)) } : x))
                          .filter((x) => x.qty > 0),
                      )
                    }
                    className="rounded border border-[var(--border-warm)] p-1"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-mono-num min-w-[2rem] text-center font-bold">{l.qty}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev.map((x) => (x.key === l.key ? { ...x, qty: roundMoney(x.qty + (l.product.unit === "KG" ? 0.25 : 1)) } : x)),
                      )
                    }
                    className="rounded border border-[var(--border-warm)] p-1"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((x) => x.key !== l.key))}
                    className="ml-1 text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="field-label">
            Desconto (R$)
            <input type="number" step="0.5" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="input-field font-mono-num py-2" />
          </label>
          <label className="field-label">
            Pagamento
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} className="input-field py-2">
              <option value="PIX">PIX</option>
              <option value="CREDITO">Crédito</option>
              <option value="DEBITO">Débito</option>
              <option value="VALE_REFEICAO">Vale Refeição</option>
              <option value="DINHEIRO">Dinheiro</option>
              <option value="MISTO">Misto (Dividir)</option>
            </select>
          </label>
        </div>

        {paymentMethod === "MISTO" && (
          <div className="space-y-2 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-2.5 text-xs">
            {splitParts.map((part, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={part.method}
                  onChange={(e) => {
                    const next = [...splitParts];
                    next[idx] = { ...part, method: e.target.value as typeof part.method };
                    setSplitParts(next);
                  }}
                  className="input-field flex-1 py-1.5 text-xs"
                >
                  <option value="PIX">PIX</option>
                  <option value="CREDITO">Crédito</option>
                  <option value="DEBITO">Débito</option>
                  <option value="VALE_REFEICAO">VR</option>
                  <option value="DINHEIRO">Dinheiro</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="R$"
                  value={part.amount}
                  onChange={(e) => {
                    const next = [...splitParts];
                    next[idx] = { ...part, amount: e.target.value };
                    setSplitParts(next);
                  }}
                  className="input-field font-mono-num w-24 py-1.5 text-xs"
                />
              </div>
            ))}
            <div className="flex items-center justify-between pt-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSplitParts([...splitParts, { method: "CREDITO", amount: "" }])}
                className="font-bold text-[var(--accent-primary)] hover:underline"
              >
                + Parcela
              </button>
              <span className={`font-mono-num font-bold ${Math.abs(splitRemaining) <= 0.02 ? "text-[var(--accent-success)]" : "text-[var(--accent-warning)]"}`}>
                {Math.abs(splitRemaining) <= 0.02 ? "Fechado ✓" : `Faltam ${formatBRL(splitRemaining)}`}
              </span>
            </div>
          </div>
        )}

        {paymentMethod === "DINHEIRO" && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <input
              type="number"
              step="0.01"
              value={receivedCash}
              onChange={(e) => setReceivedCash(e.target.value)}
              placeholder="Recebido em R$"
              className="input-field font-mono-num py-2"
            />
            <span className="font-mono-num shrink-0 font-bold text-[var(--accent-success)]">
              Troco: {formatBRL(changeDue)}
            </span>
          </div>
        )}

        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-[var(--text-secondary)]">
            <span>Subtotal</span>
            <span className="font-mono-num">{formatBRL(totals.subtotal)}</span>
          </div>
          {totals.discount > 0 && (
            <div className="flex justify-between font-semibold text-[var(--accent-success)]">
              <span>Descontos{loyaltyDiscount > 0 ? " (incl. fidelidade)" : ""}</span>
              <span className="font-mono-num">-{formatBRL(totals.discount)}</span>
            </div>
          )}
          {totals.serviceFee > 0 && (
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Taxa de serviço ({catalogSettings.defaultServiceFeePct}%)</span>
              <span className="font-mono-num">{formatBRL(totals.serviceFee)}</span>
            </div>
          )}
          <div className="flex justify-between pt-1 text-base font-bold">
            <span>Total</span>
            <span className="font-mono-num text-[var(--accent-primary)]">{formatBRL(totals.total)}</span>
          </div>
        </div>

        {paymentMethod === "PIX" && cart.length > 0 && (
          <button
            type="button"
            disabled={pixBusy || busy}
            onClick={showPixQr}
            className="btn-secondary h-10 w-full text-xs"
          >
            <QrCode className="h-4 w-4 text-[var(--accent-primary)]" />
            {pixBusy ? "Gerando QR PIX..." : `Mostrar QR PIX · ${formatBRL(totals.total)}`}
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy || cart.length === 0}
            onClick={() => finalizeSale(false)}
            className="btn-secondary h-11 text-xs"
          >
            {channel === "MESA" ? "Enviar p/ Mesa" : "Abrir Comanda"}
          </button>
          <button
            type="button"
            disabled={busy || cart.length === 0}
            onClick={() => finalizeSale(true)}
            className="btn-primary h-11 text-xs"
          >
            {busy ? "Salvando..." : "Receber Agora"}
          </button>
        </div>
      </aside>

      {pixModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setPixModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QR Code PIX no balcão"
            className="surface-card animate-modal w-full max-w-sm space-y-4 p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-left">
              <div>
                <h3 className="text-base font-bold">Cobrança PIX no Balcão</h3>
                <p className="text-xs text-[var(--text-muted)]">{pixModal.merchantName}</p>
              </div>
              <button
                type="button"
                onClick={() => setPixModal(null)}
                aria-label="Fechar"
                className="btn-secondary h-8 w-8 p-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="font-mono-num text-2xl font-bold text-[var(--accent-primary)]">
              {formatBRL(pixModal.amount)}
            </p>

            {pixModal.generatedOffline && (
              <p className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                Gerado localmente (Modo Offline) · Padrão Banco Central — cliente paga pelo 4G
              </p>
            )}

            {pixModal.qrDataUrl && (
              <div className="mx-auto w-fit rounded-xl border border-[var(--border-warm)] bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pixModal.qrDataUrl}
                  alt="QR Code PIX Balcão"
                  className="h-52 w-52"
                />
              </div>
            )}

            <div className="font-mono break-all rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-2 text-[10px] text-[var(--text-secondary)]">
              {pixModal.pixPayload}
            </div>

            <div className="space-y-2">
              <button type="button" onClick={copyPix} className="btn-secondary h-9 w-full text-xs">
                {copiedPix ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedPix ? "Copiado!" : "Copiar PIX Copia e Cola"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => finalizeSale(true)}
                className="btn-primary h-10 w-full text-xs"
              >
                {busy ? "Finalizando..." : "Recebido — Concluir Venda"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductCustomizerModal
        key={customizing?.id ?? "none"}
        product={customizing}
        onClose={() => setCustomizing(null)}
        onConfirm={({ product, qty, notes, selectedModifiers }) => addLine(product, qty, notes, selectedModifiers)}
      />

      <ReceiptPrintModal
        order={receiptOrder}
        storeName={catalogSettings.storeName}
        storeAddress={catalogSettings.address}
        storePhone={catalogSettings.phone}
        printBridgeUrl={catalogSettings.printBridgeUrl}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
