"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { 
  getCustomers, 
  getBills, 
  getBillById,
  createBill, 
  updateBill,
  createCustomer,
  getCementBrands,
  getRodSizes,
  getHardwareItems,
  getPurchaseBills,
  getSavedProducts,
  upsertSavedProduct,
  upsertSavedProductsBatch,
  deleteSavedProduct,
  getUnifiedProductSuggestions,
  calculateInventoryStock,
  getStoredUserRole,
  getInfluencers,
  generateNextInfluencerSssId,
  createInfluencer,
} from "@/lib/storage";
import { Customer, BillCategory, Bill, BillItem, CementBrand, RodSize, HardwareItem, StockItemSummary, Influencer, DynamicDiscountType, PurchaseBill, SavedProductEntry, ProductSuggestionItem } from "@/lib/types";
import { formatCurrency, formatDate, getTodayDateString, generateBillNumber, BILL_CATEGORIES, getCategoryConfig } from "@/lib/utils";
import { calculateSalesBillTotals, parseDynamicDiscountsJson, round2 } from "@/lib/billCalculations";
import { validateTransactionDate, formatDisplayDate } from "@/lib/dateUtils";
import { flushPendingErpSync, getErpSyncStatus, ErpSyncStatus } from "@/lib/erpSync";
import { getClientSession } from "@/lib/auth";
import OpeningBalanceField, {
  OpeningBalanceType,
  toSignedOpeningBalance,
} from "@/components/customers/OpeningBalanceField";
import { 
  ArrowLeft, 
  Save, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  Search, 
  Zap, 
  X, 
  ChevronDown,
  Settings2,
  Truck,
  UserPlus,
  Phone,
  MapPin,
  Edit2,
  Calendar,
  Layers,
  Package,
  Hammer,
  Droplet,
  Wrench,
  Paintbrush,
  Cog,
  Sparkles,
  BarChart3,
  Loader2,
  Printer,
  RefreshCw,
  Clock,
  Info,
  Check,
  Tag
} from "lucide-react";
import RegisterInfluencerModal, {
  RegisterInfluencerPayload,
} from "@/components/influencers/RegisterInfluencerModal";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { CementBrandManagerModal, RodSizeManagerModal } from "@/components/admin/MasterCatalogModals";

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

const COMMON_ITEM_UNITS = [
  "Pcs",
  "Unit",
  "Box",
  "Kg",
  "Mtr",
  "Ft",
  "Set",
  "Coil",
  "Length",
  "Roll",
  "Ltr",
  "Pair",
];

const QUICK_SIZE_CHIPS = ['¼"', '½"', '¾"', '1"', '1¼"', '1½"', '2"', '×', '*'];

type OtherBillCategory = Exclude<BillCategory, "cement" | "rod">;

const OTHER_BILL_CATEGORIES: OtherBillCategory[] = [
  "mix",
  "daily",
  "plumbing",
  "hardware",
  "paints",
  "machinery",
  "ceramic",
];

interface DailyItemInput {
  name: string;
  brand: string;
  unit: string;
  qty: any;
  rate: any;
  amount: number;
}

interface DynamicDiscountRowInput {
  id: string;
  label: string;
  type: DynamicDiscountType;
  value: string;
}

const createEmptyDailyRow = (): DailyItemInput => ({
  name: "",
  brand: "",
  unit: "Pcs",
  qty: "" as any,
  rate: "" as any,
  amount: 0,
});

const createInitialDailyItemsByCategory = (): Record<OtherBillCategory, DailyItemInput[]> => ({
  mix: [createEmptyDailyRow()],
  daily: [createEmptyDailyRow()],
  plumbing: [createEmptyDailyRow()],
  hardware: [createEmptyDailyRow()],
  paints: [createEmptyDailyRow()],
  machinery: [createEmptyDailyRow()],
  ceramic: [createEmptyDailyRow()],
});

function formatGeneratedTimestamp(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
      .format(d)
      .replace(/\//g, "-");
  } catch {
    return formatDisplayDate(iso);
  }
}

