import {
  addAuditLog,
  getPurchaseBills,
  getPurchaseReturns,
  getStoredUserRole,
  getSupplierPayments,
  getSuppliers,
} from "./storage";
import { DateRange, isDateInRange } from "./period";
import {
  canEditRewardSettings,
  createEmptyCategoryBuckets,
  evaluateCustomerReward,
  mapToSummaryCategory,
  splitLinesAmountByCategory,
  SUMMARY_CATEGORY_DEFINITIONS,
} from "./salesSummary";
import {
  PurchaseBill,
  PurchaseReturn,
  RewardCalculationMethod,
  RewardSettings,
  RewardTier,
  RewardType,
  SalesSummaryCategoryId,
  Supplier,
  SupplierPayment,
} from "./types";

const SUPPLIER_SLAB_SETTINGS_KEY = "tpm_supplier_slab_settings_v1";
const MONEY_EPSILON = 0.01;

const SUMMARY_CATEGORY_BY_ID = new Map(
  SUMMARY_CATEGORY_DEFINITIONS.map((d) => [d.id, d])
);

export const DEFAULT_SUPPLIER_SLAB_TIERS: RewardTier[] = [
  {
    id: "sup-tier-silver",
    tier_name: "Silver Vendor",
    min_threshold: 200000,
    reward_description: "Eligible for quarterly wholesale credit rebate",
    reward_type: "discount",
    is_active: true,
  },
  {
    id: "sup-tier-gold",
    tier_name: "Gold Vendor",
    min_threshold: 500000,
    reward_description: "Priority mill dispatch & special dealer rate slab",
    reward_type: "special_pricing",
    is_active: true,
  },
  {
    id: "sup-tier-platinum",
    tier_name: "Platinum Partner",
    min_threshold: 1000000,
    reward_description: "Annual turnover incentive & complimentary freight",
    reward_type: "free_delivery",
    is_active: true,
  },
];

export const DEFAULT_SUPPLIER_SLAB_SETTINGS: RewardSettings = {
  calculation_method: "net_billed",
  financial_year_start_month: 4,
  tiers: DEFAULT_SUPPLIER_SLAB_TIERS,
};

function isClient(): boolean {
  return typeof window !== "undefined";
}

export function getSupplierSlabSettings(): RewardSettings {
  if (!isClient()) return DEFAULT_SUPPLIER_SLAB_SETTINGS;
  const raw = localStorage.getItem(SUPPLIER_SLAB_SETTINGS_KEY);
  if (!raw) {
    localStorage.setItem(
      SUPPLIER_SLAB_SETTINGS_KEY,
      JSON.stringify(DEFAULT_SUPPLIER_SLAB_SETTINGS)
    );
    return DEFAULT_SUPPLIER_SLAB_SETTINGS;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<RewardSettings>;
    const tiers = Array.isArray(parsed.tiers)
      ? parsed.tiers.map((t, idx) => ({
          id: t.id || `sup-tier-${idx + 1}`,
          tier_name: String(t.tier_name || "Volume Tier").trim(),
          min_threshold: Math.max(0, Number(t.min_threshold) || 0),
          reward_description: String(t.reward_description || "").trim(),
          reward_type: (t.reward_type || "custom") as RewardType,
          is_active: t.is_active !== false,
          updated_at: t.updated_at,
        }))
      : DEFAULT_SUPPLIER_SLAB_TIERS;

    return {
      calculation_method:
        parsed.calculation_method === "net_paid" ? "net_paid" : "net_billed",
      financial_year_start_month:
        Number(parsed.financial_year_start_month) >= 1 &&
        Number(parsed.financial_year_start_month) <= 12
          ? Number(parsed.financial_year_start_month)
          : 4,
      tiers,
      updated_at: parsed.updated_at,
      updated_by: parsed.updated_by,
    };
  } catch {
    return DEFAULT_SUPPLIER_SLAB_SETTINGS;
  }
}

