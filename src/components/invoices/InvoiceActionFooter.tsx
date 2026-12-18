"use client";

import Link from "next/link";
import { Edit2, Printer, Trash2 } from "lucide-react";
import { Bill } from "@/lib/types";

interface InvoiceActionFooterProps {
  bill: Bill;
  onClose: () => void;
  onDelete: (bill: Bill) => void;
  onPrint: () => void;
}

export default function InvoiceActionFooter({
  bill,
  onClose,
  onDelete,
  onPrint,
}: InvoiceActionFooterProps) {
  return (
    <div className="px-4 sm:px-6 py-3.5 border-t border-[#E5EAF0] bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0 no-print">
      <button
        type="button"
        onClick={onClose}
        className="h-10 px-4 border border-[#E5EAF0] rounded-xl text-slate-600 hover:text-[#14263D] hover:bg-slate-50 font-semibold text-xs transition-colors"
      >
        Close
      </button>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {bill.status !== "voided" && (
          <Link
            href={`/sales/new?edit=${bill.id}`}
            className="h-10 inline-flex items-center gap-1.5 px-4 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl font-semibold text-xs transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit Invoice</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => onDelete(bill)}
          className="h-10 inline-flex items-center gap-1.5 px-4 bg-rose-50 hover:bg-rose-100 text-[#DC264B] border border-rose-200 rounded-xl font-semibold text-xs transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Invoice</span>
        </button>

        <button
          type="button"
          onClick={onPrint}
          className="h-10 inline-flex items-center gap-1.5 px-5 bg-[#14263D] hover:bg-[#102238] text-white rounded-xl font-bold text-xs shadow-sm transition-colors"
        >
          <Printer className="w-4 h-4" />
          <span>Print Invoice</span>
        </button>
      </div>
    </div>
  );
}
