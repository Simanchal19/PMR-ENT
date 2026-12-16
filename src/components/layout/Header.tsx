"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { UserRole, AuthUser, BusinessProfile } from "@/lib/types";
import { getBusinessProfile, getStoredUserRole, fetchAndSyncBusinessProfile } from "@/lib/storage";
import {
  syncAllErpDataFromServer,
  flushPendingErpSync,
  getErpSyncStatus,
  ErpSyncStatus,
} from "@/lib/erpSync";
import { getClientSession, signOutUser } from "@/lib/auth";
import { Menu, LogOut, AlertTriangle } from "lucide-react";

const DEFAULT_PROFILE: BusinessProfile = {
  name: "SHRI SAHU SONS",
  shortName: "SSS",
  tagline: "Building Materials, Cement, Steel & Electricals ERP",
  gstin: "",
  phone: "",
  email: "",
  address: "",
};

export default function Header() {
  const pathname = usePathname();
  const [role, setRole] = useState<UserRole>("owner");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(DEFAULT_PROFILE);
  const [syncStatus, setSyncStatus] = useState<ErpSyncStatus>(() => getErpSyncStatus());

  useEffect(() => {
    const syncUser = () => {
      setRole(getStoredUserRole());
      const profile = getBusinessProfile();
      setBusinessProfile(profile);
      if (typeof document !== "undefined" && profile.name) {
        document.title = `${profile.name} — ERP & Accounting System`;
      }
      const session = getClientSession();
      if (session?.user) {
        setCurrentUser(session.user);
        if (session.user.role) setRole(session.user.role);
      }
    };

    const runCloudSync = () => {
      void fetchAndSyncBusinessProfile();
      void syncAllErpDataFromServer();
    };

    const onSyncStatus = () => {
      setSyncStatus(getErpSyncStatus());
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        runCloudSync();
      } else {
        void flushPendingErpSync(true);
      }
    };

    const onPageHide = () => {
      void flushPendingErpSync(true);
    };

    syncUser();
    onSyncStatus();
    runCloudSync();

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        runCloudSync();
      }
    }, 15000);

    window.addEventListener("tpm_data_updated", syncUser);
    window.addEventListener("tpm_sync_status", onSyncStatus);
    window.addEventListener("storage", syncUser);
    window.addEventListener("focus", runCloudSync);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener("tpm_data_updated", syncUser);
      window.removeEventListener("tpm_sync_status", onSyncStatus);
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("focus", runCloudSync);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const handleOpenMobileMenu = () => {
    window.dispatchEvent(new Event("tpm_toggle_mobile_menu"));
  };

  const handleLogout = async () => {
    if (confirm("Are you sure you want to sign out of TPM ERP?")) {
      await signOutUser();
      window.location.href = "/login";
    }
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-2xs no-print">
      {/* Desktop Header (1024px and above) */}
      <div className="hidden lg:flex h-16 px-6 xl:px-8 2xl:px-10 max-w-[1920px] w-full mx-auto items-center justify-between">
        {/* Left: Organization Title */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#14243A] tracking-tight truncate uppercase">
              {businessProfile.name}
            </h2>
            <p className="text-xs text-slate-500 font-medium truncate">
              {businessProfile.tagline || "Building Materials, Cement, Steel & Electricals ERP"}
            </p>
          </div>
        </div>

        {/* Right: Logout (only show sync alert if setup needed or error) */}
        <div className="flex items-center gap-2 shrink-0">
          {syncStatus.state === "syncing" && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
              <span>Saving...</span>
            </span>
          )}
          {syncStatus.state === "synced" && (
            <span
              title={syncStatus.lastSyncedAt ? `Last synced at ${syncStatus.lastSyncedAt}` : "Synced with Supabase"}
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Synced</span>
            </span>
          )}
          {syncStatus.state === "setup_required" && (
            <Link
              href="/settings?section=data"
              title="Run the Supabase sync table migration in Settings"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Sync Setup Needed</span>
            </Link>
          )}
          {syncStatus.state === "error" && (
            <button
              type="button"
              onClick={async () => {
                await flushPendingErpSync();
                void fetchAndSyncBusinessProfile();
                void syncAllErpDataFromServer(true);
              }}
              title={syncStatus.error || "Sync error — click to retry"}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              <span>Retry Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out of TPM ERP"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-700 text-xs font-semibold transition-colors shadow-2xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Tablet Header (768px to 1023px) */}
      <div className="hidden md:flex lg:hidden h-14 px-4 items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0">
            {businessProfile.shortName || "TPM"}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#14243A] tracking-tight truncate uppercase">
              {businessProfile.name}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {businessProfile.tagline || "Building Materials, Cement, Steel & Electricals ERP"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/settings"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
          >
            <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-[10px] font-bold">
              {role === "owner" ? "PM" : role === "manager" ? "MN" : role === "admin" ? "AD" : "OP"}
            </span>
            <span className="capitalize">{role}</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center shadow-2xs"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleOpenMobileMenu}
            aria-label="Open navigation menu"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#14243A] flex items-center justify-center shadow-2xs"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Header (Below 768px) */}
      <div className="md:hidden px-3.5 py-2 space-y-1.5">
        {/* First Row: TPM Logo + Business Name + Logout + Hamburger Menu */}
        <div className="flex items-center justify-between gap-2">
          <Link href="/dashboard" className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#14243A] text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0 border border-blue-500/30">
              {businessProfile.shortName || "TPM"}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="font-extrabold text-xs sm:text-sm text-[#14243A] tracking-tight truncate uppercase">
                {businessProfile.name}
              </div>
              <div className="text-[9px] text-blue-600 font-semibold tracking-wider uppercase truncate">
                {businessProfile.tagline || "ENTERPRISES ERP"}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              className="w-8 h-8 rounded-lg border border-slate-200/90 bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center active:scale-95 transition-all shadow-2xs"
              title="Sign out of TPM ERP"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleOpenMobileMenu}
              aria-label="Open navigation menu"
              className="w-8 h-8 rounded-lg border border-slate-200/90 bg-slate-50 hover:bg-slate-100 text-[#14243A] flex items-center justify-center shrink-0 active:scale-95 transition-all shadow-2xs"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Second Row: Compact Dashboard Title (When on Dashboard) */}
        {pathname === "/dashboard" && (
          <div className="pt-1 border-t border-slate-100 flex items-center justify-between min-w-0">
            <h1 className="text-xs font-bold text-[#14243A] tracking-tight truncate">
              Financial & Operations Dashboard
            </h1>
            <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
              Overview
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
