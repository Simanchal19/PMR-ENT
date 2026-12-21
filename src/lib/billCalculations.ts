import {
  AppliedDynamicDiscount,
  BillCategory,
  DynamicDiscountInput,
  DynamicDiscountType,
} from "./types";

export const ALL_SALES_CATEGORY_IDS: BillCategory[] = [
  "mix",
  "cement",
  "rod",
  "daily",
  "plumbing",
  "hardware",
  "paints",
  "machinery",
  "ceramic",
];

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export interface SalesBillCalculationInput {
  categoryTotals: Partial<Record<BillCategory, number>>;
  labourLoading?: number;
  labourUnloading?: number;
  labourExtraLoad?: number;
  staffStockCharges?: number;
  transportCharges?: number;
  dynamicDiscounts?: DynamicDiscountInput[];
  enableRoundOff?: boolean;
  roundOffStep?: number;
}

export interface SalesBillCalculationResult {
  category_totals: Record<BillCategory, number>;
  all_categories_goods_total: number;
  labour_total: number;
  staff_stock_total: number;
  transport_total: number;
  categories_subtotal: number;
  applied_discounts: AppliedDynamicDiscount[];
  dynamic_discounts_json: string;
  total_dynamic_discount: number;
  remaining_after_discounts: number;
  grand_total_before_round_off: number;
  round_off_amount: number;
  final_invoice_total: number;
}

function defaultDiscountLabel(type: DynamicDiscountType, idx: number): string {
  if (type === "percent") return `Discount #${idx + 1} (%)`;
  if (type === "target") return `Target Balance Adjustment #${idx + 1}`;
  return `Flat Discount #${idx + 1} (₹)`;
}

/**
 * Pure sequential sales billing total, dynamic discount, and round-off engine.
 * Aggregates all 9 product categories plus applicable labour, staff/stock, and transport
 * charges into `categories_subtotal`, applies each dynamic discount sequentially against
 * the remaining amount left, and computes pre-round-off and final rounded payable totals.
 */
export function calculateSalesBillTotals(
  input: SalesBillCalculationInput
): SalesBillCalculationResult {
  const categoryTotals = {} as Record<BillCategory, number>;
  let allCategoriesGoodsTotal = 0;

  for (const catId of ALL_SALES_CATEGORY_IDS) {
    const val = round2(Math.max(0, Number(input.categoryTotals?.[catId]) || 0));
    categoryTotals[catId] = val;
    allCategoriesGoodsTotal = round2(allCategoriesGoodsTotal + val);
  }

  const loading = round2(Math.max(0, Number(input.labourLoading) || 0));
  const unloading = round2(Math.max(0, Number(input.labourUnloading) || 0));
  const extraLoad = round2(Math.max(0, Number(input.labourExtraLoad) || 0));
  const staffStockTotal = round2(Math.max(0, Number(input.staffStockCharges) || 0));
  const labourTotal = round2(loading + unloading + extraLoad);
  const transportTotal = round2(Math.max(0, Number(input.transportCharges) || 0));

  const categoriesSubtotal = round2(
    allCategoriesGoodsTotal + labourTotal + staffStockTotal + transportTotal
  );

  let remaining = categoriesSubtotal;
  const appliedDiscounts: AppliedDynamicDiscount[] = [];
  const rawDiscounts = input.dynamicDiscounts || [];

  for (let idx = 0; idx < rawDiscounts.length; idx++) {
    const row = rawDiscounts[idx];
    const baseBefore = remaining;
    const rawVal = Math.max(0, Number(row.value) || 0);
    const isInactiveBlankTarget =
      row.type === "target" && row.isActive === false;

    let applied = 0;
    if (!isInactiveBlankTarget) {
      if (row.type === "flat") {
        applied = round2(Math.min(rawVal, remaining));
      } else if (row.type === "percent") {
        const clampedPct = Math.min(100, rawVal);
        applied = round2(Math.min(remaining, round2(remaining * (clampedPct / 100))));
      } else if (row.type === "target") {
        const clampedTarget = round2(Math.min(remaining, rawVal));
        applied = round2(Math.max(0, remaining - clampedTarget));
      }
    }

    remaining = Math.max(0, round2(remaining - applied));

    appliedDiscounts.push({
      id: row.id || `disc-${idx + 1}`,
      label: (row.label || "").trim() || defaultDiscountLabel(row.type, idx),
      type: row.type,
      value: row.type === "percent" ? Math.min(100, rawVal) : rawVal,
      base_before: baseBefore,
      applied_amount: applied,
      remaining_after: remaining,
    });
  }

  const totalDynamicDiscount = round2(categoriesSubtotal - remaining);
  const grandTotalBeforeRoundOff = Math.max(
    0,
    round2(categoriesSubtotal - totalDynamicDiscount)
  );

  const enableRoundOff = input.enableRoundOff !== false;
  const step = Number(input.roundOffStep) > 0 ? Number(input.roundOffStep) : 1;

  let roundOffAmount = 0;
  if (enableRoundOff && grandTotalBeforeRoundOff > 0) {
    const roundedTarget =
      step === 1
        ? Math.round(grandTotalBeforeRoundOff)
        : Math.round(grandTotalBeforeRoundOff / step) * step;
    roundOffAmount = round2(roundedTarget - grandTotalBeforeRoundOff);
  }

  const finalInvoiceTotal = Math.max(
    0,
    round2(grandTotalBeforeRoundOff + roundOffAmount)
  );

  return {
    category_totals: categoryTotals,
    all_categories_goods_total: allCategoriesGoodsTotal,
    labour_total: labourTotal,
    staff_stock_total: staffStockTotal,
    transport_total: transportTotal,
    categories_subtotal: categoriesSubtotal,
    applied_discounts: appliedDiscounts,
    dynamic_discounts_json: JSON.stringify(appliedDiscounts),
    total_dynamic_discount: totalDynamicDiscount,
    remaining_after_discounts: grandTotalBeforeRoundOff,
    grand_total_before_round_off: grandTotalBeforeRoundOff,
    round_off_amount: roundOffAmount,
    final_invoice_total: finalInvoiceTotal,
  };
}

export function parseDynamicDiscountsJson(
  json?: string | null
): AppliedDynamicDiscount[] {
  if (!json || typeof json !== "string") return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item, idx) => ({
        id: String(item.id || `disc-${idx + 1}`),
        label: String(item.label || `Discount #${idx + 1}`),
        type:
          item.type === "percent" || item.type === "flat" || item.type === "target"
            ? item.type
            : "flat",
        value: Number(item.value) || 0,
        base_before: Number(item.base_before) || 0,
        applied_amount: Number(item.applied_amount) || 0,
        remaining_after: Number(item.remaining_after) || 0,
      }));
  } catch {
    return [];
  }
}
