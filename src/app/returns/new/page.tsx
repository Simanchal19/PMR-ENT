"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  ChevronDown,
  Check,
  Layers,
  Hammer,
  Zap,
  ShieldCheck,
  Wrench,
  Droplets,
  Paintbrush,
  Settings,
  Bath,
  AlertTriangle,
  PackageCheck,
  BarChart3,
  Bookmark,
  Edit3,
  Cloud,
  RefreshCw,
} from "lucide-react";
import {
  getCustomers,
  createCustomer,
  getBills,
  getReturns,
  getSalesReturnById,
  createSalesReturn,
  updateSalesReturn,
  generateSalesReturnNumber,
  getCementBrands,
  getRodSizes,
  getHardwareItems,
  getPurchaseBills,
  upsertSavedProduct,
  upsertSavedProductsBatch,
  deleteSavedProduct,
  getUnifiedProductSuggestions,
  calculateInventoryStock,
  getStoredUserRole,
} from "@/lib/storage";
import { flushPendingErpSync, getErpSyncStatus, type ErpSyncStatus } from "@/lib/erpSync";
import {
  formatCurrency,
  formatDate,
  getTodayDateString,
  BILL_CATEGORIES,
  getCategoryConfig,
} from "@/lib/utils";
import { validateTransactionDate } from "@/lib/dateUtils";
import { calculateSalesBillTotals, round2 } from "@/lib/billCalculations";
import {
  Customer,
  Bill,
  BillCategory,
  BillItem,
  SalesReturn,
  CementBrand,
  RodSize,
  HardwareItem,
  StockItemSummary,
  LabourDetails,
  ProductSuggestionItem,
} from "@/lib/types";
import OpeningBalanceField, {
  type OpeningBalanceType,
  toSignedOpeningBalance,
} from "@/components/customers/OpeningBalanceField";
import { CementBrandManagerModal, RodSizeManagerModal } from "@/components/admin/MasterCatalogModals";

interface CementItemInput {
  id: string;
  brand: string;
  bags: string;
  rate: string;
  amount: number;
}

interface RodItemInput {
  id: string;
  size: string;
  brand: string;
  unit: "KG" | "PCS";
  kg: string;
  rate: string;
  amount: number;
}

interface DailyItemInput {
  id: string;
  item_name: string;
  brand: string;
  unit: string;
  qty: string;
  rate: string;
  amount: number;
}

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

const DEFAULT_UNITS: Record<OtherBillCategory, string> = {
  mix: "PCS",
  daily: "PCS",
  plumbing: "PCS",
  hardware: "PCS",
  paints: "LTR",
  machinery: "PCS",
  ceramic: "BOX",
};

const COMMON_ITEM_UNITS = ["PCS", "KG", "FT", "MTR", "BOX", "SET", "PKT", "BAG", "LTR", "NOS"];
const QUICK_SIZE_TOKENS = ['¼"', '½"', '¾"', '1"', '1¼"', '1½"', '2"', "×", "*"];

function createEmptyOtherItem(cat: OtherBillCategory, suffix: string | number = 1): DailyItemInput {
  return {
    id: `${cat}-${Date.now()}-${suffix}-${Math.random().toString(36).slice(2, 6)}`,
    item_name: "",
    brand: "",
    unit: DEFAULT_UNITS[cat] || "PCS",
    qty: "",
    rate: "",
    amount: 0,
  };
}

function createInitialDailyMap(): Record<OtherBillCategory, DailyItemInput[]> {
  return {
    mix: [createEmptyOtherItem("mix", 1)],
    daily: [createEmptyOtherItem("daily", 1)],
    plumbing: [createEmptyOtherItem("plumbing", 1)],
    hardware: [createEmptyOtherItem("hardware", 1)],
    paints: [createEmptyOtherItem("paints", 1)],
    machinery: [createEmptyOtherItem("machinery", 1)],
    ceramic: [createEmptyOtherItem("ceramic", 1)],
  };
}

function inferCategoryFromReturn(ret: SalesReturn): BillCategory {
  if (ret.return_category) return ret.return_category;
  const firstGoods = (ret.items || []).find(
    (it) =>
      it.unit !== "SERVICE" &&
      !/^(labour|transport|staff\s*&\s*stock)/i.test((it.item_name || "").trim())
  );
  if (firstGoods?.item_category) {
    const validIds = BILL_CATEGORIES.map((c) => c.id);
    if (validIds.includes(firstGoods.item_category as BillCategory)) {
      return firstGoods.item_category as BillCategory;
    }
  }
  const upper = (ret.item_type || "").toUpperCase();
  if (upper.includes("CEMENT")) return "cement";
  if (upper.includes("ROD")) return "rod";
  return "mix";
}