export default function CreateBillPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [influencers, setInfluencers] = useState<Influencer[]>([]);
  const [allBills, setAllBills] = useState<Bill[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [selectedInfluencerId, setSelectedInfluencerId] = useState("");
  const [influencerSearch, setInfluencerSearch] = useState("");
  const [isInfluencerDropdownOpen, setIsInfluencerDropdownOpen] = useState(false);
  const influencerDropdownRef = useRef<HTMLDivElement>(null);
  const [showRegisterInfluencerModal, setShowRegisterInfluencerModal] = useState(false);
  const cementFirstRefs = useRef<(HTMLSelectElement | null)[]>([]);
  const rodFirstRefs = useRef<(HTMLSelectElement | null)[]>([]);
  const dailyFirstRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [category, setCategory] = useState<BillCategory>("mix");
  const [billDate, setBillDate] = useState(getTodayDateString());
  const [notes, setNotes] = useState("");
  const [successBill, setSuccessBill] = useState<Bill | null>(null);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [isUpdateSuccess, setIsUpdateSuccess] = useState(false);
  const [isSavingBill, setIsSavingBill] = useState(false);
  const [saveSyncStatus, setSaveSyncStatus] = useState<ErpSyncStatus | null>(null);
  const [isRetryingSave, setIsRetryingSave] = useState(false);

  const previewBillNumber = useMemo(() => {
    if (editingBill) return editingBill.bill_number;
    const categoryBills = allBills.filter((b) => b.bill_category === category);
    return generateBillNumber(
      category,
      categoryBills.length,
      categoryBills.map((b) => b.bill_number)
    );
  }, [editingBill, allBills, category]);

  // Cement Line Item Interface
  interface CementItemInput {
    id: string;
    brand: string;
    bags: string;
    rate: string;
    amount: number;
  }

  // Rod Line Item Interface
  interface RodItemInput {
    id: string;
    size: string;
    brand: string;
    unit: "KG" | "PCS";
    kg: string;
    rate: string;
    amount: number;
  }

  // Cement Fields - Multi-item list
  const [cementItems, setCementItems] = useState<CementItemInput[]>([
    { id: "c-1", brand: "LNT", bags: "", rate: "", amount: 0 }
  ]);

  // Rod Fields - Multi-item list
  const [rodItems, setRodItems] = useState<RodItemInput[]>([
    { id: "r-1", size: "10mm", brand: "", unit: "KG", kg: "", rate: "", amount: 0 }
  ]);

  // Dynamic Master Catalogs (Admin Configurable)
  const [cementBrands, setCementBrands] = useState<CementBrand[]>([]);
  const [rodSizes, setRodSizes] = useState<RodSize[]>([]);
  const [hardwareItems, setHardwareItems] = useState<HardwareItem[]>([]);
  const [savedProducts, setSavedProducts] = useState<SavedProductEntry[]>([]);
  const [allPurchaseBills, setAllPurchaseBills] = useState<PurchaseBill[]>([]);
  const [cementStockMap, setCementStockMap] = useState<Record<string, StockItemSummary>>({});
  const [cementStockScope, setCementStockScope] = useState<"all" | "bill">("all");
  const [isAdmin, setIsAdmin] = useState(false);
  const [showCementModal, setShowCementModal] = useState(false);
  const [showRodModal, setShowRodModal] = useState(false);

  // Line Items per category across the 7 non-cement/non-rod categories
  const [dailyItemsByCategory, setDailyItemsByCategory] = useState<
    Record<OtherBillCategory, DailyItemInput[]>
  >(() => createInitialDailyItemsByCategory());
  const activeOtherCategory: OtherBillCategory =
    category !== "cement" && category !== "rod" ? category : "mix";
  const dailyItems = dailyItemsByCategory[activeOtherCategory];
  const setDailyItems = (
    updater:
      | DailyItemInput[]
      | ((prev: DailyItemInput[]) => DailyItemInput[])
  ) => {
    const targetCat: OtherBillCategory =
      category !== "cement" && category !== "rod" ? category : "mix";
    setDailyItemsByCategory((prev) => ({
      ...prev,
      [targetCat]: typeof updater === "function" ? updater(prev[targetCat]) : updater,
    }));
  };
  const [activeDailyRowIdx, setActiveDailyRowIdx] = useState<number>(0);
  const [focusedDailyRowIdx, setFocusedDailyRowIdx] = useState<number | null>(null);
  const [highlightedSuggestionIdx, setHighlightedSuggestionIdx] = useState<number>(0);

  // Additional Charges: Structured Labour (Loading, Unloading, Extra Load), Staff & Stock, & Transport Cost (Optional)
  const [labourLoadingQty, setLabourLoadingQty] = useState("");
  const [labourLoadingRate, setLabourLoadingRate] = useState("");
  const [labourUnloadingQty, setLabourUnloadingQty] = useState("");
  const [labourUnloadingRate, setLabourUnloadingRate] = useState("");
  const [labourExtraLoadQty, setLabourExtraLoadQty] = useState("");
  const [labourExtraLoadRate, setLabourExtraLoadRate] = useState("");
  const [labourStaffStockQty, setLabourStaffStockQty] = useState("");
  const [labourStaffStockRate, setLabourStaffStockRate] = useState("");
  const [transportCost, setTransportCost] = useState("");

  // Dynamic Sequential Discounts & Round-Off State
  const [dynamicDiscounts, setDynamicDiscounts] = useState<DynamicDiscountRowInput[]>([]);
  const [enableRoundOff, setEnableRoundOff] = useState<boolean>(true);

  // Responsive breakpoint detection (< 768px) to render mobile stacked item cards cleanly
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const syncBreakpoint = () => setIsMobile(mq.matches);
    syncBreakpoint();
    mq.addEventListener("change", syncBreakpoint);
    return () => mq.removeEventListener("change", syncBreakpoint);
  }, []);

  // Quick Add Customer Modal Popup
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [newCustomerOpeningType, setNewCustomerOpeningType] = useState<OpeningBalanceType>("remaining");
  const [newCustomerOpeningBalance, setNewCustomerOpeningBalance] = useState("");

  const populateFormForEdit = (
    bill: Bill,
    custList: Customer[],
    bList: CementBrand[],
    sList: RodSize[]
  ) => {
    setEditingBill(bill);
    setSuccessBill(null);
    setCategory(bill.bill_category);
    setBillDate(bill.bill_date || getTodayDateString());
    setSelectedCustomerId(bill.customer_id);
    const custObj = custList.find((c) => c.id === bill.customer_id);
    setCustomerSearch(custObj ? custObj.name : bill.customer_name);
    setSelectedInfluencerId(bill.influencer_id || "");
    setNotes(bill.notes || "");

    const allItems = bill.items || [];
    const isServiceItem = (it: any) =>
      it.unit === "SERVICE" ||
      (it.item_name || "").toLowerCase().includes("labour") ||
      (it.item_name || "").toLowerCase().includes("staff & stock") ||
      (it.item_name || "").toLowerCase().includes("transport");
    const goodsItems = allItems.filter((it) => !isServiceItem(it));
    const labourItem = allItems.find((it) => (it.item_name || "").toLowerCase().includes("labour"));
    const transportItem = allItems.find((it) => (it.item_name || "").toLowerCase().includes("transport"));

    if (bill.labour_details) {
      const ld = bill.labour_details;
      setLabourLoadingQty(ld.loading?.qty ? String(ld.loading.qty) : "");
      setLabourLoadingRate(ld.loading?.rate ? String(ld.loading.rate) : "");
      setLabourUnloadingQty(ld.unloading?.qty ? String(ld.unloading.qty) : "");
      setLabourUnloadingRate(ld.unloading?.rate ? String(ld.unloading.rate) : "");
      setLabourExtraLoadQty(ld.extra_load?.qty ? String(ld.extra_load.qty) : "");
      setLabourExtraLoadRate(ld.extra_load?.rate ? String(ld.extra_load.rate) : "");
      setLabourStaffStockQty(ld.staff_stock?.qty ? String(ld.staff_stock.qty) : "");
      setLabourStaffStockRate(ld.staff_stock?.rate ? String(ld.staff_stock.rate) : "");
    } else {
      const lCost = bill.labour_amount ?? labourItem?.total_amount ?? 0;
      setLabourLoadingQty(lCost > 0 ? "1" : "");
      setLabourLoadingRate(lCost > 0 ? String(lCost) : "");
      setLabourUnloadingQty("");
      setLabourUnloadingRate("");
      setLabourExtraLoadQty("");
      setLabourExtraLoadRate("");
      const ssCost = bill.staff_stock_amount ?? 0;
      setLabourStaffStockQty(ssCost > 0 ? "1" : "");
      setLabourStaffStockRate(ssCost > 0 ? String(ssCost) : "");
    }
    const tCost = bill.transport_amount ?? transportItem?.total_amount ?? 0;
    setTransportCost(tCost > 0 ? String(tCost) : "");

    const parsedDiscounts = parseDynamicDiscountsJson(bill.dynamic_discounts_json);
    if (parsedDiscounts.length > 0) {
      setDynamicDiscounts(
        parsedDiscounts.map((d) => ({
          id: d.id,
          label: d.label,
          type: d.type,
          value: String(d.value),
        }))
      );
    } else if ((bill.discount_amount || 0) > 0) {
      setDynamicDiscounts([
        {
          id: "disc-edit-1",
          label: "Discount",
          type: "flat",
          value: String(bill.discount_amount),
        },
      ]);
    } else {
      setDynamicDiscounts([]);
    }

    if (bill.round_off_amount !== undefined) {
      setEnableRoundOff(
        bill.round_off_amount !== 0 ||
          Math.abs(Math.round(bill.total_amount) - bill.total_amount) < 0.005
      );
    } else {
      setEnableRoundOff(Math.abs(Math.round(bill.total_amount) - bill.total_amount) < 0.005);
    }

    const cementGoods = goodsItems.filter(
      (it) => it.item_category === "cement" || (!it.item_category && bill.bill_category === "cement")
    );
    const rodGoods = goodsItems.filter(
      (it) => it.item_category === "rod" || (!it.item_category && bill.bill_category === "rod")
    );

    if (cementGoods.length > 0) {
      setCementItems(
        cementGoods.map((it, idx) => {
          const rawBrand = (it.item_name || "").replace(/\s*Cement$/i, "").trim();
          const matchedBrand =
            bList.find((b) => b.name.toUpperCase() === rawBrand.toUpperCase())?.name ||
            rawBrand ||
            "LNT";
          return {
            id: it.id || `c-edit-${idx + 1}`,
            brand: matchedBrand,
            bags: String(it.quantity || ""),
            rate: String(it.unit_price || ""),
            amount: it.total_amount || 0,
          };
        })
      );
    } else if (bill.bill_category === "cement" && bill.cement_details) {
      setCementItems([
        {
          id: "c-edit-1",
          brand: bill.cement_details.cement_type || "LNT",
          bags: String(bill.cement_details.qty_bags || ""),
          rate: String(bill.cement_details.unit_rate || ""),
          amount: bill.cement_details.amount || 0,
        },
      ]);
    } else {
      const activeB = bList.filter((b) => b.isActive);
      setCementItems([
        {
          id: "c-1",
          brand: activeB[0]?.name || "LNT",
          bags: "",
          rate: activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "",
          amount: 0,
        },
      ]);
    }

    if (rodGoods.length > 0) {
      setRodItems(
        rodGoods.map((it, idx) => {
          const rawSize = (it.item_name || "").replace(/^TMT\s*Steel\s*Rod\s*/i, "").trim();
          const matchedSize =
            sList.find((s) => s.size.toLowerCase() === rawSize.toLowerCase())?.size ||
            rawSize ||
            "10mm";
          return {
            id: it.id || `r-edit-${idx + 1}`,
            size: matchedSize,
            brand: it.brand || "",
            unit: (it.unit || "").toUpperCase() === "PCS" ? "PCS" : "KG",
            kg: String(it.quantity || ""),
            rate: String(it.unit_price || ""),
            amount: it.total_amount || 0,
          };
        })
      );
    } else if (bill.bill_category === "rod" && bill.rod_details) {
      setRodItems([
        {
          id: "r-edit-1",
          size: bill.rod_details.rod_size || "10mm",
          brand: "",
          unit: "KG",
          kg: String(bill.rod_details.qty_kg || ""),
          rate: String(bill.rod_details.rate_per_kg || ""),
          amount: bill.rod_details.amount || 0,
        },
      ]);
    } else {
      const activeS = sList.filter((s) => s.isActive);
      setRodItems([
        {
          id: "r-1",
          size: activeS[0]?.size || "10mm",
          brand: "",
          unit: "KG",
          kg: "",
          rate: activeS[0]?.defaultRate ? String(activeS[0].defaultRate) : "",
          amount: 0,
        },
      ]);
    }

    const nextDailyByCat = createInitialDailyItemsByCategory();
    const otherBucket: Record<OtherBillCategory, DailyItemInput[]> = {
      mix: [],
      daily: [],
      plumbing: [],
      hardware: [],
      paints: [],
      machinery: [],
      ceramic: [],
    };
    for (const it of goodsItems) {
      if (it.item_category === "cement" || it.item_category === "rod") continue;
      const targetCat: OtherBillCategory = OTHER_BILL_CATEGORIES.includes(
        it.item_category as OtherBillCategory
      )
        ? (it.item_category as OtherBillCategory)
        : OTHER_BILL_CATEGORIES.includes(bill.bill_category as OtherBillCategory)
        ? (bill.bill_category as OtherBillCategory)
        : "mix";
      otherBucket[targetCat].push({
        name: it.item_name || "",
        brand: it.brand || "",
        unit: it.unit || "Pcs",
        qty: it.quantity ?? "",
        rate: it.unit_price ?? "",
        amount: it.total_amount || 0,
      });
    }
    for (const catKey of OTHER_BILL_CATEGORIES) {
      if (otherBucket[catKey].length > 0) {
        nextDailyByCat[catKey] = otherBucket[catKey];
      }
    }
    setDailyItemsByCategory(nextDailyByCat);
  };

  useEffect(() => {
    const list = getCustomers();
    setCustomers(list);

    const bList = getCementBrands();
    const sList = getRodSizes();
    const hList = getHardwareItems();
    setCementBrands(bList);
    setRodSizes(sList);
    setHardwareItems(hList);
    setSavedProducts(getSavedProducts());
    setAllPurchaseBills(getPurchaseBills());

    let editIdParam: string | null = null;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      editIdParam = params.get("edit");
      const catParam = params.get("category");
      if (!editIdParam && catParam && BILL_CATEGORIES.some((c) => c.id === catParam)) {
        setCategory(catParam as BillCategory);
      }
    }

    if (editIdParam) {
      const targetBill = getBillById(editIdParam);
      if (targetBill) {
        populateFormForEdit(targetBill, list, bList, sList);
      }
    }

    const loadCatalogs = () => {
      setAllBills(getBills());
      setAllPurchaseBills(getPurchaseBills());
      setSavedProducts(getSavedProducts());
      setInfluencers(getInfluencers());
      const latestB = getCementBrands();
      const latestS = getRodSizes();
      const latestH = getHardwareItems();
      setCementBrands(latestB);
      setRodSizes(latestS);
      setHardwareItems(latestH);

      const inv = calculateInventoryStock();
      const cMap: Record<string, StockItemSummary> = {};
      inv.cementStock.forEach((s) => {
        cMap[s.name.toUpperCase()] = s;
      });
      setCementStockMap(cMap);

      if (!editIdParam) {
        const activeB = latestB.filter(b => b.isActive);
        if (activeB.length > 0) {
          setCementItems(prev => {
            if (prev.length === 1 && !prev[0].bags && !prev[0].rate) {
              return [{
                ...prev[0],
                brand: activeB[0].name,
                rate: activeB[0].defaultRate ? String(activeB[0].defaultRate) : ""
              }];
            }
            return prev;
          });
        }

        const activeS = latestS.filter(s => s.isActive);
        if (activeS.length > 0) {
          setRodItems(prev => {
            if (prev.length === 1 && !prev[0].kg && !prev[0].rate) {
              return [{
                ...prev[0],
                size: activeS[0].size,
                rate: activeS[0].defaultRate ? String(activeS[0].defaultRate) : ""
              }];
            }
            return prev;
          });
        }
      }

      const session = getClientSession();
      const role = session?.user?.role || getStoredUserRole();
      setIsAdmin(role === "admin" || role === "owner");
    };

    loadCatalogs();
    window.addEventListener("tpm_data_updated", loadCatalogs);

    return () => window.removeEventListener("tpm_data_updated", loadCatalogs);
  }, []);

  const handleCementItemChange = (index: number, field: "brand" | "bags" | "rate", value: string) => {
    const updated = [...cementItems];
    const item = { ...updated[index], [field]: value };

    if (field === "brand") {
      const brand = cementBrands.find(b => b.name === value);
      if (brand && brand.defaultRate) {
        const currentRate = parseFloat(item.rate);
        if (!item.rate || currentRate === 0 || cementBrands.some(b => b.defaultRate === currentRate)) {
          item.rate = String(brand.defaultRate);
        }
      }
    }

    const bags = parseFloat(field === "bags" ? value : item.bags) || 0;
    const rate = parseFloat(field === "rate" ? value : item.rate) || 0;
    item.amount = bags * rate;
    updated[index] = item;
    setCementItems(updated);
  };

  const handleAddCementItem = () => {
    const activeB = cementBrands.filter(b => b.isActive);
    const defaultBrand = activeB[0]?.name || "LNT";
    const defaultRate = activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "";
    setCementItems(prev => [
      ...prev,
      {
        id: `c-${Date.now()}-${prev.length + 1}`,
        brand: defaultBrand,
        bags: "",
        rate: defaultRate,
        amount: 0
      }
    ]);
  };

  const handleRemoveCementItem = (index: number) => {
    if (cementItems.length > 1) {
      setCementItems(prev => prev.filter((_, i) => i !== index));
    }
  };

  const handleRodItemChange = (index: number, field: "size" | "brand" | "unit" | "kg" | "rate", value: string) => {
    const updated = [...rodItems];
    const item = { ...updated[index], [field]: field === "unit" ? (value === "PCS" ? "PCS" : "KG") : value } as RodItemInput;

    if (field === "size") {
      const s = rodSizes.find(r => r.size === value);
      if (s && s.defaultRate) {
        const currentRate = parseFloat(item.rate);
        if (!item.rate || currentRate === 0 || rodSizes.some(r => r.defaultRate === currentRate)) {
          item.rate = String(s.defaultRate);
        }
      }
    }

    const kg = parseFloat(field === "kg" ? value : item.kg) || 0;
    const rate = parseFloat(field === "rate" ? value : item.rate) || 0;
    item.amount = kg * rate;
    updated[index] = item;
    setRodItems(updated);
  };

  const handleAddRodItem = () => {
    const activeS = rodSizes.filter(s => s.isActive);
    const defaultSize = activeS[0]?.size || "10mm";
    const defaultRate = activeS[0]?.defaultRate ? String(activeS[0].defaultRate) : "";
    setRodItems(prev => [
      ...prev,
      {
        id: `r-${Date.now()}-${prev.length + 1}`,
        size: defaultSize,
        brand: "",
        unit: "KG",
        kg: "",
        rate: defaultRate,
        amount: 0
      }
    ]);
  };

  const handleRemoveRodItem = (index: number) => {
    if (rodItems.length > 1) {
      setRodItems(prev => prev.filter((_, i) => i !== index));
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
      if (
        influencerDropdownRef.current &&
        !influencerDropdownRef.current.contains(event.target as Node)
      ) {
        setIsInfluencerDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Compute Totals dynamically from user input
  const cementTotal = cementItems.reduce((acc, it) => acc + (it.amount || 0), 0);
  const totalCementBags = cementItems.reduce((acc, it) => acc + (parseFloat(it.bags) || 0), 0);

  // Restore originally posted bags when editing an existing cement bill before subtracting current input
  const origEditingCementQtyByBrand = useMemo(() => {
    const map: Record<string, number> = {};
    if (!editingBill || editingBill.bill_category !== "cement") return map;
    const isService = (it: any) =>
      it.unit === "SERVICE" ||
      (it.item_name || "").toLowerCase().includes("labour") ||
      (it.item_name || "").toLowerCase().includes("transport");
    const goods = (editingBill.items || []).filter((it) => !isService(it));
    if (goods.length > 0) {
      for (const it of goods) {
        const key = ((it.brand || it.item_name || "").replace(/\s*Cement$/i, "")).trim().toUpperCase();
        if (key) map[key] = (map[key] || 0) + (Number(it.quantity) || 0);
      }
    } else if (editingBill.cement_details?.cement_type) {
      const key = editingBill.cement_details.cement_type.trim().toUpperCase();
      map[key] = (map[key] || 0) + (Number(editingBill.cement_details.qty_bags) || 0);
    }
    return map;
  }, [editingBill]);

  // Live Available Stock & After-Sell Remaining Stock per Cement Brand (strictly for Cement Bill)
  const cementStockSummaryByBrand = useMemo(() => {
    const soldMap: Record<string, number> = {};
    const orderedKeys: string[] = [];
    const displayNames: Record<string, string> = {};

    for (const it of cementItems) {
      const rawName = (it.brand || "").trim();
      if (!rawName) continue;
      const key = rawName.toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(soldMap, key)) {
        soldMap[key] = 0;
        orderedKeys.push(key);
        displayNames[key] = rawName;
      }
      soldMap[key] += parseFloat(it.bags) || 0;
    }

    return orderedKeys.map((key) => {
      const available = Number(
        ((cementStockMap[key]?.available_stock ?? 0) + (origEditingCementQtyByBrand[key] ?? 0)).toFixed(2)
      );
      const selling = Number((soldMap[key] || 0).toFixed(2));
      const remaining = Number((available - selling).toFixed(2));
      return {
        key,
        brand: displayNames[key],
        available,
        selling,
        remaining,
      };
    });
  }, [cementItems, cementStockMap, origEditingCementQtyByBrand]);

  const cementStockLookup = useMemo(() => {
    const map: Record<string, { available: number; selling: number; remaining: number }> = {};
    for (const row of cementStockSummaryByBrand) {
      map[row.key] = { available: row.available, selling: row.selling, remaining: row.remaining };
    }
    return map;
  }, [cementStockSummaryByBrand]);

  // Graph-wise Cement Stock Summary across Opening Stock + Total Purchase - Sales = Closing Stock
  const cementStockChartData = useMemo(() => {
    const activeBrandSet = new Set(
      cementBrands.filter((b) => b.isActive).map((b) => b.name.trim().toUpperCase())
    );
    const inBillSet = new Set(
      cementItems.map((it) => (it.brand || "").trim().toUpperCase()).filter(Boolean)
    );

    const allKeys: string[] = [];
    const seen = new Set<string>();
    const addKey = (raw: string) => {
      const k = raw.trim().toUpperCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        allKeys.push(k);
      }
    };

    Object.keys(cementStockMap).forEach(addKey);
    cementItems.forEach((it) => addKey(it.brand || ""));

    const rows = allKeys
      .filter((key) => {
        if (cementStockScope === "bill") return inBillSet.has(key);
        const s = cementStockMap[key];
        const hasActivity =
          s &&
          (Math.abs(s.opening_stock) > 0 ||
            Math.abs(s.purchased_qty) > 0 ||
            Math.abs(s.sold_qty) > 0 ||
            Math.abs(s.available_stock) > 0);
        return activeBrandSet.has(key) || inBillSet.has(key) || hasActivity;
      })
      .map((key) => {
        const s = cementStockMap[key];
        const opening = Number((s?.opening_stock ?? 0).toFixed(2));
        const purchase = Number((((s?.purchased_qty ?? 0) - (s?.purchase_return_qty ?? 0))).toFixed(2));
        const postedSales = Number(
          (((s?.sold_qty ?? 0) - (s?.sales_return_qty ?? 0) - (origEditingCementQtyByBrand[key] ?? 0))).toFixed(2)
        );
        const currentBillBags = Number((cementStockLookup[key]?.selling ?? 0).toFixed(2));
        const totalSales = Number((postedSales + currentBillBags).toFixed(2));
        const closing = Number((opening + purchase - totalSales).toFixed(2));

        return {
          key,
          brand: s?.name || key,
          inBill: inBillSet.has(key),
          openingStock: opening,
          totalPurchase: purchase,
          postedSales,
          currentBillBags,
          totalSales,
          closingStock: closing,
        };
      });

    const totals = rows.reduce(
      (acc, r) => ({
        openingStock: Number((acc.openingStock + r.openingStock).toFixed(2)),
        totalPurchase: Number((acc.totalPurchase + r.totalPurchase).toFixed(2)),
        totalSales: Number((acc.totalSales + r.totalSales).toFixed(2)),
        closingStock: Number((acc.closingStock + r.closingStock).toFixed(2)),
      }),
      { openingStock: 0, totalPurchase: 0, totalSales: 0, closingStock: 0 }
    );

    return { rows, totals };
  }, [cementBrands, cementItems, cementStockMap, cementStockLookup, origEditingCementQtyByBrand, cementStockScope]);

  const rodTotal = rodItems.reduce((acc, it) => acc + (it.amount || 0), 0);
  const totalRodKg = rodItems.filter((it) => it.unit === "KG").reduce((acc, it) => acc + (parseFloat(it.kg) || 0), 0);
  const totalRodPcs = rodItems.filter((it) => it.unit === "PCS").reduce((acc, it) => acc + (parseFloat(it.kg) || 0), 0);

  const otherCategoryTotals = useMemo(() => {
    const totals = {} as Record<OtherBillCategory, number>;
    for (const catKey of OTHER_BILL_CATEGORIES) {
      totals[catKey] = round2(
        (dailyItemsByCategory[catKey] || []).reduce(
          (acc, it) => acc + (Number(it.amount) || 0),
          0
        )
      );
    }
    return totals;
  }, [dailyItemsByCategory]);

  const dailyTotal = otherCategoryTotals[activeOtherCategory] || 0;
  const totalDailyQty = dailyItems.reduce((acc, it) => acc + (parseFloat(it.qty as any) || 0), 0);

  const categoryTotalsMap = useMemo(
    () => ({
      ...otherCategoryTotals,
      cement: round2(cementTotal),
      rod: round2(rodTotal),
    }),
    [otherCategoryTotals, cementTotal, rodTotal]
  );

  const loadingQtyNum = parseFloat(labourLoadingQty) || 0;
  const loadingRateNum = parseFloat(labourLoadingRate) || 0;
  const loadingTotal = round2(loadingQtyNum * loadingRateNum);

  const unloadingQtyNum = parseFloat(labourUnloadingQty) || 0;
  const unloadingRateNum = parseFloat(labourUnloadingRate) || 0;
  const unloadingTotal = round2(unloadingQtyNum * unloadingRateNum);

  const extraLoadQtyNum = parseFloat(labourExtraLoadQty) || 0;
  const extraLoadRateNum = parseFloat(labourExtraLoadRate) || 0;
  const extraLoadTotal = round2(extraLoadQtyNum * extraLoadRateNum);

  const staffStockQtyNum = parseFloat(labourStaffStockQty) || 0;
  const staffStockRateNum = parseFloat(labourStaffStockRate) || 0;
  const staffStockTotal = round2(staffStockQtyNum * staffStockRateNum);

  const labourVal = round2(loadingTotal + unloadingTotal + extraLoadTotal);
  const transportVal = round2(parseFloat(transportCost) || 0);

  const billTotals = useMemo(
    () =>
      calculateSalesBillTotals({
        categoryTotals: categoryTotalsMap,
        labourLoading: loadingTotal,
        labourUnloading: unloadingTotal,
        labourExtraLoad: extraLoadTotal,
        staffStockCharges: staffStockTotal,
        transportCharges: transportVal,
        dynamicDiscounts: dynamicDiscounts.map((d) => ({
          id: d.id,
          label: d.label,
          type: d.type,
          value: parseFloat(d.value) || 0,
          isActive: d.value.trim() !== "",
        })),
        enableRoundOff,
      }),
    [
      categoryTotalsMap,
      loadingTotal,
      unloadingTotal,
      extraLoadTotal,
      staffStockTotal,
      transportVal,
      dynamicDiscounts,
      enableRoundOff,
    ]
  );

  const goodsSubtotal = billTotals.all_categories_goods_total;
  const categoriesSubtotal = billTotals.categories_subtotal;
  const appliedDynamicDiscounts = billTotals.applied_discounts;
  const totalDynamicDiscount = billTotals.total_dynamic_discount;
  const remainingAfterDiscounts = billTotals.remaining_after_discounts;
  const grandTotalBeforeRoundOff = billTotals.grand_total_before_round_off;
  const roundOffAmount = billTotals.round_off_amount;
  const currentTotal = billTotals.final_invoice_total;

  const activeCategoryBreakdown = useMemo(
    () =>
      BILL_CATEGORIES.map((c) => ({
        id: c.id,
        label: c.shortLabel,
        prefix: c.prefix,
        amount: categoryTotalsMap[c.id] || 0,
      })).filter((c) => c.amount > 0),
    [categoryTotalsMap]
  );

  const handleAddDynamicDiscount = (type: DynamicDiscountType = "percent") => {
    const nextIdx = dynamicDiscounts.length + 1;
    const label =
      type === "percent"
        ? `Discount #${nextIdx} (%)`
        : type === "target"
        ? `Target Balance #${nextIdx}`
        : `Flat Discount #${nextIdx} (₹)`;
    setDynamicDiscounts((prev) => [
      ...prev,
      {
        id: `disc-${Date.now()}-${nextIdx}`,
        label,
        type,
        value: "",
      },
    ]);
  };

  const handleUpdateDynamicDiscount = (
    id: string,
    field: "label" | "type" | "value",
    value: string
  ) => {
    setDynamicDiscounts((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        if (field === "type") {
          return { ...row, type: value as DynamicDiscountType };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const handleRemoveDynamicDiscount = (id: string) => {
    setDynamicDiscounts((prev) => prev.filter((row) => row.id !== id));
  };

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
    {
      key: "staff_stock",
      label: "Staff & Stock Charges",
      qty: labourStaffStockQty,
      rate: labourStaffStockRate,
      setQty: setLabourStaffStockQty,
      setRate: setLabourStaffStockRate,
      total: staffStockTotal,
    },
  ];

  // Dynamic party search: if user types "S", all names starting with "S" appear first, then names containing "S"
  const matchingCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) {
      return customers.slice(0, 30);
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
  const selectedInfluencer = influencers.find((inf) => inf.id === selectedInfluencerId) || null;
  const nextInfluencerSssId = useMemo(
    () => generateNextInfluencerSssId(influencers),
    [influencers]
  );

  const matchingInfluencers = useMemo(() => {
    const q = influencerSearch.trim().toLowerCase();
    const active = influencers.filter((inf) => inf.is_active !== false);
    if (!q) return active.slice(0, 40);
    return active
      .filter(
        (inf) =>
          inf.name.toLowerCase().includes(q) ||
          inf.sss_id.toLowerCase().includes(q) ||
          inf.phone_1.toLowerCase().includes(q) ||
          inf.segment.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [influencers, influencerSearch]);

  const handleRegisterNewInfluencer = (payload: RegisterInfluencerPayload) => {
    const session = getClientSession();
    const actor = session?.user?.fullName || session?.user?.username || "System User";
    const created = createInfluencer(
      {
        name: payload.name,
        registration_date: payload.registration_date,
        address: payload.address,
        phone_1: payload.phone_1,
        phone_2: payload.phone_2,
        segment: payload.segment,
        aadhaar: payload.aadhaar,
        pan: payload.pan,
        bank: payload.bank,
      },
      actor
    );
    setInfluencers(getInfluencers());
    setSelectedInfluencerId(created.id);
    setInfluencerSearch("");
    setIsInfluencerDropdownOpen(false);
    setShowRegisterInfluencerModal(false);
    return created;
  };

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
      setCustomers(getCustomers());
    }
    handleSelectCustomer(unknownCust);
  };

  const handleOpenAddCustomerModal = (initialName?: string) => {
    const raw = initialName || customerSearch || "";
    setNewCustomerName(raw.trim().toUpperCase());
    setNewCustomerPhone("");
    setNewCustomerAddress("");
    setNewCustomerOpeningType("remaining");
    setNewCustomerOpeningBalance("");
    setIsDropdownOpen(false);
    setShowAddCustomerModal(true);
  };

  const handleSaveNewCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) {
      alert("Please enter customer / party name.");
      return;
    }

    const opBal = toSignedOpeningBalance(newCustomerOpeningBalance, newCustomerOpeningType);
    const newCust = createCustomer({
      name: newCustomerName.trim().toUpperCase(),
      phone: newCustomerPhone.trim(),
      address: newCustomerAddress.trim() || "Bhubaneswar / Khordha",
      opening_balance: opBal,
    });

    setCustomers(getCustomers());
    handleSelectCustomer(newCust);
    setShowAddCustomerModal(false);
  };

  const handleCreateNewParty = (partyName: string) => {
    handleOpenAddCustomerModal(partyName);
  };

  const autoSaveDailyRow = (row: DailyItemInput | undefined, targetCat: OtherBillCategory = activeOtherCategory) => {
    if (!row) return;
    const cleanName = String(row.name || "").trim();
    if (cleanName.length < 2) return;
    const saved = upsertSavedProduct({
      name: cleanName,
      category: targetCat,
      brand: row.brand,
      unit: row.unit,
      rate: parseFloat(row.rate as any) || 0,
    });
    if (saved) {
      setSavedProducts(getSavedProducts());
    }
  };

  const handleDeleteSavedProductSuggestion = (savedId: string) => {
    if (deleteSavedProduct(savedId)) {
      setSavedProducts(getSavedProducts());
    }
  };

  const handleAddDailyItem = () => {
    const lastRow = dailyItems[dailyItems.length - 1];
    autoSaveDailyRow(lastRow, activeOtherCategory);
    setDailyItems((prev) => {
      const next = [...prev, { name: "", brand: "", unit: "Pcs", qty: "" as any, rate: "" as any, amount: 0 }];
      setActiveDailyRowIdx(next.length - 1);
      return next;
    });
  };

  // Combine Auto-Saved Products + Master Hardware Items + Historical Sales & Purchases
  const smartItemSuggestions = useMemo(
    () =>
      getUnifiedProductSuggestions(category, {
        savedProducts,
        hardwareItems,
        bills: allBills,
        purchaseBills: allPurchaseBills,
      }),
    [category, savedProducts, hardwareItems, allBills, allPurchaseBills]
  );

  const getMatchingRowSuggestions = (
    rowIdx: number,
    rawName: string
  ): ProductSuggestionItem[] => {
    if (focusedDailyRowIdx !== rowIdx) return [];
    const qText = String(rawName || "").trim().toLowerCase();
    if (!qText) {
      return smartItemSuggestions.slice(0, 8);
    }
    const prefixMatches: ProductSuggestionItem[] = [];
    const containsMatches: ProductSuggestionItem[] = [];
    for (const s of smartItemSuggestions) {
      const lower = s.name.toLowerCase();
      if (lower === qText) continue;
      if (lower.startsWith(qText)) {
        prefixMatches.push(s);
      } else if (lower.includes(qText) || (s.brand && s.brand.toLowerCase().includes(qText))) {
        containsMatches.push(s);
      }
    }
    return [...prefixMatches, ...containsMatches].slice(0, 8);
  };

  const handleInsertQuickToken = (token: string) => {
    const targetIdx =
      activeDailyRowIdx >= 0 && activeDailyRowIdx < dailyItems.length
        ? activeDailyRowIdx
        : dailyItems.length - 1;
    const inputEl = dailyFirstRefs.current[targetIdx];
    const currentText = String(dailyItems[targetIdx]?.name || "");
    const start = inputEl?.selectionStart ?? currentText.length;
    const end = inputEl?.selectionEnd ?? currentText.length;
    const prefix = currentText.slice(0, start);
    const suffix = currentText.slice(end);
    const needsLeadingSpace =
      token === "×" || token === "*"
        ? prefix.length > 0 && !prefix.endsWith(" ")
        : false;
    const needsTrailingSpace = token === "×" || token === "*" ? !suffix.startsWith(" ") : false;
    const inserted = `${needsLeadingSpace ? " " : ""}${token}${needsTrailingSpace ? " " : ""}`;
    const nextVal = `${prefix}${inserted}${suffix}`;
    handleDailyItemChange(targetIdx, "name", nextVal);
    setTimeout(() => {
      if (inputEl) {
        inputEl.focus();
        const caret = prefix.length + inserted.length;
        try {
          inputEl.setSelectionRange(caret, caret);
        } catch {
          // Ignore selection errors
        }
      }
    }, 10);
  };

  const handleSelectSuggestion = (
    idx: number,
    suggestion: { name: string; brand: string; unit: string; rate: number }
  ) => {
    const nextRowState = { ...dailyItems[idx] };
    nextRowState.name = suggestion.name;
    if (!nextRowState.brand && suggestion.brand) nextRowState.brand = suggestion.brand;
    if (suggestion.unit) nextRowState.unit = suggestion.unit;
    if ((!nextRowState.rate || Number(nextRowState.rate) === 0) && suggestion.rate > 0) {
      nextRowState.rate = suggestion.rate;
    }
    if (!nextRowState.qty) nextRowState.qty = 1;
    const q = parseFloat(nextRowState.qty as any) || 0;
    const r = parseFloat(nextRowState.rate as any) || 0;
    nextRowState.amount = q * r;

    setDailyItems((prev) => {
      const updated = [...prev];
      updated[idx] = nextRowState;
      return updated;
    });
    autoSaveDailyRow(nextRowState, activeOtherCategory);
    setFocusedDailyRowIdx(null);
    setHighlightedSuggestionIdx(0);
  };

  const renderSuggestionDropdown = (
    rowIdx: number,
    matchingSuggestions: ProductSuggestionItem[]
  ) => {
    if (matchingSuggestions.length === 0) return null;
    return (
      <div
        data-testid={`product-suggestions-dropdown-${rowIdx}`}
        className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-xl border border-slate-200 shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100"
      >
        <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 sticky top-0">
          <span>Saved &amp; Suggested Products ({matchingSuggestions.length})</span>
          <span className="font-normal normal-case text-slate-400">↑↓ Navigate · Enter to pick</span>
        </div>
        {matchingSuggestions.map((s, sIdx) => {
          const isHighlighted = sIdx === highlightedSuggestionIdx;
          return (
            <div
              key={`${s.name}-${s.source}`}
              className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                isHighlighted ? "bg-blue-50" : "hover:bg-blue-50/70"
              }`}
            >
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(rowIdx, s);
                }}
                onMouseEnter={() => setHighlightedSuggestionIdx(sIdx)}
                className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
              >
                <span className="font-semibold text-slate-900 truncate">
                  {s.name}
                  {s.brand ? <span className="text-slate-400 font-normal"> ({s.brand})</span> : null}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {s.source === "saved" && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700">
                      Saved
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-blue-700">
                    {s.rate > 0 ? `₹${s.rate}/${s.unit}` : s.unit}
                  </span>
                </div>
              </button>
              {s.savedId && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDeleteSavedProductSuggestion(s.savedId!);
                  }}
                  className="p-1 text-slate-300 hover:text-rose-600 rounded hover:bg-rose-50 shrink-0"
                  title="Remove saved product name"
                  aria-label={`Remove saved product ${s.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const handleDailyItemChange = (index: number, field: string, value: any) => {
    const updated = [...dailyItems];
    (updated[index] as any)[field] = value;
    if (field === "name") {
      setHighlightedSuggestionIdx(0);
      const match = smartItemSuggestions.find(
        (h) => h.name.toLowerCase() === String(value).trim().toLowerCase()
      );
      if (match) {
        if (!updated[index].brand && match.brand) {
          updated[index].brand = match.brand;
        }
        if ((!updated[index].rate || updated[index].rate === "0") && match.rate > 0) {
          updated[index].rate = match.rate as any;
          if (match.unit) updated[index].unit = match.unit;
          if (!updated[index].qty) updated[index].qty = "1" as any;
          const q = parseFloat(updated[index].qty as any) || 1;
          updated[index].amount = q * match.rate;
        }
      }
    }
    if (field === "qty" || field === "rate") {
      const q = parseFloat(updated[index].qty as any) || 0;
      const r = parseFloat(updated[index].rate as any) || 0;
      updated[index].amount = q * r;
    }
    setDailyItems(updated);
    if (field === "unit" && String(updated[index].name || "").trim().length >= 2) {
      autoSaveDailyRow(updated[index], activeOtherCategory);
    }
  };

  const handleRemoveDailyItem = (index: number) => {
    if (dailyItems.length > 1) {
      setDailyItems(dailyItems.filter((_, i) => i !== index));
    }
  };

  const handleResetForm = () => {
    setSelectedCustomerId("");
    setCustomerSearch("");
    setIsDropdownOpen(false);
    setSelectedInfluencerId("");
    setInfluencerSearch("");
    setIsInfluencerDropdownOpen(false);
    setEditingBill(null);
    setIsUpdateSuccess(false);
    const activeB = cementBrands.filter(b => b.isActive);
    setCementItems([{
      id: "c-1",
      brand: activeB[0]?.name || "LNT",
      bags: "",
      rate: activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "",
      amount: 0
    }]);
    const activeS = rodSizes.filter(s => s.isActive);
    setRodItems([{
      id: "r-1",
      size: activeS[0]?.size || "10mm",
      brand: "",
      unit: "KG",
      kg: "",
      rate: activeS[0]?.defaultRate ? String(activeS[0].defaultRate) : "",
      amount: 0
    }]);
    setDailyItemsByCategory(createInitialDailyItemsByCategory());
    setActiveDailyRowIdx(0);
    setFocusedDailyRowIdx(null);
    setSaveSyncStatus(null);
    setLabourLoadingQty("");
    setLabourLoadingRate("");
    setLabourUnloadingQty("");
    setLabourUnloadingRate("");
    setLabourExtraLoadQty("");
    setLabourExtraLoadRate("");
    setLabourStaffStockQty("");
    setLabourStaffStockRate("");
    setTransportCost("");
    setDynamicDiscounts([]);
    setEnableRoundOff(true);
    setNotes("");
    setSuccessBill(null);
    router.replace("/sales/new");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingBill) return;
    if (!selectedCustomerId) {
      alert("Please select a customer / party name from the dropdown list.");
      return;
    }
    const cust = customers.find(c => c.id === selectedCustomerId);
    if (!cust) return;

    if (categoriesSubtotal <= 0) {
      alert("Invoice subtotal must be greater than zero. Please enter valid quantity and rate.");
      return;
    }

    const existingBills = getBills().filter(b => b.bill_category === category);
    const billNumber = generateBillNumber(
      category,
      existingBills.length,
      existingBills.map((b) => b.bill_number)
    );

    let items: BillItem[] = [];
    let cement_details = undefined;
    let rod_details = undefined;
    let daily_details = undefined;

    const validCementItems = cementItems.filter(
      (it) => (parseFloat(it.bags) || 0) > 0 || (it.amount || 0) > 0
    );
    const validRodItems = rodItems.filter(
      (it) => (parseFloat(it.kg) || 0) > 0 || (it.amount || 0) > 0
    );
    const validOtherByCat: Array<{ catId: OtherBillCategory; rows: DailyItemInput[] }> = [];
    for (const catKey of OTHER_BILL_CATEGORIES) {
      const validRows = (dailyItemsByCategory[catKey] || []).filter(
        (it) => it.name.trim() || (it.amount || 0) > 0
      );
      if (validRows.length > 0) {
        validOtherByCat.push({ catId: catKey, rows: validRows });
      }
    }

    if (
      validCementItems.length === 0 &&
      validRodItems.length === 0 &&
      validOtherByCat.length === 0 &&
      labourVal <= 0 &&
      staffStockTotal <= 0 &&
      transportVal <= 0
    ) {
      alert("Please enter quantity and rate for at least one bill item.");
      return;
    }

    const tsBase = Date.now();
    let itemSeq = 0;

    if (validCementItems.length > 0) {
      for (const it of validCementItems) {
        itemSeq += 1;
        const bags = parseFloat(it.bags) || 0;
        const rate = parseFloat(it.rate) || 0;
        const amt = round2(bags * rate);
        items.push({
          id: `item-${tsBase}-${itemSeq}`,
          bill_id: "",
          item_name: `${it.brand} Cement`,
          brand: it.brand,
          item_category: "cement",
          quantity: bags,
          unit: "BAGS",
          unit_price: rate,
          total_amount: amt,
        });
      }

      const totalBags = validCementItems.reduce((acc, it) => acc + (parseFloat(it.bags) || 0), 0);
      const totalAmt = round2(validCementItems.reduce((acc, it) => acc + (it.amount || 0), 0));
      const avgRate = totalBags > 0 ? Number((totalAmt / totalBags).toFixed(2)) : 0;

      cement_details = {
        cement_type:
          validCementItems.length === 1
            ? validCementItems[0].brand
            : validCementItems.map((it) => `${it.brand} (${it.bags})`).join(", "),
        qty_bags: totalBags,
        unit_rate: avgRate,
        amount: totalAmt,
        legacy_paid_flag: "NO" as const,
      };
    }

    if (validRodItems.length > 0) {
      for (const it of validRodItems) {
        itemSeq += 1;
        const kg = parseFloat(it.kg) || 0;
        const rate = parseFloat(it.rate) || 0;
        const amt = round2(kg * rate);
        items.push({
          id: `item-${tsBase}-${itemSeq}`,
          bill_id: "",
          item_name: `TMT Steel Rod ${it.size}`,
          brand: (it.brand || "").trim() || undefined,
          item_category: "rod",
          quantity: kg,
          unit: it.unit,
          unit_price: rate,
          total_amount: amt,
        });
      }

      const totalKg = validRodItems.reduce((acc, it) => acc + (parseFloat(it.kg) || 0), 0);
      const totalAmt = round2(validRodItems.reduce((acc, it) => acc + (it.amount || 0), 0));
      const avgRate = totalKg > 0 ? Number((totalAmt / totalKg).toFixed(2)) : 0;

      rod_details = {
        rod_size:
          validRodItems.length === 1
            ? validRodItems[0].size
            : validRodItems
                .map((it) => `${it.size} (${it.kg}${it.unit === "PCS" ? "pcs" : "kg"})`)
                .join(", "),
        qty_kg: totalKg,
        rate_per_kg: avgRate,
        amount: totalAmt,
      };
    }

    if (validOtherByCat.length > 0) {
      let otherTotalAmt = 0;
      for (const group of validOtherByCat) {
        for (const it of group.rows) {
          itemSeq += 1;
          const lineAmt = round2(Number(it.amount) || 0);
          otherTotalAmt = round2(otherTotalAmt + lineAmt);
          items.push({
            id: `item-${tsBase}-${itemSeq}`,
            bill_id: "",
            item_name: it.name || `${getCategoryConfig(group.catId).shortLabel} Item`,
            brand: (it.brand || "").trim() || undefined,
            item_category: group.catId,
            quantity: parseFloat(it.qty as any) || 1,
            unit: it.unit || "Pcs",
            unit_price: parseFloat(it.rate as any) || 0,
            total_amount: lineAmt,
          });
        }
      }
      daily_details = {
        item_type: category.toUpperCase(),
        amount: otherTotalAmt,
      };
    }

    // Add Structured Labour & Staff/Stock Charges items if entered (hide ₹0 entries)
    if (loadingTotal > 0) {
      items.push({
        id: `item-${tsBase}-labour-loading`,
        bill_id: "",
        item_name: "Labour Loading",
        item_category: category,
        quantity: loadingQtyNum,
        unit: "SERVICE",
        unit_price: loadingRateNum,
        total_amount: loadingTotal,
      });
    }
    if (unloadingTotal > 0) {
      items.push({
        id: `item-${tsBase}-labour-unloading`,
        bill_id: "",
        item_name: "Labour Unloading",
        item_category: category,
        quantity: unloadingQtyNum,
        unit: "SERVICE",
        unit_price: unloadingRateNum,
        total_amount: unloadingTotal,
      });
    }
    if (extraLoadTotal > 0) {
      items.push({
        id: `item-${tsBase}-labour-extra`,
        bill_id: "",
        item_name: "Labour Extra Load",
        item_category: category,
        quantity: extraLoadQtyNum,
        unit: "SERVICE",
        unit_price: extraLoadRateNum,
        total_amount: extraLoadTotal,
      });
    }
    if (staffStockTotal > 0) {
      items.push({
        id: `item-${tsBase}-staff-stock`,
        bill_id: "",
        item_name: "Staff & Stock Charges",
        item_category: category,
        quantity: staffStockQtyNum,
        unit: "SERVICE",
        unit_price: staffStockRateNum,
        total_amount: staffStockTotal,
      });
    }

    const labour_details =
      labourVal > 0 || staffStockTotal > 0
        ? {
            loading: loadingTotal > 0 ? { qty: loadingQtyNum, rate: loadingRateNum, total: loadingTotal } : undefined,
            unloading: unloadingTotal > 0 ? { qty: unloadingQtyNum, rate: unloadingRateNum, total: unloadingTotal } : undefined,
            extra_load: extraLoadTotal > 0 ? { qty: extraLoadQtyNum, rate: extraLoadRateNum, total: extraLoadTotal } : undefined,
            staff_stock: staffStockTotal > 0 ? { qty: staffStockQtyNum, rate: staffStockRateNum, total: staffStockTotal } : undefined,
            total_labour: labourVal,
          }
        : undefined;

    // Add Transport Charges item if entered
    if (transportVal > 0) {
      items.push({
        id: `item-${tsBase}-transport`,
        bill_id: "",
        item_name: "Transport Charge",
        item_category: category,
        quantity: 1,
        unit: "SERVICE",
        unit_price: transportVal,
        total_amount: transportVal
      });
    }

    // Auto-save entered product names & pricing metadata across all categories for future instant suggestions
    const productsToAutoSave = validOtherByCat.flatMap((group) =>
      group.rows.map((row) => ({
        name: row.name,
        category: group.catId,
        brand: row.brand,
        unit: row.unit,
        rate: parseFloat(row.rate as any) || 0,
        incrementUsage: true,
      }))
    );
    if (productsToAutoSave.length > 0) {
      upsertSavedProductsBatch(productsToAutoSave);
      setSavedProducts(getSavedProducts());
    }

    if (editingBill) {
      const session = getClientSession();
      const actor = session?.user?.fullName || session?.user?.username || "System User";
      setIsSavingBill(true);
      try {
        const res = updateBill(
          editingBill.id,
          {
            bill_category: category,
            bill_date: billDate,
            customer_id: cust.id,
            customer_name: cust.name,
            subtotal: goodsSubtotal,
            categories_subtotal: categoriesSubtotal,
            labour_amount: labourVal,
            staff_stock_amount: staffStockTotal,
            labour_details,
            transport_amount: transportVal,
            discount_amount: totalDynamicDiscount,
            dynamic_discounts_json: billTotals.dynamic_discounts_json,
            total_dynamic_discount: totalDynamicDiscount,
            grand_total_before_round_off: grandTotalBeforeRoundOff,
            round_off_amount: roundOffAmount,
            final_invoice_total: currentTotal,
            tax_amount: editingBill.tax_amount || 0,
            total_amount: currentTotal,
            notes: notes.trim(),
            is_imported: editingBill.is_imported ?? false,
            influencer_id: selectedInfluencer?.id || undefined,
            influencer_sss_id: selectedInfluencer?.sss_id || undefined,
            influencer_name: selectedInfluencer?.name || undefined,
            attributed_amount: selectedInfluencer ? currentTotal : undefined,
            items,
            cement_details,
            rod_details,
            daily_details
          },
          actor
        );
        if (!res.success || !res.bill) {
          alert(res.error || "Failed to update invoice.");
          return;
        }
        await flushPendingErpSync();
        setSaveSyncStatus(getErpSyncStatus());
        setIsUpdateSuccess(true);
        setSuccessBill(res.bill);
      } finally {
        setIsSavingBill(false);
      }
      return;
    }

    const billDateCheck = validateTransactionDate(billDate, { label: "Bill Date" });
    if (!billDateCheck.ok) {
      alert(billDateCheck.error);
      return;
    }

    setIsSavingBill(true);
    try {
      const created = createBill({
        bill_number: billNumber,
        bill_category: category,
        bill_date: billDateCheck.ymd,
        customer_id: cust.id,
        customer_name: cust.name,
        subtotal: goodsSubtotal,
        categories_subtotal: categoriesSubtotal,
        labour_amount: labourVal,
        staff_stock_amount: staffStockTotal,
        labour_details,
        transport_amount: transportVal,
        discount_amount: totalDynamicDiscount,
        dynamic_discounts_json: billTotals.dynamic_discounts_json,
        total_dynamic_discount: totalDynamicDiscount,
        grand_total_before_round_off: grandTotalBeforeRoundOff,
        round_off_amount: roundOffAmount,
        final_invoice_total: currentTotal,
        tax_amount: 0,
        total_amount: currentTotal,
        payment_status: "unpaid",
        status: "posted",
        notes: notes.trim(),
        is_imported: false,
        influencer_id: selectedInfluencer?.id || undefined,
        influencer_sss_id: selectedInfluencer?.sss_id || undefined,
        influencer_name: selectedInfluencer?.name || undefined,
        attributed_amount: selectedInfluencer ? currentTotal : undefined,
        items,
        cement_details,
        rod_details,
        daily_details
      });

      await flushPendingErpSync();
      setSaveSyncStatus(getErpSyncStatus());
      setIsUpdateSuccess(false);
      setSuccessBill(created);
    } finally {
      setIsSavingBill(false);
    }
  };

  const handleRetrySaveSync = async () => {
    setIsRetryingSave(true);
    try {
      await flushPendingErpSync();
      setSaveSyncStatus(getErpSyncStatus());
    } finally {
      setIsRetryingSave(false);
    }
  };

  return (
    <div className="w-full mx-auto space-y-5 pb-24 md:pb-0">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/sales"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {editingBill ? `Edit Sales Bill #${editingBill.bill_number}` : "Create New Sales Bill"}
            </h1>
            <p className="text-xs text-slate-500">
              {editingBill
                ? "Modify invoice details — customer ledger and stock will reconcile automatically"
                : "Manual entry for customer invoice posting to financial ledger"}
            </p>
          </div>
        </div>
        {editingBill && !successBill && (
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold">
            Editing #{editingBill.bill_number}
          </span>
        )}
      </div>

      {successBill ? (
        <div className="bg-white rounded-2xl p-5 sm:p-8 border border-emerald-200 shadow-sm text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {saveSyncStatus?.state === "error" || saveSyncStatus?.state === "setup_required" ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Not Confirmed in Supabase — Retry Save Below</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Saved to Supabase Database</span>
                </span>
              )}
              <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${getCategoryConfig(successBill.bill_category).badgeClass}`}>
                {getCategoryConfig(successBill.bill_category).shortLabel}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Bill #{successBill.bill_number} {isUpdateSuccess ? "Updated" : "Created"} Successfully!
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
              Total amount of <strong className="text-slate-900">{formatCurrency(successBill.total_amount)}</strong> has been {isUpdateSuccess ? "reconciled for" : "billed to"}{" "}
              <strong className="text-slate-900">{successBill.customer_name}</strong> and updated in their customer ledger.
            </p>
          </div>

          {(saveSyncStatus?.state === "error" || saveSyncStatus?.state === "setup_required") && (
            <div className="max-w-xl mx-auto p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
              <div>
                <div className="font-bold">Database Save Needs Attention</div>
                <div className="text-[11px] text-rose-700 mt-0.5">
                  {saveSyncStatus.error || "Could not confirm write to Supabase erp_sync_records table."}
                </div>
              </div>
              <button
                type="button"
                onClick={handleRetrySaveSync}
                disabled={isRetryingSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSave ? "animate-spin" : ""}`} />
                <span>{isRetryingSave ? "Retrying..." : "Retry Save to Supabase"}</span>
              </button>
            </div>
          )}

          {(() => {
            const goodsList = successBill.items.filter(
              (it) =>
                it.unit !== "SERVICE" &&
                !(it.item_name || "").toLowerCase().includes("labour") &&
                !(it.item_name || "").toLowerCase().includes("staff & stock") &&
                !(it.item_name || "").toLowerCase().includes("transport")
            );
            const shownItems = goodsList.length > 0 ? goodsList : successBill.items;
            const generatedAtDisplay = formatGeneratedTimestamp(successBill.created_at);
            const successAppliedDiscounts = parseDynamicDiscountsJson(
              successBill.dynamic_discounts_json
            );
            const successCategoriesSubtotal =
              successBill.categories_subtotal ??
              round2(
                (successBill.subtotal || 0) +
                  (successBill.labour_amount || 0) +
                  (successBill.staff_stock_amount || 0) +
                  (successBill.transport_amount || 0)
              );
            const successDiscount =
              successBill.total_dynamic_discount ?? successBill.discount_amount ?? 0;
            const successBeforeRoundOff =
              successBill.grand_total_before_round_off ??
              Math.max(0, round2(successCategoriesSubtotal - successDiscount));
            const successRoundOff = successBill.round_off_amount ?? 0;
            const successFinalTotal =
              successBill.final_invoice_total ?? successBill.total_amount;
            return (
              <div className="max-w-xl mx-auto rounded-xl bg-slate-50 border border-slate-200 text-xs text-left overflow-hidden">
                {/* Bill Metadata Header: Customer, Bill No, Bill Date & Generated On */}
                <div className="px-4 py-3 bg-white border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="min-w-0 col-span-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Customer / Party
                    </div>
                    <div className="font-bold text-slate-900 truncate mt-0.5">
                      {successBill.customer_name}
                    </div>
                    {successBill.influencer_name && (
                      <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                        Recommended by: {successBill.influencer_name}
                        {successBill.influencer_sss_id ? ` (${successBill.influencer_sss_id})` : ""}
                      </div>
                    )}
                    <div className="text-[11px] font-mono font-bold text-blue-700 mt-0.5">
                      Bill #{successBill.bill_number}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Bill Date
                    </div>
                    <div className="font-bold text-slate-900 inline-flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>{formatDate(successBill.bill_date)}</span>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Generated On
                    </div>
                    <div className="font-semibold text-slate-700 inline-flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{generatedAtDisplay || formatDate(successBill.bill_date)}</span>
                    </div>
                  </div>
                </div>

                {/* Items Header */}
                <div className="px-4 py-2 font-bold text-slate-600 text-[11px] uppercase tracking-wider flex items-center justify-between border-b border-slate-200 bg-slate-100/70">
                  <span>Billed Items ({shownItems.length})</span>
                  <span>Amount</span>
                </div>

                {/* Aligned Item Rows */}
                <div className="divide-y divide-slate-200/80 px-4">
                  {shownItems.map((it, idx) => {
                    const showBrand =
                      Boolean(it.brand) &&
                      !it.item_name.toLowerCase().startsWith((it.brand || "").toLowerCase());
                    return (
                      <div key={idx} className="py-2.5 flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-semibold text-slate-900 leading-snug break-words">
                            {it.item_name}
                            {showBrand ? (
                              <span className="text-blue-700 font-semibold"> ({it.brand})</span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium">
                            {it.quantity} {it.unit} &times; {formatCurrency(it.unit_price)}
                          </div>
                        </div>
                        <div className="font-bold text-slate-900 font-mono tabular-nums text-right shrink-0 pt-0.5">
                          {formatCurrency(it.total_amount)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Aligned Subtotal, Charges & Grand Total Footer */}
                <div className="px-4 py-3 bg-white border-t border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Goods Subtotal</span>
                    <span className="font-semibold text-slate-800 font-mono tabular-nums">
                      {formatCurrency(successBill.subtotal)}
                    </span>
                  </div>
                  {successBill.labour_details ? (
                    <>
                      {successBill.labour_details.loading?.total ? (
                        <div className="flex items-center justify-between text-slate-600">
                          <span>
                            Loading ({successBill.labour_details.loading.qty} &times; ₹{successBill.labour_details.loading.rate})
                          </span>
                          <span className="font-semibold text-slate-800 font-mono tabular-nums">
                            +{formatCurrency(successBill.labour_details.loading.total)}
                          </span>
                        </div>
                      ) : null}
                      {successBill.labour_details.unloading?.total ? (
                        <div className="flex items-center justify-between text-slate-600">
                          <span>
                            Unloading ({successBill.labour_details.unloading.qty} &times; ₹{successBill.labour_details.unloading.rate})
                          </span>
                          <span className="font-semibold text-slate-800 font-mono tabular-nums">
                            +{formatCurrency(successBill.labour_details.unloading.total)}
                          </span>
                        </div>
                      ) : null}
                      {successBill.labour_details.extra_load?.total ? (
                        <div className="flex items-center justify-between text-slate-600">
                          <span>
                            Extra Load ({successBill.labour_details.extra_load.qty} &times; ₹{successBill.labour_details.extra_load.rate})
                          </span>
                          <span className="font-semibold text-slate-800 font-mono tabular-nums">
                            +{formatCurrency(successBill.labour_details.extra_load.total)}
                          </span>
                        </div>
                      ) : null}
                      {successBill.labour_details.staff_stock?.total ? (
                        <div className="flex items-center justify-between text-slate-600">
                          <span>
                            Staff &amp; Stock ({successBill.labour_details.staff_stock.qty} &times; ₹{successBill.labour_details.staff_stock.rate})
                          </span>
                          <span className="font-semibold text-slate-800 font-mono tabular-nums">
                            +{formatCurrency(successBill.labour_details.staff_stock.total)}
                          </span>
                        </div>
                      ) : null}
                    </>
                  ) : successBill.labour_amount ? (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Labour Charge</span>
                      <span className="font-semibold text-slate-800 font-mono tabular-nums">
                        +{formatCurrency(successBill.labour_amount)}
                      </span>
                    </div>
                  ) : null}
                  {successBill.transport_amount ? (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Transport Charge</span>
                      <span className="font-semibold text-slate-800 font-mono tabular-nums">
                        +{formatCurrency(successBill.transport_amount)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between text-slate-700 font-semibold pt-1.5 border-t border-slate-100">
                    <span>Sum of All 9 Categories</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(successCategoriesSubtotal)}
                    </span>
                  </div>
                  {successAppliedDiscounts.length > 0 ? (
                    successAppliedDiscounts.map((disc) => (
                      <div key={disc.id} className="flex items-center justify-between text-emerald-700 text-[11px]">
                        <span>
                          {disc.label} ({disc.type === "percent" ? `${disc.value}%` : disc.type === "target" ? `Target ${formatCurrency(disc.value)}` : "Flat"} · Left {formatCurrency(disc.remaining_after)})
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          -{formatCurrency(disc.applied_amount)}
                        </span>
                      </div>
                    ))
                  ) : successDiscount > 0 ? (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span>Dynamic Discount</span>
                      <span className="font-mono font-semibold tabular-nums">
                        -{formatCurrency(successDiscount)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between text-slate-700 font-semibold">
                    <span>Grand Total (Before Round Off)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(successBeforeRoundOff)}
                    </span>
                  </div>
                  {successRoundOff !== 0 && (
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Round Off Amount</span>
                      <span className="font-mono tabular-nums">
                        {successRoundOff > 0 ? "+" : ""}
                        {formatCurrency(successRoundOff)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-sm font-black text-slate-900">
                    <span>Final Payable Total</span>
                    <span className="font-mono tabular-nums text-emerald-700">
                      {formatCurrency(successFinalTotal)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
          <div className="pt-2 flex flex-wrap justify-center gap-2.5 sm:gap-3">
            <Link
              href={`/sales?bill=${encodeURIComponent(successBill.bill_number)}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>View / Print Invoice</span>
            </Link>
            <button
              type="button"
              onClick={() => populateFormForEdit(successBill, getCustomers(), cementBrands, rodSizes)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-amber-200 bg-amber-50 hover:bg-amber-100 rounded-lg text-xs font-bold text-amber-800 transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit This Bill</span>
            </button>
            <button
              type="button"
              onClick={handleResetForm}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Create Another Bill
            </button>
            <Link
              href="/sales"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm"
            >
              View Sales Register
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Main Billing Form (Full Width) */}
          <div className="w-full space-y-4">
            {/* Compact Horizontal Category Pill Tabs */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider px-0.5">
                Select Product Category
              </label>
              <div className="flex overflow-x-auto md:flex-wrap items-center gap-2 pb-1 whitespace-nowrap">
                {BILL_CATEGORIES.map((c) => {
                  const Icon = CATEGORY_ICONS[c.id] || Layers;
                  const isActive = category === c.id;
                  const catAmt = categoryTotalsMap[c.id] || 0;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => setCategory(c.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                        isActive
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : catAmt > 0
                          ? "bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? "text-white" : catAmt > 0 ? "text-emerald-600" : "text-slate-500"}`} />
                      <span>{c.label}</span>
                      {catAmt > 0 && (
                        <span
                          className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-extrabold ${
                            isActive
                              ? "bg-white/20 text-white"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {formatCurrency(catAmt)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Billing Header Card: 12-col CSS Grid (Bill Date col-span-2 | Customer col-span-6 | Influencer col-span-4) */}
            <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xs p-4 sm:px-5 sm:py-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                {/* Column 1: Bill Date */}
                <div className="lg:col-span-2 min-w-0 space-y-1.5">
                  <div className="min-h-[26px] flex items-center whitespace-nowrap">
                    <label htmlFor="bill-date-input" className="block text-xs font-bold text-slate-700 truncate">
                      Bill Date <span className="text-rose-500">*</span>
                    </label>
                  </div>
                  <input
                    id="bill-date-input"
                    type="date"
                    required
                    max={getTodayDateString()}
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full h-10 px-2.5 text-xs rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                {/* Column 2: Customer / Party Name */}
                <div className="lg:col-span-6 min-w-0 space-y-1.5 relative" ref={dropdownRef}>
                  <div className="min-h-[26px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:whitespace-nowrap">
                    <label className="block text-xs font-bold text-slate-700 truncate">
                      Customer / Party Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleSelectUnknownCustomer}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold whitespace-nowrap transition-colors"
                        title="Select Walk-in / Cash Counter Retail Party"
                      >
                        <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                        <span>Retail (UNKNOWN)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAddCustomerModal(customerSearch)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F7FB] hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 text-xs font-bold whitespace-nowrap transition-colors"
                        title="Add a new customer with mobile, address & opening balance"
                      >
                        <Plus className="w-3 h-3 shrink-0" />
                        <span>New Party</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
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
                      placeholder="e.g. Sahu, Shree, Saroj, Ramesh, Gupta..."
                      className={`w-full h-10 pl-9 pr-9 text-xs rounded-lg border font-semibold bg-white transition-all focus:outline-none focus:ring-2 ${
                        selectedCustomerId
                          ? "border-emerald-400 ring-2 ring-emerald-500/20 text-slate-900"
                          : "border-slate-300 focus:border-blue-500 focus:ring-blue-500/20 text-slate-800"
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
                      <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    )}
                  </div>

                  {/* Autocomplete Dropdown Menu */}
                  {isDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-xl border border-slate-200 shadow-2xl max-h-64 overflow-y-auto divide-y divide-slate-100">
                      <div className="p-2 bg-slate-50 text-[11px] font-semibold text-slate-600 flex items-center justify-between border-b border-slate-200 sticky top-0">
                        <span>Matching Customers ({matchingCustomers.length})</span>
                        <span className="text-[10px] text-slate-400">Click any party to select</span>
                      </div>

                      {customerSearch.trim() && !customers.some(c => c.name.toLowerCase() === customerSearch.trim().toLowerCase()) && (
                        <div className="p-2.5 bg-blue-50/80 border-b border-blue-100 flex items-center justify-between gap-2">
                          <span className="text-xs text-blue-900 font-medium truncate">
                            Party not in list: <strong className="font-bold">&quot;{customerSearch.trim().toUpperCase()}&quot;</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCreateNewParty(customerSearch)}
                            className="shrink-0 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold shadow-xs transition-colors"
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
                              className={`w-full text-left p-2.5 hover:bg-blue-50/80 transition-colors flex items-center justify-between text-xs ${
                                selectedCustomerId === c.id ? "bg-blue-50 font-bold" : ""
                              }`}
                            >
                              <div>
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  <span className={isMatchPrefix ? "text-blue-700 underline underline-offset-2" : ""}>
                                    {c.name}
                                  </span>
                                  {c.is_unidentified && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600 font-normal">
                                      Retail Cash
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                                  {c.phone && <span>📞 {c.phone}</span>}
                                  {c.address && <span>• {c.address}</span>}
                                </div>
                              </div>
                              <div className="text-right shrink-0 ml-2">
                                <span className={`text-[11px] font-semibold ${c.current_balance > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                  Due: {formatCurrency(c.current_balance)}
                                </span>
                              </div>
                            </button>
                          );
                        })
                      ) : customerSearch.trim() ? (
                        <div className="p-4 text-center text-xs text-slate-500">
                          <p>No customer found matching &quot;<strong>{customerSearch}</strong>&quot;.</p>
                          <button
                            type="button"
                            onClick={() => handleCreateNewParty(customerSearch)}
                            className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Create &quot;{customerSearch.trim().toUpperCase()}&quot;</span>
                          </button>
                        </div>
                      ) : (
                        <div className="p-4 text-center text-xs text-slate-400">
                          <p className="font-semibold text-slate-600">No party accounts yet.</p>
                          <p className="mt-1 text-[11px]">Type customer name to create on the fly, or click &quot;Retail (UNKNOWN)&quot;.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Selected Confirmation Details Card */}
                  {selectedCustomer && (
                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <div className="truncate">
                          <span className="font-bold text-emerald-950">{selectedCustomer.name}</span>
                          <span className="text-[11px] text-emerald-700 ml-1.5">
                            ({selectedCustomer.phone || selectedCustomer.code || "Registered"})
                          </span>
                        </div>
                      </div>
                      <span className="font-bold text-emerald-800 text-[11px] shrink-0">
                        Due: {formatCurrency(selectedCustomer.current_balance)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Column 3: Influencer / Recommended By */}
                <div className="lg:col-span-4 min-w-0 space-y-1.5 relative" ref={influencerDropdownRef}>
                  <div className="min-h-[26px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:whitespace-nowrap">
                    <label
                      className="block text-[11px] xl:text-xs font-bold text-slate-700 truncate"
                      title="Influencer / Recommended By"
                    >
                      Influencer / Recommended By
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsInfluencerDropdownOpen(false);
                        setShowRegisterInfluencerModal(true);
                      }}
                      data-testid="billing-register-influencer-btn"
                      className="shrink-0 inline-flex items-center gap-1 px-2 xl:px-2.5 py-1 rounded-full bg-[#F4F7FB] hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 text-[11px] xl:text-xs font-bold whitespace-nowrap transition-colors"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>Register Influencer</span>
                    </button>
                  </div>

                  {/* Dropdown Trigger Field */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsInfluencerDropdownOpen((prev) => !prev)}
                      data-testid="billing-influencer-select-trigger"
                      className="w-full h-10 px-3 text-xs rounded-lg border border-slate-300 bg-white flex items-center justify-between gap-2 text-left transition-all focus:outline-none focus:ring-2 focus:border-blue-500 focus:ring-blue-500/20"
                    >
                      {selectedInfluencer ? (
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="font-semibold text-slate-900 truncate">
                            {selectedInfluencer.sss_id} - {selectedInfluencer.name}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                            <Check className="w-2.5 h-2.5" />
                            <span>Linked to Bill</span>
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 font-medium truncate">
                          Select influencer (optional)
                        </span>
                      )}
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    {isInfluencerDropdownOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
                        <div className="p-2 border-b border-slate-100 bg-slate-50">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              autoFocus
                              value={influencerSearch}
                              onChange={(e) => setInfluencerSearch(e.target.value)}
                              placeholder="Search influencer name, INF ID..."
                              className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>
                        </div>

                        <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                          {selectedInfluencerId && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInfluencerId("");
                                setInfluencerSearch("");
                                setIsInfluencerDropdownOpen(false);
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              Unlink Influencer (Direct / No Recommendation)
                            </button>
                          )}

                          {matchingInfluencers.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400 space-y-2">
                              <p>No registered influencers match.</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInfluencerDropdownOpen(false);
                                  setShowRegisterInfluencerModal(true);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Register Influencer ({nextInfluencerSssId})</span>
                              </button>
                            </div>
                          ) : (
                            matchingInfluencers.map((inf) => {
                              const isSel = selectedInfluencerId === inf.id;
                              return (
                                <button
                                  key={inf.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedInfluencerId(inf.id);
                                    setInfluencerSearch("");
                                    setIsInfluencerDropdownOpen(false);
                                  }}
                                  className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-blue-50/70 transition-colors text-xs ${
                                    isSel ? "bg-blue-50 font-bold" : ""
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">
                                      <span className="font-mono text-blue-700 mr-1.5">{inf.sss_id}</span>
                                      <span>- {inf.name}</span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">
                                      {inf.segment} · {inf.phone_1}
                                    </div>
                                  </div>
                                  {isSel && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Confirmation Bar (Only when an influencer is linked) */}
              {selectedInfluencer && (
                <div
                  data-testid="linked-influencer-banner"
                  className="mt-3 w-full rounded-xl bg-[#F4F7FB] border border-slate-200/80 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-700"
                >
                  <Info className="w-4 h-4 text-slate-600 shrink-0" />
                  <p className="leading-snug lg:truncate">
                    <strong className="font-bold text-slate-900">
                      Linked to Influencer: {selectedInfluencer.name} ({selectedInfluencer.sss_id})
                    </strong>{" "}
                    <span className="text-slate-600">
                      — Full bill amount tracked for recommendations
                    </span>
                  </p>
                </div>
              )}
            </div>

            {/* Active Item Entry Section — Compact Dense Table Layout */}
            {category === "cement" && (
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-2xs overflow-hidden">
                <div className="px-3.5 py-2 bg-emerald-50/60 border-b border-emerald-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                      Cement Specifications (Manual Entry)
                    </span>
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      {cementItems.length} {cementItems.length === 1 ? "Brand" : "Brands"}
                    </span>
                    <span className="hidden md:inline text-[11px] text-emerald-700/80">
                      · {getCategoryConfig("cement").desc} · Enter on Rate adds row
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      data-testid="create-bill-number-badge"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900 bg-white border border-emerald-200 px-2 py-0.5 rounded-lg shadow-2xs"
                    >
                      <span className="text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">Bill No:</span>
                      <span className="font-mono">{previewBillNumber}</span>
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowCementModal(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-2 py-0.5 rounded-lg transition-colors"
                        title="Admin: Edit, Add or Remove Cement Brands"
                      >
                        <Settings2 className="w-3 h-3" />
                        <span>Manage Brands</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Cement Stock Status Bar (Available Stock & Remaining After Sell) */}
                {cementStockSummaryByBrand.length > 0 && (
                  <div
                    data-testid="cement-sales-stock-bar"
                    className="px-3.5 py-1.5 bg-white border-b border-emerald-200/70 flex flex-wrap items-center justify-between gap-1.5"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Godown Stock Check
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cementStockSummaryByBrand.map((row) => (
                        <div key={row.key} className="inline-flex flex-wrap items-center gap-1.5">
                          <span
                            data-testid={`cement-avail-pill-${row.key}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                              row.available < 0
                                ? "bg-rose-50 border-rose-300 text-rose-700"
                                : row.available === 0
                                ? "bg-amber-50 border-amber-300 text-amber-800"
                                : "bg-emerald-50 border-emerald-300 text-emerald-800"
                            }`}
                          >
                            {row.available < 0 && <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />}
                            <span>
                              Available {row.brand} Stock: {row.available} Bags
                            </span>
                          </span>
                          <span
                            data-testid={`cement-remaining-pill-${row.key}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                              row.remaining < 0
                                ? "bg-rose-50 border-rose-300 text-rose-700"
                                : row.remaining === 0
                                ? "bg-amber-50 border-amber-300 text-amber-800"
                                : "bg-slate-100 border-slate-300 text-slate-800"
                            }`}
                          >
                            {row.remaining < 0 && <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />}
                            <span>
                              Remaining After Sell: {row.remaining} Bags
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!isMobile ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs table-fixed min-w-[540px]">
                      <thead className="bg-slate-50 text-slate-600 font-bold text-[11px] border-b border-slate-200">
                        <tr>
                          <th className="py-1.5 px-2.5 w-[5%] text-center whitespace-nowrap">#</th>
                          <th className="py-1.5 px-2.5 w-[35%] whitespace-nowrap">Cement Brand <span className="text-rose-500">*</span></th>
                          <th className="py-1.5 px-2.5 w-[20%] text-center whitespace-nowrap">Quantity (Bags) <span className="text-rose-500">*</span></th>
                          <th className="py-1.5 px-2.5 w-[22%] text-right whitespace-nowrap">Unit Rate / Bag (₹) <span className="text-rose-500">*</span></th>
                          <th className="py-1.5 px-2.5 w-[18%] text-right whitespace-nowrap">Item Total (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cementItems.map((item, index) => {
                          const brandStats = cementStockLookup[(item.brand || "").trim().toUpperCase()];
                          return (
                          <tr key={item.id} className="hover:bg-emerald-50/20">
                            <td className="py-1.5 px-2.5 text-center font-bold text-slate-500">{index + 1}</td>
                            <td className="py-1.5 px-2.5">
                              <select
                                ref={(el) => { cementFirstRefs.current[index] = el; }}
                                value={item.brand}
                                onChange={(e) => handleCementItemChange(index, "brand", e.target.value)}
                                className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                              >
                                {cementBrands
                                  .filter((b) => b.isActive || b.name === item.brand)
                                  .map((b) => (
                                    <option key={b.id} value={b.name}>
                                      {b.name}
                                    </option>
                                  ))}
                              </select>
                              {brandStats && cementStockSummaryByBrand.length > 1 && (
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold">
                                  <span className={brandStats.available < 0 ? "text-rose-600" : "text-emerald-700"}>
                                    Avail: {brandStats.available} Bags
                                  </span>
                                  <span className="text-slate-300">•</span>
                                  <span className={brandStats.remaining < 0 ? "text-rose-600 font-bold" : "text-slate-600"}>
                                    After Sell: {brandStats.remaining} Bags
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                required
                                placeholder="e.g. 50"
                                value={item.bags}
                                onChange={(e) => handleCementItemChange(index, "bags", e.target.value)}
                                className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <div className="relative">
                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">₹</span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  required
                                  placeholder="e.g. 340"
                                  value={item.rate}
                                  onChange={(e) => handleCementItemChange(index, "rate", e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      const nextIdx = cementItems.length;
                                      handleAddCementItem();
                                      setTimeout(() => cementFirstRefs.current[nextIdx]?.focus(), 20);
                                    }
                                  }}
                                  className="w-full h-8 pl-6 pr-2.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                              </div>
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono font-black text-emerald-950">
                              <div className="flex items-center justify-end gap-1.5">
                                <span>{formatCurrency(item.amount, false)}</span>
                                {cementItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveCementItem(index)}
                                    className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                    title="Remove item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 space-y-2.5">
                    {cementItems.map((item, index) => {
                      const brandStats = cementStockLookup[(item.brand || "").trim().toUpperCase()];
                      return (
                      <div key={item.id} className="rounded-xl border border-emerald-200/80 bg-emerald-50/20 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                            Item #{index + 1}
                          </span>
                          {cementItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCementItem(index)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-md hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Cement Brand <span className="text-rose-500">*</span>
                          </label>
                          <select
                            ref={(el) => { cementFirstRefs.current[index] = el; }}
                            value={item.brand}
                            onChange={(e) => handleCementItemChange(index, "brand", e.target.value)}
                            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                          >
                            {cementBrands
                              .filter((b) => b.isActive || b.name === item.brand)
                              .map((b) => (
                                <option key={b.id} value={b.name}>
                                  {b.name}
                                </option>
                              ))}
                          </select>
                          {brandStats && (
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold">
                              <span className={brandStats.available < 0 ? "text-rose-600" : "text-emerald-700"}>
                                Avail: {brandStats.available} Bags
                              </span>
                              <span className="text-slate-300">•</span>
                              <span className={brandStats.remaining < 0 ? "text-rose-600 font-bold" : "text-slate-600"}>
                                After Sell: {brandStats.remaining} Bags
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Qty (Bags) *</label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              placeholder="50"
                              value={item.bags}
                              onChange={(e) => handleCementItemChange(index, "bags", e.target.value)}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Unit Rate (₹) *</label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              required
                              placeholder="340"
                              value={item.rate}
                              onChange={(e) => handleCementItemChange(index, "rate", e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const nextIdx = cementItems.length;
                                  handleAddCementItem();
                                  setTimeout(() => cementFirstRefs.current[nextIdx]?.focus(), 20);
                                }
                              }}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Item Total (₹)</label>
                            <div className="w-full px-2 py-1.5 text-xs rounded-lg border border-emerald-200 bg-white text-right font-mono font-black text-emerald-950 truncate">
                              {formatCurrency(item.amount, false)}
                            </div>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}

                <div className="px-3.5 py-2 bg-emerald-50/40 border-t border-emerald-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = cementItems.length;
                      handleAddCementItem();
                      setTimeout(() => cementFirstRefs.current[nextIdx]?.focus(), 20);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors self-start"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Item</span>
                  </button>

                  <div className="h-8 text-right text-xs text-emerald-950 font-semibold bg-white px-2.5 rounded-lg border border-emerald-200 flex items-center justify-between sm:justify-end gap-2.5">
                    <span>Total: <strong className="font-black text-emerald-900">{totalCementBags} Bags</strong></span>
                    <span className="text-emerald-300">|</span>
                    <span>Subtotal: <strong className="font-black text-emerald-900">{formatCurrency(cementTotal)}</strong></span>
                  </div>
                </div>
              </div>
            )}

            {category === "rod" && (
              <div className="bg-white rounded-2xl border border-amber-200 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 bg-amber-50/60 border-b border-amber-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                        Rod / Steel Specifications (Manual Entry)
                      </span>
                      <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                        {rodItems.length} {rodItems.length === 1 ? "Size" : "Sizes"}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-700/80 mt-0.5">
                      {getCategoryConfig("rod").desc} · Press Enter on Rate to add next row
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      data-testid="create-bill-number-badge"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950 bg-white border border-amber-200 px-2.5 py-1 rounded-lg shadow-2xs"
                    >
                      <span className="text-[10px] uppercase tracking-wider text-amber-700 font-semibold">Bill No:</span>
                      <span className="font-mono">{previewBillNumber}</span>
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowRodModal(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition-colors"
                        title="Admin: Edit, Add or Remove Rod Sizes & Rates"
                      >
                        <Settings2 className="w-3 h-3" />
                        <span>Manage Sizes</span>
                      </button>
                    )}
                  </div>
                </div>

                {!isMobile ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs table-fixed min-w-[680px]">
                      <thead className="bg-slate-50 text-slate-600 font-bold text-[11px] border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 w-[4%] text-center whitespace-nowrap">#</th>
                          <th className="py-2.5 px-3 w-[15%] whitespace-nowrap">Rod Size <span className="text-rose-500">*</span></th>
                          <th className="py-2.5 px-3 w-[20%] whitespace-nowrap">Brand</th>
                          <th className="py-2.5 px-3 w-[12%] whitespace-nowrap">Unit <span className="text-rose-500">*</span></th>
                          <th className="py-2.5 px-3 w-[15%] text-center whitespace-nowrap">Quantity <span className="text-rose-500">*</span></th>
                          <th className="py-2.5 px-3 w-[17%] text-right whitespace-nowrap">Rate (₹) <span className="text-rose-500">*</span></th>
                          <th className="py-2.5 px-3 w-[17%] text-right whitespace-nowrap">Item Total (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rodItems.map((item, index) => (
                          <tr key={item.id} className="hover:bg-amber-50/20">
                            <td className="py-2 px-3 text-center font-bold text-slate-500">{index + 1}</td>
                            <td className="py-2 px-3">
                              <select
                                ref={(el) => { rodFirstRefs.current[index] = el; }}
                                value={item.size}
                                onChange={(e) => handleRodItemChange(index, "size", e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                              >
                                {rodSizes
                                  .filter((s) => s.isActive || s.size === item.size)
                                  .map((s) => (
                                    <option key={s.id} value={s.size}>
                                      {s.size}
                                    </option>
                                  ))}
                              </select>
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                placeholder="e.g. Tata Tiscon, Jindal"
                                value={item.brand}
                                onChange={(e) => handleRodItemChange(index, "brand", e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <select
                                value={item.unit}
                                onChange={(e) => handleRodItemChange(index, "unit", e.target.value)}
                                data-testid={`rod-unit-${index}`}
                                className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                              >
                                <option value="KG">Kg</option>
                                <option value="PCS">Pcs</option>
                              </select>
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                step="any"
                                min="0.001"
                                required
                                placeholder={item.unit === "PCS" ? "e.g. 15" : "e.g. 21"}
                                value={item.kg}
                                onChange={(e) => handleRodItemChange(index, "kg", e.target.value)}
                                data-testid={`rod-qty-${index}`}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <div className="relative">
                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">₹</span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  required
                                  placeholder="e.g. 120"
                                  value={item.rate}
                                  onChange={(e) => handleRodItemChange(index, "rate", e.target.value)}
                                  data-testid={`rod-rate-${index}`}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      const nextIdx = rodItems.length;
                                      handleAddRodItem();
                                      setTimeout(() => rodFirstRefs.current[nextIdx]?.focus(), 20);
                                    }
                                  }}
                                  className="w-full pl-6 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-black text-amber-950">
                              <div className="flex items-center justify-end gap-1.5">
                                <span>{formatCurrency(item.amount, false)}</span>
                                {rodItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveRodItem(index)}
                                    className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                    title="Remove item"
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
                    {rodItems.map((item, index) => (
                      <div key={item.id} className="rounded-xl border border-amber-200/80 bg-amber-50/20 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                            Item #{index + 1}
                          </span>
                          {rodItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRodItem(index)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-md hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Rod Size <span className="text-rose-500">*</span>
                            </label>
                            <select
                              ref={(el) => { rodFirstRefs.current[index] = el; }}
                              value={item.size}
                              onChange={(e) => handleRodItemChange(index, "size", e.target.value)}
                              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            >
                              {rodSizes
                                .filter((s) => s.isActive || s.size === item.size)
                                .map((s) => (
                                  <option key={s.id} value={s.size}>
                                    {s.size}
                                  </option>
                                ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Unit <span className="text-rose-500">*</span>
                            </label>
                            <select
                              value={item.unit}
                              onChange={(e) => handleRodItemChange(index, "unit", e.target.value)}
                              data-testid={`mobile-rod-unit-${index}`}
                              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            >
                              <option value="KG">Kg</option>
                              <option value="PCS">Pcs</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Brand</label>
                          <input
                            type="text"
                            placeholder="e.g. Tata Tiscon, Jindal"
                            value={item.brand}
                            onChange={(e) => handleRodItemChange(index, "brand", e.target.value)}
                            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                              Qty ({item.unit === "PCS" ? "Pcs" : "Kg"}) *
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              required
                              placeholder={item.unit === "PCS" ? "15" : "21"}
                              value={item.kg}
                              onChange={(e) => handleRodItemChange(index, "kg", e.target.value)}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                              Rate/{item.unit === "PCS" ? "Pc" : "Kg"} (₹) *
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              required
                              placeholder="120"
                              value={item.rate}
                              onChange={(e) => handleRodItemChange(index, "rate", e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const nextIdx = rodItems.length;
                                  handleAddRodItem();
                                  setTimeout(() => rodFirstRefs.current[nextIdx]?.focus(), 20);
                                }
                              }}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Item Total (₹)</label>
                            <div className="w-full px-2 py-1.5 text-xs rounded-lg border border-amber-200 bg-white text-right font-mono font-black text-amber-950 truncate">
                              {formatCurrency(item.amount, false)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="px-4 py-3 bg-amber-50/40 border-t border-amber-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = rodItems.length;
                      handleAddRodItem();
                      setTimeout(() => rodFirstRefs.current[nextIdx]?.focus(), 20);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition-colors self-start"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Another Item</span>
                  </button>

                  <div className="text-right text-xs text-amber-950 font-semibold bg-white px-3 py-1.5 rounded-lg border border-amber-200 flex items-center justify-between sm:justify-end gap-3">
                    <span>
                      Total:{" "}
                      <strong className="font-black text-amber-900">
                        {totalRodPcs > 0 && totalRodKg > 0
                          ? `${totalRodKg.toFixed(2)} Kg + ${totalRodPcs} Pcs`
                          : totalRodPcs > 0
                          ? `${totalRodPcs} Pcs`
                          : `${totalRodKg.toFixed(2)} Kg`}
                      </strong>
                    </span>
                    <span className="text-amber-300">|</span>
                    <span>Subtotal: <strong className="font-black text-amber-900">{formatCurrency(rodTotal)}</strong></span>
                  </div>
                </div>
              </div>
            )}

            {category !== "cement" && category !== "rod" && (
              <div className="bg-white rounded-2xl border border-blue-200 shadow-2xs overflow-visible">
                <div className="px-4 py-3 bg-blue-50/50 border-b border-blue-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-t-2xl">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                        {getCategoryConfig(category).label} Specifications (Manual Entry)
                      </span>
                      <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                        {dailyItems.length} {dailyItems.length === 1 ? "Item" : "Items"}
                      </span>
                    </div>
                    <p className="text-[11px] text-blue-700/80 mt-0.5">
                      {getCategoryConfig(category).desc} · Type any size like 1&quot; × 1/2&quot; or 3/4&quot; freely · Press Enter on Unit Rate to add next row
                    </p>
                  </div>
                  <span
                    data-testid="create-bill-number-badge"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-950 bg-white border border-blue-200 px-2.5 py-1 rounded-lg shadow-2xs self-start sm:self-auto"
                  >
                    <span className="text-[10px] uppercase tracking-wider text-blue-600 font-semibold">Bill No:</span>
                    <span className="font-mono">{previewBillNumber}</span>
                  </span>
                </div>

                {/* Quick Size / Fraction Insert Bar for Plumbing, Electrical & Hardware descriptions */}
                <div className="px-3 sm:px-4 py-2 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mr-1">
                    Quick Size / Symbol (Row #{Math.min(activeDailyRowIdx + 1, dailyItems.length)}):
                  </span>
                  {QUICK_SIZE_CHIPS.map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertQuickToken(tok)}
                      className="px-2 py-0.5 rounded-md bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 font-mono font-bold text-slate-800 hover:text-blue-700 transition-colors shadow-2xs"
                      title={`Insert ${tok} into active product description`}
                    >
                      {tok}
                    </button>
                  ))}
                </div>

                {!isMobile ? (
                  <div className="w-full text-xs">
                    {/* CSS Grid Header — identical column tracks as body rows */}
                    <div className="grid grid-cols-[20px_minmax(0,2.7fr)_minmax(72px,0.9fr)_minmax(68px,0.7fr)_minmax(66px,0.7fr)_minmax(86px,0.85fr)_minmax(84px,0.9fr)] items-center gap-2 px-3 py-2.5 bg-slate-50 text-slate-600 font-bold text-[11px] border-b border-slate-200">
                      <div className="text-center whitespace-nowrap">#</div>
                      <div className="whitespace-nowrap truncate">
                        Product Name / Description <span className="text-rose-500">*</span>
                      </div>
                      <div className="whitespace-nowrap">Brand</div>
                      <div className="text-center whitespace-nowrap">Unit</div>
                      <div className="text-center whitespace-nowrap">
                        Quantity <span className="text-rose-500">*</span>
                      </div>
                      <div className="text-right whitespace-nowrap">
                        Unit Rate (₹) <span className="text-rose-500">*</span>
                      </div>
                      <div className="text-right whitespace-nowrap">Item Total (₹)</div>
                    </div>

                    {/* CSS Grid Body Rows */}
                    <div className="divide-y divide-slate-100">
                      {dailyItems.map((item, idx) => {
                        const matchingSuggestions = getMatchingRowSuggestions(idx, item.name);
                        return (
                        <div
                          key={idx}
                          className="grid grid-cols-[20px_minmax(0,2.7fr)_minmax(72px,0.9fr)_minmax(68px,0.7fr)_minmax(66px,0.7fr)_minmax(86px,0.85fr)_minmax(84px,0.9fr)] items-center gap-2 px-3 py-2 hover:bg-blue-50/20 transition-colors"
                        >
                          <div className="text-center font-bold text-slate-500 tabular-nums">
                            {idx + 1}
                          </div>

                          <div className="min-w-0 relative">
                            <input
                              ref={(el) => { dailyFirstRefs.current[idx] = el; }}
                              type="text"
                              required
                              autoComplete="off"
                              placeholder='e.g. 1" × 1/2" CPVC Tee or 3/4" Pipe'
                              value={item.name}
                              onFocus={() => {
                                setActiveDailyRowIdx(idx);
                                setFocusedDailyRowIdx(idx);
                                setHighlightedSuggestionIdx(0);
                              }}
                              onBlur={() => {
                                autoSaveDailyRow(item, activeOtherCategory);
                                setTimeout(() => {
                                  setFocusedDailyRowIdx((prev) => (prev === idx ? null : prev));
                                }, 150);
                              }}
                              onChange={(e) => {
                                setActiveDailyRowIdx(idx);
                                setFocusedDailyRowIdx(idx);
                                handleDailyItemChange(idx, "name", e.target.value);
                              }}
                              onKeyDown={(e) => {
                                if (matchingSuggestions.length === 0) return;
                                if (e.key === "ArrowDown") {
                                  e.preventDefault();
                                  setHighlightedSuggestionIdx((prev) => (prev + 1) % matchingSuggestions.length);
                                } else if (e.key === "ArrowUp") {
                                  e.preventDefault();
                                  setHighlightedSuggestionIdx(
                                    (prev) => (prev - 1 + matchingSuggestions.length) % matchingSuggestions.length
                                  );
                                } else if (e.key === "Enter") {
                                  const picked = matchingSuggestions[highlightedSuggestionIdx];
                                  if (picked) {
                                    e.preventDefault();
                                    handleSelectSuggestion(idx, picked);
                                  }
                                } else if (e.key === "Escape") {
                                  setFocusedDailyRowIdx(null);
                                }
                              }}
                              className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                            {renderSuggestionDropdown(idx, matchingSuggestions)}
                          </div>

                          <div className="min-w-0">
                            <input
                              type="text"
                              placeholder="Brand"
                              value={item.brand || ""}
                              onFocus={() => setActiveDailyRowIdx(idx)}
                              onBlur={() => autoSaveDailyRow(item, activeOtherCategory)}
                              onChange={(e) => handleDailyItemChange(idx, "brand", e.target.value)}
                              className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>

                          <div className="min-w-0">
                            <select
                              value={item.unit || "Pcs"}
                              aria-label={`Unit for row ${idx + 1}`}
                              onChange={(e) => handleDailyItemChange(idx, "unit", e.target.value)}
                              className="w-full h-9 px-1.5 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            >
                              {COMMON_ITEM_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                              {item.unit && !COMMON_ITEM_UNITS.includes(item.unit) && (
                                <option value={item.unit}>{item.unit}</option>
                              )}
                            </select>
                          </div>

                          <div className="min-w-0">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              placeholder="Qty"
                              value={item.qty}
                              onFocus={() => setActiveDailyRowIdx(idx)}
                              onChange={(e) => handleDailyItemChange(idx, "qty", e.target.value)}
                              className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>

                          <div className="min-w-0 relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              required
                              placeholder="0.00"
                              value={item.rate}
                              onFocus={() => setActiveDailyRowIdx(idx)}
                              onBlur={() => autoSaveDailyRow(item, activeOtherCategory)}
                              onChange={(e) => handleDailyItemChange(idx, "rate", e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  autoSaveDailyRow(item, activeOtherCategory);
                                  const nextIdx = dailyItems.length;
                                  handleAddDailyItem();
                                  setTimeout(() => dailyFirstRefs.current[nextIdx]?.focus(), 20);
                                }
                              }}
                              className="w-full h-9 pl-5 pr-2 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>

                          <div className="min-w-0 flex items-center justify-end gap-1 font-mono font-black text-blue-950 tabular-nums">
                            <span className="truncate">{formatCurrency(item.amount, false)}</span>
                            {dailyItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDailyItem(idx)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors shrink-0"
                                title="Remove item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 space-y-2.5">
                    {dailyItems.map((item, idx) => {
                      const matchingSuggestions = getMatchingRowSuggestions(idx, item.name);
                      return (
                      <div key={idx} className="rounded-xl border border-blue-200/80 bg-blue-50/20 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                            Item #{idx + 1}
                          </span>
                          {dailyItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDailyItem(idx)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-md hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                        {/* Row 1: Product Name full-width */}
                        <div className="relative">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Product Name / Description <span className="text-rose-500">*</span>
                          </label>
                          <input
                            ref={(el) => { dailyFirstRefs.current[idx] = el; }}
                            type="text"
                            required
                            autoComplete="off"
                            placeholder='e.g. 1" × 1/2" CPVC Tee or 3/4" Pipe'
                            value={item.name}
                            onFocus={() => {
                              setActiveDailyRowIdx(idx);
                              setFocusedDailyRowIdx(idx);
                              setHighlightedSuggestionIdx(0);
                            }}
                            onBlur={() => {
                              autoSaveDailyRow(item, activeOtherCategory);
                              setTimeout(() => {
                                setFocusedDailyRowIdx((prev) => (prev === idx ? null : prev));
                              }, 150);
                            }}
                            onChange={(e) => {
                              setActiveDailyRowIdx(idx);
                              setFocusedDailyRowIdx(idx);
                              handleDailyItemChange(idx, "name", e.target.value);
                            }}
                            onKeyDown={(e) => {
                              if (matchingSuggestions.length === 0) return;
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                setHighlightedSuggestionIdx((prev) => (prev + 1) % matchingSuggestions.length);
                              } else if (e.key === "ArrowUp") {
                                e.preventDefault();
                                setHighlightedSuggestionIdx(
                                  (prev) => (prev - 1 + matchingSuggestions.length) % matchingSuggestions.length
                                );
                              } else if (e.key === "Enter") {
                                const picked = matchingSuggestions[highlightedSuggestionIdx];
                                if (picked) {
                                  e.preventDefault();
                                  handleSelectSuggestion(idx, picked);
                                }
                              } else if (e.key === "Escape") {
                                setFocusedDailyRowIdx(null);
                              }
                            }}
                            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                          />
                          {renderSuggestionDropdown(idx, matchingSuggestions)}
                        </div>
                        {/* Row 2: Brand & Unit */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Brand</label>
                            <input
                              type="text"
                              placeholder="e.g. Prince, Havells"
                              value={item.brand || ""}
                              onFocus={() => setActiveDailyRowIdx(idx)}
                              onBlur={() => autoSaveDailyRow(item, activeOtherCategory)}
                              onChange={(e) => handleDailyItemChange(idx, "brand", e.target.value)}
                              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:text-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Unit</label>
                            <select
                              value={item.unit || "Pcs"}
                              onChange={(e) => handleDailyItemChange(idx, "unit", e.target.value)}
                              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            >
                              {COMMON_ITEM_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                              {item.unit && !COMMON_ITEM_UNITS.includes(item.unit) && (
                                <option value={item.unit}>{item.unit}</option>
                              )}
                            </select>
                          </div>
                        </div>
                        {/* Row 3: Qty, Unit Rate, and Item Total in 3-col grid */}
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Qty *</label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              placeholder="5"
                              value={item.qty}
                              onChange={(e) => handleDailyItemChange(idx, "qty", e.target.value)}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Unit Rate (₹) *</label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              required
                              placeholder="250"
                              value={item.rate}
                              onBlur={() => autoSaveDailyRow(item, activeOtherCategory)}
                              onChange={(e) => handleDailyItemChange(idx, "rate", e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  autoSaveDailyRow(item, activeOtherCategory);
                                  const nextIdx = dailyItems.length;
                                  handleAddDailyItem();
                                  setTimeout(() => dailyFirstRefs.current[nextIdx]?.focus(), 20);
                                }
                              }}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Item Total (₹)</label>
                            <div className="w-full px-2 py-1.5 text-xs rounded-lg border border-blue-200 bg-white text-right font-mono font-black text-blue-950 truncate">
                              {formatCurrency(item.amount, false)}
                            </div>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}

                <div className="px-3 py-2.5 bg-blue-50/40 border-t border-blue-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = dailyItems.length;
                      handleAddDailyItem();
                      setTimeout(() => dailyFirstRefs.current[nextIdx]?.focus(), 20);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors self-start"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Another Item</span>
                  </button>

                  <div className="text-right text-xs text-blue-950 font-semibold bg-white px-3 py-1.5 rounded-lg border border-blue-200 flex items-center justify-between sm:justify-end gap-3">
                    <span>Total: <strong className="font-black text-blue-900">{totalDailyQty} {totalDailyQty === 1 ? "Unit" : "Units"}</strong></span>
                    <span className="text-blue-300">|</span>
                    <span>Subtotal: <strong className="font-black text-blue-900">{formatCurrency(dailyTotal)}</strong></span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Labour, Transport & Bill Summary Section */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Labour, Transport &amp; Bill Summary
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getCategoryConfig(category).badgeClass}`}>
                {getCategoryConfig(category).shortLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-5 items-start">
              {/* LEFT SIDE (~62% on lg+): Structured Labour Rows & Transport Charge */}
              <div className="space-y-3 min-w-0">
                <div className="text-xs font-semibold text-slate-600">
                  Labour &amp; Transport Charges <span className="text-slate-400 font-normal">(Optional)</span>
                </div>

                {!isMobile ? (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="grid grid-cols-[minmax(0,34fr)_minmax(0,20fr)_minmax(0,23fr)_minmax(0,23fr)] items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                      <div className="whitespace-nowrap">Charge Type</div>
                      <div className="text-center whitespace-nowrap">Total Quantity</div>
                      <div className="text-center whitespace-nowrap">Rate per Qty (₹)</div>
                      <div className="text-right whitespace-nowrap">Total Cost (₹)</div>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {labourChargeRows.map((row) => (
                        <div
                          key={row.key}
                          className="grid grid-cols-[minmax(0,34fr)_minmax(0,20fr)_minmax(0,23fr)_minmax(0,23fr)] items-center gap-2 px-3 py-2"
                        >
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {row.label}
                          </div>
                          <div className="min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="Qty"
                              aria-label={`${row.label} Total Quantity`}
                              value={row.qty}
                              onChange={(e) => row.setQty(e.target.value)}
                              className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>
                          <div className="min-w-0 relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">
                              ₹
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="Rate"
                              aria-label={`${row.label} Rate per Qty`}
                              value={row.rate}
                              onChange={(e) => row.setRate(e.target.value)}
                              className="w-full h-9 pl-5 pr-2 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>
                          <div className="min-w-0 flex items-center justify-end gap-1.5">
                            <span className="text-[11px] font-bold text-slate-400">=</span>
                            <div
                              aria-label={`${row.label} Total Cost`}
                              className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-100/80 flex items-center justify-end text-xs font-mono font-bold text-slate-900 tabular-nums truncate"
                            >
                              {formatCurrency(row.total)}
                            </div>
                          </div>
                        </div>
                      ))}
                      {/* Transport Charge Row — aligned identically with Labour rows */}
                      <div className="grid grid-cols-[minmax(0,34fr)_minmax(0,20fr)_minmax(0,23fr)_minmax(0,23fr)] items-center gap-2 px-3 py-2">
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          Transport Charge
                        </div>
                        <div className="min-w-0">
                          <div className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-slate-100/80 flex items-center justify-center text-[11px] font-semibold text-slate-500 select-none">
                            Flat
                          </div>
                        </div>
                        <div className="min-w-0 relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">
                            ₹
                          </span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="0.00"
                            aria-label="Transport Charge Amount"
                            value={transportCost}
                            onChange={(e) => setTransportCost(e.target.value)}
                            className="w-full h-9 pl-5 pr-2 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                          />
                        </div>
                        <div className="min-w-0 flex items-center justify-end gap-1.5">
                          <span className="text-[11px] font-bold text-slate-400">=</span>
                          <div
                            aria-label="Transport Charge Total Cost"
                            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-100/80 flex items-center justify-end text-xs font-mono font-bold text-slate-900 tabular-nums truncate"
                          >
                            {formatCurrency(transportVal)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {labourChargeRows.map((row) => (
                      <div key={row.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800">{row.label}</span>
                          <span className="text-[10px] text-slate-400">Optional</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Total Qty</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="Qty"
                              aria-label={`${row.label} Total Quantity`}
                              value={row.qty}
                              onChange={(e) => row.setQty(e.target.value)}
                              className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Rate (₹)</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="Rate"
                              aria-label={`${row.label} Rate per Qty`}
                              value={row.rate}
                              onChange={(e) => row.setRate(e.target.value)}
                              className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">Total (₹)</label>
                            <div
                              aria-label={`${row.label} Total Cost`}
                              className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white flex items-center justify-end font-mono font-bold text-slate-900 tabular-nums truncate"
                            >
                              {formatCurrency(row.total)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                    {/* Mobile Transport Charge Card */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">Transport Charge</span>
                        <span className="text-[10px] text-slate-400">Optional</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-1">Type</label>
                          <div className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-[11px] font-semibold text-slate-500">
                            Flat
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-1">Amount (₹)</label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="0.00"
                            aria-label="Transport Charge Amount"
                            value={transportCost}
                            onChange={(e) => setTransportCost(e.target.value)}
                            className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 placeholder:font-normal placeholder:text-slate-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-1">Total (₹)</label>
                          <div
                            aria-label="Transport Charge Total Cost"
                            className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white flex items-center justify-end font-mono font-bold text-slate-900 tabular-nums truncate"
                          >
                            {formatCurrency(transportVal)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT SIDE (~38% on lg+): Sequential Totals, Dynamic Discounts, Round Off & Final Payable */}
              <div
                data-testid="bill-summary-panel"
                className="rounded-xl bg-blue-50/60 border border-blue-200/80 p-4 space-y-3"
              >
                {!selectedCustomerId && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-semibold">
                    ⚠️ Select customer to enable posting
                  </div>
                )}
                {selectedCustomerId && categoriesSubtotal <= 0 && (
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-600 font-medium">
                    Enter quantity &amp; unit rate to calculate total
                  </div>
                )}

                {/* 1. Sum of All 9 Categories */}
                <div className="rounded-lg bg-white/90 border border-blue-200/70 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">Sum of All 9 Categories</span>
                    <span
                      data-testid="summary-categories-subtotal"
                      className="font-black text-slate-900 font-mono tabular-nums"
                    >
                      {formatCurrency(categoriesSubtotal)}
                    </span>
                  </div>

                  {(activeCategoryBreakdown.length > 0 || labourVal > 0 || staffStockTotal > 0 || transportVal > 0) && (
                    <div className="pt-1.5 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                      {activeCategoryBreakdown.map((cat) => (
                        <div key={cat.id} className="flex items-center justify-between">
                          <span className="truncate">
                            {cat.label} <span className="text-slate-400">({cat.prefix})</span>
                          </span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            {formatCurrency(cat.amount)}
                          </span>
                        </div>
                      ))}
                      {labourVal > 0 && (
                        <div className="flex items-center justify-between">
                          <span>Labour Charges (Load/Unload/Extra)</span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            +{formatCurrency(labourVal)}
                          </span>
                        </div>
                      )}
                      {staffStockTotal > 0 && (
                        <div className="flex items-center justify-between">
                          <span>Staff &amp; Stock Charges</span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            +{formatCurrency(staffStockTotal)}
                          </span>
                        </div>
                      )}
                      {transportVal > 0 && (
                        <div className="flex items-center justify-between">
                          <span>Transport Charge</span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            +{formatCurrency(transportVal)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Dynamic Discounts (Sequential on Remaining Left Amount) */}
                <div className="rounded-lg bg-white/90 border border-blue-200/70 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="font-bold text-slate-800">Dynamic Discounts</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAddDynamicDiscount("percent")}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold transition-colors"
                        title="Add percentage (%) discount on remaining amount"
                      >
                        <Plus className="w-3 h-3" />
                        <span>%</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddDynamicDiscount("flat")}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold transition-colors"
                        title="Add flat rupee (₹) discount on remaining amount"
                      >
                        <Plus className="w-3 h-3" />
                        <span>₹</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddDynamicDiscount("target")}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[10px] font-bold transition-colors"
                        title="Set target remaining balance after adjustment"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Target</span>
                      </button>
                    </div>
                  </div>

                  {dynamicDiscounts.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      No dynamic discounts added. Click <strong className="text-slate-600">+ %</strong>,{" "}
                      <strong className="text-slate-600">+ ₹</strong>, or{" "}
                      <strong className="text-slate-600">+ Target</strong> to apply sequentially on remaining balance.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {dynamicDiscounts.map((row, idx) => {
                        const applied = appliedDynamicDiscounts[idx];
                        return (
                          <div
                            key={row.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={row.label}
                                onChange={(e) =>
                                  handleUpdateDynamicDiscount(row.id, "label", e.target.value)
                                }
                                placeholder={`Discount #${idx + 1}`}
                                aria-label={`Discount ${idx + 1} label`}
                                className="flex-1 min-w-0 h-7 px-2 text-[11px] rounded border border-slate-200 bg-white font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                              />
                              <select
                                value={row.type}
                                onChange={(e) =>
                                  handleUpdateDynamicDiscount(row.id, "type", e.target.value)
                                }
                                aria-label={`Discount ${idx + 1} type`}
                                className="h-7 px-1.5 text-[11px] rounded border border-slate-200 bg-white font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                              >
                                <option value="percent">% Off</option>
                                <option value="flat">₹ Flat</option>
                                <option value="target">Target ₹</option>
                              </select>
                              <input
                                type="number"
                                min="0"
                                max={row.type === "percent" ? "100" : undefined}
                                step="any"
                                value={row.value}
                                onChange={(e) =>
                                  handleUpdateDynamicDiscount(row.id, "value", e.target.value)
                                }
                                placeholder={
                                  row.type === "percent"
                                    ? "%"
                                    : row.type === "target"
                                    ? "Target ₹"
                                    : "₹"
                                }
                                aria-label={`Discount ${idx + 1} value`}
                                className="w-20 h-7 px-2 text-[11px] rounded border border-slate-200 bg-white text-right font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveDynamicDiscount(row.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                                title="Remove discount"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {applied && (
                              <div className="flex items-center justify-between text-[10px] font-mono px-0.5">
                                <span className="text-slate-500">
                                  On {formatCurrency(applied.base_before)} → Left:{" "}
                                  <strong className="text-slate-800">
                                    {formatCurrency(applied.remaining_after)}
                                  </strong>
                                </span>
                                <span className="font-bold text-emerald-700">
                                  -{formatCurrency(applied.applied_amount)}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      <div className="pt-1 border-t border-slate-200/80 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between text-emerald-700 font-bold">
                          <span>Total Dynamic Discount</span>
                          <span data-testid="summary-total-discount" className="font-mono tabular-nums">
                            -{formatCurrency(totalDynamicDiscount)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Remaining Left Amount</span>
                          <span data-testid="summary-remaining-left" className="font-mono font-semibold text-slate-800 tabular-nums">
                            {formatCurrency(remainingAfterDiscounts)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Grand Total (Before Round Off) & 4. Round Off Amount */}
                <dl className="space-y-1.5 text-xs px-0.5">
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-700 font-semibold">Grand Total (Before Round Off):</dt>
                    <dd
                      data-testid="summary-before-roundoff"
                      className="font-bold text-slate-900 font-mono tabular-nums"
                    >
                      {formatCurrency(grandTotalBeforeRoundOff)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600 font-medium flex items-center gap-1.5">
                      <span>Round Off Amount:</span>
                      <label className="inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={enableRoundOff}
                          onChange={(e) => setEnableRoundOff(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Auto ₹1</span>
                      </label>
                    </dt>
                    <dd
                      data-testid="summary-roundoff-amount"
                      className="font-bold text-slate-800 font-mono tabular-nums"
                    >
                      {roundOffAmount > 0 ? "+" : ""}
                      {formatCurrency(roundOffAmount)}
                    </dd>
                  </div>
                </dl>

                {/* 5. Final Payable Total */}
                <div className="pt-2.5 border-t border-blue-200/80 space-y-0.5">
                  <div className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Final Payable Total
                  </div>
                  <div
                    data-testid="summary-final-payable-total"
                    className="text-2xl font-black text-[#14243A] font-mono tracking-tight tabular-nums"
                  >
                    {formatCurrency(currentTotal)}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Link
                    href="/sales"
                    className="px-4 py-2.5 border border-slate-200 bg-white rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors text-center"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={!selectedCustomerId || categoriesSubtotal <= 0 || isSavingBill}
                    className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
                  >
                    {isSavingBill ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving to Supabase...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>{editingBill ? "Update & Save Invoice" : "Post Bill & Save"}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Cement Stock Summary — Graph & Formula Breakdown (ONLY for Cement Bill) */}
          {category === "cement" && (
            <div
              data-testid="cement-stock-summary-section"
              className="bg-white rounded-2xl border border-emerald-200 shadow-2xs p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Cement Stock Summary
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Live Closing Stock
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Stock + Total Purchase − Sales = Closing Stock (includes quantities entered in this bill)
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setCementStockScope("all")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      cementStockScope === "all"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    All Brands
                  </button>
                  <button
                    type="button"
                    onClick={() => setCementStockScope("bill")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      cementStockScope === "bill"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Bill Brands Only
                  </button>
                </div>
              </div>

              {/* 4 Formula Summary Tiles: Opening Stock + Total Purchase - Sales = Closing Stock */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    Opening Stock
                  </div>
                  <div
                    data-testid="stock-sum-opening"
                    className="text-lg sm:text-xl font-black text-slate-900 font-mono mt-1"
                  >
                    {cementStockChartData.totals.openingStock} <span className="text-xs font-bold text-slate-500">Bags</span>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                    + Total Purchase
                  </div>
                  <div
                    data-testid="stock-sum-purchase"
                    className="text-lg sm:text-xl font-black text-blue-900 font-mono mt-1"
                  >
                    {cementStockChartData.totals.totalPurchase} <span className="text-xs font-bold text-blue-600">Bags</span>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    − Total Sales (incl. Bill)
                  </div>
                  <div
                    data-testid="stock-sum-sales"
                    className="text-lg sm:text-xl font-black text-amber-900 font-mono mt-1"
                  >
                    {cementStockChartData.totals.totalSales} <span className="text-xs font-bold text-amber-700">Bags</span>
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3 ${
                    cementStockChartData.totals.closingStock < 0
                      ? "border-rose-300 bg-rose-50/70"
                      : "border-emerald-300 bg-emerald-50/70"
                  }`}
                >
                  <div
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      cementStockChartData.totals.closingStock < 0 ? "text-rose-700" : "text-emerald-800"
                    }`}
                  >
                    = Closing Stock
                  </div>
                  <div
                    data-testid="stock-sum-closing"
                    className={`text-lg sm:text-xl font-black font-mono mt-1 ${
                      cementStockChartData.totals.closingStock < 0 ? "text-rose-700" : "text-emerald-900"
                    }`}
                  >
                    {cementStockChartData.totals.closingStock}{" "}
                    <span className="text-xs font-bold opacity-75">Bags</span>
                  </div>
                </div>
              </div>

              {/* Graph-Wise Bar Chart */}
              {cementStockChartData.rows.length > 0 ? (
                <>
                  <div
                    data-testid="cement-stock-chart-container"
                    className="w-full h-64 sm:h-72 rounded-xl border border-slate-200 bg-slate-50/40 p-3"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={cementStockChartData.rows}
                        margin={{ top: 10, right: 12, left: -12, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="brand"
                          tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                          axisLine={{ stroke: "#cbd5e1" }}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={{ stroke: "#cbd5e1" }}
                        />
                        <Tooltip
                          formatter={(val: any, name: any) => [`${val} Bags`, name]}
                          contentStyle={{
                            borderRadius: "10px",
                            borderColor: "#cbd5e1",
                            fontSize: "12px",
                            fontWeight: 600,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "11px", fontWeight: 600 }} />
                        <Bar dataKey="openingStock" name="Opening Stock" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="totalPurchase" name="Total Purchase" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="totalSales" name="Total Sales" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="closingStock" name="Closing Stock" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Brand-Wise Formula Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase text-[10px]">
                        <tr>
                          <th className="py-2 px-3">Cement Brand</th>
                          <th className="py-2 px-3 text-right">Stock (Opening)</th>
                          <th className="py-2 px-3 text-right">+ Total Purchase</th>
                          <th className="py-2 px-3 text-right">− Sales (incl. Bill)</th>
                          <th className="py-2 px-3 text-right">= Closing Stock</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-800">
                        {cementStockChartData.rows.map((r) => (
                          <tr
                            key={`sum-row-${r.key}`}
                            className={r.inBill ? "bg-emerald-50/40 font-semibold" : "hover:bg-slate-50/70"}
                          >
                            <td className="py-2 px-3 font-bold text-slate-900">
                              <div className="flex items-center gap-1.5">
                                <span>{r.brand}</span>
                                {r.inBill && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold uppercase">
                                    In Bill
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right font-mono">{r.openingStock} Bags</td>
                            <td className="py-2 px-3 text-right font-mono text-blue-700">+{r.totalPurchase} Bags</td>
                            <td className="py-2 px-3 text-right font-mono text-amber-700">
                              −{r.totalSales} Bags
                              {r.currentBillBags > 0 && (
                                <span className="block text-[10px] text-amber-600 font-normal">
                                  ({r.currentBillBags} in current bill)
                                </span>
                              )}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-black ${
                                r.closingStock < 0 ? "text-rose-600" : "text-emerald-700"
                              }`}
                            >
                              {r.closingStock} Bags
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No cement brands or stock transactions recorded yet.
                </div>
              )}
            </div>
          )}

          {/* Mobile Fixed Bottom Action Bar (< 768px) */}
          <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-4 py-3 shadow-lg flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Grand Total
              </div>
              <div className="text-lg font-black text-blue-700 font-mono leading-tight truncate">
                {formatCurrency(currentTotal)}
              </div>
            </div>
            <button
              type="submit"
              disabled={!selectedCustomerId || categoriesSubtotal <= 0 || isSavingBill}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
            >
              {isSavingBill ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{editingBill ? "Update & Save" : "Post Bill & Save"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Quick Add Customer Modal Popup */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Add New Customer / Party
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Enter mobile, address & opening balance
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCustomerModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewCustomer} className="space-y-3.5 text-xs">
              {/* Customer Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Customer / Party Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="e.g. MANOJ BEHERA"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-bold uppercase text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* Mobile Number */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mobile / Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="+91 94370 00000"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  For WhatsApp bills and payment reminders
                </span>
              </div>

              {/* Address / Location */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Address / Site Location
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={newCustomerAddress}
                    onChange={(e) => setNewCustomerAddress(e.target.value)}
                    placeholder="e.g. Chikiti Pentho / Bhubaneswar"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Opening Balance */}
              <OpeningBalanceField
                inputId="quick-add-customer-opening"
                compact
                balanceType={newCustomerOpeningType}
                onBalanceTypeChange={setNewCustomerOpeningType}
                amount={newCustomerOpeningBalance}
                onAmountChange={setNewCustomerOpeningBalance}
              />

              {/* Modal Buttons */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save & Select Customer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <RegisterInfluencerModal
        isOpen={showRegisterInfluencerModal}
        nextSssId={nextInfluencerSssId}
        onClose={() => setShowRegisterInfluencerModal(false)}
        onSubmit={handleRegisterNewInfluencer}
      />

      {/* Admin Master Catalog Modals */}
      <CementBrandManagerModal
        isOpen={showCementModal}
        onClose={() => setShowCementModal(false)}
        onBrandCreated={(b) => {
          setCementItems((prev) => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            const rate = b.defaultRate ? String(b.defaultRate) : last.rate;
            const bags = parseFloat(last.bags) || 0;
            const r = parseFloat(rate) || 0;
            updated[updated.length - 1] = {
              ...last,
              brand: b.name,
              rate,
              amount: bags * r,
            };
            return updated;
          });
        }}
      />
      <RodSizeManagerModal
        isOpen={showRodModal}
        onClose={() => setShowRodModal(false)}
        onSizeCreated={(s) => {
          setRodItems((prev) => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            const rate = s.defaultRate ? String(s.defaultRate) : last.rate;
            const kg = parseFloat(last.kg) || 0;
            const r = parseFloat(rate) || 0;
            updated[updated.length - 1] = {
              ...last,
              size: s.size,
              rate,
              amount: kg * r,
            };
            return updated;
          });
        }}
      />
    </div>
  );
}
