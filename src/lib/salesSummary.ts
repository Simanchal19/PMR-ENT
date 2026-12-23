import {
  addAuditLog,
  getBills,
  getCustomers,
  getCustomerDiscounts,
  getPayments,
  getReturns,
  getStoredUserRole,
  isApprovedReturn,
} from "./storage";
import { persistSyncedSingleton, readMemorySingleton } from "./erpSync";
import { DateRange, isDateInRange, toYMD, ymdToDisplay } from "./period";
import {
  Bill,
  Customer,
  Payment,
  RewardCalculationMethod,
  RewardSettings,
  RewardTier,
  RewardType,
  SalesReturn,
  SalesSummaryCategoryId,
  UserRole,
} from "./types";

const REWARD_SETTINGS_KEY = "tpm_reward_settings_v1";
const MONEY_EPSILON = 0.01;

export interface SummaryCategoryDefinition {
  id: SalesSummaryCategoryId;
  label: string;
  shortLabel: string;
  color: string;
  badgeClass: string;
  keywords: string[];
}

/**
 * All 9 ERP product categories aligned with BILL_CATEGORIES so every category's
 * sales and returns are tracked individually rather than grouped together.
 */
export const SUMMARY_CATEGORY_DEFINITIONS: SummaryCategoryDefinition[] = [
  {
    id: "cement",
    label: "Cement",
    shortLabel: "Cement",
    color: "#16A34A",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    keywords: ["cement", "lnt", "shree", "dalmia", "roofon", "marbal", "ultratech", "acc"],
  },
  {
    id: "rod",
    label: "Rod / Steel",
    shortLabel: "Rod / Steel",
    color: "#D97706",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    keywords: ["rod", "steel", "tmt", "rebar", "binding wire"],
  },
  {
    id: "daily",
    label: "Electrical / Daily",
    shortLabel: "Electrical",
    color: "#2563EB",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    keywords: ["daily", "elect", "wire", "switch", "mcb", "cable", "led", "fan", "bulb"],
  },
  {
    id: "plumbing",
    label: "Plumbing",
    shortLabel: "Plumbing",
    color: "#0891B2",
    badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200",
    keywords: ["plumb", "pipe", "pvc", "cpvc", "upvc", "valve", "elbow", "tee", "conduit"],
  },
  {
    id: "hardware",
    label: "Hardware Accessories",
    shortLabel: "Hardware",
    color: "#475569",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    keywords: ["hardware", "tool", "fastener", "nail", "screw", "bolt", "lock", "hinge"],
  },
  {
    id: "paints",
    label: "Putty & Paints",
    shortLabel: "Putty & Paints",
    color: "#C026D3",
    badgeClass: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
    keywords: ["paint", "putty", "primer", "distemper", "emulsion", "enamel", "color"],
  },
  {
    id: "machinery",
    label: "Motor & Machinery",
    shortLabel: "Motor & Mach.",
    color: "#EA580C",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    keywords: ["motor", "machinery", "pump", "cutter", "drill", "vibrator", "compressor"],
  },
  {
    id: "ceramic",
    label: "CP & Ceramic Items",
    shortLabel: "CP & Ceramic",
    color: "#0D9488",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
    keywords: ["ceramic", "sanitary", "tile", "commode", "washbasin", "faucet", "tap", "cp "],
  },
  {
    id: "mix",
    label: "Mix & Miscellaneous",
    shortLabel: "Mix & Misc",
    color: "#6366F1",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    keywords: ["mix", "misc", "general"],
  },
];

const SUMMARY_CATEGORY_BY_ID = new Map<SalesSummaryCategoryId, SummaryCategoryDefinition>(
  SUMMARY_CATEGORY_DEFINITIONS.map((d) => [d.id, d])
);

export function createEmptyCategoryBuckets(): Record<SalesSummaryCategoryId, number> {
  return {
    cement: 0,
    rod: 0,
    daily: 0,
    plumbing: 0,
    hardware: 0,
    paints: 0,
    machinery: 0,
    ceramic: 0,
    mix: 0,
  };
}

export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  discount: "Discount",
  gift: "Gift",
  free_delivery: "Free Delivery",
  special_pricing: "Special Pricing",
  custom: "Custom Reward",
};

