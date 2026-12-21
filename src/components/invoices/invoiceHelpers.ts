import { AppliedDynamicDiscount, Bill } from "@/lib/types";
import type { BillSettlementInfo } from "@/lib/storage";
import { parseDynamicDiscountsJson } from "@/lib/billCalculations";

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h === 0) return twoDigitWords(rem);
  return rem > 0 ? `${ONES[h]} Hundred ${twoDigitWords(rem)}` : `${ONES[h]} Hundred`;
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  let n = Math.floor(Math.abs(num));
  const parts: string[] = [];

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (n > 0) parts.push(threeDigitWords(n));

  return parts.join(" ");
}

/**
 * Convert an INR amount into Indian currency words (e.g. "Rupees Seventeen Thousand Nine Hundred Fifty Eight and Four Paise Only").
 */
export function formatIndianNumberInWords(amount: number | null | undefined): string {
  const safe = Number(amount) || 0;
  const rounded = Math.round(Math.abs(safe) * 100);
  const rupees = Math.floor(rounded / 100);
  const paise = rounded % 100;

  const rupeeText = integerToIndianWords(rupees);
  if (paise > 0) {
    return `INR ${rupeeText} and ${twoDigitWords(paise)} Paise Only`;
  }
  return `INR ${rupeeText} Only`;
}

/**
 * Format integer or fractional quantities cleanly (e.g. 185 -> "185", 63.256 -> "63.256", 2.5 -> "2.5").
 */
export function formatQuantityValue(qty: number | null | undefined): string {
  const n = Number(qty);
  if (!Number.isFinite(n)) return "0";
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(4)));
}

export interface InvoiceFinancialSummary {
  goodsSubtotal: number;
  categoriesSubtotal: number;
  discountAmount: number;
  appliedDiscounts: AppliedDynamicDiscount[];
  grandTotalBeforeRoundOff: number;
  labourTotal: number;
  labourLoading?: { qty: number; rate: number; total: number };
  labourUnloading?: { qty: number; rate: number; total: number };
  labourExtraLoad?: { qty: number; rate: number; total: number };
  labourStaffStock?: { qty: number; rate: number; total: number };
  staffStockAmount: number;
  transportAmount: number;
  taxableAmount: number;
  taxAmount: number;
  hasGst: boolean;
  roundOff: number;
  grandTotal: number;
  amountPaid: number;
  returnsCredit: number;
  balanceDue: number;
  paymentStatusLabel: string;
  paymentStatusTone: "paid" | "partial" | "unpaid";
}

export function computeInvoiceSummary(
  bill: Bill,
  settlement?: BillSettlementInfo
): InvoiceFinancialSummary {
  const goodsItems = (bill.items || []).filter(
    (it) =>
      it.unit !== "SERVICE" &&
      !(it.item_name || "").toLowerCase().includes("labour") &&
      !(it.item_name || "").toLowerCase().includes("staff & stock") &&
      !(it.item_name || "").toLowerCase().includes("transport")
  );
  const itemsSum = goodsItems.reduce((acc, it) => acc + (Number(it.total_amount) || 0), 0);

  const labourLoading =
    bill.labour_details?.loading && bill.labour_details.loading.total > 0
      ? bill.labour_details.loading
      : undefined;
  const labourUnloading =
    bill.labour_details?.unloading && bill.labour_details.unloading.total > 0
      ? bill.labour_details.unloading
      : undefined;
  const labourExtraLoad =
    bill.labour_details?.extra_load && bill.labour_details.extra_load.total > 0
      ? bill.labour_details.extra_load
      : undefined;
  const labourStaffStock =
    bill.labour_details?.staff_stock && bill.labour_details.staff_stock.total > 0
      ? bill.labour_details.staff_stock
      : undefined;

  const labourTotal = Number(
    bill.labour_amount ?? bill.labour_details?.total_labour ?? 0
  );
  const staffStockAmount = Number(
    bill.staff_stock_amount ?? bill.labour_details?.staff_stock?.total ?? 0
  );
  const transportAmount = Number(bill.transport_amount) || 0;
  const appliedDiscounts = parseDynamicDiscountsJson(bill.dynamic_discounts_json);
  const discountAmount = Number(
    bill.total_dynamic_discount ?? bill.discount_amount ?? 0
  );
  const taxAmount = Number(bill.tax_amount) || 0;
  const grandTotal = Number(bill.final_invoice_total ?? bill.total_amount) || 0;

  const goodsSubtotal =
    Number(bill.subtotal) > 0
      ? Number(bill.subtotal)
      : itemsSum > 0
      ? itemsSum
      : Math.max(0, grandTotal - labourTotal - staffStockAmount - transportAmount - taxAmount + discountAmount);

  const categoriesSubtotal =
    bill.categories_subtotal !== undefined
      ? Number(bill.categories_subtotal)
      : Math.round((goodsSubtotal + labourTotal + staffStockAmount + transportAmount) * 100) / 100;

  const taxableAmount = Math.max(
    0,
    categoriesSubtotal - discountAmount
  );

  const grandTotalBeforeRoundOff =
    bill.grand_total_before_round_off !== undefined
      ? Number(bill.grand_total_before_round_off)
      : Math.max(0, Math.round((taxableAmount + taxAmount) * 100) / 100);

  const computedTotal = taxableAmount + taxAmount;
  const rawRoundOff = Math.round((grandTotal - computedTotal) * 100) / 100;
  const roundOff =
    bill.round_off_amount !== undefined
      ? Number(bill.round_off_amount)
      : Math.abs(rawRoundOff) >= 0.01 && Math.abs(rawRoundOff) <= 1
      ? rawRoundOff
      : 0;

  const isLegacyPaid = bill.payment_status === "legacy_paid_yes";
  const amountPaid = settlement
    ? settlement.allocated_payments_amount
    : isLegacyPaid || bill.payment_status === "paid"
    ? grandTotal
    : 0;
  const returnsCredit = settlement ? settlement.approved_returns_amount : 0;
  const balanceDue = isLegacyPaid
    ? 0
    : settlement
    ? Math.max(0, settlement.remaining_balance)
    : bill.payment_status === "paid"
    ? 0
    : grandTotal;

  let paymentStatusLabel = "Unpaid / Credit";
  let paymentStatusTone: "paid" | "partial" | "unpaid" = "unpaid";

  if (isLegacyPaid || balanceDue <= 0.005) {
    paymentStatusLabel = isLegacyPaid ? "Legacy Paid" : "Paid in Full";
    paymentStatusTone = "paid";
  } else if (amountPaid > 0.005 || returnsCredit > 0.005) {
    paymentStatusLabel = "Partially Paid";
    paymentStatusTone = "partial";
  }

  return {
    goodsSubtotal,
    categoriesSubtotal,
    discountAmount,
    appliedDiscounts,
    grandTotalBeforeRoundOff,
    labourTotal,
    labourLoading,
    labourUnloading,
    labourExtraLoad,
    labourStaffStock,
    staffStockAmount,
    transportAmount,
    taxableAmount,
    taxAmount,
    hasGst: taxAmount > 0.005,
    roundOff,
    grandTotal,
    amountPaid,
    returnsCredit,
    balanceDue,
    paymentStatusLabel,
    paymentStatusTone,
  };
}
