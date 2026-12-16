import {
  getBills,
  getPayments,
  getReturns,
  getPurchaseBills,
  getSupplierPayments,
  getPurchaseReturns,
  getPurchaseBillSettlementInfo,
} from "./storage";
import { normalizeToYMD } from "./dateUtils";
import { getCategoryConfig, formatCurrency } from "./utils";
import type {
  Bill,
  Payment,
  SalesReturn,
  PurchaseBill,
  SupplierPayment,
  PurchaseReturn,
} from "./types";

export type DailyTransactionCategory =
  | "all"
  | "sales"
  | "purchase"
  | "payment"
  | "sales_return"
  | "purchase_return";

export interface DailySaleRow {
  id: string;
  date: string;
  billNumber: string;
  customerId: string;
  customerName: string;
  categoryLabel: string;
  categoryBadgeClass: string;
  description: string;
  amount: number;
  paymentMode: string;
  paymentStatus: string;
  source: Bill;
}

export interface DailyPurchaseRow {
  id: string;
  date: string;
  billNumber: string;
  supplierInvoiceNumber?: string;
  supplierId: string;
  supplierName: string;
  categoryLabel: string;
  categoryBadgeClass: string;
  description: string;
  amount: number;
  paymentStatus: "paid" | "partially_paid" | "unpaid";
  source: PurchaseBill;
}

export interface DailyPaymentRow {
  id: string;
  date: string;
  direction: "received" | "paid";
  voucherNumber: string;
  referenceNumber?: string;
  partyId: string;
  partyName: string;
  description: string;
  paymentMode: string;
  amount: number;
  isPendingClearing?: boolean;
  sourceType: "customer_payment" | "supplier_payment";
  source: Payment | SupplierPayment;
}

export interface DailySalesReturnRow {
  id: string;
  date: string;
  returnNumber: string;
  originalBillNumber: string;
  customerId: string;
  customerName: string;
  description: string;
  amount: number;
  status: SalesReturn["status"];
  source: SalesReturn;
}

export interface DailyPurchaseReturnRow {
  id: string;
  date: string;
  returnNumber: string;
  originalPurchaseBillNumber: string;
  supplierId: string;
  supplierName: string;
  description: string;
  amount: number;
  status: PurchaseReturn["status"];
  source: PurchaseReturn;
}

export interface DailyRecordsSummary {
  totalSales: number;
  salesCount: number;
  totalPurchase: number;
  purchaseCount: number;
  totalPayment: number;
  paymentCount: number;
  totalPaymentsReceived: number;
  paymentsReceivedCount: number;
  totalPaymentsPaid: number;
  paymentsPaidCount: number;
  totalSalesReturn: number;
  salesReturnCount: number;
  totalPurchaseReturn: number;
  purchaseReturnCount: number;
  totalTransactions: number;
}

export interface DailyDateCount {
  date: string;
  count: number;
}

export interface DailyRecordDateHints {
  allDates: DailyDateCount[];
  salesDates: DailyDateCount[];
  purchaseDates: DailyDateCount[];
  paymentDates: DailyDateCount[];
  salesReturnDates: DailyDateCount[];
  purchaseReturnDates: DailyDateCount[];
}

export interface DailyRecordsSnapshot {
  date: string;
  sales: DailySaleRow[];
  purchases: DailyPurchaseRow[];
  payments: DailyPaymentRow[];
  salesReturns: DailySalesReturnRow[];
  purchaseReturns: DailyPurchaseReturnRow[];
  summary: DailyRecordsSummary;
}

