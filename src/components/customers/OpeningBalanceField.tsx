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
    <div
      className={
        compact
          ? "space-y-2"
          : "p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="block text-xs font-bold text-slate-700"
        >
          {label}
        </label>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${
            numericAmount === 0
              ? "bg-slate-200/70 text-slate-600"
              : isAdvance
              ? "bg-emerald-100 text-emerald-800"
              : "bg-rose-100 text-rose-800"
          }`}
        >
          {numericAmount === 0
            ? "Nil Balance"
            : isAdvance
            ? "Advance Paid (Cr)"
            : "Remaining Due (Dr)"}
        </span>
      </div>

      {/* Controls: 2-type selector + amount input aligned cleanly on one row on desktop (non-compact) */}
      <div
        className={
          compact
            ? "space-y-2"
            : "grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch"
        }
      >
        <div
          className={`grid grid-cols-2 gap-2 ${compact ? "" : "md:col-span-7"}`}
        >
          <button
            type="button"
            onClick={() => onBalanceTypeChange("remaining")}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
              !isAdvance
                ? "bg-rose-50 border-rose-300 text-rose-800 shadow-2xs ring-1 ring-rose-200"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ArrowUpRight
              className={`w-3.5 h-3.5 shrink-0 ${
                !isAdvance ? "text-rose-600" : "text-slate-400"
              }`}
            />
            <span>Remaining Balance</span>
          </button>

          <button
            type="button"
            onClick={() => onBalanceTypeChange("advance")}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
              isAdvance
                ? "bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs ring-1 ring-emerald-200"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ArrowDownLeft
              className={`w-3.5 h-3.5 shrink-0 ${
                isAdvance ? "text-emerald-600" : "text-slate-400"
              }`}
            />
            <span>Advance Paid</span>
          </button>
        </div>

        <div className={`relative ${compact ? "" : "md:col-span-5"}`}>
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
            className={`w-full h-full pl-8 pr-3 ${
              compact ? "py-2 text-xs" : "py-2.5 text-sm"
            } rounded-xl border bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 ${
              isAdvance
                ? "border-emerald-200 focus:ring-emerald-500/20 focus:border-emerald-500"
                : "border-slate-200 focus:ring-blue-500/20 focus:border-blue-500"
            }`}
          />
        </div>
      </div>

      <p
        className={`text-[11px] leading-snug ${
          isAdvance && numericAmount > 0
            ? "text-emerald-700 font-medium"
            : "text-slate-500"
        }`}
      >
        {isAdvance
          ? "Customer paid this amount in advance (Credit / Cr). Automatically adjusts against future bills."
          : "Customer's previous remaining due before new bills (Receivable / Dr). Leave 0 for fresh account."}
      </p>
    </div>
  );
}