export function saveSupplierSlabSettings(
  settings: {
    calculation_method: RewardCalculationMethod;
    financial_year_start_month: number;
    tiers: RewardTier[];
  },
  actor?: string
): { success: boolean; settings?: RewardSettings; error?: string } {
  const role = getStoredUserRole();
  if (!canEditRewardSettings(role)) {
    return {
      success: false,
      error: "Authorization required: Only Owner or Admin can configure supplier volume slab settings.",
    };
  }

  const sanitizedTiers = settings.tiers
    .map((t, idx) => ({
      id: t.id || `sup-tier-${Date.now()}-${idx}`,
      tier_name: (t.tier_name || "").trim(),
      min_threshold: Math.max(0, Number(t.min_threshold) || 0),
      reward_description: (t.reward_description || "").trim(),
      reward_type: (t.reward_type || "custom") as RewardType,
      is_active: Boolean(t.is_active),
      updated_at: new Date().toISOString(),
    }))
    .filter((t) => t.tier_name.length > 0)
    .sort((a, b) => a.min_threshold - b.min_threshold);

  const nextSettings: RewardSettings = {
    calculation_method:
      settings.calculation_method === "net_paid" ? "net_paid" : "net_billed",
    financial_year_start_month:
      settings.financial_year_start_month >= 1 &&
      settings.financial_year_start_month <= 12
        ? settings.financial_year_start_month
        : 4,
    tiers: sanitizedTiers,
    updated_at: new Date().toISOString(),
    updated_by: actor || (role === "owner" ? "Owner" : "Administrator"),
  };

  if (isClient()) {
    localStorage.setItem(SUPPLIER_SLAB_SETTINGS_KEY, JSON.stringify(nextSettings));
    window.dispatchEvent(new Event("tpm_data_updated"));
  }

  addAuditLog({
    action: "UPDATE_SUPPLIER_SLAB_SETTINGS",
    entity: "Supplier Volume & Rebate Configuration",
    actor: actor || (role === "owner" ? "Pramod Maharaj (Owner)" : "System Administrator"),
    notes: `Method: ${nextSettings.calculation_method}, FY Start Month: ${nextSettings.financial_year_start_month}, Tiers configured: ${nextSettings.tiers.length}.`,
  });

  return { success: true, settings: nextSettings };
}

function splitPurchaseBillByCategory(
  bill: PurchaseBill
): Record<SalesSummaryCategoryId, number> {
  return splitLinesAmountByCategory(
    bill.items,
    Number(bill.total_amount) || 0,
    mapToSummaryCategory(bill.bill_category)
  );
}

function splitPurchaseReturnByCategory(
  ret: PurchaseReturn,
  origBill?: PurchaseBill
): Record<SalesSummaryCategoryId, number> {
  const catId = mapToSummaryCategory(
    origBill?.bill_category || ret.item_type,
    `${ret.brand_or_size || ""} ${ret.reason || ""}`
  );
  const buckets = createEmptyCategoryBuckets();
  buckets[catId] = Number(ret.amount) || 0;
  return buckets;
}

export interface CategoryPurchaseRow {
  id: SalesSummaryCategoryId;
  label: string;
  shortLabel: string;
  color: string;
  badgeClass: string;
  gross_amount: number;
  returns_amount: number;
  net_amount: number;
  bill_count: number;
  percentage: number;
}

export interface SupplierPurchaseSummaryRow {
  supplier_id: string;
  supplier_code: string;
  supplier_name: string;
  phone: string;
  address: string;
  gstin: string;
  category_totals: Record<SalesSummaryCategoryId, number>;
  gross_purchase_total: number;
  returns_total: number;
  net_purchase_total: number;
  period_paid_total: number;
  lifetime_purchase_total: number;
  lifetime_paid_total: number;
  payable_balance: number;
  bill_count: number;
  lifetime_bill_count: number;
  last_purchase_date: string | null;
  categories_present: SalesSummaryCategoryId[];
  reward_basis_amount: number;
  current_tier: RewardTier | null;
  next_tier: RewardTier | null;
  amount_to_next_tier: number;
  progress_percent: number;
  is_reward_eligible: boolean;
}

export interface PurchaseSummaryResult {
  total_net_purchases: number;
  total_gross_purchases: number;
  total_returns: number;
  total_suppliers: number;
  registered_suppliers_count: number;
  repeat_suppliers: number;
  tier_qualified_suppliers: number;
  category_totals: CategoryPurchaseRow[];
  suppliers: SupplierPurchaseSummaryRow[];
  slab_settings: RewardSettings;
}