function summarizeSalesBillDescription(bill: Bill): string {
  const goods = (bill.items || []).filter(
    (it) =>
      it.unit !== "SERVICE" &&
      !(it.item_name || "").toLowerCase().includes("labour") &&
      !(it.item_name || "").toLowerCase().includes("transport")
  );

  if (goods.length > 0) {
    const parts = goods.slice(0, 2).map((it) => {
      const unitLabel = it.unit && it.unit !== "UNIT" ? ` ${it.unit}` : "";
      const brandLabel = it.brand ? ` (${it.brand})` : "";
      return `${it.quantity}${unitLabel} ${it.item_name}${brandLabel}`.trim();
    });
    const extraCount = goods.length - parts.length;
    const base = extraCount > 0 ? `${parts.join(", ")} +${extraCount} more` : parts.join(", ");
    const extras: string[] = [];
    if ((bill.labour_amount || 0) > 0) extras.push(`Labour ${formatCurrency(bill.labour_amount)}`);
    if ((bill.transport_amount || 0) > 0) extras.push(`Transport ${formatCurrency(bill.transport_amount)}`);
    return extras.length > 0 ? `${base} • ${extras.join(" & ")}` : base;
  }

  if (bill.cement_details) {
    return `${bill.cement_details.qty_bags} Bags ${bill.cement_details.cement_type} Cement`;
  }
  if (bill.rod_details) {
    return `${bill.rod_details.qty_kg} Kg ${bill.rod_details.rod_size} TMT Rod`;
  }
  if (bill.daily_details) {
    return `${bill.daily_details.item_type} Items`;
  }
  return bill.notes?.trim() || `${getCategoryConfig(bill.bill_category).label} Bill`;
}

function resolveSalesPaymentModeLabel(bill: Bill, postedPayments: Payment[]): string {
  const modes = new Set<string>();

  for (const pay of postedPayments) {
    const allocatedToBill = (pay.allocations || []).some((a) => a.bill_id === bill.id);
    if (!allocatedToBill) continue;
    if (Array.isArray(pay.entries) && pay.entries.length > 0) {
      for (const entry of pay.entries) {
        if (entry.payment_mode) modes.add(entry.payment_mode);
      }
    } else if (pay.payment_mode) {
      modes.add(pay.payment_mode);
    }
  }

  if (modes.size > 0) {
    return Array.from(modes).join(" + ");
  }

  if (bill.payment_status === "paid" || bill.payment_status === "legacy_paid_yes") {
    return "Paid / Cash";
  }
  if (bill.payment_status === "partially_paid") {
    return "Partial / Credit";
  }
  return "Credit / Unpaid";
}

function summarizePurchaseDescription(bill: PurchaseBill): string {
  if (bill.bill_category === "cement" && bill.cement_details) {
    const qty = bill.cement_details.qty_bags;
    const brand = bill.cement_details.cement_type;
    const rate = bill.cement_details.unit_rate;
    const extras: string[] = [];
    if ((bill.labour_unloading_amount || 0) > 0) {
      extras.push(`Labour ${formatCurrency(bill.labour_unloading_amount)}`);
    }
    if ((bill.staff_stock_amount || 0) > 0) {
      extras.push(`Staff ${formatCurrency(bill.staff_stock_amount)}`);
    }
    const suffix = extras.length > 0 ? ` • ${extras.join(", ")}` : "";
    return `${qty} Bags ${brand} Cement @ ₹${rate}/bag${suffix}`;
  }

  if (bill.bill_category === "rod" && bill.rod_details) {
    return `${bill.rod_details.qty_kg} Kg ${bill.rod_details.rod_size} TMT Rod @ ₹${bill.rod_details.rate_per_kg}/kg`;
  }

  const goods = (bill.items || []).filter((it) => it.unit !== "SERVICE");
  if (goods.length > 0) {
    const preview = goods
      .slice(0, 2)
      .map((it) => `${it.quantity} ${it.unit || "Unit"} ${it.item_name}`.trim())
      .join(", ");
    return goods.length > 2 ? `${preview} +${goods.length - 2} more` : preview;
  }

  return bill.notes?.trim() || `${getCategoryConfig(bill.bill_category).label} Purchase`;
}

function summarizeCustomerPaymentDescription(pay: Payment): string {
  const parts: string[] = [];
  if (pay.allocations && pay.allocations.length > 0) {
    const billNums = Array.from(new Set(pay.allocations.map((a) => a.bill_number).filter(Boolean)));
    if (billNums.length > 0) {
      parts.push(`Against Bill ${billNums.slice(0, 3).join(", ")}${billNums.length > 3 ? ` +${billNums.length - 3}` : ""}`);
    }
  } else {
    parts.push("On Account / Advance Receipt");
  }

  if (Array.isArray(pay.entries) && pay.entries.length > 1) {
    const split = pay.entries.map((e) => `${e.payment_mode} ${formatCurrency(e.amount)}`).join(" + ");
    parts.push(`(${split})`);
  } else if (Array.isArray(pay.entries) && pay.entries.length === 1 && pay.entries[0].provider) {
    parts.push(pay.entries[0].provider);
  }
  if (pay.notes?.trim()) {
    parts.push(pay.notes.trim());
  }
  return parts.join(" • ");
}

