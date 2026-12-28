import type { PdvOfflineSnapshotDto, PendingOfflineSale } from "../types";

const DB_NAME = "forno_e_mesa_offline_v1";
const DB_VERSION = 1;
const STORE_SNAPSHOTS = "snapshots";
const STORE_QUEUE = "pending_sales";
const STORE_META = "meta";

const SNAPSHOT_KEY = "pdv_v1";
const SEQ_KEY = "offline_seq";

const LS_SNAPSHOT_KEY = "fm_offline_pdv_snapshot_v1";
const LS_QUEUE_KEY = "fm_offline_pending_sales_v1";
const LS_SEQ_KEY = "fm_offline_seq_v1";
const LS_MANUAL_OFFLINE_KEY = "fm_manual_offline_mode";

export const OFFLINE_QUEUE_EVENT = "fm-offline-queue-changed";
const BROADCAST_CHANNEL_NAME = "fm-offline-sync";

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

function hasIndexedDb(): boolean {
  return hasWindow() && typeof window.indexedDB !== "undefined";
}

function notifyOfflineChange(): void {
  if (!hasWindow()) return;
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  } catch {
    // ignore
  }
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      ch.postMessage({ type: "changed", ts: Date.now() });
      ch.close();
    }
  } catch {
    // ignore
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS);
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: "clientTxId" });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Falha ao abrir IndexedDB."));
  });
}