export function calculatePurchaseSummary(
  dateRange?: DateRange,
  overrideSlabSettings?: RewardSettings
): PurchaseSummaryResult {
  const slabSettings = overrideSlabSettings || getSupplierSlabSettings();
  const activeTiers = [...slabSettings.tiers]
    .filter((t) => t.is_active)
    .sort((a, b) => a.min_threshold - b.min_threshold);

  const allSuppliers = getSuppliers();
  const allBills = getPurchaseBills().filter((b) => b.status === "posted");
  const allReturns = getPurchaseReturns().filter((r) => r.status === "approved");

  const seenPayments = new Set<string>();
  const allPayments: SupplierPayment[] = [];
  for (const p of getSupplierPayments()) {
    if (p.status !== "posted") continue;
    const key = p.id || p.voucher_number;
    if (seenPayments.has(key)) continue;
    seenPayments.add(key);
    allPayments.push(p);
  }

  const billById = new Map<string, PurchaseBill>(allBills.map((b) => [b.id, b]));

  interface AccSupplier {
    supplier_id: string;
    supplier_code: string;
    supplier_name: string;
    phone: string;
    address: string;
    gstin: string;
    opening_balance: number;
    cat_gross: Record<SalesSummaryCategoryId, number>;
    cat_ret: Record<SalesSummaryCategoryId, number>;
    gross_purchase_total: number;
    returns_total: number;
    period_paid_total: number;
    lifetime_purchase_total: number;
    lifetime_returns_total: number;
    lifetime_paid_total: number;
    bill_count: number;
    lifetime_bill_count: number;
    last_purchase_date: string | null;
    catSet: Set<SalesSummaryCategoryId>;
  }

  const supMap = new Map<string, AccSupplier>();
  const idByName = new Map<string, string>();

  const makeAcc = (id: string, name: string, s?: Supplier): AccSupplier => ({
    supplier_id: id,
    supplier_code: s?.code || "—",
    supplier_name: name,
    phone: s?.phone || "",
    address: s?.address || "",
    gstin: s?.gstin || "",
    opening_balance: s?.opening_balance || 0,
    cat_gross: createEmptyCategoryBuckets(),
    cat_ret: createEmptyCategoryBuckets(),
    gross_purchase_total: 0,
    returns_total: 0,
    period_paid_total: 0,
    lifetime_purchase_total: 0,
    lifetime_returns_total: 0,
    lifetime_paid_total: 0,
    bill_count: 0,
    lifetime_bill_count: 0,
    last_purchase_date: null,
    catSet: new Set<SalesSummaryCategoryId>(),
  });

  for (const s of allSuppliers) {
    if (supMap.has(s.id)) continue;
    supMap.set(s.id, makeAcc(s.id, s.name, s));
    const norm = s.name.trim().toUpperCase();
    if (!idByName.has(norm)) idByName.set(norm, s.id);
  }

  const accFor = (supId?: string, supName?: string): AccSupplier => {
    if (supId && supMap.has(supId)) return supMap.get(supId)!;
    const norm = (supName || "").trim().toUpperCase();
    const mappedId = norm ? idByName.get(norm) : undefined;
    if (mappedId && supMap.has(mappedId)) return supMap.get(mappedId)!;
    const fallbackId = `unlinked:${norm || supId || "UNKNOWN"}`;
    if (!supMap.has(fallbackId)) {
      supMap.set(fallbackId, makeAcc(fallbackId, supName || "UNKNOWN SUPPLIER"));
    }
    return supMap.get(fallbackId)!;
  };

  const catGross = createEmptyCategoryBuckets();
  const catRet = createEmptyCategoryBuckets();
  const catBillSets = {} as Record<SalesSummaryCategoryId, Set<string>>;
  for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
    catBillSets[def.id] = new Set<string>();
  }

  let totalGrossPurchases = 0;
  let totalReturns = 0;

  for (const b of allBills) {
    const acc = accFor(b.supplier_id, b.supplier_name);
    const amt = Number(b.total_amount) || 0;
    acc.lifetime_purchase_total += amt;
    acc.lifetime_bill_count += 1;

    if (isDateInRange(b.purchase_date, dateRange)) {
      totalGrossPurchases += amt;
      acc.gross_purchase_total += amt;
      acc.bill_count += 1;
      if (
        b.purchase_date &&
        (!acc.last_purchase_date || b.purchase_date > acc.last_purchase_date)
      ) {
        acc.last_purchase_date = b.purchase_date;
      }

      const split = splitPurchaseBillByCategory(b);
      for (const k of Object.keys(split) as SalesSummaryCategoryId[]) {
        acc.cat_gross[k] += split[k];
        catGross[k] += split[k];
        if (Math.abs(split[k]) > MONEY_EPSILON) {
          acc.catSet.add(k);
          catBillSets[k].add(b.id);
        }
      }
    }
  }

  for (const r of allReturns) {
    const acc = accFor(r.supplier_id, r.supplier_name);
    const rAmt = Number(r.amount) || 0;
    acc.lifetime_returns_total += rAmt;

    if (isDateInRange(r.return_date, dateRange)) {
      totalReturns += rAmt;
      acc.returns_total += rAmt;

      const origBill = r.purchase_bill_id
        ? billById.get(r.purchase_bill_id)
        : undefined;
      const retSplit = splitPurchaseReturnByCategory(r, origBill);
      for (const k of Object.keys(retSplit) as SalesSummaryCategoryId[]) {
        catRet[k] += retSplit[k];
        acc.cat_ret[k] += retSplit[k];
      }
    }
  }

  for (const p of allPayments) {
    const acc = accFor(p.supplier_id, p.supplier_name);
    const amt = Number(p.amount) || 0;
    acc.lifetime_paid_total += amt;

    if (isDateInRange(p.payment_date, dateRange)) {
      acc.period_paid_total += amt;
    }
  }

  const supplierRows: SupplierPurchaseSummaryRow[] = [];
  let repeatSuppliers = 0;
  let tierQualifiedSuppliers = 0;

  supMap.forEach((acc) => {
    const categoryTotals = createEmptyCategoryBuckets();
    for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
      categoryTotals[def.id] = acc.cat_gross[def.id] - acc.cat_ret[def.id];
    }
    const netPurchaseTotal = acc.gross_purchase_total - acc.returns_total;
    const lifetimeNetBilled =
      acc.lifetime_purchase_total - acc.lifetime_returns_total;
    const payableBalance =
      acc.opening_balance + lifetimeNetBilled - acc.lifetime_paid_total;

    const hasPeriodActivity =
      acc.bill_count > 0 ||
      Math.abs(acc.returns_total) > MONEY_EPSILON ||
      Math.abs(acc.period_paid_total) > MONEY_EPSILON;

    if (!hasPeriodActivity) return;

    if (acc.bill_count > 1) repeatSuppliers += 1;

    const basisAmount =
      slabSettings.calculation_method === "net_paid"
        ? acc.period_paid_total
        : netPurchaseTotal;

    const tierEval = evaluateCustomerReward(Math.max(0, basisAmount), activeTiers);
    if (tierEval.is_reward_eligible) tierQualifiedSuppliers += 1;

    supplierRows.push({
      supplier_id: acc.supplier_id,
      supplier_code: acc.supplier_code,
      supplier_name: acc.supplier_name,
      phone: acc.phone,
      address: acc.address,
      gstin: acc.gstin,
      category_totals: categoryTotals,
      gross_purchase_total: acc.gross_purchase_total,
      returns_total: acc.returns_total,
      net_purchase_total: netPurchaseTotal,
      period_paid_total: acc.period_paid_total,
      lifetime_purchase_total: lifetimeNetBilled,
      lifetime_paid_total: acc.lifetime_paid_total,
      payable_balance: payableBalance,
      bill_count: acc.bill_count,
      lifetime_bill_count: acc.lifetime_bill_count,
      last_purchase_date: acc.last_purchase_date,
      categories_present: Array.from(acc.catSet),
      reward_basis_amount: basisAmount,
      ...tierEval,
    });
  });

  supplierRows.sort(
    (a, b) =>
      b.net_purchase_total - a.net_purchase_total || b.bill_count - a.bill_count
  );

  const totalNetPurchases = totalGrossPurchases - totalReturns;
  const totalPositiveNetCats = SUMMARY_CATEGORY_DEFINITIONS.reduce((sum, def) => {
    const net = catGross[def.id] - catRet[def.id];
    return sum + Math.max(0, net);
  }, 0);

  const categoryTotals: CategoryPurchaseRow[] = SUMMARY_CATEGORY_DEFINITIONS.map(
    (def) => {
      const gross = catGross[def.id];
      const ret = catRet[def.id];
      const net = gross - ret;
      const percentage =
        totalPositiveNetCats > MONEY_EPSILON
          ? Math.max(0, (Math.max(0, net) / totalPositiveNetCats) * 100)
          : 0;

      return {
        id: def.id,
        label: def.label,
        shortLabel: def.shortLabel,
        color: def.color,
        badgeClass: def.badgeClass,
        gross_amount: gross,
        returns_amount: ret,
        net_amount: net,
        bill_count: catBillSets[def.id].size,
        percentage,
      };
    }
  );

  return {
    total_net_purchases: totalNetPurchases,
    total_gross_purchases: totalGrossPurchases,
    total_returns: totalReturns,
    total_suppliers: supplierRows.filter((s) => s.bill_count > 0).length,
    registered_suppliers_count: allSuppliers.length,
    repeat_suppliers: repeatSuppliers,
    tier_qualified_suppliers: tierQualifiedSuppliers,
    category_totals: categoryTotals,
    suppliers: supplierRows,
    slab_settings: slabSettings,
  };
}

