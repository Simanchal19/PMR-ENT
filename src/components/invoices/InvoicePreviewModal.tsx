"use client";

import { useEffect } from "react";
import { Receipt, X } from "lucide-react";
import {
  Bill,
  BusinessBankAccount,
  BusinessProfile,
  Customer,
} from "@/lib/types";
import type { BillSettlementInfo } from "@/lib/storage";
import InvoicePrintLayout from "./InvoicePrintLayout";
import InvoiceActionFooter from "./InvoiceActionFooter";

interface InvoicePreviewModalProps {
  bill: Bill;
  businessProfile: BusinessProfile;
  customer?: Customer | null;
  settlement?: BillSettlementInfo;
  bankAccount?: BusinessBankAccount | null;
  onClose: () => void;
  onDelete: (bill: Bill) => void;
  onPrint: () => void;
}

export default function InvoicePreviewModal({
  bill,
  businessProfile,
  customer,
  settlement,
  bankAccount,
  onClose,
  onDelete,
  onPrint,
}: InvoicePreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-0 md:p-4 lg:p-6 invoice-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-preview-modal-title"
    >
      <div className="bg-white w-full h-[100dvh] md:h-auto md:max-w-[1040px] md:max-h-[92vh] md:rounded-[16px] flex flex-col shadow-2xl border-0 md:border md:border-[#E5EAF0] overflow-hidden invoice-modal-shell">
        {/* Fixed Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-[#E5EAF0] bg-white shrink-0 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#14263D]/10 text-[#14263D] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  id="invoice-preview-modal-title"
                  className="font-bold text-[#14263D] text-sm sm:text-base truncate"
                >
                  Tax Invoice / Bill Preview
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-[#E5EAF0] font-mono text-[11px] font-bold text-[#14263D] shrink-0">
                  {bill.bill_number}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice preview"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#14263D] hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Centered Invoice Paper Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-[#F5F7FA] p-3 sm:p-6 lg:p-8 invoice-modal-scroll">
          <InvoicePrintLayout
            bill={bill}
            businessProfile={businessProfile}
            customer={customer}
            settlement={settlement}
            bankAccount={bankAccount}
          />
        </div>

        {/* Sticky Modal Footer */}
        <InvoiceActionFooter
          bill={bill}
          onClose={onClose}
          onDelete={onDelete}
          onPrint={onPrint}
        />
      </div>
    </div>
  );
}
