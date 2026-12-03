"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Award,
  Building2,
  Calendar,
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  Repeat,
  Search,
  Settings2,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import {
  calculatePurchaseSummary,
  DEFAULT_SUPPLIER_SLAB_SETTINGS,
  getSupplierSlabSettings,
  PurchaseSummaryResult,
  saveSupplierSlabSettings,
} from "@/lib/purchaseSummary";
import {
  canEditRewardSettings,
  resolveSalesSummaryDateRange,
  SalesSummaryDatePreset,
  SUMMARY_CATEGORY_DEFINITIONS,
} from "@/lib/salesSummary";
import { exportElementToPdf } from "@/lib/pdfExport";
import { getClientSession } from "@/lib/auth";
import { getBusinessProfile, getStoredUserRole } from "@/lib/storage";
import { toYMD } from "@/lib/period";
import {
  AuthUser,
  RewardSettings,
  SalesSummaryCategoryId,
  UserRole,
} from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import RewardSettingsModal from "@/components/sales-summary/RewardSettingsModal";
import SupplierPurchaseProfileModal from "@/components/purchases/SupplierPurchaseProfileModal";

type RankingSortKey = "highest" | "lowest" | "most_bills" | "recent";
type TableSortKey = "total_desc" | "bills_desc" | "recent_desc";