export interface SupplierPurchaseLineItem {
  id: string;
  purchase_bill_id: string;
  purchase_number: string;
  supplier_invoice_number?: string;
  purchase_date: string | null;
  product_name: string;
  brand?: string;
  raw_category: string;
  summary_category: SalesSummaryCategoryId;
  summary_category_label: string;
  quantity: number;
  unit: string;
  unit_price: number;
  line_total: number;
}

export interface SupplierPurchaseProfileData {
  supplier: Supplier | null;
  supplier_name: string;
  supplier_code: string;
  phone: string;
  address: string;
  gstin: string;
  lifetime_purchase: number;
  lifetime_gross_purchase: number;
  lifetime_returns: number;
  total_bills: number;
  total_paid: number;
  payable_balance: number;
  category_breakdown: {
    id: SalesSummaryCategoryId;
    label: string;
    color: string;
    amount: number;
    percentage: number;
  }[];
  purchase_history: SupplierPurchaseLineItem[];
  returns: PurchaseReturn[];
  bills: PurchaseBill[];
  payments: SupplierPayment[];
  reward_basis_amount: number;
  current_tier: RewardTier | null;
  next_tier: RewardTier | null;
  amount_to_next_tier: number;
  progress_percent: number;
  calculation_method: RewardCalculationMethod;
}

