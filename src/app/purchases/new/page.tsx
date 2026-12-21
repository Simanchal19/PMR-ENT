"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import {
  getSuppliers,
  createSupplier,
  createPurchaseBill,
  getCementBrands,
  getRodSizes,
  getPaymentModes,
  getBusinessBankAccounts,
  getUpiProviders,
  getHardwareItems,
  getUnifiedProductSuggestions,
  upsertSavedProduct,
  upsertSavedProductsBatch,
  calculateInventoryStock,
  getStoredUserRole,
} from "@/lib/storage";
import { validateTransactionDate } from "@/lib/dateUtils";
import {
  Supplier,
  BillCategory,
  PurchaseBill,
  CementBrand,
  RodSize,
  HardwareItem,
  PaymentMode,
  PaymentModeOption,
  BusinessBankAccount,
  UpiProviderOption,
  BankTransferType,
  ChequeStatus,
  PaymentEntryStatus,
  StockItemSummary,
} from "@/lib/types";
import { formatCurrency, getTodayDateString, BILL_CATEGORIES, getCategoryConfig } from "@/lib/utils";
import { getClientSession } from "@/lib/auth";
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Search,
  X,
  ChevronDown,
  Settings2,
  Truck,
  Package,
  Hammer,
  Zap,
  Building2,
  CreditCard,
  Layers,
  Droplet,
  Wrench,
  Paintbrush,
  Cog,
  MapPin,
  AlertTriangle,
} from "lucide-react";

const categoryIconMap: Record<string, any> = {
  mix: Layers,
  cement: Package,
  rod: Hammer,
  daily: Zap,
  plumbing: Droplet,
  hardware: Wrench,
  paints: Paintbrush,
  machinery: Cog,
  ceramic: Layers,
};
import {
  CementBrandManagerModal,
  RodSizeManagerModal,
  PaymentModeManagerModal,
} from "@/components/admin/MasterCatalogModals";

