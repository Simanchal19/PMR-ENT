export const SYNC_COLLECTION_KEYS = [
  "tpm_customers_v4",
  "tpm_bills_v4",
  "tpm_payments_v4",
  "tpm_returns_v4",
  "tpm_cash_given_v4",
  "tpm_audit_logs_v1",
  "tpm_cement_brands_v1",
  "tpm_rod_sizes_v1",
  "tpm_hardware_items_v1",
  "tpm_payment_modes_v1",
  "tpm_bank_accounts_v1",
  "tpm_upi_providers_v1",
  "tpm_expense_categories_v1",
  "tpm_suppliers_v1",
  "tpm_purchase_bills_v1",
  "tpm_supplier_payments_v1",
  "tpm_purchase_returns_v1",
  "tpm_estimates_v1",
] as const;

export const SYNC_SINGLETON_KEYS = [
  "tpm_reward_settings_v1",
  "tpm_supplier_slab_settings_v1",
] as const;

// Transaction/user-owned collections where pre-sync offline entries on Device A
// should merge into Supabase if the browser has never synced before.
const MERGE_ON_FIRST_HYDRATE_KEYS = new Set<string>([
  "tpm_customers_v4",
  "tpm_bills_v4",
  "tpm_payments_v4",
  "tpm_returns_v4",
  "tpm_cash_given_v4",
  "tpm_suppliers_v1",
  "tpm_purchase_bills_v1",
  "tpm_supplier_payments_v1",
  "tpm_purchase_returns_v1",
  "tpm_estimates_v1",
]);

const HYDRATED_MARKER_KEY = "tpm_erp_sync_hydrated_v1";

export interface ErpSyncStatus {
  state: "idle" | "syncing" | "synced" | "setup_required" | "error";
  lastSyncedAt?: string;
  error?: string;
}

interface PendingChange {
  collectionKey: string;
  replace?: boolean;
  upserts: Map<string, { recordId: string; payload: unknown; sortOrder: number }>;
  deletes: Set<string>;
}

const lastCollectionSnapshots = new Map<string, Map<string, string>>();
const lastSingletonSnapshots = new Map<string, string>();
const pendingChanges = new Map<string, PendingChange>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let activeFlushPromise: Promise<void> | null = null;
let activePullPromise: Promise<ErpSyncStatus> | null = null;
let bootstrapCollector: (() => Record<string, unknown>) | null = null;

let currentStatus: ErpSyncStatus = { state: "idle" };

function isClient(): boolean {
  return typeof window !== "undefined";
}

function setStatus(next: ErpSyncStatus) {
  currentStatus = next;
  if (isClient()) {
    window.dispatchEvent(new Event("tpm_sync_status"));
  }
}

export function getErpSyncStatus(): ErpSyncStatus {
  return currentStatus;
}

export function resetErpSyncClientState(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  pendingChanges.clear();
  lastCollectionSnapshots.clear();
  lastSingletonSnapshots.clear();
  if (isClient()) {
    localStorage.removeItem(HYDRATED_MARKER_KEY);
  }
  setStatus({ state: "idle" });
}

export function registerErpBootstrapCollector(collector: () => Record<string, unknown>) {
  bootstrapCollector = collector;
}

function getRecordId(item: unknown, fallbackIdx: number, collectionKey: string): string {
  if (item && typeof item === "object") {
    const obj = item as Record<string, unknown>;
    if (obj.id !== undefined && obj.id !== null && String(obj.id).trim() !== "") {
      return String(obj.id);
    }
    if (obj.code !== undefined && obj.code !== null && String(obj.code).trim() !== "") {
      return String(obj.code);
    }
  }
  return `${collectionKey}-row-${fallbackIdx}`;
}

function buildRecordMap(collectionKey: string, items: unknown[]): Map<string, { json: string; item: unknown; idx: number }> {
  const map = new Map<string, { json: string; item: unknown; idx: number }>();
  items.forEach((item, idx) => {
    const id = getRecordId(item, idx, collectionKey);
    map.set(id, { json: JSON.stringify(item), item, idx });
  });
  return map;
}

function getOrCreatePendingChange(collectionKey: string): PendingChange {
  const existing = pendingChanges.get(collectionKey);
  if (existing) return existing;
  const created: PendingChange = {
    collectionKey,
    upserts: new Map(),
    deletes: new Set(),
  };
  pendingChanges.set(collectionKey, created);
  return created;
}

function scheduleFlush() {
  if (!isClient()) return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushPendingErpSync();
  }, 120);
}

