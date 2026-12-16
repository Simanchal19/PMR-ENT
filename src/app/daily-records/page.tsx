"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Filter,
  Loader2,
  Package,
  PlusCircle,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Undo2,
  X,
} from "lucide-react";
import {
  formatDisplayDate,
  getTodayYMD,
  shiftYMD,
  validateTransactionDate,
} from "@/lib/dateUtils";
import {
  DailyDateCount,
  DailyRecordDateHints,
  DailyRecordsSnapshot,
  DailyTransactionCategory,
  getDailyRecordDateHints,
  getDailyRecordsSnapshot,
} from "@/lib/dailyRecords";
import { formatCurrency } from "@/lib/utils";
import DailySectionShell from "@/components/daily-records/DailySectionShell";

const CATEGORY_TABS: { id: DailyTransactionCategory; label: string }[] = [
  { id: "all", label: "All Categories" },
  { id: "sales", label: "Sales" },
  { id: "purchase", label: "Purchase" },
  { id: "payment", label: "Payment" },
  { id: "sales_return", label: "Sales Return" },
  { id: "purchase_return", label: "Purchase Return" },
];

function getWeekdayLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
  }).format(dt);
}

export default function DailyRecordsPage() {
  const todayYMD = getTodayYMD();
  const yesterdayYMD = useMemo(() => shiftYMD(todayYMD, -1), [todayYMD]);

  const [selectedDate, setSelectedDate] = useState<string>(todayYMD);
  const [dateInputValue, setDateInputValue] = useState<string>(todayYMD);
  const [dateError, setDateError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<DailyTransactionCategory>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Sync URL ?date= param cleanly on mount with strict validation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramDate = params.get("date");
    if (paramDate) {
      const check = validateTransactionDate(paramDate, {
        allowFuture: false,
        label: "Selected date",
        todayYMD,
      });
      if (check.ok) {
        setSelectedDate(check.ymd);
        setDateInputValue(check.ymd);
        setDateError(null);
      } else {
        setDateError(check.error);
        setSelectedDate(todayYMD);
        setDateInputValue(todayYMD);
      }
    }
  }, [todayYMD]);

  // Listen to storage mutations across the app so Daily Records always stays live
  useEffect(() => {
    const refresh = () => setRefreshTick((t) => t + 1);
    window.addEventListener("tpm_data_updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tpm_data_updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // Fetch + validate date against backend API and load snapshot from live storage
  const [snapshot, setSnapshot] = useState<DailyRecordsSnapshot | null>(null);
  const [dateHints, setDateHints] = useState<DailyRecordDateHints | null>(null);

  const loadForDate = useCallback(
    async (dateYMD: string, search: string) => {
      setIsLoading(true);
      try {
        // Server-side date validation check
        try {
          const res = await fetch(
            `/api/daily-records?date=${encodeURIComponent(dateYMD)}`,
            { cache: "no-store" }
          );
          if (res.status === 400) {
            const payload = await res.json();
            setDateError(payload?.error || "Invalid or future date selected.");
            setIsLoading(false);
            return;
          }
        } catch {
          // Allow client storage computation to continue cleanly if offline
        }

        const data = getDailyRecordsSnapshot(dateYMD, search);
        setSnapshot(data);
        setDateHints(getDailyRecordDateHints());
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadForDate(selectedDate, searchQuery);
  }, [selectedDate, searchQuery, refreshTick, loadForDate]);

  const applyDateSelection = (candidateRaw: string) => {
    setDateInputValue(candidateRaw);
    const check = validateTransactionDate(candidateRaw, {
      allowFuture: false,
      label: "Selected date",
      todayYMD,
    });

    if (!check.ok) {
      setDateError(check.error);
      return;
    }

    setDateError(null);
    setSelectedDate(check.ymd);
    setDateInputValue(check.ymd);
  };

  const handlePreviousDay = () => {
    const prev = shiftYMD(selectedDate, -1);
    applyDateSelection(prev);
  };

  const handleNextDay = () => {
    const next = shiftYMD(selectedDate, 1);
    if (next > todayYMD) {
      setDateError(
        `Selected date (${formatDisplayDate(next)}) cannot be a future date (today is ${formatDisplayDate(todayYMD)}).`
      );
      return;
    }
    applyDateSelection(next);
  };

  const handleSelectToday = () => {
    applyDateSelection(todayYMD);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setActiveCategory("all");
    setDateError(null);
    if (selectedDate !== todayYMD) {
      applyDateSelection(todayYMD);
    }
  };

  const isToday = selectedDate === todayYMD;
  const isYesterday = selectedDate === yesterdayYMD;
  const hasFiltersActive =
    searchQuery.trim().length > 0 || activeCategory !== "all" || !isToday;

  const summary = snapshot?.summary || {
    totalSales: 0,
    salesCount: 0,
    totalPurchase: 0,
    purchaseCount: 0,
    totalPayment: 0,
    paymentCount: 0,
    totalPaymentsReceived: 0,
    paymentsReceivedCount: 0,
    totalPaymentsPaid: 0,
    paymentsPaidCount: 0,
    totalSalesReturn: 0,
    salesReturnCount: 0,
    totalPurchaseReturn: 0,
    purchaseReturnCount: 0,
    totalTransactions: 0,
  };

  const getTabCount = (tabId: DailyTransactionCategory): number => {
    switch (tabId) {
      case "all":
        return summary.totalTransactions;
      case "sales":
        return summary.salesCount;
      case "purchase":
        return summary.purchaseCount;
      case "payment":
        return summary.paymentCount;
      case "sales_return":
        return summary.salesReturnCount;
      case "purchase_return":
        return summary.purchaseReturnCount;
    }
  };

  const showSales = activeCategory === "all" || activeCategory === "sales";
  const showPurchase = activeCategory === "all" || activeCategory === "purchase";
  const showPayment = activeCategory === "all" || activeCategory === "payment";
  const showSalesReturn = activeCategory === "all" || activeCategory === "sales_return";
  const showPurchaseReturn = activeCategory === "all" || activeCategory === "purchase_return";

  const renderOtherDateHints = (dates: DailyDateCount[] | undefined, label: string) => {
    const others = (dates || []).filter((d) => d.date !== selectedDate && d.date <= todayYMD);
    if (others.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-500">
        <span>{label} found on:</span>
        {others.map((d) => (
          <button
            key={d.date}
            type="button"
            onClick={() => applyDateSelection(d.date)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-mono font-semibold transition-colors"
          >
            <span>{formatDisplayDate(d.date)}</span>
            <span className="text-[10px] text-blue-600">({d.count})</span>
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="w-full mx-auto space-y-5">
      {/* 1. Page Header & Date Selector Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#14243A] text-white flex items-center justify-center shrink-0 shadow-xs">
              <CalendarDays className="w-5 h-5 text-blue-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-[#14243A] tracking-tight">
                  Daily Records
                </h1>
                <span
                  data-testid="selected-date-display"
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 font-mono"
                >
                  {formatDisplayDate(selectedDate)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    isToday
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : isYesterday
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  {isToday ? "Today" : isYesterday ? "Yesterday" : getWeekdayLabel(selectedDate)}
                </span>
                {isLoading && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading...</span>
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Day-wise register of all Sales, Purchases, Payments, Sales Returns &amp; Purchase Returns for{" "}
                <strong className="text-slate-700">{formatDisplayDate(selectedDate)}</strong> ({getWeekdayLabel(selectedDate)})
              </p>
            </div>
          </div>

          {/* Date Controls: Previous | Date Picker | Next | Today */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePreviousDay}
              data-testid="btn-prev-day"
              aria-label="Previous Day"
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-slate-500" />
              <span>Previous Day</span>
            </button>

            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={dateInputValue}
                max={todayYMD}
                onChange={(e) => applyDateSelection(e.target.value)}
                aria-label="Select Daily Records Date"
                data-testid="daily-date-picker"
                className={`h-9 pl-8 pr-3 rounded-lg border text-xs font-bold text-[#14243A] bg-white focus:outline-none focus:ring-2 transition-all shadow-2xs ${
                  dateError
                    ? "border-rose-400 focus:ring-rose-500/20 focus:border-rose-500"
                    : "border-slate-200 focus:ring-blue-500/20 focus:border-blue-500"
                }`}
              />
            </div>

            <button
              type="button"
              onClick={handleNextDay}
              disabled={selectedDate >= todayYMD}
              data-testid="btn-next-day"
              aria-label="Next Day"
              title={selectedDate >= todayYMD ? "Future dates are not allowed" : "View next day"}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Next Day</span>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </button>

            <button
              type="button"
              onClick={handleSelectToday}
              data-testid="btn-today"
              className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors ${
                isToday
                  ? "bg-blue-600 text-white"
                  : "bg-slate-900 hover:bg-slate-800 text-white"
              }`}
            >
              <span>Today</span>
            </button>
          </div>
        </div>

        {/* Quick-jump pills for recent active transaction dates */}
        {dateHints && dateHints.allDates.some((d) => d.date <= todayYMD) && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 font-semibold mr-1">Active Dates:</span>
            {dateHints.allDates
              .filter((d) => d.date <= todayYMD)
              .map((d) => {
                const isSelected = d.date === selectedDate;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => applyDateSelection(d.date)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono font-semibold transition-colors ${
                      isSelected
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border-slate-200 hover:border-blue-200"
                    }`}
                  >
                    <span>{formatDisplayDate(d.date)}</span>
                    <span className={isSelected ? "text-blue-100" : "text-slate-400"}>
                      ({d.count})
                    </span>
                  </button>
                );
              })}
          </div>
        )}

        {/* Date Validation Alert */}
        {dateError && (
          <div
            role="alert"
            data-testid="daily-date-error"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold">{dateError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setDateError(null);
                setDateInputValue(selectedDate);
              }}
              className="text-rose-700 hover:text-rose-900 font-bold shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* 2. Transaction Summary Cards (6 Cards) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setActiveCategory("sales")}
          data-testid="summary-card-sales"
          className="text-left bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-blue-600 shadow-2xs hover:shadow-xs transition-all"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">
            <span>Total Sales</span>
            <Receipt className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-lg font-black text-slate-900 font-mono tabular-nums mt-1 truncate">
            {formatCurrency(summary.totalSales)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.salesCount} {summary.salesCount === 1 ? "bill" : "bills"}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("purchase")}
          data-testid="summary-card-purchase"
          className="text-left bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-indigo-600 shadow-2xs hover:shadow-xs transition-all"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
            <span>Total Purchase</span>
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-lg font-black text-slate-900 font-mono tabular-nums mt-1 truncate">
            {formatCurrency(summary.totalPurchase)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.purchaseCount} {summary.purchaseCount === 1 ? "inward bill" : "inward bills"}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("payment")}
          data-testid="summary-card-payment"
          className="text-left bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-emerald-600 shadow-2xs hover:shadow-xs transition-all"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            <span>Total Payment</span>
            <CreditCard className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-lg font-black text-slate-900 font-mono tabular-nums mt-1 truncate">
            {formatCurrency(summary.totalPayment)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 truncate">
            In: {formatCurrency(summary.totalPaymentsReceived)} • Out: {formatCurrency(summary.totalPaymentsPaid)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("sales_return")}
          data-testid="summary-card-sales-return"
          className="text-left bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-rose-500 shadow-2xs hover:shadow-xs transition-all"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-700">
            <span>Total Sales Return</span>
            <Undo2 className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-lg font-black text-slate-900 font-mono tabular-nums mt-1 truncate">
            {formatCurrency(summary.totalSalesReturn)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.salesReturnCount} {summary.salesReturnCount === 1 ? "return" : "returns"}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("purchase_return")}
          data-testid="summary-card-purchase-return"
          className="text-left bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-amber-500 shadow-2xs hover:shadow-xs transition-all"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">
            <span>Total Purchase Return</span>
            <Package className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-lg font-black text-slate-900 font-mono tabular-nums mt-1 truncate">
            {formatCurrency(summary.totalPurchaseReturn)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.purchaseReturnCount} {summary.purchaseReturnCount === 1 ? "debit note" : "debit notes"}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("all")}
          data-testid="summary-card-total-transactions"
          className="text-left bg-[#14243A] text-white rounded-xl p-3.5 border border-[#0F1A2A] shadow-2xs hover:bg-[#192D48] transition-all"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-300">
            <span>Total Transactions</span>
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-xl font-black font-mono tabular-nums mt-1">
            {summary.totalTransactions}
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5 truncate">
            Across 5 ledgers · {formatDisplayDate(selectedDate)}
          </div>
        </button>
      </div>

      {/* 3. Search, Category Filter & Tabs Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer or supplier name, bill number, voucher # or item..."
              aria-label="Search daily records"
              data-testid="daily-search-input"
              className="w-full h-9 pl-8 pr-8 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={activeCategory}
                onChange={(e) => setActiveCategory(e.target.value as DailyTransactionCategory)}
                aria-label="Filter by transaction category"
                data-testid="daily-category-select"
                className="h-9 px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {CATEGORY_TABS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({getTabCount(t.id)})
                  </option>
                ))}
              </select>
            </div>

            {hasFiltersActive && (
              <button
                type="button"
                onClick={handleClearFilters}
                data-testid="btn-clear-filters"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Tabs with Transaction Counts */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1 border-t border-slate-100">
          {CATEGORY_TABS.map((tab) => {
            const count = getTabCount(tab.id);
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                data-testid={`tab-${tab.id}`}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                  active
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/80"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    active ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-700"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Global Empty State when no records match selected date (and/or filters) */}
      {!isLoading && snapshot && snapshot.summary.totalTransactions === 0 && (
        <div
          data-testid="daily-empty-state"
          className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-3 shadow-2xs"
        >
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <CalendarDays className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#14243A]">
              No records found for this date.
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              There are no Sales, Purchase, Payment, Sales Return, or Purchase Return transactions
              for <strong>{formatDisplayDate(selectedDate)}</strong>
              {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ""}.
            </p>
            {renderOtherDateHints(dateHints?.allDates, "Transactions")}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
              >
                Clear Search
              </button>
            )}
            <Link
              href="/sales/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Create Sales Bill</span>
            </Link>
            <Link
              href="/purchases/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Record Purchase</span>
            </Link>
          </div>
        </div>
      )}

      {/* 5. Category Transaction Sections */}
      {snapshot && (snapshot.summary.totalTransactions > 0 || activeCategory !== "all") && (
        <div className="space-y-5">
          {/* SECTION 1: SALES TABLE */}
          {showSales && (
            <DailySectionShell
              title="Sales Transactions"
              subtitle={`Customer sales invoices issued on ${formatDisplayDate(selectedDate)}`}
              emptyHint={renderOtherDateHints(dateHints?.salesDates, "Sales invoices")}
              count={snapshot.sales.length}
              totalAmount={snapshot.summary.totalSales}
              totalLabel="Sales Total"
              accentClass="border-t-4 border-t-blue-600"
              badgeClass="bg-blue-50 text-blue-600"
              icon={<Receipt className="w-4 h-4" />}
              testId="section-sales"
              mobileCards={({ start, end }) =>
                snapshot.sales.slice(start, end).map((row) => (
                  <div key={row.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-blue-600">{row.billNumber}</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatDisplayDate(row.date)}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{row.customerName}</div>
                    <div className="text-slate-600">{row.description}</div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {row.paymentMode}
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm">
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  </div>
                ))
              }
            >
              {({ start, end }) => (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3 px-4 whitespace-nowrap">Bill Number</th>
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Description / Item</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Payment Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {snapshot.sales.slice(start, end).map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">
                          <Link href={`/sales?category=${row.source.bill_category}`} className="hover:underline">
                            {row.billNumber}
                          </Link>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {row.customerName}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${row.categoryBadgeClass}`}>
                              {row.categoryLabel}
                            </span>
                            <span>{row.description}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(row.amount)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {row.paymentMode}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DailySectionShell>
          )}

          {/* SECTION 2: PURCHASE TABLE */}
          {showPurchase && (
            <DailySectionShell
              title="Purchase Transactions"
              subtitle={`Supplier inward bills recorded on ${formatDisplayDate(selectedDate)}`}
              emptyHint={renderOtherDateHints(dateHints?.purchaseDates, "Purchase bills")}
              count={snapshot.purchases.length}
              totalAmount={snapshot.summary.totalPurchase}
              totalLabel="Purchase Total"
              accentClass="border-t-4 border-t-indigo-600"
              badgeClass="bg-indigo-50 text-indigo-600"
              icon={<ShoppingBag className="w-4 h-4" />}
              testId="section-purchase"
              mobileCards={({ start, end }) =>
                snapshot.purchases.slice(start, end).map((row) => (
                  <div key={row.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-indigo-600">{row.billNumber}</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatDisplayDate(row.date)}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{row.supplierName}</div>
                    <div className="text-slate-600">{row.description}</div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          row.paymentStatus === "paid"
                            ? "bg-emerald-100 text-emerald-700"
                            : row.paymentStatus === "partially_paid"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {row.paymentStatus.replace("_", " ")}
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm">
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  </div>
                ))
              }
            >
              {({ start, end }) => (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3 px-4 whitespace-nowrap">Bill Number</th>
                      <th className="py-3 px-4">Supplier Name</th>
                      <th className="py-3 px-4">Description / Item</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Payment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {snapshot.purchases.slice(start, end).map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link href="/purchases" className="font-mono font-bold text-indigo-600 hover:underline">
                            {row.billNumber}
                          </Link>
                          {row.supplierInvoiceNumber && row.supplierInvoiceNumber !== row.billNumber && (
                            <div className="text-[10px] font-mono text-slate-400">
                              Inv: {row.supplierInvoiceNumber}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {row.supplierName}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${row.categoryBadgeClass}`}>
                              {row.categoryLabel}
                            </span>
                            <span>{row.description}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(row.amount)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              row.paymentStatus === "paid"
                                ? "bg-emerald-100 text-emerald-700"
                                : row.paymentStatus === "partially_paid"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {row.paymentStatus.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DailySectionShell>
          )}

          {/* SECTION 3: PAYMENT TABLE */}
          {showPayment && (
            <DailySectionShell
              title="Payment Transactions"
              subtitle={`Customer receipts & supplier payments on ${formatDisplayDate(selectedDate)}`}
              emptyHint={renderOtherDateHints(dateHints?.paymentDates, "Payment receipts")}
              count={snapshot.payments.length}
              totalAmount={snapshot.summary.totalPayment}
              totalLabel="Payment Total"
              accentClass="border-t-4 border-t-emerald-600"
              badgeClass="bg-emerald-50 text-emerald-600"
              icon={<CreditCard className="w-4 h-4" />}
              testId="section-payment"
              mobileCards={({ start, end }) =>
                snapshot.payments.slice(start, end).map((row) => (
                  <div key={`${row.sourceType}-${row.id}`} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-emerald-700">{row.voucherNumber}</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatDisplayDate(row.date)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          row.direction === "received"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-indigo-100 text-indigo-800"
                        }`}
                      >
                        {row.direction === "received" ? "Received From" : "Paid To"}
                      </span>
                      <span className="font-bold text-slate-900">{row.partyName}</span>
                    </div>
                    <div className="text-slate-600">{row.description}</div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">
                        {row.paymentMode}
                      </span>
                      <span
                        className={`font-mono font-black text-sm ${
                          row.direction === "received" ? "text-emerald-700" : "text-indigo-700"
                        }`}
                      >
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  </div>
                ))
              }
            >
              {({ start, end }) => (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3 px-4 whitespace-nowrap">Payment Reference / Voucher Number</th>
                      <th className="py-3 px-4">Paid To / Received From</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Payment Mode</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {snapshot.payments.slice(start, end).map((row) => (
                      <tr key={`${row.sourceType}-${row.id}`} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link
                            href={row.direction === "received" ? "/payments" : "/supplier-payments"}
                            className={`font-mono font-bold hover:underline ${
                              row.direction === "received" ? "text-emerald-700" : "text-indigo-700"
                            }`}
                          >
                            {row.voucherNumber}
                          </Link>
                          {row.referenceNumber && (
                            <div className="text-[10px] font-mono text-slate-400">
                              Ref: {row.referenceNumber}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                row.direction === "received"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-indigo-100 text-indigo-800"
                              }`}
                            >
                              {row.direction === "received" ? "Received From" : "Paid To"}
                            </span>
                            <span className="font-semibold text-slate-900">{row.partyName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{row.description}</td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">
                            {row.paymentMode}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-black tabular-nums whitespace-nowrap ${
                            row.direction === "received" ? "text-emerald-700" : "text-indigo-700"
                          }`}
                        >
                          {formatCurrency(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DailySectionShell>
          )}

          {/* SECTION 4: SALES RETURN TABLE */}
          {showSalesReturn && (
            <DailySectionShell
              title="Sales Return Transactions"
              subtitle={`Customer goods returns recorded on ${formatDisplayDate(selectedDate)}`}
              emptyHint={renderOtherDateHints(dateHints?.salesReturnDates, "Sales returns")}
              count={snapshot.salesReturns.length}
              totalAmount={snapshot.summary.totalSalesReturn}
              totalLabel="Sales Return Total"
              accentClass="border-t-4 border-t-rose-500"
              badgeClass="bg-rose-50 text-rose-600"
              icon={<Undo2 className="w-4 h-4" />}
              testId="section-sales-return"
              mobileCards={({ start, end }) =>
                snapshot.salesReturns.slice(start, end).map((row) => (
                  <div key={row.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-rose-600">{row.returnNumber}</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatDisplayDate(row.date)}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{row.customerName}</div>
                    <div className="text-[11px] text-slate-500">
                      Original Bill: <strong className="font-mono text-slate-700">{row.originalBillNumber}</strong>
                    </div>
                    <div className="text-slate-600">{row.description}</div>
                    <div className="flex items-center justify-end pt-1 border-t border-slate-100">
                      <span className="font-mono font-black text-rose-700 text-sm">
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  </div>
                ))
              }
            >
              {({ start, end }) => (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3 px-4 whitespace-nowrap">Return Number</th>
                      <th className="py-3 px-4 whitespace-nowrap">Original Sales Bill Number</th>
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Return Description</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Return Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {snapshot.salesReturns.slice(start, end).map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-rose-600 whitespace-nowrap">
                          <Link href="/returns" className="hover:underline">
                            {row.returnNumber}
                          </Link>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                          {row.originalBillNumber}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {row.customerName}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <span>{row.description}</span>
                          {row.status === "pending_review" && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Pending Review
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black tabular-nums text-rose-700 whitespace-nowrap">
                          {formatCurrency(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DailySectionShell>
          )}

          {/* SECTION 5: PURCHASE RETURN TABLE */}
          {showPurchaseReturn && (
            <DailySectionShell
              title="Purchase Return Transactions"
              subtitle={`Supplier debit notes issued on ${formatDisplayDate(selectedDate)}`}
              emptyHint={renderOtherDateHints(dateHints?.purchaseReturnDates, "Purchase returns")}
              count={snapshot.purchaseReturns.length}
              totalAmount={snapshot.summary.totalPurchaseReturn}
              totalLabel="Purchase Return Total"
              accentClass="border-t-4 border-t-amber-500"
              badgeClass="bg-amber-50 text-amber-700"
              icon={<Package className="w-4 h-4" />}
              testId="section-purchase-return"
              mobileCards={({ start, end }) =>
                snapshot.purchaseReturns.slice(start, end).map((row) => (
                  <div key={row.id} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-amber-700">{row.returnNumber}</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatDisplayDate(row.date)}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{row.supplierName}</div>
                    <div className="text-[11px] text-slate-500">
                      Original Purchase Bill: <strong className="font-mono text-slate-700">{row.originalPurchaseBillNumber}</strong>
                    </div>
                    <div className="text-slate-600">{row.description}</div>
                    <div className="flex items-center justify-end pt-1 border-t border-slate-100">
                      <span className="font-mono font-black text-amber-800 text-sm">
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  </div>
                ))
              }
            >
              {({ start, end }) => (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3 px-4 whitespace-nowrap">Return Number</th>
                      <th className="py-3 px-4 whitespace-nowrap">Original Purchase Bill Number</th>
                      <th className="py-3 px-4">Supplier Name</th>
                      <th className="py-3 px-4">Return Description</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Return Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {snapshot.purchaseReturns.slice(start, end).map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-amber-700 whitespace-nowrap">
                          <Link href="/purchase-returns" className="hover:underline">
                            {row.returnNumber}
                          </Link>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                          {row.originalPurchaseBillNumber}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {row.supplierName}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{row.description}</td>
                        <td className="py-3 px-4 text-right font-mono font-black tabular-nums text-amber-800 whitespace-nowrap">
                          {formatCurrency(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DailySectionShell>
          )}
        </div>
      )}
    </div>
  );
}
