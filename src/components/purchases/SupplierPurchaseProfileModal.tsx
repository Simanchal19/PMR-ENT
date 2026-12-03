"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  Award,
  Building2,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Phone,
  Receipt,
  TrendingUp,
  X,
} from "lucide-react";
import { getSupplierPurchaseProfile } from "@/lib/purchaseSummary";
import { SUMMARY_CATEGORY_DEFINITIONS } from "@/lib/salesSummary";
import { exportElementToPdf } from "@/lib/pdfExport";
import { getBusinessProfile } from "@/lib/storage";
import { PurchaseBill, SalesSummaryCategoryId } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";

interface SupplierPurchaseProfileModalProps {
  supplierIdOrName: string;
  onClose: () => void;
}

export default function SupplierPurchaseProfileModal({
  supplierIdOrName,
  onClose,
}: SupplierPurchaseProfileModalProps) {
  const [historyStart, setHistoryStart] = useState("");
  const [historyEnd, setHistoryEnd] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | SalesSummaryCategoryId>("all");
  const [selectedBillForPreview, setSelectedBillForPreview] = useState<PurchaseBill | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const businessProfile = useMemo(() => getBusinessProfile(), []);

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
    return getSupplierPurchaseProfile(supplierIdOrName, range);
  }, [supplierIdOrName, historyStart, historyEnd]);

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
      "Supplier Name": profile.supplier_name,
      "Supplier Code": profile.supplier_code,
      "Voucher No": it.purchase_number,
      "Supplier Invoice #": it.supplier_invoice_number || "-",
      "Purchase Date": it.purchase_date ? formatDate(it.purchase_date) : "-",
      "Product Name": it.product_name,
      Brand: it.brand || "-",
      Category: it.summary_category_label,
      Quantity: it.quantity,
      Unit: it.unit,
      "Unit Rate (₹)": it.unit_price,
      "Line Total (₹)": it.line_total,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, sheet, "Inward Purchase History");
    const safeName = profile.supplier_name.replace(/[^a-zA-Z0-9]+/g, "_");
    XLSX.writeFile(wb, `${safeName}_Supplier_Purchase_History.xlsx`);
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const safeName = profile.supplier_name.replace(/[^a-zA-Z0-9]+/g, "_");
      await exportElementToPdf({
        elementId: "supplier-purchase-profile-pdf",
        filename: `${safeName}_Supplier_Record_All_Details.pdf`,
        widthPx: 980,
        orientation: "portrait",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
        <div className="bg-slate-50 rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
          {/* Header */}
          <div className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 text-blue-200 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm sm:text-base text-white uppercase truncate">
                    {profile.supplier_name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-blue-300 font-mono text-[10px] font-bold">
                    {profile.supplier_code}
                  </span>
                  {profile.gstin && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-emerald-300 font-mono text-[10px] font-bold">
                      GSTIN: {profile.gstin}
                    </span>
                  )}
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

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Link
                href="/suppliers"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 transition-colors"
              >
                <span>Open Ledger</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/supplier-payments"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay Supplier</span>
              </Link>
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
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
                aria-label="Download Supplier Profile PDF"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? "Generating PDF..." : "Download PDF"}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close supplier profile"
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* 1. Summary KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-blue-600 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Total Lifetime Purchases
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
                  Total Purchase Bills
                </div>
                <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
                  {profile.total_bills}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {profile.total_bills > 1 ? "Repeat Vendor" : "Single Purchase Bill"}
                </div>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-emerald-600 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Total Paid to Supplier
                </div>
                <div className="text-lg sm:text-xl font-black text-emerald-700 mt-1 font-mono">
                  {formatCurrency(profile.total_paid)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {profile.payments.length} payment voucher(s)
                </div>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-slate-200 border-t-4 border-t-rose-500 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Payable Balance Due
                </div>
                <div
                  className={`text-lg sm:text-xl font-black mt-1 font-mono ${
                    profile.payable_balance > 0 ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  {formatCurrency(profile.payable_balance)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {profile.payable_balance > 0 ? "Due to supplier" : "Settled / Advance"}
                </div>
              </div>
            </div>

            {/* 2. Category Breakdown & Volume Tier Progress */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-white rounded-xl p-4 border border-slate-200 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Category Purchase Mix (Net After Debit Notes)
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">
                    9 Categories
                  </span>
                </div>

                {/* Stacked Bar */}
                <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                  {profile.category_breakdown.map(
                    (c) =>
                      c.percentage > 0 && (
                        <div
                          key={c.id}
                          style={{
                            width: `${c.percentage}%`,
                            backgroundColor: c.color,
                          }}
                          title={`${c.label}: ${formatCurrency(c.amount)} (${c.percentage.toFixed(1)}%)`}
                        />
                      )
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {profile.category_breakdown.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-2 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="font-semibold text-slate-700 truncate">
                          {c.label}
                        </span>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <div className="font-mono font-bold text-slate-900">
                          {formatCurrency(c.amount)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {c.percentage.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Vendor Volume Tier Progress */}
              <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                    <Award className="w-4 h-4 text-amber-600" />
                    <span>Vendor Volume Tier Status</span>
                  </div>
                  <div className="mt-2">
                    {profile.current_tier ? (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                        <Award className="w-3.5 h-3.5 text-amber-600" />
                        <span>{profile.current_tier.tier_name}</span>
                      </div>
                    ) : (
                      <span className="inline-flex px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                        Standard Vendor
                      </span>
                    )}
                    {profile.current_tier?.reward_description && (
                      <p className="text-[11px] text-slate-600 mt-1.5">
                        {profile.current_tier.reward_description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      Basis ({profile.calculation_method === "net_paid" ? "Total Paid" : "Net Purchases"})
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(profile.reward_basis_amount)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-amber-500 transition-all"
                      style={{ width: `${profile.progress_percent}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {profile.next_tier ? (
                      <>
                        Add <strong className="text-slate-800">{formatCurrency(profile.amount_to_next_tier)}</strong> to reach{" "}
                        <strong className="text-amber-700">{profile.next_tier.tier_name}</strong>
                      </>
                    ) : (
                      <span className="text-emerald-700 font-semibold">
                        Highest vendor slab achieved
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Itemized Purchase History */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-slate-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Inward Purchase History ({filteredHistory.length} Items)
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as any)}
                    aria-label="Filter history by category"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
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
                    aria-label="History start date"
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="date"
                    value={historyEnd}
                    onChange={(e) => setHistoryEnd(e.target.value)}
                    aria-label="History end date"
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase text-[10px] sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Voucher #</th>
                      <th className="py-2 px-3">Supplier Inv #</th>
                      <th className="py-2 px-3">Product / Item</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Rate (₹)</th>
                      <th className="py-2 px-3 text-right">Line Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          No purchase line items match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 whitespace-nowrap text-slate-500">
                            {row.purchase_date ? formatDate(row.purchase_date) : "—"}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const found = billById.get(row.purchase_bill_id);
                                if (found) setSelectedBillForPreview(found);
                              }}
                              className="hover:underline"
                            >
                              {row.purchase_number}
                            </button>
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {row.supplier_invoice_number || "—"}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {row.product_name}
                            {row.brand && (
                              <span className="ml-1.5 text-[10px] text-slate-500 font-normal">
                                ({row.brand})
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-[11px] text-slate-600">
                            {row.summary_category_label}
                          </td>
                          <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                            {row.quantity} {row.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                            {formatCurrency(row.unit_price)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-950 whitespace-nowrap">
                            {formatCurrency(row.line_total)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Purchase Bill Quick Preview Modal */}
      {selectedBillForPreview && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h4 className="font-bold text-base text-slate-900">
                  Purchase Voucher #{selectedBillForPreview.purchase_number}
                </h4>
                <p className="text-xs text-slate-500">
                  Date: {formatDate(selectedBillForPreview.purchase_date)} • Supplier Inv:{" "}
                  {selectedBillForPreview.supplier_invoice_number || "N/A"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBillForPreview(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[10px]">
                  <tr>
                    <th className="py-2 px-2">Item</th>
                    <th className="py-2 px-2 text-right">Qty</th>
                    <th className="py-2 px-2 text-right">Rate</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedBillForPreview.items.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="py-2 px-2 font-semibold">{it.item_name}</td>
                      <td className="py-2 px-2 text-right font-mono">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="py-2 px-2 text-right font-mono">
                        {formatCurrency(it.unit_price)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono font-bold">
                        {formatCurrency(it.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center pt-3 border-t border-slate-200 text-sm font-black">
              <span>Grand Total (incl. GST &amp; Freight)</span>
              <span className="font-mono text-blue-700">
                {formatCurrency(selectedBillForPreview.total_amount)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Printable PDF Container */}
      <div className="w-0 h-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div
          id="supplier-purchase-profile-pdf"
          className="bg-white text-slate-900 p-7 space-y-5 font-sans"
          style={{ width: "980px" }}
        >
          <div className="flex items-start justify-between pb-3 border-b-2 border-slate-900">
            <div>
              <h1 className="text-lg font-black uppercase">{businessProfile.name}</h1>
              <p className="text-xs font-bold uppercase text-slate-600">
                Supplier Record Statement — {profile.supplier_name} ({profile.supplier_code})
              </p>
              <p className="text-[11px] text-slate-500">
                {profile.phone ? `Phone: ${profile.phone} • ` : ""}
                {profile.gstin ? `GSTIN: ${profile.gstin}` : ""}
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <div>Net Purchases: {formatCurrency(profile.lifetime_purchase)}</div>
              <div>Total Paid: {formatCurrency(profile.total_paid)}</div>
              <div>Payable Balance: {formatCurrency(profile.payable_balance)}</div>
            </div>
          </div>

          <table className="w-full text-left text-[10px] border border-slate-200">
            <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-300">
              <tr>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2">Voucher #</th>
                <th className="py-2 px-2">Product</th>
                <th className="py-2 px-2">Category</th>
                <th className="py-2 px-2 text-right">Qty</th>
                <th className="py-2 px-2 text-right">Rate</th>
                <th className="py-2 px-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredHistory.map((row) => (
                <tr key={`pdf-hist-${row.id}`}>
                  <td className="py-1.5 px-2">{row.purchase_date ? formatDate(row.purchase_date) : "—"}</td>
                  <td className="py-1.5 px-2 font-mono font-bold">{row.purchase_number}</td>
                  <td className="py-1.5 px-2 font-semibold">{row.product_name}</td>
                  <td className="py-1.5 px-2">{row.summary_category_label}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{row.quantity} {row.unit}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{formatCurrency(row.unit_price)}</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold">{formatCurrency(row.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