export async function flushPendingErpSync(useKeepalive = false): Promise<void> {
  if (!isClient()) return;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  if (activeFlushPromise) {
    await activeFlushPromise;
    if (pendingChanges.size === 0) return;
  }

  if (pendingChanges.size === 0) return;

  const batch = Array.from(pendingChanges.values()).map((entry) => ({
    collectionKey: entry.collectionKey,
    replace: entry.replace,
    upserts: Array.from(entry.upserts.values()),
    deletes: Array.from(entry.deletes),
  }));
  pendingChanges.clear();

  const run = (async () => {
    setStatus({ ...currentStatus, state: "syncing", error: undefined });
    try {
      const res = await fetch("/api/erp-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", changes: batch }),
        keepalive: useKeepalive,
      });

      if (res.status === 401 || res.status === 403) {
        setStatus({ ...currentStatus, state: "idle" });
        return;
      }

      const data = await res.json().catch(() => null);
      if (data?.setupRequired) {
        setStatus({ state: "setup_required" });
        return;
      }

      if (!res.ok) {
        // Re-queue unsent changes on transient failure
        for (const item of batch) {
          const pending = getOrCreatePendingChange(item.collectionKey);
          if (item.replace) pending.replace = true;
          item.upserts.forEach((u) => {
            if (!pending.upserts.has(u.recordId)) pending.upserts.set(u.recordId, u);
          });
          item.deletes.forEach((id) => {
            if (!pending.upserts.has(id)) pending.deletes.add(id);
          });
        }
        setStatus({
          state: "error",
          lastSyncedAt: currentStatus.lastSyncedAt,
          error: data?.error || "Failed to sync changes to Supabase.",
        });
        return;
      }

      setStatus({
        state: "synced",
        lastSyncedAt: data?.serverTime || new Date().toISOString(),
      });
    } catch (err: any) {
      for (const item of batch) {
        const pending = getOrCreatePendingChange(item.collectionKey);
        if (item.replace) pending.replace = true;
        item.upserts.forEach((u) => {
          if (!pending.upserts.has(u.recordId)) pending.upserts.set(u.recordId, u);
        });
        item.deletes.forEach((id) => {
          if (!pending.upserts.has(id)) pending.deletes.add(id);
        });
      }
      setStatus({
        state: "error",
        lastSyncedAt: currentStatus.lastSyncedAt,
        error: err?.message || "Network error during sync.",
      });
    }
  })();

  activeFlushPromise = run;
  try {
    await run;
  } finally {
    activeFlushPromise = null;
  }
}

export function persistSyncedCollection<T>(
  collectionKey: string,
  items: T[],
  options?: { replace?: boolean; skipRemoteSync?: boolean }
): void {
  if (!isClient()) return;

  if (!options?.skipRemoteSync && !lastCollectionSnapshots.has(collectionKey)) {
    const prevRaw = localStorage.getItem(collectionKey);
    const prevSnap = new Map<string, string>();
    if (prevRaw) {
      try {
        const parsed = JSON.parse(prevRaw);
        if (Array.isArray(parsed)) {
          buildRecordMap(collectionKey, parsed).forEach((v, k) => prevSnap.set(k, v.json));
        }
      } catch {
        // Ignore corrupt previous state
      }
    }
    lastCollectionSnapshots.set(collectionKey, prevSnap);
  }

  localStorage.setItem(collectionKey, JSON.stringify(items));
  window.dispatchEvent(new Event("tpm_data_updated"));

  if (options?.skipRemoteSync) return;

  const prevSnap = lastCollectionSnapshots.get(collectionKey) || new Map<string, string>();
  const nextMap = buildRecordMap(collectionKey, items as unknown[]);
  const nextSnap = new Map<string, string>();
  const pending = getOrCreatePendingChange(collectionKey);

  if (options?.replace) {
    pending.replace = true;
    pending.upserts.clear();
    pending.deletes.clear();
  }

  const nowOrder = -Date.now();
  nextMap.forEach((entry, recordId) => {
    nextSnap.set(recordId, entry.json);
    const isNew = !prevSnap.has(recordId);
    const changed = options?.replace || prevSnap.get(recordId) !== entry.json;
    if (changed) {
      const sortOrder = !options?.replace && isNew && entry.idx === 0 && prevSnap.size > 0
        ? nowOrder
        : entry.idx;
      pending.deletes.delete(recordId);
      pending.upserts.set(recordId, {
        recordId,
        payload: entry.item,
        sortOrder,
      });
    }
  });

  if (!options?.replace) {
    prevSnap.forEach((_, recordId) => {
      if (!nextSnap.has(recordId)) {
        pending.upserts.delete(recordId);
        pending.deletes.add(recordId);
      }
    });
  }

  lastCollectionSnapshots.set(collectionKey, nextSnap);
  if (pending.replace || pending.upserts.size > 0 || pending.deletes.size > 0) {
    scheduleFlush();
  }
}

