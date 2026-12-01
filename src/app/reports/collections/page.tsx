"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  AdvancedCollectionRow,
  AdvancedCollectionsAnalytics,
  calculateAdvancedCollectionsAnalytics,
  getBusinessBankAccounts,
  getStoredUserRole,
  getUpiProviders,
  updatePaymentEntryStatus,
} from "@/lib/storage";
import { BusinessBankAccount, ChequeStatus, PaymentEntryStatus, UpiProviderOption } from "@/lib/types";
import { formatCurrency, formatDate, getTodayDateString } from "@/lib/utils";
import { getClientSession } from "@/lib/auth";
import PeriodSelector from "@/components/reports/PeriodSelector";
import { PeriodPreset, readPeriodFromLocation, resolvePeriod, toYMD } from "@/lib/period";

export default function CollectionsReportPage() {
  const [ready, setReady] = useState(false);
  const [preset, setPreset] = useState<PeriodPreset>("all");
  const [customStart, setCustomStart] = useState(() =>
    toYMD(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  );
  const [customEnd, setCustomEnd] = useState(() => toYMD(new Date()));

  // Owner Filters
  const [modeFilter, setModeFilter] = useState("ALL");
  const [upiProviderFilter, setUpiProviderFilter] = useState("ALL");
  const [bankAccountFilter, setBankAccountFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("all");
  const [customerQuery, setCustomerQuery] = useState("");

  // Master Data
  const [bankAccounts, setBankAccounts] = useState<BusinessBankAccount[]>([]);
  const [upiProviders, setUpiProviders] = useState<UpiProviderOption[]>([]);
  const [overview, setOverview] = useState<AdvancedCollectionsAnalytics | null>(null);
  const [filteredReport, setFilteredReport] = useState<AdvancedCollectionsAnalytics | null>(null);
  const [canManageStatus, setCanManageStatus] = useState(false);

  // Quick Status Update Modal
  const [editingRow, setEditingRow] = useState<AdvancedCollectionRow | null>(null);
  const [nextChequeStatus, setNextChequeStatus] = useState<ChequeStatus>("cleared");
  const [nextPayStatus, setNextPayStatus] = useState<PaymentEntryStatus>("confirmed");
  const [nextDepositDate, setNextDepositDate] = useState(getTodayDateString());
  const [statusNote, setStatusNote] = useState("");

  useEffect(() => {
    const p = readPeriodFromLocation("all");
    setPreset(p.preset);
    if (p.customStart) setCustomStart(p.customStart);
    if (p.customEnd) setCustomEnd(p.customEnd);
    setReady(true);
  }, []);

  const period = useMemo(() => resolvePeriod(preset, customStart, customEnd), [preset, customStart, customEnd]);

  useEffect(() => {
    if (!ready) return;
    const load = () => {
      const dateRange = { start: period.start, end: period.end };
      setBankAccounts(getBusinessBankAccounts());
      setUpiProviders(getUpiProviders());
      setOverview(calculateAdvancedCollectionsAnalytics({ dateFilter: dateRange }));
      setFilteredReport(
        calculateAdvancedCollectionsAnalytics({
          dateFilter: dateRange,
          paymentMode: modeFilter,
          upiProvider: upiProviderFilter,
          bankAccountId: bankAccountFilter,
          customerQuery,
          statusFilter,
        })
      );
      const session = getClientSession();
      const role = session?.user?.role || getStoredUserRole();
      setCanManageStatus(role === "owner" || role === "manager" || role === "admin");
    };
    load();
    window.addEventListener("tpm_data_updated", load);
    return () => window.removeEventListener("tpm_data_updated", load);
  }, [period, ready, modeFilter, upiProviderFilter, bankAccountFilter, customerQuery, statusFilter]);

  const rows = filteredReport?.rows || [];
  const confirmedRowsTotal = rows.reduce((sum, r) => (r.is_confirmed ? sum + r.amount : sum), 0);
  const pendingRowsTotal = rows.reduce((sum, r) => (r.is_pending ? sum + r.amount : sum), 0);

  const handleResetFilters = () => {
    setModeFilter("ALL");
    setUpiProviderFilter("ALL");
    setBankAccountFilter("ALL");
    setStatusFilter("all");
    setCustomerQuery("");
  };

  const handleSaveStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const isCheque = editingRow.payment_mode.toUpperCase() === "CHEQUE";
    const res = updatePaymentEntryStatus({
      paymentId: editingRow.receipt_id,
      entryId: editingRow.entry_id,
      ...(isCheque
        ? { cheque_status: nextChequeStatus, deposit_date: nextDepositDate || undefined }
        : { payment_status: nextPayStatus }),
      notes: statusNote || undefined,
    });
    if (!res.success) {
      alert(res.error || "Unable to update status.");
      return;
    }
    setEditingRow(null);
    setStatusNote("");
  };

  const handleExportExcel = () => {
    const sheet: any[] = rows.map((r) => ({
      Date: formatDate(r.entry_date || r.receipt_date),
      "Receipt No": r.receipt_number,
      Customer: r.customer_name,
      "Payment Mode": r.payment_mode,
      "Provider / Bank": r.provider || r.receiving_account_label || r.bank_name || "—",
      "Reference / Cheque #": r.reference_number || "—",
      "Status": r.cheque_status ? `Cheque: ${r.cheque_status}` : r.payment_status,
      "Confirmed (₹)": r.is_confirmed ? r.amount : 0,
      "Pending / Uncleared (₹)": r.is_pending ? r.amount : 0,
      "Entry Face Amount (₹)": r.amount,
    }));
    sheet.push({
      Date: "",
      "Receipt No": "",
      Customer: "CONFIRMED TOTAL",
      "Payment Mode": "—",
      "Provider / Bank": "",
      "Reference / Cheque #": "",
      Status: "",
      "Confirmed (₹)": confirmedRowsTotal,
      "Pending / Uncleared (₹)": pendingRowsTotal,
      "Entry Face Amount (₹)": rows.reduce((s, r) => s + r.amount, 0),
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet), "Collections");
    XLSX.writeFile(wb, `Collections_Analytics_${period.start || "all"}_${period.end || "records"}.xlsx`);
  };

  const getStatusBadge = (r: AdvancedCollectionRow) => {
    if (r.payment_mode.toUpperCase() === "CHEQUE" && r.cheque_status) {
      const cls =
        r.cheque_status === "cleared"
          ? "bg-emerald-100 text-emerald-800"
          : r.cheque_status === "bounced"
          ? "bg-rose-100 text-rose-800"
          : r.cheque_status === "deposited"
          ? "bg-blue-100 text-blue-800"
          : "bg-amber-100 text-amber-800";
      return (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${cls}`}>
          Cheque · {r.cheque_status}
        </span>
      );
    }
    const cls =
      r.payment_status === "confirmed"
        ? "bg-emerald-100 text-emerald-800"
        : r.payment_status === "failed"
        ? "bg-rose-100 text-rose-800"
        : "bg-amber-100 text-amber-800";
    return (
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${cls}`}>
        {r.payment_status}
      </span>
    );
  };

  const formatDenomSummary = (r: AdvancedCollectionRow) => {
    if (r.payment_mode.toUpperCase() !== "CASH" || !r.denominations?.length) return null;
    const parts = r.denominations
      .filter((d) => d.quantity > 0)
      .map((d) => `₹${d.denomination}×${d.quantity}`);
    if ((r.coins_amount || 0) > 0) parts.push(`Coins ₹${r.coins_amount}`);
    return parts.join(" · ");
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <Link href="/" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-600 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Owner Payment Collection Analytics
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Confirmed collections vs pending cheques &amp; settlement breakdown · <strong className="text-slate-700">{period.label}</strong>
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <PeriodSelector
            preset={preset}
            customStart={customStart}
            customEnd={customEnd}
            onPresetChange={setPreset}
            onCustomStartChange={setCustomStart}
            onCustomEndChange={setCustomEnd}
          />
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold shadow-2xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" /> Export Excel
          </button>
        </div>
      </div>

      {!overview || !filteredReport ? (
        <div className="h-40 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : (
        <>
          {/* 7 Owner Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            <button
              type="button"
              onClick={handleResetFilters}
              data-testid="kpi-total-confirmed"
              className="col-span-2 sm:col-span-1 text-left bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-emerald-600 shadow-2xs hover:border-emerald-400 transition-colors"
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <span>Total Confirmed</span>
                <Wallet className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold text-slate-900 mt-1">{formatCurrency(overview.total_confirmed)}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{overview.receipt_count} receipts</div>
            </button>

            <button
              type="button"
              onClick={() => setModeFilter(modeFilter === "CASH" ? "ALL" : "CASH")}
              data-testid="kpi-cash"
              className={`text-left bg-white rounded-xl p-3.5 border shadow-2xs transition-colors ${
                modeFilter === "CASH" ? "border-amber-500 ring-2 ring-amber-500/20" : "border-slate-200 hover:border-amber-300"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-700">
                <span>Cash</span>
                <Banknote className="w-3.5 h-3.5" />
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1">{formatCurrency(overview.cash)}</div>
            </button>

            <button
              type="button"
              onClick={() => setModeFilter(modeFilter === "UPI" ? "ALL" : "UPI")}
              data-testid="kpi-upi"
              className={`text-left bg-white rounded-xl p-3.5 border shadow-2xs transition-colors ${
                modeFilter === "UPI" ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 hover:border-blue-300"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-blue-700">
                <span>UPI</span>
                <Smartphone className="w-3.5 h-3.5" />
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1">{formatCurrency(overview.upi)}</div>
            </button>

            <button
              type="button"
              onClick={() => setModeFilter(modeFilter === "BANK_GROUP" ? "ALL" : "BANK_GROUP")}
              data-testid="kpi-bank"
              className={`text-left bg-white rounded-xl p-3.5 border shadow-2xs transition-colors ${
                modeFilter === "BANK_GROUP" ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200 hover:border-emerald-300"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                <span>Bank Transfer</span>
                <Building2 className="w-3.5 h-3.5" />
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1">{formatCurrency(overview.bank)}</div>
            </button>

            <button
              type="button"
              onClick={() => setModeFilter(modeFilter === "CARD_GROUP" ? "ALL" : "CARD_GROUP")}
              data-testid="kpi-card"
              className={`text-left bg-white rounded-xl p-3.5 border shadow-2xs transition-colors ${
                modeFilter === "CARD_GROUP" ? "border-violet-500 ring-2 ring-violet-500/20" : "border-slate-200 hover:border-violet-300"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-violet-700">
                <span>Cards (POS)</span>
                <CreditCard className="w-3.5 h-3.5" />
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1">{formatCurrency(overview.card)}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setModeFilter("CHEQUE");
                setStatusFilter("cleared");
              }}
              data-testid="kpi-cheque"
              className={`text-left bg-white rounded-xl p-3.5 border shadow-2xs transition-colors ${
                modeFilter === "CHEQUE" && statusFilter === "cleared"
                  ? "border-teal-500 ring-2 ring-teal-500/20"
                  : "border-slate-200 hover:border-teal-300"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-teal-700">
                <span>Cleared Cheque</span>
                <FileText className="w-3.5 h-3.5" />
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1">{formatCurrency(overview.cheque)}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setModeFilter("ALL");
                setStatusFilter(statusFilter === "pending" ? "all" : "pending");
              }}
              data-testid="kpi-pending"
              className={`col-span-2 sm:col-span-1 text-left bg-white rounded-xl p-3.5 border border-t-4 border-t-amber-500 shadow-2xs transition-colors ${
                statusFilter === "pending" ? "border-amber-500 ring-2 ring-amber-500/20" : "border-slate-200 hover:border-amber-400"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-700">
                <span>Pending Clear</span>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div className="text-base font-extrabold text-amber-700 mt-1">
                {formatCurrency(overview.pending_collections)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Excluded from total</div>
            </button>
          </div>

          {/* Multi-Dimensional Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-emerald-600" />
                <span>Filter Collections</span>
              </div>
              {(modeFilter !== "ALL" ||
                upiProviderFilter !== "ALL" ||
                bankAccountFilter !== "ALL" ||
                statusFilter !== "all" ||
                customerQuery.trim() !== "") && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  Clear All Filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Payment Mode</label>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value)}
                  data-testid="filter-payment-mode"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="ALL">All Modes</option>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_GROUP">All Bank Transfers</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="IMPS">IMPS</option>
                  <option value="CARD_GROUP">All Cards</option>
                  <option value="CREDIT_CARD">Credit Card</option>
                  <option value="DEBIT_CARD">Debit Card</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">UPI Provider</label>
                <select
                  value={upiProviderFilter}
                  onChange={(e) => setUpiProviderFilter(e.target.value)}
                  data-testid="filter-upi-provider"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="ALL">All UPI Providers</option>
                  {upiProviders.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Receiving Bank Account</label>
                <select
                  value={bankAccountFilter}
                  onChange={(e) => setBankAccountFilter(e.target.value)}
                  data-testid="filter-bank-account"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="ALL">All Bank Accounts</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.account_display_name} ({b.account_number_masked})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Payment Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  data-testid="filter-payment-status"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="all">All Statuses</option>
                  <option value="confirmed">Confirmed Only</option>
                  <option value="pending">Pending Verification / Uncleared</option>
                  <option value="received">Cheque: Received</option>
                  <option value="deposited">Cheque: Deposited</option>
                  <option value="cleared">Cheque: Cleared</option>
                  <option value="bounced">Cheque: Bounced</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Customer / Ref #</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={customerQuery}
                    onChange={(e) => setCustomerQuery(e.target.value)}
                    placeholder="Customer, receipt, UTR..."
                    data-testid="filter-customer-search"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Collection Report Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Detailed Collection Entries ({rows.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Split-mode receipts appear row-by-row with exact mode, provider/bank, reference &amp; confirmation status — without double-counting totals.
                </p>
              </div>
            </div>

            {rows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 font-medium">
                No payment collection entries match the selected filters.
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {rows.map((r) => {
                    const denom = formatDenomSummary(r);
                    return (
                      <div key={r.id} className="p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-emerald-700">{r.receipt_number}</div>
                            <div className="font-bold text-slate-900 truncate">{r.customer_name}</div>
                            <div className="text-[11px] text-slate-500">
                              {formatDate(r.entry_date || r.receipt_date)} · {r.payment_mode}
                              {r.provider ? ` (${r.provider})` : ""}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-sm font-black ${r.is_confirmed ? "text-emerald-700" : r.is_pending ? "text-amber-700" : "text-rose-600 line-through"}`}>
                              {formatCurrency(r.amount)}
                            </div>
                            {getStatusBadge(r)}
                          </div>
                        </div>
                        {(r.receiving_account_label || r.bank_name || r.reference_number || denom) && (
                          <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2 space-y-0.5">
                            {(r.receiving_account_label || r.bank_name) && (
                              <div>Bank/Account: {r.receiving_account_label || r.bank_name}</div>
                            )}
                            {r.reference_number && <div className="font-mono">Ref: {r.reference_number}</div>}
                            {denom && <div className="text-[10px] text-slate-500">Notes: {denom}</div>}
                          </div>
                        )}
                        {canManageStatus && (r.is_pending || r.payment_mode.toUpperCase() === "CHEQUE") && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRow(r);
                              setNextChequeStatus(r.cheque_status === "received" ? "deposited" : "cleared");
                              setNextPayStatus("confirmed");
                              setNextDepositDate(r.deposit_date || getTodayDateString());
                              setStatusNote("");
                            }}
                            className="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                          >
                            Update Status
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Receipt #</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Mode</th>
                        <th className="py-3 px-4">Provider / Bank Account</th>
                        <th className="py-3 px-4">Reference # / Details</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {rows.map((r) => {
                        const denom = formatDenomSummary(r);
                        return (
                          <tr key={r.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-mono font-bold text-emerald-700 whitespace-nowrap">
                              {r.receipt_number}
                            </td>
                            <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                              {formatDate(r.entry_date || r.receipt_date)}
                            </td>
                            <td className="py-2.5 px-4 font-bold text-slate-900">{r.customer_name}</td>
                            <td className="py-2.5 px-4">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                                {r.payment_mode}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-slate-700">
                              <div className="font-semibold">
                                {r.provider || r.receiving_account_label || r.bank_name || "—"}
                              </div>
                              {r.provider && (r.receiving_account_label || r.bank_name) && (
                                <div className="text-[10px] text-slate-400">
                                  {r.receiving_account_label || r.bank_name}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                              <div>{r.reference_number || "—"}</div>
                              {denom && <div className="text-[10px] font-sans text-amber-700">{denom}</div>}
                              {r.card_network && (
                                <div className="text-[10px] font-sans text-violet-700">
                                  {r.card_type?.toUpperCase()} · {r.card_network}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold whitespace-nowrap">
                              <span className={r.is_confirmed ? "text-emerald-700" : r.is_pending ? "text-amber-700" : "text-rose-600 line-through"}>
                                {formatCurrency(r.amount)}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                {getStatusBadge(r)}
                                {canManageStatus && (r.is_pending || r.payment_mode.toUpperCase() === "CHEQUE") && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRow(r);
                                      setNextChequeStatus(r.cheque_status === "received" ? "deposited" : "cleared");
                                      setNextPayStatus("confirmed");
                                      setNextDepositDate(r.deposit_date || getTodayDateString());
                                      setStatusNote("");
                                    }}
                                    className="text-[10px] font-bold text-blue-600 hover:underline"
                                  >
                                    Update
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Summary Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-slate-50 border-t-2 border-slate-200 text-xs sm:text-sm font-bold text-slate-900">
                  <span>Showing {rows.length} entries across {filteredReport.receipt_count} receipts</span>
                  <div className="flex flex-wrap items-center gap-4">
                    {pendingRowsTotal > 0 && (
                      <span className="text-amber-700">Pending: {formatCurrency(pendingRowsTotal)}</span>
                    )}
                    <span className="text-emerald-700">Confirmed Total: {formatCurrency(confirmedRowsTotal)}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Quick Status Update Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Update Collection Status</h3>
                <p className="text-[11px] text-slate-500">
                  {editingRow.receipt_number} · {editingRow.customer_name} · {formatCurrency(editingRow.amount)}
                </p>
              </div>
              <button onClick={() => setEditingRow(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStatus} className="space-y-3 text-xs">
              {editingRow.payment_mode.toUpperCase() === "CHEQUE" ? (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cheque Status</label>
                    <select
                      value={nextChequeStatus}
                      onChange={(e) => setNextChequeStatus(e.target.value as ChequeStatus)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                    >
                      <option value="received">Received</option>
                      <option value="deposited">Deposited</option>
                      <option value="cleared">Cleared (Confirmed Bank Credit)</option>
                      <option value="bounced">Bounced</option>
                    </select>
                  </div>
                  {nextChequeStatus === "deposited" && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Deposit Date</label>
                      <input
                        type="date"
                        value={nextDepositDate}
                        onChange={(e) => setNextDepositDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Verification Status</label>
                  <select
                    value={nextPayStatus}
                    onChange={(e) => setNextPayStatus(e.target.value as PaymentEntryStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remarks (optional)</label>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional verification note..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Save &amp; Reconcile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