export default function PurchaseSummaryPage() {
  const [ready, setReady] = useState(false);
  const [datePreset, setDatePreset] = useState<SalesSummaryDatePreset>("all");
  const [customStart, setCustomStart] = useState(() =>
    toYMD(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  );
  const [customEnd, setCustomEnd] = useState(() => toYMD(new Date()));

  const [slabSettings, setSlabSettings] = useState<RewardSettings>(
    DEFAULT_SUPPLIER_SLAB_SETTINGS
  );
  const [summary, setSummary] = useState<PurchaseSummaryResult | null>(null);
  const [role, setRole] = useState<UserRole>("owner");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [rankingSort, setRankingSort] = useState<RankingSortKey>("highest");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | SalesSummaryCategoryId
  >("all");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [tableSort, setTableSort] = useState<TableSortKey>("total_desc");

  const [showSlabModal, setShowSlabModal] = useState(false);
  const [profileTarget, setProfileTarget] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const businessProfile = useMemo(() => getBusinessProfile(), []);

  useEffect(() => {
    setRole(getStoredUserRole());
    const session = getClientSession();
    if (session?.user) {
      setCurrentUser(session.user);
      if (session.user.role) setRole(session.user.role);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const resolvedRange = useMemo(
    () =>
      resolveSalesSummaryDateRange(
        datePreset,
        slabSettings.financial_year_start_month,
        customStart,
        customEnd
      ),
    [
      datePreset,
      slabSettings.financial_year_start_month,
      customStart,
      customEnd,
    ]
  );

  const loadSummary = () => {
    const latestSettings = getSupplierSlabSettings();
    setSlabSettings(latestSettings);
    const range =
      resolvedRange.start || resolvedRange.end
        ? { start: resolvedRange.start, end: resolvedRange.end }
        : undefined;
    setSummary(calculatePurchaseSummary(range, latestSettings));
  };

  useEffect(() => {
    if (!ready) return;
    loadSummary();
    const onUpdate = () => loadSummary();
    window.addEventListener("tpm_data_updated", onUpdate);
    return () => window.removeEventListener("tpm_data_updated", onUpdate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, resolvedRange.start, resolvedRange.end]);

  const rankedSuppliers = useMemo(() => {
    if (!summary) return [];
    const list = [...summary.suppliers];
    list.sort((a, b) => {
      if (rankingSort === "lowest") {
        return a.net_purchase_total - b.net_purchase_total;
      }
      if (rankingSort === "most_bills") {
        return b.bill_count - a.bill_count || b.net_purchase_total - a.net_purchase_total;
      }
      if (rankingSort === "recent") {
        return (b.last_purchase_date || "").localeCompare(
          a.last_purchase_date || ""
        );
      }
      return b.net_purchase_total - a.net_purchase_total;
    });
    return list;
  }, [summary, rankingSort]);

  const filteredSuppliers = useMemo(() => {
    if (!summary) return [];
    const q = search.trim().toLowerCase();
    const list = summary.suppliers.filter((s) => {
      if (q) {
        const matchesQuery =
          s.supplier_name.toLowerCase().includes(q) ||
          s.supplier_code.toLowerCase().includes(q) ||
          (s.phone || "").toLowerCase().includes(q) ||
          (s.gstin || "").toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }
      if (categoryFilter !== "all") {
        const amt = s.category_totals[categoryFilter] || 0;
        if (amt <= 0.01) return false;
      }
      if (tierFilter === "eligible" && !s.is_reward_eligible) return false;
      if (tierFilter === "not_eligible" && s.is_reward_eligible) return false;
      if (
        tierFilter !== "all" &&
        tierFilter !== "eligible" &&
        tierFilter !== "not_eligible" &&
        s.current_tier?.id !== tierFilter
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (tableSort === "bills_desc") {
        return b.bill_count - a.bill_count || b.net_purchase_total - a.net_purchase_total;
      }
      if (tableSort === "recent_desc") {
        return (b.last_purchase_date || "").localeCompare(
          a.last_purchase_date || ""
        );
      }
      return b.net_purchase_total - a.net_purchase_total;
    });

    return list;
  }, [summary, search, categoryFilter, tierFilter, tableSort]);

  const activeTiers = useMemo(
    () =>
      [...slabSettings.tiers]
        .filter((t) => t.is_active)
        .sort((a, b) => a.min_threshold - b.min_threshold),
    [slabSettings.tiers]
  );

  const handleExport = (
    kind:
      | "all"
      | "supplier_summary"
      | "category_summary"
      | "top_suppliers"
      | "slab_qualified"
  ) => {
    if (!summary) return;
    setShowExportMenu(false);

    const wb = XLSX.utils.book_new();
    const mapSupplierRows = (rows: typeof summary.suppliers) =>
      rows.map((s, idx) => {
        const catEntries: Record<string, number> = {};
        for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
          catEntries[`${def.shortLabel} (₹)`] = Number(
            (s.category_totals[def.id] || 0).toFixed(2)
          );
        }
        return {
          Rank: idx + 1,
          "Supplier Code": s.supplier_code,
          "Supplier Name": s.supplier_name,
          "Phone Number": s.phone || "-",
          GSTIN: s.gstin || "-",
          ...catEntries,
          "Debit Notes / Returns (₹)": Number(s.returns_total.toFixed(2)),
          "Net Total Purchases (₹)": Number(s.net_purchase_total.toFixed(2)),
          "Period Paid (₹)": Number(s.period_paid_total.toFixed(2)),
          "Payable Balance (₹)": Number(s.payable_balance.toFixed(2)),
          "Number of Bills": s.bill_count,
          "Last Purchase Date": s.last_purchase_date
            ? formatDate(s.last_purchase_date)
            : "-",
          "Vendor Slab": s.current_tier?.tier_name || "Standard",
          "Next Slab Remaining (₹)": s.next_tier
            ? Number(s.amount_to_next_tier.toFixed(2))
            : 0,
        };
      });

    if (kind === "all" || kind === "supplier_summary") {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(mapSupplierRows(filteredSuppliers)),
        "Supplier Purchase Summary"
      );
    }

    if (kind === "all" || kind === "category_summary") {
      const catRows = summary.category_totals.map((cat) => ({
        Category: cat.label,
        "Gross Purchases (₹)": Number(cat.gross_amount.toFixed(2)),
        "Purchase Returns (₹)": Number(cat.returns_amount.toFixed(2)),
        "Net Purchases (₹)": Number(cat.net_amount.toFixed(2)),
        "Share (%)": Number(cat.percentage.toFixed(2)),
        "Bill Count": cat.bill_count,
        "Reporting Period": resolvedRange.label,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(catRows),
        "Category Purchase Summary"
      );
    }

    if (kind === "all" || kind === "top_suppliers") {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(mapSupplierRows(rankedSuppliers)),
        "Top Suppliers"
      );
    }

    if (kind === "all" || kind === "slab_qualified") {
      const eligible = summary.suppliers.filter((s) => s.is_reward_eligible);
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(mapSupplierRows(eligible)),
        "Slab Qualified Vendors"
      );
    }

    const slug = resolvedRange.preset;
    XLSX.writeFile(wb, `Supplier_Record_${kind}_${slug}_${toYMD(new Date())}.xlsx`);
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setShowExportMenu(false);
    try {
      await exportElementToPdf({
        elementId: "purchase-summary-report-pdf",
        filename: `Supplier_Record_All_Details_${resolvedRange.preset}_${toYMD(new Date())}.pdf`,
        widthPx: 1180,
        orientation: "landscape",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (!summary) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-14 bg-slate-200/70 rounded-xl w-full" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  const actorLabel = currentUser?.fullName
    ? `${currentUser.fullName} (${role.toUpperCase()})`
    : role === "owner"
    ? "Pramod Maharaj (Owner)"
    : "Administrator";

  return (
    <div className="space-y-5">
      {/* Top Page Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Supplier Record
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Supplier-wise inward purchases, category breakdown &amp; vendor volume tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Filters */}
          <div className="flex items-center bg-white rounded-xl border border-slate-200 p-1 shadow-2xs overflow-x-auto max-w-full">
            {(
              [
                { id: "all", label: "Lifetime" },
                { id: "fy", label: "Current FY" },
                { id: "this_month", label: "This Month" },
                { id: "this_week", label: "This Week" },
                { id: "custom", label: "Custom" },
              ] as { id: SalesSummaryDatePreset; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDatePreset(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                  datePreset === opt.id
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {datePreset === "custom" && (
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs shadow-2xs">
              <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Supplier Record start date"
                className="text-xs font-medium text-slate-800 focus:outline-none"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Supplier Record end date"
                className="text-xs font-medium text-slate-800 focus:outline-none"
              />
            </div>
          )}

          {/* Slab Settings */}
          <button
            type="button"
            onClick={() => setShowSlabModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold shadow-2xs transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-700" />
            <span>
              {canEditRewardSettings(role) ? "Vendor Slabs" : "View Slabs"}
            </span>
          </button>

          {/* Excel Export */}
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => handleExport("all")}
                  className="w-full text-left px-3.5 py-2 hover:bg-blue-50 font-bold text-blue-700"
                >
                  Complete Workbook (All Sheets)
                </button>
                <div className="border-t border-slate-100 my-1" />
                <button
                  type="button"
                  onClick={() => handleExport("supplier_summary")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Supplier Purchase Summary
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("category_summary")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Category Purchase Summary
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("top_suppliers")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Top Suppliers Ranking
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("slab_qualified")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Slab Qualified Vendors
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            aria-label="Download Supplier Record PDF"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? "Generating PDF..." : "Download PDF"}</span>
          </button>
        </div>
      </div>

      {/* Period Info Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 -mt-2">
        <span>
          Active Period: <strong className="text-slate-800">{resolvedRange.label}</strong>
        </span>
        <span>
          Volume Slab Qualification:{" "}
          <strong className="text-slate-800">
            {slabSettings.calculation_method === "net_paid"
              ? "Net Paid Purchases (Vouchers)"
              : "Net Inward Purchases (After Debit Notes)"}
          </strong>{" "}
          • {activeTiers.length} active slabs
        </span>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-blue-600 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Total Purchases (Net)
            </span>
            <TrendingUp className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5 font-mono truncate">
            {formatCurrency(summary.total_net_purchases)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            Gross {formatCurrency(summary.total_gross_purchases)} − Returns{" "}
            {formatCurrency(summary.total_returns)}
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-indigo-600 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
              Active Suppliers
            </span>
            <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5 font-mono">
            {summary.total_suppliers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.registered_suppliers_count} total in supplier directory
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-emerald-600 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Repeat Suppliers
            </span>
            <Repeat className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5 font-mono">
            {summary.repeat_suppliers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Suppliers with &gt; 1 purchase bill
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-amber-500 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Slab Qualified
            </span>
            <Award className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-700 mt-1.5 font-mono">
            {summary.tier_qualified_suppliers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Met {activeTiers[0] ? formatCurrency(activeTiers[0].min_threshold) : "slab"} threshold
          </div>
        </div>
      </div>

      {/* Category Purchase Totals Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h2 className="text-sm font-bold text-slate-900">
            Category Purchase Summary ({summary.category_totals.length} Categories)
          </h2>
          <span className="text-xs text-slate-500">{resolvedRange.label}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {summary.category_totals.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 flex items-center justify-between gap-2"
              style={{ borderLeft: `4px solid ${cat.color}` }}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">{cat.label}</div>
                <div className="text-[11px] text-slate-500">
                  {cat.bill_count} bill(s) • {cat.percentage.toFixed(1)}%
                  {cat.returns_amount > 0 ? ` • Ret: −${formatCurrency(cat.returns_amount)}` : ""}
                </div>
              </div>
              <div className="text-sm font-black font-mono text-slate-950 shrink-0">
                {formatCurrency(cat.net_amount)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Supplier Purchase Ranking */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Supplier Purchase Ranking
              </h2>
              <p className="text-xs text-slate-500">
                Top suppliers by net inward purchase value for {resolvedRange.shortLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Sort by:</span>
            <select
              value={rankingSort}
              onChange={(e) => setRankingSort(e.target.value as RankingSortKey)}
              aria-label="Sort Supplier Purchase Ranking"
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="highest">Highest Purchases</option>
              <option value="lowest">Lowest Purchases</option>
              <option value="most_bills">Most Bills</option>
              <option value="recent">Recent Purchase</option>
            </select>
          </div>
        </div>

        {/* Desktop Ranking Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-3 text-center w-14">Rank</th>
                <th className="py-2.5 px-3">Supplier Name</th>
                <th className="py-2.5 px-3">Supplier Code</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3 text-right">Net Purchases</th>
                <th className="py-2.5 px-3 text-center">No. of Bills</th>
                <th className="py-2.5 px-3">Last Purchase Date</th>
                <th className="py-2.5 px-3">Volume Slab</th>
                <th className="py-2.5 px-3 text-center">View Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {rankedSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 text-xs">
                    No supplier purchases recorded for the selected date range.
                  </td>
                </tr>
              ) : (
                rankedSuppliers.map((s, idx) => (
                  <tr key={s.supplier_id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-flex w-6 h-6 items-center justify-center rounded-full font-bold text-[11px] ${
                          idx === 0
                            ? "bg-amber-100 text-amber-800"
                            : idx === 1
                            ? "bg-slate-200 text-slate-800"
                            : idx === 2
                            ? "bg-orange-100 text-orange-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 uppercase">
                      {s.supplier_name}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{s.supplier_code}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{s.phone || "—"}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-slate-950">
                      {formatCurrency(s.net_purchase_total)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold">
                      {s.bill_count}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {s.last_purchase_date ? formatDate(s.last_purchase_date) : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      {s.current_tier ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold whitespace-nowrap">
                          <Award className="w-3 h-3" />
                          {s.current_tier.tier_name}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Standard</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => setProfileTarget(s.supplier_id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-[11px] font-semibold transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Details</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Ranking Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {rankedSuppliers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No supplier purchases recorded for the selected date range.
            </div>
          ) : (
            rankedSuppliers.map((s, idx) => (
              <div key={s.supplier_id} className="p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 uppercase truncate">
                        {s.supplier_name}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {s.supplier_code} {s.phone ? `• ${s.phone}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-black text-slate-950">
                      {formatCurrency(s.net_purchase_total)}
                    </div>
                    <div className="text-[10px] text-slate-500">{s.bill_count} bills</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-slate-500">
                    Last: {s.last_purchase_date ? formatDate(s.last_purchase_date) : "—"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setProfileTarget(s.supplier_id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold text-[11px]"
                  >
                    <Eye className="w-3 h-3" />
                    <span>View Details</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Detailed Supplier Purchase Records */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Supplier Purchase Records ({filteredSuppliers.length})
              </h2>
              <p className="text-xs text-slate-500">
                Category totals auto-aggregated from inward purchase bills less debit notes
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 text-xs">
            <div className="lg:col-span-5 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by supplier name, GSTIN, phone or code..."
                aria-label="Search supplier purchase records"
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear supplier search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="lg:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as "all" | SalesSummaryCategoryId)
                }
                aria-label="Filter by product category"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <option value="all">All Product Categories</option>
                {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                aria-label="Filter by volume slab"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <option value="all">All Volume Slabs</option>
                <option value="eligible">Slab Qualified Only</option>
                <option value="not_eligible">Below Slab</option>
                {activeTiers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tier_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={tableSort}
                onChange={(e) => setTableSort(e.target.value as TableSortKey)}
                aria-label="Sort supplier purchase records"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <option value="total_desc">Sort: Total Purchases</option>
                <option value="bills_desc">Sort: Number of Bills</option>
                <option value="recent_desc">Sort: Recent Purchase</option>
              </select>
            </div>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-[11px] min-w-max">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-2 whitespace-nowrap">Code</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Supplier Name</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Phone</th>
                {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                  <th key={cat.id} className="py-2.5 px-2 text-right whitespace-nowrap">
                    {cat.shortLabel}
                  </th>
                ))}
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Total Value</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Payable Due</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Bills</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Last Date</th>
                <th className="py-2.5 px-2 min-w-[135px] whitespace-nowrap">Slab Progress</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td
                    colSpan={SUMMARY_CATEGORY_DEFINITIONS.length + 9}
                    className="py-10 text-center text-slate-400 text-xs"
                  >
                    No supplier purchase records match the current filters.
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((s) => (
                  <tr key={s.supplier_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-2 font-mono text-slate-500 whitespace-nowrap">
                      {s.supplier_code}
                    </td>
                    <td className="py-2.5 px-2 font-bold text-slate-900 uppercase whitespace-nowrap">
                      {s.supplier_name}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-600 whitespace-nowrap">
                      {s.phone || "—"}
                    </td>
                    {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => {
                      const amt = s.category_totals[cat.id] || 0;
                      return (
                        <td
                          key={cat.id}
                          className={`py-2.5 px-2 text-right font-mono whitespace-nowrap ${
                            Math.abs(amt) > 0.01 ? "text-slate-900 font-semibold" : "text-slate-400"
                          }`}
                        >
                          {formatCurrency(amt)}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-2 text-right font-mono font-black text-blue-950 whitespace-nowrap">
                      {formatCurrency(s.net_purchase_total)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono font-bold whitespace-nowrap ${
                        s.payable_balance > 0 ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {formatCurrency(s.payable_balance)}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono font-bold">
                      {s.bill_count}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap">
                      {s.last_purchase_date ? formatDate(s.last_purchase_date) : "—"}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          {s.current_tier ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold whitespace-nowrap">
                              <Award className="w-2.5 h-2.5" />
                              {s.current_tier.tier_name}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-500">
                              In Progress
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-slate-400">
                            {s.progress_percent}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-amber-500"
                            style={{ width: `${s.progress_percent}%` }}
                          />
                        </div>
                        {s.next_tier && (
                          <div className="text-[9px] text-slate-500 truncate">
                            +{formatCurrency(s.amount_to_next_tier)} to {s.next_tier.tier_name}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => setProfileTarget(s.supplier_id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 font-semibold text-[10px] transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Supplier Purchase Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredSuppliers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No supplier purchase records match the current filters.
            </div>
          ) : (
            filteredSuppliers.map((s) => (
              <div key={s.supplier_id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900 uppercase">
                        {s.supplier_name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono font-bold text-[9px]">
                        {s.supplier_code}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {s.phone || "No phone"} • {s.bill_count} bills • Last{" "}
                      {s.last_purchase_date ? formatDate(s.last_purchase_date) : "—"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">
                      Net Purchase
                    </div>
                    <div className="text-sm font-black text-blue-950 font-mono">
                      {formatCurrency(s.net_purchase_total)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 bg-slate-50 p-2 rounded-lg border border-slate-100 text-[10px]">
                  {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => {
                    const amt = s.category_totals[cat.id] || 0;
                    return (
                      <div key={cat.id} className="flex justify-between gap-1">
                        <span className="text-slate-500 truncate">{cat.shortLabel}:</span>
                        <span
                          className={`font-mono font-bold shrink-0 ${
                            Math.abs(amt) > 0.01 ? "text-slate-900" : "text-slate-400"
                          }`}
                        >
                          {formatCurrency(amt)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold text-amber-800 truncate">
                        {s.current_tier ? s.current_tier.tier_name : "Standard"}
                      </span>
                      <span className="text-rose-600 font-mono font-semibold">
                        Due: {formatCurrency(s.payable_balance)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-amber-500"
                        style={{ width: `${s.progress_percent}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileTarget(s.supplier_id)}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold text-[11px]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Details</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Hidden PDF Report Template */}
      <div className="w-0 h-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div
          id="purchase-summary-report-pdf"
          className="bg-white text-slate-900 p-7 space-y-5 font-sans"
          style={{ width: "1180px" }}
        >
          <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-900">
            <div>
              <h1 className="text-lg font-black text-slate-950 uppercase">
                {businessProfile.name}
              </h1>
              <p className="text-xs font-bold text-slate-700 uppercase">
                Supplier Record Report — All 9 Categories &amp; Vendor Volume Summary
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-600 space-y-0.5">
              <div>Period: {resolvedRange.label}</div>
              <div>Printed: {formatDate(toYMD(new Date()))}</div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Total Purchases (Net)</div>
              <div className="text-lg font-black font-mono text-slate-950 mt-0.5">
                {formatCurrency(summary.total_net_purchases)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Active Suppliers</div>
              <div className="text-lg font-black font-mono text-slate-950 mt-0.5">
                {summary.total_suppliers}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Repeat Suppliers</div>
              <div className="text-lg font-black font-mono text-slate-950 mt-0.5">
                {summary.repeat_suppliers}
              </div>
            </div>
            <div className="border border-amber-200 rounded-lg p-3 bg-amber-50/50">
              <div className="text-[10px] font-bold uppercase text-amber-800">Slab Qualified</div>
              <div className="text-lg font-black font-mono text-amber-900 mt-0.5">
                {summary.tier_qualified_suppliers}
              </div>
            </div>
          </div>

          <table className="w-full text-left text-[10px] border border-slate-200">
            <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-300">
              <tr>
                <th className="py-2 px-1.5">Code</th>
                <th className="py-2 px-1.5">Supplier</th>
                {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                  <th key={`pdf-th-${cat.id}`} className="py-2 px-1.5 text-right">
                    {cat.shortLabel}
                  </th>
                ))}
                <th className="py-2 px-1.5 text-right">Net Total</th>
                <th className="py-2 px-1.5 text-right">Payable Due</th>
                <th className="py-2 px-1.5 text-center">Bills</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredSuppliers.map((s) => (
                <tr key={`pdf-row-${s.supplier_id}`}>
                  <td className="py-1.5 px-1.5 font-mono">{s.supplier_code}</td>
                  <td className="py-1.5 px-1.5 font-bold uppercase">{s.supplier_name}</td>
                  {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                    <td key={`pdf-cell-${s.supplier_id}-${cat.id}`} className="py-1.5 px-1.5 text-right font-mono">
                      {formatCurrency(s.category_totals[cat.id] || 0)}
                    </td>
                  ))}
                  <td className="py-1.5 px-1.5 text-right font-mono font-black">
                    {formatCurrency(s.net_purchase_total)}
                  </td>
                  <td className="py-1.5 px-1.5 text-right font-mono font-bold text-rose-600">
                    {formatCurrency(s.payable_balance)}
                  </td>
                  <td className="py-1.5 px-1.5 text-center font-mono font-bold">
                    {s.bill_count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {showSlabModal && (
        <RewardSettingsModal
          initialSettings={slabSettings}
          userRole={role}
          actorName={actorLabel}
          title="Supplier Volume & Rebate Slab Configuration"
          subtitle="Configure supplier purchase volume basis, financial year & slab thresholds"
          saveHandler={saveSupplierSlabSettings}
          onClose={() => setShowSlabModal(false)}
          onSaved={(updated) => {
            setSlabSettings(updated);
            loadSummary();
          }}
        />
      )}

      {profileTarget && (
        <SupplierPurchaseProfileModal
          supplierIdOrName={profileTarget}
          onClose={() => setProfileTarget(null)}
        />
      )}
    </div>
  );
}
