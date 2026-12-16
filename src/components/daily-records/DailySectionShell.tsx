"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface DailySectionShellProps {
  title: string;
  subtitle: string;
  count: number;
  totalAmount: number;
  totalLabel?: string;
  accentClass: string;
  badgeClass: string;
  icon: React.ReactNode;
  testId: string;
  pageSize?: number;
  emptyHint?: React.ReactNode;
  children: (pageSlice: { start: number; end: number }) => React.ReactNode;
  mobileCards?: (pageSlice: { start: number; end: number }) => React.ReactNode;
}

/**
 * Shared container for each Daily Records transaction category with
 * header KPIs, empty state ("No records found for this date."), and pagination.
 */
export default function DailySectionShell({
  title,
  subtitle,
  count,
  totalAmount,
  totalLabel = "Section Total",
  accentClass,
  badgeClass,
  icon,
  testId,
  pageSize = 10,
  emptyHint,
  children,
  mobileCards,
}: DailySectionShellProps) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  useEffect(() => {
    setPage(1);
  }, [count]);

  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const end = Math.min(count, start + pageSize);

  return (
    <section
      data-testid={testId}
      className={`bg-white rounded-xl border border-slate-200 ${accentClass} shadow-2xs overflow-hidden`}
    >
      {/* Section Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${badgeClass}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-[#14243A] tracking-tight">{title}</h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/80 text-slate-700">
                {count} {count === 1 ? "record" : "records"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 bg-white sm:bg-transparent px-2.5 sm:px-0 py-1.5 sm:py-0 rounded-lg border sm:border-0 border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {totalLabel}:
          </span>
          <span className="text-sm font-black font-mono tabular-nums text-[#14243A]">
            {formatCurrency(totalAmount)}
          </span>
        </div>
      </div>

      {count === 0 ? (
        <div className="py-8 px-4 text-center space-y-2.5">
          <div className="text-xs text-slate-400 font-medium">
            No records found for this date.
          </div>
          {emptyHint}
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className={mobileCards ? "hidden md:block overflow-x-auto" : "overflow-x-auto"}>
            {children({ start, end })}
          </div>

          {/* Mobile Stacked Cards */}
          {mobileCards && (
            <div className="md:hidden divide-y divide-slate-100">
              {mobileCards({ start, end })}
            </div>
          )}

          {/* Pagination Footer */}
          {count > pageSize && (
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 font-medium">
                Showing <strong className="text-slate-800">{start + 1}–{end}</strong> of{" "}
                <strong className="text-slate-800">{count}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-mono font-bold text-slate-700">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
