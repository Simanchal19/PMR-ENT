"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { 
  getPayments, 
  getCustomers, 
  recordPayment, 
  updatePaymentReceipt,
  createCustomer,
  getPaymentModes,
  getBusinessBankAccounts,
  getUpiProviders,
  getPaymentConfirmedAmount,
  getPaymentPendingAmount,
  getNormalizedPaymentEntries,
  isPaymentEntryPending,
  getDetailedCollectionChannel,
  updatePaymentEntryStatus,
  getStoredUserRole
} from "@/lib/storage";
import {
  Payment,
  Customer,
  PaymentMode,
  PaymentModeOption,
  BusinessBankAccount,
  UpiProviderOption,
  ChequeStatus,
  PaymentEntryStatus,
} from "@/lib/types";
import { formatCurrency, formatDate, getTodayDateString, getDocumentSequenceKey } from "@/lib/utils";
import { getClientSession } from "@/lib/auth";
import { 
  Search, 
  Plus, 
  CreditCard, 
  X, 
  Check, 
  Layers, 
  Zap, 
  ChevronDown, 
  CheckCircle2, 
  AlertTriangle,
  Clock,
  ShieldAlert,
  Edit2,
} from "lucide-react";
import PaymentAllocationModal from "@/components/payments/PaymentAllocationModal";
import { PaymentModeManagerModal } from "@/components/admin/MasterCatalogModals";
import BankAccountManagerModal from "@/components/payments/BankAccountManagerModal";
import PaymentEntryCard, {
  DraftPaymentEntry,
  createDefaultDraftEntry,
  draftToPaymentEntry,
  paymentEntryToDraft,
  validateDraftEntry,
} from "@/components/payments/PaymentEntryFields";

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<string>("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPaymentForAlloc, setSelectedPaymentForAlloc] = useState<Payment | null>(null);
  const [showAllocModal, setShowAllocModal] = useState(false);

  // Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [payDate, setPayDate] = useState(getTodayDateString());
  const [receiptAmount, setReceiptAmount] = useState("");
  const [receiptAmountManual, setReceiptAmountManual] = useState(false);
  const [notes, setNotes] = useState("");
  const [draftEntries, setDraftEntries] = useState<DraftPaymentEntry[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);

  // Dynamic Master Modes, Bank Accounts & UPI Providers
  const [paymentModes, setPaymentModes] = useState<PaymentModeOption[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BusinessBankAccount[]>([]);
  const [upiProviders, setUpiProviders] = useState<UpiProviderOption[]>([]);
  const [showModesModal, setShowModesModal] = useState(false);
  const [bankModalTarget, setBankModalTarget] = useState<{
    entryLocalId: string;
    editAccountId?: string;
  } | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [canApproveStatus, setCanApproveStatus] = useState(false);
  const [customerParamHandled, setCustomerParamHandled] = useState(false);

  // Cheque / Pending entry status quick update modal
  const [statusModalTarget, setStatusModalTarget] = useState<{
    payment: Payment;
    entryId: string;
    mode: string;
    amount: number;
    currentChequeStatus?: ChequeStatus;
    currentPaymentStatus: PaymentEntryStatus;
    reference?: string;
  } | null>(null);
  const [nextChequeStatus, setNextChequeStatus] = useState<ChequeStatus>("cleared");
  const [nextPayStatus, setNextPayStatus] = useState<PaymentEntryStatus>("confirmed");
  const [nextDepositDate, setNextDepositDate] = useState(getTodayDateString());
  const [statusNote, setStatusNote] = useState("");

  useEffect(() => {
    if (customerParamHandled || customers.length === 0) return;
    if (typeof window !== "undefined") {
      const custId = new URLSearchParams(window.location.search).get("customer");
      if (custId) {
        const cust = customers.find((c) => c.id === custId);
        if (cust) {
          setSelectedCustomerId(cust.id);
          setCustomerSearch(cust.name);
          const banks = getBusinessBankAccounts().filter((b) => b.is_active);
          const upis = getUpiProviders().filter((u) => u.isActive);
          setDraftEntries([
            createDefaultDraftEntry("CASH", getTodayDateString(), upis[0]?.name || "PhonePe", banks[0]),
          ]);
          setReceiptAmount("");
          setReceiptAmountManual(false);
          setFormError(null);
          setShowAddModal(true);
        }
      }
    }
    setCustomerParamHandled(true);
  }, [customers, customerParamHandled]);

  const loadData = () => {
    setPayments(getPayments());
    const custs = getCustomers();
    setCustomers(custs);
    setPaymentModes(getPaymentModes());
    setBankAccounts(getBusinessBankAccounts());
    setUpiProviders(getUpiProviders());

    const session = getClientSession();
    const role = session?.user?.role || getStoredUserRole();
    setIsAdmin(role === "admin" || role === "owner");
    setCanApproveStatus(role === "owner" || role === "manager" || role === "admin");
  };

  useEffect(() => {
    loadData();
    window.addEventListener("tpm_data_updated", loadData);
    return () => window.removeEventListener("tpm_data_updated", loadData);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Dynamic party search: if user enters letter 'S', all parties starting with 'S' appear first
  const matchingCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) {
      const prioritized = [
        ...customers.filter((c) => c.is_unidentified || c.name.toUpperCase().includes("UNKNOWN")),
        ...customers.filter((c) => !c.is_unidentified && !c.name.toUpperCase().includes("UNKNOWN")),
      ];
      return prioritized.slice(0, 30);
    }

    const startsWith: Customer[] = [];
    const contains: Customer[] = [];

    for (const c of customers) {
      const name = c.name.toLowerCase();
      const phone = c.phone || "";
      const code = (c.code || "").toLowerCase();

      if (name.startsWith(q)) {
        startsWith.push(c);
      } else if (name.includes(q) || phone.includes(q) || code.includes(q)) {
        contains.push(c);
      }
    }

    return [...startsWith, ...contains].slice(0, 60);
  }, [customers, customerSearch]);

  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerSearch(c.name);
    setIsDropdownOpen(false);
  };

  const handleClearCustomer = () => {
    setSelectedCustomerId("");
    setCustomerSearch("");
    setIsDropdownOpen(true);
  };

  const handleSelectUnknownCustomer = () => {
    let unknownCust = customers.find(c => c.is_unidentified || c.name.toUpperCase().includes("UNKNOWN"));
    if (!unknownCust) {
      unknownCust = createCustomer({
        name: "UNKNOWN (RETAIL CASH)",
        is_unidentified: true,
        address: "Over-the-Counter",
        phone: "+91 98610 10000"
      });
      loadData();
    }
    handleSelectCustomer(unknownCust);
  };

  const handleCreateNewParty = (partyName: string) => {
    if (!partyName.trim()) return;
    const newCust = createCustomer({
      name: partyName.trim().toUpperCase()
    });
    loadData();
    handleSelectCustomer(newCust);
  };

  const handleOpenAddModal = () => {
    const today = getTodayDateString();
    const activeBanks = bankAccounts.filter((b) => b.is_active);
    const activeUpis = upiProviders.filter((u) => u.isActive);
    setEditingPayment(null);
    setSelectedCustomerId("");
    setCustomerSearch("");
    setIsDropdownOpen(false);
    setPayDate(today);
    setReceiptAmount("");
    setReceiptAmountManual(false);
    setNotes("");
    setFormError(null);
    setDraftEntries([
      createDefaultDraftEntry("CASH", today, activeUpis[0]?.name || "PhonePe", activeBanks[0]),
    ]);
    setShowAddModal(true);
  };

  const handleOpenEditModal = (pay: Payment) => {
    const fallbackDate = pay.payment_date || (pay.created_at ? pay.created_at.slice(0, 10) : getTodayDateString());
    const matchedCust =
      customers.find((c) => c.id === pay.customer_id) ||
      customers.find((c) => c.name.trim().toUpperCase() === (pay.customer_name || "").trim().toUpperCase());

    const normalized = getNormalizedPaymentEntries(pay);
    setEditingPayment(pay);
    setSelectedCustomerId(matchedCust?.id || pay.customer_id);
    setCustomerSearch(matchedCust?.name || pay.customer_name);
    setIsDropdownOpen(false);
    setPayDate(fallbackDate);
    setReceiptAmount(pay.amount ? String(pay.amount) : "");
    setReceiptAmountManual(true);
    setNotes(pay.notes || "");
    setFormError(null);
    setDraftEntries(normalized.map((e) => paymentEntryToDraft(e, fallbackDate)));
    setShowAddModal(true);
  };

  const entriesTotalAmount = useMemo(
    () =>
      Math.round(
        draftEntries.reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0) * 100
      ) / 100,
    [draftEntries]
  );

  const effectiveReceiptAmount = useMemo(() => {
    const manual = parseFloat(receiptAmount);
    if (receiptAmountManual) return Number.isFinite(manual) ? Math.round(manual * 100) / 100 : 0;
    if (receiptAmount.trim() !== "" && Number.isFinite(manual)) return Math.round(manual * 100) / 100;
    return entriesTotalAmount;
  }, [receiptAmount, receiptAmountManual, entriesTotalAmount]);

  const totalsDiff = Math.round((effectiveReceiptAmount - entriesTotalAmount) * 100) / 100;
  const hasReceiptMismatch =
    draftEntries.length > 0 &&
    (effectiveReceiptAmount > 0 || entriesTotalAmount > 0) &&
    Math.abs(totalsDiff) > 0.005;

  const handleUpdateDraftEntry = (localId: string, updated: DraftPaymentEntry) => {
    setFormError(null);
    setDraftEntries((prev) => {
      const next = prev.map((e) => (e.localId === localId ? updated : e));
      if (!receiptAmountManual && next.length === 1) {
        const singleAmt = parseFloat(next[0].amount);
        setReceiptAmount(Number.isFinite(singleAmt) && singleAmt > 0 ? next[0].amount : "");
      }
      return next;
    });
  };

  const handleAddDraftEntry = () => {
    setFormError(null);
    const activeBanks = bankAccounts.filter((b) => b.is_active);
    const activeUpis = upiProviders.filter((u) => u.isActive);
    const usedModes = new Set(draftEntries.map((d) => d.payment_mode));
    const suggestedMode: PaymentMode = !usedModes.has("UPI")
      ? "UPI"
      : !usedModes.has("BANK_TRANSFER")
      ? "BANK_TRANSFER"
      : !usedModes.has("CHEQUE")
      ? "CHEQUE"
      : "CASH";

    setDraftEntries((prev) => [
      ...prev,
      createDefaultDraftEntry(suggestedMode, payDate, activeUpis[0]?.name || "PhonePe", activeBanks[0]),
    ]);
  };

  const handleRemoveDraftEntry = (localId: string) => {
    setFormError(null);
    setDraftEntries((prev) => prev.filter((e) => e.localId !== localId));
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedCustomerId) {
      setFormError("Please select a customer / party name.");
      return;
    }
    const cust = customers.find((c) => c.id === selectedCustomerId);
    if (!cust) {
      setFormError("Selected customer record was not found.");
      return;
    }

    if (draftEntries.length === 0) {
      setFormError("Please add at least one payment entry.");
      return;
    }

    for (let i = 0; i < draftEntries.length; i++) {
      const err = validateDraftEntry(draftEntries[i], i);
      if (err) {
        setFormError(err);
        return;
      }
    }

    if (effectiveReceiptAmount <= 0) {
      setFormError("Total receipt amount must be greater than ₹0.");
      return;
    }

    if (Math.abs(effectiveReceiptAmount - entriesTotalAmount) > 0.005) {
      setFormError(
        `Receipt Total (${formatCurrency(effectiveReceiptAmount)}) does not match Payment Breakdown Total (${formatCurrency(entriesTotalAmount)}). Adjust entries or sync totals before saving.`
      );
      return;
    }

    try {
      const builtEntries = draftEntries.map((d) => draftToPaymentEntry(d, bankAccounts));
      const derivedRef =
        builtEntries
          .map((x) => x.transaction_reference || x.cheque_number)
          .filter(Boolean)
          .join(", ") || undefined;

      if (editingPayment) {
        const res = updatePaymentReceipt(editingPayment.id, {
          customer_id: cust.id,
          customer_name: cust.name,
          payment_date: payDate,
          amount: effectiveReceiptAmount,
          payment_mode: builtEntries[0].payment_mode,
          reference_number: derivedRef,
          notes: notes.trim() || undefined,
          entries: builtEntries,
        });
        if (!res.success) {
          setFormError(res.error || "Failed to update payment receipt.");
          return;
        }
      } else {
        recordPayment({
          customer_id: cust.id,
          customer_name: cust.name,
          payment_date: payDate,
          amount: effectiveReceiptAmount,
          payment_mode: builtEntries[0].payment_mode,
          reference_number: derivedRef,
          notes: notes.trim() || undefined,
          entries: builtEntries,
        });
      }

      setShowAddModal(false);
      setEditingPayment(null);
      setSelectedCustomerId("");
      setCustomerSearch("");
      setReceiptAmount("");
      setReceiptAmountManual(false);
      setDraftEntries([]);
      setNotes("");
      setFormError(null);
    } catch (err: any) {
      setFormError(err?.message || "Failed to save payment receipt.");
    }
  };

  const handleSaveEntryStatusUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalTarget) return;
    const isCheque = statusModalTarget.mode.toUpperCase() === "CHEQUE";
    const res = updatePaymentEntryStatus({
      paymentId: statusModalTarget.payment.id,
      entryId: statusModalTarget.entryId,
      ...(isCheque ? { cheque_status: nextChequeStatus, deposit_date: nextDepositDate || undefined } : { payment_status: nextPayStatus }),
      notes: statusNote || undefined,
    });
    if (!res.success) {
      alert(res.error || "Failed to update payment status.");
      return;
    }
    setStatusModalTarget(null);
    setStatusNote("");
  };

  const filtered = payments.filter((p) => {
    const confirmedAmt = getPaymentConfirmedAmount(p);
    const pendingAmt = getPaymentPendingAmount(p);
    const allocated = (p.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
    const unallocated = Math.max(0, confirmedAmt - allocated);
    const entries = getNormalizedPaymentEntries(p);

    const matchesMode =
      modeFilter === "ALL"
        ? true
        : modeFilter === "UNALLOCATED"
        ? unallocated > 0.005
        : modeFilter === "PENDING"
        ? pendingAmt > 0.005
        : modeFilter === "BANK"
        ? entries.some((e) => getDetailedCollectionChannel(e.payment_mode) === "bank")
        : modeFilter === "CARD"
        ? entries.some((e) => getDetailedCollectionChannel(e.payment_mode) === "card")
        : entries.some((e) => (e.payment_mode || "").toUpperCase().trim() === modeFilter);

    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.customer_name.toLowerCase().includes(q) ||
      p.receipt_number.toLowerCase().includes(q) ||
      (p.reference_number && p.reference_number.toLowerCase().includes(q)) ||
      entries.some(
        (e) =>
          (e.payment_mode || "").toLowerCase().includes(q) ||
          (e.provider || "").toLowerCase().includes(q) ||
          (e.bank_name || "").toLowerCase().includes(q) ||
          (e.cheque_number || "").toLowerCase().includes(q) ||
          (e.transaction_reference || "").toLowerCase().includes(q)
      );
    return matchesMode && matchesSearch;
  }).sort((a, b) => {
    const dCmp = (b.payment_date || b.created_at || "").localeCompare(
      a.payment_date || a.created_at || ""
    );
    if (dCmp !== 0) return dCmp;
    const seqCmp =
      getDocumentSequenceKey(b.receipt_number) - getDocumentSequenceKey(a.receipt_number);
    if (seqCmp !== 0) return seqCmp;
    return (b.created_at || "").localeCompare(a.created_at || "");
  });

  const totalConfirmedCollected = filtered.reduce((acc, p) => acc + getPaymentConfirmedAmount(p), 0);
  const totalPendingCollected = filtered.reduce((acc, p) => acc + getPaymentPendingAmount(p), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Payments Received & Collections
          </h1>
          <p className="text-sm text-slate-500">
            {filtered.length} receipts • Confirmed: <strong className="text-emerald-700">{formatCurrency(totalConfirmedCollected)}</strong>
            {totalPendingCollected > 0 && (
              <span> • Pending / Uncleared: <strong className="text-amber-600">{formatCurrency(totalPendingCollected)}</strong></span>
            )}
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          data-testid="open-record-payment-btn"
          className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition-colors"
        >
          <CreditCard className="w-4 h-4" />
          <span>Record Payment</span>
        </button>
      </div>

      {/* Mode Filters & Search */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex flex-wrap bg-slate-100 p-1 rounded-lg text-xs font-semibold gap-0.5">
          {[
            { code: "ALL", label: "All" },
            { code: "UNALLOCATED", label: "Unallocated" },
            { code: "PENDING", label: "Pending / Uncleared" },
            { code: "CASH", label: "Cash" },
            { code: "UPI", label: "UPI" },
            { code: "BANK", label: "Bank / NEFT / RTGS" },
            { code: "CARD", label: "Card" },
            { code: "CHEQUE", label: "Cheque" },
          ].map((m) => (
            <button
              key={m.code}
              onClick={() => setModeFilter(m.code)}
              className={`px-3 py-1.5 rounded-md transition-all whitespace-nowrap ${
                modeFilter === m.code ? "bg-white text-emerald-700 shadow-2xs font-bold" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search party, receipt, UTR, cheque..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Table (Desktop) & Cards (Mobile) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-2.5">Receipt No</th>
                <th className="py-2.5 px-2.5">Date</th>
                <th className="py-2.5 px-2.5">Customer</th>
                <th className="py-2.5 px-2.5">Mode &amp; Breakdown</th>
                <th className="py-2.5 px-2.5">Ref / UTR</th>
                <th className="py-2.5 px-2.5 text-right">Amount</th>
                <th className="py-2.5 px-2.5">Status</th>
                <th className="py-2.5 px-2.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs font-medium">
                    No payment receipts found. Click &quot;Record Payment&quot; to log your first collection.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 60).map((pay) => {
                  const confirmedAmt = getPaymentConfirmedAmount(pay);
                  const pendingAmt = getPaymentPendingAmount(pay);
                  const allocated = (pay.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
                  const unallocated = Math.max(0, confirmedAmt - allocated);
                  const isFullyAllocated = confirmedAmt > 0 && unallocated <= 0.005;
                  const entries = getNormalizedPaymentEntries(pay);
                  const actionEntry = entries.find((e) => isPaymentEntryPending(e));

                  return (
                    <tr key={pay.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-2.5 font-mono font-bold text-emerald-700 whitespace-nowrap">
                        {pay.receipt_number}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-500 font-medium whitespace-nowrap">
                        {formatDate(pay.payment_date)}
                      </td>
                      <td className="py-2.5 px-2.5 font-bold text-slate-900">
                        {pay.customer_name}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="flex flex-wrap gap-1 max-w-[235px]">
                          {entries.map((ent) => {
                            const m = (ent.payment_mode || "").toUpperCase();
                            const badgeCls =
                              m === "CASH"
                                ? "bg-amber-100 text-amber-800"
                                : m === "UPI" || m.includes("UPI")
                                ? "bg-blue-100 text-blue-800"
                                : m === "CHEQUE"
                                ? ent.cheque_status === "cleared"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : ent.cheque_status === "bounced"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-orange-100 text-orange-800"
                                : "bg-purple-100 text-purple-800";
                            return (
                              <span key={ent.id} className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${badgeCls}`}>
                                <span>{ent.payment_mode}</span>
                                {ent.provider && <span>· {ent.provider}</span>}
                                {ent.cheque_status && <span>({ent.cheque_status})</span>}
                                {entries.length > 1 && <span>· {formatCurrency(ent.amount)}</span>}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[10px] text-slate-500 max-w-[110px] truncate" title={pay.reference_number || ""}>
                        {pay.reference_number ||
                          entries.map((e) => e.cheque_number || e.transaction_reference).filter(Boolean).join(", ") ||
                          "—"}
                      </td>
                      <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <div className="font-black text-slate-900 text-xs sm:text-sm">{formatCurrency(pay.amount)}</div>
                        {pendingAmt > 0 && (
                          <div className="text-[10px] font-bold text-amber-600">
                            Conf: {formatCurrency(confirmedAmt)} · Pend: {formatCurrency(pendingAmt)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        {confirmedAmt <= 0.005 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            <Clock className="w-3 h-3" />
                            Pending Clear
                          </span>
                        ) : isFullyAllocated ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Fully Allocated
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              {unallocated >= confirmedAmt - 0.005 ? "Unallocated" : "Partial"}
                            </span>
                            <div className="text-[10px] font-bold text-emerald-700">
                              {formatCurrency(unallocated)} credit
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          <button
                            type="button"
                            disabled={confirmedAmt <= 0.005 && (pay.allocations || []).length === 0}
                            onClick={() => {
                              setSelectedPaymentForAlloc(pay);
                              setShowAllocModal(true);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold transition-colors border disabled:opacity-40 disabled:cursor-not-allowed ${
                              !isFullyAllocated && confirmedAmt > 0
                                ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                                : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200 font-semibold text-[11px]"
                            }`}
                          >
                            <Layers className="w-3 h-3" />
                            <span>{!isFullyAllocated && confirmedAmt > 0 ? "Allocate" : "History"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(pay)}
                            data-testid={`edit-receipt-${pay.receipt_number}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                            title="Edit Payment Receipt"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          {canApproveStatus && actionEntry && (
                            <button
                              type="button"
                              onClick={() => {
                                setStatusModalTarget({
                                  payment: pay,
                                  entryId: actionEntry.id,
                                  mode: actionEntry.payment_mode,
                                  amount: actionEntry.amount,
                                  currentChequeStatus: actionEntry.cheque_status,
                                  currentPaymentStatus: actionEntry.payment_status,
                                  reference: actionEntry.cheque_number || actionEntry.transaction_reference,
                                });
                                setNextChequeStatus(
                                  actionEntry.cheque_status === "received"
                                    ? "deposited"
                                    : actionEntry.cheque_status === "deposited"
                                    ? "cleared"
                                    : actionEntry.cheque_status || "cleared"
                                );
                                setNextPayStatus(
                                  actionEntry.payment_status === "pending" ? "confirmed" : actionEntry.payment_status
                                );
                                setNextDepositDate(actionEntry.deposit_date || getTodayDateString());
                                setStatusNote("");
                              }}
                              data-testid={`update-status-${pay.receipt_number}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors"
                              title="Update Cheque / Verification Status"
                            >
                              <ShieldAlert className="w-3 h-3" />
                              <span>Status</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No payment receipts found.
            </div>
          ) : (
            filtered.slice(0, 60).map((pay) => {
              const confirmedAmt = getPaymentConfirmedAmount(pay);
              const pendingAmt = getPaymentPendingAmount(pay);
              const allocated = (pay.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
              const unallocated = Math.max(0, confirmedAmt - allocated);
              const isFullyAllocated = confirmedAmt > 0 && unallocated <= 0.005;
              const entries = getNormalizedPaymentEntries(pay);
              const actionEntry = entries.find((e) => isPaymentEntryPending(e));

              return (
                <div key={pay.id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-emerald-700">{pay.receipt_number}</span>
                      <span className="text-slate-400 mx-1.5">•</span>
                      <span className="text-slate-500">{formatDate(pay.payment_date)}</span>
                      <div className="font-bold text-slate-900 text-sm mt-0.5">{pay.customer_name}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-slate-900 text-sm">{formatCurrency(pay.amount)}</div>
                      {pendingAmt > 0 && (
                        <div className="text-[10px] font-bold text-amber-600">
                          Pending: {formatCurrency(pendingAmt)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {entries.map((ent) => (
                      <span key={ent.id} className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {ent.payment_mode}
                        {ent.provider ? ` · ${ent.provider}` : ""}
                        {ent.cheque_status ? ` (${ent.cheque_status})` : ""}
                        {entries.length > 1 ? ` · ${formatCurrency(ent.amount)}` : ""}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {confirmedAmt <= 0 ? "Pending Clear" : isFullyAllocated ? "Fully Allocated" : `${formatCurrency(unallocated)} credit`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={confirmedAmt <= 0.005 && (pay.allocations || []).length === 0}
                        onClick={() => {
                          setSelectedPaymentForAlloc(pay);
                          setShowAllocModal(true);
                        }}
                        className="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 disabled:opacity-40"
                      >
                        {!isFullyAllocated && confirmedAmt > 0 ? "Allocate" : "History"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(pay)}
                        data-testid={`mobile-edit-receipt-${pay.receipt_number}`}
                        className="px-2.5 py-1 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      {canApproveStatus && actionEntry && (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusModalTarget({
                              payment: pay,
                              entryId: actionEntry.id,
                              mode: actionEntry.payment_mode,
                              amount: actionEntry.amount,
                              currentChequeStatus: actionEntry.cheque_status,
                              currentPaymentStatus: actionEntry.payment_status,
                              reference: actionEntry.cheque_number || actionEntry.transaction_reference,
                            });
                            setNextChequeStatus(actionEntry.cheque_status || "cleared");
                            setNextPayStatus("confirmed");
                            setNextDepositDate(actionEntry.deposit_date || getTodayDateString());
                            setStatusNote("");
                          }}
                          className="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                        >
                          Status
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Record / Edit Multi-Mode Payment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[93vh]">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/80 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  {editingPayment ? `Edit Payment Receipt · ${editingPayment.receipt_number}` : "Record Payment Receipt"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {editingPayment
                    ? "Modify date, payment modes, cash denominations, references or notes with automatic ledger reconciliation"
                    : "Supports cash denominations, UPI, bank transfer, cards, cheque clearing & split payments"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingPayment(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="flex flex-col flex-1 min-h-0">
              <div className="overflow-y-auto p-4 sm:p-5 space-y-3.5 text-xs flex-1 min-h-0">
                {formError && (
                  <div
                    data-testid="payment-form-error"
                    className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* LEFT PANEL: Customer, Receipt Summary & Breakdown */}
                  <div className="lg:col-span-4 space-y-3">
                    {/* Searchable Combobox for Customer */}
                    <div className="relative p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2" ref={dropdownRef}>
                      <div className="flex items-center justify-between gap-2 min-h-[20px]">
                        <label className="font-semibold text-slate-700">
                          Customer / Party <span className="text-rose-500">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleSelectUnknownCustomer}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition-colors"
                        >
                          <Zap className="w-3 h-3 text-amber-500" />
                          <span>Quick: Retail</span>
                        </button>
                      </div>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={customerSearch}
                          onFocus={() => setIsDropdownOpen(true)}
                          onChange={(e) => {
                            setCustomerSearch(e.target.value);
                            setSelectedCustomerId("");
                            setIsDropdownOpen(true);
                          }}
                          placeholder="Type party name (e.g. type 'S' for Sahu, Shree...)"
                          className={`w-full h-9 pl-8 pr-8 text-xs rounded-lg border font-semibold bg-white transition-all focus:outline-none focus:ring-2 ${
                            selectedCustomerId
                              ? "border-emerald-400 ring-1 ring-emerald-500/20 text-slate-900"
                              : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500/20 text-slate-800"
                          }`}
                        />

                        {customerSearch ? (
                          <button
                            type="button"
                            onClick={handleClearCustomer}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100"
                            title="Clear customer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        )}
                      </div>

                      {/* Autocomplete Dropdown */}
                      {isDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white rounded-xl border border-slate-200 shadow-2xl max-h-52 overflow-y-auto divide-y divide-slate-100">
                          <div className="p-1.5 bg-slate-50 text-[10px] font-semibold text-slate-500 flex items-center justify-between border-b border-slate-200 sticky top-0">
                            <span>Matching Customers ({matchingCustomers.length})</span>
                            <span className="text-[10px] text-slate-400">Click to select</span>
                          </div>

                          {customerSearch.trim() && !customers.some(c => c.name.toLowerCase() === customerSearch.trim().toLowerCase()) && (
                            <div className="p-2 bg-blue-50/80 border-b border-blue-100 flex items-center justify-between gap-2">
                              <span className="text-[11px] text-blue-900 font-medium truncate">
                                New party: <strong className="font-bold">&quot;{customerSearch.trim().toUpperCase()}&quot;</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCreateNewParty(customerSearch)}
                                className="shrink-0 px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold shadow-xs transition-colors"
                              >
                                + Add New Party
                              </button>
                            </div>
                          )}

                          {matchingCustomers.length > 0 ? (
                            matchingCustomers.map((c) => {
                              const isMatchPrefix = customerSearch.trim() && c.name.toLowerCase().startsWith(customerSearch.trim().toLowerCase());
                              return (
                                <button
                                  type="button"
                                  key={c.id}
                                  onClick={() => handleSelectCustomer(c)}
                                  className={`w-full text-left p-2 hover:bg-emerald-50/80 transition-colors flex items-center justify-between text-xs ${
                                    selectedCustomerId === c.id ? "bg-emerald-50 font-bold" : ""
                                  }`}
                                >
                                  <div>
                                    <div className="font-bold text-slate-900">
                                      <span className={isMatchPrefix ? "text-emerald-700 underline underline-offset-2" : ""}>
                                        {c.name}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                      {c.phone && <span>📞 {c.phone}</span>}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0 ml-2">
                                    <span className={`text-[10px] font-semibold ${c.current_balance > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                      Due: {formatCurrency(c.current_balance)}
                                    </span>
                                  </div>
                                </button>
                              );
                            })
                          ) : customerSearch.trim() ? (
                            <div className="p-3 text-center text-xs text-slate-500">
                              <p>No customer found matching &quot;<strong>{customerSearch}</strong>&quot;.</p>
                              <button
                                type="button"
                                onClick={() => handleCreateNewParty(customerSearch)}
                                className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-[11px] font-bold shadow-xs transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Create &quot;{customerSearch.trim().toUpperCase()}&quot;</span>
                              </button>
                            </div>
                          ) : (
                            <div className="p-3 text-center text-xs text-slate-400">
                              <p className="font-semibold text-slate-600">No customer accounts yet.</p>
                            </div>
                          )}
                        </div>
                      )}

                      {selectedCustomer && (
                        <div className="flex items-center justify-between px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>Verified Party</span>
                          </span>
                          <span className={`font-bold ${selectedCustomer.current_balance > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                            Bal: {formatCurrency(selectedCustomer.current_balance)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Receipt Date & Total Amount */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1 min-h-[18px]">
                          Receipt Date <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          max={getTodayDateString()}
                          value={payDate}
                          onChange={(e) => setPayDate(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white font-semibold"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1 min-h-[18px]">
                          <label className="font-semibold text-slate-700">
                            Total Receipt (₹) <span className="text-rose-500">*</span>
                          </label>
                          {entriesTotalAmount > 0 && hasReceiptMismatch && (
                            <button
                              type="button"
                              onClick={() => {
                                setReceiptAmount(entriesTotalAmount.toFixed(2));
                                setReceiptAmountManual(false);
                              }}
                              className="text-[10px] font-bold text-emerald-700 hover:underline"
                            >
                              Match {formatCurrency(entriesTotalAmount)}
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          placeholder="0.00"
                          value={receiptAmountManual ? receiptAmount : receiptAmount || (entriesTotalAmount > 0 ? entriesTotalAmount.toString() : "")}
                          onChange={(e) => {
                            setReceiptAmount(e.target.value);
                            setReceiptAmountManual(e.target.value.trim() !== "");
                            setFormError(null);
                          }}
                          data-testid="receipt-total-input"
                          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-black text-emerald-700"
                        />
                      </div>
                    </div>

                    {/* Live Receipt Breakdown Card */}
                    <div
                      className={`p-3 rounded-xl border space-y-2 ${
                        hasReceiptMismatch
                          ? "bg-rose-50 border-rose-300"
                          : "bg-emerald-50/70 border-emerald-200"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
                        <span>Live Receipt Breakdown</span>
                        <span className="text-emerald-700" data-testid="entries-sum-display">
                          {formatCurrency(entriesTotalAmount)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {draftEntries.map((d, idx) => {
                          const amt = parseFloat(d.amount) || 0;
                          const isPend =
                            d.payment_mode === "CHEQUE"
                              ? d.cheque_status !== "cleared" && d.cheque_status !== "bounced"
                              : d.payment_status === "pending";
                          return (
                            <span
                              key={d.localId}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isPend
                                  ? "bg-amber-50 border-amber-200 text-amber-800"
                                  : d.payment_status === "failed" || d.cheque_status === "bounced"
                                  ? "bg-rose-50 border-rose-200 text-rose-700"
                                  : "bg-white border-emerald-200 text-emerald-800"
                              }`}
                            >
                              #{idx + 1} {d.payment_mode}: {formatCurrency(amt)}
                              {isPend ? " [Pending]" : ""}
                            </span>
                          );
                        })}
                      </div>

                      {hasReceiptMismatch && (
                        <div data-testid="receipt-total-mismatch" className="text-[11px] font-bold text-rose-700 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Total of payment entries ({formatCurrency(entriesTotalAmount)}) must equal Receipt Total ({formatCurrency(effectiveReceiptAmount)}). Difference: {formatCurrency(Math.abs(totalsDiff))}.
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Receipt Notes */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <label className="block font-semibold text-slate-700 mb-1">Receipt Notes (optional)</label>
                      <input
                        type="text"
                        placeholder="Optional remarks for ledger / accountant..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  {/* RIGHT PANEL: Payment Entries */}
                  <div className="lg:col-span-8 space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                        Payment Entries ({draftEntries.length})
                      </div>
                      <button
                        type="button"
                        onClick={handleAddDraftEntry}
                        data-testid="add-payment-mode-btn"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shadow-xs transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Payment Mode</span>
                      </button>
                    </div>

                    {draftEntries.map((entry, idx) => (
                      <PaymentEntryCard
                        key={entry.localId}
                        index={idx}
                        entry={entry}
                        canRemove={draftEntries.length > 1}
                        paymentModes={paymentModes}
                        upiProviders={upiProviders}
                        bankAccounts={bankAccounts}
                        isAdmin={isAdmin}
                        onChange={(updated) => handleUpdateDraftEntry(entry.localId, updated)}
                        onRemove={() => handleRemoveDraftEntry(entry.localId)}
                        onOpenManageModes={() => setShowModesModal(true)}
                        onOpenManageBankAccounts={(accountId, editMode) =>
                          setBankModalTarget({
                            entryLocalId: entry.localId,
                            editAccountId: editMode ? accountId : undefined,
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row justify-end gap-2 shrink-0 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingPayment(null);
                  }}
                  className="px-4 py-2 border border-slate-200 bg-white rounded-lg text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-payment-receipt-btn"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-sm inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingPayment ? "Update Receipt & Reconcile Ledger" : "Save Receipt & Credit Ledger"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cheque / Pending Verification Status Modal */}
      {statusModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Update Payment Status</h3>
                <p className="text-[11px] text-slate-500">
                  {statusModalTarget.payment.receipt_number} • {statusModalTarget.mode} • {formatCurrency(statusModalTarget.amount)}
                </p>
              </div>
              <button onClick={() => setStatusModalTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntryStatusUpdate} className="space-y-3 text-xs">
              {statusModalTarget.mode.toUpperCase() === "CHEQUE" ? (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cheque Clearing Status</label>
                    <select
                      value={nextChequeStatus}
                      onChange={(e) => setNextChequeStatus(e.target.value as ChequeStatus)}
                      data-testid="modal-cheque-status-select"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                    >
                      <option value="received">Received (Not Deposited)</option>
                      <option value="deposited">Deposited in Bank (In Clearing)</option>
                      <option value="cleared">Cleared (Credit Bank &amp; Customer Ledger)</option>
                      <option value="bounced">Bounced / Dishonored</option>
                    </select>
                  </div>
                  {nextChequeStatus === "deposited" && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Deposit Date</label>
                      <input
                        type="date"
                        value={nextDepositDate}
                        onChange={(e) => setNextDepositDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Verification Status</label>
                  <select
                    value={nextPayStatus}
                    onChange={(e) => setNextPayStatus(e.target.value as PaymentEntryStatus)}
                    data-testid="modal-payment-status-select"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                  >
                    <option value="confirmed">Confirmed (Credited)</option>
                    <option value="pending">Pending Confirmation</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Audit Note (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Cleared via SBI Clearing batch #42"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusModalTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-status-update-btn"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Update &amp; Reconcile Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Allocation Modal */}
      {showAllocModal && (
        <PaymentAllocationModal
          isOpen={showAllocModal}
          onClose={() => {
            setShowAllocModal(false);
            setSelectedPaymentForAlloc(null);
          }}
          payment={selectedPaymentForAlloc}
          onSuccess={loadData}
        />
      )}

      {/* Admin Payment Modes Manager */}
      <PaymentModeManagerModal
        isOpen={showModesModal}
        onClose={() => setShowModesModal(false)}
        onModeCreated={(m) => {
          setDraftEntries((prev) =>
            prev.length > 0 ? prev.map((e, i) => (i === 0 ? { ...e, payment_mode: m.code as PaymentMode } : e)) : prev
          );
        }}
      />

      {/* Owner/Admin Receiving Bank Account Add/Edit Modal */}
      <BankAccountManagerModal
        isOpen={!!bankModalTarget}
        initialEditAccountId={bankModalTarget?.editAccountId}
        onClose={() => setBankModalTarget(null)}
        onAccountSaved={(acc) => {
          loadData();
          if (bankModalTarget?.entryLocalId) {
            setDraftEntries((prev) =>
              prev.map((e) =>
                e.localId === bankModalTarget.entryLocalId
                  ? {
                      ...e,
                      receiving_account_id: acc.id,
                      bank_name: acc.bank_name,
                    }
                  : e
              )
            );
          }
        }}
      />
    </div>
  );
}