export default function CreatePurchaseBillPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Quick Add Supplier Modal
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [newSupName, setNewSupName] = useState("");
  const [newSupPhone, setNewSupPhone] = useState("");
  const [newSupGstin, setNewSupGstin] = useState("");
  const [newSupAddress, setNewSupAddress] = useState("");
  const [newSupCategory, setNewSupCategory] = useState<"cement" | "rod" | "daily" | "all">("all");
  const [newSupOpening, setNewSupOpening] = useState("0");

  // Purchase Voucher Fields
  const [category, setCategory] = useState<BillCategory>("cement");
  const [purchaseDate, setPurchaseDate] = useState(getTodayDateString());
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState("");
  const [dispatchPlantAddress, setDispatchPlantAddress] = useState("");
  const [transporterName, setTransporterName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [challanNumber, setChallanNumber] = useState("");
  const [freightAmount, setFreightAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [successBill, setSuccessBill] = useState<PurchaseBill | null>(null);

  // Cement Fields
  const [cementType, setCementType] = useState("LNT");
  const [cementBags, setCementBags] = useState("");
  const [cementPurchaseRate, setCementPurchaseRate] = useState("");

  // Cement Extra Charges (Labour Unloading & Staff/Stock Charges)
  const [labourBags, setLabourBags] = useState("");
  const [labourRate, setLabourRate] = useState("");
  const [labourBagsEdited, setLabourBagsEdited] = useState(false);
  const [staffBags, setStaffBags] = useState("");
  const [staffRate, setStaffRate] = useState("");
  const [staffBagsEdited, setStaffBagsEdited] = useState(false);

  // Rod Fields
  const [rodSize, setRodSize] = useState("10mm");
  const [rodKg, setRodKg] = useState("");
  const [rodPurchaseRate, setRodPurchaseRate] = useState("");

  // Electrical / Hardware & Line Items
  const [dailyItems, setDailyItems] = useState([
    { name: "", brand: "", qty: "" as any, rate: "" as any, amount: 0 },
  ]);

  // Immediate Payment Option at Purchase Entry
  const [settlementType, setSettlementType] = useState<"credit" | "full" | "partial">("credit");
  const [partialPaidAmount, setPartialPaidAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [paymentRef, setPaymentRef] = useState("");
  const [payProvider, setPayProvider] = useState("PhonePe");
  const [payUpiId, setPayUpiId] = useState("");
  const [payBankAccountId, setPayBankAccountId] = useState("");
  const [payBankName, setPayBankName] = useState("");
  const [payTransferType, setPayTransferType] = useState<BankTransferType>("NEFT");
  const [payChequeNo, setPayChequeNo] = useState("");
  const [payChequeDate, setPayChequeDate] = useState(getTodayDateString());
  const [payChequeStatus, setPayChequeStatus] = useState<ChequeStatus>("received");
  const [payEntryStatus, setPayEntryStatus] = useState<PaymentEntryStatus>("confirmed");
  const [bankAccounts, setBankAccounts] = useState<BusinessBankAccount[]>([]);
  const [upiProviders, setUpiProviders] = useState<UpiProviderOption[]>([]);

  // Master Catalogs & Stock
  const [cementBrands, setCementBrands] = useState<CementBrand[]>([]);
  const [rodSizes, setRodSizes] = useState<RodSize[]>([]);
  const [hardwareItems, setHardwareItems] = useState<HardwareItem[]>([]);
  const [savedProductRev, setSavedProductRev] = useState(0);
  const [paymentModes, setPaymentModes] = useState<PaymentModeOption[]>([]);
  const [cementStockMap, setCementStockMap] = useState<Record<string, StockItemSummary>>({});
  const [rodStockMap, setRodStockMap] = useState<Record<string, StockItemSummary>>({});

  const [isAdmin, setIsAdmin] = useState(false);
  const [showCementModal, setShowCementModal] = useState(false);
  const [showRodModal, setShowRodModal] = useState(false);
  const [showPayModesModal, setShowPayModesModal] = useState(false);

  const handleCategorySelect = (newCat: BillCategory) => {
    setCategory(newCat);
  };

  const loadAll = () => {
    setSuppliers(getSuppliers());
    const bList = getCementBrands();
    const sList = getRodSizes();
    const hList = getHardwareItems();
    const pModes = getPaymentModes();
    setCementBrands(bList);
    setRodSizes(sList);
    setHardwareItems(hList);
    setPaymentModes(pModes);
    const accts = getBusinessBankAccounts();
    setBankAccounts(accts);
    const upis = getUpiProviders();
    setUpiProviders(upis);
    if (upis.length > 0 && !upis.some((u) => u.name === payProvider)) {
      setPayProvider(upis[0].name);
    }
    const activeAcct = accts.find((a) => a.is_active);
    if (activeAcct && !payBankAccountId) {
      setPayBankAccountId(activeAcct.id);
      setPayBankName(activeAcct.bank_name);
    }

    const stock = calculateInventoryStock();
    const cMap: Record<string, StockItemSummary> = {};
    stock.cementStock.forEach((s) => {
      cMap[s.name.toUpperCase()] = s;
    });
    setCementStockMap(cMap);

    const rMap: Record<string, StockItemSummary> = {};
    stock.rodStock.forEach((s) => {
      rMap[s.name.toLowerCase()] = s;
    });
    setRodStockMap(rMap);

    const activeB = bList.filter((b) => b.isActive);
    if (activeB.length > 0 && !activeB.some((b) => b.name === cementType)) {
      setCementType(activeB[0].name);
    }

    const activeS = sList.filter((s) => s.isActive);
    if (activeS.length > 0 && !activeS.some((s) => s.size === rodSize)) {
      setRodSize(activeS[0].size);
    }

    const session = getClientSession();
    const role = session?.user?.role || getStoredUserRole();
    setIsAdmin(role === "admin" || role === "owner");
  };

  useEffect(() => {
    loadAll();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const catParam = params.get("category");
      if (catParam && BILL_CATEGORIES.some((c) => c.id === catParam)) {
        setCategory(catParam as BillCategory);
      }
    }
    window.addEventListener("tpm_data_updated", loadAll);
    return () => window.removeEventListener("tpm_data_updated", loadAll);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Totals calculation (no GST tax added on purchase entry)
  const cementBagsNum = parseFloat(cementBags) || 0;
  const cementRateNum = parseFloat(cementPurchaseRate) || 0;
  const cementSubtotal = Number((cementBagsNum * cementRateNum).toFixed(2));

  const labourBagsNum = parseFloat(labourBags) || 0;
  const labourRateNum = parseFloat(labourRate) || 0;
  const labourAmount = Number((labourBagsNum * labourRateNum).toFixed(2));

  const staffBagsNum = parseFloat(staffBags) || 0;
  const staffRateNum = parseFloat(staffRate) || 0;
  const staffAmount = Number((staffBagsNum * staffRateNum).toFixed(2));

  const totalExtraCharges = Number((labourAmount + staffAmount).toFixed(2));

  const rodSubtotal = (parseFloat(rodKg) || 0) * (parseFloat(rodPurchaseRate) || 0);
  const dailySubtotal = dailyItems.reduce((acc, it) => acc + (it.amount || 0), 0);

  const itemsSubtotal =
    category === "cement" ? cementSubtotal : category === "rod" ? rodSubtotal : dailySubtotal;
  const freight = category === "cement" ? totalExtraCharges : parseFloat(freightAmount) || 0;

  const currentTotal = Number((itemsSubtotal + freight).toFixed(2));

  const handleCementBagsChange = (val: string) => {
    setCementBags(val);
    if (!labourBagsEdited) setLabourBags(val);
    if (!staffBagsEdited) setStaffBags(val);
  };

  const matchingSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone || "").includes(q) ||
        (s.gstin || "").toLowerCase().includes(q) ||
        (s.code || "").toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId);

  const handleSelectSupplier = (s: Supplier) => {
    setSelectedSupplierId(s.id);
    setSupplierSearch(s.name);
    setIsDropdownOpen(false);
  };

  const handleQuickCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim()) return;
    const created = createSupplier({
      name: newSupName,
      phone: newSupPhone,
      gstin: newSupGstin,
      address: newSupAddress,
      supply_category: newSupCategory,
      opening_balance: parseFloat(newSupOpening) || 0,
    });
    loadAll();
    handleSelectSupplier(created);
    setShowAddSupplierModal(false);
    setNewSupName("");
    setNewSupPhone("");
    setNewSupGstin("");
    setNewSupAddress("");
    setNewSupOpening("0");
  };

  const purchaseProductSuggestions = useMemo(
    () => getUnifiedProductSuggestions(category, { hardwareItems }),
    [category, hardwareItems, savedProductRev]
  );

  const handleAddDailyItem = () => {
    setDailyItems([...dailyItems, { name: "", brand: "", qty: "" as any, rate: "" as any, amount: 0 }]);
  };

  const handleDailyItemChange = (index: number, field: string, val: any) => {
    const updated = [...dailyItems];
    updated[index] = { ...updated[index], [field]: val };
    if (field === "name") {
      const match = hardwareItems.find((h) => h.name.toLowerCase() === String(val).toLowerCase());
      if (match && (!updated[index].rate || updated[index].rate === "0")) {
        const suggestedRate = Math.round((match.defaultRate || 0) * 0.82);
        if (suggestedRate > 0) {
          updated[index].rate = suggestedRate as any;
          if (!updated[index].qty) updated[index].qty = "1" as any;
          const q = parseFloat(updated[index].qty) || 1;
          updated[index].amount = q * suggestedRate;
        }
      }
    }
    if (field === "qty" || field === "rate") {
      const q = parseFloat(field === "qty" ? val : updated[index].qty) || 0;
      const r = parseFloat(field === "rate" ? val : updated[index].rate) || 0;
      updated[index].amount = q * r;
    }
    setDailyItems(updated);
  };

  const handleRemoveDailyItem = (index: number) => {
    if (dailyItems.length <= 1) return;
    setDailyItems(dailyItems.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier || currentTotal <= 0) return;

    const dateCheck = validateTransactionDate(purchaseDate, { label: "Purchase Invoice Date" });
    if (!dateCheck.ok) {
      alert(dateCheck.error);
      return;
    }

    const paidNow =
      settlementType === "full"
        ? currentTotal
        : settlementType === "partial"
        ? Math.min(currentTotal, parseFloat(partialPaidAmount) || 0)
        : 0;

    const selectedAcct = bankAccounts.find((b) => b.id === payBankAccountId);
    const upperPayMode = (paymentMode || "CASH").toUpperCase().trim() as PaymentMode;
    const isChequePay = upperPayMode === "CHEQUE";
    const isUpiPay = upperPayMode === "UPI";
    const isBankPay =
      upperPayMode === "BANK_TRANSFER" ||
      upperPayMode === "NEFT" ||
      upperPayMode === "RTGS" ||
      upperPayMode === "IMPS" ||
      upperPayMode === "SBI";

    if (paidNow > 0 && isChequePay) {
      if (!payChequeNo.trim()) {
        alert("Cheque number is required for Cheque payment.");
        return;
      }
      if (!payBankName.trim()) {
        alert("Cheque issuing bank name is required for Cheque payment.");
        return;
      }
    }

    const immediateEntries =
      paidNow > 0
        ? [
            {
              payment_mode: upperPayMode,
              amount: Number(paidNow.toFixed(2)),
              payment_status: isChequePay
                ? ((payChequeStatus === "cleared"
                    ? "confirmed"
                    : payChequeStatus === "bounced"
                    ? "failed"
                    : "pending") as PaymentEntryStatus)
                : payEntryStatus,
              transaction_reference: isChequePay
                ? payChequeNo.trim()
                : paymentRef.trim() || undefined,
              provider: isUpiPay ? payProvider : undefined,
              upi_id: isUpiPay ? payUpiId.trim() || undefined : undefined,
              receiving_account_id:
                isUpiPay || isBankPay || isChequePay ? selectedAcct?.id || undefined : undefined,
              receiving_account_label:
                (isUpiPay || isBankPay || isChequePay) && selectedAcct
                  ? `${selectedAcct.account_display_name} (${selectedAcct.account_number_masked})`
                  : undefined,
              bank_name:
                isChequePay || isBankPay
                  ? payBankName.trim() || selectedAcct?.bank_name || undefined
                  : isUpiPay
                  ? selectedAcct?.bank_name || undefined
                  : undefined,
              transfer_type: isBankPay ? payTransferType : undefined,
              cheque_number: isChequePay ? payChequeNo.trim() : undefined,
              cheque_date: isChequePay ? payChequeDate : undefined,
              cheque_status: isChequePay ? payChequeStatus : undefined,
              payment_date: dateCheck.ymd,
            },
          ]
        : undefined;

    const billPayload: Parameters<typeof createPurchaseBill>[0] = {
      supplier_id: selectedSupplier.id,
      supplier_name: selectedSupplier.name,
      supplier_invoice_number: supplierInvoiceNo,
      supplier_gstin: selectedSupplier.gstin,
      dispatch_plant_address: dispatchPlantAddress,
      transporter_name: transporterName,
      challan_number: challanNumber,
      bill_category: category,
      purchase_date: purchaseDate,
      vehicle_number: vehicleNumber,
      subtotal: itemsSubtotal,
      freight_amount: freight,
      tax_type: "intra_state",
      gst_rate: 0,
      cgst_rate: 0,
      sgst_rate: 0,
      igst_rate: 0,
      cgst_amount: 0,
      sgst_amount: 0,
      igst_amount: 0,
      tax_amount: 0,
      total_amount: currentTotal,
      notes,
      items: [],
      paid_amount: paidNow,
      payment_mode: upperPayMode,
      payment_reference: isChequePay ? payChequeNo.trim() : paymentRef,
      payment_entries: immediateEntries,
    };

    if (category === "cement") {
      billPayload.labour_unloading_bags = labourBagsNum;
      billPayload.labour_unloading_rate = labourRateNum;
      billPayload.labour_unloading_amount = labourAmount;
      billPayload.staff_stock_bags = staffBagsNum;
      billPayload.staff_stock_rate = staffRateNum;
      billPayload.staff_stock_amount = staffAmount;
      billPayload.cement_details = {
        cement_type: cementType,
        qty_bags: cementBagsNum,
        unit_rate: cementRateNum,
        amount: cementSubtotal,
      };
      billPayload.items = [
        {
          id: "pitem-1",
          bill_id: "",
          item_name: `Cement Purchase - ${cementType}`,
          item_category: "CEMENT",
          quantity: cementBagsNum,
          unit: "BAGS",
          unit_price: cementRateNum,
          total_amount: cementSubtotal,
        },
      ];
    } else if (category === "rod") {
      const kg = parseFloat(rodKg) || 0;
      const rate = parseFloat(rodPurchaseRate) || 0;
      billPayload.rod_details = {
        rod_size: rodSize,
        qty_kg: kg,
        rate_per_kg: rate,
        amount: rodSubtotal,
      };
      billPayload.items = [
        {
          id: "pitem-1",
          bill_id: "",
          item_name: `TMT Steel Rod Purchase - ${rodSize}`,
          item_category: "ROD",
          quantity: kg,
          unit: "KG",
          unit_price: rate,
          total_amount: rodSubtotal,
        },
      ];
    } else {
      billPayload.daily_details = {
        item_type: category.toUpperCase(),
        amount: dailySubtotal,
      };
      billPayload.items = dailyItems.map((it, idx) => ({
        id: `pitem-${idx}`,
        bill_id: "",
        item_name: it.name || `${getCategoryConfig(category).shortLabel} Stock`,
        brand: (it.brand || "").trim() || undefined,
        item_category: category.toUpperCase(),
        quantity: parseFloat(it.qty) || 1,
        unit: "NOS",
        unit_price: parseFloat(it.rate) || 0,
        total_amount: it.amount || 0,
      }));
      upsertSavedProductsBatch(
        dailyItems
          .filter((it) => String(it.name || "").trim().length >= 2)
          .map((it) => ({
            name: it.name,
            category,
            brand: it.brand,
            incrementUsage: true,
          }))
      );
      setSavedProductRev((r) => r + 1);
    }

    const created = createPurchaseBill(billPayload);
    setSuccessBill(created);
    loadAll();
  };

  const resetFormForNext = () => {
    setSuccessBill(null);
    setSupplierInvoiceNo("");
    setDispatchPlantAddress("");
    setTransporterName("");
    setVehicleNumber("");
    setChallanNumber("");
    setFreightAmount("");
    setCementBags("");
    setCementPurchaseRate("");
    setLabourBags("");
    setLabourRate("");
    setLabourBagsEdited(false);
    setStaffBags("");
    setStaffRate("");
    setStaffBagsEdited(false);
    setRodKg("");
    setRodPurchaseRate("");
    setDailyItems([{ name: "", brand: "", qty: "" as any, rate: "" as any, amount: 0 }]);
    setSettlementType("credit");
    setPartialPaidAmount("");
    setPaymentRef("");
    setNotes("");
  };

  const activeCementStock = cementStockMap[cementType.toUpperCase()];
  const currentCementStockQty = activeCementStock?.available_stock ?? 0;
  const afterInwardCementStockQty = Number((currentCementStockQty + cementBagsNum).toFixed(2));
  const activeRodStock = rodStockMap[rodSize.toLowerCase()];

  return (
    <div className="w-full mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/purchases"
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Record Purchase Bill & Stock Inward
            </h1>
            <p className="text-sm text-slate-500">
              Enter supplier invoices to automatically update godown inventory and supplier payable ledgers
            </p>
          </div>
        </div>

        <Link
          href="/inventory"
          className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
        >
          <Package className="w-4 h-4 text-emerald-600" />
          <span>View Godown Stock</span>
        </Link>
      </div>

      {successBill ? (
        <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-6 space-y-5 animate-fadeIn">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                Stock Inward & Payable Posted
              </span>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                Purchase Voucher #{successBill.purchase_number} Recorded Successfully!
              </h2>
              <p className="text-xs text-slate-500">
                Supplier: <strong className="text-slate-800">{successBill.supplier_name}</strong> •
                Invoice: <strong className="font-mono">{successBill.supplier_invoice_number}</strong>
                {successBill.challan_number && (
                  <span>
                    {" "}• Challan: <strong className="font-mono">{successBill.challan_number}</strong>
                  </span>
                )}
                {successBill.dispatch_plant_address && (
                  <span>
                    {" "}• Plant: <strong className="text-slate-700">{successBill.dispatch_plant_address}</strong>
                  </span>
                )}
                {successBill.supplier_gstin && (
                  <span>
                    {" "}• GSTIN: <strong className="font-mono">{successBill.supplier_gstin}</strong>
                  </span>
                )}
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Total Purchase Value</div>
              <div className="text-xl font-black text-slate-900">
                {formatCurrency(successBill.total_amount)}
              </div>
              <span
                className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  successBill.payment_status === "paid"
                    ? "bg-emerald-100 text-emerald-800"
                    : successBill.payment_status === "partially_paid"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {successBill.payment_status.replace("_", " ")}
              </span>
            </div>
          </div>

          {/* Purchase Breakdown Details Card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Goods Subtotal</span>
              <span className="font-bold text-slate-800">{formatCurrency(successBill.subtotal)}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                {successBill.bill_category === "cement" ? "Labour & Staff Charges" : "Freight Charges"}
              </span>
              <span className="font-bold text-slate-800">{formatCurrency(successBill.freight_amount)}</span>
              {successBill.bill_category === "cement" &&
                ((successBill.labour_unloading_amount || 0) > 0 || (successBill.staff_stock_amount || 0) > 0) && (
                  <span className="block text-[10px] text-slate-500">
                    Labour: {formatCurrency(successBill.labour_unloading_amount || 0)} • Staff:{" "}
                    {formatCurrency(successBill.staff_stock_amount || 0)}
                  </span>
                )}
            </div>
            <div>
              <span className="text-[10px] text-emerald-700 font-bold uppercase block">Grand Total</span>
              <span className="font-bold text-emerald-900">{formatCurrency(successBill.total_amount)}</span>
            </div>
          </div>

          {successBill.cement_details && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs flex items-center justify-between">
              <div>
                <span className="font-bold text-emerald-950">
                  +{successBill.cement_details.qty_bags} Bags of {successBill.cement_details.cement_type}
                </span>{" "}
                <span className="text-emerald-700">added to Godown Stock</span>
              </div>
              <span className="font-bold text-emerald-900">
                Updated Stock:{" "}
                {cementStockMap[successBill.cement_details.cement_type.toUpperCase()]?.available_stock ??
                  successBill.cement_details.qty_bags}{" "}
                Bags
              </span>
            </div>
          )}

          {successBill.rod_details && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs flex items-center justify-between">
              <div>
                <span className="font-bold text-amber-950">
                  +{successBill.rod_details.qty_kg} Kg of {successBill.rod_details.rod_size} TMT Rod
                </span>{" "}
                <span className="text-amber-700">added to Godown Stock</span>
              </div>
              <span className="font-bold text-amber-900">
                Updated Stock:{" "}
                {rodStockMap[successBill.rod_details.rod_size.toLowerCase()]?.available_stock ??
                  successBill.rod_details.qty_kg}{" "}
                Kg
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <Link
              href="/inventory"
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold"
            >
              View Live Inventory
            </Link>
            <Link
              href="/purchases"
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold"
            >
              Go to Purchases & Suppliers
            </Link>
            <button
              type="button"
              onClick={resetFormForNext}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm"
            >
              + Record Another Purchase
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Category Selector */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                1. Select Purchase Stock Category
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                {BILL_CATEGORIES.map((cat) => {
                  const Icon = categoryIconMap[cat.id] || Package;
                  return (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => handleCategorySelect(cat.id as BillCategory)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                        category === cat.id
                          ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`p-2 rounded-lg shrink-0 ${
                          category === cat.id
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`font-bold text-xs truncate ${
                            category === cat.id ? "text-blue-700" : "text-slate-800"
                          }`}
                        >
                          {cat.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">{cat.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1. Top Row — Supplier & Plant Details */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
              {/* Supplier Searchable Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Supplier / Vendor Name <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddSupplierModal(true)}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Supplier</span>
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Select or search supplier (e.g. L&T, Dalmia, Odisha Steel...)"
                    value={supplierSearch}
                    onFocus={() => setIsDropdownOpen(true)}
                    onChange={(e) => {
                      setSupplierSearch(e.target.value);
                      setSelectedSupplierId("");
                      setIsDropdownOpen(true);
                    }}
                    className={`w-full pl-9 pr-14 py-2 text-xs rounded-lg border focus:outline-none focus:ring-2 transition-all font-medium ${
                      selectedSupplier
                        ? "border-emerald-500 bg-emerald-50/20 text-slate-900 font-bold focus:ring-emerald-500/20"
                        : "border-slate-200 bg-white text-slate-800 focus:ring-blue-500/20 focus:border-blue-500"
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {supplierSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSupplierId("");
                          setSupplierSearch("");
                          setIsDropdownOpen(true);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-600 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isDropdownOpen && (
                  <div className="absolute z-40 left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {matchingSuppliers.length === 0 ? (
                      <div className="p-3 text-center space-y-2">
                        <p className="text-xs text-slate-500">
                          No supplier matching &ldquo;{supplierSearch}&rdquo;
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNewSupName(supplierSearch.toUpperCase());
                            setShowAddSupplierModal(true);
                            setIsDropdownOpen(false);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                        >
                          + Create Supplier &ldquo;{supplierSearch.toUpperCase()}&rdquo;
                        </button>
                      </div>
                    ) : (
                      matchingSuppliers.map((sup) => (
                        <button
                          type="button"
                          key={sup.id}
                          onClick={() => handleSelectSupplier(sup)}
                          className={`w-full px-3.5 py-2.5 text-left text-xs hover:bg-blue-50/80 flex items-center justify-between transition-colors ${
                            selectedSupplierId === sup.id ? "bg-blue-50 font-bold" : ""
                          }`}
                        >
                          <div>
                            <div className="font-bold text-slate-900">{sup.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {sup.code} {sup.gstin ? `• GSTIN: ${sup.gstin}` : ""}{" "}
                              {sup.phone ? `• ${sup.phone}` : ""}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 block">Payable Due</span>
                            <span
                              className={`font-bold text-xs ${
                                sup.current_balance > 0 ? "text-rose-600" : "text-emerald-600"
                              }`}
                            >
                              {formatCurrency(sup.current_balance)}
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}

                {selectedSupplier && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs flex items-center justify-between mt-1.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-emerald-950">{selectedSupplier.name}</div>
                        <div className="text-[10px] text-emerald-700">
                          {selectedSupplier.gstin
                            ? `GSTIN: ${selectedSupplier.gstin}`
                            : selectedSupplier.phone || "Verified Supplier"}
                        </div>
                      </div>
                    </div>
                    <span className="font-bold text-emerald-900 text-xs">
                      Payable Due: {formatCurrency(selectedSupplier.current_balance)}
                    </span>
                  </div>
                )}
              </div>

              {/* Dispatch Plant Address */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dispatch Plant Address {category === "cement" && <span className="text-rose-500">*</span>}
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required={category === "cement"}
                    placeholder="Enter plant address (e.g. L&T Plant, Jajpur, Odisha)"
                    value={dispatchPlantAddress}
                    onChange={(e) => setDispatchPlantAddress(e.target.value)}
                    data-testid="dispatch-plant-address"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  />
                </div>
              </div>
            </div>

            {/* 2. Blue-Tinted Card — GST TAX INVOICE DETAILS */}
            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3">
              <div className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                GST TAX INVOICE DETAILS
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Invoice No. {category === "cement" && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    required={category === "cement"}
                    placeholder="E.G. INV-2026-001"
                    value={supplierInvoiceNo}
                    onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                    data-testid="purchase-invoice-no"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Invoice Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    max={getTodayDateString()}
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    data-testid="purchase-invoice-date"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Transporter Name
                  </label>
                  <div className="relative">
                    <Truck className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="E.G. Blue Express / self"
                      value={transporterName}
                      onChange={(e) => setTransporterName(e.target.value)}
                      data-testid="purchase-transporter-name"
                      className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vehicle No.
                  </label>
                  <div className="relative">
                    <Truck className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="OD-02-AB-1234"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      data-testid="purchase-vehicle-no"
                      className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white uppercase font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="col-span-2 lg:col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Supplier Bill / Challan #
                  </label>
                  <input
                    type="text"
                    placeholder="E.G. CH-8841"
                    value={challanNumber}
                    onChange={(e) => setChallanNumber(e.target.value)}
                    data-testid="purchase-challan-no"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Category Form Details */}
            {category === "cement" && (
              <div className="space-y-4">
                {/* 3. Green-Tinted Card — CEMENT STOCK INWARD DETAILS */}
                <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                      CEMENT STOCK INWARD DETAILS
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        data-testid="cement-current-stock-pill"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                          currentCementStockQty < 0
                            ? "bg-rose-50 border-rose-300 text-rose-700"
                            : "bg-emerald-100/80 border-emerald-300 text-emerald-800"
                        }`}
                      >
                        {currentCementStockQty < 0 && (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        )}
                        <span>
                          Current {cementType} Stock: {currentCementStockQty} Bags
                        </span>
                      </span>
                      <span
                        data-testid="cement-after-inward-pill"
                        className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700"
                      >
                        After Inward: {afterInwardCementStockQty} Bags
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
                    <div>
                      <div className="min-h-[24px] flex items-center justify-between gap-1 mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          Cement Brand <span className="text-rose-500">*</span>
                        </label>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setShowCementModal(true)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-2 py-0.5 rounded transition-colors shrink-0"
                          >
                            <Settings2 className="w-3 h-3" />
                            <span>Manage</span>
                          </button>
                        )}
                      </div>
                      <select
                        value={cementType}
                        onChange={(e) => setCementType(e.target.value)}
                        data-testid="cement-brand-select"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      >
                        {cementBrands
                          .filter((b) => b.isActive || b.name === cementType)
                          .map((b) => (
                            <option key={b.id} value={b.name}>
                              {b.name}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="min-h-[24px] flex items-center text-xs font-bold text-slate-700 mb-1">
                        Quantity Purchased (Bags) <span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        required
                        placeholder="e.g. 200"
                        value={cementBags}
                        onChange={(e) => handleCementBagsChange(e.target.value)}
                        data-testid="cement-qty-bags"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="min-h-[24px] flex items-center text-xs font-bold text-slate-700 mb-1">
                        Purchase Cost per Bag (₹) <span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        placeholder="e.g. 305"
                        value={cementPurchaseRate}
                        onChange={(e) => setCementPurchaseRate(e.target.value)}
                        data-testid="cement-rate-per-bag"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="min-h-[24px] flex items-center text-xs font-bold text-slate-700 mb-1">
                        Amount (₹)
                      </label>
                      <div
                        data-testid="cement-amount-display"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-emerald-200 bg-white/80 font-mono font-black text-emerald-900 text-right"
                      >
                        {formatCurrency(cementSubtotal)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Warm-Amber/Beige-Tinted Card — LABOUR UNLOADING, STAFF & STOCK CHARGES */}
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                      LABOUR UNLOADING, STAFF &amp; STOCK CHARGES
                    </div>
                    <span
                      data-testid="total-extra-charges-badge"
                      className="px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-950 font-mono"
                    >
                      Total Extra Charges: {formatCurrency(totalExtraCharges)}
                    </span>
                  </div>

                  {/* Row 1 — LABOUR UNLOADING */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-3 flex items-center md:h-9 text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                      LABOUR UNLOADING
                    </div>
                    <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Bags <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0"
                          value={labourBags}
                          onChange={(e) => {
                            setLabourBagsEdited(e.target.value !== "");
                            setLabourBags(e.target.value);
                          }}
                          data-testid="labour-unloading-bags"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-amber-200 bg-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Charges (₹) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="e.g. 2.50"
                          value={labourRate}
                          onChange={(e) => setLabourRate(e.target.value)}
                          data-testid="labour-unloading-rate"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-amber-200 bg-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Amount (₹) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          value={formatCurrency(labourAmount)}
                          data-testid="labour-unloading-amount"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-100 text-slate-900 font-mono font-bold text-right cursor-default"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Subtle Divider */}
                  <div className="border-t border-amber-200/80 pt-3.5">
                    {/* Row 2 — STAFF & STOCK CHARGES */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3 flex items-center md:h-9 text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                        STAFF &amp; STOCK CHARGES
                      </div>
                      <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Bags <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={staffBags}
                            onChange={(e) => {
                              setStaffBagsEdited(e.target.value !== "");
                              setStaffBags(e.target.value);
                            }}
                            data-testid="staff-stock-bags"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-amber-200 bg-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Charges (₹) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="e.g. 2.50"
                            value={staffRate}
                            onChange={(e) => setStaffRate(e.target.value)}
                            data-testid="staff-stock-rate"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-amber-200 bg-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Amount (₹) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={formatCurrency(staffAmount)}
                            data-testid="staff-stock-amount"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-100 text-slate-900 font-mono font-bold text-right cursor-default"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5. Dark-Navy Summary Card — TOTAL AMOUNTS */}
                <div
                  data-testid="cement-total-amounts-card"
                  className="p-4 sm:p-5 rounded-xl bg-slate-900 text-white space-y-3"
                >
                  <div className="text-xs font-extrabold uppercase tracking-wider text-white">
                    TOTAL AMOUNTS
                  </div>
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
                      <div>
                        <div className="text-[11px] text-slate-300 font-medium">Cement Amount</div>
                        <div
                          data-testid="summary-cement-amount"
                          className="text-base sm:text-lg font-black text-white font-mono mt-0.5"
                        >
                          {formatCurrency(cementSubtotal)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-300 font-medium">Labour Unloading</div>
                        <div
                          data-testid="summary-labour-amount"
                          className="text-base sm:text-lg font-black text-white font-mono mt-0.5"
                        >
                          {formatCurrency(labourAmount)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-300 font-medium">Staff &amp; Stock Charges</div>
                        <div
                          data-testid="summary-staff-amount"
                          className="text-base sm:text-lg font-black text-white font-mono mt-0.5"
                        >
                          {formatCurrency(staffAmount)}
                        </div>
                      </div>
                    </div>

                    <div className="border-t lg:border-t-0 lg:border-l border-slate-700 pt-3 lg:pt-0 lg:pl-6 text-left lg:text-right shrink-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        GRAND TOTAL AMOUNT
                      </div>
                      <div
                        data-testid="summary-grand-total"
                        className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono mt-0.5"
                      >
                        {formatCurrency(currentTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {category === "rod" && (
              <div className="p-4 rounded-xl bg-amber-50/40 border border-amber-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                    TMT Steel Rod Stock Inward Details
                  </div>
                  {activeRodStock && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-amber-200 text-[11px] font-bold text-amber-800">
                      Current {rodSize} Stock: {activeRodStock.available_stock} Kg
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700">
                        Rod Size <span className="text-rose-500">*</span>
                      </label>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setShowRodModal(true)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-amber-100 px-2 py-0.5 rounded"
                        >
                          <Settings2 className="w-3 h-3" />
                          <span>Manage</span>
                        </button>
                      )}
                    </div>
                    <select
                      value={rodSize}
                      onChange={(e) => setRodSize(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-semibold"
                    >
                      {rodSizes
                        .filter((s) => s.isActive || s.size === rodSize)
                        .map((s) => (
                          <option key={s.id} value={s.size}>
                            {s.size}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Quantity Purchased (Kg) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      required
                      placeholder="e.g. 2000"
                      value={rodKg}
                      onChange={(e) => setRodKg(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Purchase Rate per Kg (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      placeholder="e.g. 61.50"
                      value={rodPurchaseRate}
                      onChange={(e) => setRodPurchaseRate(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Freight / Transport (₹)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0.00"
                      value={freightAmount}
                      onChange={(e) => setFreightAmount(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {category !== "cement" && category !== "rod" && (
              <div className="space-y-3">
                <datalist id="purchase-hardware-catalog">
                  {purchaseProductSuggestions.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.brand ? `${s.name} (${s.brand})` : s.name} ({s.unit})
                    </option>
                  ))}
                </datalist>

                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center gap-1.5">
                    <span>{getCategoryConfig(category).label} Wholesale Items</span>
                    <span className="text-[11px] font-normal text-slate-500 hidden sm:inline">
                      ({dailyItems.length} {dailyItems.length === 1 ? "item" : "items"})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleAddDailyItem}
                    className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-bold text-xs bg-blue-50 hover:bg-blue-100/80 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line Item</span>
                  </button>
                </div>

                {/* Desktop column header labels */}
                <div className="hidden sm:flex items-center gap-3 px-3.5 py-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider bg-slate-100/70 rounded-lg border border-slate-200/60">
                  <div className="flex-1">Product Name / Item Description</div>
                  <div className="w-36">Brand</div>
                  <div className="w-24 text-center">Qty</div>
                  <div className="w-28 text-right">Cost (₹)</div>
                  <div className="w-28 text-right">Subtotal</div>
                  {dailyItems.length > 1 && <div className="w-8 shrink-0"></div>}
                </div>

                <div className="space-y-3 sm:space-y-2">
                  {dailyItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 sm:p-2.5 rounded-xl border border-slate-200/90 bg-white sm:bg-slate-50/50 shadow-2xs hover:border-slate-300 transition-all space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:gap-3"
                    >
                      {/* Row 1 on mobile / Col 1 on desktop: Item Description */}
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="sm:hidden px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-bold text-slate-600 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            required
                            list="purchase-hardware-catalog"
                            placeholder="Product / Item Name (e.g. Polycab 2.5mm Wire, Havells MCB)"
                            value={item.name}
                            onBlur={() => {
                              if (String(item.name || "").trim().length >= 2) {
                                upsertSavedProduct({
                                  name: item.name,
                                  category,
                                  brand: item.brand,
                                });
                                setSavedProductRev((r) => r + 1);
                              }
                            }}
                            onChange={(e) => handleDailyItemChange(idx, "name", e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/50 sm:bg-white focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium placeholder:text-slate-400"
                          />
                        </div>
                        {dailyItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDailyItem(idx)}
                            title="Remove item"
                            className="sm:hidden p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg shrink-0 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Col 2 on desktop / Row 2a on mobile: Brand */}
                      <div className="sm:w-36 sm:shrink-0">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase sm:hidden mb-1">
                          Brand
                        </label>
                        <input
                          type="text"
                          placeholder="Brand (e.g. Havells)"
                          value={item.brand || ""}
                          onChange={(e) => handleDailyItemChange(idx, "brand", e.target.value)}
                          className="w-full px-3 py-2 sm:py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 sm:bg-white focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium placeholder:text-slate-400"
                        />
                      </div>

                      {/* Row 2 on mobile / Cols 2-4 on desktop: Qty + Cost + Subtotal */}
                      <div className="flex items-center justify-between gap-2.5 pt-2 sm:pt-0 border-t border-slate-100 sm:border-0">
                        <div className="flex-1 sm:w-24 sm:flex-none">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase sm:hidden mb-1">
                            Quantity
                          </label>
                          <input
                            type="number"
                            placeholder="Qty"
                            min="0.01"
                            step="any"
                            value={item.qty}
                            onChange={(e) => handleDailyItemChange(idx, "qty", e.target.value)}
                            className="w-full px-3 py-2 sm:py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                          />
                        </div>

                        <div className="flex-1 sm:w-28 sm:flex-none">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase sm:hidden mb-1">
                            Cost / Unit (₹)
                          </label>
                          <div className="relative">
                            <span className="sm:hidden absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-semibold">₹</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              placeholder="Cost (₹)"
                              value={item.rate}
                              onChange={(e) => handleDailyItemChange(idx, "rate", e.target.value)}
                              className="w-full pl-6 sm:pl-3 pr-3 py-2 sm:py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>
                        </div>

                        <div className="shrink-0 text-right sm:w-28 sm:shrink-0 pl-1">
                          <span className="block text-[10px] font-bold text-slate-400 uppercase sm:hidden mb-1">
                            Line Total
                          </span>
                          <span className="font-bold text-xs text-slate-900 block font-mono">
                            {formatCurrency(item.amount)}
                          </span>
                        </div>

                        {dailyItems.length > 1 && (
                          <div className="hidden sm:flex w-8 justify-center shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRemoveDailyItem(idx)}
                              title="Remove item"
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Quick Add Another Line Item Button + Total Amount */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleAddDailyItem}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-blue-300 text-blue-600 hover:bg-blue-50 text-xs font-semibold transition-colors self-start"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Another Product Item</span>
                  </button>

                  <div className="text-right text-xs text-blue-950 font-semibold bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200 flex items-center justify-between sm:justify-end gap-3">
                    <span>Items: <strong className="font-black text-blue-900">{dailyItems.length}</strong></span>
                    <span className="text-blue-300">|</span>
                    <span>Total Amount: <strong className="font-black text-blue-900">{formatCurrency(dailySubtotal)}</strong></span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:justify-end sm:items-center gap-2 sm:gap-3 pt-3 border-t border-slate-100">
                  <label className="text-xs font-semibold text-slate-700">Freight / Transport Charges (₹):</label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 sm:hidden font-semibold">₹</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0.00"
                      value={freightAmount}
                      onChange={(e) => setFreightAmount(e.target.value)}
                      className="w-full sm:w-36 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2. Payment Settlement Option at Purchase Entry */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span>2. Payment Settlement Status</span>
                </label>

                <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
                  {[
                    { id: "credit", label: "On Credit (Unpaid)" },
                    { id: "full", label: "Paid in Full" },
                    { id: "partial", label: "Partial Payment" },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setSettlementType(opt.id as any)}
                      className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold border transition-all text-center leading-tight ${
                        settlementType === opt.id
                          ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {settlementType !== "credit" && (
                <div className="space-y-3 pt-2 border-t border-slate-200/80 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {settlementType === "partial" && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Amount Paid Now (₹) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          max={currentTotal}
                          placeholder="0.00"
                          value={partialPaidAmount}
                          onChange={(e) => setPartialPaidAmount(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-emerald-700"
                        />
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700">Payment Mode *</label>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setShowPayModesModal(true)}
                            className="text-[10px] font-bold text-blue-600 hover:underline"
                          >
                            Manage
                          </button>
                        )}
                      </div>
                      <select
                        value={paymentMode}
                        onChange={(e) => {
                          const next = e.target.value as PaymentMode;
                          setPaymentMode(next);
                          if (next === "CHEQUE") {
                            setPayEntryStatus("pending");
                          } else {
                            setPayEntryStatus("confirmed");
                          }
                        }}
                        data-testid="purchase-payment-mode-select"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                      >
                        {paymentModes
                          .filter((m) => m.isActive || m.code === paymentMode)
                          .map((m) => (
                            <option key={m.id} value={m.code}>
                              {m.label} ({m.code})
                            </option>
                          ))}
                      </select>
                    </div>

                    {paymentMode !== "CHEQUE" && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {paymentMode === "UPI" ? "UPI Transaction ID / UTR" : "Bank / UTR / Reference"}
                        </label>
                        <input
                          type="text"
                          placeholder={paymentMode === "UPI" ? "e.g. 432198765432" : "e.g. NEFT / Ref No."}
                          value={paymentRef}
                          onChange={(e) => setPaymentRef(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </div>
                    )}
                  </div>

                  {/* Mode-specific Payment Category Fields */}
                  {paymentMode === "UPI" && (
                    <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">UPI Provider *</label>
                        <select
                          value={payProvider}
                          onChange={(e) => setPayProvider(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                        >
                          {upiProviders
                            .filter((u) => u.isActive)
                            .map((u) => (
                              <option key={u.id} value={u.name}>
                                {u.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Supplier UPI ID</label>
                        <input
                          type="text"
                          placeholder="e.g. supplier@ybl"
                          value={payUpiId}
                          onChange={(e) => setPayUpiId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Paying Bank Account</label>
                        <select
                          value={payBankAccountId}
                          onChange={(e) => {
                            const acct = bankAccounts.find((b) => b.id === e.target.value);
                            setPayBankAccountId(e.target.value);
                            if (acct) setPayBankName(acct.bank_name);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="">-- Select Account --</option>
                          {bankAccounts
                            .filter((b) => b.is_active)
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.account_display_name} ({b.account_number_masked})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Status</label>
                        <select
                          value={payEntryStatus}
                          onChange={(e) => setPayEntryStatus(e.target.value as PaymentEntryStatus)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                        >
                          <option value="confirmed">Confirmed (Debited)</option>
                          <option value="pending">Pending Confirmation</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {(paymentMode === "BANK_TRANSFER" ||
                    paymentMode === "NEFT" ||
                    paymentMode === "RTGS" ||
                    paymentMode === "IMPS" ||
                    paymentMode === "SBI") && (
                    <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Paying Bank Account</label>
                        <select
                          value={payBankAccountId}
                          onChange={(e) => {
                            const acct = bankAccounts.find((b) => b.id === e.target.value);
                            setPayBankAccountId(e.target.value);
                            if (acct) setPayBankName(acct.bank_name);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="">-- Select Account --</option>
                          {bankAccounts
                            .filter((b) => b.is_active)
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.account_display_name} ({b.account_number_masked})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
                        <input
                          type="text"
                          placeholder="e.g. State Bank of India"
                          value={payBankName}
                          onChange={(e) => setPayBankName(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Transfer Type</label>
                        <select
                          value={payTransferType}
                          onChange={(e) => setPayTransferType(e.target.value as BankTransferType)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                        >
                          <option value="NEFT">NEFT</option>
                          <option value="RTGS">RTGS</option>
                          <option value="IMPS">IMPS</option>
                          <option value="OTHER">Other Transfer</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Status</label>
                        <select
                          value={payEntryStatus}
                          onChange={(e) => setPayEntryStatus(e.target.value as PaymentEntryStatus)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                        >
                          <option value="confirmed">Confirmed (Debited)</option>
                          <option value="pending">Pending Confirmation</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {paymentMode === "CHEQUE" && (
                    <div className="p-3 rounded-xl bg-orange-50/60 border border-orange-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Cheque Number *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 045891"
                          value={payChequeNo}
                          onChange={(e) => setPayChequeNo(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Issuing Bank *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. State Bank of India"
                          value={payBankName}
                          onChange={(e) => setPayBankName(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Cheque Date</label>
                        <input
                          type="date"
                          value={payChequeDate}
                          onChange={(e) => setPayChequeDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Cheque Status</label>
                        <select
                          value={payChequeStatus}
                          onChange={(e) => setPayChequeStatus(e.target.value as ChequeStatus)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          <option value="received">Issued (Pending Clear)</option>
                          <option value="deposited">Presented (In Clearing)</option>
                          <option value="cleared">Cleared (Bank Debited)</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Remarks / Godown Unloading Notes
              </label>
              <input
                type="text"
                placeholder="e.g. Unloaded at Godown #1, verified 200 bags intact..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>

            {/* Footer Total & Submit */}
            <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                  Total Purchase Bill Value
                </span>
                <div className="text-2xl font-black text-emerald-400">
                  {formatCurrency(currentTotal)}
                </div>
                <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-2">
                  <span>Items Subtotal: <strong className="text-white">{formatCurrency(itemsSubtotal)}</strong></span>
                  {freight > 0 && (
                    <span>
                      • {category === "cement" ? "Labour & Staff" : "Freight"}:{" "}
                      <strong className="text-white">{formatCurrency(freight)}</strong>
                    </span>
                  )}
                </div>
                {!selectedSupplierId && (
                  <span className="text-[11px] text-amber-300 font-medium block">
                    ⚠️ Select a supplier to post purchase bill
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href="/purchases"
                  className="px-4 py-2.5 border border-slate-700 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  data-testid="submit-purchase-bill-btn"
                  disabled={!selectedSupplierId || currentTotal <= 0}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold shadow-md transition-colors"
                >
                  <Save className="w-4 h-4" />
                  <span>Post Purchase & Add Stock</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Quick Create Supplier Modal */}
      {showAddSupplierModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-base">Add New Supplier / Vendor</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSupplierModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickCreateSupplier} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier / Company Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SHREE CEMENT AUTHORISED DEPOT"
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 uppercase font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+91 94370 00000"
                    value={newSupPhone}
                    onChange={(e) => setNewSupPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">GSTIN Number</label>
                  <input
                    type="text"
                    placeholder="21AAAAA0000A1Z5"
                    value={newSupGstin}
                    onChange={(e) => setNewSupGstin(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 uppercase font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supply Category</label>
                  <select
                    value={newSupCategory}
                    onChange={(e) => setNewSupCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold"
                  >
                    <option value="all">All Categories</option>
                    <option value="cement">Cement Supplier</option>
                    <option value="rod">TMT Steel / Rod Supplier</option>
                    <option value="daily">Electrical & Hardware</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Opening Payable (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newSupOpening}
                    onChange={(e) => setNewSupOpening(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Depot / Office Address</label>
                <input
                  type="text"
                  placeholder="e.g. Cuttack / Bhubaneswar Industrial Area"
                  value={newSupAddress}
                  onChange={(e) => setNewSupAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSupplierModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Catalog Modals */}
      <CementBrandManagerModal
        isOpen={showCementModal}
        onClose={() => setShowCementModal(false)}
        onBrandCreated={(b) => setCementType(b.name)}
      />
      <RodSizeManagerModal
        isOpen={showRodModal}
        onClose={() => setShowRodModal(false)}
        onSizeCreated={(s) => setRodSize(s.size)}
      />
      <PaymentModeManagerModal
        isOpen={showPayModesModal}
        onClose={() => setShowPayModesModal(false)}
        onModeCreated={(m) => setPaymentMode(m.code as PaymentMode)}
      />
    </div>
  );
}