export const DEFAULT_REWARD_TIERS: RewardTier[] = [
  {
    id: "tier-basic",
    tier_name: "Basic Reward",
    min_threshold: 50000,
    reward_description: "Priority billing & complimentary tea/hospitality voucher",
    reward_type: "custom",
    is_active: true,
  },
  {
    id: "tier-silver",
    tier_name: "Silver Reward",
    min_threshold: 100000,
    reward_description: "Free local delivery on qualifying orders",
    reward_type: "free_delivery",
    is_active: true,
  },
  {
    id: "tier-gold",
    tier_name: "Gold Reward",
    min_threshold: 250000,
    reward_description: "Special contractor pricing & festival gift hamper",
    reward_type: "special_pricing",
    is_active: true,
  },
  {
    id: "tier-premium",
    tier_name: "Premium Reward",
    min_threshold: 500000,
    reward_description: "Dedicated trade discount slab & priority dispatch",
    reward_type: "discount",
    is_active: true,
  },
];

export const DEFAULT_REWARD_SETTINGS: RewardSettings = {
  calculation_method: "net_billed",
  financial_year_start_month: 4, // April (Indian FY)
  tiers: DEFAULT_REWARD_TIERS,
};

function isClient(): boolean {
  return typeof window !== "undefined";
}

export function canEditRewardSettings(role: UserRole): boolean {
  return role === "owner" || role === "admin";
}

export function getRewardSettings(): RewardSettings {
  const stored = readMemorySingleton<Partial<RewardSettings>>(
    REWARD_SETTINGS_KEY,
    () => DEFAULT_REWARD_SETTINGS
  );
  const tiers = Array.isArray(stored.tiers)
    ? stored.tiers.map((t, idx) => ({
        id: t.id || `tier-${idx + 1}`,
        tier_name: String(t.tier_name || "Reward Tier").trim(),
        min_threshold: Math.max(0, Number(t.min_threshold) || 0),
        reward_description: String(t.reward_description || "").trim(),
        reward_type: (t.reward_type || "custom") as RewardType,
        is_active: t.is_active !== false,
        updated_at: t.updated_at,
      }))
    : DEFAULT_REWARD_TIERS;

  return {
    calculation_method:
      stored.calculation_method === "net_paid" ? "net_paid" : "net_billed",
    financial_year_start_month:
      Number(stored.financial_year_start_month) >= 1 &&
      Number(stored.financial_year_start_month) <= 12
        ? Number(stored.financial_year_start_month)
        : 4,
    tiers,
    updated_at: stored.updated_at,
    updated_by: stored.updated_by,
  };
}

export function saveRewardSettings(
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
      error: "Authorization required: Only Owner or Admin can configure loyalty reward settings.",
    };
  }

  const sanitizedTiers = settings.tiers
    .map((t, idx) => ({
      id: t.id || `tier-${Date.now()}-${idx}`,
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
    calculation_method: settings.calculation_method === "net_paid" ? "net_paid" : "net_billed",
    financial_year_start_month:
      settings.financial_year_start_month >= 1 && settings.financial_year_start_month <= 12
        ? settings.financial_year_start_month
        : 4,
    tiers: sanitizedTiers,
    updated_at: new Date().toISOString(),
    updated_by: actor || (role === "owner" ? "Owner" : "Administrator"),
  };

  if (isClient()) {
    persistSyncedSingleton(REWARD_SETTINGS_KEY, nextSettings);
  }

  addAuditLog({
    action: "UPDATE_REWARD_SETTINGS",
    entity: "Customer Loyalty & Reward Configuration",
    actor: actor || (role === "owner" ? "Pramod Maharaj (Owner)" : "System Administrator"),
    notes: `Method: ${nextSettings.calculation_method}, FY Start Month: ${nextSettings.financial_year_start_month}, Tiers configured: ${nextSettings.tiers.length} (${nextSettings.tiers.filter((t) => t.is_active).length} active).`,
  });

  return { success: true, settings: nextSettings };
}

/**
 * Map a bill category, line-item category string, or item description
 * into one of the 9 ERP Sales Summary categories.
 */
export function mapToSummaryCategory(
  rawCategory?: string | null,
  itemNameOrReason?: string | null
): SalesSummaryCategoryId {
  const cat = (rawCategory || "").trim().toLowerCase();
  const text = (itemNameOrReason || "").trim().toLowerCase();

  // Exact match against the 9 canonical category IDs first (e.g. 'machinery', 'plumbing', etc.)
  if (cat && SUMMARY_CATEGORY_BY_ID.has(cat as SalesSummaryCategoryId)) {
    return cat as SalesSummaryCategoryId;
  }

  // Common display/alias strings before keyword fallback
  if (cat === "steel" || cat === "rod / steel" || cat === "rod/steel") return "rod";
  if (cat === "electrical" || cat === "electricals" || cat === "electrical / daily") return "daily";

  for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
    if (def.id === "mix") continue;
    if (cat && def.keywords.some((kw) => cat.includes(kw))) return def.id;
  }

  for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
    if (def.id === "mix") continue;
    if (text && def.keywords.some((kw) => text.includes(kw))) return def.id;
  }

  return "mix";
}

