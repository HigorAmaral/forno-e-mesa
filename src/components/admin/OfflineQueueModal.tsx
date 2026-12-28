"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  Database,
  Printer,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { channelLabel, formatBRL, paymentMethodLabel } from "@/lib/domain";
import { ReceiptPrintModal } from "@/components/ui/ReceiptPrintModal";
import { useOfflineSync } from "./OfflineSyncProvider";
import type { OrderDto, PendingOfflineSale } from "@/lib/types";

function statusBadge(sale: PendingOfflineSale): { label: string; cls: string } {
  switch (sale.status) {
    case "SYNCED":
      return {
        label: sale.syncedOrderCode ? `Sincronizado (${sale.syncedOrderCode})` : "Sincronizado",
        cls: "bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
      };
    case "SYNCING":
      return {
        label: "Sincronizando...",
        cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
      };
    case "ERROR":
      return {
        label: "Erro de validação",
        cls: "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]",
      };
    default:
      return {
        label: "Aguardando sync",
        cls: "bg-[var(--accent-warning-soft,rgba(217,119,6,0.14))] text-[var(--accent-warning,#B45309)]",
      };
  }
}

export function OfflineQueueModal({
  storeName,
  storeAddress,
  storePhone,
}: {
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
}) {
  const {
    queueDrawerOpen,
    setQueueDrawerOpen,
    isOnline,
    manualOffline,
    setManualOffline,
    swReady,
    snapshotMeta,
    queue,
    pendingCount,
    errorCount,
    syncedCount,
    pendingTotal,
    isSyncing,
    authExpired,
    lastSyncAt,
    syncNow,
    retrySale,
    discardSale,
    clearSynced,
    refreshSnapshot,
  } = useOfflineSync();

  const [refreshingCache, setRefreshingCache] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<OrderDto | null>(null);
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);

  if (!queueDrawerOpen) return null;

  async function handleRefreshCache() {
    setRefreshingCache(true);
    try {
      await refreshSnapshot();
    } finally {
      setRefreshingCache(false);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        onClick={() => setQueueDrawerOpen(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Central de Contingência Offline"
          className="surface-card animate-modal flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-warm)] px-5 py-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold">Contingência Offline &amp; Fila</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isOnline
                      ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {isOnline ? "Online" : manualOffline ? "Offline Manual" : "Sem Internet"}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Gerencie o cache local do PDV e a sincronização automática das vendas registradas sem conexão.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQueueDrawerOpen(false)}
              aria-label="Fechar central offline"
              className="btn-secondary h-8 w-8 shrink-0 p-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Manual Contingency Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-3.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  <CloudOff className="h-4 w-4 text-[var(--accent-primary)]" />
                  Modo Contingência Manual
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Use se a internet da loja estiver instável para continuar vendendo sem travamentos. As vendas serão enviadas ao desativar.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={manualOffline}
                onClick={() => setManualOffline(!manualOffline)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                  manualOffline
                    ? "border-amber-600 bg-amber-500"
                    : "border-[var(--border-warm)] bg-zinc-300 dark:bg-zinc-700"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    manualOffline ? "translate-x-6" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>

            {/* Auth Expired Warning */}
            {authExpired && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-danger)]/40 bg-[var(--accent-danger-soft)] p-3 text-xs text-[var(--accent-danger)]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-bold">Sessão de operador expirada</p>
                    <p>Suas vendas offline continuam salvas neste navegador. Faça login novamente para sincronizá-las.</p>
                  </div>
                </div>
                <a href="/admin/login?next=/admin/pdv" className="btn-primary h-8 px-3 text-xs">
                  Fazer Login
                </a>
              </div>
            )}

            {/* Local Cache Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-warm)] p-3.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {snapshotMeta
                      ? `Cache offline pronto · ${snapshotMeta.productsCount} produtos`
                      : "Cache ainda não carregado"}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {snapshotMeta
                      ? `${snapshotMeta.customersCount} clientes · ${snapshotMeta.tablesCount} mesas · Atualizado em ${new Date(snapshotMeta.cachedAt).toLocaleString("pt-BR")}`
                      : "Abra o PDV online uma vez para baixar o cardápio completo."}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Service Worker: {swReady ? "Ativo neste navegador" : "Aguardando registro / HTTP"}
                    {lastSyncAt ? ` · Última sync: ${new Date(lastSyncAt).toLocaleTimeString("pt-BR")}` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!isOnline || refreshingCache}
                onClick={handleRefreshCache}
                className="btn-secondary h-8 gap-1.5 px-3 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingCache ? "animate-spin" : ""}`} />
                {refreshingCache ? "Atualizando..." : "Atualizar cache"}
              </button>
            </div>

            {/* KPI Summary */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-warm)] p-3">
                <p className="text-[11px] text-[var(--text-muted)]">Pendentes</p>
                <p className="font-mono-num text-xl font-bold">{pendingCount - errorCount}</p>
              </div>
              <div className="rounded-xl border border-[var(--border-warm)] p-3">
                <p className="text-[11px] text-[var(--text-muted)]">Com erro</p>
                <p className={`font-mono-num text-xl font-bold ${errorCount > 0 ? "text-[var(--accent-danger)]" : ""}`}>
                  {errorCount}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-warm)] p-3">
                <p className="text-[11px] text-[var(--text-muted)]">Sincronizadas</p>
                <p className="font-mono-num text-xl font-bold text-[var(--accent-success)]">{syncedCount}</p>
              </div>
              <div className="rounded-xl border border-[var(--border-warm)] p-3">
                <p className="text-[11px] text-[var(--text-muted)]">Valor pendente</p>
                <p className="font-mono-num text-lg font-bold text-[var(--accent-primary)]">
                  {formatBRL(pendingTotal)}
                </p>
              </div>
            </div>

            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={!isOnline || isSyncing || pendingCount === 0}
                onClick={() => void syncNow({ includeErrors: true })}
                className="btn-primary h-9 gap-1.5 px-4 text-xs"
              >
                <CloudUpload className={`h-4 w-4 ${isSyncing ? "animate-pulse" : ""}`} />
                {isSyncing ? "Sincronizando..." : "Sincronizar Agora"}
              </button>
              {syncedCount > 0 && (
                <button
                  type="button"
                  onClick={() => void clearSynced()}
                  className="btn-secondary h-9 gap-1.5 px-3 text-xs"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-success)]" />
                  Limpar sincronizadas
                </button>
              )}
            </div>

            {/* Queue List */}
            {queue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-warm)] py-10 text-center">
                <p className="text-sm font-semibold text-[var(--text-secondary)]">
                  Nenhuma venda na fila offline
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Quando a internet cair, as vendas feitas no PDV aparecerão aqui até serem enviadas ao servidor.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {[...queue].reverse().map((sale) => {
                  const badge = statusBadge(sale);
                  const order = sale.previewOrder;
                  return (
                    <div
                      key={sale.clientTxId}
                      className="rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-sm font-bold">{sale.offlineCode}</span>
                            {sale.syncedOrderCode && (
                              <span className="font-mono-num text-xs font-bold text-[var(--accent-success)]">
                                → {sale.syncedOrderCode}
                              </span>
                            )}
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {new Date(sale.createdAt).toLocaleString("pt-BR")} · {channelLabel(order.channel)} ·{" "}
                            {paymentMethodLabel(order.paymentMethod)}
                            {sale.attempts > 0 ? ` · Tentativas: ${sale.attempts}` : ""}
                          </p>
                        </div>
                        <p className="font-mono-num text-sm font-bold text-[var(--accent-primary)]">
                          {formatBRL(order.total)}
                        </p>
                      </div>

                      <p className="mt-2 truncate text-[11px] text-[var(--text-secondary)]">
                        {order.items.map((it) => `${it.qty}x ${it.productName}`).join(" · ")}
                      </p>

                      {sale.lastError && (
                        <p className="mt-2 rounded-lg bg-[var(--accent-danger-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-danger)]">
                          {sale.lastError}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(order)}
                          className="btn-secondary h-7 gap-1 px-2.5 text-[11px]"
                        >
                          <Printer className="h-3 w-3" />
                          Cupom 80mm
                        </button>

                        {(sale.status === "PENDING" || sale.status === "ERROR") && (
                          <>
                            <button
                              type="button"
                              disabled={!isOnline || isSyncing}
                              onClick={() => void retrySale(sale.clientTxId)}
                              className="btn-secondary h-7 gap-1 px-2.5 text-[11px]"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Reenviar
                            </button>

                            {confirmDiscardId === sale.clientTxId ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void discardSale(sale.clientTxId);
                                    setConfirmDiscardId(null);
                                  }}
                                  className="rounded-md bg-[var(--accent-danger)] px-2.5 py-1 text-[11px] font-bold text-white"
                                >
                                  Confirmar descarte
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDiscardId(null)}
                                  className="btn-secondary h-7 px-2 text-[11px]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDiscardId(sale.clientTxId)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-warm)] px-2.5 text-[11px] font-semibold text-[var(--accent-danger)] hover:bg-[var(--accent-danger-soft)]"
                              >
                                <Trash2 className="h-3 w-3" />
                                Descartar
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <ReceiptPrintModal
        order={receiptOrder}
        storeName={storeName}
        storeAddress={storeAddress}
        storePhone={storePhone}
        onClose={() => setReceiptOrder(null)}
      />
    </>
  );
}
