"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";

export type OpeningBalanceType = "remaining" | "advance";

export function toSignedOpeningBalance(
  amountStr: string,
  balanceType: OpeningBalanceType
): number {
  const num = Math.abs(parseFloat(amountStr) || 0);
  if (!Number.isFinite(num) || num === 0) return 0;
  return balanceType === "advance" ? -num : num;
}

export function splitSignedOpeningBalance(openingBalance?: number): {
  balanceType: OpeningBalanceType;
  amount: string;
} {
  const val = Number(openingBalance) || 0;
  return {
    balanceType: val < 0 ? "advance" : "remaining",
    amount: String(Math.abs(val)),
  };
}

interface OpeningBalanceFieldProps {
  balanceType: OpeningBalanceType;
  onBalanceTypeChange: (type: OpeningBalanceType) => void;
  amount: string;
  onAmountChange: (value: string) => void;
  label?: string;
  inputId?: string;
  compact?: boolean;
}

export default function OpeningBalanceField({
  balanceType,
  onBalanceTypeChange,
  amount,
  onAmountChange,
  label = "Opening Balance (₹)",
  inputId = "customer-opening-balance",
  compact = false,
}: OpeningBalanceFieldProps) {
  const numericAmount = Math.abs(parseFloat(amount) || 0);
  const isAdvance = balanceType === "advance";

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className={`block font-bold text-slate-700 ${compact ? "text-xs" : "text-xs"}`}
      >
        {label}
      </label>

      {/* Two-Type Selector: Remaining Balance (Due) vs Advance Paid (Credit) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onBalanceTypeChange("remaining")}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all ${
            !isAdvance
              ? "bg-rose-50 border-rose-300 text-rose-800 shadow-2xs ring-1 ring-rose-200"
              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ArrowUpRight className={`w-3.5 h-3.5 shrink-0 ${!isAdvance ? "text-rose-600" : "text-slate-400"}`} />
          <span className="truncate">Remaining Balance</span>
        </button>

        <button
          type="button"
          onClick={() => onBalanceTypeChange("advance")}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all ${
            isAdvance
              ? "bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs ring-1 ring-emerald-200"
              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ArrowDownLeft className={`w-3.5 h-3.5 shrink-0 ${isAdvance ? "text-emerald-600" : "text-slate-400"}`} />
          <span className="truncate">Advance Paid</span>
        </button>
      </div>

      {/* Positive Amount Input */}
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">
          ₹
        </span>
        <input
          id={inputId}
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw.startsWith("-")) {
              onBalanceTypeChange("advance");
              onAmountChange(raw.slice(1));
            } else {
              onAmountChange(raw);
            }
          }}
          placeholder="0.00"
          className={`w-full pl-8 pr-20 ${compact ? "py-2 text-xs" : "py-2.5 text-sm"} rounded-xl border bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 ${
            isAdvance
              ? "border-emerald-200 focus:ring-emerald-500/20 focus:border-emerald-500"
              : "border-slate-200 focus:ring-blue-500/20 focus:border-blue-500"
          }`}
        />
        <span
          className={`absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide pointer-events-none ${
            numericAmount === 0
              ? "bg-slate-100 text-slate-500"
              : isAdvance
              ? "bg-emerald-100 text-emerald-800"
              : "bg-rose-100 text-rose-800"
          }`}
        >
          {numericAmount === 0 ? "Nil" : isAdvance ? "Advance Cr" : "Due Dr"}
        </span>
      </div>

      <p className={`text-[11px] leading-snug ${isAdvance && numericAmount > 0 ? "text-emerald-700 font-medium" : "text-slate-400"}`}>
        {isAdvance
          ? "Customer paid this amount in advance (Credit / Cr). Automatically adjusts against future bills."
          : "Customer's previous remaining due before new bills (Receivable / Dr). Leave 0 for fresh account."}
      </p>
    </div>
  );
}
