"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Search,
  Zap,
  X,
  ChevronDown,
  Truck,
  UserPlus,
  Phone,
  MapPin,
  Layers,
  Package,
  Hammer,
  Droplet,
  Wrench,
  Paintbrush,
  Cog,
  Sparkles,
  FileText,
  Undo2,
} from "lucide-react";
import {
  getCustomers,
  getBills,
  getReturns,
  getSalesReturnById,
  createSalesReturn,
  updateSalesReturn,
  generateSalesReturnNumber,
  createCustomer,
  getCementBrands,
  getRodSizes,
  getHardwareItems,
  getUnifiedProductSuggestions,
  upsertSavedProduct,
} from "@/lib/storage";
import { getClientSession } from "@/lib/auth";
import {
  Customer,
  BillCategory,
  Bill,
  BillItem,
  SalesReturn,
  CementBrand,
  RodSize,
  HardwareItem,
} from "@/lib/types";
import {
  formatCurrency,
  formatDate,
  getTodayDateString,
  BILL_CATEGORIES,
  getCategoryConfig,
} from "@/lib/utils";
import { validateTransactionDate } from "@/lib/dateUtils";

const CATEGORY_ICONS: Record<BillCategory, any> = {
  mix: Layers,
  cement: Package,
  rod: Hammer,
  daily: Zap,
  plumbing: Droplet,
  hardware: Wrench,
  paints: Paintbrush,
  machinery: Cog,
  ceramic: Sparkles,
};

interface ReturnLineDraft {
  id: string;
  item_category: BillCategory;
  name: string;
  brand: string;
  unit: string;
  qty: string;
  rate: string;
  amount: number;
}

const DEFAULT_UNITS: Record<BillCategory, string> = {
  cement: "Bags",
  rod: "Kg",
  daily: "Pcs",
  plumbing: "Pcs",
  hardware: "Pcs",
  paints: "Bucket",
  machinery: "Unit",
  ceramic: "Pcs",
  mix: "UNIT",
};

function toBillCategory(raw: string | undefined, fallback: BillCategory): BillCategory {
  if (raw && BILL_CATEGORIES.some((c) => c.id === raw)) {
    return raw as BillCategory;
  }
  return fallback;
}

