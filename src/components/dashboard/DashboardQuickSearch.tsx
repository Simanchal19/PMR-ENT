"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  MapPin,
  Phone,
  Receipt,
  Search,
  Truck,
  User,
  X,
} from "lucide-react";
import {
  Bill,
  BusinessProfile,
  Customer,
  Payment,
  PurchaseBill,
  SupplierPayment,
} from "@/lib/types";
import { formatCurrency, formatDate, getCategoryConfig } from "@/lib/utils";
import QuickBillDetailModal, { QuickSearchSelectedBill } from "./QuickBillDetailModal";

interface DashboardQuickSearchProps {
  customers: Customer[];
  bills: Bill[];
  purchaseBills: PurchaseBill[];
  payments: Payment[];
  supplierPayments: SupplierPayment[];
  businessProfile: BusinessProfile;
}

const STATUS_META: Record<string, { label: string; badge: string }> = {
  paid: { label: "Paid", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  partially_paid: { label: "Partial", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  unpaid: { label: "Unpaid / Credit", badge: "bg-rose-50 text-rose-700 border-rose-200" },
};

export default function DashboardQuickSearch({
  customers,
  bills,
  purchaseBills,
  payments,
  supplierPayments,
  businessProfile,
}: DashboardQuickSearchProps) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [selectedBill, setSelectedBill] = useState<QuickSearchSelectedBill | null>(null);

  // Debounce search query by 150ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 150);
    return () => clearTimeout(timer);
  }, [query]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcuts: Ctrl+K (or Cmd+K) and `/` to focus, Escape to close dropdown
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingOtherField =
        target &&
        target !== inputRef.current &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
        return;
      }

      if (e.key === "/" && !isEditingOtherField) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
        return;
      }

      if (e.key === "Escape") {
        setIsOpen(false);
        if (document.activeElement === inputRef.current) {
          inputRef.current?.blur();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Count non-voided sales bills per customer for display
  const billCountByCustomer = useMemo(() => {
    const counts = new Map<string, number>();
    bills.forEach((b) => {
      if (b.status === "voided") return;
      if (b.customer_id) {
        counts.set(b.customer_id, (counts.get(b.customer_id) || 0) + 1);
      }
    });
    return counts;
  }, [bills]);

  const matchingResults = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    if (!q) {
      return {
        bills: [] as Array<
          | { kind: "sale"; id: string; number: string; party: string; category: Bill["bill_category"]; date: string | null; amount: number; paymentStatus: string; raw: Bill }
          | { kind: "purchase"; id: string; number: string; party: string; category: PurchaseBill["bill_category"]; date: string | null; amount: number; paymentStatus: string; raw: PurchaseBill }
        >,
        customers: [] as Customer[],
      };
    }

    const matchedSales = bills
      .filter(
        (b) =>
          b.status !== "voided" &&
          ((b.bill_number || "").toLowerCase().includes(q) ||
            (b.customer_name || "").toLowerCase().includes(q))
      )
      .map((b) => ({
        kind: "sale" as const,
        id: b.id,
        number: b.bill_number,
        party: b.customer_name,
        category: b.bill_category,
        date: b.bill_date,
        amount: b.total_amount || 0,
        paymentStatus: b.payment_status,
        raw: b,
      }));

    const matchedPurchases = purchaseBills
      .filter(
        (p) =>
          p.status !== "voided" &&
          ((p.purchase_number || "").toLowerCase().includes(q) ||
            (p.supplier_invoice_number || "").toLowerCase().includes(q) ||
            (p.supplier_name || "").toLowerCase().includes(q))
      )
      .map((p) => ({
        kind: "purchase" as const,
        id: p.id,
        number: p.purchase_number,
        party: p.supplier_name,
        category: p.bill_category,
        date: p.purchase_date,
        amount: p.total_amount || 0,
        paymentStatus: p.payment_status,
        raw: p,
      }));

    const combinedBills = [...matchedSales, ...matchedPurchases]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .slice(0, 8);

    const matchedCustomers = customers
      .filter((c) => {
        const nameMatch = (c.name || "").toLowerCase().includes(q);
        const phoneMatch = (c.phone || "").toLowerCase().includes(q);
        const codeMatch = (c.code || "").toLowerCase().includes(q);
        return nameMatch || phoneMatch || codeMatch;
      })
      .slice(0, 6);

    return {
      bills: combinedBills,
      customers: matchedCustomers,
    };
  }, [debouncedQuery, bills, purchaseBills, customers]);

  const showDropdown = isOpen && debouncedQuery.length > 0;
  const hasAnyResults =
    matchingResults.bills.length > 0 || matchingResults.customers.length > 0;

  return (
    <>
      <div
        ref={wrapperRef}
        className="relative w-full md:w-[380px] lg:w-[410px] shrink-0"
      >
        <div className="flex items-center gap-2 w-full bg-white border border-slate-200 hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 rounded-full px-3.5 py-1.5 shadow-2xs transition-all">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder="Search customer name or bill no. (e.g. SE001)..."
            aria-label="Quick search customers or bills"
            className="w-full bg-transparent text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
          />

          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setDebouncedQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-mono font-semibold text-slate-400 shrink-0">
              Ctrl + K
            </kbd>
          )}
        </div>

        {/* Elevated Floating Search Dropdown */}
        {showDropdown && (
          <div
            role="listbox"
            className="absolute right-0 left-0 md:left-auto md:w-[460px] mt-2 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden max-h-[70vh] overflow-y-auto"
          >
            {!hasAnyResults ? (
              <div className="p-6 text-center space-y-1.5">
                <FileText className="w-6 h-6 text-slate-300 mx-auto" />
                <div className="text-xs font-semibold text-slate-700">
                  No matching bills or customers found
                </div>
                <div className="text-[11px] text-slate-400">
                  Try searching by customer name, phone number, or bill number (e.g. CE001, PUR-001)
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {/* Bills Matching */}
                {matchingResults.bills.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <Receipt className="w-3 h-3 text-blue-500" />
                        Bills Matching ({matchingResults.bills.length})
                      </span>
                      <span className="font-medium normal-case">Click to view invoice</span>
                    </div>

                    <div className="space-y-1 mt-1">
                      {matchingResults.bills.map((item) => {
                        const catCfg = getCategoryConfig(item.category);
                        const statusMeta =
                          STATUS_META[item.paymentStatus] || STATUS_META.unpaid;
                        return (
                          <button
                            key={`${item.kind}-${item.id}`}
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              if (item.kind === "sale") {
                                setSelectedBill({ kind: "sale", bill: item.raw });
                              } else {
                                setSelectedBill({ kind: "purchase", bill: item.raw });
                              }
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-2.5 group"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono font-bold text-[10px] leading-none">
                                  {item.number}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border font-bold text-[9px] leading-none ${catCfg.badgeClass}`}
                                >
                                  {catCfg.prefix}
                                </span>
                                {item.kind === "purchase" && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold leading-none inline-flex items-center gap-0.5">
                                    <Truck className="w-2.5 h-2.5" />
                                    PURCHASE
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400 font-medium">
                                  {formatDate(item.date)}
                                </span>
                              </div>
                              <div className="text-xs font-bold text-slate-900 group-hover:text-blue-700 truncate">
                                {item.party}
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-0.5">
                              <div className="text-xs font-black text-slate-900 font-mono">
                                {formatCurrency(item.amount)}
                              </div>
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded-full border text-[9px] font-bold leading-none ${statusMeta.badge}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Customers Matching */}
                {matchingResults.customers.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <User className="w-3 h-3 text-emerald-600" />
                        Customers Matching ({matchingResults.customers.length})
                      </span>
                      <span className="font-medium normal-case">Click to open ledger</span>
                    </div>

                    <div className="space-y-1 mt-1">
                      {matchingResults.customers.map((cust) => {
                        const billCount = billCountByCustomer.get(cust.id) || 0;
                        const bal = cust.current_balance || 0;
                        return (
                          <button
                            key={cust.id}
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              router.push(`/customers?ledger=${cust.id}`);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-emerald-50/60 transition-colors flex items-center justify-between gap-2.5 group"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 truncate uppercase">
                                  {cust.name}
                                </span>
                                {cust.code && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/80 font-mono font-bold text-[9px] leading-none shrink-0">
                                    {cust.code}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-slate-500 truncate">
                                {cust.phone && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Phone className="w-2.5 h-2.5 text-slate-400" />
                                    {cust.phone}
                                  </span>
                                )}
                                {cust.address && (
                                  <span className="inline-flex items-center gap-0.5 truncate">
                                    <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                    <span className="truncate">{cust.address}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-0.5">
                              <div
                                className={`text-xs font-black font-mono ${
                                  bal > 0
                                    ? "text-rose-600"
                                    : bal < 0
                                    ? "text-emerald-700"
                                    : "text-slate-700"
                                }`}
                              >
                                {formatCurrency(Math.abs(bal))}
                              </div>
                              <div className="text-[10px] text-slate-400 font-medium">
                                {billCount} {billCount === 1 ? "bill" : "bills"} •{" "}
                                {bal > 0 ? "Due" : bal < 0 ? "Adv" : "Settled"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bill Details Modal (Opens right on Dashboard when a Bill result is clicked) */}
      {selectedBill && (
        <QuickBillDetailModal
          selected={selectedBill}
          businessProfile={businessProfile}
          payments={payments}
          supplierPayments={supplierPayments}
          onClose={() => setSelectedBill(null)}
        />
      )}
    </>
  );
}
