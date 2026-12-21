"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import {
  createCustomer,
  getBusinessBankAccounts,
  getCustomers,
  getNormalizedPaymentEntries,
  getPaymentConfirmedAmount,
  getPaymentModes,
  getPaymentPendingAmount,
  getPayments,
  getStoredUserRole,
  getSupplierPaymentConfirmedAmount,
  getSupplierPaymentPendingAmount,
  getSupplierPayments,
  getSuppliers,
  getUpiProviders,
  recordPayment,
  recordSupplierPayment,
} from "@/lib/storage";
import {
  BusinessBankAccount,
  Customer,
  Payment,
  PaymentMode,
  PaymentModeOption,
  Supplier,
  SupplierPayment,
  UpiProviderOption,
} from "@/lib/types";
import { formatCurrency, formatDate, getDocumentSequenceKey } from "@/lib/utils";
import {
  getTodayYMD,
  normalizeToYMD,
  validateTransactionDate,
} from "@/lib/dateUtils";
import { getClientSession } from "@/lib/auth";
import PaymentEntryCard, {
  DraftPaymentEntry,
  createDefaultDraftEntry,
  draftToPaymentEntry,
  validateDraftEntry,
} from "@/components/payments/PaymentEntryFields";

type GatewayFlow = "received" | "paid";
type GatewayTab = "all" | GatewayFlow;
type ModeFilter = "ALL" | "CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE";

interface GatewayRow {
  id: string;
  flow: GatewayFlow;
  dateYMD: string;
  createdAt: string;
  voucherNo: string;
  partyId: string;
  partyName: string;
  partyTypeLabel: "Customer" | "Supplier";
  modeSummary: string;
  rawModes: string[];
  reference: string;
  notes: string;
  amount: number;
  confirmedAmount: number;
  pendingAmount: number;
  allocationStatus: string;
  manageHref: string;
}

const MODE_FILTER_OPTIONS: { id: ModeFilter; label: string }[] = [
  { id: "ALL", label: "All Modes" },
  { id: "CASH", label: "Cash" },
  { id: "UPI", label: "UPI" },
  { id: "BANK_TRANSFER", label: "Bank / NEFT / RTGS" },
  { id: "CHEQUE", label: "Cheque" },
];

function summarizeModes(
  item: {
    id: string;
    amount: number;
    payment_mode: PaymentMode;
    payment_date: string | null;
    reference_number?: string;
    notes?: string;
    entries?: any[];
  }
): { summary: string; rawModes: string[] } {
  const entries = getNormalizedPaymentEntries(item);
  if (entries.length === 0) {
    return {
      summary: item.payment_mode || "CASH",
      rawModes: [String(item.payment_mode || "CASH").toUpperCase()],
    };
  }
  const parts = entries.map((e) => {
    const mode = String(e.payment_mode || "CASH").toUpperCase();
    if (mode === "UPI" && e.provider) return `UPI · ${e.provider}`;
    if (mode === "BANK_TRANSFER" && e.transfer_type) return e.transfer_type;
    return mode;
  });
  return {
    summary: Array.from(new Set(parts)).join(" + "),
    rawModes: entries.map((e) => String(e.payment_mode || "CASH").toUpperCase()),
  };
}

function matchesModeFilter(rawModes: string[], filter: ModeFilter): boolean {
  if (filter === "ALL") return true;
  return rawModes.some((m) => {
    const upper = m.toUpperCase();
    if (filter === "BANK_TRANSFER") {
      return (
        upper === "BANK_TRANSFER" ||
        upper === "NEFT" ||
        upper === "RTGS" ||
        upper === "IMPS" ||
        upper === "SBI"
      );
    }
    if (filter === "UPI") return upper === "UPI" || upper === "CC UPI";
    return upper === filter;
  });
}

function formatAllocationLabel(status: string): string {
  switch (status) {
    case "fully_allocated":
      return "Allocated";
    case "partially_allocated":
      return "Partial Alloc";
    case "pending_confirmation":
      return "Pending Clear";
    default:
      return "Unallocated";
  }
}

