"use client";

import { Bill, Customer } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { InvoiceFinancialSummary } from "./invoiceHelpers";

interface InvoiceCustomerDetailsProps {
  bill: Bill;
  customer?: Customer | null;
  summary: InvoiceFinancialSummary;
}

export default function InvoiceCustomerDetails({
  bill,
  customer,
  summary,
}: InvoiceCustomerDetailsProps) {
  const customerName = customer?.name || bill.customer_name;
  const customerAddress = customer?.address?.trim();
  const customerPhone = customer?.phone?.trim();
  const customerGstin = customer?.gstin?.trim();
  const customerCode = customer?.code?.trim();

  return (
    <section className="grid grid-cols-1 sm:grid-cols-12 gap-4 py-4 border-b border-slate-200 invoice-avoid-break">
      {/* Left: Bill To */}
      <div className="sm:col-span-7 space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
          Bill To
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-black text-[#14263D] uppercase tracking-tight leading-snug">
            {customerName}
          </h2>
          {customerCode && (
            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-600">
              {customerCode}
            </span>
          )}
        </div>

        {(customerAddress || customerPhone || customerGstin) && (
          <div className="text-xs text-slate-600 space-y-0.5 leading-snug pt-0.5">
            {customerAddress && <p className="break-words">{customerAddress}</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px]">
              {customerPhone && (
                <span>
                  <span className="text-slate-400">Phone:</span>{" "}
                  <span className="font-semibold text-slate-800">{customerPhone}</span>
                </span>
              )}
              {customerGstin && (
                <span>
                  <span className="text-slate-400">GSTIN:</span>{" "}
                  <span className="font-mono font-semibold text-slate-800 uppercase">
                    {customerGstin}
                  </span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right: Billing & Settlement Metadata */}
      <div className="sm:col-span-5 sm:border-l sm:border-slate-200 sm:pl-4 flex flex-col justify-center space-y-1.5 text-xs">
        <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
          Billing Summary
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <span className="text-slate-500">Payment Status</span>
          <span
            className={`font-bold text-right ${
              summary.paymentStatusTone === "paid"
                ? "text-[#059669]"
                : summary.paymentStatusTone === "partial"
                ? "text-amber-700"
                : "text-[#DC264B]"
            }`}
          >
            {summary.paymentStatusLabel}
          </span>

          {bill.due_date && (
            <>
              <span className="text-slate-500">Due Date</span>
              <span className="font-semibold text-slate-800 text-right tabular-nums">
                {formatDate(bill.due_date)}
              </span>
            </>
          )}

          <span className="text-slate-500">Currency</span>
          <span className="font-semibold text-slate-800 text-right">INR (₹)</span>
        </div>
      </div>
    </section>
  );
}
