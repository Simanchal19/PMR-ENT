"use client";

import Link from "next/link";
import {
  CheckCircle2,
  CreditCard,
  Edit2,
  ExternalLink,
  MessageCircle,
  Printer,
  Receipt,
  Truck,
  X,
} from "lucide-react";
import {
  Bill,
  BusinessProfile,
  Payment,
  PurchaseBill,
  SupplierPayment,
} from "@/lib/types";
import { formatCurrency, formatDate, getCategoryConfig } from "@/lib/utils";

export type QuickSearchSelectedBill =
  | { kind: "sale"; bill: Bill }
  | { kind: "purchase"; bill: PurchaseBill };

interface QuickBillDetailModalProps {
  selected: QuickSearchSelectedBill;
  businessProfile: BusinessProfile;
  payments: Payment[];
  supplierPayments: SupplierPayment[];
  onClose: () => void;
}

const PAYMENT_STATUS_STYLE: Record<string, { label: string; badge: string }> = {
  paid: { label: "Paid", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  partially_paid: { label: "Partial", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  unpaid: { label: "Unpaid / Credit", badge: "bg-rose-50 text-rose-700 border-rose-200" },
};

export default function QuickBillDetailModal({
  selected,
  businessProfile,
  payments,
  supplierPayments,
  onClose,
}: QuickBillDetailModalProps) {
  const isSale = selected.kind === "sale";
  const bill = selected.bill;
  const catCfg = getCategoryConfig(bill.bill_category);
  const statusMeta = PAYMENT_STATUS_STYLE[bill.payment_status] || PAYMENT_STATUS_STYLE.unpaid;

  const billNumber = isSale
    ? (bill as Bill).bill_number
    : (bill as PurchaseBill).purchase_number;
  const billDate = isSale
    ? (bill as Bill).bill_date
    : (bill as PurchaseBill).purchase_date;
  const partyName = isSale
    ? (bill as Bill).customer_name
    : (bill as PurchaseBill).supplier_name;

  // Filter out duplicate SERVICE lines that are already shown in charge breakdown for sales bills
  const rawItems = bill.items || [];
  const filteredGoods = rawItems.filter(
    (it) =>
      it.unit !== "SERVICE" &&
      !(it.item_name || "").toLowerCase().includes("labour") &&
      !(it.item_name || "").toLowerCase().includes("staff & stock") &&
      !(it.item_name || "").toLowerCase().includes("transport")
  );
  const displayItems = filteredGoods.length > 0 ? filteredGoods : rawItems;

  // Payment history linked to this specific bill via allocations
  const paymentHistory: {
    id: string;
    receiptNumber: string;
    date: string | null | undefined;
    mode: string;
    amount: number;
  }[] = [];

  if (isSale) {
    const saleBill = bill as Bill;
    payments
      .filter((p) => p.status !== "voided")
      .forEach((p) => {
        (p.allocations || []).forEach((alloc) => {
          if (alloc.bill_id === saleBill.id || alloc.bill_number === saleBill.bill_number) {
            paymentHistory.push({
              id: alloc.id,
              receiptNumber: p.receipt_number,
              date: p.payment_date,
              mode: p.payment_mode,
              amount: alloc.allocated_amount,
            });
          }
        });
      });
  } else {
    const pBill = bill as PurchaseBill;
    supplierPayments
      .filter((sp) => sp.status !== "voided")
      .forEach((sp) => {
        (sp.allocations || []).forEach((alloc) => {
          if (alloc.purchase_bill_id === pBill.id || alloc.purchase_number === pBill.purchase_number) {
            paymentHistory.push({
              id: alloc.id,
              receiptNumber: sp.voucher_number,
              date: sp.payment_date,
              mode: sp.payment_mode,
              amount: alloc.allocated_amount,
            });
          }
        });
      });
  }

  const totalPaidForBill = paymentHistory.reduce((s, h) => s + h.amount, 0);
  const remainingDue = Math.max(0, (bill.total_amount || 0) - totalPaidForBill);

  const handlePrint = () => {
    document.body.classList.add("printing-invoice");
    const cleanup = () => document.body.classList.remove("printing-invoice");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  };

  const handleShareWhatsApp = () => {
    const itemLines = displayItems
      .slice(0, 6)
      .map(
        (it, idx) =>
          `${idx + 1}. ${it.item_name}${it.brand ? ` (${it.brand})` : ""} — ${it.quantity} ${it.unit} × ${formatCurrency(it.unit_price)} = ${formatCurrency(it.total_amount)}`
      )
      .join("\n");
    const extraNotice =
      displayItems.length > 6 ? `\n...and ${displayItems.length - 6} more item(s)` : "";

    const message = [
      `*${businessProfile.name}*`,
      isSale ? `Tax Invoice: *${billNumber}*` : `Purchase Voucher: *${billNumber}*`,
      `Date: ${formatDate(billDate)}`,
      `${isSale ? "Customer" : "Supplier"}: *${partyName}*`,
      ``,
      itemLines + extraNotice,
      ``,
      `Grand Total: *${formatCurrency(bill.total_amount)}*`,
      `Status: *${statusMeta.label}*${totalPaidForBill > 0 ? ` (Paid: ${formatCurrency(totalPaidForBill)}, Due: ${formatCurrency(remainingDue)})` : ""}`,
    ].join("\n");

    const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const saleBill = isSale ? (bill as Bill) : null;
  const purchaseBill = !isSale ? (bill as PurchaseBill) : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:border-0 print:overflow-visible print:block">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 pb-3 border-b border-slate-200 shrink-0 no-print">
          <div className="flex items-center gap-2 min-w-0">
            {isSale ? (
              <Receipt className="w-5 h-5 text-blue-600 shrink-0" />
            ) : (
              <Truck className="w-5 h-5 text-indigo-600 shrink-0" />
            )}
            <h3 className="font-bold text-slate-900 text-base truncate">
              {isSale ? "Sales Invoice Details" : "Purchase Bill Details"} · {billNumber}
            </h3>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusMeta.badge}`}>
              {statusMeta.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bill details"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Document Body */}
        <div className="px-5 sm:px-6 py-4 overflow-y-auto flex-1 min-h-0 space-y-4 print:p-0 print:overflow-visible">
          <div
            id="printable-invoice-doc"
            className="p-4 sm:p-5 border border-slate-200 rounded-xl bg-slate-50/50 space-y-4 text-xs print:border-0 print:rounded-none print:bg-white print:p-6"
          >
            {/* Letterhead */}
            <div className="text-center border-b border-dashed border-slate-300 pb-3">
              <div className="font-black text-base text-slate-900 uppercase">
                {businessProfile.name}
              </div>
              <div className="text-slate-500 text-[11px]">
                {businessProfile.address} • GSTIN: {businessProfile.gstin}
              </div>
              <div className="text-slate-500 text-[11px]">Ph: {businessProfile.phone}</div>
            </div>

            {/* Meta Grid */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400 font-semibold">
                  {isSale ? "INVOICE NO:" : "VOUCHER NO:"}
                </span>
                <strong className="font-mono text-slate-900 font-bold">{billNumber}</strong>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${catCfg.badgeClass}`}>
                  {catCfg.prefix} · {catCfg.shortLabel}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold">DATE:</span>{" "}
                <strong className="text-slate-900 font-bold">{formatDate(billDate)}</strong>
              </div>
            </div>

            {purchaseBill?.supplier_invoice_number && (
              <div className="text-[11px] text-slate-600">
                Supplier Chalan / Invoice No:{" "}
                <strong className="font-mono text-slate-900">{purchaseBill.supplier_invoice_number}</strong>
                {purchaseBill.vehicle_number ? ` • Vehicle: ${purchaseBill.vehicle_number}` : ""}
              </div>
            )}

            {/* Party Box */}
            <div className="border-t border-b border-slate-200 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  {isSale ? "Customer / Party" : "Supplier / Vendor"}
                </span>
                <div className="font-bold text-slate-900 text-sm uppercase">{partyName}</div>
              </div>
              {isSale && saleBill?.customer_id && (
                <Link
                  href={`/customers?ledger=${saleBill.customer_id}`}
                  className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] border border-blue-200/80 transition-colors"
                >
                  <span>View Customer Ledger</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>

            {/* Item Breakdown */}
            <table className="w-full text-left font-mono">
              <thead className="border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                <tr>
                  <th className="py-1.5">Description</th>
                  <th className="py-1.5">Brand</th>
                  <th className="py-1.5 text-center">Qty</th>
                  <th className="py-1.5 text-right">Rate</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayItems.map((item, i) => (
                  <tr key={item.id || i}>
                    <td className="py-1.5 font-sans text-slate-900 font-medium">{item.item_name}</td>
                    <td className="py-1.5 font-sans text-slate-600">
                      {item.brand ||
                        (item.item_category === "cement" && item.unit !== "SERVICE"
                          ? item.item_name.replace(/\s*Cement$/i, "")
                          : "-")}
                    </td>
                    <td className="py-1.5 text-center whitespace-nowrap">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-1.5 text-right font-sans whitespace-nowrap">
                      {formatCurrency(item.unit_price, false)}
                    </td>
                    <td className="py-1.5 text-right font-sans font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.total_amount, false)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Subtotal, Charges & GST Split */}
            <div className="border-t border-slate-200/90 pt-2.5 space-y-1 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Goods Subtotal:</span>
                <span className="font-mono font-semibold text-slate-800">
                  {formatCurrency(
                    bill.subtotal ||
                      (bill.total_amount -
                        (saleBill?.labour_amount || 0) -
                        (saleBill?.transport_amount || 0) -
                        (purchaseBill?.freight_amount || 0) -
                        (bill.tax_amount || 0))
                  )}
                </span>
              </div>

              {saleBill?.labour_details ? (
                <>
                  {Boolean(saleBill.labour_details.loading?.total) && (
                    <div className="flex justify-between">
                      <span>
                        Labour Loading ({saleBill.labour_details.loading!.qty} ×{" "}
                        {formatCurrency(saleBill.labour_details.loading!.rate)}):
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency(saleBill.labour_details.loading!.total)}
                      </span>
                    </div>
                  )}
                  {Boolean(saleBill.labour_details.unloading?.total) && (
                    <div className="flex justify-between">
                      <span>
                        Labour Unloading ({saleBill.labour_details.unloading!.qty} ×{" "}
                        {formatCurrency(saleBill.labour_details.unloading!.rate)}):
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency(saleBill.labour_details.unloading!.total)}
                      </span>
                    </div>
                  )}
                  {Boolean(saleBill.labour_details.extra_load?.total) && (
                    <div className="flex justify-between">
                      <span>
                        Labour Extra Load ({saleBill.labour_details.extra_load!.qty} ×{" "}
                        {formatCurrency(saleBill.labour_details.extra_load!.rate)}):
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency(saleBill.labour_details.extra_load!.total)}
                      </span>
                    </div>
                  )}
                  {Boolean(saleBill.labour_details.staff_stock?.total) && (
                    <div className="flex justify-between">
                      <span>
                        Staff &amp; Stock Charges ({saleBill.labour_details.staff_stock!.qty} ×{" "}
                        {formatCurrency(saleBill.labour_details.staff_stock!.rate)}):
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency(saleBill.labour_details.staff_stock!.total)}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                Boolean(saleBill?.labour_amount) && (
                  <div className="flex justify-between">
                    <span>Labour Charge:</span>
                    <span className="font-mono font-semibold text-slate-800">
                      +{formatCurrency(saleBill?.labour_amount || 0)}
                    </span>
                  </div>
                )
              )}

              {Boolean(saleBill?.transport_amount) && (
                <div className="flex justify-between">
                  <span>Transport Charge:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    +{formatCurrency(saleBill?.transport_amount || 0)}
                  </span>
                </div>
              )}

              {Boolean(purchaseBill?.freight_amount) && (
                <div className="flex justify-between">
                  <span>Freight / Transport Charge:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    +{formatCurrency(purchaseBill?.freight_amount || 0)}
                  </span>
                </div>
              )}

              {/* GST Split */}
              {purchaseBill && (purchaseBill.tax_amount > 0 || purchaseBill.gst_rate) ? (
                purchaseBill.tax_type === "inter_state" ? (
                  <div className="flex justify-between">
                    <span>IGST ({purchaseBill.igst_rate || purchaseBill.gst_rate || 0}%):</span>
                    <span className="font-mono font-semibold text-slate-800">
                      +{formatCurrency(purchaseBill.igst_amount ?? purchaseBill.tax_amount)}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>CGST ({purchaseBill.cgst_rate ?? (purchaseBill.gst_rate || 0) / 2}%):</span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency(purchaseBill.cgst_amount ?? purchaseBill.tax_amount / 2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST ({purchaseBill.sgst_rate ?? (purchaseBill.gst_rate || 0) / 2}%):</span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency(purchaseBill.sgst_amount ?? purchaseBill.tax_amount / 2)}
                      </span>
                    </div>
                  </>
                )
              ) : (
                Boolean(bill.tax_amount) && (
                  <>
                    <div className="flex justify-between">
                      <span>CGST (50% of GST):</span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency((bill.tax_amount || 0) / 2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST (50% of GST):</span>
                      <span className="font-mono font-semibold text-slate-800">
                        +{formatCurrency((bill.tax_amount || 0) / 2)}
                      </span>
                    </div>
                  </>
                )
              )}

              {Boolean(saleBill?.discount_amount || saleBill?.total_dynamic_discount) && (
                <div className="flex justify-between text-emerald-700">
                  <span>Dynamic Discount:</span>
                  <span className="font-mono font-semibold">
                    -{formatCurrency(saleBill?.total_dynamic_discount ?? saleBill?.discount_amount ?? 0)}
                  </span>
                </div>
              )}
              {Boolean(saleBill?.round_off_amount) && (
                <div className="flex justify-between text-slate-500">
                  <span>Round Off Amount:</span>
                  <span className="font-mono font-semibold">
                    {(saleBill?.round_off_amount || 0) > 0 ? "+" : ""}
                    {formatCurrency(saleBill?.round_off_amount || 0)}
                  </span>
                </div>
              )}
            </div>

            <div className="border-t border-slate-300 pt-2.5 flex justify-between text-sm font-black text-slate-900">
              <span>GRAND TOTAL:</span>
              <span className="font-mono text-blue-700">{formatCurrency(bill.total_amount)}</span>
            </div>
          </div>

          {/* Payment History Section (Screen reference) */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 no-print">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                <span>Allocated Payment History</span>
              </div>
              <div className="text-[11px] font-mono">
                <span className="text-emerald-700 font-bold">Paid: {formatCurrency(totalPaidForBill)}</span>
                <span className="text-slate-300 mx-1.5">|</span>
                <span className={remainingDue > 0 ? "text-rose-600 font-bold" : "text-slate-500 font-semibold"}>
                  Due: {formatCurrency(remainingDue)}
                </span>
              </div>
            </div>

            {paymentHistory.length === 0 ? (
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                {bill.payment_status === "paid" ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Marked as Paid (no split allocation entries recorded).</span>
                  </>
                ) : (
                  <span>No direct payment allocations recorded for this bill yet.</span>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-[11px]">
                {paymentHistory.map((h) => (
                  <div key={h.id} className="py-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{h.receiptNumber}</span>
                      <span className="text-slate-400">{formatDate(h.date)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[10px]">
                        {h.mode}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-emerald-700">
                      {formatCurrency(h.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
          <div className="flex items-center gap-2">
            {isSale && saleBill && saleBill.status !== "voided" ? (
              <Link
                href={`/sales/new?edit=${saleBill.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-semibold text-xs transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Invoice</span>
              </Link>
            ) : (
              <Link
                href="/purchases?tab=bills"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg font-semibold text-xs transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Purchases</span>
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 border border-slate-200 bg-white rounded-lg text-slate-600 hover:bg-slate-50 font-semibold text-xs"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs shadow-2xs transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Share on WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs shadow-sm transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
