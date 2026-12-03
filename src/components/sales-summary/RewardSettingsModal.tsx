"use client";

import { useState } from "react";
import {
  Award,
  CheckCircle2,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  canEditRewardSettings,
  REWARD_TYPE_LABELS,
  saveRewardSettings,
} from "@/lib/salesSummary";
import {
  RewardCalculationMethod,
  RewardSettings,
  RewardTier,
  RewardType,
  UserRole,
} from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

interface RewardSettingsModalProps {
  initialSettings: RewardSettings;
  userRole: UserRole;
  actorName: string;
  onClose: () => void;
  onSaved: (updated: RewardSettings) => void;
  title?: string;
  subtitle?: string;
  saveHandler?: (
    settings: {
      calculation_method: RewardCalculationMethod;
      financial_year_start_month: number;
      tiers: RewardTier[];
    },
    actor?: string
  ) => { success: boolean; settings?: RewardSettings; error?: string };
}

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April (Standard Indian FY)" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

export default function RewardSettingsModal({
  initialSettings,
  userRole,
  actorName,
  onClose,
  onSaved,
  title,
  subtitle,
  saveHandler,
}: RewardSettingsModalProps) {
  const canEdit = canEditRewardSettings(userRole);
  const [method, setMethod] = useState<RewardCalculationMethod>(
    initialSettings.calculation_method
  );
  const [fyStartMonth, setFyStartMonth] = useState<number>(
    initialSettings.financial_year_start_month || 4
  );
  const [tiers, setTiers] = useState<RewardTier[]>(() =>
    initialSettings.tiers.map((t) => ({ ...t }))
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleAddTier = () => {
    const highest = tiers.reduce((m, t) => Math.max(m, t.min_threshold || 0), 0);
    setTiers([
      ...tiers,
      {
        id: `tier-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        tier_name: "",
        min_threshold: highest > 0 ? highest + 50000 : 50000,
        reward_description: "",
        reward_type: "discount",
        is_active: true,
      },
    ]);
  };

  const handleTierChange = <K extends keyof RewardTier>(
    idx: number,
    key: K,
    value: RewardTier[K]
  ) => {
    setTiers((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [key]: value } : row))
    );
  };

  const handleDeleteTier = (idx: number) => {
    setTiers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!canEdit) {
      setError("Only Owner or Admin can modify loyalty reward configuration.");
      return;
    }

    if (tiers.some((t) => !t.tier_name.trim())) {
      setError("Every reward tier must have a Tier Name.");
      return;
    }

    const persist = saveHandler || saveRewardSettings;
    const res = persist(
      {
        calculation_method: method,
        financial_year_start_month: fyStartMonth,
        tiers,
      },
      actorName
    );

    if (!res.success || !res.settings) {
      setError(res.error || "Failed to save settings.");
      return;
    }

    setSuccess("Settings saved and tiers updated live.");
    onSaved(res.settings);
    setTimeout(() => {
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                {title || "Customer Loyalty & Reward Configuration"}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {subtitle || "Configure reward calculation basis, financial year & tier thresholds"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reward settings"
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {!canEdit && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                View-only mode ({userRole.toUpperCase()}). Only Owner or Admin roles can edit reward tiers or calculation settings.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* General Configuration Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/80 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">
                Reward Calculation Method
              </label>
              <select
                disabled={!canEdit}
                value={method}
                onChange={(e) => setMethod(e.target.value as RewardCalculationMethod)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-100"
              >
                <option value="net_billed">Net Billed Sales (Gross Bills − Approved Returns)</option>
                <option value="net_paid">Net Paid Sales (Actual Collections Received)</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Determines whether customer eligibility uses Net Billed volume or Paid Receipts.
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">
                Financial Year Start Month
              </label>
              <select
                disabled={!canEdit}
                value={fyStartMonth}
                onChange={(e) => setFyStartMonth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-100"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Used by the Current Financial Year filter on Customer Record.
              </p>
            </div>
          </div>

          {/* Configurable Tiers List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Configured Reward Tiers ({tiers.length})
                </h4>
                <p className="text-xs text-slate-500">
                  Define threshold amounts, reward types, perks, and active status
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleAddTier}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Tier</span>
                </button>
              )}
            </div>

            {tiers.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
                No reward tiers configured. Click &quot;Add Tier&quot; to create your first loyalty tier.
              </div>
            ) : (
              <div className="space-y-2.5">
                {tiers.map((tier, idx) => (
                  <div
                    key={tier.id}
                    className={`rounded-xl border p-3.5 space-y-3 text-xs transition-colors ${
                      tier.is_active
                        ? "bg-white border-slate-200 shadow-2xs"
                        : "bg-slate-50 border-slate-200/70 opacity-75"
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tier Name *
                        </label>
                        <input
                          type="text"
                          required
                          disabled={!canEdit}
                          placeholder="e.g. Gold Reward"
                          value={tier.tier_name}
                          onChange={(e) =>
                            handleTierChange(idx, "tier_name", e.target.value)
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Min Threshold (₹) *
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          disabled={!canEdit}
                          value={tier.min_threshold}
                          onChange={(e) =>
                            handleTierChange(
                              idx,
                              "min_threshold",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Reward Type
                        </label>
                        <select
                          disabled={!canEdit}
                          value={tier.reward_type}
                          onChange={(e) =>
                            handleTierChange(
                              idx,
                              "reward_type",
                              e.target.value as RewardType
                            )
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-100"
                        >
                          {Object.entries(REWARD_TYPE_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-[11px]">
                          <input
                            type="checkbox"
                            disabled={!canEdit}
                            checked={tier.is_active}
                            onChange={(e) =>
                              handleTierChange(idx, "is_active", e.target.checked)
                            }
                            className="rounded text-blue-600"
                          />
                          <span>{tier.is_active ? "Active" : "Inactive"}</span>
                        </label>

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTier(idx)}
                            title="Delete tier"
                            className="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Reward Description ({formatCurrency(tier.min_threshold)}+)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        placeholder="Describe benefit unlocked at this tier..."
                        value={tier.reward_description}
                        onChange={(e) =>
                          handleTierChange(idx, "reward_description", e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
            {canEdit && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>Save Reward Settings</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