function summarizeSupplierPaymentDescription(pay: SupplierPayment): string {
  const parts: string[] = [];
  if (pay.allocations && pay.allocations.length > 0) {
    const nums = Array.from(
      new Set(
        pay.allocations
          .map((a) => a.supplier_invoice_number || a.purchase_number)
          .filter(Boolean)
      )
    );
    if (nums.length > 0) {
      parts.push(`Against ${nums.slice(0, 3).join(", ")}${nums.length > 3 ? ` +${nums.length - 3}` : ""}`);
    }
  } else {
    parts.push("Supplier Advance / On Account");
  }
  if (Array.isArray(pay.entries) && pay.entries.length > 1) {
    const split = pay.entries.map((e) => `${e.payment_mode} ${formatCurrency(e.amount)}`).join(" + ");
    parts.push(`(${split})`);
  } else if (Array.isArray(pay.entries) && pay.entries.length === 1 && pay.entries[0].provider) {
    parts.push(pay.entries[0].provider);
  }
  if (pay.notes?.trim()) {
    parts.push(pay.notes.trim());
  }
  return parts.join(" • ");
}

function summarizeSalesReturnDescription(ret: SalesReturn): string {
  const goods = (ret.items || []).filter((it) => it.unit !== "SERVICE");
  if (goods.length > 0) {
    const summary = goods
      .slice(0, 2)
      .map((it) => `${it.quantity} ${it.unit} ${it.item_name}${it.brand ? ` (${it.brand})` : ""}`.trim())
      .join(", ");
    const base = goods.length > 2 ? `${summary} +${goods.length - 2} more` : summary;
    return ret.reason?.trim() ? `${base} • ${ret.reason.trim()}` : base;
  }

  if (ret.cement_details) {
    return `${ret.cement_details.qty_bags} Bags ${ret.cement_details.cement_type} Cement${ret.reason ? ` • ${ret.reason}` : ""}`;
  }
  if (ret.rod_details) {
    return `${ret.rod_details.qty_kg} Kg ${ret.rod_details.rod_size} Rod${ret.reason ? ` • ${ret.reason}` : ""}`;
  }

  return ret.reason?.trim() || `${ret.item_type || "Goods"} Return`;
}

function summarizePurchaseReturnDescription(ret: PurchaseReturn): string {
  const specParts = [ret.item_type, ret.brand_or_size].filter(Boolean).join(" - ");
  const qtyText = ret.qty && ret.qty > 0 ? `Qty: ${ret.qty}` : "";
  const head = [specParts, qtyText].filter(Boolean).join(" • ");
  if (ret.reason?.trim()) {
    return head ? `${head} — ${ret.reason.trim()}` : ret.reason.trim();
  }
  return head || "Purchase Debit Note";
}

/**
 * Fetches and aggregates real transactions from storage strictly matching `selectedYMD` (YYYY-MM-DD),
 * optionally filtering by search string (party name, bill/voucher/return #, or description).
 */