function readLsJson<T>(key: string, fallback: T): T {
  if (!hasWindow()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLsJson<T>(key: string, value: T): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function sortQueue(items: PendingOfflineSale[]): PendingOfflineSale[] {
  return [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function savePdvSnapshot(snapshot: PdvOfflineSnapshotDto): Promise<void> {
  if (!hasWindow()) return;
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
        tx.objectStore(STORE_SNAPSHOTS).put(snapshot, SNAPSHOT_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      notifyOfflineChange();
      return;
    } catch {
      // fallback to localStorage
    }
  }
  writeLsJson(LS_SNAPSHOT_KEY, snapshot);
  notifyOfflineChange();
}

export async function loadPdvSnapshot(): Promise<PdvOfflineSnapshotDto | null> {
  if (!hasWindow()) return null;
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      const result = await new Promise<PdvOfflineSnapshotDto | null>((resolve, reject) => {
        const tx = db.transaction(STORE_SNAPSHOTS, "readonly");
        const req = tx.objectStore(STORE_SNAPSHOTS).get(SNAPSHOT_KEY);
        req.onsuccess = () => resolve((req.result as PdvOfflineSnapshotDto | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (result) return result;
    } catch {
      // fallback to localStorage
    }
  }
  return readLsJson<PdvOfflineSnapshotDto | null>(LS_SNAPSHOT_KEY, null);
}

export async function nextOfflineSeq(): Promise<number> {
  if (!hasWindow()) return 1;
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      const next = await new Promise<number>((resolve, reject) => {
        const tx = db.transaction(STORE_META, "readwrite");
        const store = tx.objectStore(STORE_META);
        const getReq = store.get(SEQ_KEY);
        let assigned = 1;
        getReq.onsuccess = () => {
          const current = typeof getReq.result === "number" ? getReq.result : 0;
          assigned = current + 1;
          store.put(assigned, SEQ_KEY);
        };
        getReq.onerror = () => reject(getReq.error);
        tx.oncomplete = () => resolve(assigned);
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return next;
    } catch {
      // fallback to localStorage
    }
  }
  const current = readLsJson<number>(LS_SEQ_KEY, 0);
  const next = current + 1;
  writeLsJson(LS_SEQ_KEY, next);
  return next;
}

export async function listPendingSales(): Promise<PendingOfflineSale[]> {
  if (!hasWindow()) return [];
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      const rows = await new Promise<PendingOfflineSale[]>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readonly");
        const req = tx.objectStore(STORE_QUEUE).getAll();
        req.onsuccess = () => resolve((req.result as PendingOfflineSale[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return sortQueue(rows);
    } catch {
      // fallback to localStorage
    }
  }
  return sortQueue(readLsJson<PendingOfflineSale[]>(LS_QUEUE_KEY, []));
}

export async function upsertPendingSale(sale: PendingOfflineSale): Promise<void> {
  if (!hasWindow()) return;
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        tx.objectStore(STORE_QUEUE).put(sale);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      notifyOfflineChange();
      return;
    } catch {
      // fallback to localStorage
    }
  }
  const items = readLsJson<PendingOfflineSale[]>(LS_QUEUE_KEY, []);
  const idx = items.findIndex((x) => x.clientTxId === sale.clientTxId);
  if (idx >= 0) items[idx] = sale;
  else items.push(sale);
  writeLsJson(LS_QUEUE_KEY, items);
  notifyOfflineChange();
}

export async function updatePendingSale(
  clientTxId: string,
  patch: Partial<PendingOfflineSale>,
): Promise<PendingOfflineSale | null> {
  if (!hasWindow()) return null;
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      const updated = await new Promise<PendingOfflineSale | null>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        const store = tx.objectStore(STORE_QUEUE);
        const getReq = store.get(clientTxId);
        let result: PendingOfflineSale | null = null;
        getReq.onsuccess = () => {
          const existing = getReq.result as PendingOfflineSale | undefined;
          if (!existing) return;
          result = { ...existing, ...patch, clientTxId: existing.clientTxId };
          store.put(result);
        };
        getReq.onerror = () => reject(getReq.error);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      if (updated) notifyOfflineChange();
      return updated;
    } catch {
      // fallback to localStorage
    }
  }
  const items = readLsJson<PendingOfflineSale[]>(LS_QUEUE_KEY, []);
  const idx = items.findIndex((x) => x.clientTxId === clientTxId);
  if (idx < 0) return null;
  const updated = { ...items[idx], ...patch, clientTxId };
  items[idx] = updated;
  writeLsJson(LS_QUEUE_KEY, items);
  notifyOfflineChange();
  return updated;
}

export async function deletePendingSale(clientTxId: string): Promise<void> {
  if (!hasWindow()) return;
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        tx.objectStore(STORE_QUEUE).delete(clientTxId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      notifyOfflineChange();
      return;
    } catch {
      // fallback to localStorage
    }
  }
  const items = readLsJson<PendingOfflineSale[]>(LS_QUEUE_KEY, []);
  writeLsJson(
    LS_QUEUE_KEY,
    items.filter((x) => x.clientTxId !== clientTxId),
  );
  notifyOfflineChange();
}

export async function clearSyncedSales(): Promise<void> {
  if (!hasWindow()) return;
  const items = await listPendingSales();
  const syncedIds = items.filter((x) => x.status === "SYNCED").map((x) => x.clientTxId);
  if (syncedIds.length === 0) return;

  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, "readwrite");
        const store = tx.objectStore(STORE_QUEUE);
        for (const id of syncedIds) {
          store.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      notifyOfflineChange();
      return;
    } catch {
      // fallback to localStorage
    }
  }
  writeLsJson(
    LS_QUEUE_KEY,
    items.filter((x) => x.status !== "SYNCED"),
  );
  notifyOfflineChange();
}

export function getManualOfflineMode(): boolean {
  if (!hasWindow()) return false;
  try {
    return window.localStorage.getItem(LS_MANUAL_OFFLINE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setManualOfflineMode(enabled: boolean): void {
  if (!hasWindow()) return;
  try {
    if (enabled) {
      window.localStorage.setItem(LS_MANUAL_OFFLINE_KEY, "1");
    } else {
      window.localStorage.removeItem(LS_MANUAL_OFFLINE_KEY);
    }
  } catch {
    // ignore
  }
  notifyOfflineChange();
}

export function subscribeOfflineChanges(handler: () => void): () => void {
  if (!hasWindow()) return () => {};
  const onEvent = () => handler();
  window.addEventListener(OFFLINE_QUEUE_EVENT, onEvent);
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = () => handler();
    }
  } catch {
    channel = null;
  }
  return () => {
    window.removeEventListener(OFFLINE_QUEUE_EVENT, onEvent);
    channel?.close();
  };
}