export type SalesSummaryDatePreset = "all" | "fy" | "this_month" | "this_week" | "custom";

export interface SalesSummaryResolvedRange extends DateRange {
  preset: SalesSummaryDatePreset;
  label: string;
  shortLabel: string;
}

export function resolveSalesSummaryDateRange(
  preset: SalesSummaryDatePreset,
  fyStartMonth: number = 4,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): SalesSummaryResolvedRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start: string | undefined;
  let end: string | undefined;
  let name = "Lifetime";

  switch (preset) {
    case "this_week": {
      const dow = (today.getDay() + 6) % 7;
      const mon = new Date(today);
      mon.setDate(mon.getDate() - dow);
      const sun = new Date(mon);
      sun.setDate(sun.getDate() + 6);
      start = toYMD(mon);
      end = toYMD(sun);
      name = "This Week";
      break;
    }
    case "this_month":
      start = toYMD(new Date(today.getFullYear(), today.getMonth(), 1));
      end = toYMD(new Date(today.getFullYear(), today.getMonth() + 1, 0));
      name = "This Month";
      break;
    case "fy": {
      const startMonthIdx = Math.max(0, Math.min(11, fyStartMonth - 1));
      const fyStartYear =
        today.getMonth() >= startMonthIdx ? today.getFullYear() : today.getFullYear() - 1;
      const startDate = new Date(fyStartYear, startMonthIdx, 1);
      const endDate = new Date(fyStartYear + 1, startMonthIdx, 0);
      start = toYMD(startDate);
      end = toYMD(endDate);
      name = `Current FY (${fyStartYear}-${String(fyStartYear + 1).slice(2)})`;
      break;
    }
    case "custom":
      start = customStart || undefined;
      end = customEnd || undefined;
      if (start && end && start > end) {
        [start, end] = [end, start];
      }
      name = "Custom Range";
      break;
    case "all":
    default:
      start = undefined;
      end = undefined;
      name = "Lifetime";
  }

  const rangeText =
    start && end
      ? start === end
        ? ymdToDisplay(start)
        : `${ymdToDisplay(start)} to ${ymdToDisplay(end)}`
      : start
      ? `from ${ymdToDisplay(start)}`
      : end
      ? `up to ${ymdToDisplay(end)}`
      : "";

  return {
    preset,
    start,
    end,
    label: rangeText ? `${name} (${rangeText})` : "Lifetime (All Records)",
    shortLabel: preset === "custom" ? rangeText || "Custom" : name,
  };
}