export function getDailyRecordsSnapshot(
  selectedYMD: string,
  searchQuery: string = ""
): DailyRecordsSnapshot {
  const targetYMD = normalizeToYMD(selectedYMD);
  const q = searchQuery.trim().toLowerCase();

  if (!targetYMD) {
    return {
      date: selectedYMD,
      sales: [],
      purchases: [],
      payments: [],
      salesReturns: [],
      purchaseReturns: [],
      summary: {
        totalSales: 0,
        salesCount: 0,
        totalPurchase: 0,
        purchaseCount: 0,
        totalPayment: 0,
        paymentCount: 0,
        totalPaymentsReceived: 0,
        paymentsReceivedCount: 0,
        totalPaymentsPaid: 0,
        paymentsPaidCount: 0,
        totalSalesReturn: 0,
        salesReturnCount: 0,
        totalPurchaseReturn: 0,
        purchaseReturnCount: 0,
        totalTransactions: 0,
      },
    };
  }

  const allBills = getBills();
  const allPayments = getPayments().filter((p) => p.status === "posted");
  const allSalesReturns = getReturns();
  const allPurchaseBills = getPurchaseBills().filter((b) => b.status === "posted");
  const allSupplierPayments = getSupplierPayments().filter((p) => p.status === "posted");
  const allPurchaseReturns = getPurchaseReturns().filter((r) => r.status !== "voided");

  // 1. Sales (Posted invoices strictly on selectedYMD)
  const seenSaleIds = new Set<string>();
  const sales: DailySaleRow[] = [];
  for (const bill of allBills) {
    if (bill.status !== "posted") continue;
    if (seenSaleIds.has(bill.id)) continue;
    const billYMD = normalizeToYMD(bill.bill_date);
    if (billYMD !== targetYMD) continue;
    seenSaleIds.add(bill.id);

    const cat = getCategoryConfig(bill.bill_category);
    const description = summarizeSalesBillDescription(bill);
    const paymentMode = resolveSalesPaymentModeLabel(bill, allPayments);

    if (
      q &&
      !bill.bill_number.toLowerCase().includes(q) &&
      !bill.customer_name.toLowerCase().includes(q) &&
      !description.toLowerCase().includes(q)
    ) {
      continue;
    }

    sales.push({
      id: bill.id,
      date: billYMD,
      billNumber: bill.bill_number,
      customerId: bill.customer_id,
      customerName: bill.customer_name,
      categoryLabel: cat.shortLabel,
      categoryBadgeClass: cat.badgeClass,
      description,
      amount: Number(bill.total_amount) || 0,
      paymentMode,
      paymentStatus: bill.payment_status,
      source: bill,
    });
  }

  // 2. Purchases (Posted purchase invoices strictly on selectedYMD)
  const seenPurchaseIds = new Set<string>();
  const purchases: DailyPurchaseRow[] = [];
  for (const pBill of allPurchaseBills) {
    if (seenPurchaseIds.has(pBill.id)) continue;
    const pYMD = normalizeToYMD(pBill.purchase_date);
    if (pYMD !== targetYMD) continue;
    seenPurchaseIds.add(pBill.id);

    const cat = getCategoryConfig(pBill.bill_category);
    const description = summarizePurchaseDescription(pBill);
    const settlement = getPurchaseBillSettlementInfo(
      pBill.id,
      allSupplierPayments,
      allPurchaseReturns,
      allPurchaseBills
    );

    if (
      q &&
      !pBill.purchase_number.toLowerCase().includes(q) &&
      !(pBill.supplier_invoice_number || "").toLowerCase().includes(q) &&
      !pBill.supplier_name.toLowerCase().includes(q) &&
      !description.toLowerCase().includes(q)
    ) {
      continue;
    }

    purchases.push({
      id: pBill.id,
      date: pYMD,
      billNumber: pBill.purchase_number,
      supplierInvoiceNumber: pBill.supplier_invoice_number,
      supplierId: pBill.supplier_id,
      supplierName: pBill.supplier_name,
      categoryLabel: cat.shortLabel,
      categoryBadgeClass: cat.badgeClass,
      description,
      amount: Number(pBill.total_amount) || 0,
      paymentStatus: settlement.payment_status,
      source: pBill,
    });
  }

  // 3. Payments (Customer receipts + Supplier payments strictly on selectedYMD)
  const seenPaymentKeys = new Set<string>();
  const payments: DailyPaymentRow[] = [];

  for (const pay of allPayments) {
    const key = `cust-${pay.id}`;
    if (seenPaymentKeys.has(key)) continue;
    const pYMD = normalizeToYMD(pay.payment_date || pay.entries?.[0]?.payment_date);
    if (pYMD !== targetYMD) continue;
    seenPaymentKeys.add(key);

    const modeText =
      Array.isArray(pay.entries) && pay.entries.length > 0
        ? Array.from(new Set(pay.entries.map((e) => e.payment_mode))).join(" + ")
        : pay.payment_mode;
    const description = summarizeCustomerPaymentDescription(pay);

    if (
      q &&
      !pay.receipt_number.toLowerCase().includes(q) &&
      !(pay.reference_number || "").toLowerCase().includes(q) &&
      !pay.customer_name.toLowerCase().includes(q) &&
      !description.toLowerCase().includes(q)
    ) {
      continue;
    }

    payments.push({
      id: pay.id,
      date: pYMD,
      direction: "received",
      voucherNumber: pay.receipt_number,
      referenceNumber: pay.reference_number,
      partyId: pay.customer_id,
      partyName: pay.customer_name,
      description,
      paymentMode: modeText,
      amount: Number(pay.amount) || 0,
      isPendingClearing: pay.allocation_status === "pending_confirmation",
      sourceType: "customer_payment",
      source: pay,
    });
  }

  for (const spay of allSupplierPayments) {
    const key = `sup-${spay.id}`;
    if (seenPaymentKeys.has(key)) continue;
    const spYMD = normalizeToYMD(spay.payment_date || spay.entries?.[0]?.payment_date);
    if (spYMD !== targetYMD) continue;
    seenPaymentKeys.add(key);

    const description = summarizeSupplierPaymentDescription(spay);
    const modeText =
      Array.isArray(spay.entries) && spay.entries.length > 0
        ? Array.from(new Set(spay.entries.map((e) => e.payment_mode))).join(" + ")
        : spay.payment_mode;

    if (
      q &&
      !spay.voucher_number.toLowerCase().includes(q) &&
      !(spay.reference_number || "").toLowerCase().includes(q) &&
      !spay.supplier_name.toLowerCase().includes(q) &&
      !modeText.toLowerCase().includes(q) &&
      !description.toLowerCase().includes(q)
    ) {
      continue;
    }

    payments.push({
      id: spay.id,
      date: spYMD,
      direction: "paid",
      voucherNumber: spay.voucher_number,
      referenceNumber: spay.reference_number,
      partyId: spay.supplier_id,
      partyName: spay.supplier_name,
      description,
      paymentMode: modeText,
      amount: Number(spay.amount) || 0,
      isPendingClearing: spay.allocation_status === "pending_confirmation",
      sourceType: "supplier_payment",
      source: spay,
    });
  }

  // Sort combined payments by created_at descending so newest appears first
  payments.sort((a, b) => (b.source.created_at || "").localeCompare(a.source.created_at || ""));

  // 4. Sales Returns (non-voided, non-rejected strictly on selectedYMD)
  const seenSalesRetIds = new Set<string>();
  const salesReturns: DailySalesReturnRow[] = [];
  for (const ret of allSalesReturns) {
    if (ret.status === "voided" || ret.status === "rejected") continue;
    if (seenSalesRetIds.has(ret.id)) continue;
    const rYMD = normalizeToYMD(ret.return_date);
    if (rYMD !== targetYMD) continue;
    seenSalesRetIds.add(ret.id);

    const description = summarizeSalesReturnDescription(ret);
    const origBillNo = ret.original_bill_number || "Direct Return";

    if (
      q &&
      !ret.return_number.toLowerCase().includes(q) &&
      !origBillNo.toLowerCase().includes(q) &&
      !ret.customer_name.toLowerCase().includes(q) &&
      !description.toLowerCase().includes(q)
    ) {
      continue;
    }

    salesReturns.push({
      id: ret.id,
      date: rYMD,
      returnNumber: ret.return_number,
      originalBillNumber: origBillNo,
      customerId: ret.customer_id,
      customerName: ret.customer_name,
      description,
      amount: Number(ret.amount) || 0,
      status: ret.status,
      source: ret,
    });
  }

  // 5. Purchase Returns (non-voided debit notes strictly on selectedYMD)
  const seenPurchaseRetIds = new Set<string>();
  const purchaseReturns: DailyPurchaseReturnRow[] = [];
  for (const pret of allPurchaseReturns) {
    if (seenPurchaseRetIds.has(pret.id)) continue;
    const prYMD = normalizeToYMD(pret.return_date);
    if (prYMD !== targetYMD) continue;
    seenPurchaseRetIds.add(pret.id);

    const description = summarizePurchaseReturnDescription(pret);
    const origPurchaseNo = pret.purchase_number || "General Debit Note";

    if (
      q &&
      !pret.debit_note_number.toLowerCase().includes(q) &&
      !origPurchaseNo.toLowerCase().includes(q) &&
      !pret.supplier_name.toLowerCase().includes(q) &&
      !description.toLowerCase().includes(q)
    ) {
      continue;
    }

    purchaseReturns.push({
      id: pret.id,
      date: prYMD,
      returnNumber: pret.debit_note_number,
      originalPurchaseBillNumber: origPurchaseNo,
      supplierId: pret.supplier_id,
      supplierName: pret.supplier_name,
      description,
      amount: Number(pret.amount) || 0,
      status: pret.status,
      source: pret,
    });
  }

  const totalSales = Number(sales.reduce((s, r) => s + r.amount, 0).toFixed(2));
  const totalPurchase = Number(purchases.reduce((s, r) => s + r.amount, 0).toFixed(2));
  const receivedRows = payments.filter((p) => p.direction === "received");
  const paidRows = payments.filter((p) => p.direction === "paid");
  const totalPaymentsReceived = Number(receivedRows.reduce((s, r) => s + r.amount, 0).toFixed(2));
  const totalPaymentsPaid = Number(paidRows.reduce((s, r) => s + r.amount, 0).toFixed(2));
  const totalPayment = Number((totalPaymentsReceived + totalPaymentsPaid).toFixed(2));
  const totalSalesReturn = Number(salesReturns.reduce((s, r) => s + r.amount, 0).toFixed(2));
  const totalPurchaseReturn = Number(purchaseReturns.reduce((s, r) => s + r.amount, 0).toFixed(2));

  return {
    date: targetYMD,
    sales,
    purchases,
    payments,
    salesReturns,
    purchaseReturns,
    summary: {
      totalSales,
      salesCount: sales.length,
      totalPurchase,
      purchaseCount: purchases.length,
      totalPayment,
      paymentCount: payments.length,
      totalPaymentsReceived,
      paymentsReceivedCount: receivedRows.length,
      totalPaymentsPaid,
      paymentsPaidCount: paidRows.length,
      totalSalesReturn,
      salesReturnCount: salesReturns.length,
      totalPurchaseReturn,
      purchaseReturnCount: purchaseReturns.length,
      totalTransactions:
        sales.length +
        purchases.length +
        payments.length +
        salesReturns.length +
        purchaseReturns.length,
    },
  };
}