export function getSupplierPurchaseProfile(
  supplierIdOrName: string,
  historyDateRange?: DateRange
): SupplierPurchaseProfileData {
  const suppliers = getSuppliers();
  const targetNorm = (supplierIdOrName || "").trim().toUpperCase();
  const supplier =
    suppliers.find(
      (s) =>
        s.id === supplierIdOrName || s.name.trim().toUpperCase() === targetNorm
    ) || null;

  const matchesSupplier = (sId?: string, sName?: string) => {
    if (supplier) {
      if (sId && sId === supplier.id) return true;
      return (
        (sName || "").trim().toUpperCase() === supplier.name.trim().toUpperCase()
      );
    }
    return (
      sId === supplierIdOrName ||
      (sName || "").trim().toUpperCase() === targetNorm
    );
  };

  const allBills = getPurchaseBills().filter(
    (b) => b.status === "posted" && matchesSupplier(b.supplier_id, b.supplier_name)
  );
  const allReturns = getPurchaseReturns().filter(
    (r) => r.status === "approved" && matchesSupplier(r.supplier_id, r.supplier_name)
  );

  const seenPayments = new Set<string>();
  const payments: SupplierPayment[] = [];
  for (const p of getSupplierPayments()) {
    if (p.status !== "posted") continue;
    if (!matchesSupplier(p.supplier_id, p.supplier_name)) continue;
    const key = p.id || p.voucher_number;
    if (seenPayments.has(key)) continue;
    seenPayments.add(key);
    payments.push(p);
  }

  const billById = new Map(allBills.map((b) => [b.id, b]));
  const catNet = createEmptyCategoryBuckets();

  let lifetimeGross = 0;
  for (const b of allBills) {
    lifetimeGross += Number(b.total_amount) || 0;
    const split = splitPurchaseBillByCategory(b);
    for (const k of Object.keys(split) as SalesSummaryCategoryId[]) {
      catNet[k] += split[k];
    }
  }

  let lifetimeReturns = 0;
  for (const r of allReturns) {
    const rAmt = Number(r.amount) || 0;
    lifetimeReturns += rAmt;
    const orig = r.purchase_bill_id ? billById.get(r.purchase_bill_id) : undefined;
    const retSplit = splitPurchaseReturnByCategory(r, orig);
    for (const k of Object.keys(retSplit) as SalesSummaryCategoryId[]) {
      catNet[k] -= retSplit[k];
    }
  }

  const totalPaid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const lifetimePurchase = lifetimeGross - lifetimeReturns;
  const payableBalance =
    (supplier?.opening_balance || 0) + lifetimePurchase - totalPaid;

  const positiveCatSum = SUMMARY_CATEGORY_DEFINITIONS.reduce(
    (s, d) => s + Math.max(0, catNet[d.id]),
    0
  );
  const categoryBreakdown = SUMMARY_CATEGORY_DEFINITIONS.map((d) => {
    const amt = catNet[d.id];
    return {
      id: d.id,
      label: d.label,
      color: d.color,
      amount: amt,
      percentage:
        positiveCatSum > MONEY_EPSILON
          ? Math.max(0, (Math.max(0, amt) / positiveCatSum) * 100)
          : 0,
    };
  });

  const purchaseHistory: SupplierPurchaseLineItem[] = [];
  const sortedBills = [...allBills].sort((a, b) =>
    (b.purchase_date || "").localeCompare(a.purchase_date || "")
  );

  for (const b of sortedBills) {
    if (!isDateInRange(b.purchase_date, historyDateRange)) continue;
    const goods = (b.items || []).filter(
      (it) =>
        it.unit !== "SERVICE" &&
        !(it.item_name || "").toLowerCase().includes("freight") &&
        !(it.item_name || "").toLowerCase().includes("transport")
    );
    const itemsToRender = goods.length > 0 ? goods : b.items || [];

    if (itemsToRender.length === 0) {
      const catId = mapToSummaryCategory(b.bill_category);
      const def = SUMMARY_CATEGORY_BY_ID.get(catId)!;
      purchaseHistory.push({
        id: `${b.id}-summary`,
        purchase_bill_id: b.id,
        purchase_number: b.purchase_number,
        supplier_invoice_number: b.supplier_invoice_number,
        purchase_date: b.purchase_date,
        product_name: `${b.bill_category.toUpperCase()} Purchase Bill`,
        raw_category: b.bill_category,
        summary_category: catId,
        summary_category_label: def.label,
        quantity: 1,
        unit: "BILL",
        unit_price: b.total_amount,
        line_total: b.total_amount,
      });
      continue;
    }

    for (const it of itemsToRender) {
      const catId = mapToSummaryCategory(
        it.item_category || b.bill_category,
        it.item_name
      );
      const def = SUMMARY_CATEGORY_BY_ID.get(catId)!;
      purchaseHistory.push({
        id: it.id || `${b.id}-${Math.random()}`,
        purchase_bill_id: b.id,
        purchase_number: b.purchase_number,
        supplier_invoice_number: b.supplier_invoice_number,
        purchase_date: b.purchase_date,
        product_name: it.item_name,
        brand: it.brand,
        raw_category: it.item_category || b.bill_category,
        summary_category: catId,
        summary_category_label: def.label,
        quantity: Number(it.quantity) || 0,
        unit: it.unit || "UNIT",
        unit_price: Number(it.unit_price) || 0,
        line_total: Number(it.total_amount) || 0,
      });
    }
  }

  const slabSettings = getSupplierSlabSettings();
  const activeTiers = [...slabSettings.tiers]
    .filter((t) => t.is_active)
    .sort((a, b) => a.min_threshold - b.min_threshold);
  const basis =
    slabSettings.calculation_method === "net_paid"
      ? totalPaid
      : lifetimePurchase;
  const tierEval = evaluateCustomerReward(Math.max(0, basis), activeTiers);

  return {
    supplier,
    supplier_name:
      supplier?.name || sortedBills[0]?.supplier_name || supplierIdOrName,
    supplier_code: supplier?.code || "—",
    phone: supplier?.phone || "",
    address: supplier?.address || "",
    gstin: supplier?.gstin || "",
    lifetime_purchase: lifetimePurchase,
    lifetime_gross_purchase: lifetimeGross,
    lifetime_returns: lifetimeReturns,
    total_bills: allBills.length,
    total_paid: totalPaid,
    payable_balance: payableBalance,
    category_breakdown: categoryBreakdown,
    purchase_history: purchaseHistory,
    returns: allReturns.filter((r) => isDateInRange(r.return_date, historyDateRange)),
    bills: sortedBills,
    payments: [...payments].sort((a, b) =>
      (b.payment_date || "").localeCompare(a.payment_date || "")
    ),
    reward_basis_amount: basis,
    ...tierEval,
    calculation_method: slabSettings.calculation_method,
  };
}
