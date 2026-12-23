"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BadgePercent,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Edit2,
  ExternalLink,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  calculateCustomerOutstanding,
  createCustomer,
  createCustomerDiscount,
  deleteCustomerDiscount,
  getCustomerDiscounts,
  getCustomers,
  updateCustomerDiscount,
} from "@/lib/storage";
import { Customer, CustomerDiscount } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { formatDisplayDate, getTodayYMD, validateTransactionDate } from "@/lib/dateUtils";
import { flushPendingErpSync } from "@/lib/erpSync";
import { getClientSession } from "@/lib/auth";

export default function DiscountsPage() {
  const todayYMD = getTodayYMD();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [discounts, setDiscounts] = useState<CustomerDiscount[]>([]);
  const [outstandingMap, setOutstandingMap] = useState<Map<string, number>>(new Map());

  // Form state
  const [editingDiscount, setEditingDiscount] = useState<CustomerDiscount | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const customerDropdownRef = useRef<HTMLDivElement>(null);

  const [discountAmount, setDiscountAmount] = useState("");
  const [discountDate, setDiscountDate] = useState(todayYMD);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successBanner, setSuccessBanner] = useState<{
    voucherNo: string;
    customerName: string;
    amount: number;
    isEdit: boolean;
  } | null>(null);

  // Filter & Delete state
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [discountToDelete, setDiscountToDelete] = useState<CustomerDiscount | null>(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);

  const loadData = () => {
    const custList = getCustomers().filter((c) => c.is_active !== false);
    const discList = getCustomerDiscounts().filter((d) => d.status !== "voided");
    const summary = calculateCustomerOutstanding();

    const balMap = new Map<string, number>();
    for (const r of summary.rows) {
      balMap.set(r.customer_id, r.net_balance);
    }

    setCustomers(custList);
    setDiscounts(
      [...discList].sort((a, b) => {
        const dCmp = (b.discount_date || "").localeCompare(a.discount_date || "");
        if (dCmp !== 0) return dCmp;
        return (b.created_at || "").localeCompare(a.created_at || "");
      })
    );
    setOutstandingMap(balMap);
  };

  useEffect(() => {
    loadData();
    window.addEventListener("tpm_data_updated", loadData);
    window.addEventListener("storage", loadData);
    return () => {
      window.removeEventListener("tpm_data_updated", loadData);
      window.removeEventListener("storage", loadData);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        customerDropdownRef.current &&
        !customerDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCustomerDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const matchingCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) {
      return [
        ...customers.filter(
          (c) => c.is_unidentified || c.name.toUpperCase().includes("UNKNOWN")
        ),
        ...customers.filter(
          (c) => !c.is_unidentified && !c.name.toUpperCase().includes("UNKNOWN")
        ),
      ].slice(0, 60);
    }
    const startsWith: Customer[] = [];
    const contains: Customer[] = [];
    for (const c of customers) {
      const name = c.name.toLowerCase();
      const phone = c.phone || "";
      const code = (c.code || "").toLowerCase();
      if (name.startsWith(q)) {
        startsWith.push(c);
      } else if (
        name.includes(q) ||
        phone.includes(q) ||
        code.includes(q) ||
        (c.is_unidentified &&
          ("retail".includes(q) || "cash".includes(q) || "unknown".includes(q)))
      ) {
        contains.push(c);
      }
    }
    return [...startsWith, ...contains].slice(0, 60);
  }, [customers, customerSearch]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const selectedCustomerBalance = useMemo(() => {
    if (!selectedCustomer) return 0;
    return outstandingMap.get(selectedCustomer.id) ?? selectedCustomer.current_balance ?? 0;
  }, [selectedCustomer, outstandingMap]);

  const numericDiscountAmount = parseFloat(discountAmount) || 0;
  const projectedBalanceAfterDiscount = useMemo(() => {
    if (!selectedCustomer) return 0;
    const base = editingDiscount && editingDiscount.customer_id === selectedCustomer.id
      ? selectedCustomerBalance + (editingDiscount.amount || 0)
      : selectedCustomerBalance;
    return Math.round((base - numericDiscountAmount) * 100) / 100;
  }, [selectedCustomer, selectedCustomerBalance, numericDiscountAmount, editingDiscount]);

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerSearch(c.name);
    setIsCustomerDropdownOpen(false);
    setFormError(null);
  };

  const handleSelectUnknownCustomer = () => {
    let unknownCust = customers.find(
      (c) => c.is_unidentified || c.name.toUpperCase().includes("UNKNOWN")
    );
    if (!unknownCust) {
      unknownCust = createCustomer({
        name: "UNKNOWN (RETAIL CASH)",
        is_unidentified: true,
        address: "Over-the-Counter",
        phone: "+91 98610 10000",
      });
      loadData();
    }
    handleSelectCustomer(unknownCust);
  };

  const resetForm = () => {
    setEditingDiscount(null);
    setSelectedCustomerId("");
    setCustomerSearch("");
    setIsCustomerDropdownOpen(false);
    setDiscountAmount("");
    setDiscountDate(todayYMD);
    setReason("");
    setNotes("");
    setFormError(null);
  };

  const handleStartEdit = (disc: CustomerDiscount) => {
    setEditingDiscount(disc);
    setSelectedCustomerId(disc.customer_id);
    setCustomerSearch(disc.customer_name);
    setIsCustomerDropdownOpen(false);
    setDiscountAmount(String(disc.amount));
    setDiscountDate(disc.discount_date || todayYMD);
    setReason(disc.reason || "");
    setNotes(disc.notes || "");
    setFormError(null);
    setSuccessBanner(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError(null);

    if (!selectedCustomerId || !selectedCustomer) {
      setFormError("Please choose a customer name from the dropdown list.");
      return;
    }

    const amt = Math.round((parseFloat(discountAmount) || 0) * 100) / 100;
    if (!(amt > 0)) {
      setFormError("Please enter a valid discount amount greater than ₹0.");
      return;
    }

    const dateCheck = validateTransactionDate(discountDate, {
      label: "Discount Date",
      allowFuture: false,
    });
    if (!dateCheck.ok) {
      setFormError(dateCheck.error || "Invalid discount date.");
      return;
    }

    const session = getClientSession();
    const actor = session?.user?.fullName || session?.user?.username || "System User";

    setIsSaving(true);
    try {
      if (editingDiscount) {
        const res = updateCustomerDiscount(
          editingDiscount.id,
          {
            customer_id: selectedCustomer.id,
            customer_name: selectedCustomer.name,
            discount_date: dateCheck.ymd,
            amount: amt,
            reason: reason.trim() || undefined,
            notes: notes.trim() || undefined,
          },
          actor
        );
        if (!res.success || !res.discount) {
          setFormError(res.error || "Failed to update discount.");
          return;
        }
        await flushPendingErpSync();
        setSuccessBanner({
          voucherNo: res.discount.discount_number,
          customerName: res.discount.customer_name,
          amount: res.discount.amount,
          isEdit: true,
        });
        resetForm();
        loadData();
        return;
      }

      const created = createCustomerDiscount(
        {
          customer_id: selectedCustomer.id,
          customer_name: selectedCustomer.name,
          discount_date: dateCheck.ymd,
          amount: amt,
          reason: reason.trim() || undefined,
          notes: notes.trim() || undefined,
        },
        actor
      );

      await flushPendingErpSync();
      setSuccessBanner({
        voucherNo: created.discount_number,
        customerName: created.customer_name,
        amount: created.amount,
        isEdit: false,
      });
      resetForm();
      loadData();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!discountToDelete || !deleteConfirmed) return;
    const session = getClientSession();
    const actor = session?.user?.fullName || session?.user?.username || "System User";
    const res = deleteCustomerDiscount(discountToDelete.id, actor);
    if (!res.success) {
      alert(res.error || "Failed to delete discount.");
      return;
    }
    await flushPendingErpSync();
    setDiscountToDelete(null);
    setDeleteConfirmed(false);
    loadData();
  };

  const filteredDiscounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return discounts.filter((d) => {
      if (dateFilter && d.discount_date !== dateFilter) return false;
      if (!q) return true;
      return (
        d.customer_name.toLowerCase().includes(q) ||
        d.discount_number.toLowerCase().includes(q) ||
        (d.reason || "").toLowerCase().includes(q) ||
        (d.notes || "").toLowerCase().includes(q)
      );
    });
  }, [discounts, searchQuery, dateFilter]);

  const metrics = useMemo(() => {
    const totalAmount = filteredDiscounts.reduce((sum, d) => sum + (d.amount || 0), 0);
    const uniqueCustomers = new Set(
      filteredDiscounts.map((d) => d.customer_id || d.customer_name)
    ).size;
    return {
      totalAmount: Math.round(totalAmount * 100) / 100,
      count: filteredDiscounts.length,
      uniqueCustomers,
    };
  }, [filteredDiscounts]);

  return (
    <div className="w-full max-w-[1440px] mx-auto space-y-5 pb-20 md:pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5EAF0]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#14263D] text-white flex items-center justify-center shadow-xs shrink-0">
            <BadgePercent className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[#14263D] tracking-tight truncate">
              Customer Discounts
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Choose a customer and enter the discount amount given — automatically adjusts customer ledger balance
            </p>
          </div>
        </div>
        <Link
          href="/customers"
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5EAF0] bg-white hover:bg-slate-50 text-xs font-bold text-[#14263D] transition-colors shrink-0"
        >
          <Users className="w-3.5 h-3.5" />
          <span>Customers &amp; Ledger</span>
          <ExternalLink className="w-3 h-3 text-slate-400" />
        </Link>
      </div>

      {/* Confirmation Banner */}
      {successBanner && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="font-bold">
                Discount #{successBanner.voucherNo}{" "}
                {successBanner.isEdit ? "updated" : "saved"}!
              </span>{" "}
              <span>
                {formatCurrency(successBanner.amount)} discount credited to{" "}
                <strong>{successBanner.customerName}</strong> and synced to Supabase.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1 rounded-lg hover:bg-emerald-100 shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Give Discount Entry Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-[#E5EAF0] shadow-2xs p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#14263D]">
              {editingDiscount
                ? `Edit Discount #${editingDiscount.discount_number}`
                : "Give Discount to Customer"}
            </span>
          </div>
          {editingDiscount && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-lg hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* Column 1: Customer Name Searchable Dropdown */}
          <div className="lg:col-span-5 space-y-1.5 relative" ref={customerDropdownRef}>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                onClick={handleSelectUnknownCustomer}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold transition-colors"
                title="Select Walk-in / Retail Cash UNKNOWN party"
              >
                <Zap className="w-2.5 h-2.5 text-amber-500" />
                <span>Retail (UNKNOWN)</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={customerSearch}
                onFocus={() => setIsCustomerDropdownOpen(true)}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setSelectedCustomerId("");
                  setIsCustomerDropdownOpen(true);
                }}
                placeholder="Search & select customer name..."
                aria-label="Customer Name"
                className={`w-full h-10 pl-9 pr-9 text-xs rounded-xl border bg-white font-semibold transition-all focus:outline-none focus:ring-2 ${
                  selectedCustomerId
                    ? "border-emerald-400 ring-2 ring-emerald-500/15 text-slate-900"
                    : "border-slate-300 focus:border-blue-500 focus:ring-blue-500/20 text-slate-800"
                }`}
              />
              {customerSearch ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomerId("");
                    setCustomerSearch("");
                    setIsCustomerDropdownOpen(true);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100"
                  aria-label="Clear selected customer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </div>

            {selectedCustomer && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
                <span className="text-slate-500 font-medium">
                  Current Balance:{" "}
                  <strong
                    className={
                      selectedCustomerBalance > 0
                        ? "text-rose-700 font-mono"
                        : "text-emerald-700 font-mono"
                    }
                  >
                    {formatCurrency(Math.abs(selectedCustomerBalance))}{" "}
                    {selectedCustomerBalance > 0
                      ? "Due"
                      : selectedCustomerBalance < 0
                      ? "Adv"
                      : ""}
                  </strong>
                </span>
                {numericDiscountAmount > 0 && (
                  <>
                    <span className="text-slate-300">→</span>
                    <span className="text-emerald-700 font-semibold">
                      After Discount:{" "}
                      <strong className="font-mono">
                        {formatCurrency(Math.abs(projectedBalanceAfterDiscount))}{" "}
                        {projectedBalanceAfterDiscount > 0
                          ? "Due"
                          : projectedBalanceAfterDiscount < 0
                          ? "Cr"
                          : ""}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            )}

            {isCustomerDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-xl border border-slate-200 shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                {matchingCustomers.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No matching customers found.
                  </div>
                ) : (
                  matchingCustomers.map((c) => {
                    const isSel = selectedCustomerId === c.id;
                    const bal = outstandingMap.get(c.id) ?? c.current_balance ?? 0;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectCustomer(c)}
                        className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-blue-50/70 transition-colors text-xs ${
                          isSel ? "bg-blue-50 font-bold" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span className="truncate">{c.name}</span>
                            {c.is_unidentified && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] bg-amber-50 border border-amber-200 text-amber-800 font-bold shrink-0">
                                Retail Cash
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {c.phone || "No phone"}
                            {c.code ? ` · ${c.code}` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {Math.abs(bal) > 0.01 && (
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                                bal > 0
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {formatCurrency(Math.abs(bal))} {bal > 0 ? "Due" : "Adv"}
                            </span>
                          )}
                          {isSel && <Check className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Column 2: Discount Amount (₹) */}
          <div className="lg:col-span-3 space-y-1.5">
            <label htmlFor="discount-amount-input" className="block text-xs font-bold text-slate-700">
              Discount Amount (₹) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">
                ₹
              </span>
              <input
                id="discount-amount-input"
                type="number"
                step="any"
                min="0.01"
                required
                placeholder="0.00"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full h-10 pl-7 pr-3 text-sm rounded-xl border border-slate-300 bg-white font-mono font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Column 3: Discount Date */}
          <div className="lg:col-span-2 space-y-1.5">
            <label htmlFor="discount-date-input" className="block text-xs font-bold text-slate-700">
              Date <span className="text-rose-500">*</span>
            </label>
            <input
              id="discount-date-input"
              type="date"
              required
              max={todayYMD}
              value={discountDate}
              onChange={(e) => setDiscountDate(e.target.value)}
              className="w-full h-10 px-3 text-xs rounded-xl border border-slate-300 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Column 4: Save Button */}
          <div className="lg:col-span-2 space-y-1.5">
            <span className="hidden lg:block text-xs font-bold text-transparent select-none">
              Action
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#059669] hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>
                {isSaving
                  ? "Saving..."
                  : editingDiscount
                  ? "Update Discount"
                  : "Save Discount"}
              </span>
            </button>
          </div>
        </div>

        {/* Optional Reason / Notes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="discount-reason-input" className="block text-[11px] font-semibold text-slate-600">
              Reason / Description (Optional)
            </label>
            <input
              id="discount-reason-input"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Cash settlement discount, bulk rebate, rate difference..."
              className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="discount-notes-input" className="block text-[11px] font-semibold text-slate-600">
              Remarks / Bill Ref (Optional)
            </label>
            <input
              id="discount-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Against Bill #CM005 or final account close"
              className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
        </div>
      </form>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Discount Given
            </div>
            <div className="text-2xl font-black font-mono text-[#059669] mt-1 tabular-nums">
              {formatCurrency(metrics.totalAmount)}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
            <BadgePercent className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Discount Vouchers
            </div>
            <div className="text-2xl font-black font-mono text-[#14263D] mt-1 tabular-nums">
              {metrics.count}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#14263D] flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Customers Credited
            </div>
            <div className="text-2xl font-black font-mono text-[#14263D] mt-1 tabular-nums">
              {metrics.uniqueCustomers}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Filters & History Table */}
      <div className="bg-white rounded-2xl border border-[#E5EAF0] shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-[#E5EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm font-bold text-[#14263D]">
            Discounts Given History ({filteredDiscounts.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, DSC #, reason..."
                className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter discounts by date"
              className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {(searchQuery || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setDateFilter("");
                }}
                className="h-9 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {filteredDiscounts.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <BadgePercent className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">
              {discounts.length === 0
                ? "No customer discounts recorded yet"
                : "No discounts match your search"}
            </div>
            <p className="text-xs text-slate-400">
              Choose a customer above and enter the discount amount to credit their account.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-[#E5EAF0] text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Voucher #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Reason / Remarks</th>
                  <th className="py-3 px-4 text-right">Discount Amount (₹)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredDiscounts.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-[#14263D] whitespace-nowrap">
                      {d.discount_number}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {formatDisplayDate(d.discount_date)}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        href={`/customers?ledger=${encodeURIComponent(d.customer_id)}`}
                        className="font-bold text-slate-900 hover:text-blue-700 hover:underline"
                      >
                        {d.customer_name}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-medium text-slate-800">{d.reason || "—"}</div>
                      {d.notes && (
                        <div className="text-[11px] text-slate-400">{d.notes}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#059669] tabular-nums whitespace-nowrap">
                      {formatCurrency(d.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(d)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Edit discount"
                          aria-label={`Edit discount ${d.discount_number}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmed(false);
                            setDiscountToDelete(d);
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete discount"
                          aria-label={`Delete discount ${d.discount_number}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {discountToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Delete Discount #{discountToDelete.discount_number}?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Deleting this {formatCurrency(discountToDelete.amount)} discount will restore{" "}
                  {formatCurrency(discountToDelete.amount)} back to{" "}
                  <strong>{discountToDelete.customer_name}</strong>&apos;s balance.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteConfirmed}
                onChange={(e) => setDeleteConfirmed(e.target.checked)}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Yes, confirm deleting this discount record</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDiscountToDelete(null);
                  setDeleteConfirmed(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!deleteConfirmed}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