function makeEmptyLine(cat: BillCategory, defaultBrand = "", defaultRate = ""): ReturnLineDraft {
  return {
    id: `ret-line-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    item_category: cat,
    name: "",
    brand: defaultBrand,
    unit: DEFAULT_UNITS[cat] || "UNIT",
    qty: "",
    rate: defaultRate,
    amount: 0,
  };
}

export default function CreateSalesReturnPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerBills, setCustomerBills] = useState<Bill[]>([]);
  const [allBills, setAllBills] = useState<Bill[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [category, setCategory] = useState<BillCategory>("mix");
  const [returnDate, setReturnDate] = useState(getTodayDateString());
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  // Optional Original Bill Picker ("10 items sold -> pick 2 items returned")
  const [linkedBillId, setLinkedBillId] = useState("");
  const [billPickerSelection, setBillPickerSelection] = useState<
    Record<string, { selected: boolean; qty: string }>
  >({});

  // Master Catalogs
  const [cementBrands, setCementBrands] = useState<CementBrand[]>([]);
  const [rodSizes, setRodSizes] = useState<RodSize[]>([]);
  const [hardwareItems, setHardwareItems] = useState<HardwareItem[]>([]);
  const [savedProductRev, setSavedProductRev] = useState(0);

  // Return Line Items (supports Cement brands, Rod sizes, and all other category items uniformly)
  const [lineItems, setLineItems] = useState<ReturnLineDraft[]>([makeEmptyLine("mix")]);

  // Optional Return Labour / Transport Charges
  const [labourLoadingQty, setLabourLoadingQty] = useState("");
  const [labourLoadingRate, setLabourLoadingRate] = useState("");
  const [labourUnloadingQty, setLabourUnloadingQty] = useState("");
  const [labourUnloadingRate, setLabourUnloadingRate] = useState("");
  const [labourExtraLoadQty, setLabourExtraLoadQty] = useState("");
  const [labourExtraLoadRate, setLabourExtraLoadRate] = useState("");
  const [transportCost, setTransportCost] = useState("");

  // Edit & Success State
  const [editingReturn, setEditingReturn] = useState<SalesReturn | null>(null);
  const [successReturn, setSuccessReturn] = useState<SalesReturn | null>(null);
  const [isUpdateSuccess, setIsUpdateSuccess] = useState(false);

  // Quick Add Customer Modal
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [newCustomerOpeningBalance, setNewCustomerOpeningBalance] = useState("");

  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const custList = getCustomers();
    const billsList = getBills().filter((b) => b.status === "posted");
    const bList = getCementBrands();
    const sList = getRodSizes();
    const hList = getHardwareItems();

    setCustomers(custList);
    setAllBills(billsList);
    setCementBrands(bList);
    setRodSizes(sList);
    setHardwareItems(hList);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const editId = params.get("edit");
      const custParam = params.get("customer");
      const billParam = params.get("bill");

      if (editId) {
        const ret = getSalesReturnById(editId);
        if (ret) {
          setEditingReturn(ret);
          const cat = ret.return_category || "mix";
          setCategory(cat);
          setReturnDate(ret.return_date || getTodayDateString());
          setSelectedCustomerId(ret.customer_id);
          const cObj = custList.find((c) => c.id === ret.customer_id);
          setCustomerSearch(cObj ? cObj.name : ret.customer_name);
          setLinkedBillId(ret.original_bill_id || "");
          setReason(ret.reason || "");
          setNotes(ret.notes || "");

          if (ret.labour_details) {
            setLabourLoadingQty(ret.labour_details.loading?.qty ? String(ret.labour_details.loading.qty) : "");
            setLabourLoadingRate(ret.labour_details.loading?.rate ? String(ret.labour_details.loading.rate) : "");
            setLabourUnloadingQty(ret.labour_details.unloading?.qty ? String(ret.labour_details.unloading.qty) : "");
            setLabourUnloadingRate(ret.labour_details.unloading?.rate ? String(ret.labour_details.unloading.rate) : "");
            setLabourExtraLoadQty(ret.labour_details.extra_load?.qty ? String(ret.labour_details.extra_load.qty) : "");
            setLabourExtraLoadRate(ret.labour_details.extra_load?.rate ? String(ret.labour_details.extra_load.rate) : "");
          } else if (ret.labour_amount) {
            setLabourLoadingQty("1");
            setLabourLoadingRate(String(ret.labour_amount));
          }
          setTransportCost(ret.transport_amount ? String(ret.transport_amount) : "");

          const goods = (ret.items || []).filter((it) => it.unit !== "SERVICE");
          if (goods.length > 0) {
            setLineItems(
              goods.map((it, idx) => {
                const rowCat = toBillCategory(it.item_category, cat);
                return {
                  id: it.id || `ret-edit-${idx + 1}`,
                  item_category: rowCat,
                  name: it.item_name || "",
                  brand: it.brand || "",
                  unit: it.unit || DEFAULT_UNITS[rowCat] || "UNIT",
                  qty: String(it.quantity || ""),
                  rate: String(it.unit_price || ""),
                  amount: Number(it.total_amount) || 0,
                };
              })
            );
          }
        }
      } else {
        if (custParam) {
          const foundCust = custList.find((c) => c.id === custParam);
          if (foundCust) {
            setSelectedCustomerId(foundCust.id);
            setCustomerSearch(foundCust.name);
          }
        }
        if (billParam) {
          const foundBill = billsList.find((b) => b.id === billParam);
          if (foundBill) {
            setSelectedCustomerId(foundBill.customer_id);
            setCustomerSearch(foundBill.customer_name);
            setCategory(foundBill.bill_category);
            setLinkedBillId(foundBill.id);
          }
        }
      }
    }
  }, []);

  // Update customer bills when customer changes
  useEffect(() => {
    if (!selectedCustomerId) {
      setCustomerBills([]);
      return;
    }
    const cust = customers.find((c) => c.id === selectedCustomerId);
    const matching = allBills
      .filter(
        (b) =>
          b.customer_id === selectedCustomerId ||
          (cust && b.customer_name.trim().toUpperCase() === cust.name.trim().toUpperCase())
      )
      .sort((a, b) => (b.bill_date || "").localeCompare(a.bill_date || ""));
    setCustomerBills(matching);
  }, [selectedCustomerId, allBills, customers]);

  // Populate pickable items whenever a source bill is chosen
  const linkedBill = useMemo(
    () => customerBills.find((b) => b.id === linkedBillId) || null,
    [customerBills, linkedBillId]
  );

  const linkedBillGoods = useMemo(() => {
    if (!linkedBill) return [];
    return (linkedBill.items || []).filter(
      (it) =>
        it.unit !== "SERVICE" &&
        !(it.item_name || "").toLowerCase().includes("labour") &&
        !(it.item_name || "").toLowerCase().includes("transport")
    );
  }, [linkedBill]);

  useEffect(() => {
    if (!linkedBill) {
      setBillPickerSelection({});
      return;
    }
    const init: Record<string, { selected: boolean; qty: string }> = {};
    linkedBillGoods.forEach((it, idx) => {
      const key = it.id || `b-item-${idx}`;
      init[key] = { selected: false, qty: String(it.quantity || "") };
    });
    setBillPickerSelection(init);
  }, [linkedBill, linkedBillGoods]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const matchingCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 30);
    const starts: Customer[] = [];
    const contains: Customer[] = [];
    for (const c of customers) {
      const n = c.name.toLowerCase();
      const ph = c.phone || "";
      const cd = (c.code || "").toLowerCase();
      if (n.startsWith(q)) starts.push(c);
      else if (n.includes(q) || ph.includes(q) || cd.includes(q)) contains.push(c);
    }
    return [...starts, ...contains].slice(0, 60);
  }, [customers, customerSearch]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerSearch(c.name);
    setLinkedBillId("");
    setIsDropdownOpen(false);
  };

  const handleClearCustomer = () => {
    setSelectedCustomerId("");
    setCustomerSearch("");
    setLinkedBillId("");
    setIsDropdownOpen(true);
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
      setCustomers(getCustomers());
    }
    handleSelectCustomer(unknownCust);
  };

  const handleCreateQuickCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;
    const created = createCustomer({
      name: newCustomerName.trim().toUpperCase(),
      phone: newCustomerPhone.trim() || undefined,
      address: newCustomerAddress.trim() || undefined,
      opening_balance: parseFloat(newCustomerOpeningBalance) || 0,
    });
    setCustomers(getCustomers());
    handleSelectCustomer(created);
    setShowAddCustomerModal(false);
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewCustomerAddress("");
    setNewCustomerOpeningBalance("");
  };

  const handleSwitchCategory = (nextCat: BillCategory) => {
    setCategory(nextCat);
    setLineItems((prev) => {
      if (prev.length === 1 && !prev[0].qty && !prev[0].name) {
        if (nextCat === "cement") {
          const activeB = cementBrands.filter((b) => b.isActive);
          const brandName = activeB[0]?.name || "LNT";
          const rate = activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "";
          return [
            {
              ...prev[0],
              item_category: "cement",
              name: `${brandName} Cement`,
              brand: brandName,
              unit: "Bags",
              rate,
            },
          ];
        }
        if (nextCat === "rod") {
          const activeS = rodSizes.filter((s) => s.isActive);
          const sizeName = activeS[0]?.size || "10mm";
          const rate = activeS[0]?.defaultRate ? String(activeS[0].defaultRate) : "";
          return [
            {
              ...prev[0],
              item_category: "rod",
              name: `TMT Steel Rod ${sizeName}`,
              brand: "",
              unit: "Kg",
              rate,
            },
          ];
        }
        return [
          {
            ...prev[0],
            item_category: nextCat,
            unit: DEFAULT_UNITS[nextCat] || "UNIT",
          },
        ];
      }
      // Keep per-item categories intact if rows were loaded from a sold bill; otherwise sync manual rows to selected pill
      if (linkedBill) return prev;
      return prev.map((row) => ({
        ...row,
        item_category: nextCat,
        unit: row.unit || DEFAULT_UNITS[nextCat] || "UNIT",
      }));
    });
  };

  const handleLoadSelectedBillItems = () => {
    if (!linkedBill) return;
    const chosen: ReturnLineDraft[] = [];
    linkedBillGoods.forEach((it, idx) => {
      const key = it.id || `b-item-${idx}`;
      const sel = billPickerSelection[key];
      if (!sel || !sel.selected) return;
      const qtyVal = parseFloat(sel.qty) || 0;
      if (qtyVal <= 0) return;
      const rateVal = Number(it.unit_price) || 0;
      const itemCat = toBillCategory(it.item_category, linkedBill.bill_category || "mix");
      chosen.push({
        id: `ret-from-bill-${Date.now()}-${idx}`,
        item_category: itemCat,
        name: it.item_name,
        brand: it.brand || "",
        unit: it.unit || DEFAULT_UNITS[itemCat] || "UNIT",
        qty: String(qtyVal),
        rate: String(rateVal),
        amount: Number((qtyVal * rateVal).toFixed(2)),
      });
    });

    if (chosen.length === 0) return;
    setCategory(linkedBill.bill_category);
    setLineItems(chosen);
    if (!reason.trim()) {
      setReason(`Return against Bill #${linkedBill.bill_number}`);
    }
  };

  const handleLineChange = (
    idx: number,
    field: keyof ReturnLineDraft,
    value: string
  ) => {
    setLineItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next: ReturnLineDraft = { ...row, [field]: value };

        // Catalog auto-fill when picking Cement brand or Rod size or catalog item
        if (field === "item_category") {
          const catVal = value as BillCategory;
          next.item_category = catVal;
          next.unit = DEFAULT_UNITS[catVal] || row.unit;
        }
        if (row.item_category === "cement" && field === "brand") {
          next.name = `${value} Cement`;
          const found = cementBrands.find((b) => b.name === value);
          if (found?.defaultRate) next.rate = String(found.defaultRate);
        }
        if (row.item_category === "rod" && field === "name") {
          const found = rodSizes.find((s) => value.includes(s.size));
          if (found?.defaultRate) next.rate = String(found.defaultRate);
        }
        if (
          row.item_category !== "cement" &&
          row.item_category !== "rod" &&
          field === "name"
        ) {
          const matchedHw = returnProductSuggestions.find(
            (h) => h.name.toLowerCase() === value.trim().toLowerCase()
          );
          if (matchedHw) {
            if (matchedHw.unit) next.unit = matchedHw.unit;
            if (matchedHw.brand && !next.brand) next.brand = matchedHw.brand;
            if (matchedHw.rate && !next.rate) {
              next.rate = String(matchedHw.rate);
            }
          }
        }

        const q = parseFloat(next.qty) || 0;
        const r = parseFloat(next.rate) || 0;
        next.amount = Number((q * r).toFixed(2));
        return next;
      })
    );
  };

  const returnProductSuggestions = useMemo(
    () => getUnifiedProductSuggestions(category, { hardwareItems, bills: allBills }),
    [category, hardwareItems, allBills, savedProductRev]
  );

  const handleAddRow = () => {
    if (category === "cement") {
      const b = cementBrands.filter((x) => x.isActive)[0];
      const brandName = b?.name || "LNT";
      setLineItems((prev) => [
        ...prev,
        {
          id: `ret-line-${Date.now()}-${prev.length}`,
          item_category: "cement",
          name: `${brandName} Cement`,
          brand: brandName,
          unit: "Bags",
          qty: "",
          rate: b?.defaultRate ? String(b.defaultRate) : "",
          amount: 0,
        },
      ]);
      return;
    }
    if (category === "rod") {
      const s = rodSizes.filter((x) => x.isActive)[0];
      const sizeName = s?.size || "10mm";
      setLineItems((prev) => [
        ...prev,
        {
          id: `ret-line-${Date.now()}-${prev.length}`,
          item_category: "rod",
          name: `TMT Steel Rod ${sizeName}`,
          brand: "",
          unit: "Kg",
          qty: "",
          rate: s?.defaultRate ? String(s.defaultRate) : "",
          amount: 0,
        },
      ]);
      return;
    }
    setLineItems((prev) => [...prev, makeEmptyLine(category)]);
  };

  const handleRemoveRow = (idx: number) => {
    if (lineItems.length <= 1) return;
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const goodsSubtotal = useMemo(
    () => Number(lineItems.reduce((s, it) => s + (it.amount || 0), 0).toFixed(2)),
    [lineItems]
  );

  const loadingTotal = (parseFloat(labourLoadingQty) || 0) * (parseFloat(labourLoadingRate) || 0);
  const unloadingTotal = (parseFloat(labourUnloadingQty) || 0) * (parseFloat(labourUnloadingRate) || 0);
  const extraLoadTotal = (parseFloat(labourExtraLoadQty) || 0) * (parseFloat(labourExtraLoadRate) || 0);
  const labourVal = Number((loadingTotal + unloadingTotal + extraLoadTotal).toFixed(2));
  const transportVal = Number((parseFloat(transportCost) || 0).toFixed(2));
  const grandTotal = Number((goodsSubtotal + labourVal + transportVal).toFixed(2));

  const labourChargeRows = [
    {
      key: "loading",
      label: "Labour Loading",
      qty: labourLoadingQty,
      rate: labourLoadingRate,
      setQty: setLabourLoadingQty,
      setRate: setLabourLoadingRate,
      total: loadingTotal,
    },
    {
      key: "unloading",
      label: "Labour Unloading",
      qty: labourUnloadingQty,
      rate: labourUnloadingRate,
      setQty: setLabourUnloadingQty,
      setRate: setLabourUnloadingRate,
      total: unloadingTotal,
    },
    {
      key: "extra_load",
      label: "Labour Extra Load",
      qty: labourExtraLoadQty,
      rate: labourExtraLoadRate,
      setQty: setLabourExtraLoadQty,
      setRate: setLabourExtraLoadRate,
      total: extraLoadTotal,
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === selectedCustomerId);
    if (!cust) return;

    const validRows = lineItems.filter(
      (r) => r.name.trim() && (parseFloat(r.qty) || 0) > 0
    );
    if (validRows.length === 0 || grandTotal <= 0) return;

    const billItems: BillItem[] = validRows.map((row, idx) => ({
      id: `ret-item-${Date.now()}-${idx + 1}`,
      bill_id: "",
      item_category: row.item_category,
      item_name: row.name.trim(),
      brand: row.brand.trim() || undefined,
      quantity: parseFloat(row.qty) || 0,
      unit: row.unit.trim() || DEFAULT_UNITS[row.item_category] || "UNIT",
      unit_price: parseFloat(row.rate) || 0,
      total_amount: Number(row.amount.toFixed(2)),
    }));

    const hasStructuredLabour =
      loadingTotal > 0 || unloadingTotal > 0 || extraLoadTotal > 0;
    const labour_details = hasStructuredLabour
      ? {
          total_labour: labourVal,
          ...(loadingTotal > 0
            ? {
                loading: {
                  qty: parseFloat(labourLoadingQty) || 0,
                  rate: parseFloat(labourLoadingRate) || 0,
                  total: Number(loadingTotal.toFixed(2)),
                },
              }
            : {}),
          ...(unloadingTotal > 0
            ? {
                unloading: {
                  qty: parseFloat(labourUnloadingQty) || 0,
                  rate: parseFloat(labourUnloadingRate) || 0,
                  total: Number(unloadingTotal.toFixed(2)),
                },
              }
            : {}),
          ...(extraLoadTotal > 0
            ? {
                extra_load: {
                  qty: parseFloat(labourExtraLoadQty) || 0,
                  rate: parseFloat(labourExtraLoadRate) || 0,
                  total: Number(extraLoadTotal.toFixed(2)),
                },
              }
            : {}),
        }
      : undefined;

    if (labourVal > 0) {
      billItems.push({
        id: `ret-item-labour-${Date.now()}`,
        bill_id: "",
        item_name: "Return Labour Charge",
        item_category: category,
        quantity: 1,
        unit: "SERVICE",
        unit_price: labourVal,
        total_amount: labourVal,
      });
    }
    if (transportVal > 0) {
      billItems.push({
        id: `ret-item-transport-${Date.now()}`,
        bill_id: "",
        item_name: "Return Transport Charge",
        item_category: category,
        quantity: 1,
        unit: "SERVICE",
        unit_price: transportVal,
        total_amount: transportVal,
      });
    }

    const legacyItemType =
      category === "daily"
        ? "ELECTRIC"
        : category === "rod"
        ? "ROD"
        : category.toUpperCase();

    const session = getClientSession();
    const actor =
      session?.user?.fullName || session?.user?.username || "Store Manager";

    if (editingReturn) {
      const res = updateSalesReturn(
        editingReturn.id,
        {
          original_bill_id: linkedBill?.id || undefined,
          original_bill_number: linkedBill?.bill_number || undefined,
          return_category: category,
          customer_id: cust.id,
          customer_name: cust.name,
          return_date: returnDate,
          item_type: legacyItemType,
          subtotal: goodsSubtotal,
          labour_amount: labourVal,
          labour_details,
          transport_amount: transportVal,
          amount: grandTotal,
          items: billItems,
          reason:
            reason.trim() ||
            validRows.map((r) => `${r.qty} ${r.unit} ${r.name}`).join(", "),
          notes: notes.trim(),
          status: editingReturn.status === "pending_review" ? "approved" : editingReturn.status,
          is_verified: true,
          is_imported: editingReturn.is_imported ?? false,
        },
        actor
      );
      if (!res.success || !res.salesReturn) {
        alert(res.error || "Failed to update sales return.");
        return;
      }
      setIsUpdateSuccess(true);
      setSuccessReturn(res.salesReturn);
      return;
    }

    const retDateCheck = validateTransactionDate(returnDate, { label: "Sales Return Date" });
    if (!retDateCheck.ok) {
      alert(retDateCheck.error);
      return;
    }

    const retNumber = generateSalesReturnNumber(category, getReturns());
    const created = createSalesReturn(
      {
        return_number: retNumber,
        original_bill_id: linkedBill?.id || undefined,
        original_bill_number: linkedBill?.bill_number || undefined,
        return_category: category,
        customer_id: cust.id,
        customer_name: cust.name,
        return_date: retDateCheck.ymd,
        item_type: legacyItemType,
        subtotal: goodsSubtotal,
        labour_amount: labourVal,
        labour_details,
        transport_amount: transportVal,
        amount: grandTotal,
        items: billItems,
        reason:
          reason.trim() ||
          validRows.map((r) => `${r.qty} ${r.unit} ${r.name}`).join(", "),
        notes: notes.trim(),
        status: "approved",
        is_verified: true,
        is_imported: false,
      },
      actor
    );

    setIsUpdateSuccess(false);
    setSuccessReturn(created);
  };

  return (
    <div className="w-full mx-auto space-y-5 pb-24 md:pb-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/returns"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors"
            aria-label="Back to Sales Returns"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {editingReturn
                ? `Edit Sales Return #${editingReturn.return_number}`
                : "Create Sales Return Bill"}
            </h1>
            <p className="text-xs text-slate-500">
              Enter returned items just like a sales bill — ledger, stock &amp; Customer Record reconcile automatically
            </p>
          </div>
        </div>
        {editingReturn && !successReturn && (
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold">
            Editing #{editingReturn.return_number}
          </span>
        )}
      </div>

      {successReturn ? (
        <div className="bg-white rounded-2xl p-8 border border-emerald-200 shadow-sm text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <Undo2 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Sales Return #{successReturn.return_number}{" "}
            {isUpdateSuccess ? "Updated" : "Posted"} Successfully!
          </h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Return credit of {formatCurrency(successReturn.amount)} has been credited to{" "}
            <strong>{successReturn.customer_name}</strong>
            {successReturn.original_bill_number
              ? ` (against Bill #${successReturn.original_bill_number})`
              : ""}
            .
          </p>

          {successReturn.items && successReturn.items.length > 0 && (
            <div className="max-w-lg mx-auto p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-left space-y-2">
              <div className="font-bold text-slate-700 text-[11px] uppercase tracking-wider flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span>
                  Returned Items ({successReturn.items.filter((i) => i.unit !== "SERVICE").length})
                </span>
                <span>Credit Amount</span>
              </div>
              {successReturn.items
                .filter((i) => i.unit !== "SERVICE")
                .map((it, idx) => (
                  <div key={idx} className="flex justify-between items-center text-slate-700 gap-2">
                    <span className="font-medium">
                      {it.item_name}
                      {it.brand ? (
                        <span className="text-blue-700 font-semibold"> ({it.brand})</span>
                      ) : null}{" "}
                      <span className="text-slate-400 font-normal">
                        ({it.quantity} {it.unit} @ {formatCurrency(it.unit_price)})
                      </span>
                    </span>
                    <span className="font-bold text-rose-700 font-mono">
                      -{formatCurrency(it.total_amount)}
                    </span>
                  </div>
                ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/returns"
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
            >
              View Sales Returns Register
            </Link>
            <button
              type="button"
              onClick={() => {
                setSuccessReturn(null);
                setEditingReturn(null);
                setLinkedBillId("");
                setReason("");
                setNotes("");
                setLineItems([makeEmptyLine(category)]);
                setLabourLoadingQty("");
                setLabourLoadingRate("");
                setLabourUnloadingQty("");
                setLabourUnloadingRate("");
                setLabourExtraLoadQty("");
                setLabourExtraLoadRate("");
                setTransportCost("");
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
            >
              + New Sales Return
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Step 1: Customer Combobox + Return Date */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Customer Combobox (col-span-8) */}
              <div className="md:col-span-8 relative space-y-1.5" ref={dropdownRef}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    Customer / Party <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowAddCustomerModal(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>+ New Party</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectUnknownCustomer}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                    >
                      <Zap className="w-3 h-3 text-amber-500" />
                      <span>Retail (UNKNOWN)</span>
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={customerSearch}
                    onFocus={() => setIsDropdownOpen(true)}
                    onClick={() => setIsDropdownOpen(true)}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setSelectedCustomerId("");
                      setIsDropdownOpen(true);
                    }}
                    placeholder="Type party name, phone or code..."
                    className={`w-full pl-9 pr-9 py-2 text-xs rounded-xl border font-semibold bg-white focus:outline-none focus:ring-2 ${
                      selectedCustomerId
                        ? "border-blue-400 ring-2 ring-blue-500/20 text-slate-900"
                        : "border-slate-300 focus:border-blue-500 focus:ring-blue-500/20 text-slate-800"
                    }`}
                  />
                  {customerSearch ? (
                    <button
                      type="button"
                      onClick={handleClearCustomer}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      aria-label="Clear selected customer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  )}
                </div>

                {isDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white rounded-xl border border-slate-200 shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                    <div className="p-1.5 bg-slate-50 text-[10px] font-semibold text-slate-500 flex items-center justify-between sticky top-0 border-b border-slate-200">
                      <span>Matching Customers ({matchingCustomers.length})</span>
                      <span>Click to select</span>
                    </div>
                    {matchingCustomers.length > 0 ? (
                      matchingCustomers.map((c) => (
                        <button
                          type="button"
                          key={c.id}
                          onClick={() => handleSelectCustomer(c)}
                          className={`w-full text-left p-2.5 hover:bg-blue-50/80 flex items-center justify-between text-xs ${
                            selectedCustomerId === c.id ? "bg-blue-50 font-bold" : ""
                          }`}
                        >
                          <div>
                            <div className="font-bold text-slate-900">{c.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {c.code || ""} {c.phone ? `• ${c.phone}` : ""}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-mono font-bold ${
                              c.current_balance > 0 ? "text-rose-600" : "text-emerald-600"
                            }`}
                          >
                            Due: {formatCurrency(c.current_balance)}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="p-3 text-center text-xs text-slate-500">
                        No matching party found.
                      </div>
                    )}
                  </div>
                )}

                {selectedCustomer && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs flex items-center justify-between mt-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-emerald-950">{selectedCustomer.name}</div>
                        <div className="text-[11px] text-emerald-700">
                          {selectedCustomer.phone || selectedCustomer.code || "Registered Customer"}
                        </div>
                      </div>
                    </div>
                    <span className="font-bold text-emerald-800 text-xs font-mono">
                      Ledger Due: {formatCurrency(selectedCustomer.current_balance)}
                    </span>
                  </div>
                )}
              </div>

              {/* Return Date (col-span-4) */}
              <div className="md:col-span-4 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Return Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  max={getTodayDateString()}
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-400">Defaulted to today ({returnDate})</p>
              </div>
            </div>

            {/* Optional Sold Bill Item Picker ("Sold 10 items -> Pick 2 returned items") */}
            {selectedCustomer && customerBills.length > 0 && (
              <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/40 p-3.5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-indigo-950">
                        Pick Returned Items from Previous Sold Bill (Optional)
                      </div>
                      <div className="text-[11px] text-indigo-700">
                        Select a customer invoice to check only the returned items (e.g. 2 of 10 sold) and adjust quantities
                      </div>
                    </div>
                  </div>
                  <select
                    value={linkedBillId}
                    onChange={(e) => setLinkedBillId(e.target.value)}
                    aria-label="Select original customer bill"
                    className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-slate-800 min-w-[230px]"
                  >
                    <option value="">— Enter Return Items Manually —</option>
                    {customerBills.map((b) => {
                      const cnt = (b.items || []).filter((i) => i.unit !== "SERVICE").length;
                      return (
                        <option key={b.id} value={b.id}>
                          #{b.bill_number} • {formatDate(b.bill_date)} • {formatCurrency(b.total_amount)} ({cnt} item{cnt === 1 ? "" : "s"})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {linkedBill && linkedBillGoods.length > 0 && (
                  <div className="bg-white rounded-xl border border-indigo-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-indigo-50/70 text-indigo-950 text-[10px] font-bold uppercase border-b border-indigo-100">
                          <tr>
                            <th className="py-2 px-3 w-10 text-center">Pick</th>
                            <th className="py-2 px-3">Sold Item</th>
                            <th className="py-2 px-3">Category</th>
                            <th className="py-2 px-3 text-right">Sold Qty</th>
                            <th className="py-2 px-3 text-center w-28">Return Qty</th>
                            <th className="py-2 px-3 text-right">Unit Rate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {linkedBillGoods.map((it, idx) => {
                            const key = it.id || `b-item-${idx}`;
                            const entry = billPickerSelection[key] || {
                              selected: false,
                              qty: String(it.quantity || ""),
                            };
                            const itemCat = it.item_category || linkedBill.bill_category;
                            return (
                              <tr
                                key={key}
                                className={entry.selected ? "bg-indigo-50/40" : "hover:bg-slate-50"}
                              >
                                <td className="py-2 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={entry.selected}
                                    onChange={(e) =>
                                      setBillPickerSelection((prev) => ({
                                        ...prev,
                                        [key]: { ...entry, selected: e.target.checked },
                                      }))
                                    }
                                    aria-label={`Select ${it.item_name} for return`}
                                    className="w-4 h-4 accent-indigo-600 rounded"
                                  />
                                </td>
                                <td className="py-2 px-3 font-semibold text-slate-900">
                                  {it.item_name}
                                  {it.brand ? (
                                    <span className="ml-1 text-[10px] text-slate-500">
                                      ({it.brand})
                                    </span>
                                  ) : null}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                                    {getCategoryConfig(itemCat).shortLabel}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-slate-600">
                                  {it.quantity} {it.unit}
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.001"
                                    max={it.quantity || undefined}
                                    value={entry.qty}
                                    onChange={(e) =>
                                      setBillPickerSelection((prev) => ({
                                        ...prev,
                                        [key]: { selected: true, qty: e.target.value },
                                      }))
                                    }
                                    aria-label={`Return quantity for ${it.item_name}`}
                                    className="w-full px-2 py-1 rounded border border-indigo-200 text-center font-mono font-bold text-slate-900"
                                  />
                                </td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {formatCurrency(it.unit_price)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="p-2.5 bg-indigo-50/50 border-t border-indigo-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-indigo-800">
                        Check returned item(s), adjust return quantity, then click Load.
                      </span>
                      <button
                        type="button"
                        onClick={handleLoadSelectedBillItems}
                        disabled={!Object.values(billPickerSelection).some((v) => v.selected)}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold shadow-2xs transition-colors"
                      >
                        Load Checked Items into Return
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Single 9 Category Pill Selector (Identical to Sales Bill) */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider px-0.5">
              Select Product Category
            </label>
            <div className="flex overflow-x-auto md:flex-wrap items-center gap-2 pb-1 whitespace-nowrap">
              {BILL_CATEGORIES.map((c) => {
                const Icon = CATEGORY_ICONS[c.id] || Layers;
                const isActive = category === c.id;
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => handleSwitchCategory(c.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                      isActive
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? "text-white" : "text-slate-500"
                      }`}
                    />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Dense Multi-Item Return Table (Same Structure as Sales Bill) */}
          <div className="bg-white rounded-2xl border border-blue-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-blue-50/60 border-b border-blue-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                    {getCategoryConfig(category).label} — Returned Items Entry
                  </span>
                  <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                    {lineItems.length} {lineItems.length === 1 ? "Item" : "Items"}
                  </span>
                </div>
                <p className="text-[11px] text-blue-700/80 mt-0.5">
                  Qty × Rate = Line Credit · Add multiple returned items just like a sales bill
                </p>
              </div>
              <span className="text-[11px] text-blue-700 font-medium hidden sm:inline">
                Qty × Rate = Return Credit
              </span>
            </div>

            <datalist id="return-hardware-catalog">
              {returnProductSuggestions.map((h) => (
                <option key={h.name} value={h.name}>
                  {h.unit} • ₹{h.rate}
                </option>
              ))}
            </datalist>

            {!isMobile ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[720px]">
                  <thead className="bg-slate-50 text-slate-600 font-bold text-[11px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">#</th>
                      <th className="py-2.5 px-3">
                        {category === "cement"
                          ? "Cement Brand *"
                          : category === "rod"
                          ? "Rod Size / Item *"
                          : "Product Name / Description *"}
                      </th>
                      <th className="py-2.5 px-3 w-36">Brand</th>
                      <th className="py-2.5 px-3 w-28 text-center">Return Qty *</th>
                      <th className="py-2.5 px-3 w-24">Unit</th>
                      <th className="py-2.5 px-3 w-32 text-right">Unit Rate (₹) *</th>
                      <th className="py-2.5 px-3 w-36 text-right">Item Credit (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lineItems.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-blue-50/20">
                        <td className="py-2 px-3 text-center font-bold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2">
                          {row.item_category === "cement" ? (
                            <select
                              value={row.brand}
                              onChange={(e) => handleLineChange(idx, "brand", e.target.value)}
                              aria-label={`Cement brand for item ${idx + 1}`}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900"
                            >
                              {cementBrands
                                .filter((b) => b.isActive || b.name === row.brand)
                                .map((b) => (
                                  <option key={b.id} value={b.name}>
                                    {b.name} Cement
                                  </option>
                                ))}
                              {row.name && !cementBrands.some((b) => b.name === row.brand) && (
                                <option value={row.brand}>{row.name}</option>
                              )}
                            </select>
                          ) : (
                            <input
                              type="text"
                              required
                              list="return-hardware-catalog"
                              placeholder={
                                row.item_category === "rod"
                                  ? "e.g. TMT Steel Rod 10mm"
                                  : "e.g. Switch / PVC Pipe / Paint"
                              }
                              value={row.name}
                              onBlur={() => {
                                if (
                                  row.item_category !== "cement" &&
                                  row.item_category !== "rod" &&
                                  String(row.name || "").trim().length >= 2
                                ) {
                                  upsertSavedProduct({
                                    name: row.name,
                                    category: row.item_category,
                                    brand: row.brand,
                                    unit: row.unit,
                                    rate: parseFloat(row.rate) || 0,
                                  });
                                  setSavedProductRev((r) => r + 1);
                                }
                              }}
                              onChange={(e) => handleLineChange(idx, "name", e.target.value)}
                              aria-label={`Product name for item ${idx + 1}`}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-semibold text-slate-900"
                            />
                          )}
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            placeholder="Brand"
                            value={row.brand}
                            onChange={(e) => handleLineChange(idx, "brand", e.target.value)}
                            aria-label={`Brand for item ${idx + 1}`}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-800"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="any"
                            min="0.001"
                            required
                            placeholder="Qty"
                            value={row.qty}
                            onChange={(e) => handleLineChange(idx, "qty", e.target.value)}
                            aria-label={`Return qty for item ${idx + 1}`}
                            className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            placeholder="Unit"
                            value={row.unit}
                            onChange={(e) => handleLineChange(idx, "unit", e.target.value)}
                            aria-label={`Unit for item ${idx + 1}`}
                            className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-mono text-slate-700"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <div className="relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              required
                              placeholder="Rate"
                              value={row.rate}
                              onChange={(e) => handleLineChange(idx, "rate", e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddRow();
                                }
                              }}
                              aria-label={`Rate for item ${idx + 1}`}
                              className="w-full pl-5 pr-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900"
                            />
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-black text-blue-950">
                          <div className="flex items-center justify-end gap-1.5">
                            <span>{formatCurrency(row.amount, false)}</span>
                            {lineItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(idx)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                                title="Remove return item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3 space-y-2.5">
                {lineItems.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-blue-200/80 bg-blue-50/20 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                        Returned Item #{idx + 1}
                      </span>
                      {lineItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      list="return-hardware-catalog"
                      placeholder="Product Name *"
                      value={row.name}
                      onBlur={() => {
                        if (
                          row.item_category !== "cement" &&
                          row.item_category !== "rod" &&
                          String(row.name || "").trim().length >= 2
                        ) {
                          upsertSavedProduct({
                            name: row.name,
                            category: row.item_category,
                            brand: row.brand,
                            unit: row.unit,
                            rate: parseFloat(row.rate) || 0,
                          });
                          setSavedProductRev((r) => r + 1);
                        }
                      }}
                      onChange={(e) => handleLineChange(idx, "name", e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-semibold"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        required
                        placeholder="Qty *"
                        value={row.qty}
                        onChange={(e) => handleLineChange(idx, "qty", e.target.value)}
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        placeholder="Rate ₹ *"
                        value={row.rate}
                        onChange={(e) => handleLineChange(idx, "rate", e.target.value)}
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold"
                      />
                      <div className="px-2 py-1.5 text-xs rounded-lg border border-blue-200 bg-white text-right font-mono font-black text-blue-950 truncate">
                        {formatCurrency(row.amount, false)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="px-3 py-2.5 bg-blue-50/40 border-t border-blue-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors self-start"
              >
                <Plus className="w-4 h-4" />
                <span>Add Another Returned Item</span>
              </button>

              <div className="text-right text-xs text-blue-950 font-semibold bg-white px-3 py-1.5 rounded-lg border border-blue-200 flex items-center justify-between sm:justify-end gap-3">
                <span>
                  Returned Lines: <strong className="font-black text-blue-900">{lineItems.length}</strong>
                </span>
                <span className="text-blue-300">|</span>
                <span>
                  Goods Credit: <strong className="font-black text-blue-900">{formatCurrency(goodsSubtotal)}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Step 4: Labour, Transport, Reason & Return Summary Card (Same Split Layout as Sales Bill) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
              <Truck className="w-4 h-4 text-blue-600" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Return Labour, Transport &amp; Credit Note Summary
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT SIDE: Labour + Transport + Reason */}
              <div className="lg:col-span-7 space-y-3">
                <div className="space-y-2">
                  {labourChargeRows.map((row) => (
                    <div
                      key={row.key}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center bg-slate-50/70 p-2 rounded-lg border border-slate-200/80 text-xs"
                    >
                      <span className="font-semibold text-slate-700">{row.label}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Qty"
                        value={row.qty}
                        onChange={(e) => row.setQty(e.target.value)}
                        className="h-8 px-2 rounded border border-slate-200 bg-white text-center font-bold"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Rate ₹"
                        value={row.rate}
                        onChange={(e) => row.setRate(e.target.value)}
                        className="h-8 px-2 rounded border border-slate-200 bg-white text-right font-bold"
                      />
                      <div className="h-8 px-2 rounded border border-slate-200 bg-white flex items-center justify-end font-mono font-bold text-slate-900">
                        {formatCurrency(row.total)}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Transport Deduction / Credit (₹)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0.00"
                      value={transportCost}
                      onChange={(e) => setTransportCost(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Return Reason / Notes
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Leftover bags returned / Damaged items"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT SIDE: Summary + Submit */}
              <div className="lg:col-span-5 rounded-xl bg-rose-50/50 border border-rose-200/80 p-4 space-y-3">
                {!selectedCustomerId && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-semibold">
                    Select a customer to enable posting return credit
                  </div>
                )}

                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600 font-medium">Returned Items Subtotal:</dt>
                    <dd className="font-bold text-slate-900 font-mono">
                      {formatCurrency(goodsSubtotal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600 font-medium">Return Labour Charges:</dt>
                    <dd className="font-bold text-slate-900 font-mono">
                      {formatCurrency(labourVal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600 font-medium">Transport Charge:</dt>
                    <dd className="font-bold text-slate-900 font-mono">
                      {formatCurrency(transportVal)}
                    </dd>
                  </div>
                </dl>

                <div className="pt-2.5 border-t border-rose-200/80 space-y-0.5">
                  <div className="text-[11px] font-extrabold text-rose-700 uppercase tracking-wider">
                    Total Sales Return Credit
                  </div>
                  <div className="text-2xl font-black text-rose-800 font-mono tracking-tight">
                    −{formatCurrency(grandTotal)}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Link
                    href="/returns"
                    className="px-4 py-2.5 border border-slate-200 bg-white rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 text-center"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={!selectedCustomerId || grandTotal <= 0 || goodsSubtotal <= 0}
                    className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {editingReturn ? "Update Sales Return" : "Post Return & Credit Ledger"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Quick Create Party Modal */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-base">Quick Add Customer / Party</h3>
              <button
                type="button"
                onClick={() => setShowAddCustomerModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateQuickCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Customer / Party Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    <Phone className="w-3 h-3 inline mr-1" />Phone
                  </label>
                  <input
                    type="text"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Opening Balance (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={newCustomerOpeningBalance}
                    onChange={(e) => setNewCustomerOpeningBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  <MapPin className="w-3 h-3 inline mr-1" />Address
                </label>
                <input
                  type="text"
                  value={newCustomerAddress}
                  onChange={(e) => setNewCustomerAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  Create &amp; Select
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
