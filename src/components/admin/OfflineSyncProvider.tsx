"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  buildOfflinePreviewOrder,
  classifySyncFailure,
  formatOfflineCode,
  type BuildOfflinePreviewParams,
} from "@/lib/offline/helpers";
import {
  clearSyncedSales,
  deletePendingSale,
  getManualOfflineMode,
  listPendingSales,
  loadPdvSnapshot,
  nextOfflineSeq,
  savePdvSnapshot,
  setManualOfflineMode,
  subscribeOfflineChanges,
  updatePendingSale,
  upsertPendingSale,
} from "@/lib/offline/storage";
import type { PdvOfflineSnapshotDto, PendingOfflineSale } from "@/lib/types";

export interface OfflineSnapshotMeta {
  cachedAt: string;
  productsCount: number;
  customersCount: number;
  tablesCount: number;
}

export interface EnqueueOfflineSaleInput {
  clientTxId: string;
  createdAt: string;
  payload: Record<string, unknown>;
  previewParams: Omit<BuildOfflinePreviewParams, "clientTxId" | "offlineCode" | "createdAt" | "operatorName">;
}

interface OfflineSyncContextValue {
  networkOnline: boolean;
  manualOffline: boolean;
  isOnline: boolean;
  swReady: boolean;
  snapshotMeta: OfflineSnapshotMeta | null;
  queue: PendingOfflineSale[];
  pendingCount: number;
  errorCount: number;
  syncedCount: number;
  pendingTotal: number;
  isSyncing: boolean;
  authExpired: boolean;
  lastSyncAt: string | null;
  syncToast: string | null;
  queueDrawerOpen: boolean;
  setQueueDrawerOpen: (open: boolean) => void;
  setManualOffline: (enabled: boolean) => void;
  enqueueSale: (input: EnqueueOfflineSaleInput) => Promise<PendingOfflineSale>;
  syncNow: (options?: { includeErrors?: boolean }) => Promise<{ synced: number; failed: number }>;
  retrySale: (clientTxId: string) => Promise<void>;
  discardSale: (clientTxId: string) => Promise<void>;
  clearSynced: () => Promise<void>;
  refreshSnapshot: () => Promise<PdvOfflineSnapshotDto | null>;
  reportNetworkFailure: () => void;
  syncSnapshotMetaFromData: (snapshot: PdvOfflineSnapshotDto) => void;
  checkConnectivity: () => Promise<boolean>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

export const OFFLINE_SYNCED_EVENT = "fm-offline-synced";

function buildMeta(snapshot: PdvOfflineSnapshotDto): OfflineSnapshotMeta {
  return {
    cachedAt: snapshot.cachedAt,
    productsCount: snapshot.products.length,
    customersCount: snapshot.customers.length,
    tablesCount: snapshot.tables.length,
  };
}

export function OfflineSyncProvider({
  operatorName,
  children,
}: {
  operatorName: string;
  children: React.ReactNode;
}) {
  const [networkOnline, setNetworkOnline] = useState(true);
  const [manualOffline, setManualOfflineState] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [snapshotMeta, setSnapshotMeta] = useState<OfflineSnapshotMeta | null>(null);
  const [queue, setQueue] = useState<PendingOfflineSale[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);

  const syncingRef = useRef(false);
  const manualOfflineRef = useRef(false);
  const networkOnlineRef = useRef(true);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setSyncToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setSyncToast(null), 5000);
  }, []);

  const reloadQueue = useCallback(async () => {
    const rows = await listPendingSales();
    setQueue(rows);
    return rows;
  }, []);

  const syncSnapshotMetaFromData = useCallback((snapshot: PdvOfflineSnapshotDto) => {
    setSnapshotMeta(buildMeta(snapshot));
  }, []);

  const checkConnectivity = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined") return true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch("/api/health", {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      const ok = res.ok;
      networkOnlineRef.current = ok;
      setNetworkOnline(ok);
      return ok;
    } catch {
      networkOnlineRef.current = false;
      setNetworkOnline(false);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const refreshSnapshot = useCallback(async (): Promise<PdvOfflineSnapshotDto | null> => {
    if (manualOfflineRef.current || !networkOnlineRef.current) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch("/api/admin/pdv/snapshot", {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.status === 401 || res.status === 403) {
        setAuthExpired(true);
        return null;
      }
      if (!res.ok) return null;
      const data = (await res.json()) as PdvOfflineSnapshotDto;
      await savePdvSnapshot(data);
      setSnapshotMeta(buildMeta(data));
      setAuthExpired(false);
      return data;
    } catch {
      networkOnlineRef.current = false;
      setNetworkOnline(false);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const syncNow = useCallback(
    async (options?: { includeErrors?: boolean }): Promise<{ synced: number; failed: number }> => {
      if (syncingRef.current || manualOfflineRef.current) {
        return { synced: 0, failed: 0 };
      }

      const currentQueue = await listPendingSales();
      const targets = currentQueue.filter((item) => {
        if (item.status === "PENDING") return true;
        if (item.status === "ERROR" && options?.includeErrors) return true;
        return false;
      });
      if (targets.length === 0) return { synced: 0, failed: 0 };

      syncingRef.current = true;
      setIsSyncing(true);
      let synced = 0;
      let failed = 0;

      try {
        for (const item of targets) {
          if (manualOfflineRef.current) break;

          await updatePendingSale(item.clientTxId, {
            status: "SYNCING",
            lastError: null,
          });
          setQueue(await listPendingSales());

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);

          try {
            const res = await fetch("/api/orders", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...item.payload,
                clientTxId: item.clientTxId,
                offlineCode: item.offlineCode,
                offlineCreatedAt: item.createdAt,
              }),
              signal: controller.signal,
            });

            clearTimeout(timer);

            if (res.ok) {
              const json = (await res.json()) as { order?: { code?: string } };
              const syncedCode = json.order?.code ?? "SINCRONIZADO";
              await updatePendingSale(item.clientTxId, {
                status: "SYNCED",
                syncedOrderCode: syncedCode,
                syncedAt: new Date().toISOString(),
                attempts: item.attempts + 1,
                lastError: null,
              });
              synced += 1;
              networkOnlineRef.current = true;
              setNetworkOnline(true);
              setAuthExpired(false);
              continue;
            }

            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            const kind = classifySyncFailure(res.status);

            if (kind === "AUTH") {
              await updatePendingSale(item.clientTxId, {
                status: "PENDING",
                lastError: errBody.error ?? "Sessão expirada. Faça login novamente para sincronizar.",
              });
              setAuthExpired(true);
              failed += 1;
              break;
            }

            if (kind === "VALIDATION") {
              await updatePendingSale(item.clientTxId, {
                status: "ERROR",
                attempts: item.attempts + 1,
                lastError: errBody.error ?? "Erro de validação ao sincronizar pedido.",
              });
              failed += 1;
              continue;
            }

            await updatePendingSale(item.clientTxId, {
              status: "PENDING",
              attempts: item.attempts + 1,
              lastError: errBody.error ?? "Servidor temporariamente indisponível.",
            });
            networkOnlineRef.current = false;
            setNetworkOnline(false);
            failed += 1;
            break;
          } catch (err) {
            clearTimeout(timer);
            const msg =
              err instanceof Error && err.name === "AbortError"
                ? "Tempo limite de conexão esgotado."
                : "Sem conexão com o servidor.";
            await updatePendingSale(item.clientTxId, {
              status: "PENDING",
              attempts: item.attempts + 1,
              lastError: msg,
            });
            networkOnlineRef.current = false;
            setNetworkOnline(false);
            failed += 1;
            break;
          }
        }

        const refreshedQueue = await listPendingSales();
        setQueue(refreshedQueue);

        if (synced > 0) {
          setLastSyncAt(new Date().toISOString());
          showToast(
            synced === 1
              ? "1 venda offline sincronizada com sucesso!"
              : `${synced} vendas offline sincronizadas com sucesso!`,
          );
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent(OFFLINE_SYNCED_EVENT, { detail: { synced } }));
          }
        } else if (failed > 0 && options?.includeErrors) {
          showToast("Algumas vendas ainda aguardam sincronização. Verifique a fila.");
        }
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }

      return { synced, failed };
    },
    [showToast],
  );

  const setManualOffline = useCallback(
    (enabled: boolean) => {
      manualOfflineRef.current = enabled;
      setManualOfflineState(enabled);
      setManualOfflineMode(enabled);
      if (!enabled) {
        void (async () => {
          const online = await checkConnectivity();
          if (online) {
            await syncNow({ includeErrors: false });
          }
        })();
      }
    },
    [checkConnectivity, syncNow],
  );

  const reportNetworkFailure = useCallback(() => {
    networkOnlineRef.current = false;
    setNetworkOnline(false);
  }, []);

  const enqueueSale = useCallback(
    async (input: EnqueueOfflineSaleInput): Promise<PendingOfflineSale> => {
      const seq = await nextOfflineSeq();
      const offlineCode = formatOfflineCode(seq);
      const previewOrder = buildOfflinePreviewOrder({
        ...input.previewParams,
        clientTxId: input.clientTxId,
        offlineCode,
        createdAt: input.createdAt,
        operatorName,
      });

      const sale: PendingOfflineSale = {
        clientTxId: input.clientTxId,
        offlineCode,
        createdAt: input.createdAt,
        operatorName,
        payload: {
          ...input.payload,
          clientTxId: input.clientTxId,
          offlineCode,
          offlineCreatedAt: input.createdAt,
        },
        previewOrder,
        status: "PENDING",
        attempts: 0,
        lastError: null,
        syncedOrderCode: null,
        syncedAt: null,
      };

      await upsertPendingSale(sale);
      setQueue(await listPendingSales());
      return sale;
    },
    [operatorName],
  );

  const retrySale = useCallback(
    async (clientTxId: string) => {
      await updatePendingSale(clientTxId, { status: "PENDING", lastError: null });
      setQueue(await listPendingSales());
      if (!manualOfflineRef.current) {
        const online = await checkConnectivity();
        if (online) await syncNow({ includeErrors: true });
      }
    },
    [checkConnectivity, syncNow],
  );

  const discardSale = useCallback(async (clientTxId: string) => {
    await deletePendingSale(clientTxId);
    setQueue(await listPendingSales());
  }, []);

  const clearSynced = useCallback(async () => {
    await clearSyncedSales();
    setQueue(await listPendingSales());
  }, []);

  // Initial hydration from browser APIs & storage (async IIFE avoids synchronous setState warnings)
  useEffect(() => {
    let active = true;
    void (async () => {
      const manual = getManualOfflineMode();
      manualOfflineRef.current = manual;
      const initialNet = typeof navigator !== "undefined" ? navigator.onLine : true;
      networkOnlineRef.current = initialNet;

      const [rows, snap] = await Promise.all([listPendingSales(), loadPdvSnapshot()]);
      if (!active) return;

      setManualOfflineState(manual);
      setNetworkOnline(initialNet);
      setQueue(rows);
      if (snap) setSnapshotMeta(buildMeta(snap));

      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        void navigator.serviceWorker
          .getRegistration("/")
          .then((reg) => {
            if (active && reg) setSwReady(true);
          })
          .catch(() => undefined);
      }

      if (!manual) {
        const ok = await checkConnectivity();
        if (active && ok && rows.some((r) => r.status === "PENDING")) {
          await syncNow({ includeErrors: false });
        }
      }
    })();

    const unsubscribe = subscribeOfflineChanges(() => {
      void reloadQueue();
      void loadPdvSnapshot().then((snap) => {
        if (active && snap) setSnapshotMeta(buildMeta(snap));
      });
    });

    const onOnline = () => {
      void (async () => {
        if (manualOfflineRef.current) return;
        const ok = await checkConnectivity();
        if (ok) await syncNow({ includeErrors: false });
      })();
    };
    const onOffline = () => {
      networkOnlineRef.current = false;
      setNetworkOnline(false);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [checkConnectivity, reloadQueue, syncNow]);

  // Periodic health check & auto-sync every 15s when offline or with pending sales
  useEffect(() => {
    const pendingExists = queue.some((q) => q.status === "PENDING");
    if (manualOffline || (networkOnline && !pendingExists)) return;

    const timer = setInterval(() => {
      if (manualOfflineRef.current) return;
      void (async () => {
        const ok = await checkConnectivity();
        if (ok && pendingExists) {
          await syncNow({ includeErrors: false });
        }
      })();
    }, 15000);

    return () => clearInterval(timer);
  }, [queue, networkOnline, manualOffline, checkConnectivity, syncNow]);

  const counts = useMemo(() => {
    let pendingCount = 0;
    let errorCount = 0;
    let syncedCount = 0;
    let pendingTotal = 0;
    for (const item of queue) {
      if (item.status === "PENDING" || item.status === "SYNCING") {
        pendingCount += 1;
        pendingTotal += item.previewOrder.total;
      } else if (item.status === "ERROR") {
        errorCount += 1;
        pendingTotal += item.previewOrder.total;
      } else if (item.status === "SYNCED") {
        syncedCount += 1;
      }
    }
    return {
      pendingCount: pendingCount + errorCount,
      errorCount,
      syncedCount,
      pendingTotal: Math.round(pendingTotal * 100) / 100,
    };
  }, [queue]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      networkOnline,
      manualOffline,
      isOnline: networkOnline && !manualOffline,
      swReady,
      snapshotMeta,
      queue,
      pendingCount: counts.pendingCount,
      errorCount: counts.errorCount,
      syncedCount: counts.syncedCount,
      pendingTotal: counts.pendingTotal,
      isSyncing,
      authExpired,
      lastSyncAt,
      syncToast,
      queueDrawerOpen,
      setQueueDrawerOpen,
      setManualOffline,
      enqueueSale,
      syncNow,
      retrySale,
      discardSale,
      clearSynced,
      refreshSnapshot,
      reportNetworkFailure,
      syncSnapshotMetaFromData,
      checkConnectivity,
    }),
    [
      networkOnline,
      manualOffline,
      swReady,
      snapshotMeta,
      queue,
      counts,
      isSyncing,
      authExpired,
      lastSyncAt,
      syncToast,
      queueDrawerOpen,
      setManualOffline,
      enqueueSale,
      syncNow,
      retrySale,
      discardSale,
      clearSynced,
      refreshSnapshot,
      reportNetworkFailure,
      syncSnapshotMetaFromData,
      checkConnectivity,
    ],
  );

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}

export function useOfflineSync(): OfflineSyncContextValue {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error("useOfflineSync deve ser usado dentro de OfflineSyncProvider.");
  }
  return ctx;
}
