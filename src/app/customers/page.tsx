"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { 
  getCustomers, 
  saveCustomers, 
  getBills, 
  getPayments, 
  getReturns,
  getCustomerDiscounts,
  getCustomerUnallocatedPayments,
  getCustomerOutstandingBills,
  getPaymentConfirmedAmount,
  getPaymentPendingAmount,
  getNormalizedPaymentEntries,
  reversePaymentAllocation,
  getStoredUserRole,
  getBusinessProfile,
  updateCustomer,
  generateNextCustomerCode
} from "@/lib/storage";
import PaymentAllocationModal from "@/components/payments/PaymentAllocationModal";
import OpeningBalanceField, {
  OpeningBalanceType,
  splitSignedOpeningBalance,
  toSignedOpeningBalance,
} from "@/components/customers/OpeningBalanceField";
import { Customer, Bill, Payment, SalesReturn, CustomerDiscount, UserRole, BusinessProfile } from "@/lib/types";
import { formatCurrency, formatDate, getCategoryConfig } from "@/lib/utils";
import { exportElementToPdf } from "@/lib/pdfExport";
import { 
  Search, Plus, UserPlus, FileSpreadsheet, Eye, X, Check, Phone, MapPin, 
  Receipt, CreditCard, Printer, Download, ArrowDownRight, ArrowUpRight, 
  Loader2, Building2, CheckCircle2, ShieldCheck, AlertCircle,
  Sparkles, Layers, RotateCcw, History, ArrowRight, Lock, Edit2, Award
} from "lucide-react";
import * as XLSX from "xlsx";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [customerBills, setCustomerBills] = useState<Bill[]>([]);
  const [customerPayments, setCustomerPayments] = useState<Payment[]>([]);
  const [customerReturns, setCustomerReturns] = useState<SalesReturn[]>([]);
  const [customerDiscounts, setCustomerDiscounts] = useState<CustomerDiscount[]>([]);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(getBusinessProfile());

  // Allocation & Ledger tabs
  const [ledgerTab, setLedgerTab] = useState<"statement" | "allocations">("statement");
  const [allocationPayment, setAllocationPayment] = useState<Payment | null>(null);
  const [showAllocationModal, setShowAllocationModal] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>("owner");
  const [reversingAllocId, setReversingAllocId] = useState<string | null>(null);
  const [reversalReasonInput, setReversalReasonInput] = useState("");

  // Form State
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newOpeningType, setNewOpeningType] = useState<OpeningBalanceType>("remaining");
  const [newOpeningBalance, setNewOpeningBalance] = useState("0");

  // Edit Customer Modal State (Admin / Owner)
  const [showEditCustModal, setShowEditCustModal] = useState(false);
  const [editOpeningType, setEditOpeningType] = useState<OpeningBalanceType>("remaining");
  const [editCustData, setEditCustData] = useState({
    name: "",
    phone: "",
    address: "",
    gstin: "",
    opening_balance: "0",
  });
  const [editCustSuccess, setEditCustSuccess] = useState<string | null>(null);
  const [editCustError, setEditCustError] = useState<string | null>(null);

  const handleSaveCustomerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const res = updateCustomer(
      selectedCustomer.id,
      {
        name: editCustData.name,
        phone: editCustData.phone,
        address: editCustData.address,
        gstin: editCustData.gstin,
        opening_balance: toSignedOpeningBalance(editCustData.opening_balance, editOpeningType),
      },
      userRole === "admin" ? "System Administrator (Admin)" : "Pramod Maharaj (Owner)"
    );

    if (!res.success) {
      setEditCustError(res.error || "Failed to update customer.");
      return;
    }

    if (res.customer) {
      setSelectedCustomer(res.customer);
    }
    setEditCustSuccess("Customer details updated successfully!");
    loadCustomers();
    setTimeout(() => {
      setShowEditCustModal(false);
      setEditCustSuccess(null);
    }, 1200);
  };

  const loadCustomers = () => {
    const list = getCustomers();
    const allBills = getBills();
    const allPayments = getPayments();
    const allReturns = getReturns().filter(r => r.status === "approved" || r.is_verified);
    const allDiscounts = getCustomerDiscounts().filter(d => d.status !== "voided");

    // Reconcile customer balances with bills, payments, returns, and discounts
    let modified = false;
    const reconciled = list.map(c => {
      const bSum = allBills
        .filter(b => b.status !== "voided" && (b.customer_id === c.id || b.customer_name === c.name))
        .reduce((acc, b) => acc + (b.total_amount || 0), 0);
      const pSum = allPayments
        .filter(p => p.status !== "voided" && (p.customer_id === c.id || p.customer_name === c.name))
        .reduce((acc, p) => acc + (p.amount || 0), 0);
      const rSum = allReturns
        .filter(r => r.customer_id === c.id || r.customer_name === c.name)
        .reduce((acc, r) => acc + (r.amount || 0), 0);
      const dSum = allDiscounts
        .filter(d => d.customer_id === c.id || d.customer_name === c.name)
        .reduce((acc, d) => acc + (d.amount || 0), 0);

      const computedBal = Math.round(((c.opening_balance || 0) + bSum - pSum - rSum - dSum) * 100) / 100;
      if (c.total_bills_amount !== bSum || c.total_paid_amount !== pSum || c.current_balance !== computedBal) {
        modified = true;
        return {
          ...c,
          total_bills_amount: bSum,
          total_paid_amount: pSum,
          current_balance: computedBal
        };
      }
      return c;
    });

    if (modified) {
      saveCustomers(reconciled);
    }
    setCustomers(reconciled);
  };

  useEffect(() => {
    loadCustomers();
    setBusinessProfile(getBusinessProfile());
    const onDataUpdate = () => {
      loadCustomers();
      setBusinessProfile(getBusinessProfile());
    };
    window.addEventListener("tpm_data_updated", onDataUpdate);
    return () => window.removeEventListener("tpm_data_updated", onDataUpdate);
  }, []);

  const handleOpenLedger = (cust: Customer, initialTab: "statement" | "allocations" = "statement") => {
    setSelectedCustomer(cust);
    setLedgerTab(initialTab);
    const bills = getBills().filter(b => b.status !== "voided" && (b.customer_id === cust.id || b.customer_name === cust.name));
    const payments = getPayments().filter(p => p.status !== "voided" && (p.customer_id === cust.id || p.customer_name === cust.name));
    const returns = getReturns().filter(r => (r.customer_id === cust.id || r.customer_name === cust.name) && (r.status === "approved" || r.is_verified));
    const discounts = getCustomerDiscounts().filter(d => d.status !== "voided" && (d.customer_id === cust.id || d.customer_name === cust.name));
    setCustomerBills(bills);
    setCustomerPayments(payments);
    setCustomerReturns(returns);
    setCustomerDiscounts(discounts);
  };

  useEffect(() => {
    setUserRole(getStoredUserRole());
    if (selectedCustomer) {
      const bills = getBills().filter(b => b.status !== "voided" && (b.customer_id === selectedCustomer.id || b.customer_name === selectedCustomer.name));
      const payments = getPayments().filter(p => p.status !== "voided" && (p.customer_id === selectedCustomer.id || p.customer_name === selectedCustomer.name));
      const returns = getReturns().filter(r => (r.customer_id === selectedCustomer.id || r.customer_name === selectedCustomer.name) && (r.status === "approved" || r.is_verified));
      const discounts = getCustomerDiscounts().filter(d => d.status !== "voided" && (d.customer_id === selectedCustomer.id || d.customer_name === selectedCustomer.name));
      setCustomerBills(bills);
      setCustomerPayments(payments);
      setCustomerReturns(returns);
      setCustomerDiscounts(discounts);
    }
  }, [customers, selectedCustomer]);

  // Deep link from reports (e.g. Customer Outstanding Report): /customers?ledger=<customer id>
  const [ledgerParamHandled, setLedgerParamHandled] = useState(false);
  useEffect(() => {
    if (ledgerParamHandled || customers.length === 0) return;
    const ledgerId = new URLSearchParams(window.location.search).get("ledger");
    if (ledgerId) {
      const cust = customers.find(c => c.id === ledgerId);
      if (cust) handleOpenLedger(cust);
    }
    setLedgerParamHandled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, ledgerParamHandled]);

  // Compile detailed chronological ledger journal entries (Bills, Payments, Returns)
  const ledgerEntries = useMemo(() => {
    if (!selectedCustomer) return [];

    type Entry = {
      id: string;
      date: string;
      rawDate: string;
      type: "BILL" | "PAYMENT" | "RETURN" | "DISCOUNT";
      docNumber: string;
      category: string;
      particulars: string;
      goodsDescription?: string;
      itemLines?: string[];
      labourAmount?: number;
      transportAmount?: number;
      debit: number;
      credit: number;
      balance: number;
    };

    const list: Entry[] = [];
    const isServiceItem = (it: any) =>
      it.unit === "SERVICE" ||
      (it.item_name || "").toLowerCase().includes("labour") ||
      (it.item_name || "").toLowerCase().includes("transport");

    // 1. Bills (Debits)
    for (const b of customerBills) {
      let goodsDescription = "";
      let itemLines: string[] | undefined;
      if (b.bill_category === "cement") {
        const cItems = (b.items || []).filter(it => !isServiceItem(it) && it.item_category === "cement");
        if (cItems.length > 1) {
          itemLines = cItems.map(
            it => `${it.item_name} — ${it.quantity} Bags @ ${formatCurrency(it.unit_price)}/bag`
          );
          goodsDescription = itemLines.join("; ");
        } else {
          const type = b.cement_details?.cement_type || "Cement";
          const bags = b.cement_details?.qty_bags || (cItems[0]?.quantity || 0);
          const rate = b.cement_details?.unit_rate || (cItems[0]?.unit_price || 0);
          goodsDescription = bags > 0 
            ? `${type} Cement — ${bags} Bags @ ${formatCurrency(rate)}/bag` 
            : `${type} Cement Supply`;
        }
      } else if (b.bill_category === "rod") {
        const rItems = (b.items || []).filter(it => !isServiceItem(it) && it.item_category === "rod");
        if (rItems.length > 1) {
          itemLines = rItems.map(it => {
            const u = (it.unit || "").toUpperCase() === "PCS" ? "Pcs" : "Kg";
            return `${it.item_name} — ${Number(it.quantity || 0).toFixed(2)} ${u} @ ${formatCurrency(it.unit_price)}/${u === "Pcs" ? "pc" : "kg"}`;
          });
          goodsDescription = itemLines.join("; ");
        } else {
          const singleUnit = (rItems[0]?.unit || "").toUpperCase() === "PCS" ? "Pcs" : "Kg";
          const size = b.rod_details?.rod_size || "Steel";
          const kg = b.rod_details?.qty_kg || (rItems[0]?.quantity || 0);
          const rate = b.rod_details?.rate_per_kg || (rItems[0]?.unit_price || 0);
          goodsDescription = kg > 0 
            ? `TMT Steel Rod ${size} — ${kg.toFixed(2)} ${singleUnit} @ ${formatCurrency(rate)}/${singleUnit === "Pcs" ? "pc" : "kg"}` 
            : `TMT Steel Rod Supply`;
        }
      } else {
        const goodsItems = (b.items || []).filter(it => !isServiceItem(it));
        if (goodsItems.length > 0) {
          const formatted = goodsItems.map(it => `${it.item_name}${it.brand ? ` [${it.brand}]` : ""} (Qty: ${it.quantity})`);
          if (formatted.length > 1) itemLines = formatted;
          goodsDescription = formatted.join(", ");
        } else {
          goodsDescription = `${getCategoryConfig(b.bill_category).shortLabel} Items Supply`;
        }
      }

      const addOns: string[] = [];
      if (b.labour_details) {
        if (b.labour_details.loading && b.labour_details.loading.total > 0) {
          addOns.push(`Loading (${b.labour_details.loading.qty}×₹${b.labour_details.loading.rate}): ${formatCurrency(b.labour_details.loading.total)}`);
        }
        if (b.labour_details.unloading && b.labour_details.unloading.total > 0) {
          addOns.push(`Unloading (${b.labour_details.unloading.qty}×₹${b.labour_details.unloading.rate}): ${formatCurrency(b.labour_details.unloading.total)}`);
        }
        if (b.labour_details.extra_load && b.labour_details.extra_load.total > 0) {
          addOns.push(`Extra Load (${b.labour_details.extra_load.qty}×₹${b.labour_details.extra_load.rate}): ${formatCurrency(b.labour_details.extra_load.total)}`);
        }
      } else if (b.labour_amount) {
        addOns.push(`Labour Charge: ${formatCurrency(b.labour_amount)}`);
      }
      if (b.transport_amount) addOns.push(`Transport Charge: ${formatCurrency(b.transport_amount)}`);
      const particulars = addOns.length > 0 ? `${goodsDescription} [${addOns.join(", ")}]` : goodsDescription;

      list.push({
        id: b.id,
        date: b.bill_date ? formatDate(b.bill_date) : formatDate(b.created_at),
        rawDate: b.bill_date || b.created_at || "",
        type: "BILL",
        docNumber: `Bill #${b.bill_number}`,
        category: b.bill_category.toUpperCase(),
        particulars,
        goodsDescription,
        itemLines,
        labourAmount: b.labour_amount,
        transportAmount: b.transport_amount,
        debit: b.total_amount || 0,
        credit: 0,
        balance: 0
      });
    }

    // 2. Payments (Credits)
    for (const p of customerPayments) {
      const receiptShort = p.receipt_number || "";
      const confirmedCredit = getPaymentConfirmedAmount(p);
      const pendingCredit = getPaymentPendingAmount(p);
      const entries = getNormalizedPaymentEntries(p);
      const modeSummary =
        entries.length > 1
          ? entries.map((e) => `${e.payment_mode}: ${formatCurrency(e.amount)}`).join(" + ")
          : p.payment_mode;
      const pendingSuffix = pendingCredit > 0 ? ` • Pending/Uncleared: ${formatCurrency(pendingCredit)}` : "";
      list.push({
        id: p.id,
        date: p.payment_date ? formatDate(p.payment_date) : formatDate(p.created_at),
        rawDate: p.payment_date || p.created_at || "",
        type: "PAYMENT",
        docNumber: receiptShort ? `Receipt #${receiptShort}` : `Receipt #${p.receipt_number}`,
        category: entries.length > 1 ? "MULTI-MODE" : p.payment_mode,
        particulars: `Payment Received (${modeSummary})${p.reference_number ? ` • Ref: ${p.reference_number}` : ""}${pendingSuffix}${p.notes ? ` • ${p.notes}` : ""}`,
        debit: 0,
        credit: confirmedCredit,
        balance: 0
      });
    }

    // 3. Sales Returns (Credits)
    for (const r of customerReturns) {
      list.push({
        id: r.id,
        date: r.return_date ? formatDate(r.return_date) : formatDate(r.created_at),
        rawDate: r.return_date || r.created_at || "",
        type: "RETURN",
        docNumber: `Ret #${r.return_number.replace(/^RET-2026-/, "")}`,
        category: "RETURN",
        particulars: `Credit Note (${r.item_type || "Materials"})${r.reason ? ` — ${r.reason}` : ""}`,
        debit: 0,
        credit: r.amount || 0,
        balance: 0
      });
    }

    // 4. Discounts Allowed (Credits)
    for (const d of customerDiscounts) {
      list.push({
        id: d.id,
        date: d.discount_date ? formatDate(d.discount_date) : formatDate(d.created_at),
        rawDate: d.discount_date || d.created_at || "",
        type: "DISCOUNT",
        docNumber: `Disc #${d.discount_number}`,
        category: "DISCOUNT",
        particulars: `Discount Given${d.reason ? ` — ${d.reason}` : ""}${d.notes ? ` • ${d.notes}` : ""}`,
        debit: 0,
        credit: d.amount || 0,
        balance: 0,
      });
    }

    // Sort chronologically ascending by rawDate
    list.sort((a, b) => a.rawDate.localeCompare(b.rawDate));

    // Calculate running balance starting with opening balance
    let running = selectedCustomer.opening_balance || 0;
    for (const item of list) {
      running += item.debit - item.credit;
      item.balance = running;
    }

    return list;
  }, [selectedCustomer, customerBills, customerPayments, customerReturns, customerDiscounts]);

  const unallocatedPayments = useMemo(() => {
    if (!selectedCustomer) return [];
    return getCustomerUnallocatedPayments(selectedCustomer.id || selectedCustomer.name);
  }, [selectedCustomer, customerPayments]);

  const totalCustomerUnallocated = useMemo(() => {
    return unallocatedPayments.reduce((sum, p) => {
      const allocated = (p.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
      return sum + Math.max(0, p.amount - allocated);
    }, 0);
  }, [unallocatedPayments]);

  const customerOutstandingBills = useMemo(() => {
    if (!selectedCustomer) return [];
    return getCustomerOutstandingBills(selectedCustomer.id || selectedCustomer.name);
  }, [selectedCustomer, customerBills, customerPayments, customerReturns]);

  const customerAllocationsHistory = useMemo(() => {
    if (!selectedCustomer) return [];
    const list: {
      allocationId: string;
      paymentId: string;
      receiptNumber: string;
      paymentDate: string | null;
      paymentMode: string;
      billId: string;
      billNumber: string;
      allocatedAmount: number;
      allocatedBy?: string;
      allocatedAt: string;
      notes?: string;
    }[] = [];

    for (const p of customerPayments) {
      if (p.status !== "posted") continue;
      for (const a of p.allocations || []) {
        list.push({
          allocationId: a.id,
          paymentId: p.id,
          receiptNumber: p.receipt_number,
          paymentDate: p.payment_date,
          paymentMode: p.payment_mode,
          billId: a.bill_id,
          billNumber: a.bill_number,
          allocatedAmount: a.allocated_amount,
          allocatedBy: a.allocated_by,
          allocatedAt: a.created_at,
          notes: a.notes,
        });
      }
    }
    list.sort((a, b) => b.allocatedAt.localeCompare(a.allocatedAt));
    return list;
  }, [selectedCustomer, customerPayments]);

  const handleReverseAllocationFromLedger = (paymentId: string, allocId: string) => {
    const res = reversePaymentAllocation({
      payment_id: paymentId,
      allocation_id: allocId,
      reason: reversalReasonInput.trim() || undefined,
    });
    if (!res.success) {
      alert(res.error || "Failed to reverse allocation.");
      return;
    }
    setReversingAllocId(null);
    setReversalReasonInput("");
    loadCustomers();
  };

  // Clean Print Handler: hides all website layout and prints only the statement
  const handlePrint = () => {
    document.body.classList.add("printing-ledger");
    window.print();
    window.addEventListener(
      "afterprint",
      () => {
        document.body.classList.remove("printing-ledger");
      },
      { once: true }
    );
  };

  // High-Resolution PDF Download Handler using exportElementToPdf (matches exact A4 portrait dimensions)
  const handleDownloadPDF = async () => {
    if (!selectedCustomer) return;
    setIsGeneratingPDF(true);
    try {
      const safeName = selectedCustomer.name.replace(/[^a-zA-Z0-9_-]/g, "_");
      await exportElementToPdf({
        elementId: "printable-ledger-doc",
        filename: `${safeName}_Ledger_Statement.pdf`,
        widthPx: 740,
        orientation: "portrait",
      });
    } catch (err) {
      console.warn("Direct PDF generation fallback to print-to-PDF:", err);
      handlePrint();
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Export full ledger to Excel (.xlsx)
  const handleExportExcel = () => {
    if (!selectedCustomer) return;
    const rows = [
      ...(selectedCustomer.opening_balance !== 0
        ? [
            {
              "Date": "—",
              "Voucher / Doc #": "OB-001",
              "Category": "OP",
              "Particulars / Details": "Opening Balance Brought Forward",
              "Debit (Invoiced ₹)": selectedCustomer.opening_balance > 0 ? selectedCustomer.opening_balance : 0,
              "Credit (Received ₹)": selectedCustomer.opening_balance < 0 ? Math.abs(selectedCustomer.opening_balance) : 0,
              "Running Balance (₹)": selectedCustomer.opening_balance,
            },
          ]
        : []),
      ...ledgerEntries.map(e => ({
        "Date": e.date,
        "Voucher / Doc #": e.docNumber,
        "Category": e.category,
        "Particulars / Details": e.particulars,
        "Debit (Invoiced ₹)": e.debit || 0,
        "Credit (Received ₹)": e.credit || 0,
        "Running Balance (₹)": e.balance
      })),
    ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ledger Statement");
    const safeName = selectedCustomer.name.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeName}_Ledger.xlsx`);
  };

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const opBal = toSignedOpeningBalance(newOpeningBalance, newOpeningType);
    const newCust: Customer = {
      id: `cust-${Date.now()}`,
      name: newName.trim().toUpperCase(),
      code: generateNextCustomerCode(customers),
      phone: newPhone.trim(),
      address: newAddress.trim() || "Bhubaneswar / Khordha",
      is_unidentified: false,
      is_active: true,
      opening_balance: opBal,
      current_balance: opBal,
      total_bills_amount: 0,
      total_paid_amount: 0,
      created_at: new Date().toISOString()
    };

    const updated = [newCust, ...customers];
    saveCustomers(updated);
    setShowAddModal(false);
    setNewName("");
    setNewPhone("");
    setNewAddress("");
    setNewOpeningType("remaining");
    setNewOpeningBalance("0");
  };

  const filtered = customers.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) || 
    (c.phone && c.phone.includes(search)) ||
    (c.code && c.code.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Customer Ledger & Directory
          </h1>
          <p className="text-sm text-slate-500">
            {customers.length} total party accounts, opening balances and running ledgers
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/sales-summary"
            className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-3.5 py-2 rounded-lg text-sm font-semibold shadow-2xs transition-colors"
          >
            <Award className="w-4 h-4 text-amber-700" />
            <span>Customer Record</span>
          </Link>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex items-center gap-4 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search party by name, phone, code..."
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Customer Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Phone / Contact</th>
                <th className="py-3 px-4 text-right">Billed Amount</th>
                <th className="py-3 px-4 text-right">Total Paid</th>
                <th className="py-3 px-4 text-right">Net Balance</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-xs font-medium">
                    No customers found. Click &quot;Add Customer&quot; to register your first party.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 50).map((cust) => {
                  const isReceivable = cust.current_balance > 0;
                  return (
                    <tr key={cust.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-500 font-medium">
                        {cust.code || "PMR-0000"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          {cust.name}
                          {cust.is_unidentified && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600 font-normal">
                              Unidentified Over-the-Counter
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{cust.address}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {cust.phone || "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800">
                        {formatCurrency(cust.total_bills_amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                        {formatCurrency(cust.total_paid_amount)}
                      </td>
                      <td className={`py-3 px-4 text-right font-bold ${isReceivable ? "text-rose-600" : "text-emerald-600"}`}>
                        {formatCurrency(Math.abs(cust.current_balance || 0))}
                        <div className="text-[10px] font-normal text-slate-400">
                          {cust.current_balance > 0.01
                            ? "Remaining Due"
                            : cust.current_balance < -0.01
                            ? "Advance Paid"
                            : "Cleared"}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleOpenLedger(cust)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-xs transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ledger</span>
                          </button>
                          {(userRole === "admin" || userRole === "owner") && (
                            <button
                              onClick={() => {
                                setSelectedCustomer(cust);
                                const split = splitSignedOpeningBalance(cust.opening_balance);
                                setEditOpeningType(split.balanceType);
                                setEditCustData({
                                  name: cust.name,
                                  phone: cust.phone || "",
                                  address: cust.address || "",
                                  gstin: cust.gstin || "",
                                  opening_balance: split.amount,
                                });
                                setEditCustError(null);
                                setEditCustSuccess(null);
                                setShowEditCustModal(true);
                              }}
                              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              title="Edit Customer Profile (Admin / Owner)"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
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
      </div>

      {/* Customer Ledger Statement Drawer / Modal */}
      {selectedCustomer && (() => {
        const totalInvoiced = ledgerEntries.reduce((acc, e) => acc + (e.debit || 0), 0) + (selectedCustomer.opening_balance > 0 ? selectedCustomer.opening_balance : 0);
        const totalReceived = ledgerEntries.reduce((acc, e) => acc + (e.credit || 0), 0) + (selectedCustomer.opening_balance < 0 ? Math.abs(selectedCustomer.opening_balance) : 0);
        const netClosingBalance = totalInvoiced - totalReceived;
        const isOutstanding = netClosingBalance > 0;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto ledger-modal-overlay">
            <div className="bg-slate-100 rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden border border-slate-300 my-auto">
              {/* Modal Actions Bar (Top Toolbar) - Structured 2-Tier Header */}
              <div className="bg-slate-900 text-white shrink-0 no-print divide-y divide-slate-800">
                {/* Top Tier: Customer Details & Close */}
                <div className="px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-xs shrink-0">
                      TPM
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-bold text-xs sm:text-sm text-white tracking-tight truncate">
                          Customer Account Ledger
                        </h3>
                        <span className="text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-blue-300 font-mono shrink-0">
                          {selectedCustomer.code || "PMR-0001"}
                        </span>
                      </div>
                      <p className="text-[10px] sm:text-[11px] text-slate-300 font-medium truncate mt-0.5">
                        Party: <span className="font-bold text-white uppercase">{selectedCustomer.name}</span>
                        {selectedCustomer.phone && <span className="text-slate-400 ml-1.5">({selectedCustomer.phone})</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(userRole === "admin" || userRole === "owner") && (
                      <button
                        type="button"
                        onClick={() => {
                          const split = splitSignedOpeningBalance(selectedCustomer.opening_balance);
                          setEditOpeningType(split.balanceType);
                          setEditCustData({
                            name: selectedCustomer.name,
                            phone: selectedCustomer.phone || "",
                            address: selectedCustomer.address || "",
                            gstin: selectedCustomer.gstin || "",
                            opening_balance: split.amount,
                          });
                          setEditCustError(null);
                          setEditCustSuccess(null);
                          setShowEditCustModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600 text-blue-300 hover:text-white text-xs font-semibold flex items-center gap-1 border border-blue-500/30 transition-colors"
                        title="Edit Customer Details (Admin / Owner)"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Edit Details</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(null)}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors shrink-0"
                      title="Close modal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Bottom Tier: View Switcher (Left) & Actions (Right) */}
                <div className="px-3 sm:px-4 py-2 bg-slate-950/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                  {/* View Tabs: Official Statement vs Bill Allocations */}
                  <div className="flex bg-slate-800 p-1 rounded-lg text-xs font-semibold border border-slate-700 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLedgerTab("statement")}
                      className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                        ledgerTab === "statement" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-300 hover:text-white"
                      }`}
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Official Statement</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerTab("allocations")}
                      className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                        ledgerTab === "allocations" ? "bg-emerald-600 text-white shadow-2xs" : "text-slate-300 hover:text-white"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Bill Allocations</span>
                      {unallocatedPayments.length > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950">
                          {unallocatedPayments.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Action Buttons: Receive Payment, Print, PDF, Excel */}
                  {ledgerTab === "statement" && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                      <Link
                        href={`/payments?customer=${selectedCustomer.id}`}
                        title="Record a payment received from this customer"
                        className="flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors shadow-sm"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Receive Payment</span>
                      </Link>

                      <button
                        type="button"
                        onClick={handlePrint}
                        title="Print official statement on A4"
                        className="flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 transition-colors shadow-xs"
                      >
                        <Printer className="w-3.5 h-3.5 text-blue-300" />
                        <span>Print</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadPDF}
                        disabled={isGeneratingPDF}
                        title="Download statement as high-resolution PDF"
                        className="flex-1 sm:flex-initial flex items-center justify-center gap-1 px-3 sm:px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-sm disabled:opacity-50"
                      >
                        {isGeneratingPDF ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isGeneratingPDF ? "PDF..." : "Download PDF"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportExcel}
                        title="Export full ledger journal to Excel spreadsheet (.xlsx)"
                        className="flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors shadow-xs"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Excel</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Scrollable Document & Allocation Area */}
              <div className="p-2 sm:p-5 overflow-auto flex-1 bg-slate-200/70">
                {ledgerTab === "statement" ? (
                  <div className="w-fit min-w-full flex justify-start sm:justify-center">
                    <div className="flex flex-col items-start sm:items-center">
                      {/* Unallocated Payments Notice Banner on Statement view */}
                      {totalCustomerUnallocated > 0.005 && (
                        <div className="mb-3 w-[760px] max-w-full p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between gap-3 shadow-2xs no-print">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                            <div className="text-xs">
                              <span className="font-bold text-amber-950">Unallocated Payment Credit: </span>
                              <span className="font-extrabold text-emerald-700">{formatCurrency(totalCustomerUnallocated)}</span>
                              <span className="text-slate-500 ml-1">
                                ({unallocatedPayments.length} receipt{unallocatedPayments.length > 1 ? "s" : ""})
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (unallocatedPayments.length > 0) {
                                setAllocationPayment(unallocatedPayments[0]);
                                setShowAllocationModal(true);
                              } else {
                                setLedgerTab("allocations");
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-2xs shrink-0 flex items-center gap-1.5 justify-center"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Allocate to Bills</span>
                          </button>
                        </div>
                      )}

                      {/* Document Sheet Container: Print & PDF Optimized */}
                      <div
                        id="printable-ledger-doc"
                        className="bg-white text-slate-900 p-5 sm:p-6 space-y-3.5 text-xs rounded-xl border border-slate-300 shadow-xl box-border font-sans w-[740px] lg:w-[860px] max-w-full shrink-0 my-1 mx-auto"
                      >
                        {/* 1. Official Header / Business Letterhead */}
                        <div className="flex items-center justify-between pb-3 border-b-2 border-slate-900">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-lg bg-[#14243A] text-white font-black flex items-center justify-center text-base tracking-wider shrink-0 shadow-xs">
                              {businessProfile.shortName || "TPM"}
                            </div>
                            <div>
                              <h1 className="text-xl font-black text-slate-950 tracking-tight uppercase leading-tight">
                                {businessProfile.name}
                              </h1>
                              <p className="text-[11px] text-blue-900 font-bold uppercase tracking-wider">
                                {businessProfile.tagline || "Wholesale & Retail: Cement, TMT Steel Rods, Electricals & Hardware"}
                              </p>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {businessProfile.address} {businessProfile.phone ? `• Mob: ${businessProfile.phone}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 flex flex-col items-end gap-1">
                            <div className="inline-flex items-center justify-center h-7 px-2.5 rounded bg-slate-100 border border-slate-300 font-mono font-bold text-slate-900 text-[11px] leading-none shadow-2xs">
                              GSTIN: {businessProfile.gstin}
                            </div>
                            <div className="text-[10px] text-slate-500 font-medium">
                              Email: {businessProfile.email}
                            </div>
                          </div>
                        </div>

                        {/* 2. Statement Title Bar */}
                        <div className="bg-[#14243A] text-white px-3.5 py-2 rounded-lg flex items-center justify-between shadow-xs">
                          <div>
                            <h2 className="font-bold text-xs uppercase tracking-wider text-blue-200">
                              Statement of Account & Customer Running Ledger
                            </h2>
                            <p className="text-[9px] text-slate-300">
                              Chronological journal of posted bills, payments, and credit notes
                            </p>
                          </div>
                          <div className="text-right text-xs shrink-0">
                            <span className="text-slate-400 text-[10px]">Statement Date: </span>
                            <span className="font-bold text-white text-[11px]">{formatDate(new Date().toISOString())}</span>
                          </div>
                        </div>

                        {/* 3. Customer Info & Summary Box */}
                        <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                          {/* Left: Customer Info */}
                          <div className="space-y-1.5">
                            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                              Account / Customer Details
                            </div>
                            <div className="text-sm font-black text-slate-950 uppercase leading-tight">
                              {selectedCustomer.name}
                            </div>
                            <div className="text-[11px] text-slate-600 flex items-center gap-2">
                              <div className="inline-flex items-center justify-center h-5 px-2 rounded border border-blue-200 bg-blue-50 font-mono font-bold text-blue-700 text-[9px] leading-none">
                                {selectedCustomer.code || "PMR-0001"}
                              </div>
                              {selectedCustomer.phone && <span className="font-semibold text-slate-700">📞 {selectedCustomer.phone}</span>}
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1 leading-snug">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="break-words">{selectedCustomer.address || "Bhubaneswar / Khordha, Odisha"}</span>
                            </div>
                          </div>

                          {/* Right: Balance Overview Box */}
                          <div className="grid grid-cols-3 gap-1.5 text-center p-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
                            <div className="p-1 border-r border-slate-100 flex flex-col justify-center">
                              <div className="text-[9px] font-semibold text-slate-500 uppercase tracking-tight">Total Debits</div>
                              <div className="text-xs font-black text-slate-900 mt-0.5">
                                {formatCurrency(totalInvoiced)}
                              </div>
                              <div className="text-[8px] text-slate-400 font-medium">Opening + Bills (+)</div>
                            </div>
                            <div className="p-1 border-r border-slate-100 flex flex-col justify-center">
                              <div className="text-[9px] font-semibold text-slate-500 uppercase tracking-tight">Total Received</div>
                              <div className="text-xs font-black text-emerald-700 mt-0.5">
                                {formatCurrency(totalReceived)}
                              </div>
                              <div className="text-[8px] text-emerald-600 font-semibold">Credits (-)</div>
                            </div>
                            <div className={`p-1 rounded-md flex flex-col justify-center ${isOutstanding ? "bg-rose-50 border border-rose-200" : "bg-emerald-50 border border-emerald-200"}`}>
                              <div className="text-[9px] font-bold uppercase tracking-tight text-slate-600">Net Due</div>
                              <div className={`text-xs font-black mt-0.5 ${isOutstanding ? "text-rose-600" : "text-emerald-700"}`}>
                                {formatCurrency(Math.abs(netClosingBalance))}
                              </div>
                              <div className="text-[8px] font-bold text-slate-500 uppercase">
                                {netClosingBalance > 0 ? "Dr (Due)" : netClosingBalance < 0 ? "Cr (Adv)" : "Cleared"}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 4. Chronological Ledger Table with Responsive Column Widths */}
                        <div className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
                          <table className="w-full table-fixed text-left text-[11px] border-collapse">
                            <colgroup>
                              <col style={{ width: "10%" }} />
                              <col style={{ width: "14%" }} />
                              <col style={{ width: "34%" }} />
                              <col style={{ width: "9%" }} />
                              <col style={{ width: "11%" }} />
                              <col style={{ width: "10%" }} />
                              <col style={{ width: "12%" }} />
                            </colgroup>
                            <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[10px] uppercase">
                              <tr>
                                <th className="py-2.5 px-2">Date</th>
                                <th className="py-2.5 px-2">Doc #</th>
                                <th className="py-2.5 px-2">Particulars / Description</th>
                                <th className="py-2.5 px-1 text-center">Type</th>
                                <th className="py-2.5 px-2 text-right">Debit (₹)</th>
                                <th className="py-2.5 px-2 text-right">Credit (₹)</th>
                                <th className="py-2.5 px-2.5 text-right">Balance (₹)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-slate-800">
                              {/* Opening Balance Row if present */}
                              {selectedCustomer.opening_balance !== 0 && (
                                <tr className="bg-slate-50/70 italic text-[10px]">
                                  <td className="py-2.5 px-2 align-top font-mono text-slate-500">—</td>
                                  <td className="py-2.5 px-2 align-top font-mono text-slate-500">OB-001</td>
                                  <td className="py-2.5 px-2 align-top font-semibold text-slate-800">Opening Balance Brought Forward</td>
                                  <td className="py-2.5 px-1 align-top text-center">
                                    <div className="flex justify-center">
                                      <div className="inline-flex items-center justify-center h-5 px-2 rounded bg-slate-200 text-slate-700 font-bold font-mono text-[8px] leading-none">
                                        OP
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-2 align-top text-right font-mono whitespace-nowrap">
                                    {selectedCustomer.opening_balance > 0 ? formatCurrency(selectedCustomer.opening_balance) : "—"}
                                  </td>
                                  <td className="py-2.5 px-2 align-top text-right font-mono whitespace-nowrap">
                                    {selectedCustomer.opening_balance < 0 ? formatCurrency(Math.abs(selectedCustomer.opening_balance)) : "—"}
                                  </td>
                                  <td className="py-2.5 px-2.5 align-top text-right font-bold font-mono text-slate-900 whitespace-nowrap">
                                    <span>{formatCurrency(Math.abs(selectedCustomer.opening_balance))}</span>
                                    <span className={`ml-1 text-[9px] font-black ${selectedCustomer.opening_balance > 0 ? "text-rose-700" : "text-emerald-700"}`}>
                                      {selectedCustomer.opening_balance > 0 ? "Dr" : "Cr"}
                                    </span>
                                  </td>
                                </tr>
                              )}

                              {ledgerEntries.length === 0 && selectedCustomer.opening_balance === 0 ? (
                                <tr>
                                  <td colSpan={7} className="py-6 text-center text-slate-400 font-medium">
                                    No transactions recorded for this customer yet.
                                  </td>
                                </tr>
                              ) : (
                                ledgerEntries.map((e) => (
                                  <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="py-2.5 px-2 align-top font-mono text-slate-600 whitespace-nowrap text-[10px]">
                                      {e.date}
                                    </td>
                                    <td className="py-2.5 px-2 align-top font-mono font-bold text-slate-900 text-[10px] break-words leading-tight" title={e.docNumber}>
                                      {e.docNumber}
                                    </td>
                                    <td className="py-2.5 px-2 align-top text-[10px] leading-snug">
                                      {e.itemLines && e.itemLines.length > 1 ? (
                                        <ul className="space-y-0.5 font-semibold text-slate-900">
                                          {e.itemLines.map((line, idx) => (
                                            <li key={idx} className="flex items-start gap-1.5 break-words">
                                              <span className="text-[9px] font-mono text-slate-400 shrink-0 mt-[1px]">
                                                {idx + 1}.
                                              </span>
                                              <span>{line}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      ) : (
                                        <div className="font-semibold text-slate-900 break-words">
                                          {e.goodsDescription || e.particulars}
                                        </div>
                                      )}
                                      {(Boolean(e.labourAmount) || Boolean(e.transportAmount)) && (
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[9px]">
                                          {Boolean(e.labourAmount) && (
                                            <div className="inline-flex items-center gap-1 h-5 px-2 rounded bg-amber-50 text-amber-900 border border-amber-200/80 font-medium leading-none">
                                              <span className="text-amber-700">Labour Charge:</span>
                                              <span className="font-bold">+{formatCurrency(e.labourAmount || 0)}</span>
                                            </div>
                                          )}
                                          {Boolean(e.transportAmount) && (
                                            <div className="inline-flex items-center gap-1 h-5 px-2 rounded bg-blue-50 text-blue-900 border border-blue-200/80 font-medium leading-none">
                                              <span className="text-blue-700">Transport Charge:</span>
                                              <span className="font-bold">+{formatCurrency(e.transportAmount || 0)}</span>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-1 align-top text-center">
                                      <div className="flex justify-center">
                                        <div className={`inline-flex items-center justify-center h-5 px-2 rounded text-[9px] font-bold leading-none whitespace-nowrap ${
                                          e.type === "BILL"
                                            ? "bg-blue-100 text-blue-800"
                                            : e.type === "PAYMENT"
                                            ? "bg-emerald-100 text-emerald-800"
                                            : e.type === "DISCOUNT"
                                            ? "bg-amber-100 text-amber-800"
                                            : "bg-purple-100 text-purple-800"
                                        }`}>
                                          {e.category}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-2 align-top text-right font-mono font-semibold text-slate-900 text-[10px] whitespace-nowrap">
                                      {e.debit > 0 ? formatCurrency(e.debit) : "—"}
                                    </td>
                                    <td className="py-2.5 px-2 align-top text-right font-mono font-semibold text-emerald-700 text-[10px] whitespace-nowrap">
                                      {e.credit > 0 ? formatCurrency(e.credit) : "—"}
                                    </td>
                                    <td className="py-2.5 px-2.5 align-top text-right font-mono font-bold text-slate-900 whitespace-nowrap text-[10px]">
                                      <span>{formatCurrency(Math.abs(e.balance))}</span>
                                      <span className={`ml-1 text-[9px] font-black ${e.balance > 0 ? "text-rose-700" : e.balance < 0 ? "text-emerald-700" : "text-slate-400"}`}>
                                        {e.balance > 0 ? "Dr" : e.balance < 0 ? "Cr" : ""}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                              <tr>
                                <td colSpan={4} className="py-2.5 px-2.5 text-right uppercase tracking-wider text-[10px]">
                                  Period Total:
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono font-black text-slate-950 whitespace-nowrap text-[10px]">
                                  {formatCurrency(totalInvoiced)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono font-black text-emerald-700 whitespace-nowrap text-[10px]">
                                  {formatCurrency(totalReceived)}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono font-black whitespace-nowrap text-[10px]">
                                  <span className={isOutstanding ? "text-rose-600" : "text-emerald-700"}>
                                    {formatCurrency(Math.abs(netClosingBalance))}
                                  </span>
                                  <span className={`ml-1 text-[9px] font-black ${isOutstanding ? "text-rose-700" : "text-emerald-700"}`}>
                                    {netClosingBalance > 0 ? "Dr" : netClosingBalance < 0 ? "Cr" : ""}
                                  </span>
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>

                        {/* 5. Terms & Signatures Box */}
                        <div className="grid grid-cols-2 gap-6 pt-3 border-t border-slate-200">
                          <div className="space-y-1 text-[9px] text-slate-500">
                            <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                              Terms & Conditions:
                            </div>
                            <p>1. Please verify statement entries and report any discrepancy within 7 days.</p>
                            <p>2. Overdue balances are subject to agreed commercial credit terms.</p>
                            <p>3. This extract represents active reconciled entries in TPM Business ERP.</p>
                            <div className="pt-4">
                              <div className="border-t border-slate-300 w-44 pt-1 text-[9px] font-semibold text-slate-600">
                                Customer Signature / Seal
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col justify-between items-end text-right">
                            <div>
                              <div className="font-black text-slate-900 text-[11px] uppercase">
                                For {businessProfile.name}
                              </div>
                              <div className="text-[9px] text-slate-500 font-medium">
                                Authorized Signatory / Accounts Desk
                              </div>
                            </div>
                            <div className="border-t border-slate-300 w-44 pt-1 text-center">
                              <span className="text-[9px] text-slate-400 font-medium">[ Signature & Stamp ]</span>
                            </div>
                          </div>
                        </div>

                        {/* 6. System Footer */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[8px] text-slate-400 font-medium">
                          <span>TPM Business ERP • System Verified Ledger Extract</span>
                          <span>Computer Generated Document • Reconciled from live storage records</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                /* Dedicated Allocations & Outstanding Bills Management View (Requirement 1, 2, 3, 4, 11, 12) */
                <div className="w-full space-y-4 text-xs pb-6">
                  {/* Summary Metric Header */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Total Invoiced</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">{formatCurrency(totalInvoiced)}</div>
                      <div className="text-[10px] text-slate-400">Debits (+)</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Total Received</div>
                      <div className="text-base font-bold text-emerald-700 mt-0.5">{formatCurrency(totalReceived)}</div>
                      <div className="text-[10px] text-slate-400">Credits (−)</div>
                    </div>
                    <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 shadow-2xs">
                      <div className="text-[10px] font-bold uppercase text-emerald-800">Unallocated Credit</div>
                      <div className="text-base font-extrabold text-emerald-700 mt-0.5">{formatCurrency(totalCustomerUnallocated)}</div>
                      <div className="text-[10px] text-emerald-600 font-medium">{unallocatedPayments.length} receipt{unallocatedPayments.length !== 1 ? "s" : ""} available</div>
                    </div>
                    <div className={`p-3 rounded-xl border shadow-2xs ${isOutstanding ? "bg-rose-50 border-rose-200" : "bg-emerald-50 border-emerald-200"}`}>
                      <div className="text-[10px] font-bold uppercase text-slate-600">Net Balance</div>
                      <div className={`text-base font-extrabold mt-0.5 ${isOutstanding ? "text-rose-600" : "text-emerald-700"}`}>
                        {formatCurrency(Math.abs(netClosingBalance))}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        {netClosingBalance > 0 ? "Dr (Due / Receivable)" : netClosingBalance < 0 ? "Cr (Advance)" : "Cleared"}
                      </div>
                    </div>
                  </div>

                  {/* 1. Unallocated Payments Section (Requirement 1, 2, 4) */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                    <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-emerald-600" />
                          <span>Unallocated Customer Payment Receipts ({unallocatedPayments.length})</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Payments received with unallocated funds available to link to outstanding bills.
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Available Credit: {formatCurrency(totalCustomerUnallocated)}
                      </span>
                    </div>

                    {unallocatedPayments.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 font-medium space-y-1">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto" />
                        <p className="text-xs font-semibold text-slate-700">No Unallocated Payment Credits</p>
                        <p className="text-[11px] text-slate-400">All payment receipts for this customer have been completely allocated.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[620px]">
                          <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-3">Receipt No</th>
                              <th className="py-2.5 px-3">Customer / Party</th>
                              <th className="py-2.5 px-2">Mode</th>
                              <th className="py-2.5 px-2">Reference</th>
                              <th className="py-2.5 px-3 text-right">Total (₹)</th>
                              <th className="py-2.5 px-3 text-right">Allocated (₹)</th>
                              <th className="py-2.5 px-3 text-right">Unallocated Credit (₹)</th>
                              <th className="py-2.5 px-3 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-800">
                            {unallocatedPayments.map((p) => {
                              const allocated = (p.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
                              const unallocated = Math.max(0, (p.amount || 0) - allocated);

                              return (
                                <tr key={p.id} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3 font-mono text-slate-600">{formatDate(p.payment_date)}</td>
                                  <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">{p.receipt_number}</td>
                                  <td className="py-2.5 px-3 font-bold text-slate-900">{p.customer_name}</td>
                                  <td className="py-2.5 px-2">
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-100 text-purple-800">
                                      {p.payment_mode}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-2 font-mono text-slate-500">{p.reference_number || "—"}</td>
                                  <td className="py-2.5 px-3 text-right font-semibold text-slate-800">{formatCurrency(p.amount)}</td>
                                  <td className="py-2.5 px-3 text-right font-semibold text-purple-700">{formatCurrency(allocated)}</td>
                                  <td className="py-2.5 px-3 text-right font-black text-emerald-700 text-sm">{formatCurrency(unallocated)}</td>
                                  <td className="py-2.5 px-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAllocationPayment(p);
                                        setShowAllocationModal(true);
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition-colors"
                                    >
                                      <CreditCard className="w-3.5 h-3.5" />
                                      <span>Allocate Payment</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 2. Customer Outstanding Bills (Requirement 3) */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                    <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                          <Receipt className="w-4 h-4 text-blue-600" />
                          <span>Customer Outstanding Bills ({customerOutstandingBills.length})</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Unpaid and partially paid bills requiring payment allocation.
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Remaining Dues: {formatCurrency(customerOutstandingBills.reduce((s, b) => s + b.remaining_balance, 0))}
                      </span>
                    </div>

                    {customerOutstandingBills.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 font-medium space-y-1">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto" />
                        <p className="text-xs font-semibold text-slate-700">No Outstanding Bills</p>
                        <p className="text-[11px] text-slate-400">All bills for this customer have been completely cleared.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[580px]">
                          <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3">Bill No</th>
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-2">Category</th>
                              <th className="py-2.5 px-3 text-right">Total Bill (₹)</th>
                              <th className="py-2.5 px-3 text-right">Settled Amount (₹)</th>
                              <th className="py-2.5 px-3 text-right">Remaining Balance (₹)</th>
                              <th className="py-2.5 px-3 text-center">Status</th>
                              <th className="py-2.5 px-3 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-800">
                            {customerOutstandingBills.map((b) => (
                              <tr key={b.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 font-bold text-blue-700">Bill #{b.bill_number}</td>
                                <td className="py-2.5 px-3 font-mono text-slate-500">{formatDate(b.bill_date)}</td>
                                <td className="py-2.5 px-2">
                                  {(() => {
                                    const conf = getCategoryConfig(b.bill_category);
                                    return (
                                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${conf.badgeClass}`}>
                                        {conf.shortLabel}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="py-2.5 px-3 text-right font-medium text-slate-700">{formatCurrency(b.total_amount)}</td>
                                <td className="py-2.5 px-3 text-right font-medium text-emerald-700">{formatCurrency(b.total_settled_amount)}</td>
                                <td className="py-2.5 px-3 text-right font-bold text-rose-600 text-sm">{formatCurrency(b.remaining_balance)}</td>
                                <td className="py-2.5 px-3 text-center">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    b.payment_status === "paid" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                    b.payment_status === "partially_paid" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                    "bg-rose-50 text-rose-700 border-rose-200"
                                  }`}>
                                    {b.payment_status === "paid" ? "Paid" : b.payment_status === "partially_paid" ? "Partially Paid" : "Unpaid"}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (unallocatedPayments.length > 0) {
                                        setAllocationPayment(unallocatedPayments[0]);
                                        setShowAllocationModal(true);
                                      } else {
                                        alert("No unallocated payment receipts available. Please record a payment receipt first.");
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[11px] transition-colors"
                                  >
                                    <Layers className="w-3 h-3 text-blue-600" />
                                    <span>Allocate</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 3. Payment Allocation Journal & Audit Trail (Requirement 11, 12) */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                    <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                          <History className="w-4 h-4 text-purple-600" />
                          <span>Payment Allocation Journal & Audit Trail ({customerAllocationsHistory.length})</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Complete history of payment-to-bill linkages with authorized reversal capability.
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-500">
                        Role: <strong className="uppercase text-slate-800">{userRole}</strong> (Admin, Owner &amp; Manager can reverse)
                      </span>
                    </div>

                    {customerAllocationsHistory.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 font-medium">
                        No payment allocations have been linked for this customer yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[620px]">
                          <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3">Date Linked</th>
                              <th className="py-2.5 px-3">Payment Receipt</th>
                              <th className="py-2.5 px-3">Allocated to Bill</th>
                              <th className="py-2.5 px-3 text-right">Allocated Amount (₹)</th>
                              <th className="py-2.5 px-3">Authorized By</th>
                              <th className="py-2.5 px-3">Notes</th>
                              <th className="py-2.5 px-3 text-center">Reversal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-800">
                            {customerAllocationsHistory.map((item) => (
                              <tr key={item.allocationId} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 font-mono text-slate-500">{formatDate(item.allocatedAt)}</td>
                                <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">{item.receiptNumber}</td>
                                <td className="py-2.5 px-3 font-bold text-blue-700">Bill #{item.billNumber}</td>
                                <td className="py-2.5 px-3 text-right font-black text-slate-900">{formatCurrency(item.allocatedAmount)}</td>
                                <td className="py-2.5 px-3 text-slate-600 font-medium">{item.allocatedBy || "Pramod Maharaj (Owner)"}</td>
                                <td className="py-2.5 px-3 text-slate-500 italic">{item.notes || "—"}</td>
                                <td className="py-2.5 px-3 text-center">
                                  {userRole === "owner" || userRole === "manager" || userRole === "admin" ? (
                                    reversingAllocId === item.allocationId ? (
                                      <div className="flex items-center justify-center gap-1 animate-in fade-in">
                                        <input
                                          type="text"
                                          value={reversalReasonInput}
                                          onChange={(e) => setReversalReasonInput(e.target.value)}
                                          placeholder="Reason..."
                                          className="px-1.5 py-0.5 text-[10px] rounded border border-rose-300 w-20 focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleReverseAllocationFromLedger(item.paymentId, item.allocationId)}
                                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[10px] transition-colors"
                                        >
                                          Confirm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setReversingAllocId(null)}
                                          className="px-1 py-0.5 text-slate-400 hover:text-slate-700 text-[10px]"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReversingAllocId(item.allocationId);
                                          setReversalReasonInput("");
                                        }}
                                        title="Reverse this allocation and restore payment credit"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 transition-colors text-[10px]"
                                      >
                                        <RotateCcw className="w-3 h-3 text-rose-600" />
                                        <span>Reverse</span>
                                      </button>
                                    )
                                  ) : (
                                    <span className="text-[10px] text-slate-400">Protected</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Payment Allocation Modal */}
      {showAllocationModal && (
        <PaymentAllocationModal
          isOpen={showAllocationModal}
          onClose={() => {
            setShowAllocationModal(false);
            setAllocationPayment(null);
          }}
          payment={allocationPayment}
          onSuccess={() => {
            loadCustomers();
          }}
        />
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-base">Create New Customer</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Customer / Party Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. SIBANI JENAPUR"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 uppercase"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 94370 00000"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Address / Site Location</label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="e.g. Loknathpur / Bhubaneswar"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <OpeningBalanceField
                inputId="add-customer-opening"
                compact
                balanceType={newOpeningType}
                onBalanceTypeChange={setNewOpeningType}
                amount={newOpeningBalance}
                onAmountChange={setNewOpeningBalance}
              />

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit Customer Modal (Admin & Owner Full Control) */}
      {showEditCustModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Edit Customer Profile</h3>
                  <p className="text-[11px] text-slate-500">
                    ID: <strong>{selectedCustomer.code || selectedCustomer.id}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditCustModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomerEdit} className="p-5 space-y-4 text-xs">
              {editCustSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{editCustSuccess}</span>
                </div>
              )}
              {editCustError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{editCustError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Customer / Party Legal Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editCustData.name}
                  onChange={(e) => setEditCustData({ ...editCustData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-bold text-slate-900 uppercase focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. 94370 12345"
                    value={editCustData.phone}
                    onChange={(e) => setEditCustData({ ...editCustData, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="21AAAAA1234A1Z5"
                    value={editCustData.gstin}
                    onChange={(e) => setEditCustData({ ...editCustData, gstin: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono uppercase focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Site / Delivery Address
                </label>
                <input
                  type="text"
                  placeholder="e.g. Chikiti Pentho, Ganesh Nagar, Ganjam"
                  value={editCustData.address}
                  onChange={(e) => setEditCustData({ ...editCustData, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                />
              </div>

              <OpeningBalanceField
                inputId="edit-customer-opening"
                compact
                label="Opening Balance Baseline (₹)"
                balanceType={editOpeningType}
                onBalanceTypeChange={setEditOpeningType}
                amount={editCustData.opening_balance}
                onAmountChange={(val) => setEditCustData({ ...editCustData, opening_balance: val })}
              />

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditCustModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