export function persistSyncedSingleton<T>(
  collectionKey: string,
  value: T,
  options?: { skipRemoteSync?: boolean }
): void {
  if (!isClient()) return;

  const serialized = JSON.stringify(value);
  localStorage.setItem(collectionKey, serialized);
  window.dispatchEvent(new Event("tpm_data_updated"));

  if (options?.skipRemoteSync) return;

  if (lastSingletonSnapshots.get(collectionKey) !== serialized) {
    lastSingletonSnapshots.set(collectionKey, serialized);
    const pending = getOrCreatePendingChange(collectionKey);
    pending.deletes.delete("__singleton__");
    pending.upserts.set("__singleton__", {
      recordId: "__singleton__",
      payload: value,
      sortOrder: 0,
    });
    scheduleFlush();
  }
}

export function clearSyncedCollections(collectionKeys: string[]): void {
  if (!isClient()) return;
  for (const key of collectionKeys) {
    lastCollectionSnapshots.set(key, new Map());
    const pending = getOrCreatePendingChange(key);
    pending.replace = true;
    pending.upserts.clear();
    pending.deletes.clear();
  }
  scheduleFlush();
}

function collectLocalCollectionsSnapshot(): Record<string, unknown> {
  if (bootstrapCollector) {
    return bootstrapCollector();
  }
  const snapshot: Record<string, unknown> = {};
  for (const key of [...SYNC_COLLECTION_KEYS, ...SYNC_SINGLETON_KEYS]) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      snapshot[key] = JSON.parse(raw);
    } catch {
      // Ignore invalid JSON
    }
  }
  return snapshot;
}

function recordSnapshotsFromCollections(collections: Record<string, unknown>) {
  for (const key of SYNC_COLLECTION_KEYS) {
    const val = collections[key];
    if (Array.isArray(val)) {
      const snap = new Map<string, string>();
      buildRecordMap(key, val).forEach((entry, id) => snap.set(id, entry.json));
      lastCollectionSnapshots.set(key, snap);
    }
  }
  for (const key of SYNC_SINGLETON_KEYS) {
    const val = collections[key];
    if (val && typeof val === "object") {
      lastSingletonSnapshots.set(key, JSON.stringify(val));
    }
  }
}

