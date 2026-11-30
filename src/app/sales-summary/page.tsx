"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Award,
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
  Users,
  X,
} from "lucide-react";
import {
  calculateSalesSummary,
  canEditRewardSettings,
  getRewardSettings,
  resolveSalesSummaryDateRange,
  SalesSummaryDatePreset,
  SalesSummaryResult,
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
import CustomerSalesProfileModal from "@/components/sales-summary/CustomerSalesProfileModal";

type RankingSortKey = "highest" | "lowest" | "most_bills" | "recent";
type TableSortKey = "total_desc" | "bills_desc" | "recent_desc";

export default function SalesSummaryPage() {
  const [ready, setReady] = useState(false);
  const [datePreset, setDatePreset] = useState<SalesSummaryDatePreset>("all");
  const [customStart, setCustomStart] = useState(() =>
    toYMD(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  );
  const [customEnd, setCustomEnd] = useState(() => toYMD(new Date()));

  const [rewardSettings, setRewardSettings] = useState<RewardSettings>(() =>
    getRewardSettings()
  );
  const [summary, setSummary] = useState<SalesSummaryResult | null>(null);
  const [role, setRole] = useState<UserRole>("owner");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  // Section Controls
  const [rankingSort, setRankingSort] = useState<RankingSortKey>("highest");

  // Detailed Customer Records Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | SalesSummaryCategoryId
  >("all");
  const [rewardFilter, setRewardFilter] = useState<string>("all");
  const [tableSort, setTableSort] = useState<TableSortKey>("total_desc");

  // Modals & Export Menu
  const [showRewardModal, setShowRewardModal] = useState(false);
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
        rewardSettings.financial_year_start_month,
        customStart,
        customEnd
      ),
    [
      datePreset,
      rewardSettings.financial_year_start_month,
      customStart,
      customEnd,
    ]
  );

  const loadSummary = () => {
    const latestSettings = getRewardSettings();
    setRewardSettings(latestSettings);
    const range =
      resolvedRange.start || resolvedRange.end
        ? { start: resolvedRange.start, end: resolvedRange.end }
        : undefined;
    setSummary(calculateSalesSummary(range, latestSettings));
  };

  useEffect(() => {
    if (!ready) return;
    loadSummary();
    const onUpdate = () => loadSummary();
    window.addEventListener("tpm_data_updated", onUpdate);
    return () => window.removeEventListener("tpm_data_updated", onUpdate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, resolvedRange.start, resolvedRange.end]);

  // Top Customer Ranking List
  const rankedCustomers = useMemo(() => {
    if (!summary) return [];
    const list = [...summary.customers];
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
      return b.net_purchase_total - a.net_purchase_total || b.bill_count - a.bill_count;
    });
    return list.slice(0, 10);
  }, [summary, rankingSort]);

  // Filtered Detailed Customer Sales Records
  const filteredCustomers = useMemo(() => {
    if (!summary) return [];
    const q = search.trim().toLowerCase();

    const list = summary.customers.filter((c) => {
      if (q) {
        const matches =
          c.customer_name.toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.customer_code || "").toLowerCase().includes(q);
        if (!matches) return false;
      }

      if (categoryFilter !== "all") {
        const val = c.category_totals[categoryFilter] || 0;
        if (Math.abs(val) < 0.01 && !c.categories_present.includes(categoryFilter)) {
          return false;
        }
      }

      if (rewardFilter === "eligible") {
        if (!c.is_reward_eligible) return false;
      } else if (rewardFilter === "not_eligible") {
        if (c.is_reward_eligible) return false;
      } else if (rewardFilter !== "all") {
        if (c.current_tier?.id !== rewardFilter) return false;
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
  }, [summary, search, categoryFilter, rewardFilter, tableSort]);

  const activeTiers = useMemo(
    () =>
      [...rewardSettings.tiers]
        .filter((t) => t.is_active)
        .sort((a, b) => a.min_threshold - b.min_threshold),
    [rewardSettings.tiers]
  );

  // Excel / CSV Exports respecting active filters & date range
  const handleExport = (
    kind:
      | "all"
      | "customer_summary"
      | "category_summary"
      | "top_customers"
      | "reward_eligible"
  ) => {
    if (!summary) return;
    setShowExportMenu(false);

    const wb = XLSX.utils.book_new();
    const mapCustomerRows = (rows: typeof summary.customers) =>
      rows.map((c, idx) => {
        const catEntries: Record<string, number> = {};
        for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
          catEntries[`${def.shortLabel} (₹)`] = Number(
            (c.category_totals[def.id] || 0).toFixed(2)
          );
        }
        return {
          Rank: idx + 1,
          "Customer Code": c.customer_code,
          "Customer Name": c.customer_name,
          "Phone Number": c.phone || "-",
          ...catEntries,
          "Approved Returns Deducted (₹)": Number(c.returns_total.toFixed(2)),
          "Net Total Purchase (₹)": Number(c.net_purchase_total.toFixed(2)),
          "Period Paid (₹)": Number(c.period_paid_total.toFixed(2)),
          "Outstanding Balance (₹)": Number(c.outstanding_balance.toFixed(2)),
          "Number of Bills": c.bill_count,
          "Last Purchase Date": c.last_purchase_date
            ? formatDate(c.last_purchase_date)
            : "-",
          "Reward Tier": c.current_tier?.tier_name || "Not Eligible",
          "Next Tier Remaining (₹)": c.next_tier
            ? Number(c.amount_to_next_tier.toFixed(2))
            : 0,
        };
      });

    if (kind === "all" || kind === "customer_summary") {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(mapCustomerRows(filteredCustomers)),
        "Customer Sales Summary"
      );
    }

    if (kind === "all" || kind === "category_summary") {
      const catRows = summary.category_totals.map((cat) => ({
        Category: cat.label,
        "Gross Sales (₹)": Number(cat.gross_amount.toFixed(2)),
        "Approved Returns (₹)": Number(cat.returns_amount.toFixed(2)),
        "Net Sales (₹)": Number(cat.net_amount.toFixed(2)),
        "Share (%)": Number(cat.percentage.toFixed(2)),
        "Bill Count": cat.bill_count,
        "Reporting Period": resolvedRange.label,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(catRows),
        "Category Sales Summary"
      );
    }

    if (kind === "all" || kind === "top_customers") {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(mapCustomerRows(rankedCustomers)),
        "Top Customers"
      );
    }

    if (kind === "all" || kind === "reward_eligible") {
      const eligible = summary.customers.filter((c) => c.is_reward_eligible);
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(mapCustomerRows(eligible)),
        "Reward Eligible"
      );
    }

    const slug = resolvedRange.preset;
    XLSX.writeFile(wb, `Customer_Record_${kind}_${slug}_${toYMD(new Date())}.xlsx`);
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setShowExportMenu(false);
    try {
      await exportElementToPdf({
        elementId: "sales-summary-report-pdf",
        filename: `Customer_Record_All_Details_${resolvedRange.preset}_${toYMD(new Date())}.pdf`,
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
            Customer Record
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Customer-wise sales, category breakdown &amp; loyalty performance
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

          {/* Custom Date Inputs */}
          {datePreset === "custom" && (
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs shadow-2xs">
              <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Sales Summary start date"
                className="text-xs font-medium text-slate-800 focus:outline-none"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Sales Summary end date"
                className="text-xs font-medium text-slate-800 focus:outline-none"
              />
            </div>
          )}

          {/* Reward Settings Button */}
          <button
            type="button"
            onClick={() => setShowRewardModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold shadow-2xs transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-700" />
            <span>
              {canEditRewardSettings(role) ? "Reward Settings" : "View Rewards"}
            </span>
          </button>

          {/* Excel Export Menu */}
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
                  onClick={() => handleExport("customer_summary")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Customer Sales Summary
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("category_summary")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Category Sales Summary
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("top_customers")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Top Customers Ranking
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("reward_eligible")}
                  className="w-full text-left px-3.5 py-1.5 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  Reward Eligible Customers
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            aria-label="Download Sales Summary PDF"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? "Generating PDF..." : "Download PDF"}</span>
          </button>
        </div>
      </div>

      {/* Active Period & Reward Rule Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 -mt-2">
        <span>
          Active Period: <strong className="text-slate-800">{resolvedRange.label}</strong>
        </span>
        <span>
          Reward Qualification:{" "}
          <strong className="text-slate-800">
            {rewardSettings.calculation_method === "net_paid"
              ? "Net Paid Sales (Receipts)"
              : "Net Billed Sales (After Returns)"}
          </strong>{" "}
          • {activeTiers.length} active tiers
        </span>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-blue-600 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Total Sales (Net)
            </span>
            <TrendingUp className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5 font-mono truncate">
            {formatCurrency(summary.total_net_sales)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            Gross {formatCurrency(summary.total_gross_sales)} − Returns{" "}
            {formatCurrency(summary.total_returns)}
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-indigo-600 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
              Total Customers
            </span>
            <Users className="w-4 h-4 text-indigo-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5 font-mono">
            {summary.total_customers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.registered_customers_count} total in party directory
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-emerald-600 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Repeat Customers
            </span>
            <Repeat className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5 font-mono">
            {summary.repeat_customers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Customers with &gt; 1 posted bill
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 border-t-4 border-t-amber-500 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Reward Eligible
            </span>
            <Award className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-700 mt-1.5 font-mono">
            {summary.reward_eligible_customers}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Met {activeTiers[0] ? formatCurrency(activeTiers[0].min_threshold) : "tier"} threshold
          </div>
        </div>
      </div>

      {/* Customer Sales Ranking (Top Customers) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Customer Sales Ranking
              </h2>
              <p className="text-xs text-slate-500">
                Top customers by net purchase value for {resolvedRange.shortLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Sort by:</span>
            <select
              value={rankingSort}
              onChange={(e) => setRankingSort(e.target.value as RankingSortKey)}
              aria-label="Sort Customer Sales Ranking"
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="highest">Highest Purchase</option>
              <option value="lowest">Lowest Purchase</option>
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
                <th className="py-2.5 px-3">Customer Name</th>
                <th className="py-2.5 px-3">Customer Code</th>
                <th className="py-2.5 px-3">Phone Number</th>
                <th className="py-2.5 px-3 text-right">Total Purchase</th>
                <th className="py-2.5 px-3 text-center">No. of Bills</th>
                <th className="py-2.5 px-3">Last Purchase Date</th>
                <th className="py-2.5 px-3">Reward Tier</th>
                <th className="py-2.5 px-3 text-center">View Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {rankedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 text-xs">
                    No customer sales recorded for the selected date range.
                  </td>
                </tr>
              ) : (
                rankedCustomers.map((c, idx) => (
                  <tr key={c.customer_id} className="hover:bg-slate-50/70 transition-colors">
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
                      {c.customer_name}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{c.customer_code}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{c.phone || "—"}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-slate-950">
                      {formatCurrency(c.net_purchase_total)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold">
                      {c.bill_count}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {c.last_purchase_date ? formatDate(c.last_purchase_date) : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      {c.current_tier ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold whitespace-nowrap">
                          <Award className="w-3 h-3" />
                          {c.current_tier.tier_name}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Standard</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => setProfileTarget(c.customer_id)}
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
          {rankedCustomers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No customer sales recorded for the selected date range.
            </div>
          ) : (
            rankedCustomers.map((c, idx) => (
              <div key={c.customer_id} className="p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 uppercase truncate">
                        {c.customer_name}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {c.customer_code} {c.phone ? `• ${c.phone}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-black text-slate-950">
                      {formatCurrency(c.net_purchase_total)}
                    </div>
                    <div className="text-[10px] text-slate-500">{c.bill_count} bills</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-slate-500">
                    Last: {c.last_purchase_date ? formatDate(c.last_purchase_date) : "—"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setProfileTarget(c.customer_id)}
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

      {/* Detailed Customer Sales Records */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Customer Sales Records ({filteredCustomers.length})
              </h2>
              <p className="text-xs text-slate-500">
                Category totals auto-aggregated from bill line items less approved sales returns
              </p>
            </div>
          </div>

          {/* Search + Multi-Filter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 text-xs">
            <div className="lg:col-span-5 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by customer name, phone or code..."
                aria-label="Search customer sales records"
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear customer search"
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
                value={rewardFilter}
                onChange={(e) => setRewardFilter(e.target.value)}
                aria-label="Filter by reward tier"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <option value="all">All Reward Tiers</option>
                <option value="eligible">Reward Eligible Only</option>
                <option value="not_eligible">Not Eligible Yet</option>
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
                aria-label="Sort customer sales records"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <option value="total_desc">Sort: Total Purchase</option>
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
                <th className="py-2.5 px-2 whitespace-nowrap">Customer Name</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Phone</th>
                {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                  <th key={cat.id} className="py-2.5 px-2 text-right whitespace-nowrap">
                    {cat.shortLabel}
                  </th>
                ))}
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Total Value</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Bills</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Last Date</th>
                <th className="py-2.5 px-2 min-w-[135px] whitespace-nowrap">Reward Status</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td
                    colSpan={SUMMARY_CATEGORY_DEFINITIONS.length + 8}
                    className="py-10 text-center text-slate-400 text-xs"
                  >
                    No customer sales records match the current filters.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.customer_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-2 font-mono text-slate-500 whitespace-nowrap">
                      {c.customer_code}
                    </td>
                    <td className="py-2.5 px-2 font-bold text-slate-900 uppercase whitespace-nowrap">
                      {c.customer_name}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-600 whitespace-nowrap">
                      {c.phone || "—"}
                    </td>
                    {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => {
                      const amt = c.category_totals[cat.id] || 0;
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
                      {formatCurrency(c.net_purchase_total)}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono font-bold">
                      {c.bill_count}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap">
                      {c.last_purchase_date ? formatDate(c.last_purchase_date) : "—"}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          {c.current_tier ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold whitespace-nowrap">
                              <Award className="w-2.5 h-2.5" />
                              {c.current_tier.tier_name}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-500">
                              In Progress
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-slate-400">
                            {c.progress_percent}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-amber-500"
                            style={{ width: `${c.progress_percent}%` }}
                          />
                        </div>
                        {c.next_tier && (
                          <div className="text-[9px] text-slate-500 truncate">
                            +{formatCurrency(c.amount_to_next_tier)} to {c.next_tier.tier_name}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => setProfileTarget(c.customer_id)}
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

        {/* Mobile Customer Sales Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredCustomers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No customer sales records match the current filters.
            </div>
          ) : (
            filteredCustomers.map((c) => (
              <div key={c.customer_id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900 uppercase">
                        {c.customer_name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono font-bold text-[9px]">
                        {c.customer_code}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {c.phone || "No phone"} • {c.bill_count} bills • Last{" "}
                      {c.last_purchase_date ? formatDate(c.last_purchase_date) : "—"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">
                      Net Purchase
                    </div>
                    <div className="text-sm font-black text-blue-950 font-mono">
                      {formatCurrency(c.net_purchase_total)}
                    </div>
                  </div>
                </div>

                {/* All 9 Categories Breakdown Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 bg-slate-50 p-2 rounded-lg border border-slate-100 text-[10px]">
                  {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => {
                    const amt = c.category_totals[cat.id] || 0;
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

                {/* Reward Status + View Details */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold text-amber-800 truncate">
                        {c.current_tier ? c.current_tier.tier_name : "Standard"}
                      </span>
                      {c.next_tier && (
                        <span className="text-slate-500">
                          {formatCurrency(c.amount_to_next_tier)} left
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-amber-500"
                        style={{ width: `${c.progress_percent}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileTarget(c.customer_id)}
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

      {/* Printable Complete Sales Summary Landscape A4 PDF Template */}
      <div className="w-0 h-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div
          id="sales-summary-report-pdf"
          className="bg-white text-slate-900 p-7 space-y-5 font-sans"
          style={{ width: "1180px" }}
        >
          {/* Business Header */}
          <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-900">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 text-white font-black text-sm flex items-center justify-center shrink-0">
                {businessProfile.shortName || "SSS"}
              </div>
              <div>
                <h1 className="text-lg font-black text-slate-950 uppercase">
                  {businessProfile.name}
                </h1>
                <p className="text-xs font-bold text-slate-700 uppercase">
                  {businessProfile.tagline}
                </p>
                <p className="text-[11px] text-slate-600">
                  {businessProfile.address} • Mob: {businessProfile.phone}
                </p>
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-600 space-y-0.5">
              {businessProfile.gstin && (
                <div className="inline-block px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono font-bold text-slate-900">
                  GSTIN: {businessProfile.gstin}
                </div>
              )}
              <div>Period: {resolvedRange.label}</div>
              <div>Printed: {formatDate(toYMD(new Date()))}</div>
            </div>
          </div>

          {/* Banner */}
          <div className="bg-slate-900 text-white px-5 py-2.5 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-sm font-black uppercase">
                Customer Record Report — All 9 Categories &amp; Customer Performance
              </div>
              <div className="text-[11px] text-slate-300">
                Reward Qualification Basis:{" "}
                {rewardSettings.calculation_method === "net_paid"
                  ? "Net Paid Sales (Receipts)"
                  : "Net Billed Sales (After Returns)"}
              </div>
            </div>
            <div className="text-xs font-bold text-blue-200">
              {filteredCustomers.length} Customer(s)
            </div>
          </div>

          {/* 4 KPI Summary Row */}
          <div className="grid grid-cols-4 gap-3">
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Total Sales (Net)</div>
              <div className="text-lg font-black font-mono text-slate-950 mt-0.5">
                {formatCurrency(summary.total_net_sales)}
              </div>
              <div className="text-[10px] text-slate-500">
                Gross {formatCurrency(summary.total_gross_sales)} − Returns {formatCurrency(summary.total_returns)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Active Customers</div>
              <div className="text-lg font-black font-mono text-slate-950 mt-0.5">
                {summary.total_customers}
              </div>
              <div className="text-[10px] text-slate-500">
                {summary.registered_customers_count} registered parties
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Repeat Customers</div>
              <div className="text-lg font-black font-mono text-slate-950 mt-0.5">
                {summary.repeat_customers}
              </div>
              <div className="text-[10px] text-slate-500">&gt; 1 posted bill in range</div>
            </div>
            <div className="border border-amber-200 rounded-lg p-3 bg-amber-50/50">
              <div className="text-[10px] font-bold uppercase text-amber-800">Reward Eligible</div>
              <div className="text-lg font-black font-mono text-amber-900 mt-0.5">
                {summary.reward_eligible_customers}
              </div>
              <div className="text-[10px] text-amber-700">Qualified for loyalty tier</div>
            </div>
          </div>

          {/* All 9 Category Sales Summary Grid */}
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-2">
              Category Totals — All {summary.category_totals.length} ERP Categories
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {summary.category_totals.map((cat) => (
                <div
                  key={`pdf-cat-${cat.id}`}
                  className="border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-xs bg-slate-50/60"
                  style={{ borderLeft: `3px solid ${cat.color}` }}
                >
                  <div>
                    <div className="font-bold text-slate-900">{cat.label}</div>
                    <div className="text-[10px] text-slate-500">
                      {cat.bill_count} bill(s) • {cat.percentage.toFixed(1)}%
                      {cat.returns_amount > 0 ? ` • Ret: −${formatCurrency(cat.returns_amount)}` : ""}
                    </div>
                  </div>
                  <div className="font-mono font-black text-slate-950">
                    {formatCurrency(cat.net_amount)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Complete 9-Category Customer Sales Records Table */}
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-2">
              Customer Sales Records ({filteredCustomers.length})
            </h4>
            <table className="w-full text-left text-[10px] border border-slate-200">
              <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-300">
                <tr>
                  <th className="py-2 px-1.5">Code</th>
                  <th className="py-2 px-1.5">Customer</th>
                  {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                    <th key={`pdf-th-${cat.id}`} className="py-2 px-1.5 text-right">
                      {cat.shortLabel}
                    </th>
                  ))}
                  <th className="py-2 px-1.5 text-right">Net Total</th>
                  <th className="py-2 px-1.5 text-center">Bills</th>
                  <th className="py-2 px-1.5">Reward Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCustomers.map((c) => (
                  <tr key={`pdf-row-${c.customer_id}`}>
                    <td className="py-1.5 px-1.5 font-mono">{c.customer_code}</td>
                    <td className="py-1.5 px-1.5 font-bold uppercase">{c.customer_name}</td>
                    {SUMMARY_CATEGORY_DEFINITIONS.map((cat) => (
                      <td key={`pdf-cell-${c.customer_id}-${cat.id}`} className="py-1.5 px-1.5 text-right font-mono">
                        {formatCurrency(c.category_totals[cat.id] || 0)}
                      </td>
                    ))}
                    <td className="py-1.5 px-1.5 text-right font-mono font-black">
                      {formatCurrency(c.net_purchase_total)}
                    </td>
                    <td className="py-1.5 px-1.5 text-center font-mono font-bold">
                      {c.bill_count}
                    </td>
                    <td className="py-1.5 px-1.5 font-semibold">
                      {c.current_tier ? c.current_tier.tier_name : "Standard"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showRewardModal && (
        <RewardSettingsModal
          initialSettings={rewardSettings}
          userRole={role}
          actorName={actorLabel}
          onClose={() => setShowRewardModal(false)}
          onSaved={(updated) => {
            setRewardSettings(updated);
            loadSummary();
          }}
        />
      )}

      {profileTarget && (
        <CustomerSalesProfileModal
          customerIdOrName={profileTarget}
          onClose={() => setProfileTarget(null)}
        />
      )}
    </div>
  );
}