export default function PaymentGatewayPage() {
  const todayYMD = getTodayYMD();

  const [payments, setPayments] = useState<Payment[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [paymentModes, setPaymentModes] = useState<PaymentModeOption[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BusinessBankAccount[]>([]);
  const [upiProviders, setUpiProviders] = useState<UpiProviderOption[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  // Filters
  const [activeTab, setActiveTab] = useState<GatewayTab>("all");
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");

  // Shared Record Payment Modal (flow: "received" | "paid")
  const [modalFlow, setModalFlow] = useState<GatewayFlow | null>(null);
  const [selectedPartyId, setSelectedPartyId] = useState("");
  const [partySearch, setPartySearch] = useState("");
  const [isPartyDropdownOpen, setIsPartyDropdownOpen] = useState(false);
  const partyDropdownRef = useRef<HTMLDivElement>(null);

  const [payDate, setPayDate] = useState(todayYMD);
  const [notes, setNotes] = useState("");
  const [draftEntries, setDraftEntries] = useState<DraftPaymentEntry[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<{
    flow: GatewayFlow;
    voucherNo: string;
    partyName: string;
    amount: number;
  } | null>(null);

  const loadData = () => {
    setPayments(getPayments().filter((p) => p.status !== "voided"));
    setSupplierPayments(getSupplierPayments().filter((sp) => sp.status !== "voided"));
    setCustomers(getCustomers().filter((c) => c.is_active !== false));
    setSuppliers(getSuppliers().filter((s) => s.is_active !== false));
    setPaymentModes(getPaymentModes());
    setBankAccounts(getBusinessBankAccounts());
    setUpiProviders(getUpiProviders());

    const session = getClientSession();
    const role = session?.user?.role || getStoredUserRole();
    setIsAdmin(role === "admin" || role === "owner");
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
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target as Node)) {
        setIsPartyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Build unified received + paid rows
  const allRows = useMemo<GatewayRow[]>(() => {
    const rows: GatewayRow[] = [];

    for (const p of payments) {
      const ymd = normalizeToYMD(p.payment_date || p.entries?.[0]?.payment_date || p.created_at) || "";
      const { summary, rawModes } = summarizeModes(p);
      rows.push({
        id: `rec-${p.id}`,
        flow: "received",
        dateYMD: ymd,
        createdAt: p.created_at || "",
        voucherNo: p.receipt_number,
        partyId: p.customer_id,
        partyName: p.customer_name,
        partyTypeLabel: "Customer",
        modeSummary: summary,
        rawModes,
        reference: p.reference_number || "",
        notes: p.notes || "",
        amount: Number(p.amount) || 0,
        confirmedAmount: getPaymentConfirmedAmount(p),
        pendingAmount: getPaymentPendingAmount(p),
        allocationStatus: p.allocation_status || "unallocated",
        manageHref: `/payments?customer=${encodeURIComponent(p.customer_id)}`,
      });
    }

    for (const sp of supplierPayments) {
      const ymd = normalizeToYMD(sp.payment_date || sp.entries?.[0]?.payment_date || sp.created_at) || "";
      const { summary, rawModes } = summarizeModes(sp);
      rows.push({
        id: `paid-${sp.id}`,
        flow: "paid",
        dateYMD: ymd,
        createdAt: sp.created_at || "",
        voucherNo: sp.voucher_number,
        partyId: sp.supplier_id,
        partyName: sp.supplier_name,
        partyTypeLabel: "Supplier",
        modeSummary: summary,
        rawModes,
        reference: sp.reference_number || "",
        notes: sp.notes || "",
        amount: Number(sp.amount) || 0,
        confirmedAmount: getSupplierPaymentConfirmedAmount(sp),
        pendingAmount: getSupplierPaymentPendingAmount(sp),
        allocationStatus: sp.allocation_status || "unallocated",
        manageHref: `/supplier-payments`,
      });
    }

    rows.sort((a, b) => {
      const d = (b.dateYMD || "").localeCompare(a.dateYMD || "");
      if (d !== 0) return d;
      const seqCmp = getDocumentSequenceKey(b.voucherNo) - getDocumentSequenceKey(a.voucherNo);
      if (seqCmp !== 0) return seqCmp;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

    return rows;
  }, [payments, supplierPayments]);

  // Apply search, date & mode filters (before tab split so tab badges reflect active filters)
  const baseFilteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (dateFilter && row.dateYMD !== dateFilter) return false;
      if (!matchesModeFilter(row.rawModes, modeFilter)) return false;
      if (q) {
        const hay = `${row.partyName} ${row.voucherNo} ${row.reference} ${row.modeSummary} ${row.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, search, dateFilter, modeFilter]);

  const receivedRows = useMemo(
    () => baseFilteredRows.filter((r) => r.flow === "received"),
    [baseFilteredRows]
  );
  const paidRows = useMemo(
    () => baseFilteredRows.filter((r) => r.flow === "paid"),
    [baseFilteredRows]
  );

  const visibleRows = useMemo(() => {
    if (activeTab === "received") return receivedRows;
    if (activeTab === "paid") return paidRows;
    return baseFilteredRows;
  }, [activeTab, baseFilteredRows, receivedRows, paidRows]);

  // Summary totals (reflect active search/date/mode filters)
  const metrics = useMemo(() => {
    const recTotal = receivedRows.reduce((s, r) => s + r.amount, 0);
    const recConfirmed = receivedRows.reduce((s, r) => s + r.confirmedAmount, 0);
    const recPending = receivedRows.reduce((s, r) => s + r.pendingAmount, 0);

    const paidTotal = paidRows.reduce((s, r) => s + r.amount, 0);
    const paidConfirmed = paidRows.reduce((s, r) => s + r.confirmedAmount, 0);
    const paidPending = paidRows.reduce((s, r) => s + r.pendingAmount, 0);

    return {
      recTotal,
      recConfirmed,
      recPending,
      recCount: receivedRows.length,
      paidTotal,
      paidConfirmed,
      paidPending,
      paidCount: paidRows.length,
      netFlow: recTotal - paidTotal,
      totalCount: baseFilteredRows.length,
    };
  }, [receivedRows, paidRows, baseFilteredRows]);

  const openModal = (flow: GatewayFlow) => {
    const today = getTodayYMD();
    const activeUpi = upiProviders.filter((u) => u.isActive);
    const defaultProvider = activeUpi[0]?.name || "PhonePe";
    const defaultBank = bankAccounts.find((b) => b.is_active);

    setModalFlow(flow);
    setSelectedPartyId("");
    setPartySearch("");
    setIsPartyDropdownOpen(false);
    setPayDate(today);
    setNotes("");
    setFormError(null);
    setDraftEntries([createDefaultDraftEntry("CASH", today, defaultProvider, defaultBank)]);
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
    setSelectedPartyId(unknownCust.id);
    setPartySearch(unknownCust.name);
    setIsPartyDropdownOpen(false);
  };

  const partyOptions = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    const list = modalFlow === "paid" ? suppliers : customers;
    const filtered = q
      ? list.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.phone && item.phone.includes(q)) ||
            ("code" in item && item.code && item.code.toLowerCase().includes(q)) ||
            ("is_unidentified" in item &&
              item.is_unidentified &&
              ("retail".includes(q) || "cash".includes(q) || "unknown".includes(q)))
        )
      : modalFlow === "received"
      ? [
          ...customers.filter(
            (c) => c.is_unidentified || c.name.toUpperCase().includes("UNKNOWN")
          ),
          ...customers.filter(
            (c) => !c.is_unidentified && !c.name.toUpperCase().includes("UNKNOWN")
          ),
        ]
      : list;
    return filtered.slice(0, 60);
  }, [modalFlow, partySearch, customers, suppliers]);

  const draftSum = useMemo(
    () =>
      Math.round(
        draftEntries.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0) * 100
      ) / 100,
    [draftEntries]
  );

  const handleAddDraftSplit = () => {
    const activeUpi = upiProviders.filter((u) => u.isActive);
    const defaultProvider = activeUpi[0]?.name || "PhonePe";
    const defaultBank = bankAccounts.find((b) => b.is_active);
    setDraftEntries((prev) => [
      ...prev,
      createDefaultDraftEntry("UPI", payDate || todayYMD, defaultProvider, defaultBank),
    ]);
  };

  const handleSubmitGatewayPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFlow) return;
    setFormError(null);

    if (!selectedPartyId) {
      setFormError(
        modalFlow === "received"
          ? "Please select a Customer / Party from the dropdown."
          : "Please select a Supplier from the dropdown."
      );
      return;
    }

    const dateCheck = validateTransactionDate(payDate, {
      label: "Payment Date",
      allowFuture: false,
    });
    if (!dateCheck.ok) {
      setFormError(dateCheck.error || "Invalid Payment Date.");
      return;
    }

    if (draftEntries.length === 0) {
      setFormError("Add at least one payment mode entry.");
      return;
    }

    for (let i = 0; i < draftEntries.length; i++) {
      const err = validateDraftEntry(draftEntries[i], i);
      if (err) {
        setFormError(err);
        return;
      }
    }

    const builtEntries = draftEntries.map((d) =>
      draftToPaymentEntry({ ...d, payment_date: d.payment_date || dateCheck.ymd }, bankAccounts)
    );
    const totalAmt =
      Math.round(builtEntries.reduce((s, entry) => s + entry.amount, 0) * 100) / 100;

    if (totalAmt <= 0) {
      setFormError("Total payment amount must be greater than ₹0.");
      return;
    }

    const derivedRef = builtEntries
      .map((entry) => entry.transaction_reference || entry.cheque_number)
      .filter(Boolean)
      .join(", ");

    try {
      if (modalFlow === "received") {
        const cust = customers.find((c) => c.id === selectedPartyId);
        if (!cust) {
          setFormError("Selected customer could not be found.");
          return;
        }
        const created = recordPayment({
          customer_id: cust.id,
          customer_name: cust.name,
          payment_date: dateCheck.ymd,
          amount: totalAmt,
          payment_mode: builtEntries[0].payment_mode,
          reference_number: derivedRef || undefined,
          notes: notes.trim() || undefined,
          entries: builtEntries,
        });
        setSuccessBanner({
          flow: "received",
          voucherNo: created.receipt_number,
          partyName: cust.name,
          amount: totalAmt,
        });
      } else {
        const sup = suppliers.find((s) => s.id === selectedPartyId);
        if (!sup) {
          setFormError("Selected supplier could not be found.");
          return;
        }
        const created = recordSupplierPayment({
          supplier_id: sup.id,
          supplier_name: sup.name,
          payment_date: dateCheck.ymd,
          amount: totalAmt,
          payment_mode: builtEntries[0].payment_mode,
          reference_number: derivedRef || undefined,
          notes: notes.trim() || undefined,
          entries: builtEntries,
        });
        setSuccessBanner({
          flow: "paid",
          voucherNo: created.voucher_number,
          partyName: sup.name,
          amount: totalAmt,
        });
      }

      setModalFlow(null);
      setDraftEntries([]);
      setNotes("");
      loadData();
    } catch (err: any) {
      setFormError(err?.message || "Failed to save payment.");
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E5EAF0]">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-[14px] bg-[#14263D] text-white flex items-center justify-center shadow-sm shrink-0">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[#14263D] tracking-tight leading-snug">
              Payment Gateway
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
              Unified inflow &amp; outflow center for Payments Received (Customers) and Payments Paid (Suppliers)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openModal("received")}
            data-testid="gateway-record-received-btn"
            className="h-10 inline-flex items-center justify-center gap-1.5 bg-[#059669] hover:bg-emerald-700 text-white px-4 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
          >
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
            <span>+ Payment Received</span>
          </button>

          <button
            type="button"
            onClick={() => openModal("paid")}
            data-testid="gateway-record-paid-btn"
            className="h-10 inline-flex items-center justify-center gap-1.5 bg-[#DC264B] hover:bg-rose-700 text-white px-4 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4 shrink-0" />
            <span>+ Payment Paid</span>
          </button>
        </div>
      </div>

      {/* Confirmation Banner */}
      {successBanner && (
        <div
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            successBanner.flow === "received"
              ? "bg-emerald-50 border-emerald-200 text-emerald-950"
              : "bg-rose-50 border-rose-200 text-rose-950"
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <CheckCircle2
              className={`w-5 h-5 shrink-0 ${
                successBanner.flow === "received" ? "text-emerald-600" : "text-rose-600"
              }`}
            />
            <div>
              <strong>
                {successBanner.flow === "received" ? "Payment Received" : "Payment Paid"} Saved (
                {successBanner.voucherNo})
              </strong>
              <span className="ml-1.5">
                — {successBanner.partyName} · <strong>{formatCurrency(successBanner.amount)}</strong>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-xs font-semibold underline self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 items-stretch">
        <div className="h-full bg-white rounded-[16px] border border-[#E5EAF0] p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669] leading-snug pt-0.5">
              Payment Received (Inflow)
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#059669] flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="text-2xl xl:text-[26px] font-black text-[#059669] tracking-tight tabular-nums leading-none">
              {formatCurrency(metrics.recTotal)}
            </div>
            <div className="text-xs text-slate-500 leading-relaxed">
              {metrics.recCount} receipt{metrics.recCount === 1 ? "" : "s"} · Confirmed{" "}
              <span className="font-semibold text-slate-700">
                {formatCurrency(metrics.recConfirmed)}
              </span>
              {metrics.recPending > 0 ? ` · Pending ${formatCurrency(metrics.recPending)}` : ""}
            </div>
          </div>
        </div>

        <div className="h-full bg-white rounded-[16px] border border-[#E5EAF0] p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#DC264B] leading-snug pt-0.5">
              Payment Paid (Outflow)
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#DC264B] flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="text-2xl xl:text-[26px] font-black text-[#DC264B] tracking-tight tabular-nums leading-none">
              {formatCurrency(metrics.paidTotal)}
            </div>
            <div className="text-xs text-slate-500 leading-relaxed">
              {metrics.paidCount} voucher{metrics.paidCount === 1 ? "" : "s"} · Confirmed{" "}
              <span className="font-semibold text-slate-700">
                {formatCurrency(metrics.paidConfirmed)}
              </span>
              {metrics.paidPending > 0 ? ` · Pending ${formatCurrency(metrics.paidPending)}` : ""}
            </div>
          </div>
        </div>

        <div className="h-full sm:col-span-2 lg:col-span-1 bg-[#14263D] text-white rounded-[16px] border border-[#102238] p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-300 leading-snug pt-0.5">
              Net Payment Flow (In - Out)
            </div>
            <div className="w-10 h-10 rounded-xl bg-white/10 text-blue-300 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div
              className={`text-2xl xl:text-[26px] font-black tracking-tight tabular-nums leading-none ${
                metrics.netFlow >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {metrics.netFlow >= 0 ? "+" : "-"}
              {formatCurrency(Math.abs(metrics.netFlow))}
            </div>
            <div className="text-xs text-slate-300 leading-relaxed">
              {metrics.totalCount} total transaction{metrics.totalCount === 1 ? "" : "s"} ·{" "}
              <Link href="/cash-flow" className="underline text-blue-300 hover:text-white">
                Cash Outflows
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Section */}
      <div className="bg-white rounded-[16px] border border-[#E5EAF0] p-4 sm:p-5 shadow-2xs">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-center">
          {/* Tabs: All / Received / Paid */}
          <div className="xl:col-span-5 grid grid-cols-3 sm:inline-flex items-center gap-1 bg-[#F5F7FA] border border-[#E5EAF0] p-1 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === "all"
                  ? "bg-[#14263D] text-white shadow-2xs"
                  : "text-slate-600 hover:text-[#14263D]"
              }`}
            >
              <span className="truncate">All Payments</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] shrink-0 ${
                  activeTab === "all" ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-700"
                }`}
              >
                {metrics.totalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("received")}
              className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                activeTab === "received"
                  ? "bg-[#059669] text-white shadow-2xs"
                  : "text-[#059669] hover:bg-emerald-50"
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span className="truncate">Received</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] shrink-0 ${
                  activeTab === "received" ? "bg-white/25 text-white" : "bg-emerald-100 text-[#059669]"
                }`}
              >
                {metrics.recCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("paid")}
              className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                activeTab === "paid"
                  ? "bg-[#DC264B] text-white shadow-2xs"
                  : "text-[#DC264B] hover:bg-rose-50"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span className="truncate">Paid</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] shrink-0 ${
                  activeTab === "paid" ? "bg-white/25 text-white" : "bg-rose-100 text-[#DC264B]"
                }`}
              >
                {metrics.paidCount}
              </span>
            </button>
          </div>

          {/* Search + Date + Payment Mode Controls */}
          <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="relative sm:col-span-5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search party, receipt/voucher #, UTR..."
                className="w-full h-10 pl-8 pr-3 text-xs rounded-xl border border-[#E5EAF0] bg-white text-[#14263D] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="relative sm:col-span-3">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                max={todayYMD}
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                title="Filter by transaction date"
                className="w-full h-10 pl-8 pr-2.5 text-xs rounded-xl border border-[#E5EAF0] bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className={`${search || dateFilter || modeFilter !== "ALL" ? "sm:col-span-3" : "sm:col-span-4"}`}>
              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as ModeFilter)}
                className="w-full h-10 px-3 text-xs rounded-xl border border-[#E5EAF0] bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {MODE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {(search || dateFilter || modeFilter !== "ALL") && (
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setDateFilter("");
                    setModeFilter("ALL");
                  }}
                  title="Clear filters"
                  className="w-full sm:w-10 h-10 px-3 sm:px-0 text-xs font-semibold text-slate-600 hover:text-[#14263D] bg-[#F5F7FA] hover:bg-slate-200 border border-[#E5EAF0] rounded-xl flex items-center justify-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">Clear Filters</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Register Table (Desktop/Tablet) + Cards (Mobile) */}
      <div className="bg-white rounded-[16px] border border-[#E5EAF0] shadow-2xs overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 border-b border-[#E5EAF0] bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#14263D]">
            Showing {visibleRows.length} transaction{visibleRows.length === 1 ? "" : "s"}
            {dateFilter ? ` on ${formatDate(dateFilter)}` : ""}
          </span>
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
            <Link href="/payments" className="text-[#059669] hover:underline flex items-center gap-1">
              <span>All Customer Receipts</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <Link href="/supplier-payments" className="text-[#DC264B] hover:underline flex items-center gap-1">
              <span>All Supplier Vouchers</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Mobile Card View (< 768px) */}
        <div className="md:hidden divide-y divide-[#E5EAF0]">
          {visibleRows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-400">
              No payment transactions match your current filters.
            </div>
          ) : (
            visibleRows.map((row) => {
              const isRec = row.flow === "received";
              return (
                <div key={row.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex h-5 items-center gap-1 px-2 rounded-full text-[10px] font-extrabold uppercase ${
                            isRec
                              ? "bg-emerald-100 text-[#059669]"
                              : "bg-rose-100 text-[#DC264B]"
                          }`}
                        >
                          {isRec ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          <span>{isRec ? "Received" : "Paid"}</span>
                        </span>
                        <span className="font-mono font-bold text-xs text-[#14263D]">
                          {row.voucherNo}
                        </span>
                      </div>
                      <div className="font-bold text-[#14263D] text-xs mt-1.5 truncate">
                        {row.partyName}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {row.dateYMD ? formatDate(row.dateYMD) : "—"} · {row.partyTypeLabel} · {row.modeSummary}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-black tabular-nums ${
                          isRec ? "text-[#059669]" : "text-[#DC264B]"
                        }`}
                      >
                        {isRec ? "+" : "-"}
                        {formatCurrency(row.amount)}
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-1.5">
                        <span className="text-[10px] text-slate-500 font-semibold">
                          {formatAllocationLabel(row.allocationStatus)}
                        </span>
                        <Link
                          href={row.manageHref}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[#14263D] text-[10px] font-bold"
                        >
                          <span>Details</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                  {(row.reference || row.notes) && (
                    <div className="text-[11px] text-slate-500 bg-[#F5F7FA] px-3 py-1.5 rounded-lg break-words">
                      {row.reference ? `Ref: ${row.reference}` : ""}
                      {row.reference && row.notes ? " · " : ""}
                      {row.notes}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Tablet & Desktop Table View (>= 768px) with contained horizontal scroll & sticky header */}
        <div className="hidden md:block overflow-x-auto max-h-[640px]">
          <table className="w-full min-w-[920px] text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-[#E5EAF0]">
              <tr className="text-slate-500 text-[11px] font-bold uppercase tracking-wide">
                <th className="py-3.5 px-4 min-w-[108px]">Date</th>
                <th className="py-3.5 px-4 min-w-[112px]">Flow</th>
                <th className="py-3.5 px-4 min-w-[140px]">Receipt / Voucher #</th>
                <th className="py-3.5 px-4 min-w-[180px]">Party Name</th>
                <th className="py-3.5 px-4 min-w-[175px]">Mode &amp; Reference</th>
                <th className="py-3.5 px-4 min-w-[115px]">Status</th>
                <th className="py-3.5 px-4 min-w-[130px] text-right">Amount</th>
                <th className="py-3.5 px-4 min-w-[96px] text-center">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF0] text-slate-700">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                    No payment transactions match your current filters.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isRec = row.flow === "received";
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {row.dateYMD ? formatDate(row.dateYMD) : "—"}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex h-6 items-center gap-1 px-2.5 rounded-full text-[10px] font-extrabold uppercase ${
                            isRec
                              ? "bg-emerald-100 text-[#059669]"
                              : "bg-rose-100 text-[#DC264B]"
                          }`}
                        >
                          {isRec ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          <span>{isRec ? "Received" : "Paid"}</span>
                        </span>
                      </td>
                      <td
                        className={`py-3.5 px-4 font-mono font-bold whitespace-nowrap ${
                          isRec ? "text-[#059669]" : "text-[#DC264B]"
                        }`}
                      >
                        {row.voucherNo}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#14263D]">{row.partyName}</div>
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">
                          {row.partyTypeLabel}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800">{row.modeSummary}</div>
                        {(row.reference || row.notes) && (
                          <div className="text-[11px] text-slate-500 max-w-xs truncate" title={`${row.reference} ${row.notes}`}>
                            {row.reference ? `Ref: ${row.reference}` : ""}
                            {row.reference && row.notes ? " · " : ""}
                            {row.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex h-6 items-center px-2.5 rounded-md text-[10px] font-bold ${
                            row.allocationStatus === "fully_allocated"
                              ? "bg-emerald-50 text-[#059669] border border-emerald-200"
                              : row.allocationStatus === "pending_confirmation"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {formatAllocationLabel(row.allocationStatus)}
                        </span>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono font-black tabular-nums whitespace-nowrap ${
                          isRec ? "text-[#059669]" : "text-[#DC264B]"
                        }`}
                      >
                        {isRec ? "+" : "-"}
                        {formatCurrency(row.amount)}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <Link
                          href={row.manageHref}
                          className="inline-flex h-7 items-center gap-1 px-2.5 rounded-lg bg-[#F5F7FA] hover:bg-slate-200 border border-[#E5EAF0] text-[#14263D] text-[11px] font-bold transition-colors"
                        >
                          <span>Details</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unified Record Payment Received / Paid Modal */}
      {modalFlow && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div
              className={`flex items-center justify-between px-4 sm:px-5 py-3.5 border-b shrink-0 ${
                modalFlow === "received"
                  ? "bg-emerald-50/70 border-emerald-200"
                  : "bg-rose-50/70 border-rose-200"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-white ${
                    modalFlow === "received" ? "bg-emerald-600" : "bg-rose-600"
                  }`}
                >
                  {modalFlow === "received" ? (
                    <ArrowDownLeft className="w-4 h-4" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    {modalFlow === "received"
                      ? "Record Payment Received (From Customer)"
                      : "Record Payment Paid (To Supplier)"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Synced across all devices · Supports Cash, UPI, Bank Transfer &amp; Cheque
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalFlow(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitGatewayPayment} className="flex flex-col flex-1 min-h-0">
              <div className="overflow-y-auto p-4 sm:p-5 space-y-4 text-xs flex-1 min-h-0">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Left: Party & Date & Notes */}
                  <div className="md:col-span-5 space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div className="relative" ref={partyDropdownRef}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block font-bold text-slate-700">
                          {modalFlow === "received" ? "Customer / Party" : "Supplier / Vendor"}{" "}
                          <span className="text-rose-500">*</span>
                        </label>
                        {modalFlow === "received" && (
                          <button
                            type="button"
                            onClick={handleSelectUnknownCustomer}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold transition-colors"
                            title="Select Walk-in / Retail Cash UNKNOWN party"
                          >
                            <Zap className="w-2.5 h-2.5 text-amber-500" />
                            <span>Retail (UNKNOWN)</span>
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={partySearch}
                          onFocus={() => setIsPartyDropdownOpen(true)}
                          onChange={(e) => {
                            setPartySearch(e.target.value);
                            setSelectedPartyId("");
                            setIsPartyDropdownOpen(true);
                          }}
                          placeholder={
                            modalFlow === "received"
                              ? "Search customer name or phone..."
                              : "Search supplier name..."
                          }
                          className="w-full pl-8 pr-8 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      {isPartyDropdownOpen && (
                        <div className="absolute z-30 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl divide-y divide-slate-100">
                          {partyOptions.length === 0 ? (
                            <div className="p-3 text-center text-slate-400 text-[11px]">
                              No matching {modalFlow === "received" ? "customers" : "suppliers"} found.
                            </div>
                          ) : (
                            partyOptions.map((party) => {
                              const selected = selectedPartyId === party.id;
                              return (
                                <button
                                  key={party.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPartyId(party.id);
                                    setPartySearch(party.name);
                                    setIsPartyDropdownOpen(false);
                                  }}
                                  className={`w-full px-3 py-2 text-left flex items-center justify-between hover:bg-blue-50/70 transition-colors ${
                                    selected ? "bg-blue-50 font-bold text-blue-900" : ""
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="truncate font-bold text-slate-900 flex items-center gap-1.5">
                                      <span className="truncate">{party.name}</span>
                                      {"is_unidentified" in party && party.is_unidentified && (
                                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-amber-50 border border-amber-200 text-amber-800 font-bold shrink-0">
                                          Retail Cash
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500 truncate">
                                      {party.phone || "No phone"}
                                      {"code" in party && party.code ? ` · ${party.code}` : ""}
                                    </div>
                                  </div>
                                  {selected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Payment Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        max={todayYMD}
                        value={payDate}
                        onChange={(e) => setPayDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Notes / Remarks (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Add remarks, invoice ref, or person name..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-600">Total Amount</span>
                      <span
                        className={`text-base font-black font-mono ${
                          modalFlow === "received" ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {formatCurrency(draftSum)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Payment Mode Entry Cards */}
                  <div className="md:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-slate-800">
                        <CreditCard className="w-4 h-4 text-slate-500" />
                        <span>Payment Mode &amp; Breakdown</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddDraftSplit}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Split Mode</span>
                      </button>
                    </div>

                    <div className="space-y-3">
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
                          direction={modalFlow === "received" ? "incoming" : "outgoing"}
                          onChange={(updated) =>
                            setDraftEntries((prev) =>
                              prev.map((it) => (it.localId === updated.localId ? updated : it))
                            )
                          }
                          onRemove={() =>
                            setDraftEntries((prev) => prev.filter((it) => it.localId !== entry.localId))
                          }
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalFlow(null)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-white font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-white rounded-lg font-bold shadow-sm transition-colors ${
                    modalFlow === "received"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {modalFlow === "received" ? "Save Payment Received" : "Save Payment Paid"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
