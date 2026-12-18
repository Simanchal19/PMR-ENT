"use client";

import { Bill, BusinessBankAccount, BusinessProfile } from "@/lib/types";
import { formatIndianNumberInWords, InvoiceFinancialSummary } from "./invoiceHelpers";

interface InvoiceAdditionalDetailsProps {
  bill: Bill;
  businessProfile: BusinessProfile;
  bankAccount?: BusinessBankAccount | null;
  summary: InvoiceFinancialSummary;
}

export default function InvoiceAdditionalDetails({
  bill,
  businessProfile,
  bankAccount,
  summary,
}: InvoiceAdditionalDetailsProps) {
  const hasNotes = Boolean(bill.notes && bill.notes.trim());
  const hasBank = Boolean(bankAccount);

  return (
    <footer className="mt-5 pt-4 border-t border-slate-200 space-y-4 text-xs invoice-avoid-break">
      {/* Amount in Words */}
      <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 print:bg-white">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Amount Chargeable (in Words)
        </div>
        <div className="font-bold text-[#14263D] mt-0.5 leading-snug">
          {formatIndianNumberInWords(summary.grandTotal)}
        </div>
      </div>

      {/* Notes & Bank Details (only render present blocks) */}
      {(hasNotes || hasBank) && (
        <div
          className={`grid grid-cols-1 ${
            hasNotes && hasBank ? "sm:grid-cols-2" : ""
          } gap-4`}
        >
          {hasNotes && (
            <div className="rounded-lg border border-slate-200 p-3 space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Notes / Remarks
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed break-words whitespace-pre-line">
                {bill.notes!.trim()}
              </p>
            </div>
          )}

          {hasBank && bankAccount && (
            <div className="rounded-lg border border-slate-200 p-3 space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Company Bank Details
              </div>
              <div className="text-[11px] text-slate-700 space-y-0.5">
                <div className="font-bold text-[#14263D]">
                  {bankAccount.bank_name} — {bankAccount.account_display_name}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>
                    A/C: <strong className="font-mono">{bankAccount.account_number_masked}</strong>
                  </span>
                  {bankAccount.ifsc_code && (
                    <span>
                      IFSC: <strong className="font-mono">{bankAccount.ifsc_code}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Terms & Dual Signature Row */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 pt-2 items-end">
        <div className="sm:col-span-6 space-y-1 text-[10px] text-slate-500 leading-relaxed">
          <div className="font-extrabold uppercase tracking-wider text-slate-600">
            Terms &amp; Declaration
          </div>
          <p>1. Goods once sold will be returned only against approved credit note.</p>
          <p>2. Please check quantity, brand, and weight before vehicle dispatch.</p>
          <p>3. Subject to local jurisdiction. E.&amp;O.E.</p>
        </div>

        <div className="sm:col-span-6 grid grid-cols-2 gap-4 pt-6 sm:pt-0 text-center">
          <div>
            <div className="h-10 border-b border-slate-300" />
            <div className="pt-1.5 text-[10px] font-semibold text-slate-600">
              Customer Signature
            </div>
          </div>
          <div>
            <div className="h-10 border-b border-slate-300" />
            <div className="pt-1.5 text-[10px] font-bold text-[#14263D] truncate">
              For {businessProfile.name}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
