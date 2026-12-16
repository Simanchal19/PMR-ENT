"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Mail,
  MapPin,
  Phone,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { createCustomer, generateNextCustomerCode, getCustomers } from "@/lib/storage";
import { Customer } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import OpeningBalanceField, {
  OpeningBalanceType,
  toSignedOpeningBalance,
} from "@/components/customers/OpeningBalanceField";

function normalizeDigits(phone?: string): string {
  return (phone || "").replace(/\D/g, "").slice(-10);
}

export default function RegisterNewCustomerPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [gstin, setGstin] = useState("");
  const [openingBalanceType, setOpeningBalanceType] = useState<OpeningBalanceType>("remaining");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [directorySearch, setDirectorySearch] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdCustomer, setCreatedCustomer] = useState<Customer | null>(null);

  const loadCustomers = () => {
    setCustomers(getCustomers());
  };

  useEffect(() => {
    loadCustomers();
    window.addEventListener("tpm_data_updated", loadCustomers);
    window.addEventListener("storage", loadCustomers);
    return () => {
      window.removeEventListener("tpm_data_updated", loadCustomers);
      window.removeEventListener("storage", loadCustomers);
    };
  }, []);

  const nextCustomerCode = useMemo(() => generateNextCustomerCode(customers), [customers]);

  const normalizedInputName = name.trim().toUpperCase();
  const normalizedInputDigits = normalizeDigits(phone);

  const exactDuplicateName = useMemo(() => {
    if (!normalizedInputName) return null;
    return (
      customers.find(
        (c) => !c.is_unidentified && c.name.trim().toUpperCase() === normalizedInputName
      ) || null
    );
  }, [customers, normalizedInputName]);

  const duplicatePhoneMatch = useMemo(() => {
    if (normalizedInputDigits.length < 10) return null;
    return (
      customers.find(
        (c) => !c.is_unidentified && normalizeDigits(c.phone) === normalizedInputDigits
      ) || null
    );
  }, [customers, normalizedInputDigits]);

  const recentCustomers = useMemo(() => {
    const sorted = [...customers]
      .filter((c) => !c.is_unidentified)
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

    const q = directorySearch.trim().toLowerCase();
    if (!q) return sorted.slice(0, 10);

    return sorted
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.code || "").toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.address || "").toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [customers, directorySearch]);

  const resetForm = () => {
    setName("");
    setPhone("");
    setAddress("");
    setEmail("");
    setGstin("");
    setOpeningBalanceType("remaining");
    setOpeningBalance("0");
    setErrorMessage(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage("Customer / Party Name is required.");
      return;
    }

    if (exactDuplicateName) {
      setErrorMessage(
        `A customer named "${exactDuplicateName.name}" (${exactDuplicateName.code || exactDuplicateName.id}) already exists.`
      );
      return;
    }

    const parsedOpeningBalance = parseFloat(openingBalance);
    if (openingBalance.trim() !== "" && !Number.isFinite(parsedOpeningBalance)) {
      setErrorMessage("Please enter a valid numeric Opening Balance.");
      return;
    }

    const signedOpeningBalance = toSignedOpeningBalance(openingBalance, openingBalanceType);

    const newCustomer = createCustomer({
      name: trimmedName,
      phone: phone.trim(),
      address: address.trim(),
      email: email.trim(),
      gstin: gstin.trim(),
      opening_balance: signedOpeningBalance,
    });

    setCreatedCustomer(newCustomer);
    loadCustomers();
    resetForm();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Register New Customer
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Create a new party / customer account synced across all devices
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            href="/customers"
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold shadow-2xs transition-colors"
          >
            <Users className="w-4 h-4 text-slate-500" />
            <span>Customers &amp; Ledger</span>
          </Link>
          <Link
            href="/sales/new"
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold shadow-sm transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create Bill</span>
          </Link>
        </div>
      </div>

      {/* Registration Confirmation Banner */}
      {createdCustomer && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-emerald-950">
                  Customer Registered Successfully
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-mono font-bold">
                  {createdCustomer.code}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-emerald-900">
                <strong>{createdCustomer.name}</strong>
                {createdCustomer.phone ? ` · ${createdCustomer.phone}` : ""}
                {createdCustomer.address ? ` · ${createdCustomer.address}` : ""}
                {createdCustomer.opening_balance > 0
                  ? ` · Remaining Balance (Due): ${formatCurrency(createdCustomer.opening_balance)}`
                  : createdCustomer.opening_balance < 0
                  ? ` · Advance Paid (Credit): ${formatCurrency(Math.abs(createdCustomer.opening_balance))}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/sales/new"
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <span>Create Bill</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/customers"
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100/60 text-emerald-900 border border-emerald-300 text-xs font-semibold transition-colors"
            >
              Open Ledger
            </Link>
          </div>
        </div>
      )}

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Left: Customer Registration Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                New Customer Details
              </h2>
              <p className="text-xs text-slate-500">
                Fill in party contact details and opening balance baseline
              </p>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold">
              Next Party ID: <span className="font-mono font-bold">{nextCustomerCode}</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Customer / Party Name */}
            <div>
              <label
                htmlFor="register-customer-name"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Customer / Party Legal Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="register-customer-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="e.g. MANOJ BEHERA"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              {exactDuplicateName && (
                <p className="mt-1.5 text-xs font-semibold text-rose-600 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Exact match already exists: {exactDuplicateName.name} ({exactDuplicateName.code})
                  </span>
                </p>
              )}
            </div>

            {/* Phone & Address (Evenly Aligned 2-Col Grid) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <label
                  htmlFor="register-customer-phone"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Mobile / Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="register-customer-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 94370 00000"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                {duplicatePhoneMatch ? (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>
                      Note: Phone matches {duplicatePhoneMatch.name} ({duplicatePhoneMatch.code})
                    </span>
                  </p>
                ) : (
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    For WhatsApp bills &amp; reminders
                  </span>
                )}
              </div>

              <div>
                <label
                  htmlFor="register-customer-address"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Address / Site Location
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="register-customer-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Chikiti Pentho / Bhubaneswar"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Defaults to Bhubaneswar / Khordha if blank
                </span>
              </div>
            </div>

            {/* Optional Email & GSTIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="register-customer-email"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="register-customer-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="register-customer-gstin"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  GSTIN <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="register-customer-gstin"
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="21AAAAA1234A1Z5"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono uppercase text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Full-Width Opening Balance Section (Remaining Balance vs Advance Paid) */}
            <OpeningBalanceField
              inputId="register-customer-opening"
              balanceType={openingBalanceType}
              onBalanceTypeChange={setOpeningBalanceType}
              amount={openingBalance}
              onAmountChange={setOpeningBalance}
            />

            {/* Form Actions */}
            <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setCreatedCustomer(null);
                }}
                className="px-4 py-2.5 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Clear Form</span>
              </button>

              <button
                type="submit"
                disabled={Boolean(exactDuplicateName)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs sm:text-sm shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Register Customer</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Live Directory & Recently Registered Customers */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Registered Customers
                </h2>
                <p className="text-xs text-slate-500">
                  {customers.filter((c) => !c.is_unidentified).length} total parties in directory
                </p>
              </div>
              <Link
                href="/customers"
                className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 shrink-0"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder="Check existing name, phone, or ID..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
            {recentCustomers.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-400">
                No matching customers found.
              </div>
            ) : (
              recentCustomers.map((c) => (
                <div
                  key={c.id}
                  className="px-4 py-3 hover:bg-slate-50/80 transition-colors flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {c.name}
                      </span>
                      {c.code && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono font-bold">
                          {c.code}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {c.phone ? c.phone : "No phone"} · {c.address || "Bhubaneswar / Khordha"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-[11px] font-bold ${
                        (c.opening_balance || 0) < 0
                          ? "text-emerald-700"
                          : (c.opening_balance || 0) > 0
                          ? "text-rose-700"
                          : "text-slate-700"
                      }`}
                    >
                      {formatCurrency(Math.abs(c.opening_balance || 0))}
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        (c.opening_balance || 0) < 0
                          ? "text-emerald-600"
                          : (c.opening_balance || 0) > 0
                          ? "text-rose-600"
                          : "text-slate-400"
                      }`}
                    >
                      {(c.opening_balance || 0) < 0
                        ? "Advance Paid"
                        : (c.opening_balance || 0) > 0
                        ? "Remaining Due"
                        : c.created_at
                        ? formatDate(c.created_at)
                        : "Registered"}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
