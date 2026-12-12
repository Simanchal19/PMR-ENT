"use client";

import React from "react";
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Paperclip,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  AlertTriangle,
  Settings2,
  Edit3,
} from "lucide-react";
import {
  BankTransferType,
  BusinessBankAccount,
  CardNetwork,
  CardType,
  CashDenominationValue,
  ChequeStatus,
  PaymentAttachmentMeta,
  PaymentEntry,
  PaymentEntryStatus,
  PaymentMode,
  PaymentModeOption,
  UpiProviderOption,
} from "@/lib/types";
import { CASH_DENOMINATION_VALUES, computeCashDenominationsTotal } from "@/lib/storage";
import { formatCurrency } from "@/lib/utils";

export interface DraftPaymentEntry {
  localId: string;
  payment_mode: PaymentMode;
  amount: string;
  payment_status: PaymentEntryStatus;
  transaction_reference: string;
  receiving_account_id: string;
  bank_name: string;
  transfer_type: BankTransferType;
  provider: string;
  upi_id: string;
  card_type: CardType;
  card_network: CardNetwork;
  cheque_number: string;
  cheque_date: string;
  deposit_date: string;
  cheque_status: ChequeStatus;
  payment_date: string;
  payment_datetime: string;
  denominationQty: Record<CashDenominationValue, string>;
  coins_amount: string;
  attachments: PaymentAttachmentMeta[];
  notes: string;
}

export function createEmptyDenominationQty(): Record<CashDenominationValue, string> {
  return {
    500: "",
    200: "",
    100: "",
    50: "",
    20: "",
    10: "",
  };
}