export interface CategorySalesRow {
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

export interface CustomerSalesSummaryRow {
  customer_id: string;
  customer_code: string;
  customer_name: string;
  phone: string;
  address: string;
  is_linked: boolean;
  is_unidentified: boolean;
  category_totals: Record<SalesSummaryCategoryId, number>;
  gross_purchase_total: number;
  returns_total: number;
  net_purchase_total: number;
  period_paid_total: number;
  lifetime_purchase_total: number;
  lifetime_paid_total: number;
  outstanding_balance: number;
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

export interface SalesSummaryResult {
  total_net_sales: number;
  total_gross_sales: number;
  total_returns: number;
  total_customers: number;
  registered_customers_count: number;
  repeat_customers: number;
  reward_eligible_customers: number;
  category_totals: CategorySalesRow[];
  customers: CustomerSalesSummaryRow[];
  reward_settings: RewardSettings;
}

/**
 * Distribute a document's total amount cleanly across categories using its goods line items.
 * Shared by both Sales Bills and itemized Sales Returns so non-goods adjustments stay proportional.
 */
export function splitLinesAmountByCategory(
  items: Bill["items"] | undefined,
  totalAmount: number,
  fallbackCatId: SalesSummaryCategoryId
): Record<SalesSummaryCategoryId, number> {
  const buckets = createEmptyCategoryBuckets();

  const goodsItems = (items || []).filter(
    (it) =>
      it.unit !== "SERVICE" &&
      !(it.item_name || "").toLowerCase().includes("labour") &&
      !(it.item_name || "").toLowerCase().includes("transport")
  );

  if (goodsItems.length === 0) {
    buckets[fallbackCatId] = totalAmount;
    return buckets;
  }

  let goodsSum = 0;
  for (const it of goodsItems) {
    const catId = mapToSummaryCategory(
      it.item_category || fallbackCatId,
      it.item_name
    );
    const lineAmt = Number(it.total_amount) || 0;
    buckets[catId] += lineAmt;
    goodsSum += lineAmt;
  }

  // Distribute document-level charges (labour, transport, rounding/discount/tax) without distortion
  const adjustment = totalAmount - goodsSum;
  if (Math.abs(adjustment) > 0.0001) {
    const activeCats = (Object.keys(buckets) as SalesSummaryCategoryId[]).filter(
      (k) => Math.abs(buckets[k]) > 0.0001
    );
    if (activeCats.length === 1) {
      buckets[activeCats[0]] += adjustment;
    } else if (goodsSum > MONEY_EPSILON && activeCats.length > 1) {
      for (const k of activeCats) {
        buckets[k] += adjustment * (buckets[k] / goodsSum);
      }
    } else {
      buckets[fallbackCatId] += adjustment;
    }
  }

  return buckets;
}

function splitBillAmountByCategory(bill: Bill): Record<SalesSummaryCategoryId, number> {
  return splitLinesAmountByCategory(
    bill.items,
    Number(bill.total_amount) || 0,
    mapToSummaryCategory(bill.bill_category)
  );
}

function splitReturnAmountByCategory(
  ret: SalesReturn,
  origBill?: Bill
): Record<SalesSummaryCategoryId, number> {
  const fallbackCat = mapToSummaryCategory(
    ret.return_category || origBill?.bill_category || ret.item_type,
    ret.item_type || ret.reason
  );
  return splitLinesAmountByCategory(
    ret.items,
    Number(ret.amount) || 0,
    fallbackCat
  );
}

export function evaluateCustomerReward(
  basisAmount: number,
  activeTiersSorted: RewardTier[]
): {
  current_tier: RewardTier | null;
  next_tier: RewardTier | null;
  amount_to_next_tier: number;
  progress_percent: number;
  is_reward_eligible: boolean;
} {
  if (activeTiersSorted.length === 0) {
    return {
      current_tier: null,
      next_tier: null,
      amount_to_next_tier: 0,
      progress_percent: 0,
      is_reward_eligible: false,
    };
  }

  let currentTier: RewardTier | null = null;
  let nextTier: RewardTier | null = null;

  for (const tier of activeTiersSorted) {
    if (basisAmount + MONEY_EPSILON >= tier.min_threshold) {
      currentTier = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  if (!nextTier) {
    return {
      current_tier: currentTier,
      next_tier: null,
      amount_to_next_tier: 0,
      progress_percent: 100,
      is_reward_eligible: currentTier !== null,
    };
  }

  const prevThreshold = currentTier ? currentTier.min_threshold : 0;
  const span = Math.max(1, nextTier.min_threshold - prevThreshold);
  const progress = Math.max(
    0,
    Math.min(100, ((basisAmount - prevThreshold) / span) * 100)
  );

  return {
    current_tier: currentTier,
    next_tier: nextTier,
    amount_to_next_tier: Math.max(0, nextTier.min_threshold - basisAmount),
    progress_percent: Math.round(progress),
    is_reward_eligible: currentTier !== null,
  };
}

/**
 * Single-pass indexed aggregation of Sales Summary, Category Totals, Repeat Customers,
 * Returns, Outstanding Balances, and Configurable Rewards across all ERP records.
 */
export function calculateSalesSummary(
  dateRange?: DateRange,
  overrideRewardSettings?: RewardSettings
): SalesSummaryResult {
  const rewardSettings = overrideRewardSettings || getRewardSettings();
  const activeTiers = [...rewardSettings.tiers]
    .filter((t) => t.is_active)
    .sort((a, b) => a.min_threshold - b.min_threshold);

  const allCustomers = getCustomers();
  const allBills = getBills().filter((b) => b.status === "posted");
  const allReturns = getReturns().filter((r) => isApprovedReturn(r));
  const allDiscounts = getCustomerDiscounts().filter((d) => d.status !== "voided");

  // Deduplicate posted payments once to prevent double counting
  const seenPayments = new Set<string>();
  const allPayments: Payment[] = [];
  for (const p of getPayments()) {
    if (p.status !== "posted") continue;
    const key = p.id || p.receipt_number;
    if (seenPayments.has(key)) continue;
    seenPayments.add(key);
    allPayments.push(p);
  }

  // Map bills by ID for accurate sales-return category attribution
  const billById = new Map<string, Bill>(allBills.map((b) => [b.id, b]));

  interface AccCustomer {
    customer_id: string;
    customer_code: string;
    customer_name: string;
    phone: string;
    address: string;
    opening_balance: number;
    is_linked: boolean;
    is_unidentified: boolean;
    cat_gross: Record<SalesSummaryCategoryId, number>;
    cat_ret: Record<SalesSummaryCategoryId, number>;
    gross_purchase_total: number;
    returns_total: number;
    period_paid_total: number;
    lifetime_purchase_total: number;
    lifetime_returns_total: number;
    lifetime_discounts_total: number;
    lifetime_paid_total: number;
    bill_count: number;
    lifetime_bill_count: number;
    last_purchase_date: string | null;
    catSet: Set<SalesSummaryCategoryId>;
  }

  const custMap = new Map<string, AccCustomer>();
  const idByName = new Map<string, string>();

  const makeAcc = (
    id: string,
    name: string,
    linked: boolean,
    c?: Customer
  ): AccCustomer => ({
    customer_id: id,
    customer_code: c?.code || "—",
    customer_name: name,
    phone: c?.phone || "",
    address: c?.address || "",
    opening_balance: c?.opening_balance || 0,
    is_linked: linked,
    is_unidentified: Boolean(c?.is_unidentified),
    cat_gross: createEmptyCategoryBuckets(),
    cat_ret: createEmptyCategoryBuckets(),
    gross_purchase_total: 0,
    returns_total: 0,
    period_paid_total: 0,
    lifetime_purchase_total: 0,
    lifetime_returns_total: 0,
    lifetime_discounts_total: 0,
    lifetime_paid_total: 0,
    bill_count: 0,
    lifetime_bill_count: 0,
    last_purchase_date: null,
    catSet: new Set<SalesSummaryCategoryId>(),
  });

  for (const c of allCustomers) {
    if (custMap.has(c.id)) continue;
    custMap.set(c.id, makeAcc(c.id, c.name, true, c));
    const norm = c.name.trim().toUpperCase();
    if (!idByName.has(norm)) idByName.set(norm, c.id);
  }

  const accFor = (custId?: string, custName?: string): AccCustomer => {
    if (custId && custMap.has(custId)) return custMap.get(custId)!;
    const norm = (custName || "").trim().toUpperCase();
    const mappedId = norm ? idByName.get(norm) : undefined;
    if (mappedId && custMap.has(mappedId)) return custMap.get(mappedId)!;
    const fallbackId = `unlinked:${norm || custId || "UNKNOWN"}`;
    if (!custMap.has(fallbackId)) {
      custMap.set(
        fallbackId,
        makeAcc(fallbackId, custName || "UNKNOWN PARTY", false)
      );
    }
    return custMap.get(fallbackId)!;
  };

  // Global category accumulators for the active date range
  const catGross = createEmptyCategoryBuckets();
  const catRet = createEmptyCategoryBuckets();
  const catBillSets = {} as Record<SalesSummaryCategoryId, Set<string>>;
  for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
    catBillSets[def.id] = new Set<string>();
  }

  let totalGrossSales = 0;
  let totalReturns = 0;

  // 1. Aggregate posted bills (lifetime + period breakdown)
  for (const b of allBills) {
    const acc = accFor(b.customer_id, b.customer_name);
    const amt = Number(b.total_amount) || 0;
    acc.lifetime_purchase_total += amt;
    acc.lifetime_bill_count += 1;

    if (isDateInRange(b.bill_date, dateRange)) {
      totalGrossSales += amt;
      acc.gross_purchase_total += amt;
      acc.bill_count += 1;
      if (
        b.bill_date &&
        (!acc.last_purchase_date || b.bill_date > acc.last_purchase_date)
      ) {
        acc.last_purchase_date = b.bill_date;
      }

      const split = splitBillAmountByCategory(b);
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

  // 2. Aggregate approved sales returns (deducted from matching category & customer net sales)
  for (const r of allReturns) {
    const acc = accFor(r.customer_id, r.customer_name);
    const rAmt = Number(r.amount) || 0;
    acc.lifetime_returns_total += rAmt;

    if (isDateInRange(r.return_date, dateRange)) {
      totalReturns += rAmt;
      acc.returns_total += rAmt;

      const origBill = r.original_bill_id
        ? billById.get(r.original_bill_id)
        : undefined;
      const retSplit = splitReturnAmountByCategory(r, origBill);
      for (const k of Object.keys(retSplit) as SalesSummaryCategoryId[]) {
        catRet[k] += retSplit[k];
        acc.cat_ret[k] += retSplit[k];
      }
    }
  }

  // 3. Aggregate posted customer payments (lifetime + period receipts)
  for (const p of allPayments) {
    const acc = accFor(p.customer_id, p.customer_name);
    const amt = Number(p.amount) || 0;
    acc.lifetime_paid_total += amt;

    if (isDateInRange(p.payment_date, dateRange)) {
      acc.period_paid_total += amt;
    }
  }

  for (const d of allDiscounts) {
    const acc = accFor(d.customer_id, d.customer_name);
    acc.lifetime_discounts_total += Number(d.amount) || 0;
  }

  // 4. Finalize customer rows
  const customerRows: CustomerSalesSummaryRow[] = [];
  let repeatCustomers = 0;
  let rewardEligibleCustomers = 0;

  custMap.forEach((acc) => {
    const categoryTotals = createEmptyCategoryBuckets();
    for (const def of SUMMARY_CATEGORY_DEFINITIONS) {
      categoryTotals[def.id] = acc.cat_gross[def.id] - acc.cat_ret[def.id];
    }
    const netPurchaseTotal = acc.gross_purchase_total - acc.returns_total;

    const lifetimeNetBilled =
      acc.lifetime_purchase_total - acc.lifetime_returns_total;
    const outstandingBalance =
      acc.opening_balance + lifetimeNetBilled - acc.lifetime_discounts_total - acc.lifetime_paid_total;

    // Include customers who had activity in the selected period
    const hasPeriodActivity =
      acc.bill_count > 0 ||
      Math.abs(acc.returns_total) > MONEY_EPSILON ||
      Math.abs(acc.period_paid_total) > MONEY_EPSILON;

    if (!hasPeriodActivity) return;

    if (acc.bill_count > 1) repeatCustomers += 1;

    const rewardBasisAmount =
      rewardSettings.calculation_method === "net_paid"
        ? acc.period_paid_total
        : netPurchaseTotal;

    const rewardEval = evaluateCustomerReward(
      Math.max(0, rewardBasisAmount),
      activeTiers
    );
    if (rewardEval.is_reward_eligible) rewardEligibleCustomers += 1;

    customerRows.push({
      customer_id: acc.customer_id,
      customer_code: acc.customer_code,
      customer_name: acc.customer_name,
      phone: acc.phone,
      address: acc.address,
      is_linked: acc.is_linked,
      is_unidentified: acc.is_unidentified,
      category_totals: categoryTotals,
      gross_purchase_total: acc.gross_purchase_total,
      returns_total: acc.returns_total,
      net_purchase_total: netPurchaseTotal,
      period_paid_total: acc.period_paid_total,
      lifetime_purchase_total: lifetimeNetBilled,
      lifetime_paid_total: acc.lifetime_paid_total,
      outstanding_balance: outstandingBalance,
      bill_count: acc.bill_count,
      lifetime_bill_count: acc.lifetime_bill_count,
      last_purchase_date: acc.last_purchase_date,
      categories_present: Array.from(acc.catSet),
      reward_basis_amount: rewardBasisAmount,
      ...rewardEval,
    });
  });

  // Sort default ranking highest net purchase first
  customerRows.sort(
    (a, b) =>
      b.net_purchase_total - a.net_purchase_total || b.bill_count - a.bill_count
  );

  const totalNetSales = totalGrossSales - totalReturns;
  const totalPositiveNetCats = SUMMARY_CATEGORY_DEFINITIONS.reduce((sum, def) => {
    const net = catGross[def.id] - catRet[def.id];
    return sum + Math.max(0, net);
  }, 0);

  const categoryTotals: CategorySalesRow[] = SUMMARY_CATEGORY_DEFINITIONS.map(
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
    total_net_sales: totalNetSales,
    total_gross_sales: totalGrossSales,
    total_returns: totalReturns,
    total_customers: customerRows.filter((c) => c.bill_count > 0).length,
    registered_customers_count: allCustomers.length,
    repeat_customers: repeatCustomers,
    reward_eligible_customers: rewardEligibleCustomers,
    category_totals: categoryTotals,
    customers: customerRows,
    reward_settings: rewardSettings,
  };
}

export interface CustomerPurchaseLineItem {
  id: string;
  bill_id: string;
  bill_number: string;
  bill_date: string | null;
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

export interface CustomerSalesProfileData {
  customer: Customer | null;
  customer_name: string;
  customer_code: string;
  phone: string;
  address: string;
  lifetime_purchase: number;
  lifetime_gross_purchase: number;
  lifetime_returns: number;
  total_bills: number;
  total_paid: number;
  outstanding_balance: number;
  category_breakdown: {
    id: SalesSummaryCategoryId;
    label: string;
    color: string;
    amount: number;
    percentage: number;
  }[];
  purchase_history: CustomerPurchaseLineItem[];
  returns: SalesReturn[];
  bills: Bill[];
  reward_basis_amount: number;
  current_tier: RewardTier | null;
  next_tier: RewardTier | null;
  amount_to_next_tier: number;
  progress_percent: number;
  calculation_method: RewardCalculationMethod;
}

/**
 * Retrieve complete Customer Sales Profile (lifetime metrics, category breakdown,
 * loyalty tier progress, and line-item purchase history) for a single customer.
 */
export function getCustomerSalesProfile(
  customerIdOrName: string,
  historyDateRange?: DateRange
): CustomerSalesProfileData {
  const customers = getCustomers();
  const targetNorm = (customerIdOrName || "").trim().toUpperCase();
  const customer =
    customers.find(
      (c) =>
        c.id === customerIdOrName ||
        c.name.trim().toUpperCase() === targetNorm
    ) || null;

  const matchesCustomer = (cId?: string, cName?: string) => {
    if (customer) {
      if (cId && cId === customer.id) return true;
      return (cName || "").trim().toUpperCase() === customer.name.trim().toUpperCase();
    }
    return cId === customerIdOrName || (cName || "").trim().toUpperCase() === targetNorm;
  };

  const allBills = getBills().filter(
    (b) => b.status === "posted" && matchesCustomer(b.customer_id, b.customer_name)
  );
  const allReturns = getReturns().filter(
    (r) => isApprovedReturn(r) && matchesCustomer(r.customer_id, r.customer_name)
  );

  const seenPayments = new Set<string>();
  const customerPayments: Payment[] = [];
  for (const p of getPayments()) {
    if (p.status !== "posted") continue;
    if (!matchesCustomer(p.customer_id, p.customer_name)) continue;
    const key = p.id || p.receipt_number;
    if (seenPayments.has(key)) continue;
    seenPayments.add(key);
    customerPayments.push(p);
  }

  const billById = new Map(allBills.map((b) => [b.id, b]));
  const catNet = createEmptyCategoryBuckets();

  let lifetimeGross = 0;
  for (const b of allBills) {
    lifetimeGross += Number(b.total_amount) || 0;
    const split = splitBillAmountByCategory(b);
    for (const k of Object.keys(split) as SalesSummaryCategoryId[]) {
      catNet[k] += split[k];
    }
  }

  let lifetimeReturns = 0;
  for (const r of allReturns) {
    const rAmt = Number(r.amount) || 0;
    lifetimeReturns += rAmt;
    const orig = r.original_bill_id ? billById.get(r.original_bill_id) : undefined;
    const retSplit = splitReturnAmountByCategory(r, orig);
    for (const k of Object.keys(retSplit) as SalesSummaryCategoryId[]) {
      catNet[k] -= retSplit[k];
    }
  }

  const totalPaid = customerPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const totalDiscounts = getCustomerDiscounts()
    .filter((d) => d.status !== "voided" && matchesCustomer(d.customer_id, d.customer_name))
    .reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const lifetimePurchase = lifetimeGross - lifetimeReturns;
  const outstandingBalance =
    (customer?.opening_balance || 0) + lifetimePurchase - totalDiscounts - totalPaid;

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

  // Build detailed purchase history line items filtered by optional date range
  const purchaseHistory: CustomerPurchaseLineItem[] = [];
  const sortedBills = [...allBills].sort((a, b) =>
    (b.bill_date || "").localeCompare(a.bill_date || "")
  );

  for (const b of sortedBills) {
    if (!isDateInRange(b.bill_date, historyDateRange)) continue;
    const goods = (b.items || []).filter(
      (it) =>
        it.unit !== "SERVICE" &&
        !(it.item_name || "").toLowerCase().includes("labour") &&
        !(it.item_name || "").toLowerCase().includes("transport")
    );
    const itemsToRender = goods.length > 0 ? goods : b.items || [];

    if (itemsToRender.length === 0) {
      const catId = mapToSummaryCategory(b.bill_category);
      const def = SUMMARY_CATEGORY_BY_ID.get(catId)!;
      purchaseHistory.push({
        id: `${b.id}-summary`,
        bill_id: b.id,
        bill_number: b.bill_number,
        bill_date: b.bill_date,
        product_name: `${b.bill_category.toUpperCase()} Bill Items`,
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
        bill_id: b.id,
        bill_number: b.bill_number,
        bill_date: b.bill_date,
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

  const rewardSettings = getRewardSettings();
  const activeTiers = [...rewardSettings.tiers]
    .filter((t) => t.is_active)
    .sort((a, b) => a.min_threshold - b.min_threshold);
  const basis =
    rewardSettings.calculation_method === "net_paid"
      ? totalPaid
      : lifetimePurchase;
  const rewardEval = evaluateCustomerReward(Math.max(0, basis), activeTiers);

  return {
    customer,
    customer_name: customer?.name || sortedBills[0]?.customer_name || customerIdOrName,
    customer_code: customer?.code || "—",
    phone: customer?.phone || "",
    address: customer?.address || "",
    lifetime_purchase: lifetimePurchase,
    lifetime_gross_purchase: lifetimeGross,
    lifetime_returns: lifetimeReturns,
    total_bills: allBills.length,
    total_paid: totalPaid,
    outstanding_balance: outstandingBalance,
    category_breakdown: categoryBreakdown,
    purchase_history: purchaseHistory,
    returns: allReturns.filter((r) => isDateInRange(r.return_date, historyDateRange)),
    bills: sortedBills,
    reward_basis_amount: basis,
    ...rewardEval,
    calculation_method: rewardSettings.calculation_method,
  };
}