export async function syncAllErpDataFromServer(force = false): Promise<ErpSyncStatus> {
  if (!isClient()) return currentStatus;
  if (activePullPromise) return activePullPromise;

  const run = (async (): Promise<ErpSyncStatus> => {
    // Push pending local writes first so a pull never clobbers recent edits
    if (pendingChanges.size > 0 || activeFlushPromise) {
      await flushPendingErpSync();
    }
    if (!force && pendingChanges.size > 0) {
      return currentStatus;
    }

    setStatus({ ...currentStatus, state: "syncing", error: undefined });

    try {
      const res = await fetch("/api/erp-sync", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        const idle: ErpSyncStatus = { state: "idle" };
        setStatus(idle);
        return idle;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const errStatus: ErpSyncStatus = {
          state: "error",
          lastSyncedAt: currentStatus.lastSyncedAt,
          error: data?.error || "Unable to fetch synced ERP records.",
        };
        setStatus(errStatus);
        return errStatus;
      }

      if (data?.setupRequired) {
        const setupStatus: ErpSyncStatus = { state: "setup_required" };
        setStatus(setupStatus);
        return setupStatus;
      }

      if (!data?.initialized) {
        // First time any device connects for this business: upload existing local data cleanly
        const localCollections = collectLocalCollectionsSnapshot();
        const bootRes = await fetch("/api/erp-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bootstrap", collections: localCollections }),
        });
        const bootData = await bootRes.json().catch(() => null);
        if (bootData?.setupRequired) {
          const setupStatus: ErpSyncStatus = { state: "setup_required" };
          setStatus(setupStatus);
          return setupStatus;
        }
        if (bootData?.alreadyInitialized) {
          // Another device initialized concurrently; hydrate from it
          activePullPromise = null;
          return syncAllErpDataFromServer(true);
        }
        if (!bootRes.ok) {
          const errStatus: ErpSyncStatus = {
            state: "error",
            error: bootData?.error || "Failed to initialize cloud sync.",
          };
          setStatus(errStatus);
          return errStatus;
        }

        recordSnapshotsFromCollections(localCollections);
        localStorage.setItem(HYDRATED_MARKER_KEY, "done");
        const okStatus: ErpSyncStatus = {
          state: "synced",
          lastSyncedAt: new Date().toISOString(),
        };
        setStatus(okStatus);
        return okStatus;
      }

      // Server has authoritative data
      const serverCollections = (data.collections || {}) as Record<string, unknown>;
      const wasHydratedBefore = localStorage.getItem(HYDRATED_MARKER_KEY) === "done";
      let didLocalChange = false;

      // On first-ever hydration on a browser, preserve any offline/pre-sync records not yet on server
      if (!wasHydratedBefore) {
        for (const key of Array.from(MERGE_ON_FIRST_HYDRATE_KEYS)) {
          const localRaw = localStorage.getItem(key);
          if (!localRaw) continue;
          try {
            const localArr = JSON.parse(localRaw);
            if (!Array.isArray(localArr) || localArr.length === 0) continue;

            const serverArr = Array.isArray(serverCollections[key])
              ? (serverCollections[key] as unknown[])
              : [];
            const serverIds = new Set(
              serverArr.map((item, idx) => getRecordId(item, idx, key))
            );
            const localOnly = localArr.filter(
              (item, idx) => !serverIds.has(getRecordId(item, idx, key))
            );

            if (localOnly.length > 0) {
              const merged = [...localOnly, ...serverArr];
              const pending = getOrCreatePendingChange(key);
              localOnly.forEach((item, idx) => {
                const recId = getRecordId(item, idx, key);
                pending.upserts.set(recId, {
                  recordId: recId,
                  payload: item,
                  sortOrder: -Date.now() - (localOnly.length - idx),
                });
              });
              serverCollections[key] = merged;
            }
          } catch {
            // Ignore malformed local data
          }
        }
      }

      for (const key of SYNC_COLLECTION_KEYS) {
        const hasServerKey = Object.prototype.hasOwnProperty.call(serverCollections, key);
        const targetArr = Array.isArray(serverCollections[key])
          ? (serverCollections[key] as unknown[])
          : [];

        if (!hasServerKey && !wasHydratedBefore) {
          // If server has no records for a default catalog yet, keep local catalog and push it once
          const localRaw = localStorage.getItem(key);
          if (localRaw) {
            try {
              const localArr = JSON.parse(localRaw);
              if (Array.isArray(localArr) && localArr.length > 0) {
                const pending = getOrCreatePendingChange(key);
                localArr.forEach((item, idx) => {
                  const recId = getRecordId(item, idx, key);
                  pending.upserts.set(recId, { recordId: recId, payload: item, sortOrder: idx });
                });
                serverCollections[key] = localArr;
                continue;
              }
            } catch {
              // ignore
            }
          }
        }

        const serialized = JSON.stringify(targetArr);
        if (localStorage.getItem(key) !== serialized) {
          localStorage.setItem(key, serialized);
          didLocalChange = true;
        }
      }

      for (const key of SYNC_SINGLETON_KEYS) {
        const serverVal = serverCollections[key];
        if (serverVal && typeof serverVal === "object") {
          const serialized = JSON.stringify(serverVal);
          if (localStorage.getItem(key) !== serialized) {
            localStorage.setItem(key, serialized);
            didLocalChange = true;
          }
        }
      }

      recordSnapshotsFromCollections(serverCollections);
      localStorage.setItem(HYDRATED_MARKER_KEY, "done");

      if (didLocalChange) {
        window.dispatchEvent(new Event("tpm_data_updated"));
      }

      if (pendingChanges.size > 0) {
        await flushPendingErpSync();
      }

      const syncedStatus: ErpSyncStatus = {
        state: "synced",
        lastSyncedAt: data.serverTime || new Date().toISOString(),
      };
      setStatus(syncedStatus);
      return syncedStatus;
    } catch (err: any) {
      const errStatus: ErpSyncStatus = {
        state: "error",
        lastSyncedAt: currentStatus.lastSyncedAt,
        error: err?.message || "Sync failed.",
      };
      setStatus(errStatus);
      return errStatus;
    }
  })();

  activePullPromise = run;
  try {
    return await run;
  } finally {
    activePullPromise = null;
  }
}