export function createDefaultDraftEntry(
  mode: PaymentMode = "CASH",
  dateYmd: string,
  defaultProvider = "PhonePe",
  defaultBankAccount?: BusinessBankAccount
): DraftPaymentEntry {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const upperMode = mode.toUpperCase().trim() as PaymentMode;

  const transferDefault: BankTransferType =
    upperMode === "NEFT" || upperMode === "RTGS" || upperMode === "IMPS" ? upperMode : "NEFT";

  return {
    localId: `draft-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    payment_mode: upperMode,
    amount: "",
    payment_status: upperMode === "CHEQUE" ? "pending" : "confirmed",
    transaction_reference: "",
    receiving_account_id: defaultBankAccount?.id || "",
    bank_name: defaultBankAccount?.bank_name || "",
    transfer_type: transferDefault,
    provider: upperMode === "UPI" ? defaultProvider : upperMode === "CREDIT_CARD" || upperMode === "DEBIT_CARD" ? "Pine Labs POS" : "",
    upi_id: "",
    card_type: upperMode === "DEBIT_CARD" ? "debit" : "credit",
    card_network: "Visa",
    cheque_number: "",
    cheque_date: dateYmd,
    deposit_date: "",
    cheque_status: "received",
    payment_date: dateYmd,
    payment_datetime: `${dateYmd}T${hh}:${mm}`,
    denominationQty: createEmptyDenominationQty(),
    coins_amount: "",
    attachments: [],
    notes: "",
  };
}

export function paymentEntryToDraft(entry: PaymentEntry, fallbackDateYmd: string): DraftPaymentEntry {
  const mode = (entry.payment_mode || "CASH").toUpperCase().trim() as PaymentMode;
  const baseDate = (entry.payment_date || fallbackDateYmd || "").slice(0, 10) || fallbackDateYmd;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const paymentDatetime =
    entry.payment_date && entry.payment_date.includes("T")
      ? entry.payment_date.slice(0, 16)
      : `${baseDate}T${hh}:${mm}`;

  const denomQty = createEmptyDenominationQty();
  for (const d of entry.denominations || []) {
    const val = Number(d.denomination) as CashDenominationValue;
    if (val in denomQty) {
      denomQty[val] = d.quantity > 0 ? String(d.quantity) : "";
    }
  }

  return {
    localId: `draft-${entry.id || Date.now()}-${Math.floor(Math.random() * 10000)}`,
    payment_mode: mode,
    amount: entry.amount ? String(entry.amount) : "",
    payment_status: entry.payment_status || "confirmed",
    transaction_reference: entry.transaction_reference || "",
    receiving_account_id: entry.receiving_account_id || "",
    bank_name: entry.bank_name || "",
    transfer_type: entry.transfer_type || (mode === "NEFT" || mode === "RTGS" || mode === "IMPS" ? mode : "NEFT"),
    provider: entry.provider || (mode === "UPI" ? "PhonePe" : ""),
    upi_id: entry.upi_id || "",
    card_type: entry.card_type || (mode === "DEBIT_CARD" ? "debit" : "credit"),
    card_network: entry.card_network || "Visa",
    cheque_number: entry.cheque_number || entry.transaction_reference || "",
    cheque_date: entry.cheque_date || baseDate,
    deposit_date: entry.deposit_date || "",
    cheque_status: entry.cheque_status || "received",
    payment_date: baseDate,
    payment_datetime: paymentDatetime,
    denominationQty: denomQty,
    coins_amount: entry.coins_amount && entry.coins_amount > 0 ? String(entry.coins_amount) : "",
    attachments: entry.attachments ? [...entry.attachments] : [],
    notes: entry.notes || "",
  };
}

export function getDraftDenominationLines(entry: DraftPaymentEntry) {
  return CASH_DENOMINATION_VALUES.map((denom) => {
    const qty = Math.max(0, Math.floor(Number(entry.denominationQty[denom]) || 0));
    return {
      denomination: denom,
      quantity: qty,
      subtotal: denom * qty,
    };
  });
}

export function getDraftCashDenominationTotal(entry: DraftPaymentEntry): number {
  const lines = getDraftDenominationLines(entry);
  const coins = Math.max(0, parseFloat(entry.coins_amount) || 0);
  return computeCashDenominationsTotal(lines, coins);
}

export function validateDraftEntry(entry: DraftPaymentEntry, index: number): string | null {
  const amt = parseFloat(entry.amount) || 0;
  const mode = (entry.payment_mode || "CASH").toUpperCase().trim();
  const label = `Entry #${index + 1} (${mode})`;

  if (amt <= 0) {
    return `${label}: Please enter an amount greater than ₹0.`;
  }

  if (mode === "CASH") {
    for (const d of CASH_DENOMINATION_VALUES) {
      const raw = entry.denominationQty[d];
      if (raw !== "" && (!/^\d+$/.test(raw.trim()) || parseInt(raw, 10) < 0)) {
        return `${label}: ₹${d} note quantity must be a non-negative whole integer.`;
      }
    }
    const coins = parseFloat(entry.coins_amount || "0");
    if (coins < 0 || Number.isNaN(coins)) {
      return `${label}: Coins amount must be 0 or greater.`;
    }
    const denomTotal = getDraftCashDenominationTotal(entry);
    if (Math.abs(denomTotal - amt) > 0.005) {
      return `${label}: Cash denomination total (${formatCurrency(denomTotal)}) does not match cash amount (${formatCurrency(amt)}).`;
    }
  }

  if (mode === "UPI" && !entry.provider.trim()) {
    return `${label}: Please select a UPI provider.`;
  }

  if (mode === "CHEQUE") {
    if (!entry.cheque_number.trim()) {
      return `${label}: Cheque number is required.`;
    }
    if (!entry.bank_name.trim()) {
      return `${label}: Issuing bank name is required for cheque.`;
    }
  }

  return null;
}

export function draftToPaymentEntry(
  entry: DraftPaymentEntry,
  bankAccounts: BusinessBankAccount[]
): Omit<PaymentEntry, "id" | "receipt_id"> {
  const mode = (entry.payment_mode || "CASH").toUpperCase().trim() as PaymentMode;
  const amt = Math.round((parseFloat(entry.amount) || 0) * 100) / 100;
  const acct = bankAccounts.find((b) => b.id === entry.receiving_account_id);

  if (mode === "CASH") {
    const lines = getDraftDenominationLines(entry);
    const coins = Math.max(0, Math.round((parseFloat(entry.coins_amount) || 0) * 100) / 100);
    return {
      payment_mode: "CASH",
      amount: amt,
      payment_status: "confirmed",
      payment_date: entry.payment_date,
      denominations: lines,
      coins_amount: coins,
      notes: entry.notes.trim() || undefined,
    };
  }

  if (mode === "UPI") {
    return {
      payment_mode: "UPI",
      amount: amt,
      payment_status: entry.payment_status,
      provider: entry.provider.trim() || "Other",
      transaction_reference: entry.transaction_reference.trim() || undefined,
      upi_id: entry.upi_id.trim() || undefined,
      receiving_account_id: acct?.id || undefined,
      receiving_account_label: acct ? `${acct.account_display_name} (${acct.account_number_masked})` : undefined,
      bank_name: acct?.bank_name || entry.bank_name.trim() || undefined,
      payment_date: entry.payment_datetime || entry.payment_date,
      attachments: entry.attachments.length > 0 ? entry.attachments : undefined,
      notes: entry.notes.trim() || undefined,
    };
  }

  if (mode === "BANK_TRANSFER" || mode === "NEFT" || mode === "RTGS" || mode === "IMPS" || mode === "SBI") {
    return {
      payment_mode: mode,
      amount: amt,
      payment_status: entry.payment_status,
      bank_name: entry.bank_name.trim() || acct?.bank_name || undefined,
      receiving_account_id: acct?.id || undefined,
      receiving_account_label: acct ? `${acct.account_display_name} (${acct.account_number_masked})` : undefined,
      transfer_type: mode === "NEFT" || mode === "RTGS" || mode === "IMPS" ? mode : entry.transfer_type,
      transaction_reference: entry.transaction_reference.trim() || undefined,
      payment_date: entry.payment_date,
      notes: entry.notes.trim() || undefined,
    };
  }

  if (mode === "CREDIT_CARD" || mode === "DEBIT_CARD" || mode === "CC UPI") {
    return {
      payment_mode: mode,
      amount: amt,
      payment_status: entry.payment_status,
      card_type: mode === "DEBIT_CARD" ? "debit" : entry.card_type,
      card_network: entry.card_network,
      provider: entry.provider.trim() || undefined,
      transaction_reference: entry.transaction_reference.trim() || undefined,
      bank_name: entry.bank_name.trim() || undefined,
      payment_date: entry.payment_date,
      notes: entry.notes.trim() || undefined,
    };
  }

  if (mode === "CHEQUE") {
    const chStatus: ChequeStatus = entry.cheque_status || "received";
    return {
      payment_mode: "CHEQUE",
      amount: amt,
      payment_status: chStatus === "cleared" ? "confirmed" : chStatus === "bounced" ? "failed" : "pending",
      cheque_status: chStatus,
      cheque_number: entry.cheque_number.trim(),
      transaction_reference: entry.cheque_number.trim() || undefined,
      bank_name: entry.bank_name.trim() || undefined,
      cheque_date: entry.cheque_date || entry.payment_date,
      deposit_date: entry.deposit_date || undefined,
      cleared_at: chStatus === "cleared" ? entry.payment_date : undefined,
      receiving_account_id: acct?.id || undefined,
      receiving_account_label: acct ? `${acct.account_display_name} (${acct.account_number_masked})` : undefined,
      payment_date: entry.payment_date,
      notes: entry.notes.trim() || undefined,
    };
  }

  return {
    payment_mode: mode,
    amount: amt,
    payment_status: entry.payment_status,
    transaction_reference: entry.transaction_reference.trim() || undefined,
    provider: entry.provider.trim() || undefined,
    bank_name: entry.bank_name.trim() || undefined,
    payment_date: entry.payment_date,
    notes: entry.notes.trim() || undefined,
  };
}

interface PaymentEntryCardProps {
  index: number;
  entry: DraftPaymentEntry;
  canRemove: boolean;
  paymentModes: PaymentModeOption[];
  upiProviders: UpiProviderOption[];
  bankAccounts: BusinessBankAccount[];
  isAdmin: boolean;
  direction?: "incoming" | "outgoing";
  onChange: (updated: DraftPaymentEntry) => void;
  onRemove: () => void;
  onOpenManageModes?: () => void;
  onOpenManageBankAccounts?: (accountId?: string, editMode?: boolean) => void;
}

export default function PaymentEntryCard({
  index,
  entry,
  canRemove,
  paymentModes,
  upiProviders,
  bankAccounts,
  isAdmin,
  direction = "incoming",
  onChange,
  onRemove,
  onOpenManageModes,
  onOpenManageBankAccounts,
}: PaymentEntryCardProps) {
  const isOutgoing = direction === "outgoing";
  const mode = (entry.payment_mode || "CASH").toUpperCase().trim() as PaymentMode;
  const activeAccounts = bankAccounts.filter((b) => b.is_active || b.id === entry.receiving_account_id);
  const activeUpi = upiProviders.filter((u) => u.isActive || u.name === entry.provider);

  const renderReceivingAccountField = (opts: {
    label: string;
    emptyOption: string;
    testId: string;
    syncBankName: boolean;
  }) => (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1 min-h-[20px]">
        <label className="block font-semibold text-slate-700">{opts.label}</label>
        {isAdmin && onOpenManageBankAccounts && (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenManageBankAccounts("", false)}
              data-testid={`add-bank-inline-${index}`}
              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-1.5 py-0.5 rounded transition-colors"
              title="Add new receiving bank account"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Add</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenManageBankAccounts(entry.receiving_account_id || activeAccounts[0]?.id, true)}
              data-testid={`edit-bank-inline-${index}`}
              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 hover:text-blue-900 bg-blue-100 hover:bg-blue-200 px-1.5 py-0.5 rounded transition-colors"
              title="Edit receiving bank account"
            >
              <Edit3 className="w-2.5 h-2.5" />
              <span>Edit</span>
            </button>
          </div>
        )}
      </div>
      <select
        value={entry.receiving_account_id}
        onChange={(e) => {
          const acct = bankAccounts.find((b) => b.id === e.target.value);
          onChange({
            ...entry,
            receiving_account_id: e.target.value,
            bank_name: opts.syncBankName ? acct?.bank_name || entry.bank_name : entry.bank_name,
          });
        }}
        data-testid={opts.testId}
        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
      >
        <option value="">{opts.emptyOption}</option>
        {activeAccounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.account_display_name} ({a.account_number_masked})
          </option>
        ))}
      </select>
    </div>
  );

  const entryAmount = parseFloat(entry.amount) || 0;
  const denomTotal = mode === "CASH" ? getDraftCashDenominationTotal(entry) : 0;
  const denomDiff = Math.round((entryAmount - denomTotal) * 100) / 100;
  const isCashMatched = mode === "CASH" && entryAmount > 0 && Math.abs(denomDiff) <= 0.005;
  const isCashMismatch = mode === "CASH" && (entryAmount > 0 || denomTotal > 0) && Math.abs(denomDiff) > 0.005;

  const isBankTransfer = mode === "BANK_TRANSFER" || mode === "NEFT" || mode === "RTGS" || mode === "IMPS" || mode === "SBI";
  const isCard = mode === "CREDIT_CARD" || mode === "DEBIT_CARD" || mode === "CC UPI";

  const handleModeChange = (nextModeRaw: string) => {
    const nextMode = nextModeRaw.toUpperCase().trim() as PaymentMode;
    const defaultAcct = activeAccounts[0];
    const next: DraftPaymentEntry = {
      ...entry,
      payment_mode: nextMode,
      payment_status: nextMode === "CHEQUE" ? (entry.cheque_status === "cleared" ? "confirmed" : "pending") : "confirmed",
      transfer_type: nextMode === "NEFT" || nextMode === "RTGS" || nextMode === "IMPS" ? nextMode : entry.transfer_type || "NEFT",
      card_type: nextMode === "DEBIT_CARD" ? "debit" : nextMode === "CREDIT_CARD" ? "credit" : entry.card_type,
      provider:
        nextMode === "UPI"
          ? entry.provider || activeUpi[0]?.name || "PhonePe"
          : nextMode === "CREDIT_CARD" || nextMode === "DEBIT_CARD"
          ? entry.provider || "Pine Labs POS"
          : entry.provider,
      receiving_account_id:
        (nextMode === "UPI" || nextMode === "BANK_TRANSFER" || nextMode === "NEFT" || nextMode === "RTGS" || nextMode === "IMPS" || nextMode === "SBI") && !entry.receiving_account_id
          ? defaultAcct?.id || ""
          : entry.receiving_account_id,
      bank_name:
        (nextMode === "BANK_TRANSFER" || nextMode === "NEFT" || nextMode === "RTGS" || nextMode === "IMPS" || nextMode === "SBI") && !entry.bank_name
          ? defaultAcct?.bank_name || ""
          : entry.bank_name,
    };
    onChange(next);
  };

  const handleFileAttachment = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      alert("Attachment too large (max 1.5 MB). Please choose a smaller screenshot or PDF.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const att: PaymentAttachmentMeta = {
        id: `att-${Date.now()}`,
        file_name: file.name,
        file_path: typeof reader.result === "string" ? reader.result : "",
        mime_type: file.type,
        file_size_bytes: file.size,
        uploaded_at: new Date().toISOString(),
      };
      onChange({ ...entry, attachments: [...entry.attachments, att] });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const getModeIcon = () => {
    if (mode === "CASH") return <Banknote className="w-4 h-4 text-amber-600" />;
    if (mode === "UPI") return <Smartphone className="w-4 h-4 text-blue-600" />;
    if (isCard) return <CreditCard className="w-4 h-4 text-violet-600" />;
    if (mode === "CHEQUE") return <FileText className="w-4 h-4 text-orange-600" />;
    return <Building2 className="w-4 h-4 text-emerald-700" />;
  };

  return (
    <div
      data-testid={`payment-entry-${index}`}
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 space-y-2.5"
    >
      {/* Entry Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
            {getModeIcon()}
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">
              Payment Entry #{index + 1}
            </div>
            <div className="text-[10px] text-slate-500">
              {mode === "CHEQUE"
                ? `Cheque: ${(entry.cheque_status || "received").toUpperCase()}`
                : `Status: ${entry.payment_status.toUpperCase()}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {index === 0 && isAdmin && onOpenManageModes && (
            <button
              type="button"
              onClick={onOpenManageModes}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-blue-100 hover:bg-blue-200 px-2 py-1 rounded-md transition-colors"
            >
              <Settings2 className="w-3 h-3" />
              <span>Modes</span>
            </button>
          )}
          {canRemove && (
            <button
              type="button"
              onClick={onRemove}
              data-testid={`remove-entry-${index}`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-rose-600 hover:bg-rose-100 transition-colors"
              title="Remove this payment entry"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Remove</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode & Amount Primary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="flex items-center min-h-[20px] text-[11px] font-semibold text-slate-700 mb-1">
            Payment Mode <span className="text-rose-500 ml-0.5">*</span>
          </label>
          <select
            value={mode}
            onChange={(e) => handleModeChange(e.target.value)}
            data-testid={`entry-mode-${index}`}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          >
            {paymentModes
              .filter((m) => m.isActive || m.code === mode)
              .map((m) => (
                <option key={m.id} value={m.code}>
                  {m.label} ({m.code})
                </option>
              ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between min-h-[20px] mb-1">
            <label className="text-[11px] font-semibold text-slate-700">
              {mode === "CASH" ? "Cash Amount (₹)" : "Entry Amount (₹)"} <span className="text-rose-500">*</span>
            </label>
            {mode === "CASH" && denomTotal > 0 && Math.abs(denomTotal - entryAmount) > 0.005 && (
              <button
                type="button"
                onClick={() => onChange({ ...entry, amount: denomTotal.toFixed(2) })}
                className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 underline"
              >
                Use Notes Total ({formatCurrency(denomTotal)})
              </button>
            )}
          </div>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="0.00"
            value={entry.amount}
            onChange={(e) => onChange({ ...entry, amount: e.target.value })}
            data-testid={`entry-amount-${index}`}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-extrabold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>
      </div>

      {/* CONDITIONAL 1: CASH DENOMINATIONS */}
      {mode === "CASH" && (
        <div className="bg-white rounded-xl border border-amber-200 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <Banknote className="w-3.5 h-3.5 text-amber-600" />
              <span>Cash Denomination Breakdown</span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">Enter note count (whole numbers)</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CASH_DENOMINATION_VALUES.map((denom) => {
              const qtyNum = Math.max(0, Math.floor(Number(entry.denominationQty[denom]) || 0));
              const subtotal = denom * qtyNum;
              return (
                <div
                  key={denom}
                  className="flex flex-col justify-between p-2 rounded-lg border border-slate-200 bg-slate-50/70"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-extrabold text-slate-800">₹{denom} Notes</span>
                    <span className="text-[11px] font-bold text-emerald-700">
                      {formatCurrency(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-bold">×</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={entry.denominationQty[denom]}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^\d]/g, "");
                        onChange({
                          ...entry,
                          denominationQty: { ...entry.denominationQty, [denom]: raw },
                        });
                      }}
                      data-testid={`denom-${denom}-${index}`}
                      className="w-full px-2 py-1 text-xs rounded border border-slate-300 bg-white font-bold text-slate-900"
                    />
                  </div>
                </div>
              );
            })}

            {/* Coins */}
            <div className="col-span-2 sm:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Coins / Loose Change (₹)</span>
                <span className="text-[10px] text-slate-400">(optional)</span>
              </div>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={entry.coins_amount}
                onChange={(e) => onChange({ ...entry, coins_amount: e.target.value })}
                data-testid={`denom-coins-${index}`}
                className="w-full sm:w-40 px-2.5 py-1 text-xs rounded border border-slate-300 bg-white font-bold text-slate-900 text-right"
              />
            </div>
          </div>

          {/* Live Denomination Summary & Mismatch Check */}
          <div
            className={`p-2.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 ${
              isCashMismatch
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : isCashMatched
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {isCashMismatch ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : isCashMatched ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : null}
              <span>Denomination Total: {formatCurrency(denomTotal)}</span>
            </div>
            <div className="text-[11px] font-semibold">
              {isCashMismatch ? (
                <span data-testid={`cash-mismatch-${index}`}>
                  Mismatch of {formatCurrency(Math.abs(denomDiff))} vs Cash Amount ({formatCurrency(entryAmount)}) — adjust notes or cash amount to save
                </span>
              ) : isCashMatched ? (
                <span data-testid={`cash-matched-${index}`}>Matches Cash Amount ✓</span>
              ) : (
                <span>Enter note quantities equal to Cash Amount</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONDITIONAL 2: UPI PAYMENT */}
      {mode === "UPI" && (
        <div className="bg-white rounded-xl border border-blue-200 p-3 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-blue-600" />
            <span>UPI Payment Details</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                UPI Provider <span className="text-rose-500">*</span>
              </label>
              <select
                value={entry.provider}
                onChange={(e) => onChange({ ...entry, provider: e.target.value })}
                data-testid={`upi-provider-${index}`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                {activeUpi.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Transaction ID / UTR
              </label>
              <input
                type="text"
                placeholder="e.g. 432198765432"
                value={entry.transaction_reference}
                onChange={(e) => onChange({ ...entry, transaction_reference: e.target.value })}
                data-testid={`upi-ref-${index}`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {isOutgoing ? "Supplier UPI ID" : "Customer UPI ID"}{" "}
                <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                placeholder={isOutgoing ? "e.g. supplier@ybl" : "e.g. ramesh@ybl"}
                value={entry.upi_id}
                onChange={(e) => onChange({ ...entry, upi_id: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            {renderReceivingAccountField({
              label: isOutgoing ? "Paying Bank Account" : "Receiving Bank Account",
              emptyOption: "-- Select Business Account --",
              testId: `upi-bank-account-${index}`,
              syncBankName: true,
            })}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Transaction Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={entry.payment_datetime}
                onChange={(e) => onChange({ ...entry, payment_datetime: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Payment Status
              </label>
              <select
                value={entry.payment_status}
                onChange={(e) => onChange({ ...entry, payment_status: e.target.value as PaymentEntryStatus })}
                data-testid={`entry-status-${index}`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="confirmed">
                  {isOutgoing ? "Confirmed (Debited)" : "Confirmed (Credited)"}
                </option>
                <option value="pending">Pending Confirmation</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>

          {/* Attachment */}
          <div className="pt-1 border-t border-slate-100">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Transaction Screenshot / Proof <span className="text-slate-400 font-normal">(optional, max 1.5MB)</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-[11px] font-semibold text-slate-700">
                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                <span>Attach File</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileAttachment}
                  className="hidden"
                />
              </label>
              {entry.attachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-semibold"
                >
                  <span className="truncate max-w-[140px]">{att.file_name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...entry,
                        attachments: entry.attachments.filter((x) => x.id !== att.id),
                      })
                    }
                    className="text-rose-600 hover:text-rose-800 font-bold"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONDITIONAL 3: BANK TRANSFER / NEFT / RTGS / IMPS / SBI */}
      {isBankTransfer && (
        <div className="bg-white rounded-xl border border-emerald-200 p-3 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>Bank Transfer / NEFT / RTGS / IMPS Details</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {renderReceivingAccountField({
              label: isOutgoing ? "Paying Bank Account" : "Receiving Bank Account",
              emptyOption: "-- Select Business Bank Account --",
              testId: `bank-account-${index}`,
              syncBankName: true,
            })}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
              <input
                type="text"
                placeholder="e.g. State Bank of India"
                value={entry.bank_name}
                onChange={(e) => onChange({ ...entry, bank_name: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transfer Type</label>
              <select
                value={mode === "NEFT" || mode === "RTGS" || mode === "IMPS" ? mode : entry.transfer_type}
                onChange={(e) => onChange({ ...entry, transfer_type: e.target.value as BankTransferType })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="NEFT">NEFT</option>
                <option value="RTGS">RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="OTHER">Other Transfer</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Transaction Reference / UTR
              </label>
              <input
                type="text"
                placeholder="e.g. SBINH26120188912"
                value={entry.transaction_reference}
                onChange={(e) => onChange({ ...entry, transaction_reference: e.target.value })}
                data-testid={`bank-ref-${index}`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transaction Date</label>
              <input
                type="date"
                value={entry.payment_date}
                onChange={(e) => onChange({ ...entry, payment_date: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Status</label>
              <select
                value={entry.payment_status}
                onChange={(e) => onChange({ ...entry, payment_status: e.target.value as PaymentEntryStatus })}
                data-testid={`entry-status-${index}`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="confirmed">
                  {isOutgoing ? "Confirmed (Debited)" : "Confirmed (Credited)"}
                </option>
                <option value="pending">Pending Confirmation</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* CONDITIONAL 4: CARD PAYMENT (DEBIT / CREDIT / CC UPI) */}
      {isCard && (
        <div className="bg-white rounded-xl border border-violet-200 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-violet-900 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-violet-600" />
              <span>Card Payment Details</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" />
              No Full Card # / CVV / PIN Stored
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Card Type</label>
              <select
                value={mode === "DEBIT_CARD" ? "debit" : mode === "CREDIT_CARD" ? "credit" : entry.card_type}
                onChange={(e) => onChange({ ...entry, card_type: e.target.value as CardType })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="debit">Debit Card</option>
                <option value="credit">Credit Card</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Card Network</label>
              <select
                value={entry.card_network}
                onChange={(e) => onChange({ ...entry, card_network: e.target.value as CardNetwork })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="RuPay">RuPay</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">POS Machine / Payment Provider</label>
              <input
                type="text"
                placeholder="e.g. Pine Labs, HDFC POS"
                value={entry.provider}
                onChange={(e) => onChange({ ...entry, provider: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Transaction Reference / Auth Code
              </label>
              <input
                type="text"
                placeholder="e.g. AUTH-7712 / Last-4 only"
                value={entry.transaction_reference}
                onChange={(e) => onChange({ ...entry, transaction_reference: e.target.value })}
                data-testid={`card-ref-${index}`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Issuing Bank Name <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. ICICI / HDFC"
                value={entry.bank_name}
                onChange={(e) => onChange({ ...entry, bank_name: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={entry.payment_date}
                  onChange={(e) => onChange({ ...entry, payment_date: e.target.value })}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={entry.payment_status}
                  onChange={(e) => onChange({ ...entry, payment_status: e.target.value as PaymentEntryStatus })}
                  data-testid={`entry-status-${index}`}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONDITIONAL 5: CHEQUE PAYMENT */}
      {mode === "CHEQUE" && (
        <div className="bg-white rounded-xl border border-orange-200 p-3 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-orange-900 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-orange-600" />
            <span>Cheque Payment &amp; Clearing Details</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="flex items-center min-h-[20px] font-semibold text-slate-700 mb-1">
                Cheque Number <span className="text-rose-500 ml-0.5">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. 045891"
                value={entry.cheque_number}
                onChange={(e) =>
                  onChange({ ...entry, cheque_number: e.target.value, transaction_reference: e.target.value })
                }
                data-testid={`cheque-number-${index}`}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
              />
            </div>

            <div>
              <label className="flex items-center min-h-[20px] font-semibold text-slate-700 mb-1">
                Cheque Issuing Bank Name <span className="text-rose-500 ml-0.5">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. State Bank of India"
                value={entry.bank_name}
                onChange={(e) => onChange({ ...entry, bank_name: e.target.value })}
                data-testid={`cheque-bank-${index}`}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="flex items-center min-h-[20px] font-semibold text-slate-700 mb-1">Cheque Date</label>
              <input
                type="date"
                value={entry.cheque_date}
                onChange={(e) => onChange({ ...entry, cheque_date: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="flex items-center min-h-[20px] font-semibold text-slate-700 mb-1">Deposit Date (optional)</label>
              <input
                type="date"
                value={entry.deposit_date}
                onChange={(e) => onChange({ ...entry, deposit_date: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            {renderReceivingAccountField({
              label: isOutgoing ? "Pay From Account" : "Deposit To Account",
              emptyOption: "-- Optional Business Account --",
              testId: `cheque-bank-account-${index}`,
              syncBankName: false,
            })}

            <div>
              <label className="flex items-center min-h-[20px] font-semibold text-slate-700 mb-1">Cheque Status</label>
              <select
                value={entry.cheque_status}
                onChange={(e) => {
                  const chStatus = e.target.value as ChequeStatus;
                  onChange({
                    ...entry,
                    cheque_status: chStatus,
                    payment_status: chStatus === "cleared" ? "confirmed" : chStatus === "bounced" ? "failed" : "pending",
                  });
                }}
                data-testid={`cheque-status-${index}`}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-bold"
              >
                <option value="received">
                  {isOutgoing ? "Issued (Pending Clear)" : "Received (Pending Clear)"}
                </option>
                <option value="deposited">
                  {isOutgoing ? "Presented (In Clearing)" : "Deposited (In Clearing)"}
                </option>
                <option value="cleared">
                  {isOutgoing ? "Cleared (Bank Debited)" : "Cleared (Bank Credited)"}
                </option>
                <option value="bounced">
                  {isOutgoing ? "Bounced / Cancelled" : "Bounced / Returned"}
                </option>
              </select>
            </div>
          </div>

          {entry.cheque_status !== "cleared" && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
              {isOutgoing ? (
                <>
                  Note: Uncleared cheques ({entry.cheque_status}) are tracked under{" "}
                  <strong>Pending Clearing</strong> and only debit supplier ledger / bank totals once marked{" "}
                  <strong>Cleared</strong>.
                </>
              ) : (
                <>
                  Note: Uncleared cheques ({entry.cheque_status}) are tracked under{" "}
                  <strong>Pending Collections</strong> and only credit customer ledger / bank totals once marked{" "}
                  <strong>Cleared</strong>.
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* CONDITIONAL 6: OTHER / CUSTOM MODE */}
      {mode !== "CASH" && mode !== "UPI" && !isBankTransfer && !isCard && mode !== "CHEQUE" && (
        <div className="bg-white rounded-xl border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Reference / Details</label>
            <input
              type="text"
              placeholder="Transaction reference or voucher"
              value={entry.transaction_reference}
              onChange={(e) => onChange({ ...entry, transaction_reference: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payment Status</label>
            <select
              value={entry.payment_status}
              onChange={(e) => onChange({ ...entry, payment_status: e.target.value as PaymentEntryStatus })}
              data-testid={`entry-status-${index}`}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
            >
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
