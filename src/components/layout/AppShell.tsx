"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { fetchAndSyncBusinessProfile } from "@/lib/storage";
import {
  syncAllErpDataFromServer,
  flushPendingErpSync,
  getErpSyncStatus,
  ErpSyncStatus,
} from "@/lib/erpSync";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Routes where sidebar and dashboard header should NOT be displayed
  const isStandaloneRoute =
    pathname === "/" ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/login" ||
    pathname === "/owner-login" ||
    pathname === "/manager-login" ||
    pathname === "/admin-login" ||
    pathname.startsWith("/login/");

  const [isInitialSyncReady, setIsInitialSyncReady] = useState(isStandaloneRoute);
  const [syncStatus, setSyncStatus] = useState<ErpSyncStatus>(() => getErpSyncStatus());
  const [retryingSync, setRetryingSync] = useState(false);

  useEffect(() => {
    const onSyncStatus = () => setSyncStatus(getErpSyncStatus());
    window.addEventListener("tpm_sync_status", onSyncStatus);
    return () => window.removeEventListener("tpm_sync_status", onSyncStatus);
  }, []);

  useEffect(() => {
    if (isStandaloneRoute) {
      setIsInitialSyncReady(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await Promise.all([
          fetchAndSyncBusinessProfile(),
          syncAllErpDataFromServer(),
        ]);
      } finally {
        if (!cancelled) {
          setIsInitialSyncReady(true);
        }
      }
    })();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncAllErpDataFromServer();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isStandaloneRoute]);

  const handleRetrySync = async () => {
    setRetryingSync(true);
    try {
      await flushPendingErpSync();
      await syncAllErpDataFromServer();
    } finally {
      setRetryingSync(false);
    }
  };

  if (isStandaloneRoute) {
    return (
      <div className="min-h-screen w-full antialiased">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14263D] flex flex-row antialiased w-full overflow-x-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <Header />
        {syncStatus.state === "setup_required" && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Supabase Sync Table Missing:</strong> Run{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">
                  supabase/migrations/20261214000000_erp_multi_device_sync.sql
                </code>{" "}
                in Supabase SQL Editor so all bills &amp; data persist to Supabase.
              </span>
            </div>
            <Link
              href="/settings?section=data"
              className="font-bold underline shrink-0 hover:text-amber-950"
            >
              Details
            </Link>
          </div>
        )}
        {syncStatus.state === "error" && (
          <div
            role="alert"
            className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs text-rose-900 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="truncate">
                <strong>Database Sync Error:</strong>{" "}
                {syncStatus.error || "Latest changes have not been confirmed in Supabase."}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRetrySync}
              disabled={retryingSync}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${retryingSync ? "animate-spin" : ""}`} />
              <span>{retryingSync ? "Retrying..." : "Retry Sync"}</span>
            </button>
          </div>
        )}
        <main className="flex-1 p-4 sm:p-6 lg:px-8 lg:py-7 xl:px-10 xl:py-8 max-w-[1920px] w-full mx-auto overflow-x-hidden">
          {!isInitialSyncReady ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <div className="text-sm font-semibold text-slate-700">
                Loading business records from Supabase...
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
