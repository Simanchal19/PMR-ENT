"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  getReturns,
  saveReturns,
  getBusinessProfile,
} from "@/lib/storage";
import { SalesReturn, BillCategory } from "@/lib/types";
import {
  formatCurrency,
  formatDate,
  BILL_CATEGORIES,
  getCategoryConfig,
} from "@/lib/utils";
import { exportElementToPdf } from "@/lib/pdfExport";
import {
  Search,
  Plus,
  ShieldAlert,
  Eye,
  Edit2,
  X,
  Download,
  Undo2,
} from "lucide-react";

export default function ReturnsPage() {
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | BillCategory>("all");
  const [viewReturn, setViewReturn] = useState<SalesReturn | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const businessProfile = useMemo(() => getBusinessProfile(), []);

  const loadData = () => {
    setReturns(getReturns());
  };

  useEffect(() => {
    loadData();
    window.addEventListener("tpm_data_updated", loadData);
    return () => window.removeEventListener("tpm_data_updated", loadData);
  }, []);

  const handleApprove = (id: string) => {
    const updated = returns.map((r) =>
      r.id === id ? { ...r, status: "approved" as const, is_verified: true } : r
    );
    saveReturns(updated);
  };

  const handleReject = (id: string) => {
    const updated = returns.map((r) =>
      r.id === id ? { ...r, status: "rejected" as const, is_verified: false } : r
    );
    saveReturns(updated);
  };

  const getReturnCategory = (ret: SalesReturn): BillCategory => {
    if (ret.return_category) return ret.return_category;
    const raw = (ret.item_type || "").toUpperCase();
    if (raw.includes("CEMENT")) return "cement";
    if (raw.includes("ROD") || raw.includes("STEEL")) return "rod";
    if (raw.includes("ELECTRIC") || raw === "DAILY") return "daily";
    if (raw.includes("PLUMB")) return "plumbing";
    if (raw.includes("HARDWARE")) return "hardware";
    if (raw.includes("PAINT")) return "paints";
    if (raw.includes("MACHIN") || raw.includes("MOTOR")) return "machinery";
    if (raw.includes("CERAMIC") || raw.includes("CP")) return "ceramic";
    return "mix";
  };

  const filtered = returns.filter((r) => {
    const cat = getReturnCategory(r);
    if (activeCategory !== "all" && cat !== activeCategory) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const itemsMatch = (r.items || []).some((it) =>
      (it.item_name || "").toLowerCase().includes(q)
    );
    return (
      r.customer_name.toLowerCase().includes(q) ||
      r.return_number.toLowerCase().includes(q) ||
      (r.original_bill_number || "").toLowerCase().includes(q) ||
      (r.reason || "").toLowerCase().includes(q) ||
      itemsMatch
    );
  });

  const pendingCount = returns.filter((r) => r.status === "pending_review").length;
  const approvedTotal = returns
    .filter((r) => r.status === "approved")
    .reduce((acc, r) => acc + (r.amount || 0), 0);

  const formatItemsSummary = (ret: SalesReturn): string => {
    const goods = (ret.items || []).filter((it) => it.unit !== "SERVICE");
    if (goods.length === 0) {
      return ret.reason || `${ret.item_type} Return`;
    }
    if (goods.length <= 2) {
      return goods
        .map((it) => `${it.quantity} ${it.unit} • ${it.item_name}`)
        .join(", ");
    }
    return `${goods.length} items • ${goods
      .slice(0, 2)
      .map((it) => it.item_name)
      .join(", ")} +${goods.length - 2} more`;
  };

  const handleDownloadDetailPdf = async () => {
    if (!viewReturn) return;
    setIsExportingPdf(true);
    try {
      await exportElementToPdf({
        elementId: "sales-return-detail-pdf",
        filename: `${viewReturn.return_number}_Credit_Note.pdf`,
        widthPx: 900,
        orientation: "portrait",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Sales Returns &amp; Material Exchanges
          </h1>
          <p className="text-sm text-slate-500">
            Itemized customer return bills synced cleanly with ledger, stock &amp; Customer Record
          </p>
        </div>

        <Link
          href="/returns/new"
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Sales Return</span>
        </Link>
      </div>

      {/* Verification Gate Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-amber-900">
              Accounting Verification Gate ({pendingCount} Pending)
            </div>
            <div className="text-xs text-amber-700">
              Only verified/approved returns reduce Net Sales. Itemized returns automatically credit stock &amp; customer ledger.
            </div>
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <span className="text-xs text-slate-500 font-semibold uppercase">
            Approved Deductions:
          </span>
          <div className="text-base font-bold text-emerald-700 font-mono">
            {formatCurrency(approvedTotal)}
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search return voucher no, bill no, customer name or returned item..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
        <div className="text-xs text-slate-500 whitespace-nowrap hidden sm:block">
          Showing <strong className="text-slate-900">{filtered.length}</strong> of{" "}
          {returns.length} returns
        </div>
      </div>

      {/* 9-Category Filter Tabs (Same as Sales & Billing Register) */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs flex overflow-x-auto items-center gap-1 whitespace-nowrap">
        <button
          type="button"
          onClick={() => setActiveCategory("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            activeCategory === "all"
              ? "bg-blue-600 text-white shadow-2xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          All Returns
        </button>
        {BILL_CATEGORIES.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() => setActiveCategory(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              activeCategory === c.id
                ? "bg-blue-600 text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {c.shortLabel}
          </button>
        ))}
      </div>

      {/* Register Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Return No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Items / Details</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-slate-400 text-xs font-medium"
                  >
                    No sales returns found. Click &quot;+ New Sales Return&quot; to enter returned items.
                  </td>
                </tr>
              ) : (
                filtered.map((ret) => {
                  const isPending = ret.status === "pending_review";
                  const isApproved = ret.status === "approved";
                  const isMissingAmount =
                    ret.amount === null || isNaN(ret.amount as any);
                  const catConf = getCategoryConfig(getReturnCategory(ret));

                  return (
                    <tr
                      key={ret.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                        <div>{ret.return_number}</div>
                        {ret.original_bill_number && (
                          <div className="text-[10px] font-normal text-slate-500">
                            Bill #{ret.original_bill_number}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-medium whitespace-nowrap">
                        {formatDate(ret.return_date)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 uppercase">
                        {ret.customer_name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${catConf.badgeClass}`}
                        >
                          {catConf.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700 max-w-xs">
                        <div className="truncate">{formatItemsSummary(ret)}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold font-mono whitespace-nowrap">
                        {isMissingAmount ? (
                          <span className="text-amber-600 bg-amber-50 px-2 py-0.5 rounded text-[11px] font-semibold border border-amber-200">
                            Missing in Excel
                          </span>
                        ) : (
                          <span className="text-rose-600">
                            −{formatCurrency(ret.amount)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            isApproved
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : isPending
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {isApproved
                            ? "Approved & Verified"
                            : isPending
                            ? "Pending Review"
                            : "Rejected"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {isPending && (
                            <>
                              <button
                                onClick={() => handleApprove(ret.id)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleReject(ret.id)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[11px] font-semibold"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setViewReturn(ret)}
                            title="View returned items & download PDF"
                            aria-label={`View details for ${ret.return_number}`}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            href={`/returns/new?edit=${ret.id}`}
                            title="Edit sales return"
                            aria-label={`Edit ${ret.return_number}`}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-600 transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Return Detail Preview Modal */}
      {viewReturn && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <Undo2 className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base">
                    Sales Return #{viewReturn.return_number}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {viewReturn.customer_name} • {formatDate(viewReturn.return_date)}
                    {viewReturn.original_bill_number
                      ? ` • Against Bill #${viewReturn.original_bill_number}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadDetailPdf}
                  disabled={isExportingPdf}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExportingPdf ? "Generating..." : "Download PDF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewReturn(null)}
                  aria-label="Close return detail"
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div id="sales-return-detail-pdf" className="bg-white space-y-4">
                <div className="flex items-start justify-between pb-3 border-b border-slate-200 text-xs">
                  <div>
                    <div className="text-base font-black text-slate-900 uppercase">
                      {businessProfile.name}
                    </div>
                    <div className="text-slate-600">{businessProfile.tagline}</div>
                    <div className="text-[11px] text-slate-500">
                      {businessProfile.address} • {businessProfile.phone}
                    </div>
                  </div>
                  <div className="text-right space-y-0.5">
                    <div className="font-bold text-rose-700 uppercase">Credit Note / Sales Return</div>
                    <div className="font-mono font-bold text-slate-900">{viewReturn.return_number}</div>
                    <div className="text-slate-500">Date: {formatDate(viewReturn.return_date)}</div>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">Customer:</span>{" "}
                    <strong className="text-slate-950 uppercase">{viewReturn.customer_name}</strong>
                    {viewReturn.original_bill_number && (
                      <span className="ml-2 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[11px] font-bold">
                        Bill #{viewReturn.original_bill_number}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-500">Credit Total:</span>{" "}
                    <strong className="font-mono font-black text-rose-700 text-sm">
                      −{formatCurrency(viewReturn.amount)}
                    </strong>
                  </div>
                </div>

                {viewReturn.items && viewReturn.items.length > 0 ? (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">Returned Item</th>
                        <th className="py-2 px-3">Category</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 px-3">Unit</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                        <th className="py-2 px-3 text-right">Total Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {viewReturn.items.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="py-2 px-3 text-slate-500 font-bold">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {it.item_name}
                            {it.brand ? ` (${it.brand})` : ""}
                          </td>
                          <td className="py-2 px-3">
                            {getCategoryConfig(it.item_category || getReturnCategory(viewReturn)).shortLabel}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold">{it.quantity}</td>
                          <td className="py-2 px-3 font-mono text-slate-500">{it.unit}</td>
                          <td className="py-2 px-3 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                            −{formatCurrency(it.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 text-xs text-slate-600">
                    Category: <strong>{viewReturn.item_type}</strong> • Reason: {viewReturn.reason || "—"}
                  </div>
                )}

                {viewReturn.reason && (
                  <div className="text-xs text-slate-600">
                    <strong>Reason / Notes:</strong> {viewReturn.reason}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
