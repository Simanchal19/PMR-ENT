"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Building2, Check, CheckCircle2, Edit3, Plus, Power, X } from "lucide-react";
import { BusinessBankAccount } from "@/lib/types";
import {
  addBusinessBankAccount,
  getBusinessBankAccounts,
  updateBusinessBankAccount,
} from "@/lib/storage";
import { getClientSession } from "@/lib/auth";

interface BankAccountManagerModalProps {
  isOpen: boolean;
  initialEditAccountId?: string;
  onClose: () => void;
  onAccountSaved?: (account: BusinessBankAccount) => void;
}

export default function BankAccountManagerModal({
  isOpen,
  initialEditAccountId,
  onClose,
  onAccountSaved,
}: BankAccountManagerModalProps) {
  const [accounts, setAccounts] = useState<BusinessBankAccount[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add new bank account form
  const [bankName, setBankName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [maskedNumber, setMaskedNumber] = useState("");
  const [accountType, setAccountType] = useState<BusinessBankAccount["account_type"]>("current");
  const [ifscCode, setIfscCode] = useState("");

  // Edit existing bank account form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBankName, setEditBankName] = useState("");
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editMaskedNumber, setEditMaskedNumber] = useState("");
  const [editAccountType, setEditAccountType] = useState<BusinessBankAccount["account_type"]>("current");
  const [editIfscCode, setEditIfscCode] = useState("");

  const getActor = () => {
    const session = getClientSession();
    return session?.user?.fullName
      ? `${session.user.fullName} (${session.user.role.toUpperCase()})`
      : "Owner / Admin Account";
  };

  const loadAccounts = () => {
    const list = getBusinessBankAccounts();
    setAccounts(list);
    return list;
  };

  useEffect(() => {
    if (!isOpen) return;
    const list = loadAccounts();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBankName("");
    setDisplayName("");
    setMaskedNumber("");
    setAccountType("current");
    setIfscCode("");

    if (initialEditAccountId) {
      const target = list.find((a) => a.id === initialEditAccountId);
      if (target) {
        setEditingId(target.id);
        setEditBankName(target.bank_name);
        setEditDisplayName(target.account_display_name);
        setEditMaskedNumber(target.account_number_masked);
        setEditAccountType(target.account_type);
        setEditIfscCode(target.ifsc_code || "");
      } else {
        setEditingId(null);
      }
    } else {
      setEditingId(null);
    }
  }, [isOpen, initialEditAccountId]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = addBusinessBankAccount(
      {
        bank_name: bankName,
        account_display_name: displayName,
        account_number_masked: maskedNumber,
        account_type: accountType,
        ifsc_code: ifscCode,
      },
      getActor()
    );
    if (!res.success || !res.account) {
      setErrorMsg(res.error || "Failed to add receiving bank account.");
      return;
    }
    setSuccessMsg(`Added "${res.account.account_display_name}".`);
    setBankName("");
    setDisplayName("");
    setMaskedNumber("");
    setAccountType("current");
    setIfscCode("");
    loadAccounts();
    onAccountSaved?.(res.account);
  };

  const handleStartEdit = (acc: BusinessBankAccount) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(acc.id);
    setEditBankName(acc.bank_name);
    setEditDisplayName(acc.account_display_name);
    setEditMaskedNumber(acc.account_number_masked);
    setEditAccountType(acc.account_type);
    setEditIfscCode(acc.ifsc_code || "");
  };

  const handleSaveEdit = (id: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = updateBusinessBankAccount(
      id,
      {
        bank_name: editBankName,
        account_display_name: editDisplayName,
        account_number_masked: editMaskedNumber,
        account_type: editAccountType,
        ifsc_code: editIfscCode,
      },
      getActor()
    );
    if (!res.success || !res.account) {
      setErrorMsg(res.error || "Failed to update receiving bank account.");
      return;
    }
    setSuccessMsg(`Updated "${res.account.account_display_name}".`);
    setEditingId(null);
    loadAccounts();
    onAccountSaved?.(res.account);
  };

  const handleToggleActive = (acc: BusinessBankAccount) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = updateBusinessBankAccount(acc.id, { is_active: !acc.is_active }, getActor());
    if (!res.success) {
      setErrorMsg(res.error || "Failed to change account status.");
      return;
    }
    setSuccessMsg(`"${acc.account_display_name}" ${!acc.is_active ? "activated" : "deactivated"}.`);
    loadAccounts();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-emerald-50/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Manage Receiving Bank Accounts
              </h3>
              <p className="text-[11px] text-slate-500">
                Add, edit, or activate business bank accounts for UPI, NEFT/RTGS &amp; cheque deposits
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-4 text-xs flex-1">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Add New Receiving Bank Account */}
          <form onSubmit={handleAdd} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-emerald-700" />
              <span>Add New Receiving Bank Account</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bank Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. State Bank of India"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  data-testid="modal-bank-name"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Account Display Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SBI Cash Credit / Shop Current"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  data-testid="modal-acct-display"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Masked Account No <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. XXXX-6789 (or last 4 digits)"
                  value={maskedNumber}
                  onChange={(e) => setMaskedNumber(e.target.value)}
                  data-testid="modal-acct-masked"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as BusinessBankAccount["account_type"])}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="current">Current</option>
                    <option value="savings">Savings</option>
                    <option value="overdraft">Overdraft</option>
                    <option value="cc">CC</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">IFSC (opt.)</label>
                  <input
                    type="text"
                    placeholder="SBIN0001234"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="modal-add-bank-btn"
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add &amp; Use Account</span>
              </button>
            </div>
          </form>

          {/* Existing Receiving Bank Accounts */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-100">
            {accounts.map((acc) => {
              const isEditing = editingId === acc.id;
              if (isEditing) {
                return (
                  <div key={acc.id} className="p-3.5 bg-blue-50/60 space-y-2.5">
                    <div className="text-[11px] font-bold text-blue-900">
                      Editing: {acc.account_display_name}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editBankName}
                        onChange={(e) => setEditBankName(e.target.value)}
                        data-testid={`edit-bank-name-${acc.id}`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                        placeholder="Bank Name"
                      />
                      <input
                        type="text"
                        value={editDisplayName}
                        onChange={(e) => setEditDisplayName(e.target.value)}
                        data-testid={`edit-acct-display-${acc.id}`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                        placeholder="Account Display Name"
                      />
                      <input
                        type="text"
                        value={editMaskedNumber}
                        onChange={(e) => setEditMaskedNumber(e.target.value)}
                        data-testid={`edit-acct-masked-${acc.id}`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                        placeholder="XXXX-1234"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={editAccountType}
                          onChange={(e) => setEditAccountType(e.target.value as BusinessBankAccount["account_type"])}
                          className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="current">Current</option>
                          <option value="savings">Savings</option>
                          <option value="overdraft">Overdraft</option>
                          <option value="cc">CC</option>
                          <option value="other">Other</option>
                        </select>
                        <input
                          type="text"
                          value={editIfscCode}
                          onChange={(e) => setEditIfscCode(e.target.value)}
                          className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono uppercase"
                          placeholder="IFSC"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-slate-600 font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(acc.id)}
                        data-testid={`save-bank-edit-${acc.id}`}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div key={acc.id} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${acc.is_active ? "bg-emerald-500" : "bg-slate-300"}`} />
                      <span className="truncate">{acc.account_display_name}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${acc.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
                        {acc.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {acc.bank_name} · <span className="font-mono">{acc.account_number_masked}</span> · {acc.account_type.toUpperCase()}
                      {acc.ifsc_code ? ` · IFSC: ${acc.ifsc_code}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(acc)}
                      data-testid={`start-edit-bank-${acc.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(acc)}
                      className={`p-1.5 rounded-lg border ${
                        acc.is_active
                          ? "text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200"
                          : "text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200"
                      }`}
                      title={acc.is_active ? "Deactivate" : "Activate"}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
