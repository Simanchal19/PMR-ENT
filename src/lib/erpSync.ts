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

const LEGACY_STORAGE_KEYS_TO_PURGE = [
  "tpm_customers_v1",
  "tpm_bills_v1",
  "tpm_payments_v1",
  "tpm_returns_v1",
  "tpm_cash_given_v1",
  "tpm_customers_v2",
  "tpm_bills_v2",
  "tpm_payments_v2",
  "tpm_returns_v2",
  "tpm_cash_given_v2",
  "tpm_customers_v3",
  "tpm_bills_v3",
  "tpm_payments_v3",
  "tpm_returns_v3",
  "tpm_cash_given_v3",
  "tpm_business_profile_v1",
  "tpm_user_role_v1",
  "tpm_payment_modes_4core_v1",
  "tpm_erp_sync_hydrated_v1",
  ...SYNC_COLLECTION_KEYS,
  ...SYNC_SINGLETON_KEYS,
];

const MERGE_LEGACY_TRANSACTION_KEYS = new Set<string>([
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

// Authoritative client runtime state lives in RAM only (persisted in Supabase, NOT localStorage)
const memoryCollections = new Map<string, unknown[]>();
const memorySingletons = new Map<string, unknown>();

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
  memoryCollections.clear();
  memorySingletons.clear();
  lastCollectionSnapshots.clear();
  lastSingletonSnapshots.clear();
  setStatus({ state: "idle" });
}

export function registerErpBootstrapCollector(collector: () => Record<string, unknown>) {
  bootstrapCollector = collector;
}

export function readMemoryCollection<T>(collectionKey: string, fallback: () => T[]): T[] {
  if (!isClient()) return fallback();
  const existing = memoryCollections.get(collectionKey);
  if (Array.isArray(existing)) {
    return existing as T[];
  }
  const initial = fallback();
  memoryCollections.set(collectionKey, initial as unknown[]);
  return initial;
}

export function writeMemoryCollectionSilent<T>(collectionKey: string, items: T[]): void {
  if (!isClient()) return;
  memoryCollections.set(collectionKey, items as unknown[]);
}

export function readMemorySingleton<T>(collectionKey: string, fallback: () => T): T {
  if (!isClient()) return fallback();
  if (memorySingletons.has(collectionKey)) {
    return memorySingletons.get(collectionKey) as T;
  }
  const initial = fallback();
  memorySingletons.set(collectionKey, initial);
  return initial;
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

function buildRecordMap(
  collectionKey: string,
  items: unknown[]
): Map<string, { json: string; item: unknown; idx: number }> {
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
  }, 25);
}

/** One-time read of legacy localStorage entries so pre-existing data migrates to Supabase before purge. */
function readLegacyLocalCollections(): Record<string, unknown> {
  if (!isClient()) return {};
  const legacy: Record<string, unknown> = {};
  try {
    for (const key of [...SYNC_COLLECTION_KEYS, ...SYNC_SINGLETON_KEYS]) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      legacy[key] = JSON.parse(raw);
    }
  } catch {
    // Ignore storage read errors
  }
  return legacy;
}

