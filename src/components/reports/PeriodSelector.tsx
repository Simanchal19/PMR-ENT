"use client";

import { Calendar } from "lucide-react";
import { PERIOD_OPTIONS, PeriodPreset } from "@/lib/period";

interface PeriodSelectorProps {
  preset: PeriodPreset;
  customStart: string;
  customEnd: string;
  onPresetChange: (p: PeriodPreset) => void;
  onCustomStartChange: (v: string) => void;
  onCustomEndChange: (v: string) => void;
  className?: string;
}

/**
 * Compact reporting-period selector shared by the Dashboard and report pages.
 * Shows start / end date inputs only when "Custom Date Range" is chosen.
 */
export default function PeriodSelector({
  preset,
  customStart,
  customEnd,
  onPresetChange,
  onCustomStartChange,
  onCustomEndChange,
  className = "",
}: PeriodSelectorProps) {
  return (
    <div className={`flex flex-wrap sm:flex-nowrap items-stretch sm:items-center gap-2 ${className}`}>
      <label className="relative flex items-center flex-1 sm:flex-initial min-w-[180px]">
        <span className="sr-only">Reporting period</span>
        <Calendar className="w-4 h-4 absolute left-3 text-blue-600 pointer-events-none" />
        <select
          value={preset}
          onChange={(e) => onPresetChange(e.target.value as PeriodPreset)}
          className="w-full sm:w-48 h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      {preset === "custom" && (
        <div className="flex items-center gap-2 h-10 bg-white px-3 rounded-lg border border-slate-200 text-xs sm:text-sm shadow-2xs shrink-0">
          <input
            type="date"
            value={customStart}
            onChange={(e) => onCustomStartChange(e.target.value)}
            className="bg-transparent text-slate-800 font-semibold focus:outline-none text-xs sm:text-sm min-w-0"
            aria-label="Start date"
          />
          <span className="text-slate-400 font-semibold text-xs">to</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => onCustomEndChange(e.target.value)}
            className="bg-transparent text-slate-800 font-semibold focus:outline-none text-xs sm:text-sm min-w-0"
            aria-label="End date"
          />
        </div>
      )}
    </div>
  );
}

