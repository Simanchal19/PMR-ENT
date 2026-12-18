"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { getBills, getPayments, getReturns, getBillSettlementInfo, getBusinessProfile, deleteBill } from "@/lib/storage";
import { getClientSession } from "@/lib/auth";
import { Bill, BillCategory, BusinessProfile, Payment, SalesReturn } from "@/lib/types";
import { formatCurrency, formatDate, BILL_CATEGORIES, getCategoryConfig, getDocumentSequenceKey } from "@/lib/utils";
import { Search, PlusCircle, Printer, Eye, Edit2, Trash2, AlertTriangle, X, Receipt } from "lucide-react";

export default function SalesPage() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(getBusinessProfile());
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | BillCategory>("all");
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [billToDelete, setBillToDelete] = useState<Bill | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showAllBills, setShowAllBills] = useState(false);

  const handleConfirmDelete = () => {
    if (!billToDelete) return;
    const session = getClientSession();
    const actor = session?.user?.fullName || "System User";
    const res = deleteBill(billToDelete.id, actor);
    if (!res.success) {
      setDeleteError(res.error || "Failed to delete invoice.");
      return;
    }
    if (selectedBill?.id === billToDelete.id) {
      setSelectedBill(null);
    }
    setBillToDelete(null);
    setDeleteError(null);
    loadData();
  };

  const loadData = () => {
    const list = getBills();
    setBills(list);
    setPayments(getPayments().filter((p) => p.status === "posted"));
    setReturns(getReturns().filter((r) => r.status === "approved" || r.is_verified));
    setBusinessProfile(getBusinessProfile());
    if (typeof window !== "undefined") {
      const billParam = new URLSearchParams(window.location.search).get("bill");
      if (billParam) {
        const matched = list.find(
          (b) => b.bill_number.toLowerCase() === billParam.trim().toLowerCase()
        );
        if (matched) {
          setSelectedBill((prev) => prev || matched);
        }
      }
    }
  };

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const catParam = params.get("category");
      if (catParam && BILL_CATEGORIES.some((c) => c.id === catParam)) {
        setCategoryFilter(catParam as BillCategory);
      }
      const billParam = params.get("bill");
      if (billParam) {
        const matched = getBills().find(
          (b) => b.bill_number.toLowerCase() === billParam.trim().toLowerCase()
        );
        if (matched) {
          setSelectedBill(matched);
        }
      }
    }
    window.addEventListener("tpm_data_updated", loadData);
    return () => window.removeEventListener("tpm_data_updated", loadData);
  }, []);

  const settlementByBillId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getBillSettlementInfo>>();
    for (const b of bills) {
      map.set(b.id, getBillSettlementInfo(b.id, payments, returns));
    }
    return map;
  }, [bills, payments, returns]);

  const filtered = bills
    .filter((b) => {
      const matchesCat = categoryFilter === "all" || b.bill_category === categoryFilter;
      const matchesSearch =
        b.bill_number.toLowerCase().includes(search.toLowerCase()) ||
        b.customer_name.toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    })
    .sort((a, b) => {
      const dCmp = (b.bill_date || b.created_at || "").localeCompare(
        a.bill_date || a.created_at || ""
      );
      if (dCmp !== 0) return dCmp;
      const cCmp = (b.created_at || "").localeCompare(a.created_at || "");
      if (cCmp !== 0) return cCmp;
      const seqCmp =
        getDocumentSequenceKey(b.bill_number) - getDocumentSequenceKey(a.bill_number);
      if (seqCmp !== 0) return seqCmp;
      return b.bill_number.localeCompare(a.bill_number);
    });

  const handlePrintInvoice = () => {
    document.body.classList.add("printing-invoice");
    const cleanup = () => document.body.classList.remove("printing-invoice");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  };

  return (
    <>
    <div className="space-y-3 no-print">
      {/* Compact Header Row: Title (left) + Separated Search Bar & New Invoice CTA (right) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-tight">
            Sales &amp; Billing Register
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {bills.length} total bills across all 9 categories
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="relative w-full sm:w-72 md:w-80">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bill no, customer name..."
              aria-label="Search sales bills by bill number or customer name"
              className="w-full h-9 pl-8 pr-8 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear sales search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <Link
            href="/sales/new"
            className="h-9 inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3.5 rounded-lg text-xs font-semibold shadow-sm transition-colors shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Invoice</span>
          </Link>
        </div>
      </div>

      {/* Compact Single-Strip Category Filter Bar */}
      <div className="bg-white px-2 py-1.5 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center flex-wrap gap-1 text-[11px] font-semibold">
          <button
            onClick={() => setCategoryFilter("all")}
            className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-all ${
              categoryFilter === "all"
                ? "bg-blue-50 text-blue-700 border border-blue-200/80 font-bold"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            All Bills
          </button>
          {BILL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-all ${
                categoryFilter === cat.id
                  ? "bg-blue-50 text-blue-700 border border-blue-200/80 font-bold"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>

        <div className="text-[11px] font-medium text-slate-400 px-1.5 shrink-0 ml-auto">
          Showing <strong className="text-slate-700">{filtered.length}</strong>/{bills.length}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Bill No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Items / Details</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs font-medium">
                    No sales invoices found. Click &quot;New Invoice&quot; to create your first bill.
                  </td>
                </tr>
              ) : (
                (showAllBills ? filtered : filtered.slice(0, 50)).map((bill) => (
                  <tr key={bill.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-600">
                      {bill.bill_number}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-medium">
                      {formatDate(bill.bill_date)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {bill.customer_name}
                    </td>
                    <td className="py-3 px-4">
                      {(() => {
                        const conf = getCategoryConfig(bill.bill_category);
                        return (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${conf.badgeClass}`}>
                            {conf.shortLabel}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {(() => {
                        const goodsItems = (bill.items || []).filter(
                          (it) =>
                            it.unit !== "SERVICE" &&
                            !(it.item_name || "").toLowerCase().includes("labour") &&
                            !(it.item_name || "").toLowerCase().includes("transport")
                        );
                        if (bill.bill_category === "cement") {
                          const cItems = goodsItems.filter((it) => it.item_category === "cement");
                          if (cItems.length > 1) {
                            return (
                              <span>
                                {cItems.map((it) => `${it.quantity} Bags ${it.item_name}`).join(" • ")}
                              </span>
                            );
                          }
                          if (bill.cement_details) {
                            return (
                              <span>
                                {bill.cement_details.qty_bags} Bags • {bill.cement_details.cement_type} (₹{bill.cement_details.unit_rate}/bag)
                              </span>
                            );
                          }
                          return <span>Cement Supply</span>;
                        }
                        if (bill.bill_category === "rod") {
                          const rItems = goodsItems.filter((it) => it.item_category === "rod");
                          if (rItems.length > 1) {
                            return (
                              <span>
                                {rItems.map((it) => `${it.quantity} ${(it.unit || "").toUpperCase() === "PCS" ? "Pcs" : "Kg"} ${it.item_name}`).join(" • ")}
                              </span>
                            );
                          }
                          if (rItems.length === 1) {
                            const u = (rItems[0].unit || "").toUpperCase() === "PCS" ? "Pcs" : "Kg";
                            const uRate = u === "Pcs" ? "pc" : "kg";
                            return (
                              <span>
                                {rItems[0].quantity} {u} • {rItems[0].item_name} (₹{rItems[0].unit_price}/{uRate})
                              </span>
                            );
                          }
                          if (bill.rod_details) {
                            return (
                              <span>
                                {bill.rod_details.qty_kg} Kg • {bill.rod_details.rod_size} (₹{bill.rod_details.rate_per_kg}/kg)
                              </span>
                            );
                          }
                          return <span>Rod / Steel Supply</span>;
                        }
                        if (goodsItems.length > 0) {
                          return (
                            <span>
                              {goodsItems.length === 1
                                ? `${goodsItems[0].quantity} ${goodsItems[0].unit} • ${goodsItems[0].item_name}${goodsItems[0].brand ? ` (${goodsItems[0].brand})` : ""}`
                                : goodsItems.slice(0, 2).map((it) => `${it.item_name}${it.brand ? ` (${it.brand})` : ""}`).join(", ") +
                                  (goodsItems.length > 2 ? ` +${goodsItems.length - 2} more` : "")}
                            </span>
                          );
                        }
                        return <span>{getCategoryConfig(bill.bill_category).shortLabel} Items</span>;
                      })()}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatCurrency(bill.total_amount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {(() => {
                        const settlement = settlementByBillId.get(bill.id);
                        const status =
                          bill.payment_status === "legacy_paid_yes"
                            ? "legacy_paid_yes"
                            : settlement
                            ? settlement.payment_status
                            : bill.payment_status;
                        const badgeClass =
                          status === "legacy_paid_yes" || status === "paid"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : status === "partially_paid"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200";
                        const label =
                          status === "legacy_paid_yes"
                            ? "Legacy Paid"
                            : status === "paid"
                            ? "Paid"
                            : status === "partially_paid"
                            ? "Partially Paid"
                            : "Unpaid / Credit";
                        return (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${badgeClass}`}>
                              {label}
                            </span>
                            {status === "partially_paid" && settlement && settlement.total_settled_amount > 0 && (
                              <span className="text-[10px] text-slate-500 font-mono whitespace-nowrap">
                                Paid {formatCurrency(settlement.total_settled_amount)}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                        <button
                          onClick={() => setSelectedBill(bill)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          title="View Invoice"
                          aria-label={`View Invoice ${bill.bill_number}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {bill.status !== "voided" && (
                          <Link
                            href={`/sales/new?edit=${bill.id}`}
                            className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors"
                            title="Edit Invoice"
                            aria-label={`Edit Invoice ${bill.bill_number}`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </Link>
                        )}
                        <button
                          onClick={() => {
                            setDeleteError(null);
                            setBillToDelete(bill);
                          }}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors"
                          title="Delete Invoice"
                          aria-label={`Delete Invoice ${bill.bill_number}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 50 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Showing {showAllBills ? filtered.length : 50} of {filtered.length} matching bills
            </span>
            <button
              type="button"
              onClick={() => setShowAllBills((prev) => !prev)}
              className="px-3 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 font-bold text-blue-700 transition-colors"
            >
              {showAllBills ? "Show Latest 50" : `Show All ${filtered.length} Bills`}
            </button>
          </div>
        )}
      </div>
    </div>

      {/* Invoice Preview Modal */}
      {selectedBill && (() => {
        const previewGoodsItems = selectedBill.items.filter(
          (it) =>
            it.unit !== "SERVICE" &&
            !(it.item_name || "").toLowerCase().includes("labour") &&
            !(it.item_name || "").toLowerCase().includes("transport")
        );
        const displayItems = previewGoodsItems.length > 0 ? previewGoodsItems : selectedBill.items;
        return (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:overflow-visible print:block">
            <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-slate-200 shrink-0 no-print">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-base">Tax Invoice / Bill Preview</h3>
              </div>
              <button onClick={() => setSelectedBill(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Printable Invoice Card (Scrollable body on shorter screens) */}
            <div className="px-5 sm:px-6 py-4 overflow-y-auto flex-1 min-h-0 print:p-0 print:overflow-visible">
            <div id="printable-invoice-doc" className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-4 text-xs font-mono print:border-0 print:rounded-none print:bg-white print:p-6">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <div className="font-bold text-base text-slate-900">{businessProfile.name}</div>
                <div className="text-slate-500 text-[11px]">{businessProfile.address} • GSTIN: {businessProfile.gstin}</div>
                <div className="text-slate-500 text-[11px]">Ph: {businessProfile.phone}</div>
              </div>

              <div className="flex justify-between">
                <div>
                  <span className="text-slate-400">INVOICE NO:</span> <strong className="text-slate-900 font-bold">{selectedBill.bill_number}</strong>
                </div>
                <div>
                  <span className="text-slate-400">DATE:</span> <strong className="text-slate-900 font-bold">{formatDate(selectedBill.bill_date)}</strong>
                </div>
              </div>

              <div className="border-t border-b border-slate-200 py-2">
                <span className="text-slate-400">CUSTOMER / PARTY:</span>
                <div className="font-bold text-slate-900 text-sm">{selectedBill.customer_name}</div>
              </div>

              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-slate-500 font-semibold">
                  <tr>
                    <th className="py-1">Description</th>
                    <th className="py-1">Brand</th>
                    <th className="py-1 text-center">Qty</th>
                    <th className="py-1 text-right">Rate</th>
                    <th className="py-1 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayItems.map((item, i) => (
                    <tr key={i}>
                      <td className="py-1.5 font-sans">{item.item_name}</td>
                      <td className="py-1.5 font-sans text-slate-600">{item.brand || (item.item_category === "cement" && item.unit !== "SERVICE" ? item.item_name.replace(/\s*Cement$/i, "") : "-")}</td>
                      <td className="py-1.5 text-center">{item.quantity} {item.unit}</td>
                      <td className="py-1.5 text-right font-sans">{formatCurrency(item.unit_price, false)}</td>
                      <td className="py-1.5 text-right font-sans font-bold">{formatCurrency(item.total_amount, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {(Boolean(selectedBill.labour_amount) || Boolean(selectedBill.transport_amount)) && (
                <div className="border-t border-slate-200/80 pt-2 space-y-1 text-xs font-sans text-slate-600">
                  <div className="flex justify-between">
                    <span>Goods Subtotal:</span>
                    <span>{formatCurrency(selectedBill.subtotal || (selectedBill.total_amount - (selectedBill.labour_amount || 0) - (selectedBill.transport_amount || 0)))}</span>
                  </div>
                  {selectedBill.labour_details ? (
                    <>
                      {Boolean(selectedBill.labour_details.loading?.total) && (
                        <div className="flex justify-between">
                          <span>Labour Loading ({selectedBill.labour_details.loading!.qty} × {formatCurrency(selectedBill.labour_details.loading!.rate)}):</span>
                          <span className="font-semibold text-slate-800">+{formatCurrency(selectedBill.labour_details.loading!.total)}</span>
                        </div>
                      )}
                      {Boolean(selectedBill.labour_details.unloading?.total) && (
                        <div className="flex justify-between">
                          <span>Labour Unloading ({selectedBill.labour_details.unloading!.qty} × {formatCurrency(selectedBill.labour_details.unloading!.rate)}):</span>
                          <span className="font-semibold text-slate-800">+{formatCurrency(selectedBill.labour_details.unloading!.total)}</span>
                        </div>
                      )}
                      {Boolean(selectedBill.labour_details.extra_load?.total) && (
                        <div className="flex justify-between">
                          <span>Labour Extra Load ({selectedBill.labour_details.extra_load!.qty} × {formatCurrency(selectedBill.labour_details.extra_load!.rate)}):</span>
                          <span className="font-semibold text-slate-800">+{formatCurrency(selectedBill.labour_details.extra_load!.total)}</span>
                        </div>
                      )}
                    </>
                  ) : (
                    Boolean(selectedBill.labour_amount) && (
                      <div className="flex justify-between">
                        <span>Labour Charge:</span>
                        <span className="font-semibold text-slate-800">+{formatCurrency(selectedBill.labour_amount || 0)}</span>
                      </div>
                    )
                  )}
                  {Boolean(selectedBill.transport_amount) && (
                    <div className="flex justify-between">
                      <span>Transport Charge:</span>
                      <span className="font-semibold text-slate-800">+{formatCurrency(selectedBill.transport_amount || 0)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-slate-300 pt-2 flex justify-between text-sm font-bold text-slate-900 font-sans">
                <span>GRAND TOTAL:</span>
                <span className="text-blue-700">{formatCurrency(selectedBill.total_amount)}</span>
              </div>
            </div>
            </div>

            <div className="px-5 sm:px-6 pb-4 pt-3 border-t border-slate-200 bg-white flex flex-wrap justify-end gap-2 shrink-0 no-print">
              <button
                onClick={() => setSelectedBill(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold text-xs"
              >
                Close
              </button>
              {selectedBill.status !== "voided" && (
                <Link
                  href={`/sales/new?edit=${selectedBill.id}`}
                  className="flex items-center gap-1.5 px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-semibold text-xs transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Invoice</span>
                </Link>
              )}
              <button
                onClick={() => {
                  setDeleteError(null);
                  setBillToDelete(selectedBill);
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold text-xs transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Invoice</span>
              </button>
              <button
                onClick={handlePrintInvoice}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>Print Invoice</span>
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Delete Invoice Confirmation Modal */}
      {billToDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold text-slate-900">
                  Delete Invoice #{billToDelete.bill_number}?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  This will permanently remove invoice <strong>#{billToDelete.bill_number}</strong> for{" "}
                  <strong>{billToDelete.customer_name}</strong> ({formatCurrency(billToDelete.total_amount)}).
                  Customer ledger balance and inventory stock will automatically reconcile, and the deletion will be recorded in the audit log.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setBillToDelete(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
