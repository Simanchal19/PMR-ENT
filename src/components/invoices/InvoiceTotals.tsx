"use client";

import { formatCurrency } from "@/lib/utils";
import { InvoiceFinancialSummary } from "./invoiceHelpers";

interface InvoiceTotalsProps {
  summary: InvoiceFinancialSummary;
}

export default function InvoiceTotals({ summary }: InvoiceTotalsProps) {
  const hasAnyAddOns =
    summary.discountAmount > 0 ||
    summary.labourTotal > 0 ||
    summary.staffStockAmount > 0 ||
    summary.transportAmount > 0 ||
    summary.hasGst ||
    summary.roundOff !== 0;

  return (
    <section className="pt-3 flex justify-end invoice-avoid-break">
      <div className="w-full sm:w-[360px] space-y-2 text-xs">
        <div className="space-y-1.5 px-1">
          <div className="flex items-center justify-between text-slate-600">
            <span>Goods Subtotal (All Categories)</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(summary.goodsSubtotal)}
            </span>
          </div>

          {summary.labourLoading && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                Labour Loading ({summary.labourLoading.qty} ×{" "}
                {formatCurrency(summary.labourLoading.rate)})
              </span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                +{formatCurrency(summary.labourLoading.total)}
              </span>
            </div>
          )}

          {summary.labourUnloading && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                Labour Unloading ({summary.labourUnloading.qty} ×{" "}
                {formatCurrency(summary.labourUnloading.rate)})
              </span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                +{formatCurrency(summary.labourUnloading.total)}
              </span>
            </div>
          )}

          {summary.labourExtraLoad && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                Labour Extra Load ({summary.labourExtraLoad.qty} ×{" "}
                {formatCurrency(summary.labourExtraLoad.rate)})
              </span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                +{formatCurrency(summary.labourExtraLoad.total)}
              </span>
            </div>
          )}

          {summary.labourStaffStock && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                Staff &amp; Stock Charges ({summary.labourStaffStock.qty} ×{" "}
                {formatCurrency(summary.labourStaffStock.rate)})
              </span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                +{formatCurrency(summary.labourStaffStock.total)}
              </span>
            </div>
          )}

          {!summary.labourLoading &&
            !summary.labourUnloading &&
            !summary.labourExtraLoad &&
            summary.labourTotal > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Labour Charges</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  +{formatCurrency(summary.labourTotal)}
                </span>
              </div>
            )}

          {!summary.labourStaffStock && summary.staffStockAmount > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Staff &amp; Stock Charges</span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                +{formatCurrency(summary.staffStockAmount)}
              </span>
            </div>
          )}

          {summary.transportAmount > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Transport Charges</span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                +{formatCurrency(summary.transportAmount)}
              </span>
            </div>
          )}

          {(summary.discountAmount > 0 || summary.roundOff !== 0) && (
            <div className="flex items-center justify-between text-slate-700 font-semibold pt-1 border-t border-slate-200/70">
              <span>Sum of All 9 Categories</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(summary.categoriesSubtotal)}
              </span>
            </div>
          )}

          {summary.appliedDiscounts.length > 0 ? (
            <div className="space-y-1 pt-0.5">
              {summary.appliedDiscounts.map((disc) => (
                <div key={disc.id} className="flex items-center justify-between text-emerald-700 text-[11px]">
                  <span>
                    {disc.label}{" "}
                    <span className="text-slate-400">
                      ({disc.type === "percent" ? `${disc.value}%` : disc.type === "target" ? `Target ${formatCurrency(disc.value)}` : "Flat"} · Left {formatCurrency(disc.remaining_after)})
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{formatCurrency(disc.applied_amount)}
                  </span>
                </div>
              ))}
              {summary.appliedDiscounts.length > 1 && (
                <div className="flex items-center justify-between text-emerald-800 font-semibold">
                  <span>Total Dynamic Discount</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(summary.discountAmount)}
                  </span>
                </div>
              )}
            </div>
          ) : (
            summary.discountAmount > 0 && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono font-semibold tabular-nums">
                  -{formatCurrency(summary.discountAmount)}
                </span>
              </div>
            )
          )}

          {(summary.discountAmount > 0 || summary.roundOff !== 0) && (
            <div className="flex items-center justify-between text-slate-700 font-semibold pt-1 border-t border-slate-200/70">
              <span>Grand Total (Before Round Off)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(summary.grandTotalBeforeRoundOff)}
              </span>
            </div>
          )}

          {summary.hasGst && (
            <>
              {hasAnyAddOns && (
                <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-200/70">
                  <span>Taxable Amount</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {formatCurrency(summary.taxableAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600">
                <span>CGST (50%)</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  +{formatCurrency(summary.taxAmount / 2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>SGST (50%)</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  +{formatCurrency(summary.taxAmount / 2)}
                </span>
              </div>
            </>
          )}

          {summary.roundOff !== 0 && (
            <div className="flex items-center justify-between text-slate-500">
              <span>Round Off</span>
              <span className="font-mono tabular-nums">
                {summary.roundOff > 0 ? "+" : ""}
                {formatCurrency(summary.roundOff)}
              </span>
            </div>
          )}
        </div>

        {/* Highlighted Grand Total */}
        <div className="rounded-xl bg-[#14263D] text-white px-4 py-3 flex items-center justify-between shadow-xs print:bg-slate-100 print:text-[#14263D] print:border-2 print:border-[#14263D]">
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Final Payable Total
          </span>
          <span className="text-lg font-black font-mono tabular-nums tracking-tight">
            {formatCurrency(summary.grandTotal)}
          </span>
        </div>

        {/* Settlement Breakdown: Paid / Returns / Balance Due */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 space-y-1 text-[11px] print:bg-white">
          <div className="flex items-center justify-between text-slate-600">
            <span>Amount Paid</span>
            <span className="font-mono font-bold text-[#059669] tabular-nums">
              {formatCurrency(summary.amountPaid)}
            </span>
          </div>

          {summary.returnsCredit > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Sales Returns Adjusted</span>
              <span className="font-mono font-bold text-purple-700 tabular-nums">
                -{formatCurrency(summary.returnsCredit)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-slate-200 font-bold">
            <span className="text-slate-700">Balance Due</span>
            <span
              className={`font-mono tabular-nums ${
                summary.balanceDue <= 0.005 ? "text-[#059669]" : "text-[#DC264B]"
              }`}
            >
              {formatCurrency(summary.balanceDue)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