function purgeAllLegacyLocalStorage(): void {
  if (!isClient()) return;
  try {
    for (const key of LEGACY_STORAGE_KEYS_TO_PURGE) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage cleanup errors
  }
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
          error: data?.error || "Failed to save changes to Supabase.",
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
        error: err?.message || "Network error while saving to Supabase.",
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
    const prevArr = memoryCollections.get(collectionKey);
    const prevSnap = new Map<string, string>();
    if (Array.isArray(prevArr)) {
      buildRecordMap(collectionKey, prevArr).forEach((v, k) => prevSnap.set(k, v.json));
    }
    lastCollectionSnapshots.set(collectionKey, prevSnap);
  }

  memoryCollections.set(collectionKey, items as unknown[]);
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
      const sortOrder =
        !options?.replace && isNew && entry.idx === 0 && prevSnap.size > 0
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

  memorySingletons.set(collectionKey, value);
  window.dispatchEvent(new Event("tpm_data_updated"));

  if (options?.skipRemoteSync) return;

  const serialized = JSON.stringify(value);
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
    memoryCollections.set(key, []);
    lastCollectionSnapshots.set(key, new Map());
    const pending = getOrCreatePendingChange(key);
    pending.replace = true;
    pending.upserts.clear();
    pending.deletes.clear();
  }
  scheduleFlush();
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
          error: data?.error || "Unable to fetch ERP data from Supabase.",
        };
        setStatus(errStatus);
        return errStatus;
      }

      const legacySnapshot = readLegacyLocalCollections();

      if (data?.setupRequired) {
        // Hydrate RAM from any legacy localStorage without deleting until Supabase table exists
        for (const key of SYNC_COLLECTION_KEYS) {
          if (!memoryCollections.has(key) && Array.isArray(legacySnapshot[key])) {
            memoryCollections.set(key, legacySnapshot[key] as unknown[]);
          }
        }
        for (const key of SYNC_SINGLETON_KEYS) {
          if (!memorySingletons.has(key) && legacySnapshot[key] && typeof legacySnapshot[key] === "object") {
            memorySingletons.set(key, legacySnapshot[key]);
          }
        }
        const setupStatus: ErpSyncStatus = { state: "setup_required" };
        setStatus(setupStatus);
        return setupStatus;
      }

      if (!data?.initialized) {
        const defaults = bootstrapCollector ? bootstrapCollector() : {};
        const bootstrapPayload: Record<string, unknown> = { ...defaults };

        // Preserve any non-empty legacy localStorage collections on one-time cloud initialization
        for (const [k, v] of Object.entries(legacySnapshot)) {
          if (Array.isArray(v) && v.length > 0) {
            bootstrapPayload[k] = v;
          } else if (!Array.isArray(v) && v && typeof v === "object") {
            bootstrapPayload[k] = v;
          }
        }

        const bootRes = await fetch("/api/erp-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bootstrap", collections: bootstrapPayload }),
        });
        const bootData = await bootRes.json().catch(() => null);
        if (bootData?.setupRequired) {
          const setupStatus: ErpSyncStatus = { state: "setup_required" };
          setStatus(setupStatus);
          return setupStatus;
        }
        if (bootData?.alreadyInitialized) {
          activePullPromise = null;
          return syncAllErpDataFromServer(true);
        }
        if (!bootRes.ok) {
          const errStatus: ErpSyncStatus = {
            state: "error",
            error: bootData?.error || "Failed to initialize Supabase storage.",
          };
          setStatus(errStatus);
          return errStatus;
        }

        for (const key of SYNC_COLLECTION_KEYS) {
          const val = bootstrapPayload[key];
          memoryCollections.set(key, Array.isArray(val) ? val : []);
        }
        for (const key of SYNC_SINGLETON_KEYS) {
          const val = bootstrapPayload[key];
          if (val && typeof val === "object") {
            memorySingletons.set(key, val);
          }
        }
        recordSnapshotsFromCollections(bootstrapPayload);
        purgeAllLegacyLocalStorage();
        window.dispatchEvent(new Event("tpm_data_updated"));

        const okStatus: ErpSyncStatus = {
          state: "synced",
          lastSyncedAt: new Date().toISOString(),
        };
        setStatus(okStatus);
        return okStatus;
      }

      // Server has authoritative data in Supabase
      const serverCollections = (data.collections || {}) as Record<string, unknown>;
      let didMemoryChange = false;

      // One-time rescue of legacy browser localStorage transactions before purging localStorage
      for (const key of Array.from(MERGE_LEGACY_TRANSACTION_KEYS)) {
        const legacyVal = legacySnapshot[key];
        if (!Array.isArray(legacyVal) || legacyVal.length === 0) continue;

        const serverArr = Array.isArray(serverCollections[key])
          ? (serverCollections[key] as unknown[])
          : [];
        const serverIds = new Set(serverArr.map((item, idx) => getRecordId(item, idx, key)));
        const localOnly = legacyVal.filter(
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
      }

      for (const key of SYNC_COLLECTION_KEYS) {
        const targetArr = Array.isArray(serverCollections[key])
          ? (serverCollections[key] as unknown[])
          : [];
        const prevArr = memoryCollections.get(key);
        if (!Array.isArray(prevArr) || JSON.stringify(prevArr) !== JSON.stringify(targetArr)) {
          memoryCollections.set(key, targetArr);
          didMemoryChange = true;
        }
      }

      for (const key of SYNC_SINGLETON_KEYS) {
        const serverVal = serverCollections[key];
        if (serverVal && typeof serverVal === "object") {
          const prevVal = memorySingletons.get(key);
          if (JSON.stringify(prevVal) !== JSON.stringify(serverVal)) {
            memorySingletons.set(key, serverVal);
            didMemoryChange = true;
          }
        }
      }

      recordSnapshotsFromCollections(serverCollections);
      purgeAllLegacyLocalStorage();

      if (didMemoryChange) {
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