function summarizeDateCounts(rawDates: Array<string | null | undefined>, limit = 6): DailyDateCount[] {
  const counts = new Map<string, number>();
  for (const raw of rawDates) {
    const ymd = normalizeToYMD(raw);
    if (!ymd) continue;
    counts.set(ymd, (counts.get(ymd) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, limit)
    .map(([date, count]) => ({ date, count }));
}

export function getDailyRecordDateHints(): DailyRecordDateHints {
  const salesRaw = getBills()
    .filter((b) => b.status === "posted")
    .map((b) => b.bill_date);
  const purchaseRaw = getPurchaseBills()
    .filter((b) => b.status === "posted")
    .map((b) => b.purchase_date);
  const custPayRaw = getPayments()
    .filter((p) => p.status === "posted")
    .map((p) => p.payment_date || p.entries?.[0]?.payment_date);
  const supPayRaw = getSupplierPayments()
    .filter((p) => p.status === "posted")
    .map((p) => p.payment_date || p.entries?.[0]?.payment_date);
  const salesRetRaw = getReturns()
    .filter((r) => r.status !== "voided" && r.status !== "rejected")
    .map((r) => r.return_date);
  const purchaseRetRaw = getPurchaseReturns()
    .filter((r) => r.status !== "voided")
    .map((r) => r.return_date);

  return {
    allDates: summarizeDateCounts([
      ...salesRaw,
      ...purchaseRaw,
      ...custPayRaw,
      ...supPayRaw,
      ...salesRetRaw,
      ...purchaseRetRaw,
    ]),
    salesDates: summarizeDateCounts(salesRaw),
    purchaseDates: summarizeDateCounts(purchaseRaw),
    paymentDates: summarizeDateCounts([...custPayRaw, ...supPayRaw]),
    salesReturnDates: summarizeDateCounts(salesRetRaw),
    purchaseReturnDates: summarizeDateCounts(purchaseRetRaw),
  };
}
