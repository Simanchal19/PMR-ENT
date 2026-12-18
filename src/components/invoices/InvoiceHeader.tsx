"use client";

import { Bill, BusinessProfile } from "@/lib/types";
import { formatDate, getCategoryConfig } from "@/lib/utils";
import { InvoiceFinancialSummary } from "./invoiceHelpers";

interface InvoiceHeaderProps {
  bill: Bill;
  businessProfile: BusinessProfile;
  summary: InvoiceFinancialSummary;
}

export default function InvoiceHeader({
  bill,
  businessProfile,
  summary,
}: InvoiceHeaderProps) {
  const categoryCfg = getCategoryConfig(bill.bill_category);

  const statusPillClass =
    summary.paymentStatusTone === "paid"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : summary.paymentStatusTone === "partial"
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : "bg-rose-50 text-rose-700 border-rose-200";

  return (
    <header className="pb-5 border-b-2 border-[#14263D] print:pb-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        {/* Left: Company Branding & Tax Info */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#14263D] text-white font-black text-base flex items-center justify-center tracking-wider shrink-0 shadow-xs">
            {businessProfile.shortName || "SSS"}
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="text-lg sm:text-xl font-black text-[#14263D] tracking-tight uppercase leading-tight">
              {businessProfile.name}
            </h1>
            {businessProfile.tagline && (
              <p className="text-[11px] font-semibold text-blue-900/80 uppercase tracking-wide">
                {businessProfile.tagline}
              </p>
            )}
            <div className="text-xs text-slate-600 space-y-0.5 pt-0.5 leading-snug">
              {businessProfile.address && (
                <p className="break-words">{businessProfile.address}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                {businessProfile.gstin && (
                  <span>
                    <span className="text-slate-400 font-medium">GSTIN:</span>{" "}
                    <span className="font-mono font-semibold text-slate-800">
                      {businessProfile.gstin}
                    </span>
                  </span>
                )}
                {businessProfile.phone && (
                  <span>
                    <span className="text-slate-400 font-medium">Phone:</span>{" "}
                    <span className="font-semibold text-slate-800">
                      {businessProfile.phone}
                    </span>
                  </span>
                )}
                {businessProfile.email && (
                  <span>
                    <span className="text-slate-400 font-medium">Email:</span>{" "}
                    <span className="text-slate-700">{businessProfile.email}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Invoice Title & Key Metadata */}
        <div className="sm:text-right shrink-0 space-y-2">
          <div className="inline-flex sm:flex sm:justify-end items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-1 rounded-md bg-[#14263D] text-white">
              {summary.hasGst ? "Tax Invoice" : "Tax Invoice / Bill"}
            </span>
            <span
              className={`text-[10px] font-bold px-2.5 py-1 rounded-md border no-print ${statusPillClass}`}
            >
              {summary.paymentStatusLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1 text-xs pt-0.5">
            <div className="sm:flex sm:items-center sm:justify-end sm:gap-2">
              <span className="text-slate-400 text-[11px] font-medium block sm:inline">
                Invoice No:
              </span>
              <span className="font-mono font-black text-sm text-[#14263D] tracking-tight">
                {bill.bill_number}
              </span>
            </div>
            <div className="sm:flex sm:items-center sm:justify-end sm:gap-2">
              <span className="text-slate-400 text-[11px] font-medium block sm:inline">
                Invoice Date:
              </span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {formatDate(bill.bill_date)}
              </span>
            </div>
            <div className="sm:flex sm:items-center sm:justify-end sm:gap-2 col-span-2 sm:col-span-1">
              <span className="text-slate-400 text-[11px] font-medium">Category:</span>{" "}
              <span className="font-semibold text-slate-700">{categoryCfg.shortLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
