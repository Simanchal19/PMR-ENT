"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  Award,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Phone,
  Receipt,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import {
  getCustomerSalesProfile,
  REWARD_TYPE_LABELS,
  SUMMARY_CATEGORY_DEFINITIONS,
} from "@/lib/salesSummary";
import { getBusinessProfile, getPayments, getSupplierPayments } from "@/lib/storage";
import { Bill, SalesSummaryCategoryId } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import QuickBillDetailModal from "@/components/dashboard/QuickBillDetailModal";

interface CustomerSalesProfileModalProps {
  customerIdOrName: string;
  onClose: () => void;
}

export default function CustomerSalesProfileModal({
  customerIdOrName,
  onClose,
}: CustomerSalesProfileModalProps) {
  const [historyStart, setHistoryStart] = useState("");
  const [historyEnd, setHistoryEnd] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | SalesSummaryCategoryId>("all");
  const [selectedBillForPreview, setSelectedBillForPreview] = useState<Bill | null>(null);

  const profile = useMemo(() => {
    const range =
      historyStart || historyEnd
        ? {
            start: historyStart || undefined,
            end:
              historyEnd && historyStart && historyEnd < historyStart
                ? historyStart
                : historyEnd || undefined,
          }
        : undefined;
    return getCustomerSalesProfile(customerIdOrName, range);
  }, [customerIdOrName, historyStart, historyEnd]);

  const filteredHistory = useMemo(() => {
    return profile.purchase_history.filter(
      (row) => categoryFilter === "all" || row.summary_category === categoryFilter
    );
  }, [profile.purchase_history, categoryFilter]);

  const billById = useMemo(
    () => new Map(profile.bills.map((b) => [b.id, b])),
    [profile.bills]
  );

  const handleExportPurchaseHistory = () => {
    const wb = XLSX.utils.book_new();
    const rows = filteredHistory.map((it) => ({
      "Customer Name": profile.customer_name,
      "Customer Code": profile.customer_code,
      "Bill Number": it.bill_number,
      "Bill Date": formatDate(it.bill_date),
      "Product Name": it.product_name,
      "Product Category": it.summary_category_label,
      Quantity: it.quantity,
      Unit: it.unit,
      "Unit Price (₹)": it.unit_price,
      "Line Total (₹)": it.line_total,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, sheet, "Purchase History");
    const safeName = profile.customer_name.replace(/[^a-zA-Z0-9]+/g, "_");
    XLSX.writeFile(wb, `${safeName}_Purchase_History.xlsx`);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
        <div className="bg-slate-50 rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
          {/* Header */}
          <div className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 text-blue-200 flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm sm:text-base text-white uppercase truncate">
                    {profile.customer_name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-blue-300 font-mono text-[10px] font-bold">
                    {profile.customer_code}
                  </span>
                  {profile.current_tier && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                      <Award className="w-3 h-3" />
                      {profile.current_tier.tier_name}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                  {profile.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-slate-400" />
                      {profile.phone}
                    </span>
                  )}
                  {profile.address && (
                    <span className="inline-flex items-center gap-1 truncate max-w-md">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      {profile.address}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {profile.customer && (
                <>
                  <Link
                    href={`/customers?ledger=${profile.customer.id}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 transition-colors"
                  >
                    <span>Open Ledger</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href={`/payments?customer=${profile.customer.id}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Receive Payment</span>
                  </Link>
                </>
              )}
              <button
                type="button"
                onClick={handleExportPurchaseHistory}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export History</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close customer profile"
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* 1. Sales Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-blue-600 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Total Lifetime Purchase
                </div>
                <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
                  {formatCurrency(profile.lifetime_purchase)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Gross {formatCurrency(profile.lifetime_gross_purchase)} − Returns {formatCurrency(profile.lifetime_returns)}
                </div>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-indigo-600 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Total Number of Bills
                </div>
                <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
                  {profile.total_bills}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {profile.total_bills > 1 ? "Repeat Customer" : "Single Purchase"}
                </div>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-emerald-600 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Total Paid Amount
                </div>
                <div className="text-lg sm:text-xl font-black text-emerald-700 mt-1 font-mono">
                  {formatCurrency(profile.total_paid)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Verified collections posted
                </div>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-rose-500 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Outstanding Balance
                </div>
                <div
                  className={`text-lg sm:text-xl font-black mt-1 font-mono ${
                    profile.outstanding_balance > 0 ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  {formatCurrency(Math.abs(profile.outstanding_balance))}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {profile.outstanding_balance > 0
                    ? "Receivable Due"
                    : profile.outstanding_balance < 0
                    ? "Advance Credit"
                    : "Settled"}
                </div>
              </div>
            </div>

            {/* 2. Loyalty / Reward Progress + Category Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Loyalty Card */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-600" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Loyalty &amp; Reward Status
                    </h4>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    Basis: {profile.calculation_method === "net_paid" ? "Net Paid Sales" : "Net Billed Sales"}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {profile.current_tier
                        ? `Current Tier: ${profile.current_tier.tier_name}`
                        : "Not Yet Eligible"}
                    </span>
                    {profile.current_tier && (
                      <span className="px-2 py-0.5 rounded bg-amber-200/70 text-amber-950 font-bold text-[10px]">
                        {REWARD_TYPE_LABELS[profile.current_tier.reward_type]}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {profile.current_tier
                      ? profile.current_tier.reward_description || "Qualified for active loyalty benefits."
                      : profile.next_tier
                      ? `Spend ${formatCurrency(profile.amount_to_next_tier)} more to unlock ${profile.next_tier.tier_name}.`
                      : "No active reward tiers configured."}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      Qualified Volume:{" "}
                      <strong className="text-slate-900 font-mono">
                        {formatCurrency(profile.reward_basis_amount)}
                      </strong>
                    </span>
                    {profile.next_tier ? (
                      <span className="text-blue-700 font-semibold">
                        Next: {profile.next_tier.tier_name} ({formatCurrency(profile.next_tier.min_threshold)})
                      </span>
                    ) : profile.current_tier ? (
                      <span className="text-emerald-700 font-bold">Highest Tier Reached</span>
                    ) : null}
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-amber-500 transition-all"
                      style={{ width: `${profile.progress_percent}%` }}
                    />
                  </div>
                  {profile.next_tier && (
                    <div className="text-[11px] text-slate-600 flex items-center justify-between">
                      <span>Amount Remaining to Next Tier:</span>
                      <strong className="font-mono text-rose-600">
                        {formatCurrency(profile.amount_to_next_tier)}
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Category Breakdown */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Category Breakdown (Lifetime Net)
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-400">Adjusted for approved returns</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.category_breakdown.map((cat) => (
                    <div
                      key={cat.id}
                      className="p-2.5 rounded-lg border border-slate-200/90 bg-slate-50/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">{cat.label}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formatCurrency(cat.amount)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, cat.percentage))}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-500 text-right font-mono">
                        {cat.percentage.toFixed(1)}% share
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Detailed Purchase History */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    Detailed Purchase History ({filteredHistory.length} line items)
                  </h4>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as "all" | SalesSummaryCategoryId)
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    aria-label="Filter purchase history by category"
                  >
                    <option value="all">All Categories</option>
                    {SUMMARY_CATEGORY_DEFINITIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    value={historyStart}
                    onChange={(e) => setHistoryStart(e.target.value)}
                    aria-label="Purchase history start date"
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
                  />
                  <span className="text-slate-400 text-[11px]">to</span>
                  <input
                    type="date"
                    value={historyEnd}
                    onChange={(e) => setHistoryEnd(e.target.value)}
                    aria-label="Purchase history end date"
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
                  />
                  {(historyStart || historyEnd || categoryFilter !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryStart("");
                        setHistoryEnd("");
                        setCategoryFilter("all");
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Bill No</th>
                      <th className="py-2.5 px-3">Bill Date</th>
                      <th className="py-2.5 px-3">Product Name</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3">Unit</th>
                      <th className="py-2.5 px-3 text-right">Unit Price</th>
                      <th className="py-2.5 px-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-8 text-center text-slate-400 text-xs"
                        >
                          No purchase line items match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((row) => {
                        const matchedBill = billById.get(row.bill_id);
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-mono font-bold">
                              {matchedBill ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedBillForPreview(matchedBill)}
                                  className="text-blue-600 hover:text-blue-800 hover:underline"
                                  title="Click to open bill detail"
                                >
                                  {row.bill_number}
                                </button>
                              ) : (
                                row.bill_number
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                              {formatDate(row.bill_date)}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              {row.product_name}
                              {row.brand ? (
                                <span className="ml-1.5 text-[10px] text-slate-500 font-normal">
                                  ({row.brand})
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2 px-3">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px] whitespace-nowrap">
                                {row.summary_category_label}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold">
                              {row.quantity}
                            </td>
                            <td className="py-2 px-3 text-slate-500 font-mono">
                              {row.unit}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatCurrency(row.unit_price)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                              {formatCurrency(row.line_total)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedBillForPreview && (
        <QuickBillDetailModal
          selected={{ kind: "sale", bill: selectedBillForPreview }}
          businessProfile={getBusinessProfile()}
          payments={getPayments()}
          supplierPayments={getSupplierPayments()}
          onClose={() => setSelectedBillForPreview(null)}
        />
      )}
    </>
  );
}