export default function NewSalesReturnPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramBillId = searchParams.get("billId");
  const paramCustomerId = searchParams.get("customerId");
  const paramEditId = searchParams.get("edit");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [allReturns, setAllReturns] = useState<SalesReturn[]>([]);
  const [cementBrands, setCementBrands] = useState<CementBrand[]>([]);
  const [rodSizes, setRodSizes] = useState<RodSize[]>([]);
  const [hardwareItems, setHardwareItems] = useState<HardwareItem[]>([]);
  const [cementStockMap, setCementStockMap] = useState<Record<string, StockItemSummary>>({});
  const [userRole, setUserRole] = useState<string>("admin");
  const [editingReturn, setEditingReturn] = useState<SalesReturn | null>(null);

  // Header fields
  const [category, setCategory] = useState<BillCategory>("mix");
  const [returnDate, setReturnDate] = useState<string>(getTodayDateString());
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Linked original bill
  const [selectedBillId, setSelectedBillId] = useState<string>("");
  const [showBillItemsPanel, setShowBillItemsPanel] = useState<boolean>(false);

  // Isolated category item arrays (matching Sales Bill parity)
  const [cementItems, setCementItems] = useState<CementItemInput[]>([
    { id: "c-1", brand: "LNT", bags: "", rate: "", amount: 0 },
  ]);
  const [rodItems, setRodItems] = useState<RodItemInput[]>([
    { id: "r-1", size: "10mm", brand: "", unit: "KG", kg: "", rate: "", amount: 0 },
  ]);
  const [dailyItemsByCategory, setDailyItemsByCategory] =
    useState<Record<OtherBillCategory, DailyItemInput[]>>(createInitialDailyMap);

  // Saved product suggestions for 7 non-cement/rod categories
  const [savedCatalogVersion, setSavedCatalogVersion] = useState(0);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number | null>(null);
  const [highlightedSuggestionIdx, setHighlightedSuggestionIdx] = useState<number>(0);
  const [dismissedProductNames, setDismissedProductNames] = useState<string[]>([]);
  const dailyItemInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Labour / Staff & Stock / Transport (5 aligned rows)
  const [labourLoadingQty, setLabourLoadingQty] = useState<string>("");
  const [labourLoadingRate, setLabourLoadingRate] = useState<string>("");
  const [labourUnloadingQty, setLabourUnloadingQty] = useState<string>("");
  const [labourUnloadingRate, setLabourUnloadingRate] = useState<string>("");
  const [labourExtraLoadQty, setLabourExtraLoadQty] = useState<string>("");
  const [labourExtraLoadRate, setLabourExtraLoadRate] = useState<string>("");
  const [staffStockQty, setStaffStockQty] = useState<string>("");
  const [staffStockRate, setStaffStockRate] = useState<string>("");
  const [transportCharge, setTransportCharge] = useState<string>("");
  const [enableRoundOff, setEnableRoundOff] = useState<boolean>(true);
  const [reason, setReason] = useState<string>("");

  // Quick Add Party Modal
  const [showAddCustomerModal, setShowAddCustomerModal] = useState<boolean>(false);
  const [newCustomerName, setNewCustomerName] = useState<string>("");
  const [newCustomerPhone, setNewCustomerPhone] = useState<string>("");
  const [newCustomerAddress, setNewCustomerAddress] = useState<string>("");
  const [newCustomerBalance, setNewCustomerBalance] = useState<string>("0");
  const [newCustomerBalanceType, setNewCustomerBalanceType] =
    useState<OpeningBalanceType>("remaining");
  const [newCustomerIsUnidentified, setNewCustomerIsUnidentified] = useState<boolean>(false);

  // Admin Master Modals
  const [showCementManagerModal, setShowCementManagerModal] = useState(false);
  const [showRodManagerModal, setShowRodManagerModal] = useState(false);

  // Cement Stock Chart state
  const [cementStockScope, setCementStockScope] = useState<"active" | "bill">("active");
  const [isMobile, setIsMobile] = useState<boolean>(false);

  // Submission / Sync feedback
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [savedReturn, setSavedReturn] = useState<SalesReturn | null>(null);
  const [syncConfirmed, setSyncConfirmed] = useState<boolean>(false);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [liveSyncStatus, setLiveSyncStatus] = useState<ErpSyncStatus>(() => getErpSyncStatus());

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const refreshMasterCatalogs = () => {
    setCementBrands(getCementBrands());
    setRodSizes(getRodSizes());
    setHardwareItems(getHardwareItems());
    getPurchaseBills();
    const inv = calculateInventoryStock();
    const cMap: Record<string, StockItemSummary> = {};
    for (const s of inv.cementStock) {
      cMap[s.name.trim().toUpperCase()] = s;
    }
    setCementStockMap(cMap);
  };

  useEffect(() => {
    const loadedCustomers = getCustomers();
    const loadedBills = getBills();
    const loadedReturns = getReturns();
    const loadedBrands = getCementBrands();
    const loadedRods = getRodSizes();
    const loadedHardware = getHardwareItems();

    setCustomers(loadedCustomers);
    setBills(loadedBills);
    setAllReturns(loadedReturns);
    setCementBrands(loadedBrands);
    setRodSizes(loadedRods);
    setHardwareItems(loadedHardware);
    setUserRole(getStoredUserRole());

    const inv = calculateInventoryStock();
    const cMap: Record<string, StockItemSummary> = {};
    for (const s of inv.cementStock) {
      cMap[s.name.trim().toUpperCase()] = s;
    }
    setCementStockMap(cMap);

    const activeB = loadedBrands.filter((b) => b.isActive);
    const activeR = loadedRods.filter((r) => r.isActive);

    if (paramEditId) {
      const target = getSalesReturnById(paramEditId);
      if (target) {
        loadEditingReturn(target, loadedCustomers, loadedBills, activeB, activeR);
        return;
      }
    }

    if (activeB.length > 0) {
      setCementItems([
        {
          id: "c-1",
          brand: activeB[0].name,
          bags: "",
          rate: activeB[0].defaultRate ? String(activeB[0].defaultRate) : "",
          amount: 0,
        },
      ]);
    }
    if (activeR.length > 0) {
      setRodItems([
        {
          id: "r-1",
          size: activeR[0].size,
          brand: "",
          unit: "KG",
          kg: "",
          rate: activeR[0].defaultRate ? String(activeR[0].defaultRate) : "",
          amount: 0,
        },
      ]);
    }

    if (paramBillId) {
      const bill = loadedBills.find((b) => b.id === paramBillId);
      if (bill) {
        setSelectedBillId(bill.id);
        setCategory(bill.bill_category);
        setShowBillItemsPanel(true);
        const cust = loadedCustomers.find((c) => c.id === bill.customer_id);
        if (cust) {
          setSelectedCustomerId(cust.id);
          setCustomerSearch(cust.name);
        } else {
          setSelectedCustomerId(bill.customer_id);
          setCustomerSearch(bill.customer_name);
        }
        return;
      }
    }

    if (paramCustomerId) {
      const found = loadedCustomers.find((c) => c.id === paramCustomerId);
      if (found) {
        setSelectedCustomerId(found.id);
        setCustomerSearch(found.name);
      }
    }
  }, [paramBillId, paramCustomerId, paramEditId]);

  const loadEditingReturn = (
    ret: SalesReturn,
    loadedCusts: Customer[],
    loadedBills: Bill[],
    activeB: CementBrand[],
    activeR: RodSize[]
  ) => {
    const inferredCat = inferCategoryFromReturn(ret);
    setEditingReturn(ret);
    setCategory(inferredCat);
    setReturnDate(ret.return_date || getTodayDateString());
    setReason(ret.reason || "");

    const cust = loadedCusts.find((c) => c.id === ret.customer_id);
    setSelectedCustomerId(cust?.id || ret.customer_id);
    setCustomerSearch(cust?.name || ret.customer_name);

    if (ret.original_bill_id) {
      const linked = loadedBills.find((b) => b.id === ret.original_bill_id);
      if (linked) {
        setSelectedBillId(linked.id);
      }
    }

    const isServiceLine = (it: BillItem) =>
      it.unit === "SERVICE" ||
      /^(labour|transport|staff\s*&\s*stock)/i.test((it.item_name || "").trim());

    const rawItems = (ret.items || []).filter((it) => !isServiceLine(it));
    const parsedCement: CementItemInput[] = [];
    const parsedRod: RodItemInput[] = [];
    const parsedDaily = createInitialDailyMap();
    OTHER_BILL_CATEGORIES.forEach((k) => {
      parsedDaily[k] = [];
    });

    rawItems.forEach((it, idx) => {
      const itemCat: string = it.item_category || inferredCat;
      const qty = Number(it.quantity) || 0;
      const unitRate = Number(it.unit_price) || 0;
      const amt = Number(it.total_amount) || round2(qty * unitRate);

      if (itemCat === "cement") {
        const cleanBrand = (it.brand || it.item_name || "LNT").replace(/\s*Cement$/i, "").trim();
        parsedCement.push({
          id: it.id || `c-ed-${idx}`,
          brand: cleanBrand || activeB[0]?.name || "LNT",
          bags: qty > 0 ? String(qty) : "",
          rate: unitRate > 0 ? String(unitRate) : "",
          amount: amt,
        });
      } else if (itemCat === "rod") {
        const cleanSize = (it.item_name || "").replace(/\s*Rod(\s*\([^)]+\))?$/i, "").trim();
        parsedRod.push({
          id: it.id || `r-ed-${idx}`,
          size: cleanSize || activeR[0]?.size || "10mm",
          brand: it.brand || "",
          unit: (it.unit || "").toUpperCase() === "PCS" ? "PCS" : "KG",
          kg: qty > 0 ? String(qty) : "",
          rate: unitRate > 0 ? String(unitRate) : "",
          amount: amt,
        });
      } else {
        const targetCat: OtherBillCategory = OTHER_BILL_CATEGORIES.includes(
          itemCat as OtherBillCategory
        )
          ? (itemCat as OtherBillCategory)
          : "mix";
        parsedDaily[targetCat].push({
          id: it.id || `d-ed-${targetCat}-${idx}`,
          item_name: it.item_name || "",
          brand: it.brand || "",
          unit: it.unit || DEFAULT_UNITS[targetCat],
          qty: qty > 0 ? String(qty) : "",
          rate: unitRate > 0 ? String(unitRate) : "",
          amount: amt,
        });
      }
    });

    if (rawItems.length === 0 && ret.cement_details?.qty_bags) {
      parsedCement.push({
        id: "c-legacy",
        brand: ret.cement_details.cement_type || activeB[0]?.name || "LNT",
        bags: String(ret.cement_details.qty_bags),
        rate: String(ret.cement_details.unit_rate || 0),
        amount: ret.cement_details.amount || 0,
      });
    }
    if (rawItems.length === 0 && ret.rod_details?.qty_kg) {
      parsedRod.push({
        id: "r-legacy",
        size: ret.rod_details.rod_size || activeR[0]?.size || "10mm",
        brand: "",
        unit: "KG",
        kg: String(ret.rod_details.qty_kg),
        rate: String(ret.rod_details.rate_per_kg || 0),
        amount: ret.rod_details.amount || 0,
      });
    }

    setCementItems(
      parsedCement.length > 0
        ? parsedCement
        : [
            {
              id: "c-1",
              brand: activeB[0]?.name || "LNT",
              bags: "",
              rate: activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "",
              amount: 0,
            },
          ]
    );
    setRodItems(
      parsedRod.length > 0
        ? parsedRod
        : [
            {
              id: "r-1",
              size: activeR[0]?.size || "10mm",
              brand: "",
              unit: "KG",
              kg: "",
              rate: activeR[0]?.defaultRate ? String(activeR[0].defaultRate) : "",
              amount: 0,
            },
          ]
    );
    OTHER_BILL_CATEGORIES.forEach((k) => {
      if (parsedDaily[k].length === 0) {
        parsedDaily[k] = [createEmptyOtherItem(k, 1)];
      }
    });
    setDailyItemsByCategory(parsedDaily);

    const ld = ret.labour_details;
    if (ld) {
      setLabourLoadingQty(ld.loading?.qty ? String(ld.loading.qty) : "");
      setLabourLoadingRate(ld.loading?.rate ? String(ld.loading.rate) : "");
      setLabourUnloadingQty(ld.unloading?.qty ? String(ld.unloading.qty) : "");
      setLabourUnloadingRate(ld.unloading?.rate ? String(ld.unloading.rate) : "");
      setLabourExtraLoadQty(ld.extra_load?.qty ? String(ld.extra_load.qty) : "");
      setLabourExtraLoadRate(ld.extra_load?.rate ? String(ld.extra_load.rate) : "");
      setStaffStockQty(ld.staff_stock?.qty ? String(ld.staff_stock.qty) : "");
      setStaffStockRate(ld.staff_stock?.rate ? String(ld.staff_stock.rate) : "");
    }
    setTransportCharge(ret.transport_amount ? String(ret.transport_amount) : "");
    setEnableRoundOff(
      ret.round_off_amount !== undefined ? Math.abs(ret.round_off_amount) > 0.001 : true
    );
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setLiveSyncStatus(getErpSyncStatus()), 1500);
    return () => clearInterval(id);
  }, []);

  const origEditingCementQtyByBrand = useMemo(() => {
    const map: Record<string, number> = {};
    if (!editingReturn || editingReturn.status === "rejected" || editingReturn.status === "voided") {
      return map;
    }
    const retCat = inferCategoryFromReturn(editingReturn);
    const isService = (it: BillItem) =>
      it.unit === "SERVICE" ||
      /^(labour|transport|staff\s*&\s*stock)/i.test((it.item_name || "").trim());
    const goods = (editingReturn.items || []).filter(
      (it) => !isService(it) && (it.item_category || retCat) === "cement"
    );
    if (goods.length > 0) {
      for (const it of goods) {
        const key = (it.brand || it.item_name || "").replace(/\s*Cement$/i, "").trim().toUpperCase();
        if (key) map[key] = (map[key] || 0) + (Number(it.quantity) || 0);
      }
    } else if (editingReturn.cement_details?.cement_type) {
      const key = editingReturn.cement_details.cement_type.trim().toUpperCase();
      map[key] = (map[key] || 0) + (Number(editingReturn.cement_details.qty_bags) || 0);
    }
    return map;
  }, [editingReturn]);

  // Live Available Stock & After-Return Stock per Cement Brand
  const cementStockSummaryByBrand = useMemo(() => {
    const returningMap: Record<string, number> = {};
    const orderedKeys: string[] = [];
    const displayNames: Record<string, string> = {};

    for (const it of cementItems) {
      const rawName = (it.brand || "").trim();
      if (!rawName) continue;
      const key = rawName.toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(returningMap, key)) {
        returningMap[key] = 0;
        orderedKeys.push(key);
        displayNames[key] = rawName;
      }
      returningMap[key] += parseFloat(it.bags) || 0;
    }

    return orderedKeys.map((key) => {
      const available = Number(
        ((cementStockMap[key]?.available_stock ?? 0) - (origEditingCementQtyByBrand[key] ?? 0)).toFixed(2)
      );
      const returning = Number((returningMap[key] || 0).toFixed(2));
      const afterReturn = Number((available + returning).toFixed(2));
      return {
        key,
        brand: displayNames[key],
        available,
        returning,
        afterReturn,
      };
    });
  }, [cementItems, cementStockMap, origEditingCementQtyByBrand]);

  const cementStockLookup = useMemo(() => {
    const map: Record<string, { available: number; returning: number; afterReturn: number }> = {};
    for (const row of cementStockSummaryByBrand) {
      map[row.key] = {
        available: row.available,
        returning: row.returning,
        afterReturn: row.afterReturn,
      };
    }
    return map;
  }, [cementStockSummaryByBrand]);

  // Graph-wise Cement Stock Summary across Opening Stock + Total Purchase - Net Sales = Closing Stock
  const cementStockChartData = useMemo(() => {
    const activeBrandSet = new Set(
      cementBrands.filter((b) => b.isActive).map((b) => b.name.trim().toUpperCase())
    );
    const inReturnSet = new Set(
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
        if (cementStockScope === "bill") return inReturnSet.has(key);
        const s = cementStockMap[key];
        const hasActivity =
          s &&
          (Math.abs(s.opening_stock) > 0 ||
            Math.abs(s.purchased_qty) > 0 ||
            Math.abs(s.sold_qty) > 0 ||
            Math.abs(s.available_stock) > 0);
        return activeBrandSet.has(key) || inReturnSet.has(key) || hasActivity;
      })
      .map((key) => {
        const s = cementStockMap[key];
        const opening = Number((s?.opening_stock ?? 0).toFixed(2));
        const purchase = Number(
          (((s?.purchased_qty ?? 0) - (s?.purchase_return_qty ?? 0))).toFixed(2)
        );
        const priorNetReturns =
          (s?.sales_return_qty ?? 0) - (origEditingCementQtyByBrand[key] ?? 0);
        const postedNetSales = Number(((s?.sold_qty ?? 0) - priorNetReturns).toFixed(2));
        const currentReturnBags = Number((cementStockLookup[key]?.returning ?? 0).toFixed(2));
        const totalSales = Number((postedNetSales - currentReturnBags).toFixed(2));
        const closing = Number((opening + purchase - totalSales).toFixed(2));

        return {
          key,
          brand: s?.name || key,
          inBill: inReturnSet.has(key),
          openingStock: opening,
          totalPurchase: purchase,
          postedNetSales,
          currentReturnBags,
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
  }, [
    cementBrands,
    cementItems,
    cementStockMap,
    cementStockLookup,
    origEditingCementQtyByBrand,
    cementStockScope,
  ]);

  // Customer selection & bill filtering
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const filteredCustomers = customers
    .filter(
      (c) =>
        c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
        (c.phone || "").includes(customerSearch) ||
        (c.code && c.code.toLowerCase().includes(customerSearch.toLowerCase()))
    )
    .sort((a, b) => {
      if (a.is_unidentified && !b.is_unidentified) return -1;
      if (!a.is_unidentified && b.is_unidentified) return 1;
      return a.name.localeCompare(b.name);
    });

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerSearch(c.name);
    setIsDropdownOpen(false);
    setError(null);
    if (selectedBillId) {
      const b = bills.find((item) => item.id === selectedBillId);
      if (b && b.customer_id !== c.id) {
        setSelectedBillId("");
        setShowBillItemsPanel(false);
      }
    }
  };

  const handleSelectUnknownCustomer = () => {
    let unknownCust = customers.find((c) => c.is_unidentified);
    if (!unknownCust) {
      unknownCust = createCustomer({
        name: "UNKNOWN",
        phone: "0000000000",
        address: "Retail Cash / Walk-in Counter",
        opening_balance: 0,
        is_unidentified: true,
      });
      setCustomers(getCustomers());
    }
    handleSelectCustomer(unknownCust);
  };

  const customerBills = useMemo(() => {
    if (!selectedCustomerId) return bills.slice(0, 50);
    return bills.filter((b) => b.customer_id === selectedCustomerId);
  }, [bills, selectedCustomerId]);

  const linkedBill = useMemo(
    () => bills.find((b) => b.id === selectedBillId) || null,
    [bills, selectedBillId]
  );

  const handleAddBillItemToReturn = (soldItem: BillItem) => {
    const rawCat = soldItem.item_category || linkedBill?.bill_category || "mix";
    const targetCat: BillCategory = BILL_CATEGORIES.some((c) => c.id === rawCat)
      ? (rawCat as BillCategory)
      : "mix";
    const qty = Number(soldItem.quantity) || 1;
    const rate = Number(soldItem.unit_price) || 0;
    const amt = round2(qty * rate);

    if (targetCat === "cement") {
      const cleanBrand = (soldItem.brand || soldItem.item_name || "LNT")
        .replace(/\s*Cement$/i, "")
        .trim();
      setCementItems((prev) => {
        const hasOnlyEmpty =
          prev.length === 1 && !prev[0].bags && (!prev[0].rate || Number(prev[0].rate) === 0);
        const newRow: CementItemInput = {
          id: `c-bill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          brand: cleanBrand,
          bags: String(qty),
          rate: String(rate),
          amount: amt,
        };
        return hasOnlyEmpty ? [newRow] : [...prev, newRow];
      });
      setCategory("cement");
    } else if (targetCat === "rod") {
      const cleanSize = (soldItem.item_name || "10mm")
        .replace(/\s*Rod(\s*\([^)]+\))?$/i, "")
        .trim();
      setRodItems((prev) => {
        const hasOnlyEmpty = prev.length === 1 && !prev[0].kg && !prev[0].brand;
        const newRow: RodItemInput = {
          id: `r-bill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          size: cleanSize,
          brand: soldItem.brand || "",
          unit: (soldItem.unit || "").toUpperCase() === "PCS" ? "PCS" : "KG",
          kg: String(qty),
          rate: String(rate),
          amount: amt,
        };
        return hasOnlyEmpty ? [newRow] : [...prev, newRow];
      });
      setCategory("rod");
    } else {
      const catKey: OtherBillCategory = OTHER_BILL_CATEGORIES.includes(
        targetCat as OtherBillCategory
      )
        ? (targetCat as OtherBillCategory)
        : "mix";
      setDailyItemsByCategory((prev) => {
        const existing = prev[catKey] || [];
        const hasOnlyEmpty =
          existing.length === 1 && !existing[0].item_name.trim() && !existing[0].qty;
        const newRow: DailyItemInput = {
          id: `${catKey}-bill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          item_name: soldItem.item_name || "",
          brand: soldItem.brand || "",
          unit: soldItem.unit || DEFAULT_UNITS[catKey],
          qty: String(qty),
          rate: String(rate),
          amount: amt,
        };
        return {
          ...prev,
          [catKey]: hasOnlyEmpty ? [newRow] : [...existing, newRow],
        };
      });
      setCategory(catKey);
    }
  };

  const handleLoadAllBillItems = (bill: Bill) => {
    const goods = (bill.items || []).filter(
      (it) =>
        it.unit !== "SERVICE" &&
        !/^(labour|transport|staff\s*&\s*stock)/i.test((it.item_name || "").trim())
    );
    if (goods.length === 0) return;
    goods.forEach((it) => handleAddBillItemToReturn(it));
    setCategory(bill.bill_category || "mix");
  };

  // Cement item handlers
  const handleCementItemChange = (
    index: number,
    field: "brand" | "bags" | "rate",
    value: string
  ) => {
    const updated = [...cementItems];
    const item = { ...updated[index], [field]: value };

    if (field === "brand") {
      const b = cementBrands.find((cb) => cb.name === value);
      if (b && b.defaultRate) {
        const currentRate = parseFloat(item.rate);
        if (
          !item.rate ||
          currentRate === 0 ||
          cementBrands.some((cb) => cb.defaultRate === currentRate)
        ) {
          item.rate = String(b.defaultRate);
        }
      }
    }

    const bags = parseFloat(field === "bags" ? value : item.bags) || 0;
    const rate = parseFloat(field === "rate" ? value : item.rate) || 0;
    item.amount = round2(bags * rate);
    updated[index] = item;
    setCementItems(updated);
  };

  const handleAddCementItem = () => {
    const activeB = cementBrands.filter((b) => b.isActive);
    const defaultBrand = activeB[0]?.name || "LNT";
    const defaultRate = activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "";
    setCementItems((prev) => [
      ...prev,
      {
        id: `c-${Date.now()}-${prev.length + 1}`,
        brand: defaultBrand,
        bags: "",
        rate: defaultRate,
        amount: 0,
      },
    ]);
  };

  const handleRemoveCementItem = (index: number) => {
    if (cementItems.length > 1) {
      setCementItems((prev) => prev.filter((_, i) => i !== index));
    } else {
      const activeB = cementBrands.filter((b) => b.isActive);
      setCementItems([
        {
          id: `c-${Date.now()}`,
          brand: activeB[0]?.name || "LNT",
          bags: "",
          rate: activeB[0]?.defaultRate ? String(activeB[0].defaultRate) : "",
          amount: 0,
        },
      ]);
    }
  };

  // Rod item handlers
  const handleRodItemChange = (
    index: number,
    field: "size" | "brand" | "unit" | "kg" | "rate",
    value: string
  ) => {
    const updated = [...rodItems];
    const item: RodItemInput = {
      ...updated[index],
      [field]: field === "unit" ? (value === "PCS" ? "PCS" : "KG") : value,
    };

    if (field === "size") {
      const r = rodSizes.find((rs) => rs.size === value);
      if (r && r.defaultRate) {
        const currentRate = parseFloat(item.rate);
        if (
          !item.rate ||
          currentRate === 0 ||
          rodSizes.some((rs) => rs.defaultRate === currentRate)
        ) {
          item.rate = String(r.defaultRate);
        }
      }
    }

    const kg = parseFloat(field === "kg" ? value : item.kg) || 0;
    const rate = parseFloat(field === "rate" ? value : item.rate) || 0;
    item.amount = round2(kg * rate);
    updated[index] = item;
    setRodItems(updated);
  };

  const handleAddRodItem = () => {
    const activeR = rodSizes.filter((s) => s.isActive);
    const defaultSize = activeR[0]?.size || "10mm";
    const defaultRate = activeR[0]?.defaultRate ? String(activeR[0].defaultRate) : "";
    setRodItems((prev) => [
      ...prev,
      {
        id: `r-${Date.now()}-${prev.length + 1}`,
        size: defaultSize,
        brand: "",
        unit: "KG",
        kg: "",
        rate: defaultRate,
        amount: 0,
      },
    ]);
  };

  const handleRemoveRodItem = (index: number) => {
    if (rodItems.length > 1) {
      setRodItems((prev) => prev.filter((_, i) => i !== index));
    } else {
      const activeR = rodSizes.filter((s) => s.isActive);
      setRodItems([
        {
          id: `r-${Date.now()}`,
          size: activeR[0]?.size || "10mm",
          brand: "",
          unit: "KG",
          kg: "",
          rate: activeR[0]?.defaultRate ? String(activeR[0].defaultRate) : "",
          amount: 0,
        },
      ]);
    }
  };

  // Active 7 remaining category items & suggestions
  const activeDailyItems = useMemo(() => {
    if (category === "cement" || category === "rod") return [];
    return dailyItemsByCategory[category] || [];
  }, [category, dailyItemsByCategory]);

  const savedSuggestions = useMemo(() => {
    if (category === "cement" || category === "rod") return [];
    const all = getUnifiedProductSuggestions(category, { hardwareItems });
    if (dismissedProductNames.length === 0) return all;
    const dismissedSet = new Set(dismissedProductNames);
    return all.filter((s) => !dismissedSet.has(s.name.trim().toLowerCase()));
  }, [category, hardwareItems, savedCatalogVersion, dismissedProductNames]);

  const getFilteredSuggestions = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return savedSuggestions.slice(0, 12);
    return savedSuggestions
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.brand && s.brand.toLowerCase().includes(q))
      )
      .slice(0, 12);
  };

  const handleDeleteSavedSuggestion = (
    e: React.MouseEvent,
    suggestion: ProductSuggestionItem
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const norm = suggestion.name.trim().toLowerCase();
    if (suggestion.savedId) {
      deleteSavedProduct(suggestion.savedId);
      setSavedCatalogVersion((v) => v + 1);
    } else {
      setDismissedProductNames((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
    }
  };

  const handleDailyItemChange = (
    index: number,
    field: "item_name" | "brand" | "unit" | "qty" | "rate",
    value: string
  ) => {
    if (category === "cement" || category === "rod") return;
    const catKey: OtherBillCategory = category;

    setDailyItemsByCategory((prev) => {
      const list = [...(prev[catKey] || [])];
      if (!list[index]) return prev;
      const item = { ...list[index], [field]: value };

      if (field === "item_name") {
        const matched = hardwareItems.find(
          (hi) => hi.isActive && hi.name.toLowerCase() === value.trim().toLowerCase()
        );
        if (matched && !item.rate) {
          item.rate = matched.defaultRate ? String(matched.defaultRate) : "";
          item.unit = matched.unit || item.unit || DEFAULT_UNITS[catKey];
        }
      }

      const qty = parseFloat(field === "qty" ? value : item.qty) || 0;
      const rate = parseFloat(field === "rate" ? value : item.rate) || 0;
      item.amount = round2(qty * rate);
      list[index] = item;
      return { ...prev, [catKey]: list };
    });
  };

  const handleSelectDailySuggestion = (
    index: number,
    suggestion: ProductSuggestionItem
  ) => {
    if (category === "cement" || category === "rod") return;
    const catKey: OtherBillCategory = category;

    setDailyItemsByCategory((prev) => {
      const list = [...(prev[catKey] || [])];
      if (!list[index]) return prev;
      const existingQty = list[index].qty;
      const chosenRate =
        suggestion.rate && suggestion.rate > 0
          ? String(suggestion.rate)
          : list[index].rate;
      const numQty = parseFloat(existingQty) || 0;
      const numRate = parseFloat(chosenRate) || 0;
      list[index] = {
        ...list[index],
        item_name: suggestion.name,
        brand: suggestion.brand || list[index].brand,
        unit: suggestion.unit || list[index].unit || DEFAULT_UNITS[catKey],
        rate: chosenRate,
        amount: round2(numQty * numRate),
      };
      return { ...prev, [catKey]: list };
    });
    setActiveSuggestionIdx(null);
  };

  const handleInsertQuickToken = (index: number, token: string) => {
    if (category === "cement" || category === "rod") return;
    const catKey: OtherBillCategory = category;
    const row = dailyItemsByCategory[catKey]?.[index];
    if (!row) return;
    const refKey = `${catKey}-${row.id}`;
    const inputEl = dailyItemInputRefs.current[refKey];
    const currentVal = row.item_name || "";

    let nextVal = currentVal;
    if (inputEl && typeof inputEl.selectionStart === "number") {
      const start = inputEl.selectionStart;
      const end = inputEl.selectionEnd ?? start;
      const needSpaceBefore =
        start > 0 && currentVal[start - 1] !== " " && token !== "×" && token !== "*";
      const insertStr = `${needSpaceBefore ? " " : ""}${token} `;
      nextVal = currentVal.slice(0, start) + insertStr + currentVal.slice(end);
      handleDailyItemChange(index, "item_name", nextVal);
      requestAnimationFrame(() => {
        inputEl.focus();
        const cursor = start + insertStr.length;
        inputEl.setSelectionRange(cursor, cursor);
      });
    } else {
      const trimmed = currentVal.trimEnd();
      nextVal = trimmed ? `${trimmed} ${token} ` : `${token} `;
      handleDailyItemChange(index, "item_name", nextVal);
      inputEl?.focus();
    }
    setActiveSuggestionIdx(index);
  };

  const handleAutoSaveProductOnBlur = (row: DailyItemInput) => {
    if (category === "cement" || category === "rod") return;
    const name = row.item_name.trim();
    if (name.length < 2) return;
    const saved = upsertSavedProduct({
      name,
      brand: row.brand.trim() || undefined,
      unit: row.unit.trim() || DEFAULT_UNITS[category],
      rate: parseFloat(row.rate) || 0,
      category,
    });
    if (saved) setSavedCatalogVersion((v) => v + 1);
  };

  const handleAddDailyItem = () => {
    if (category === "cement" || category === "rod") return;
    const catKey: OtherBillCategory = category;
    setDailyItemsByCategory((prev) => ({
      ...prev,
      [catKey]: [
        ...(prev[catKey] || []),
        createEmptyOtherItem(catKey, (prev[catKey]?.length || 0) + 1),
      ],
    }));
  };

  const handleRemoveDailyItem = (index: number) => {
    if (category === "cement" || category === "rod") return;
    const catKey: OtherBillCategory = category;
    setDailyItemsByCategory((prev) => {
      const list = prev[catKey] || [];
      if (list.length > 1) {
        return { ...prev, [catKey]: list.filter((_, i) => i !== index) };
      }
      return { ...prev, [catKey]: [createEmptyOtherItem(catKey, 1)] };
    });
  };

  // Calculations (matched 1-to-1 with Sales Bill engine)
  const cementTotal = round2(cementItems.reduce((acc, it) => acc + (it.amount || 0), 0));
  const totalCementBags = cementItems.reduce((acc, it) => acc + (parseFloat(it.bags) || 0), 0);

  const rodTotal = round2(rodItems.reduce((acc, it) => acc + (it.amount || 0), 0));
  const totalRodKg = rodItems
    .filter((it) => it.unit === "KG")
    .reduce((acc, it) => acc + (parseFloat(it.kg) || 0), 0);
  const totalRodPcs = rodItems
    .filter((it) => it.unit === "PCS")
    .reduce((acc, it) => acc + (parseFloat(it.kg) || 0), 0);

  const otherCategoryTotals = useMemo(() => {
    const totals = {} as Record<OtherBillCategory, number>;
    for (const catKey of OTHER_BILL_CATEGORIES) {
      totals[catKey] = round2(
        (dailyItemsByCategory[catKey] || []).reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
      );
    }
    return totals;
  }, [dailyItemsByCategory]);

  const categoryTotalsMap = useMemo<Partial<Record<BillCategory, number>>>(
    () => ({
      cement: cementTotal,
      rod: rodTotal,
      ...otherCategoryTotals,
    }),
    [cementTotal, rodTotal, otherCategoryTotals]
  );

  const getCategoryEnteredTotal = (catId: BillCategory) => {
    if (catId === "cement") return cementTotal;
    if (catId === "rod") return rodTotal;
    return otherCategoryTotals[catId] || 0;
  };

  const lLoadingQtyNum = parseFloat(labourLoadingQty) || 0;
  const lLoadingRateNum = parseFloat(labourLoadingRate) || 0;
  const lLoadingAmt = round2(lLoadingQtyNum * lLoadingRateNum);

  const lUnloadingQtyNum = parseFloat(labourUnloadingQty) || 0;
  const lUnloadingRateNum = parseFloat(labourUnloadingRate) || 0;
  const lUnloadingAmt = round2(lUnloadingQtyNum * lUnloadingRateNum);

  const lExtraQtyNum = parseFloat(labourExtraLoadQty) || 0;
  const lExtraRateNum = parseFloat(labourExtraLoadRate) || 0;
  const lExtraAmt = round2(lExtraQtyNum * lExtraRateNum);

  const staffStockQtyNum = parseFloat(staffStockQty) || 0;
  const staffStockRateNum = parseFloat(staffStockRate) || 0;
  const staffStockAmt = round2(staffStockQtyNum * staffStockRateNum);

  const totalLabourAmount = round2(lLoadingAmt + lUnloadingAmt + lExtraAmt);
  const tCharge = round2(parseFloat(transportCharge) || 0);

  const returnSummary = useMemo(
    () =>
      calculateSalesBillTotals({
        categoryTotals: categoryTotalsMap,
        labourLoading: lLoadingAmt,
        labourUnloading: lUnloadingAmt,
        labourExtraLoad: lExtraAmt,
        staffStockCharges: staffStockAmt,
        transportCharges: tCharge,
        dynamicDiscounts: [],
        enableRoundOff,
      }),
    [categoryTotalsMap, lLoadingAmt, lUnloadingAmt, lExtraAmt, staffStockAmt, tCharge, enableRoundOff]
  );

  const goodsSubtotal = returnSummary.all_categories_goods_total;
  const categoriesSubtotal = returnSummary.categories_subtotal;
  const grandTotalBeforeRoundOff = returnSummary.grand_total_before_round_off;
  const roundOffAmount = returnSummary.round_off_amount;
  const grandTotal = returnSummary.final_invoice_total;

  const currentDailySubtotal =
    category !== "cement" && category !== "rod" ? otherCategoryTotals[category] || 0 : 0;

  const previewReturnNumber = useMemo(
    () =>
      editingReturn
        ? editingReturn.return_number
        : generateSalesReturnNumber(category, allReturns),
    [editingReturn, category, allReturns]
  );

  const catConfig = getCategoryConfig(category);

  const getCategoryIcon = (catId: string) => {
    switch (catId) {
      case "mix":
        return <Layers className="w-4 h-4 shrink-0" />;
      case "cement":
        return <ShieldCheck className="w-4 h-4 shrink-0" />;
      case "rod":
        return <Hammer className="w-4 h-4 shrink-0" />;
      case "daily":
        return <Zap className="w-4 h-4 shrink-0" />;
      case "plumbing":
        return <Droplets className="w-4 h-4 shrink-0" />;
      case "hardware":
        return <Wrench className="w-4 h-4 shrink-0" />;
      case "paints":
        return <Paintbrush className="w-4 h-4 shrink-0" />;
      case "machinery":
        return <Settings className="w-4 h-4 shrink-0" />;
      case "ceramic":
        return <Bath className="w-4 h-4 shrink-0" />;
      default:
        return <FileText className="w-4 h-4 shrink-0" />;
    }
  };

  const handleCreateQuickCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;

    const newC = createCustomer({
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim() || "0000000000",
      address: newCustomerAddress.trim() || undefined,
      opening_balance: toSignedOpeningBalance(newCustomerBalance, newCustomerBalanceType),
      is_unidentified: newCustomerIsUnidentified,
    });

    setCustomers(getCustomers());
    setSelectedCustomerId(newC.id);
    setCustomerSearch(newC.name);
    setShowAddCustomerModal(false);
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewCustomerAddress("");
    setNewCustomerBalance("0");
    setNewCustomerBalanceType("remaining");
    setNewCustomerIsUnidentified(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSyncConfirmed(false);
    setSyncErrorMsg(null);

    if (!selectedCustomerId || !selectedCustomer) {
      setError("Please select or create a Customer / Party first.");
      return;
    }

    const dateCheck = validateTransactionDate(returnDate, { label: "Return Date" });
    if (!dateCheck.ok) {
      setError(dateCheck.error || "Invalid return date.");
      return;
    }

    const validCement = cementItems.filter((it) => (parseFloat(it.bags) || 0) > 0);
    const validRod = rodItems.filter((it) => (parseFloat(it.kg) || 0) > 0);
    const validOthersByCategory: Array<{ cat: OtherBillCategory; items: DailyItemInput[] }> = [];

    for (const catKey of OTHER_BILL_CATEGORIES) {
      const entered = (dailyItemsByCategory[catKey] || []).filter(
        (it) => it.item_name.trim() !== "" || (parseFloat(it.qty) || 0) > 0
      );
      if (entered.length > 0) {
        for (const it of entered) {
          if (!it.item_name.trim()) {
            const cName = getCategoryConfig(catKey).label;
            setError(`Please enter an Item Description in ${cName}.`);
            return;
          }
          if ((parseFloat(it.qty) || 0) <= 0) {
            const cName = getCategoryConfig(catKey).label;
            setError(`Quantity must be greater than 0 for "${it.item_name}" in ${cName}.`);
            return;
          }
        }
        validOthersByCategory.push({ cat: catKey, items: entered });
      }
    }

    const totalEnteredCount =
      validCement.length +
      validRod.length +
      validOthersByCategory.reduce((s, g) => s + g.items.length, 0);

    if (totalEnteredCount === 0 && grandTotal <= 0) {
      setError("Please enter at least one returned item before posting the sales return.");
      return;
    }

    if (validOthersByCategory.length > 0) {
      const toSave = validOthersByCategory.flatMap(({ cat, items }) =>
        items.map((it) => ({
          name: it.item_name.trim(),
          brand: it.brand.trim() || undefined,
          unit: it.unit.trim() || DEFAULT_UNITS[cat],
          rate: parseFloat(it.rate) || 0,
          category: cat,
          incrementUsage: true,
        }))
      );
      upsertSavedProductsBatch(toSave);
      setSavedCatalogVersion((v) => v + 1);
    }

    setIsSubmitting(true);

    try {
      const billRefId = editingReturn?.id || linkedBill?.id || `ret-${Date.now()}`;
      const returnItems: BillItem[] = [];

      validCement.forEach((it, idx) => {
        returnItems.push({
          id: `item-cem-${Date.now()}-${idx}`,
          bill_id: billRefId,
          item_name: `${it.brand} Cement`,
          brand: it.brand,
          item_category: "cement",
          quantity: parseFloat(it.bags) || 0,
          unit: "Bags",
          unit_price: parseFloat(it.rate) || 0,
          total_amount: it.amount,
        });
      });

      validRod.forEach((it, idx) => {
        const unitLabel = it.unit === "PCS" ? "PCS" : "KG";
        returnItems.push({
          id: `item-rod-${Date.now()}-${idx}`,
          bill_id: billRefId,
          item_name: `${it.size} Rod${it.brand ? ` (${it.brand})` : ""}`,
          brand: it.brand || undefined,
          item_category: "rod",
          quantity: parseFloat(it.kg) || 0,
          unit: unitLabel,
          unit_price: parseFloat(it.rate) || 0,
          total_amount: it.amount,
        });
      });

      validOthersByCategory.forEach(({ cat, items }) => {
        items.forEach((it, idx) => {
          returnItems.push({
            id: `item-${cat}-${Date.now()}-${idx}`,
            bill_id: billRefId,
            item_name: it.item_name.trim(),
            brand: it.brand.trim() || undefined,
            item_category: cat,
            quantity: parseFloat(it.qty) || 0,
            unit: it.unit.trim() || DEFAULT_UNITS[cat],
            unit_price: parseFloat(it.rate) || 0,
            total_amount: it.amount,
          });
        });
      });

      let primaryCategory: BillCategory = category;
      if (getCategoryEnteredTotal(category) <= 0) {
        if (validCement.length > 0) primaryCategory = "cement";
        else if (validRod.length > 0) primaryCategory = "rod";
        else if (validOthersByCategory.length > 0) primaryCategory = validOthersByCategory[0].cat;
      }

      if (lLoadingAmt > 0) {
        returnItems.push({
          id: `item-ll-${Date.now()}`,
          bill_id: billRefId,
          item_name: `Labour Loading (${lLoadingQtyNum} Qty)`,
          item_category: primaryCategory,
          quantity: lLoadingQtyNum || 1,
          unit: "SERVICE",
          unit_price: lLoadingRateNum || lLoadingAmt,
          total_amount: lLoadingAmt,
        });
      }
      if (lUnloadingAmt > 0) {
        returnItems.push({
          id: `item-lu-${Date.now()}`,
          bill_id: billRefId,
          item_name: `Labour Unloading (${lUnloadingQtyNum} Qty)`,
          item_category: primaryCategory,
          quantity: lUnloadingQtyNum || 1,
          unit: "SERVICE",
          unit_price: lUnloadingRateNum || lUnloadingAmt,
          total_amount: lUnloadingAmt,
        });
      }
      if (lExtraAmt > 0) {
        returnItems.push({
          id: `item-le-${Date.now()}`,
          bill_id: billRefId,
          item_name: `Labour Extra Load (${lExtraQtyNum} Qty)`,
          item_category: primaryCategory,
          quantity: lExtraQtyNum || 1,
          unit: "SERVICE",
          unit_price: lExtraRateNum || lExtraAmt,
          total_amount: lExtraAmt,
        });
      }
      if (staffStockAmt > 0) {
        returnItems.push({
          id: `item-ss-${Date.now()}`,
          bill_id: billRefId,
          item_name: `Staff & Stock Charges (${staffStockQtyNum} Qty)`,
          item_category: primaryCategory,
          quantity: staffStockQtyNum || 1,
          unit: "SERVICE",
          unit_price: staffStockRateNum || staffStockAmt,
          total_amount: staffStockAmt,
        });
      }
      if (tCharge > 0) {
        returnItems.push({
          id: `item-tr-${Date.now()}`,
          bill_id: billRefId,
          item_name: "Transport & Delivery Charges",
          item_category: primaryCategory,
          quantity: 1,
          unit: "SERVICE",
          unit_price: tCharge,
          total_amount: tCharge,
        });
      }

      const cementDetailsPayload =
        validCement.length > 0
          ? {
              cement_type: validCement.map((c) => c.brand).join(", "),
              qty_bags: totalCementBags,
              unit_rate: totalCementBags > 0 ? round2(cementTotal / totalCementBags) : 0,
              amount: cementTotal,
            }
          : undefined;

      const rodDetailsPayload =
        validRod.length > 0
          ? {
              rod_size: validRod.map((r) => `${r.size} (${r.unit})`).join(", "),
              qty_kg: round2(totalRodKg + totalRodPcs),
              rate_per_kg:
                totalRodKg + totalRodPcs > 0
                  ? round2(rodTotal / (totalRodKg + totalRodPcs))
                  : 0,
              amount: rodTotal,
            }
          : undefined;

      const dailyDetailsPayload =
        validOthersByCategory.length > 0
          ? {
              item_type: validOthersByCategory
                .map(({ cat }) => getCategoryConfig(cat).label)
                .join(", "),
              amount: validOthersByCategory.reduce(
                (s, g) => s + (otherCategoryTotals[g.cat] || 0),
                0
              ),
            }
          : undefined;

      const labourDetailsPayload: LabourDetails | undefined =
        totalLabourAmount > 0 || staffStockAmt > 0
          ? {
              loading:
                lLoadingAmt > 0 || lLoadingQtyNum > 0
                  ? { qty: lLoadingQtyNum, rate: lLoadingRateNum, total: lLoadingAmt }
                  : undefined,
              unloading:
                lUnloadingAmt > 0 || lUnloadingQtyNum > 0
                  ? { qty: lUnloadingQtyNum, rate: lUnloadingRateNum, total: lUnloadingAmt }
                  : undefined,
              extra_load:
                lExtraAmt > 0 || lExtraQtyNum > 0
                  ? { qty: lExtraQtyNum, rate: lExtraRateNum, total: lExtraAmt }
                  : undefined,
              staff_stock:
                staffStockAmt > 0 || staffStockQtyNum > 0
                  ? { qty: staffStockQtyNum, rate: staffStockRateNum, total: staffStockAmt }
                  : undefined,
              total_labour: totalLabourAmount,
            }
          : undefined;

      const itemTypeLabel =
        primaryCategory === "cement"
          ? "CEMENT"
          : primaryCategory === "rod"
            ? "ROD"
            : getCategoryConfig(primaryCategory).label.toUpperCase();

      const returnPayload: Omit<SalesReturn, "id" | "created_at" | "return_number"> = {
        return_date: dateCheck.ymd,
        customer_id: selectedCustomer.id,
        customer_name: selectedCustomer.name,
        return_category: primaryCategory,
        item_type: itemTypeLabel,
        original_bill_id: linkedBill?.id,
        original_bill_number: linkedBill?.bill_number,
        items: returnItems,
        cement_details: cementDetailsPayload,
        rod_details: rodDetailsPayload,
        daily_details: dailyDetailsPayload,
        labour_details: labourDetailsPayload,
        labour_amount: totalLabourAmount,
        transport_amount: tCharge,
        staff_stock_amount: staffStockAmt,
        subtotal: goodsSubtotal,
        categories_subtotal: categoriesSubtotal,
        grand_total_before_round_off: grandTotalBeforeRoundOff,
        round_off_amount: roundOffAmount,
        final_invoice_total: grandTotal,
        amount: grandTotal,
        status: editingReturn?.status || "approved",
        is_verified: editingReturn?.is_verified ?? true,
        is_imported: editingReturn?.is_imported ?? false,
        reason:
          reason.trim() ||
          (linkedBill
            ? `Sales Return against Bill #${linkedBill.bill_number}`
            : `Direct Sales Return (${getCategoryConfig(primaryCategory).label})`),
      };

      let resultReturn: SalesReturn;
      if (editingReturn) {
        const res = updateSalesReturn(editingReturn.id, returnPayload, "Admin User");
        if (!res.success || !res.salesReturn) {
          setError(res.error || "Failed to update sales return.");
          setIsSubmitting(false);
          return;
        }
        resultReturn = res.salesReturn;
      } else {
        resultReturn = createSalesReturn(
          {
            ...returnPayload,
            return_number: previewReturnNumber,
          },
          "Admin User"
        );
      }

      await flushPendingErpSync();
      const postSync = getErpSyncStatus();
      setLiveSyncStatus(postSync);
      if (postSync.state === "error") {
        setSyncErrorMsg(
          postSync.error ||
            "Saved locally, but Supabase cloud sync failed. Check your connection or Retry Sync."
        );
      } else {
        setSyncConfirmed(true);
      }

      setAllReturns(getReturns());
      setSavedReturn(resultReturn);
      refreshMasterCatalogs();
      setIsSubmitting(false);
    } catch (err) {
      console.error(err);
      setError("Failed to save sales return. Please check your entries.");
      setIsSubmitting(false);
    }
  };

  // Success Receipt Screen (Sales Bill Parity)
  if (savedReturn) {
    const isSynced = syncConfirmed && !syncErrorMsg;
    const savedCategory = inferCategoryFromReturn(savedReturn);
    const savedAmount = Number(savedReturn.amount) || 0;

    return (
      <div className="max-w-3xl mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">
            {editingReturn ? "Sales Return Updated!" : "Sales Return Recorded & Customer Credited!"}
          </h2>
          <p className="text-slate-600 mt-1 text-sm">
            Return Voucher{" "}
            <span className="font-mono font-bold text-slate-900">
              #{savedReturn.return_number}
            </span>{" "}
            for <span className="font-semibold text-slate-900">{savedReturn.customer_name}</span>
          </p>

          <div className="mt-3 flex justify-center">
            {isSynced ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <Cloud className="w-3.5 h-3.5" />
                Saved to Supabase Database (Synced across all devices)
              </span>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {syncErrorMsg || "Pending Supabase Cloud Save"}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await flushPendingErpSync();
                    const st = getErpSyncStatus();
                    setLiveSyncStatus(st);
                    if (st.state !== "error") {
                      setSyncConfirmed(true);
                      setSyncErrorMsg(null);
                    } else {
                      setSyncErrorMsg(st.error || "Sync still failing");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Retry Save to Supabase
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 mb-6 text-left space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Customer / Party:</span>
            <span className="font-bold text-slate-900">{savedReturn.customer_name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Primary Category:</span>
            <span className="font-semibold text-blue-700">
              {getCategoryConfig(savedCategory).label}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Return Date:</span>
            <span className="font-medium text-slate-900">{formatDate(savedReturn.return_date)}</span>
          </div>
          {savedReturn.original_bill_number && (
            <div className="flex justify-between">
              <span className="text-slate-500">Against Original Bill:</span>
              <span className="font-mono font-bold text-slate-800">
                #{savedReturn.original_bill_number}
              </span>
            </div>
          )}

          {savedReturn.items && savedReturn.items.length > 0 && (
            <div className="pt-2 border-t border-slate-200">
              <div className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                Returned Items &amp; Charges
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                {savedReturn.items.map((it, i) => (
                  <div key={i} className="flex justify-between text-xs text-slate-700">
                    <span className="font-medium">
                      {it.item_name}{" "}
                      <span className="text-slate-400">
                        ({it.quantity} {it.unit} × ₹{it.unit_price})
                      </span>
                    </span>
                    <span className="font-semibold">{formatCurrency(it.total_amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Sum of All Categories &amp; Charges:</span>
              <span className="font-semibold text-slate-900">
                {formatCurrency(savedReturn.categories_subtotal ?? savedAmount)}
              </span>
            </div>
            {(savedReturn.round_off_amount ?? 0) !== 0 && (
              <div className="flex justify-between">
                <span>Round Off:</span>
                <span className="font-mono font-semibold text-slate-900">
                  {(savedReturn.round_off_amount ?? 0) >= 0 ? "+" : ""}
                  {(savedReturn.round_off_amount ?? 0).toFixed(2)}
                </span>
              </div>
            )}
          </div>

          <div className="flex justify-between text-base pt-2 border-t border-slate-200">
            <span className="font-bold text-slate-900">Total Return Credit (Ledger −):</span>
            <span className="font-extrabold text-emerald-700">
              −{formatCurrency(savedAmount)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 justify-center">
          <Link
            href={`/returns/new?edit=${savedReturn.id}`}
            onClick={() => {
              setSavedReturn(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold rounded-xl text-sm transition-colors"
          >
            <Edit3 className="w-4 h-4" /> Edit Return
          </Link>
          <button
            type="button"
            onClick={() => {
              setSavedReturn(null);
              setEditingReturn(null);
              setSelectedBillId("");
              setShowBillItemsPanel(false);
              setCementItems([
                {
                  id: `c-${Date.now()}`,
                  brand: cementBrands.find((b) => b.isActive)?.name || "LNT",
                  bags: "",
                  rate: cementBrands.find((b) => b.isActive)?.defaultRate
                    ? String(cementBrands.find((b) => b.isActive)?.defaultRate)
                    : "",
                  amount: 0,
                },
              ]);
              setRodItems([
                {
                  id: `r-${Date.now()}`,
                  size: rodSizes.find((s) => s.isActive)?.size || "10mm",
                  brand: "",
                  unit: "KG",
                  kg: "",
                  rate: rodSizes.find((s) => s.isActive)?.defaultRate
                    ? String(rodSizes.find((s) => s.isActive)?.defaultRate)
                    : "",
                  amount: 0,
                },
              ]);
              setDailyItemsByCategory(createInitialDailyMap());
              setLabourLoadingQty("");
              setLabourLoadingRate("");
              setLabourUnloadingQty("");
              setLabourUnloadingRate("");
              setLabourExtraLoadQty("");
              setLabourExtraLoadRate("");
              setStaffStockQty("");
              setStaffStockRate("");
              setTransportCharge("");
              setReason("");
              setReturnDate(getTodayDateString());
              router.replace("/returns/new");
            }}
            className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-sm transition-colors cursor-pointer"
          >
            + Record Another Return
          </button>
          <Link
            href="/returns"
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm transition-colors shadow-sm"
          >
            View Sales Returns Register
          </Link>
        </div>
      </div>
    );
  }

  const todayYmd = getTodayDateString();
  const isCurrentlySyncing = liveSyncStatus.state === "syncing";

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-16">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/returns"
            className="p-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {editingReturn
                  ? `Edit Sales Return #${editingReturn.return_number}`
                  : "Record New Sales Return"}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <RotateCcw className="w-3 h-3" /> Credit Note #{previewReturnNumber}
              </span>
            </div>
            <p className="text-slate-500 text-xs sm:text-sm">
              Restore returned inventory stock, record return labour/transport charges, and credit customer ledger balance.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {isCurrentlySyncing ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
              <RefreshCw className="w-3 h-3 animate-spin" /> Syncing to Supabase...
            </span>
          ) : liveSyncStatus.state === "error" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" /> Sync Issue
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
              <Cloud className="w-3.5 h-3.5" /> Supabase Synced
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="p-1 hover:bg-red-100 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* SECTION 1: SELECT PRODUCT CATEGORY (FIRST — identical to Sales Bill) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              1. Select Return Product Category *
            </label>
            <span className="text-[11px] text-slate-400">
              Each category keeps its own independent items &amp; totals
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {BILL_CATEGORIES.map((cat) => {
              const isSelected = category === cat.id;
              const catEnteredTotal = getCategoryEnteredTotal(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setActiveSuggestionIdx(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-100"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-300"
                  }`}
                >
                  {getCategoryIcon(cat.id)}
                  <span>{cat.label}</span>
                  {catEnteredTotal > 0 && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {formatCurrency(catEnteredTotal)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SECTION 2: COMPACT 12-COLUMN RETURN HEADER CARD (Date | Customer / Party | Link Original Bill) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Column 1: Return Date (lg:col-span-2) */}
            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                Return Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={returnDate}
                max={todayYmd}
                onChange={(e) => {
                  setReturnDate(e.target.value);
                  setError(null);
                }}
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-slate-900 font-semibold text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1 truncate">
                Default today ({todayYmd})
              </p>
            </div>

            {/* Column 2: Customer / Party Name (lg:col-span-6) */}
            <div className="lg:col-span-6" ref={dropdownRef}>
              <div className="flex items-center justify-between gap-2 whitespace-nowrap mb-1.5">
                <label className="text-xs font-bold text-slate-700 truncate">
                  Customer / Party Name <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSelectUnknownCustomer}
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                      selectedCustomer?.is_unidentified
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200"
                    }`}
                  >
                    ⚡ Retail (UNKNOWN)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddCustomerModal(true)}
                    className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3 h-3" /> New Party
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={customerSearch}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setIsDropdownOpen(true);
                    if (selectedCustomer && e.target.value !== selectedCustomer.name) {
                      setSelectedCustomerId("");
                    }
                  }}
                  placeholder="e.g. Sahu, Shree, Saroj, Ramesh, Gupta..."
                  className={`w-full h-10 pl-9 pr-9 rounded-xl border text-sm font-medium outline-none transition-all ${
                    selectedCustomer
                      ? "bg-emerald-50/40 border-emerald-400 text-slate-900 font-semibold focus:ring-2 focus:ring-emerald-200"
                      : "bg-white border-slate-200 text-slate-900 focus:ring-2 focus:ring-blue-500"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen((o) => !o)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>

                {isDropdownOpen && (
                  <div className="absolute z-40 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {filteredCustomers.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        No party matched &ldquo;{customerSearch}&rdquo;.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setNewCustomerName(customerSearch);
                            setShowAddCustomerModal(true);
                            setIsDropdownOpen(false);
                          }}
                          className="text-blue-600 font-bold underline ml-1"
                        >
                          + Create &ldquo;{customerSearch}&rdquo;
                        </button>
                      </div>
                    ) : (
                      filteredCustomers.map((c) => {
                        const active = c.id === selectedCustomerId;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleSelectCustomer(c)}
                            className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                              active ? "bg-blue-50" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                                {c.name}
                                {c.is_unidentified && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                    RETAIL
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {c.code ? `${c.code} • ` : ""}
                                {c.phone || "No Phone"}
                                {c.address ? ` • ${c.address}` : ""}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div
                                className={`font-bold text-xs ${
                                  c.current_balance > 0
                                    ? "text-rose-600"
                                    : c.current_balance < 0
                                      ? "text-emerald-600"
                                      : "text-slate-500"
                                }`}
                              >
                                {c.current_balance >= 0 ? "Due " : "Adv "}
                                {formatCurrency(Math.abs(c.current_balance))}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {selectedCustomer && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    Current Ledger:{" "}
                    <strong
                      className={
                        selectedCustomer.current_balance > 0
                          ? "text-rose-600"
                          : "text-emerald-700"
                      }
                    >
                      {formatCurrency(Math.abs(selectedCustomer.current_balance))}{" "}
                      {selectedCustomer.current_balance >= 0 ? "Receivable Due" : "Advance"}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            {/* Column 3: Optional Original Bill Link (lg:col-span-4) */}
            <div className="lg:col-span-4">
              <div className="flex items-center justify-between gap-2 whitespace-nowrap mb-1.5">
                <label className="text-xs font-bold text-slate-700 truncate">
                  Link Sold Invoice (Optional)
                </label>
                {linkedBill && (
                  <button
                    type="button"
                    onClick={() => setShowBillItemsPanel((v) => !v)}
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors cursor-pointer shrink-0"
                  >
                    {showBillItemsPanel ? "Hide Items" : "Pick Bill Items"}
                  </button>
                )}
              </div>
              <select
                value={selectedBillId}
                onChange={(e) => {
                  const bId = e.target.value;
                  setSelectedBillId(bId);
                  if (bId) {
                    const b = bills.find((item) => item.id === bId);
                    if (b) {
                      if (!selectedCustomerId) {
                        const c = customers.find((cust) => cust.id === b.customer_id);
                        if (c) handleSelectCustomer(c);
                      }
                      setShowBillItemsPanel(true);
                    }
                  } else {
                    setShowBillItemsPanel(false);
                  }
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-slate-800 text-xs sm:text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Direct Return (No Bill Link) --</option>
                {customerBills.map((b) => (
                  <option key={b.id} value={b.id}>
                    #{b.bill_number} • {formatDate(b.bill_date)} •{" "}
                    {formatCurrency(b.total_amount)} ({getCategoryConfig(b.bill_category).prefix})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Linked Bill Picker Bar inside Section 2 */}
          {linkedBill && (
            <div className="mt-3 pt-3 border-t border-slate-100">
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-blue-900">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    Linked Invoice: <strong>#{linkedBill.bill_number}</strong> (
                    {formatDate(linkedBill.bill_date)}) — Total{" "}
                    <strong>{formatCurrency(linkedBill.total_amount)}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadAllBillItems(linkedBill)}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    + Pull All Sold Items
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBillId("");
                      setShowBillItemsPanel(false);
                    }}
                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg font-semibold cursor-pointer"
                  >
                    Unlink
                  </button>
                </div>
              </div>

              {showBillItemsPanel && linkedBill.items && linkedBill.items.length > 0 && (
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {linkedBill.items
                    .filter((it) => it.unit !== "SERVICE")
                    .map((soldIt, i) => (
                      <div
                        key={soldIt.id || i}
                        className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 truncate">{soldIt.item_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {soldIt.quantity} {soldIt.unit} × ₹{soldIt.unit_price} ={" "}
                            <span className="font-semibold text-slate-700">
                              {formatCurrency(soldIt.total_amount)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddBillItemToReturn(soldIt)}
                          className="shrink-0 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                        >
                          + Return
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 3: CATEGORY-SPECIFIC ITEM ENTRY (Isolated State Per Category) */}
        {category === "cement" && (
          <div className="bg-white border border-emerald-200 rounded-2xl shadow-sm overflow-hidden">
            {/* Emerald Card Header */}
            <div className="px-4 sm:px-5 py-3 bg-emerald-50/70 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                  Cement Return Specifications (Manual Entry)
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  {cementItems.length} {cementItems.length === 1 ? "Brand" : "Brands"}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-extrabold text-slate-800 font-mono">
                  RETURN NO: {previewReturnNumber}
                </span>
                {(userRole === "admin" || userRole === "owner") && (
                  <button
                    type="button"
                    onClick={() => setShowCementManagerModal(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" /> Manage Brands
                  </button>
                )}
              </div>
            </div>

            {/* Live Godown Stock Check Strip */}
            {cementStockSummaryByBrand.length > 0 && (
              <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <PackageCheck className="w-4 h-4 text-emerald-600" />
                  <span>Godown Stock Check (After Return Restore)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {cementStockSummaryByBrand.map((row) => (
                    <div key={row.key} className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          row.available <= 0
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        Avail {row.brand}: {row.available} Bags
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        + {row.returning} Return → After Return: {row.afterReturn} Bags
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Desktop Cement Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-4 w-10">#</th>
                    <th className="py-2.5 px-3">Cement Brand *</th>
                    <th className="py-2.5 px-3 w-44">Return Qty (Bags) *</th>
                    <th className="py-2.5 px-3 w-44">Unit Rate / Bag (₹) *</th>
                    <th className="py-2.5 px-4 text-right w-40">Item Credit (₹)</th>
                    <th className="py-2.5 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {cementItems.map((item, idx) => {
                    const stats = cementStockLookup[(item.brand || "").trim().toUpperCase()];
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-4 font-bold text-slate-400 text-xs">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <select
                            value={item.brand}
                            onChange={(e) => handleCementItemChange(idx, "brand", e.target.value)}
                            className="w-full max-w-xs h-9 px-3 rounded-lg border border-slate-200 bg-white font-bold text-slate-900 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                          >
                            {cementBrands
                              .filter((b) => b.isActive)
                              .map((b) => (
                                <option key={b.id} value={b.name}>
                                  {b.name}
                                </option>
                              ))}
                            {!cementBrands.some((b) => b.name === item.brand) && (
                              <option value={item.brand}>{item.brand}</option>
                            )}
                          </select>
                          {stats && (
                            <div className="mt-1 text-[11px] font-semibold text-slate-500 flex items-center gap-2">
                              <span>Avail: {stats.available} Bags</span>
                              <span>•</span>
                              <span className="text-emerald-700 font-bold">
                                After Return: {stats.afterReturn} Bags
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="e.g. 10"
                            value={item.bags}
                            onChange={(e) => handleCementItemChange(idx, "bags", e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              placeholder="0.00"
                              value={item.rate}
                              onChange={(e) => handleCementItemChange(idx, "rate", e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddCementItem();
                                }
                              }}
                              className="w-full h-9 pl-7 pr-3 rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-extrabold text-slate-900 tabular-nums">
                          {item.amount.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveCementItem(idx)}
                            title="Remove row"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cement Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {cementItems.map((item, idx) => {
                const stats = cementStockLookup[(item.brand || "").trim().toUpperCase()];
                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500">Cement Brand #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCementItem(idx)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <select
                      value={item.brand}
                      onChange={(e) => handleCementItemChange(idx, "brand", e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 font-bold text-slate-900 text-sm"
                    >
                      {cementBrands
                        .filter((b) => b.isActive)
                        .map((b) => (
                          <option key={b.id} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                      {!cementBrands.some((b) => b.name === item.brand) && (
                        <option value={item.brand}>{item.brand}</option>
                      )}
                    </select>
                    {stats && (
                      <div className="text-xs text-slate-500 flex justify-between">
                        <span>Avail: {stats.available} Bags</span>
                        <span className="text-emerald-700 font-bold">
                          After Return: {stats.afterReturn} Bags
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-slate-500">Bags *</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Qty"
                          value={item.bags}
                          onChange={(e) => handleCementItemChange(idx, "bags", e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 font-bold text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-500">Rate / Bag (₹)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Rate"
                          value={item.rate}
                          onChange={(e) => handleCementItemChange(idx, "rate", e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 font-bold text-sm text-right"
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-slate-700 pt-1">
                      <span>Item Credit:</span>
                      <span className="text-emerald-700">{formatCurrency(item.amount)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddCementItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Another Brand
              </button>
              <div className="px-3.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs sm:text-sm font-bold text-slate-800">
                Total: <span className="text-emerald-700">{totalCementBags} Bags</span>
                <span className="mx-2 text-slate-300">|</span>
                Subtotal: <span className="text-emerald-700">{formatCurrency(cementTotal)}</span>
              </div>
            </div>
          </div>
        )}

        {category === "rod" && (
          <div className="bg-white border border-amber-200 rounded-2xl shadow-sm overflow-hidden">
            {/* Amber Header */}
            <div className="px-4 sm:px-5 py-3 bg-amber-50/70 border-b border-amber-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                  Rod / Steel Return Specifications (Manual Entry)
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                  {rodItems.length} {rodItems.length === 1 ? "Size" : "Sizes"}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[11px] font-extrabold text-slate-800 font-mono">
                  RETURN NO: {previewReturnNumber}
                </span>
                {(userRole === "admin" || userRole === "owner") && (
                  <button
                    type="button"
                    onClick={() => setShowRodManagerModal(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" /> Manage Sizes
                  </button>
                )}
              </div>
            </div>

            {/* Desktop Rod Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-4 w-10">#</th>
                    <th className="py-2.5 px-3">Rod Diameter / Size *</th>
                    <th className="py-2.5 px-3">Brand</th>
                    <th className="py-2.5 px-3 w-24">Unit</th>
                    <th className="py-2.5 px-3 w-36">Return Qty *</th>
                    <th className="py-2.5 px-3 w-40">Rate / Unit (₹) *</th>
                    <th className="py-2.5 px-4 text-right w-36">Item Credit (₹)</th>
                    <th className="py-2.5 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rodItems.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-4 font-bold text-slate-400 text-xs">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <select
                          value={item.size}
                          onChange={(e) => handleRodItemChange(idx, "size", e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white font-bold text-slate-900 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          {rodSizes
                            .filter((r) => r.isActive)
                            .map((r) => (
                              <option key={r.id} value={r.size}>
                                {r.size}
                              </option>
                            ))}
                          {!rodSizes.some((r) => r.size === item.size) && (
                            <option value={item.size}>{item.size}</option>
                          )}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          placeholder="e.g. MSP, Jindal"
                          value={item.brand}
                          onChange={(e) => handleRodItemChange(idx, "brand", e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={item.unit}
                          onChange={(e) => handleRodItemChange(idx, "unit", e.target.value)}
                          className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white font-bold text-slate-800 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          <option value="KG">KG</option>
                          <option value="PCS">PCS</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder={item.unit === "PCS" ? "e.g. 12" : "e.g. 150"}
                          value={item.kg}
                          onChange={(e) => handleRodItemChange(idx, "kg", e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-center font-bold text-slate-900 outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">
                            ₹
                          </span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="0.00"
                            value={item.rate}
                            onChange={(e) => handleRodItemChange(idx, "rate", e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddRodItem();
                              }
                            }}
                            className="w-full h-9 pl-7 pr-3 rounded-lg border border-slate-200 bg-white text-right font-bold text-slate-900 outline-none focus:ring-2 focus:ring-amber-500"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-extrabold text-slate-900 tabular-nums">
                        {item.amount.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveRodItem(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Rod Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {rodItems.map((item, idx) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">Rod Line #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRodItem(idx)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={item.size}
                      onChange={(e) => handleRodItemChange(idx, "size", e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-200 font-bold text-sm"
                    >
                      {rodSizes
                        .filter((r) => r.isActive)
                        .map((r) => (
                          <option key={r.id} value={r.size}>
                            {r.size}
                          </option>
                        ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Brand (optional)"
                      value={item.brand}
                      onChange={(e) => handleRodItemChange(idx, "brand", e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={item.unit}
                      onChange={(e) => handleRodItemChange(idx, "unit", e.target.value)}
                      className="h-9 px-2 rounded-lg border border-slate-200 font-bold text-xs"
                    >
                      <option value="KG">KG</option>
                      <option value="PCS">PCS</option>
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Qty"
                      value={item.kg}
                      onChange={(e) => handleRodItemChange(idx, "kg", e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 font-bold text-sm text-center"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Rate ₹"
                      value={item.rate}
                      onChange={(e) => handleRodItemChange(idx, "rate", e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 font-bold text-sm text-right"
                    />
                  </div>
                  <div className="flex justify-between text-xs font-bold text-slate-700 pt-1">
                    <span>Item Credit:</span>
                    <span className="text-amber-700">{formatCurrency(item.amount)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-4 sm:px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddRodItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Another Rod Size
              </button>
              <div className="px-3.5 py-1.5 rounded-xl bg-white border border-amber-200 text-xs sm:text-sm font-bold text-slate-800">
                {totalRodKg > 0 && <span className="mr-2">{totalRodKg.toFixed(2)} KG</span>}
                {totalRodPcs > 0 && <span className="mr-2">{totalRodPcs} PCS</span>}
                <span className="mx-1 text-slate-300">|</span>
                Subtotal: <span className="text-amber-700">{formatCurrency(rodTotal)}</span>
              </div>
            </div>
          </div>
        )}

        {category !== "cement" && category !== "rod" && (
          <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden">
            {/* Blue Header */}
            <div className="px-4 sm:px-5 py-3 bg-blue-50/70 border-b border-blue-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                  {catConfig.label} — Returned Items Entry
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold">
                  {activeDailyItems.length} {activeDailyItems.length === 1 ? "Item" : "Items"}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-blue-700 font-semibold">
                  <Bookmark className="w-3 h-3" /> Auto-saves product names for reuse
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[11px] font-extrabold text-slate-800 font-mono">
                RETURN NO: {previewReturnNumber}
              </span>
            </div>

            {/* Quick Size / Fraction Symbol Bar */}
            <div className="px-4 sm:px-5 py-2 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                Quick Size / Symbol:
              </span>
              {QUICK_SIZE_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const targetIdx = activeSuggestionIdx !== null ? activeSuggestionIdx : 0;
                    handleInsertQuickToken(targetIdx, tok);
                  }}
                  className="px-2 py-0.5 rounded-md bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>

            {/* Desktop Grid Table */}
            <div className="hidden md:block">
              <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <div className="col-span-1">#</div>
                <div className="col-span-4">Item Description *</div>
                <div className="col-span-2">Brand</div>
                <div className="col-span-1">Unit</div>
                <div className="col-span-1 text-center">Qty *</div>
                <div className="col-span-1 text-right">Rate (₹)</div>
                <div className="col-span-2 text-right pr-8">Item Credit (₹)</div>
              </div>

              <div className="divide-y divide-slate-100">
                {activeDailyItems.map((item, idx) => {
                  const filtered = getFilteredSuggestions(item.item_name);
                  const showSug = activeSuggestionIdx === idx && filtered.length > 0;
                  const refKey = `${category}-${item.id}`;
                  return (
                    <div
                      key={item.id}
                      className="grid grid-cols-12 gap-2 px-4 py-2.5 items-center hover:bg-slate-50/40 relative"
                    >
                      <div className="col-span-1 text-xs font-bold text-slate-400">{idx + 1}</div>
                      <div className="col-span-4 relative">
                        <input
                          ref={(el) => {
                            dailyItemInputRefs.current[refKey] = el;
                          }}
                          type="text"
                          placeholder={`Search or type ${catConfig.label} item...`}
                          value={item.item_name}
                          onFocus={() => {
                            setActiveSuggestionIdx(idx);
                            setHighlightedSuggestionIdx(0);
                          }}
                          onBlur={() => {
                            setTimeout(() => {
                              setActiveSuggestionIdx((curr) => (curr === idx ? null : curr));
                            }, 160);
                            handleAutoSaveProductOnBlur(item);
                          }}
                          onChange={(e) => {
                            handleDailyItemChange(idx, "item_name", e.target.value);
                            setActiveSuggestionIdx(idx);
                            setHighlightedSuggestionIdx(0);
                          }}
                          onKeyDown={(e) => {
                            if (!showSug) return;
                            if (e.key === "ArrowDown") {
                              e.preventDefault();
                              setHighlightedSuggestionIdx((p) => (p + 1) % filtered.length);
                            } else if (e.key === "ArrowUp") {
                              e.preventDefault();
                              setHighlightedSuggestionIdx(
                                (p) => (p - 1 + filtered.length) % filtered.length
                              );
                            } else if (e.key === "Enter") {
                              const picked = filtered[highlightedSuggestionIdx];
                              if (picked) {
                                e.preventDefault();
                                handleSelectDailySuggestion(idx, picked);
                              }
                            } else if (e.key === "Escape") {
                              setActiveSuggestionIdx(null);
                            }
                          }}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />

                        {showSug && (
                          <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                            {filtered.map((s, sIdx) => (
                              <div
                                key={`${s.name}-${sIdx}`}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectDailySuggestion(idx, s);
                                }}
                                className={`px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer ${
                                  sIdx === highlightedSuggestionIdx
                                    ? "bg-blue-50"
                                    : "hover:bg-slate-50"
                                }`}
                              >
                                <div className="min-w-0 flex items-center gap-1.5">
                                  <span className="font-bold text-slate-800 truncate">
                                    {s.name}
                                  </span>
                                  {s.brand && (
                                    <span className="text-[10px] text-slate-500">({s.brand})</span>
                                  )}
                                  {s.source === "saved" && (
                                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold">
                                      Saved
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-[11px] font-semibold text-slate-600">
                                    {s.rate > 0 ? `₹${s.rate}` : ""} {s.unit}
                                  </span>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => handleDeleteSavedSuggestion(e, s)}
                                    title="Remove saved suggestion"
                                    className="p-0.5 text-slate-400 hover:text-rose-600 rounded"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="col-span-2">
                        <input
                          type="text"
                          placeholder="Brand"
                          value={item.brand}
                          onChange={(e) => handleDailyItemChange(idx, "brand", e.target.value)}
                          onBlur={() => handleAutoSaveProductOnBlur(item)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="col-span-1">
                        <select
                          value={item.unit}
                          onChange={(e) => handleDailyItemChange(idx, "unit", e.target.value)}
                          className="w-full h-9 px-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {COMMON_ITEM_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                          {!COMMON_ITEM_UNITS.includes(item.unit) && item.unit && (
                            <option value={item.unit}>{item.unit}</option>
                          )}
                        </select>
                      </div>

                      <div className="col-span-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0"
                          value={item.qty}
                          onChange={(e) => handleDailyItemChange(idx, "qty", e.target.value)}
                          className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-center font-bold text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="col-span-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0.00"
                          value={item.rate}
                          onChange={(e) => handleDailyItemChange(idx, "rate", e.target.value)}
                          onBlur={() => handleAutoSaveProductOnBlur(item)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddDailyItem();
                            }
                          }}
                          className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-right font-bold text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="col-span-2 flex items-center justify-end gap-2">
                        <span className="font-extrabold text-slate-900 tabular-nums text-sm">
                          {item.amount.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDailyItem(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mobile Item Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {activeDailyItems.map((item, idx) => (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">Item #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDailyItem(idx)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Item description *"
                    value={item.item_name}
                    onChange={(e) => handleDailyItemChange(idx, "item_name", e.target.value)}
                    onBlur={() => handleAutoSaveProductOnBlur(item)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-semibold text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Brand"
                      value={item.brand}
                      onChange={(e) => handleDailyItemChange(idx, "brand", e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-200 text-xs"
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => handleDailyItemChange(idx, "unit", e.target.value)}
                      className="h-9 px-2 rounded-lg border border-slate-200 font-bold text-xs"
                    >
                      {COMMON_ITEM_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Qty"
                      value={item.qty}
                      onChange={(e) => handleDailyItemChange(idx, "qty", e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-200 font-bold text-sm text-center"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Rate ₹"
                      value={item.rate}
                      onChange={(e) => handleDailyItemChange(idx, "rate", e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-200 font-bold text-sm text-right"
                    />
                  </div>
                  <div className="flex justify-between text-xs font-bold text-slate-700 pt-1">
                    <span>Item Credit:</span>
                    <span className="text-blue-700">{formatCurrency(item.amount)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-4 sm:px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddDailyItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Another Item
              </button>
              <div className="px-3.5 py-1.5 rounded-xl bg-white border border-blue-200 text-xs sm:text-sm font-bold text-slate-800">
                Returned Lines: <span className="text-blue-700">{activeDailyItems.length}</span>
                <span className="mx-2 text-slate-300">|</span>
                Subtotal: <span className="text-blue-700">{formatCurrency(currentDailySubtotal)}</span>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 4: LABOUR, STAFF & TRANSPORT + CREDIT NOTE SUMMARY */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left (7 cols): 5-Row Aligned Labour, Staff & Stock, and Transport Table + Return Reason */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                  Return Labour, Staff &amp; Transport Charges (Optional)
                </h3>

                {/* Desktop 5-Row Charge Grid */}
                <div className="hidden sm:block border border-slate-200 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-12 gap-2 px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                    <div className="col-span-4">Charge Type</div>
                    <div className="col-span-3 text-center">Total Quantity</div>
                    <div className="col-span-3 text-center">Rate per Qty (₹)</div>
                    <div className="col-span-2 text-right">Total Cost (₹)</div>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {/* Row 1: Labour Loading */}
                    <div className="grid grid-cols-12 gap-2 px-3.5 py-2.5 items-center">
                      <div className="col-span-4 font-bold text-slate-800">Labour Loading</div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Qty"
                          value={labourLoadingQty}
                          onChange={(e) => setLabourLoadingQty(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-center font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-3 relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                          ₹
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Rate"
                          value={labourLoadingRate}
                          onChange={(e) => setLabourLoadingRate(e.target.value)}
                          className="w-full h-9 pl-6 pr-2.5 rounded-lg border border-slate-200 text-right font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-2 text-right font-bold text-slate-800 tabular-nums">
                        {formatCurrency(lLoadingAmt)}
                      </div>
                    </div>

                    {/* Row 2: Labour Unloading */}
                    <div className="grid grid-cols-12 gap-2 px-3.5 py-2.5 items-center">
                      <div className="col-span-4 font-bold text-slate-800">Labour Unloading</div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Qty"
                          value={labourUnloadingQty}
                          onChange={(e) => setLabourUnloadingQty(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-center font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-3 relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                          ₹
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Rate"
                          value={labourUnloadingRate}
                          onChange={(e) => setLabourUnloadingRate(e.target.value)}
                          className="w-full h-9 pl-6 pr-2.5 rounded-lg border border-slate-200 text-right font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-2 text-right font-bold text-slate-800 tabular-nums">
                        {formatCurrency(lUnloadingAmt)}
                      </div>
                    </div>

                    {/* Row 3: Labour Extra Load */}
                    <div className="grid grid-cols-12 gap-2 px-3.5 py-2.5 items-center">
                      <div className="col-span-4 font-bold text-slate-800">Labour Extra Load</div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Qty"
                          value={labourExtraLoadQty}
                          onChange={(e) => setLabourExtraLoadQty(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-center font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-3 relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                          ₹
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Rate"
                          value={labourExtraLoadRate}
                          onChange={(e) => setLabourExtraLoadRate(e.target.value)}
                          className="w-full h-9 pl-6 pr-2.5 rounded-lg border border-slate-200 text-right font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-2 text-right font-bold text-slate-800 tabular-nums">
                        {formatCurrency(lExtraAmt)}
                      </div>
                    </div>

                    {/* Row 4: Staff & Stock Charges */}
                    <div className="grid grid-cols-12 gap-2 px-3.5 py-2.5 items-center">
                      <div className="col-span-4 font-bold text-slate-800">Staff &amp; Stock Charges</div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Qty"
                          value={staffStockQty}
                          onChange={(e) => setStaffStockQty(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-center font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-3 relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                          ₹
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Rate"
                          value={staffStockRate}
                          onChange={(e) => setStaffStockRate(e.target.value)}
                          className="w-full h-9 pl-6 pr-2.5 rounded-lg border border-slate-200 text-right font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-2 text-right font-bold text-slate-800 tabular-nums">
                        {formatCurrency(staffStockAmt)}
                      </div>
                    </div>

                    {/* Row 5: Transport Charge (Aligned Inside Same Table) */}
                    <div className="grid grid-cols-12 gap-2 px-3.5 py-2.5 items-center bg-slate-50/40">
                      <div className="col-span-4 font-bold text-slate-800">Transport Charge</div>
                      <div className="col-span-3 flex justify-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 text-[11px] font-semibold">
                          Flat
                        </span>
                      </div>
                      <div className="col-span-3 relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                          ₹
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0.00"
                          value={transportCharge}
                          onChange={(e) => setTransportCharge(e.target.value)}
                          className="w-full h-9 pl-6 pr-2.5 rounded-lg border border-slate-200 bg-white text-right font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="col-span-2 text-right font-bold text-slate-800 tabular-nums">
                        {formatCurrency(tCharge)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile 5-Row Charge Cards */}
                <div className="sm:hidden space-y-2.5">
                  {[
                    {
                      label: "Labour Loading",
                      qty: labourLoadingQty,
                      setQty: setLabourLoadingQty,
                      rate: labourLoadingRate,
                      setRate: setLabourLoadingRate,
                      amt: lLoadingAmt,
                    },
                    {
                      label: "Labour Unloading",
                      qty: labourUnloadingQty,
                      setQty: setLabourUnloadingQty,
                      rate: labourUnloadingRate,
                      setRate: setLabourUnloadingRate,
                      amt: lUnloadingAmt,
                    },
                    {
                      label: "Labour Extra Load",
                      qty: labourExtraLoadQty,
                      setQty: setLabourExtraLoadQty,
                      rate: labourExtraLoadRate,
                      setRate: setLabourExtraLoadRate,
                      amt: lExtraAmt,
                    },
                    {
                      label: "Staff & Stock Charges",
                      qty: staffStockQty,
                      setQty: setStaffStockQty,
                      rate: staffStockRate,
                      setRate: setStaffStockRate,
                      amt: staffStockAmt,
                    },
                  ].map((r) => (
                    <div key={r.label} className="p-3 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex justify-between text-xs font-bold text-slate-800">
                        <span>{r.label}</span>
                        <span>{formatCurrency(r.amt)}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Qty"
                          value={r.qty}
                          onChange={(e) => r.setQty(e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold"
                        />
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Rate ₹"
                          value={r.rate}
                          onChange={(e) => r.setRate(e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-right"
                        />
                      </div>
                    </div>
                  ))}
                  <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-slate-800">Transport Charge (Flat)</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0.00"
                      value={transportCharge}
                      onChange={(e) => setTransportCharge(e.target.value)}
                      className="w-32 h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-right"
                    />
                  </div>
                </div>
              </div>

              {/* Return Reason / Remarks */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Return Reason / Condition Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Damaged material returned, Excess quantity sent back, Customer exchange..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Right (5 cols): Credit Note Summary Panel */}
            <div className="lg:col-span-5 bg-slate-50/70 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
              {!selectedCustomer && (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Select customer above to enable posting</span>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-slate-800">Sum of All 9 Categories</span>
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    {formatCurrency(categoriesSubtotal)}
                  </span>
                </div>

                {/* Breakdown lines */}
                <div className="pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-500">
                  <div className="flex justify-between">
                    <span>Returned Goods Total (All Categories):</span>
                    <span className="font-semibold text-slate-700">
                      {formatCurrency(goodsSubtotal)}
                    </span>
                  </div>
                  {totalLabourAmount > 0 && (
                    <div className="flex justify-between">
                      <span>Labour Charges (Load/Unload/Extra):</span>
                      <span className="font-semibold text-slate-700">
                        {formatCurrency(totalLabourAmount)}
                      </span>
                    </div>
                  )}
                  {staffStockAmt > 0 && (
                    <div className="flex justify-between">
                      <span>Staff &amp; Stock Charges:</span>
                      <span className="font-semibold text-slate-700">
                        {formatCurrency(staffStockAmt)}
                      </span>
                    </div>
                  )}
                  {tCharge > 0 && (
                    <div className="flex justify-between">
                      <span>Transport Charges:</span>
                      <span className="font-semibold text-slate-700">
                        {formatCurrency(tCharge)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 text-xs sm:text-sm px-1">
                <div className="flex justify-between text-slate-600">
                  <span>Grand Total (Before Round Off):</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatCurrency(grandTotalBeforeRoundOff)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <span>Round Off Amount:</span>
                    <input
                      type="checkbox"
                      checked={enableRoundOff}
                      onChange={(e) => setEnableRoundOff(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-[11px] font-bold text-blue-600">Auto ₹1</span>
                  </label>
                  <span className="font-mono font-bold text-slate-900">
                    {roundOffAmount >= 0 ? "+" : ""}
                    {roundOffAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200">
                <div className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  Total Sales Return Credit (Ledger −)
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                  −{formatCurrency(grandTotal)}
                </div>
                {selectedCustomer && grandTotal > 0 && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Updated Ledger After Credit:{" "}
                    <strong className="text-slate-800">
                      {formatCurrency(
                        Math.abs(
                          selectedCustomer.current_balance -
                            grandTotal +
                            (editingReturn &&
                            editingReturn.status !== "rejected" &&
                            editingReturn.status !== "voided"
                              ? Number(editingReturn.amount) || 0
                              : 0)
                        )
                      )}
                    </strong>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <Link
                  href="/returns"
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-colors"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedCustomer}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  {isSubmitting
                    ? "Saving to Supabase..."
                    : editingReturn
                      ? "Update Return & Sync"
                      : "Post Return & Credit Ledger"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 5: CEMENT STOCK SUMMARY (Strictly for Cement Return) */}
        {category === "cement" && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Cement Stock Summary (Post-Return Position)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Opening Stock + Total Purchase − Net Sales (incl. this Return) = Closing Stock
                  </p>
                </div>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setCementStockScope("active")}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    cementStockScope === "active"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  All Active Brands
                </button>
                <button
                  type="button"
                  onClick={() => setCementStockScope("bill")}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    cementStockScope === "bill"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  In This Return Only
                </button>
              </div>
            </div>

            {/* 4 KPI Boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                <div className="text-[11px] font-bold text-indigo-700 uppercase">Opening Stock</div>
                <div className="text-xl font-extrabold text-slate-900 mt-1">
                  {cementStockChartData.totals.openingStock}{" "}
                  <span className="text-xs font-bold text-slate-500">Bags</span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100">
                <div className="text-[11px] font-bold text-blue-700 uppercase">+ Total Purchase</div>
                <div className="text-xl font-extrabold text-slate-900 mt-1">
                  {cementStockChartData.totals.totalPurchase}{" "}
                  <span className="text-xs font-bold text-blue-600">Bags</span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-100">
                <div className="text-[11px] font-bold text-amber-800 uppercase">
                  − Net Sales (After Return)
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-1">
                  {cementStockChartData.totals.totalSales}{" "}
                  <span className="text-xs font-bold text-amber-700">Bags</span>
                </div>
              </div>
              <div
                className={`p-3.5 rounded-xl border ${
                  cementStockChartData.totals.closingStock < 0
                    ? "bg-rose-50/70 border-rose-200"
                    : "bg-emerald-50/70 border-emerald-200"
                }`}
              >
                <div
                  className={`text-[11px] font-bold uppercase ${
                    cementStockChartData.totals.closingStock < 0
                      ? "text-rose-700"
                      : "text-emerald-800"
                  }`}
                >
                  = Closing Stock
                </div>
                <div
                  className={`text-xl font-extrabold mt-1 ${
                    cementStockChartData.totals.closingStock < 0
                      ? "text-rose-700"
                      : "text-emerald-900"
                  }`}
                >
                  {cementStockChartData.totals.closingStock}{" "}
                  <span className="text-xs font-bold">Bags</span>
                </div>
              </div>
            </div>

            {cementStockChartData.rows.length > 0 ? (
              <>
                <div className="h-72 w-full border border-slate-100 rounded-xl p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={cementStockChartData.rows}
                      margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="brand"
                        tick={{ fontSize: 11, fontWeight: 700, fill: "#334155" }}
                        interval={0}
                        angle={isMobile || cementStockChartData.rows.length >= 5 ? -22 : 0}
                        textAnchor={
                          isMobile || cementStockChartData.rows.length >= 5 ? "end" : "middle"
                        }
                        height={isMobile || cementStockChartData.rows.length >= 5 ? 58 : 30}
                      />
                      <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: "12px", fontWeight: 600 }} />
                      <Bar dataKey="openingStock" name="Opening Stock" fill="#6366F1" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="totalPurchase" name="Total Purchase" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="totalSales" name="Net Sales" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="closingStock" name="Closing Stock" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Brand Formula Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase">
                        <th className="py-2 px-3">Brand</th>
                        <th className="py-2 px-3 text-right">Opening</th>
                        <th className="py-2 px-3 text-right">+ Purchase</th>
                        <th className="py-2 px-3 text-right">This Return</th>
                        <th className="py-2 px-3 text-right">− Net Sales</th>
                        <th className="py-2 px-3 text-right">= Closing Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cementStockChartData.rows.map((r) => (
                        <tr key={r.key} className={r.inBill ? "bg-emerald-50/40 font-semibold" : ""}>
                          <td className="py-2 px-3 font-bold text-slate-900">{r.brand}</td>
                          <td className="py-2 px-3 text-right tabular-nums">{r.openingStock}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-blue-700">
                            {r.totalPurchase}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-emerald-700 font-bold">
                            {r.currentReturnBags > 0 ? `+${r.currentReturnBags}` : "0"}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-amber-700">
                            {r.totalSales}
                          </td>
                          <td
                            className={`py-2 px-3 text-right tabular-nums font-extrabold ${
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
              <div className="p-6 text-center text-xs text-slate-500">
                No cement brand stock data available for the selected scope.
              </div>
            )}
          </div>
        )}
      </form>

      {/* QUICK ADD CUSTOMER MODAL */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Quick Register Customer / Party</h3>
              <button
                type="button"
                onClick={() => setShowAddCustomerModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateQuickCustomer} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Party Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Enter full party or customer name"
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="Optional phone"
                  value={newCustomerPhone}
                  onChange={(e) => setNewCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Address / Site</label>
                <input
                  type="text"
                  placeholder="Village / Town / Work site"
                  value={newCustomerAddress}
                  onChange={(e) => setNewCustomerAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <OpeningBalanceField
                amount={newCustomerBalance}
                balanceType={newCustomerBalanceType}
                onAmountChange={setNewCustomerBalance}
                onBalanceTypeChange={setNewCustomerBalanceType}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Create &amp; Select
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Master Catalog Modals */}
      <CementBrandManagerModal
        isOpen={showCementManagerModal}
        onClose={() => {
          setShowCementManagerModal(false);
          refreshMasterCatalogs();
        }}
        onBrandCreated={refreshMasterCatalogs}
      />
      <RodSizeManagerModal
        isOpen={showRodManagerModal}
        onClose={() => {
          setShowRodManagerModal(false);
          refreshMasterCatalogs();
        }}
        onSizeCreated={refreshMasterCatalogs}
      />
    </div>
  );
}
