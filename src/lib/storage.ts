import seedData from "../data/seedData.json";
import { getCategoryConfig } from "./utils";
import { assertValidTransactionDate, validateTransactionDate } from "./dateUtils";
import { 
  Customer, 
  Bill, 
  Payment, 
  SalesReturn, 
  CashTransaction, 
  DashboardMetrics,
  PaymentAllocation,
  UserRole,
  BillCategory,
  AuditLog,
  CementBrand,
  RodSize,
  HardwareItem,
  PaymentModeOption,
  ExpenseCategoryOption,
  BusinessProfile,
  Supplier,
  PurchaseBill,
  SupplierPayment,
  SupplierPaymentAllocation,
  PurchaseReturn,
  StockItemSummary,
  PaymentMode,
  PaymentEntry,
  PaymentEntryStatus,
  ChequeStatus,
  CashDenominationValue,
  BusinessBankAccount,
  UpiProviderOption,
  EstimateItem,
  HouseEstimate,
  Influencer,
  InfluencerSegment,
  SavedProductEntry,
  ProductSuggestionItem,
  CustomerDiscount,
} from "./types";
import { DateRange, isDateInRange } from "./period";
import {
  persistSyncedCollection,
  clearSyncedCollections,
  registerErpBootstrapCollector,
  readMemoryCollection,
  writeMemoryCollectionSilent,
  SYNC_COLLECTION_KEYS,
} from "./erpSync";

const STORAGE_KEYS = {
  CUSTOMERS: "tpm_customers_v4",
  BILLS: "tpm_bills_v4",
  PAYMENTS: "tpm_payments_v4",
  RETURNS: "tpm_returns_v4",
  CASH_GIVEN: "tpm_cash_given_v4",
  USER_ROLE: "tpm_user_role_v1",
  AUDIT_LOGS: "tpm_audit_logs_v1",
  CEMENT_BRANDS: "tpm_cement_brands_v1",
  ROD_SIZES: "tpm_rod_sizes_v1",
  HARDWARE_ITEMS: "tpm_hardware_items_v1",
  PAYMENT_MODES: "tpm_payment_modes_v1",
  BANK_ACCOUNTS: "tpm_bank_accounts_v1",
  UPI_PROVIDERS: "tpm_upi_providers_v1",
  EXPENSE_CATEGORIES: "tpm_expense_categories_v1",
  BUSINESS_PROFILE: "tpm_business_profile_v1",
  SUPPLIERS: "tpm_suppliers_v1",
  PURCHASE_BILLS: "tpm_purchase_bills_v1",
  SUPPLIER_PAYMENTS: "tpm_supplier_payments_v1",
  PURCHASE_RETURNS: "tpm_purchase_returns_v1",
  ESTIMATES: "tpm_estimates_v1",
  INFLUENCERS: "tpm_influencers_v1",
  SAVED_PRODUCTS: "tpm_saved_products_v1",
  CUSTOMER_DISCOUNTS: "tpm_customer_discounts_v1",
};

// Safe browser local-storage check
function isClient(): boolean {
  return typeof window !== "undefined";
}

let currentRoleMemory: UserRole | null = null;

function readRoleFromAuthCookie(): UserRole | null {
  if (!isClient()) return null;
  try {
    const match = document.cookie.match(/(?:^|;\s*)tpm_auth_session=([^;]+)/);
    if (!match) return null;
    const parsed = JSON.parse(decodeURIComponent(match[1]));
    const r = parsed?.user?.role;
    if (r === "owner" || r === "manager" || r === "admin" || r === "operator" || r === "viewer") {
      return r;
    }
  } catch {
    // Ignore malformed cookie
  }
  return null;
}

export function getStoredUserRole(): UserRole {
  if (!isClient()) return "owner";
  return currentRoleMemory || readRoleFromAuthCookie() || "owner";
}

export function setStoredUserRole(role: UserRole) {
  currentRoleMemory = role;
  if (isClient()) {
    window.dispatchEvent(new Event("tpm_data_updated"));
  }
}

const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: "log-1",
    action: "IMPORT",
    entity: "FINANCIAL 26 - 27 - OCT.xlsm",
    actor: "Pramod Maharaj (Owner)",
    timestamp: "2026-11-06 22:51:35",
    notes: "Imported 551 bills, 284 payments, 22 returns, 49 cash transactions. Sheet1 and Sheet3 excluded."
  },
  {
    id: "log-2",
    action: "INIT_SCHEMA",
    entity: "PostgreSQL Database",
    actor: "System Administrator",
    timestamp: "2026-11-06 23:04:45",
    notes: "Created 19 normalized tables with RLS policies and decimal precision constraints."
  },
  {
    id: "log-3",
    action: "VERIFICATION_GATE",
    entity: "Sales Returns & Cash Outflows",
    actor: "System Policy",
    timestamp: "2026-11-06 23:05:00",
    notes: "Flagged 12 returns with missing amounts and 23 outflows with missing dates for review."
  }
];

export function getAuditLogs(): AuditLog[] {
  return readMemoryCollection<AuditLog>(STORAGE_KEYS.AUDIT_LOGS, () => [...INITIAL_AUDIT_LOGS]);
}

export function saveAuditLogs(logs: AuditLog[]) {
  persistSyncedCollection(STORAGE_KEYS.AUDIT_LOGS, logs);
}

export function addAuditLog(entry: {
  action: string;
  entity: string;
  actor?: string;
  notes: string;
}): AuditLog {
  const currentLogs = getAuditLogs();
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const timestamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  
  const role = getStoredUserRole();
  const defaultActor = role === "owner" ? "Pramod Maharaj (Owner)" : role === "manager" ? "Manager" : role === "admin" ? "System Administrator (Admin Account)" : "Operator";

  const newLog: AuditLog = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    action: entry.action,
    entity: entry.entity,
    actor: entry.actor || defaultActor,
    timestamp,
    notes: entry.notes,
  };

  const updated = [newLog, ...currentLogs];
  saveAuditLogs(updated);
  return newLog;
}

function normalizeCustomerList(list: Customer[]): { normalized: Customer[]; changed: boolean } {
  let changed = false;
  const normalized = list.map((c) => {
    if (c.code && /^CUST-(\d+)$/i.test(c.code.trim())) {
      changed = true;
      return { ...c, code: c.code.trim().replace(/^CUST-(\d+)$/i, "PMR-$1") };
    }
    return c;
  });
  return { normalized, changed };
}

export function generateNextCustomerCode(customers: Customer[]): string {
  const maxNum = customers.reduce((max, c) => {
    const match = c.code?.match(/(?:PMR|CUST)-(\d+)/i);
    const num = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 0);
  const nextNum = Math.max(maxNum + 1, customers.length + 1);
  return `PMR-${nextNum.toString().padStart(4, "0")}`;
}

export function getCustomers(): Customer[] {
  const list = readMemoryCollection<Customer>(STORAGE_KEYS.CUSTOMERS, () =>
    normalizeCustomerList((seedData.customers || []) as Customer[]).normalized
  );
  const { normalized, changed } = normalizeCustomerList(list);
  if (changed) {
    writeMemoryCollectionSilent(STORAGE_KEYS.CUSTOMERS, normalized);
  }
  return normalized;
}

export function saveCustomers(customers: Customer[]) {
  persistSyncedCollection(STORAGE_KEYS.CUSTOMERS, customers);
}

export function createCustomer(data: {
  name: string;
  phone?: string;
  address?: string;
  email?: string;
  gstin?: string;
  opening_balance?: number;
  is_unidentified?: boolean;
}): Customer {
  const customers = getCustomers();
  const opBal = data.opening_balance || 0;
  const newCust: Customer = {
    id: `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: data.name.trim().toUpperCase(),
    code: generateNextCustomerCode(customers),
    phone: data.phone?.trim() || "",
    address: data.address?.trim() || "Bhubaneswar / Khordha",
    email: data.email?.trim() || undefined,
    gstin: data.gstin?.trim().toUpperCase() || undefined,
    is_unidentified: data.is_unidentified || false,
    is_active: true,
    opening_balance: opBal,
    current_balance: opBal,
    total_bills_amount: 0,
    total_paid_amount: 0,
    created_at: new Date().toISOString()
  };
  const updated = [newCust, ...customers];
  saveCustomers(updated);
  return newCust;
}

function normalizeCementBills(list: Bill[]): {
  normalized: Bill[];
  changed: boolean;
  renames: Map<string, { oldNo: string; newNo: string }>;
} {
  const renames = new Map<string, { oldNo: string; newNo: string }>();
  const cementBills = list.filter(
    (b) => b.bill_category === "cement" && b.status !== "voided"
  );
  if (cementBills.length === 0) {
    return { normalized: list, changed: false, renames };
  }

  const hasLegacyPrefix = cementBills.some((b) =>
    /^CE\d+$/i.test((b.bill_number || "").trim())
  );
  const existingSet = new Set(
    cementBills.map((b) => (b.bill_number || "").trim().toUpperCase())
  );
  const isContiguousFromCM001 = cementBills.every((_, idx) =>
    existingSet.has(`CM${String(idx + 1).padStart(3, "0")}`)
  );

  if (!hasLegacyPrefix && isContiguousFromCM001) {
    return { normalized: list, changed: false, renames };
  }

  // Re-sequence chronologically ascending starting from CM001
  const sortedCement = [...cementBills].sort((a, b) => {
    const dCmp = (a.bill_date || a.created_at || "").localeCompare(
      b.bill_date || b.created_at || ""
    );
    if (dCmp !== 0) return dCmp;
    const cCmp = (a.created_at || "").localeCompare(b.created_at || "");
    if (cCmp !== 0) return cCmp;
    return a.id.localeCompare(b.id);
  });

  const targetNoById = new Map<string, string>();
  sortedCement.forEach((b, idx) => {
    const nextNo = `CM${String(idx + 1).padStart(3, "0")}`;
    targetNoById.set(b.id, nextNo);
    if ((b.bill_number || "").trim() !== nextNo) {
      renames.set(b.id, { oldNo: b.bill_number, newNo: nextNo });
    }
  });

  if (renames.size === 0) {
    return { normalized: list, changed: false, renames };
  }

  const normalized = list.map((b) => {
    const nextNo = targetNoById.get(b.id);
    return nextNo && nextNo !== b.bill_number ? { ...b, bill_number: nextNo } : b;
  });

  return { normalized, changed: true, renames };
}

function syncRenamedBillReferences(
  renames: Map<string, { oldNo: string; newNo: string }>
): void {
  if (renames.size === 0) return;

  const paymentsList = readMemoryCollection<Payment>(STORAGE_KEYS.PAYMENTS, () => []);
  if (paymentsList.length > 0) {
    let payChanged = false;
    const updatedPayments = paymentsList.map((p) => {
      if (!Array.isArray(p.allocations) || p.allocations.length === 0) return p;
      let allocChanged = false;
      const nextAllocs = p.allocations.map((a) => {
        const rename = renames.get(a.bill_id);
        if (rename && a.bill_number !== rename.newNo) {
          allocChanged = true;
          return { ...a, bill_number: rename.newNo };
        }
        return a;
      });
      if (allocChanged) {
        payChanged = true;
        return { ...p, allocations: nextAllocs };
      }
      return p;
    });
    if (payChanged) {
      savePayments(updatedPayments);
    }
  }

  const returnsList = readMemoryCollection<SalesReturn>(STORAGE_KEYS.RETURNS, () => []);
  if (returnsList.length > 0) {
    let retChanged = false;
    const updatedReturns = returnsList.map((r) => {
      if (!r.original_bill_id) return r;
      const rename = renames.get(r.original_bill_id);
      if (rename && r.original_bill_number !== rename.newNo) {
        retChanged = true;
        return { ...r, original_bill_number: rename.newNo };
      }
      return r;
    });
    if (retChanged) {
      saveReturns(updatedReturns);
    }
  }
}

let scheduledBillNormalization = false;

export function getBills(): Bill[] {
  const list = readMemoryCollection<Bill>(STORAGE_KEYS.BILLS, () =>
    normalizeCementBills((seedData.bills as unknown as Bill[]) || []).normalized
  );
  const { normalized, changed, renames } = normalizeCementBills(list);
  if (changed) {
    writeMemoryCollectionSilent(STORAGE_KEYS.BILLS, normalized);
    if (isClient() && !scheduledBillNormalization) {
      scheduledBillNormalization = true;
      setTimeout(() => {
        scheduledBillNormalization = false;
        const latest = readMemoryCollection<Bill>(STORAGE_KEYS.BILLS, () => []);
        if (latest.length > 0) {
          saveBills(normalizeCementBills(latest).normalized);
        }
        syncRenamedBillReferences(renames);
      }, 0);
    }
  }
  return normalized;
}

export function saveBills(bills: Bill[]) {
  persistSyncedCollection(STORAGE_KEYS.BILLS, bills);
}

export function formatPaymentReceiptNumber(seq: number, year: number): string {
  return `PR-${seq.toString().padStart(3, "0")}-${year}`;
}

export function normalizePaymentReceiptNumber(receiptNumber?: string): string {
  const raw = (receiptNumber || "").trim();
  if (!raw) return raw;
  const legacyMatch = raw.match(/^RCP-(\d{4})-(\d+)$/i);
  if (legacyMatch) {
    const year = parseInt(legacyMatch[1], 10);
    const seq = parseInt(legacyMatch[2], 10);
    if (Number.isFinite(year) && Number.isFinite(seq) && seq > 0) {
      return formatPaymentReceiptNumber(seq, year);
    }
  }
  return raw;
}

export function generateNextPaymentReceiptNumber(
  existingPayments: Payment[],
  paymentDate?: string
): string {
  const yearMatch = (paymentDate || "").match(/^(\d{4})/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();

  const used = new Set<string>();
  let maxSeq = 0;

  for (const p of existingPayments) {
    const norm = normalizePaymentReceiptNumber(p.receipt_number);
    if (norm) used.add(norm.toUpperCase());

    const prMatch = norm.match(/^PR-(\d+)-(\d{4})$/i);
    if (prMatch && parseInt(prMatch[2], 10) === year) {
      const seq = parseInt(prMatch[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = formatPaymentReceiptNumber(nextSeq, year);
  while (used.has(candidate.toUpperCase())) {
    nextSeq += 1;
    candidate = formatPaymentReceiptNumber(nextSeq, year);
  }
  return candidate;
}

function normalizePaymentList(list: Payment[]): { normalized: Payment[]; changed: boolean } {
  let changed = false;
  const normalized = list.map((p) => {
    const nextReceiptNo = normalizePaymentReceiptNumber(p.receipt_number);
    if (nextReceiptNo && nextReceiptNo !== p.receipt_number) {
      changed = true;
      return { ...p, receipt_number: nextReceiptNo };
    }
    return p;
  });
  return { normalized, changed };
}

let scheduledPaymentNormalization = false;

export function getPayments(): Payment[] {
  const list = readMemoryCollection<Payment>(STORAGE_KEYS.PAYMENTS, () =>
    normalizePaymentList((seedData.payments as unknown as Payment[]) || []).normalized
  );
  const { normalized, changed } = normalizePaymentList(list);
  if (changed) {
    writeMemoryCollectionSilent(STORAGE_KEYS.PAYMENTS, normalized);
    if (isClient() && !scheduledPaymentNormalization) {
      scheduledPaymentNormalization = true;
      setTimeout(() => {
        scheduledPaymentNormalization = false;
        const latest = readMemoryCollection<Payment>(STORAGE_KEYS.PAYMENTS, () => []);
        if (latest.length > 0) {
          savePayments(normalizePaymentList(latest).normalized);
        }
      }, 0);
    }
  }
  return normalized;
}

export function savePayments(payments: Payment[]) {
  persistSyncedCollection(STORAGE_KEYS.PAYMENTS, payments);
}

export function getReturns(): SalesReturn[] {
  return readMemoryCollection<SalesReturn>(STORAGE_KEYS.RETURNS, () => [
    ...(seedData.returns as unknown as SalesReturn[]),
  ]);
}

export function saveReturns(returns: SalesReturn[]) {
  persistSyncedCollection(STORAGE_KEYS.RETURNS, returns);
}

export function getSalesReturnById(returnId: string): SalesReturn | undefined {
  return getReturns().find(r => r.id === returnId);
}

/** Generate collision-safe category/voucher number for sales returns (e.g. SR-MX001 / RET-2026-001) */
export function generateSalesReturnNumber(
  category: BillCategory,
  existingReturns?: SalesReturn[]
): string {
  const list = existingReturns || getReturns();
  const conf = getCategoryConfig(category);
  const prefix = `SR-${conf.prefix}`;
  const used = new Set(list.map(r => r.return_number.toUpperCase()));
  let seq = 1;
  while (used.has(`${prefix}${String(seq).padStart(3, "0")}`)) {
    seq += 1;
  }
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

export function createSalesReturn(
  input: Omit<SalesReturn, "id" | "created_at">,
  actor?: string
): SalesReturn {
  const validReturnDate = assertValidTransactionDate(input.return_date, {
    label: "Sales Return Date",
  });
  const returns = getReturns();
  const customers = getCustomers();

  const ret: SalesReturn = {
    ...input,
    return_date: validReturnDate,
    id: `ret-${Date.now()}`,
    created_at: new Date().toISOString(),
  };

  returns.unshift(ret);
  saveReturns(returns);

  const amt = Number(ret.amount) || 0;
  if (isApprovedReturn(ret) && amt !== 0) {
    const custIdx = customers.findIndex(c => c.id === ret.customer_id);
    if (custIdx >= 0) {
      customers[custIdx].current_balance = Number(
        (customers[custIdx].current_balance - amt).toFixed(2)
      );
      saveCustomers(customers);
    }
  }

  addAuditLog({
    action: "CREATE_SALES_RETURN",
    entity: `Sales Return #${ret.return_number} (${ret.customer_name})`,
    actor: actor || "Store Manager",
    notes: `${ret.items?.length || 0} returned item(s) • Credit: ₹${amt.toFixed(2)}${ret.original_bill_number ? ` • Against Bill #${ret.original_bill_number}` : ""}`,
  });

  return ret;
}

export function updateSalesReturn(
  returnId: string,
  updatedFields: Omit<SalesReturn, "id" | "created_at" | "return_number">,
  actor?: string
): { success: boolean; salesReturn?: SalesReturn; error?: string } {
  const returns = getReturns();
  const idx = returns.findIndex(r => r.id === returnId);
  if (idx === -1) {
    return { success: false, error: "Sales return voucher not found." };
  }

  const existing = returns[idx];
  const dateCheck = validateTransactionDate(updatedFields.return_date, {
    label: "Sales Return Date",
  });
  if (!dateCheck.ok) {
    return { success: false, error: dateCheck.error };
  }
  const wasApproved = isApprovedReturn(existing);
  const oldAmt = wasApproved ? Number(existing.amount) || 0 : 0;

  const updated: SalesReturn = {
    ...existing,
    ...updatedFields,
    return_date: dateCheck.ymd,
    id: existing.id,
    return_number: existing.return_number,
    created_at: existing.created_at,
  };

  const nowApproved = isApprovedReturn(updated);
  const newAmt = nowApproved ? Number(updated.amount) || 0 : 0;

  returns[idx] = updated;
  saveReturns(returns);

  const customers = getCustomers();
  if (existing.customer_id === updated.customer_id) {
    const delta = newAmt - oldAmt;
    if (Math.abs(delta) > MONEY_EPSILON) {
      const custIdx = customers.findIndex(c => c.id === updated.customer_id);
      if (custIdx >= 0) {
        customers[custIdx].current_balance = Number(
          (customers[custIdx].current_balance - delta).toFixed(2)
        );
        saveCustomers(customers);
      }
    }
  } else {
    const oldCustIdx = customers.findIndex(c => c.id === existing.customer_id);
    if (oldCustIdx >= 0 && oldAmt !== 0) {
      customers[oldCustIdx].current_balance = Number(
        (customers[oldCustIdx].current_balance + oldAmt).toFixed(2)
      );
    }
    const newCustIdx = customers.findIndex(c => c.id === updated.customer_id);
    if (newCustIdx >= 0 && newAmt !== 0) {
      customers[newCustIdx].current_balance = Number(
        (customers[newCustIdx].current_balance - newAmt).toFixed(2)
      );
    }
    saveCustomers(customers);
  }

  addAuditLog({
    action: "UPDATE_SALES_RETURN",
    entity: `Sales Return #${updated.return_number}`,
    actor: actor || "Store Manager",
    notes: `Updated credit amount from ₹${oldAmt.toFixed(2)} to ₹${newAmt.toFixed(2)} (${updated.items?.length || 0} items).`,
  });

  return { success: true, salesReturn: updated };
}

export function getCashTransactions(): CashTransaction[] {
  return readMemoryCollection<CashTransaction>(STORAGE_KEYS.CASH_GIVEN, () => [
    ...(seedData.cash_given as unknown as CashTransaction[]),
  ]);
}

export function saveCashTransactions(txs: CashTransaction[]) {
  persistSyncedCollection(STORAGE_KEYS.CASH_GIVEN, txs);
}

export function resetAllDataToSeed() {
  if (isClient()) {
    businessProfileMemory = null;
    clearSyncedCollections([...SYNC_COLLECTION_KEYS]);
    window.dispatchEvent(new Event("tpm_data_updated"));
  }
}

export function clearAllData() {
  if (isClient()) {
    persistSyncedCollection(STORAGE_KEYS.CUSTOMERS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.BILLS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.PAYMENTS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.RETURNS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.CASH_GIVEN, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.SUPPLIERS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.PURCHASE_BILLS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.SUPPLIER_PAYMENTS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.PURCHASE_RETURNS, [], { replace: true });
    persistSyncedCollection(STORAGE_KEYS.ESTIMATES, [], { replace: true });
  }
}

/* ------------------------------------------------------------------ */
/*  Shared accounting rules (single source of truth for all reports)  */
/* ------------------------------------------------------------------ */

const MONEY_EPSILON = 0.005;

/** A return reduces sales / customer balances only once approved or verified, and never if voided/rejected. */
export function isApprovedReturn(r: SalesReturn): boolean {
  if (r.status === "voided" || r.status === "rejected") return false;
  return r.status === "approved" || r.is_verified === true;
}

export const CASH_DENOMINATION_VALUES: CashDenominationValue[] = [500, 200, 100, 50, 20, 10];

export function computeCashDenominationsTotal(
  denominations?: { denomination: number; quantity: number }[],
  coinsAmount?: number
): number {
  const notesSum = (denominations || []).reduce((acc, d) => {
    const qty = Math.max(0, Math.floor(Number(d.quantity) || 0));
    const val = Number(d.denomination) || 0;
    return acc + val * qty;
  }, 0);
  const coins = Math.max(0, Number(coinsAmount) || 0);
  return Math.round((notesSum + coins) * 100) / 100;
}

/**
 * Payment confirmation accounting rule:
 * - Failed/bounced entries never count as confirmed money.
 * - CHEQUE entries only count when cheque_status === 'cleared'.
 * - Other modes count only when payment_status === 'confirmed'.
 */
export function isPaymentEntryConfirmed(
  entry: Pick<PaymentEntry, "payment_mode" | "payment_status" | "cheque_status">
): boolean {
  if (entry.payment_status === "failed") return false;
  const mode = (entry.payment_mode || "").toUpperCase().trim();
  if (mode === "CHEQUE") {
    return entry.cheque_status === "cleared";
  }
  return entry.payment_status === "confirmed";
}

export function isPaymentEntryPending(
  entry: Pick<PaymentEntry, "payment_mode" | "payment_status" | "cheque_status">
): boolean {
  if (entry.payment_status === "failed") return false;
  const mode = (entry.payment_mode || "").toUpperCase().trim();
  if (mode === "CHEQUE") {
    return entry.cheque_status === "received" || entry.cheque_status === "deposited" || (!entry.cheque_status && entry.payment_status === "pending");
  }
  return entry.payment_status === "pending";
}

/**
 * Returns normalized payment entries for a receipt.
 * Legacy receipts without `entries` are wrapped dynamically as one confirmed entry
 * to guarantee full backward compatibility without mutating historical data.
 */
export function getNormalizedPaymentEntries(p: {
  id: string;
  payment_mode: PaymentMode;
  amount: number;
  payment_date?: string | null;
  reference_number?: string;
  notes?: string;
  entries?: PaymentEntry[];
  created_at?: string;
}): PaymentEntry[] {
  if (Array.isArray(p.entries) && p.entries.length > 0) {
    return p.entries;
  }
  const mode = (p.payment_mode || "CASH") as PaymentMode;
  const isCheque = mode.toUpperCase().trim() === "CHEQUE";
  return [
    {
      id: `${p.id}-legacy`,
      receipt_id: p.id,
      payment_mode: mode,
      amount: p.amount || 0,
      payment_status: "confirmed",
      cheque_status: isCheque ? "cleared" : undefined,
      transaction_reference: p.reference_number,
      payment_date: p.payment_date || (p.created_at ? p.created_at.slice(0, 10) : ""),
      notes: p.notes,
    },
  ];
}

export function getPaymentConfirmedAmount(p: {
  status: string;
  amount: number;
  entries?: PaymentEntry[];
}): number {
  if (p.status !== "posted") return 0;
  if (!Array.isArray(p.entries) || p.entries.length === 0) {
    return p.amount || 0;
  }
  return Math.round(
    p.entries.reduce((sum, e) => (isPaymentEntryConfirmed(e) ? sum + (Number(e.amount) || 0) : sum), 0) * 100
  ) / 100;
}

export function getPaymentPendingAmount(p: {
  status: string;
  entries?: PaymentEntry[];
}): number {
  if (p.status !== "posted" || !Array.isArray(p.entries) || p.entries.length === 0) return 0;
  return Math.round(
    p.entries.reduce((sum, e) => (isPaymentEntryPending(e) ? sum + (Number(e.amount) || 0) : sum), 0) * 100
  ) / 100;
}

export const getNormalizedSupplierPaymentEntries = (p: SupplierPayment): PaymentEntry[] =>
  getNormalizedPaymentEntries(p);
export const getSupplierPaymentConfirmedAmount = (p: SupplierPayment): number =>
  getPaymentConfirmedAmount(p);
export const getSupplierPaymentPendingAmount = (p: SupplierPayment): number =>
  getPaymentPendingAmount(p);

export type CollectionBucket = "cash" | "upi" | "bank" | "other";

export type DetailedCollectionChannel = "cash" | "upi" | "bank" | "card" | "cheque" | "other";

/** Map stored payment modes to legacy 4-bucket dashboard totals */
export function getCollectionBucket(mode: string | null | undefined): CollectionBucket {
  const m = (mode || "").toUpperCase().trim();
  if (m === "CASH") return "cash";
  if (m === "UPI" || m === "CC UPI" || m.includes("UPI")) return "upi";
  if (
    m === "SBI" ||
    m === "BANK_TRANSFER" ||
    m === "BANK TRANSFER" ||
    m === "BANK" ||
    m === "CHEQUE" ||
    m === "NEFT" ||
    m === "RTGS" ||
    m === "IMPS" ||
    m === "CREDIT_CARD" ||
    m === "DEBIT_CARD"
  ) {
    return "bank";
  }
  return "other";
}

/** Map payment mode to granular owner collection channel */
export function getDetailedCollectionChannel(mode: string | null | undefined): DetailedCollectionChannel {
  const m = (mode || "").toUpperCase().trim();
  if (m === "CASH") return "cash";
  if (m === "UPI" || m === "CC UPI" || m.includes("UPI")) return "upi";
  if (m === "CREDIT_CARD" || m === "DEBIT_CARD") return "card";
  if (m === "CHEQUE") return "cheque";
  if (m === "SBI" || m === "BANK_TRANSFER" || m === "BANK TRANSFER" || m === "BANK" || m === "NEFT" || m === "RTGS" || m === "IMPS") {
    return "bank";
  }
  return "other";
}

export interface SalesBreakdown {
  mix: number;
  cement: number;
  rod: number;
  daily: number;
  plumbing: number;
  hardware: number;
  paints: number;
  machinery: number;
  ceramic: number;
  mix_count: number;
  cement_count: number;
  rod_count: number;
  daily_count: number;
  plumbing_count: number;
  hardware_count: number;
  paints_count: number;
  machinery_count: number;
  ceramic_count: number;
  gross_sales: number;
  approved_returns: number;
  net_sales: number;
  bills: Bill[];
  returns: SalesReturn[];
}

/** Sales are filtered by bill date; approved returns by return date. Voided/draft bills are excluded. */
export function calculateSalesBreakdown(dateFilter?: DateRange): SalesBreakdown {
  const bills = getBills().filter(b => b.status === "posted" && isDateInRange(b.bill_date, dateFilter));
  const returns = getReturns().filter(r => isApprovedReturn(r) && isDateInRange(r.return_date, dateFilter));

  const sumCat = (cat: BillCategory) =>
    bills.filter(b => b.bill_category === cat).reduce((acc, b) => acc + (b.total_amount || 0), 0);
  const countCat = (cat: BillCategory) => bills.filter(b => b.bill_category === cat).length;

  const mix = sumCat("mix");
  const cement = sumCat("cement");
  const rod = sumCat("rod");
  const daily = sumCat("daily");
  const plumbing = sumCat("plumbing");
  const hardware = sumCat("hardware");
  const paints = sumCat("paints");
  const machinery = sumCat("machinery");
  const ceramic = sumCat("ceramic");
  const gross_sales = bills.reduce((acc, b) => acc + (b.total_amount || 0), 0);
  const approved_returns = returns.reduce((acc, r) => acc + (r.amount || 0), 0);

  return {
    mix,
    cement,
    rod,
    daily,
    plumbing,
    hardware,
    paints,
    machinery,
    ceramic,
    mix_count: countCat("mix"),
    cement_count: countCat("cement"),
    rod_count: countCat("rod"),
    daily_count: countCat("daily"),
    plumbing_count: countCat("plumbing"),
    hardware_count: countCat("hardware"),
    paints_count: countCat("paints"),
    machinery_count: countCat("machinery"),
    ceramic_count: countCat("ceramic"),
    gross_sales,
    approved_returns,
    net_sales: gross_sales - approved_returns,
    bills,
    returns,
  };
}

export interface CollectionsBreakdown {
  total: number;
  cash: number;
  upi: number;
  bank: number;
  other: number;
  pending?: number;
  count: number;
  payments: Payment[];
}

export interface AdvancedCollectionRow {
  id: string;
  entry_id: string;
  receipt_id: string;
  receipt_number: string;
  receipt_date: string | null;
  entry_date: string;
  customer_id: string;
  customer_name: string;
  payment_mode: PaymentMode;
  channel: DetailedCollectionChannel;
  provider?: string;
  bank_name?: string;
  receiving_account_id?: string;
  receiving_account_label?: string;
  transfer_type?: string;
  upi_id?: string;
  card_type?: string;
  card_network?: string;
  cheque_number?: string;
  cheque_date?: string;
  deposit_date?: string;
  cheque_status?: ChequeStatus;
  payment_status: PaymentEntryStatus;
  reference_number?: string;
  amount: number;
  is_confirmed: boolean;
  is_pending: boolean;
  is_failed: boolean;
  is_legacy: boolean;
  denominations?: { denomination: number; quantity: number; subtotal: number }[];
  coins_amount?: number;
  attachments?: Payment["entries"] extends (infer T)[] ? T extends { attachments?: infer A } ? A : never : never;
  notes?: string;
}

export interface AdvancedCollectionsAnalytics {
  total_confirmed: number;
  cash: number;
  upi: number;
  bank: number;
  card: number;
  cheque: number;
  other: number;
  pending_collections: number;
  failed_collections: number;
  receipt_count: number;
  entry_count: number;
  rows: AdvancedCollectionRow[];
}

export interface AdvancedCollectionFilters {
  dateFilter?: DateRange;
  paymentMode?: string;
  upiProvider?: string;
  bankAccountId?: string;
  customerQuery?: string;
  statusFilter?: string;
}

/**
 * Collections are independent of sales: filtered strictly by actual payment date,
 * regardless of which (possibly older) bill they settle. Each receipt is counted once.
 * Pending, failed, and uncleared/bounced cheques NEVER count toward confirmed collections.
 */
export function calculateCollectionsBreakdown(dateFilter?: DateRange): CollectionsBreakdown {
  const seen = new Set<string>();
  const payments: Payment[] = [];
  for (const p of getPayments()) {
    if (p.status !== "posted") continue;
    if (!isDateInRange(p.payment_date, dateFilter)) continue;
    const key = p.id || p.receipt_number;
    if (seen.has(key)) continue; // never count the same receipt twice
    seen.add(key);
    payments.push(p);
  }

  const result: CollectionsBreakdown = { total: 0, cash: 0, upi: 0, bank: 0, other: 0, pending: 0, count: payments.length, payments };
  for (const p of payments) {
    const entries = getNormalizedPaymentEntries(p);
    for (const e of entries) {
      const amt = Number(e.amount) || 0;
      if (isPaymentEntryConfirmed(e)) {
        result.total += amt;
        result[getCollectionBucket(e.payment_mode)] += amt;
      } else if (isPaymentEntryPending(e)) {
        result.pending = (result.pending || 0) + amt;
      }
    }
  }
  return result;
}

/**
 * Granular Owner Analytics for collections across all modes, providers, bank accounts & cheque statuses.
 * Zero double counting: each receipt & entry ID is de-duplicated; confirmed KPIs only count cleared/confirmed money.
 */
export function calculateAdvancedCollectionsAnalytics(
  filters: AdvancedCollectionFilters = {}
): AdvancedCollectionsAnalytics {
  const bankAccounts = getBusinessBankAccounts();
  const accountLabelMap = new Map<string, string>(
    bankAccounts.map((a) => [a.id, `${a.account_display_name} (${a.account_number_masked})`])
  );

  const seenReceipts = new Set<string>();
  const seenEntries = new Set<string>();
  const allRows: AdvancedCollectionRow[] = [];

  for (const p of getPayments()) {
    if (p.status !== "posted") continue;
    if (!isDateInRange(p.payment_date, filters.dateFilter)) continue;
    const rKey = p.id || p.receipt_number;
    if (seenReceipts.has(rKey)) continue;
    seenReceipts.add(rKey);

    const isLegacy = !Array.isArray(p.entries) || p.entries.length === 0;
    const entries = getNormalizedPaymentEntries(p);
    for (const e of entries) {
      const eKey = `${rKey}:${e.id}`;
      if (seenEntries.has(eKey)) continue;
      seenEntries.add(eKey);

      const confirmed = isPaymentEntryConfirmed(e);
      const pending = !confirmed && isPaymentEntryPending(e);
      const failed = !confirmed && !pending;
      const acctLabel = e.receiving_account_id
        ? accountLabelMap.get(e.receiving_account_id) || e.receiving_account_label || e.bank_name
        : e.receiving_account_label;

      allRows.push({
        id: eKey,
        entry_id: e.id,
        receipt_id: p.id,
        receipt_number: p.receipt_number,
        receipt_date: p.payment_date,
        entry_date: (e.payment_date || p.payment_date || "").slice(0, 10),
        customer_id: p.customer_id,
        customer_name: p.customer_name,
        payment_mode: e.payment_mode,
        channel: getDetailedCollectionChannel(e.payment_mode),
        provider: e.provider,
        bank_name: e.bank_name,
        receiving_account_id: e.receiving_account_id,
        receiving_account_label: acctLabel,
        transfer_type: e.transfer_type,
        upi_id: e.upi_id,
        card_type: e.card_type,
        card_network: e.card_network,
        cheque_number: e.cheque_number,
        cheque_date: e.cheque_date,
        deposit_date: e.deposit_date,
        cheque_status: e.cheque_status,
        payment_status: e.payment_status,
        reference_number: e.transaction_reference || e.cheque_number || p.reference_number,
        amount: Number(e.amount) || 0,
        is_confirmed: confirmed,
        is_pending: pending,
        is_failed: failed,
        is_legacy: isLegacy,
        denominations: e.denominations,
        coins_amount: e.coins_amount,
        attachments: e.attachments as any,
        notes: e.notes || p.notes,
      });
    }
  }

  const modeFilter = (filters.paymentMode || "ALL").toUpperCase().trim();
  const providerFilter = (filters.upiProvider || "ALL").trim().toLowerCase();
  const bankFilter = (filters.bankAccountId || "ALL").trim();
  const customerQ = (filters.customerQuery || "").trim().toLowerCase();
  const statusFilter = (filters.statusFilter || "all").toLowerCase();

  const filteredRows = allRows.filter((row) => {
    if (modeFilter !== "ALL") {
      if (modeFilter === "BANK_GROUP") {
        if (row.channel !== "bank") return false;
      } else if (modeFilter === "CARD_GROUP") {
        if (row.channel !== "card") return false;
      } else if ((row.payment_mode || "").toUpperCase().trim() !== modeFilter) {
        return false;
      }
    }
    if (providerFilter !== "all" && providerFilter !== "") {
      if ((row.provider || "").trim().toLowerCase() !== providerFilter) return false;
    }
    if (bankFilter !== "ALL" && bankFilter !== "") {
      if (row.receiving_account_id !== bankFilter) return false;
    }
    if (customerQ) {
      const hay = `${row.customer_name} ${row.receipt_number} ${row.reference_number || ""} ${row.provider || ""} ${row.bank_name || ""} ${row.cheque_number || ""}`.toLowerCase();
      if (!hay.includes(customerQ)) return false;
    }
    if (statusFilter !== "all") {
      if (statusFilter === "confirmed" && !row.is_confirmed) return false;
      else if (statusFilter === "pending" && !row.is_pending) return false;
      else if (statusFilter === "failed" && !row.is_failed) return false;
      else if (["received", "deposited", "cleared", "bounced"].includes(statusFilter)) {
        if (row.cheque_status !== statusFilter) return false;
      }
    }
    return true;
  });

  const summary: AdvancedCollectionsAnalytics = {
    total_confirmed: 0,
    cash: 0,
    upi: 0,
    bank: 0,
    card: 0,
    cheque: 0,
    other: 0,
    pending_collections: 0,
    failed_collections: 0,
    receipt_count: new Set(filteredRows.map((r) => r.receipt_id)).size,
    entry_count: filteredRows.length,
    rows: filteredRows.sort((a, b) => (b.receipt_date || "").localeCompare(a.receipt_date || "")),
  };

  for (const r of filteredRows) {
    if (r.is_confirmed) {
      summary.total_confirmed += r.amount;
      summary[r.channel] += r.amount;
    } else if (r.is_pending) {
      summary.pending_collections += r.amount;
    } else {
      summary.failed_collections += r.amount;
    }
  }

  return summary;
}

export type CustomerPaymentStatus = "unpaid" | "partially_paid" | "paid" | "advance" | "no_activity";

export interface CustomerOutstandingRow {
  customer_id: string;
  customer_name: string;
  code?: string;
  phone?: string;
  is_linked: boolean; // false when transactions reference a party missing from the customer master
  opening_balance: number;
  total_bills: number;
  bill_count: number;
  approved_returns: number;
  total_discounts: number;
  payments_allocated: number;
  unallocated_credits: number;
  total_payments: number;
  /** Opening + Bills - Approved Returns - Payments Allocated to Bills */
  bill_receivable: number;
  /** bill_receivable - unallocated credits (matches the customer running ledger) */
  net_balance: number;
  outstanding: number; // positive balance (receivable)
  advance: number; // negative balance shown separately as customer credit / advance
  open_bill_amount: number;
  unpaid_bills: number;
  partially_paid_bills: number;
  paid_bills: number;
  categories: BillCategory[];
  status: CustomerPaymentStatus;
  last_activity?: string;
}

export interface OutstandingSummary {
  as_of?: string;
  rows: CustomerOutstandingRow[];
  total_outstanding: number;
  total_advances: number;
  total_unallocated_credits: number;
  total_unpaid_amount: number;
  unpaid_bills_count: number;
  partially_paid_bills_count: number;
  paid_bills_count: number;
  customers_with_dues: number;
}

/**
 * Customer outstanding as of a given date (inclusive), using ALL historical transactions up to that date.
 *
 *   Bill Receivable = Opening Balance + Posted Bills - Approved Returns - Payments Allocated to Bills
 *   Net Balance     = Bill Receivable - Unallocated Payment Credits
 *
 * Unallocated payments are never auto-allocated to bills: bill-level unpaid amounts use only explicit
 * allocations, while the customer's net balance still recognises the money received (as on the ledger).
 * Positive net balances are receivables; negative ones are reported separately as customer advances.
 */
export function calculateCustomerOutstanding(asOfDate?: string): OutstandingSummary {
  const range: DateRange | undefined = asOfDate ? { end: asOfDate } : undefined;
  const customers = getCustomers();
  const bills = getBills().filter(b => b.status === "posted" && isDateInRange(b.bill_date, range));
  const payments = getPayments().filter(p => p.status === "posted" && isDateInRange(p.payment_date, range));
  const returns = getReturns().filter(r => isApprovedReturn(r) && isDateInRange(r.return_date, range));
  const discounts = getCustomerDiscounts().filter(d => d.status !== "voided" && isDateInRange(d.discount_date, range));

  const rowsById = new Map<string, CustomerOutstandingRow>();
  const idByName = new Map<string, string>();

  const newRow = (id: string, name: string, linked: boolean, c?: Customer): CustomerOutstandingRow => ({
    customer_id: id,
    customer_name: name,
    code: c?.code,
    phone: c?.phone,
    is_linked: linked,
    opening_balance: c?.opening_balance || 0,
    total_bills: 0,
    bill_count: 0,
    approved_returns: 0,
    total_discounts: 0,
    payments_allocated: 0,
    unallocated_credits: 0,
    total_payments: 0,
    bill_receivable: 0,
    net_balance: 0,
    outstanding: 0,
    advance: 0,
    open_bill_amount: 0,
    unpaid_bills: 0,
    partially_paid_bills: 0,
    paid_bills: 0,
    categories: [],
    status: "no_activity",
  });

  for (const c of customers) {
    if (rowsById.has(c.id)) continue;
    rowsById.set(c.id, newRow(c.id, c.name, true, c));
    if (!idByName.has(c.name)) idByName.set(c.name, c.id);
  }

  // Each transaction is assigned to exactly ONE customer (id match first, then name) so nothing is double counted.
  const rowFor = (customerId: string, customerName: string): CustomerOutstandingRow => {
    if (customerId && rowsById.has(customerId)) return rowsById.get(customerId)!;
    const byName = idByName.get(customerName);
    if (byName) return rowsById.get(byName)!;
    const key = `unlinked:${customerName || customerId || "UNKNOWN"}`;
    if (!rowsById.has(key)) {
      rowsById.set(key, newRow(key, customerName || "UNKNOWN PARTY", false));
    }
    return rowsById.get(key)!;
  };

  const touch = (row: CustomerOutstandingRow, date?: string | null) => {
    if (date && (!row.last_activity || date > row.last_activity)) row.last_activity = date;
  };

  // Per-bill settlement tracking (explicit allocations + returns linked to that bill)
  const billSettled = new Map<string, number>();

  for (const b of bills) {
    const row = rowFor(b.customer_id, b.customer_name);
    row.total_bills += b.total_amount || 0;
    row.bill_count += 1;
    if (!row.categories.includes(b.bill_category)) row.categories.push(b.bill_category);
    touch(row, b.bill_date);
    billSettled.set(b.id, 0);
  }

  for (const r of returns) {
    const row = rowFor(r.customer_id, r.customer_name);
    row.approved_returns += r.amount || 0;
    touch(row, r.return_date);
    if (r.original_bill_id && billSettled.has(r.original_bill_id)) {
      billSettled.set(r.original_bill_id, billSettled.get(r.original_bill_id)! + (r.amount || 0));
    }
  }

  for (const d of discounts) {
    const row = rowFor(d.customer_id, d.customer_name);
    row.total_discounts += d.amount || 0;
    touch(row, d.discount_date);
  }

  const seenPayments = new Set<string>();
  for (const p of payments) {
    const key = p.id || p.receipt_number;
    if (seenPayments.has(key)) continue;
    seenPayments.add(key);

    const row = rowFor(p.customer_id, p.customer_name);
    const amount = getPaymentConfirmedAmount(p);
    const allocated = Math.min(
      amount,
      (p.allocations || []).reduce((acc, a) => acc + (a.allocated_amount || 0), 0)
    );
    row.total_payments += amount;
    row.payments_allocated += allocated;
    row.unallocated_credits += amount - allocated;
    touch(row, p.payment_date);

    for (const a of p.allocations || []) {
      if (billSettled.has(a.bill_id)) {
        billSettled.set(a.bill_id, billSettled.get(a.bill_id)! + (a.allocated_amount || 0));
      }
    }
  }

  const summary: OutstandingSummary = {
    as_of: asOfDate,
    rows: [],
    total_outstanding: 0,
    total_advances: 0,
    total_unallocated_credits: 0,
    total_unpaid_amount: 0,
    unpaid_bills_count: 0,
    partially_paid_bills_count: 0,
    paid_bills_count: 0,
    customers_with_dues: 0,
  };

  for (const b of bills) {
    const row = rowFor(b.customer_id, b.customer_name);
    const total = b.total_amount || 0;
    const settled = billSettled.get(b.id) || 0;
    const open = Math.max(0, total - settled);
    row.open_bill_amount += open;
    if (open <= MONEY_EPSILON) row.paid_bills += 1;
    else if (settled > MONEY_EPSILON) row.partially_paid_bills += 1;
    else row.unpaid_bills += 1;
  }

  rowsById.forEach((row) => {
    row.bill_receivable = row.opening_balance + row.total_bills - row.approved_returns - row.total_discounts - row.payments_allocated;
    row.net_balance = row.bill_receivable - row.unallocated_credits;
    row.outstanding = row.net_balance > MONEY_EPSILON ? row.net_balance : 0;
    row.advance = row.net_balance < -MONEY_EPSILON ? -row.net_balance : 0;

    const credits = row.approved_returns + row.total_discounts + row.total_payments;
    const hasActivity = row.bill_count > 0 || credits > 0 || Math.abs(row.opening_balance) > MONEY_EPSILON;
    if (!hasActivity) row.status = "no_activity";
    else if (row.advance > 0) row.status = "advance";
    else if (row.outstanding <= 0) row.status = "paid";
    else if (credits > MONEY_EPSILON) row.status = "partially_paid";
    else row.status = "unpaid";

    summary.rows.push(row);
    summary.total_outstanding += row.outstanding;
    summary.total_advances += row.advance;
    summary.total_unallocated_credits += row.unallocated_credits;
    summary.total_unpaid_amount += row.open_bill_amount;
    summary.unpaid_bills_count += row.unpaid_bills;
    summary.partially_paid_bills_count += row.partially_paid_bills;
    summary.paid_bills_count += row.paid_bills;
    if (row.outstanding > 0) summary.customers_with_dues += 1;
  });

  summary.rows.sort((a, b) => b.outstanding - a.outstanding || b.advance - a.advance);
  return summary;
}

/**
 * High-precision financial metrics calculation adhering strictly to project accounting rules:
 * - Gross Sales = Sum of valid posted bills.
 * - Net Sales = Gross Sales minus approved/verified returns.
 * - Customer Balance = Opening balance + posted bills - approved returns - payments.
 * - Cash Balance = Opening Cash + Cash Receipts - Cash Outflows.
 * - Profit = Net sales minus COGS & verified operating expenses (never sales minus cash given).
 */
export function calculateDashboardMetrics(dateFilter?: DateRange): DashboardMetrics {
  const bills = getBills().filter(b => b.status === "posted");
  const payments = getPayments().filter(p => p.status === "posted");
  const returns = getReturns();
  const cashTxs = getCashTransactions();

  // Sales (bill date) and collections (payment date) share the same rules as the reports
  const sales = calculateSalesBreakdown(dateFilter);
  const collections = calculateCollectionsBreakdown(dateFilter);

  const filteredCash = cashTxs.filter(c => isDateInRange(c.transaction_date, dateFilter));

  const gross_sales = sales.gross_sales;
  
  // Only APPROVED/VERIFIED returns reduce net sales!
  const approved_returns = sales.approved_returns;

  const net_sales = sales.net_sales;
  
  const total_collections = collections.total;
  
  // Customer receivables are a point-in-time balance as of the period end date
  // (opening balance + bills - approved returns - payments, aggregated per customer),
  // not "period sales minus period collections".
  const outstanding = calculateCustomerOutstanding(dateFilter?.end);
  const outstanding_receivables = outstanding.total_outstanding;
  
  const cash_outflows = filteredCash.reduce((acc, c) => acc + (c.amount || 0), 0);

  // Cash collections only for drawer
  const cash_collections = collections.cash;
  const cash_in_drawer = cash_collections - cash_outflows;

  const unverified_returns_count = returns.filter(r => r.status === "pending_review").length;
  const unallocated_advances = outstanding.total_unallocated_credits;

  // Data quality issues: missing dates in payments/cash, missing amounts in daily/returns
  const missing_dates_count = payments.filter(p => !p.payment_date).length + cashTxs.filter(c => !c.transaction_date).length;
  const missing_amounts_count = bills.filter(b => b.total_amount === 0).length + returns.filter(r => r.amount === null).length;
  const data_quality_issues_count = missing_dates_count + missing_amounts_count;

  return {
    gross_sales,
    approved_returns,
    net_sales,
    total_collections,
    outstanding_receivables,
    cash_outflows,
    cash_in_drawer,
    unverified_returns_count,
    unallocated_advances,
    data_quality_issues_count
  };
}

/**
 * Add a new bill with atomic customer ledger balance adjustment
 */
export function createBill(newBill: Omit<Bill, "id" | "created_at">): Bill {
  const validBillDate = assertValidTransactionDate(newBill.bill_date, {
    label: "Bill Date",
  });
  const bills = getBills();
  const customers = getCustomers();

  const billId = `bill-${Date.now()}`;
  const bill: Bill = {
    ...newBill,
    bill_date: validBillDate,
    id: billId,
    created_at: new Date().toISOString()
  };

  bills.unshift(bill);
  saveBills(bills);
  reconcileInfluencerRecommendations(bills);

  // Update customer balance
  const custIndex = customers.findIndex(c => c.id === bill.customer_id);
  if (custIndex >= 0) {
    customers[custIndex].total_bills_amount += bill.total_amount;
    customers[custIndex].current_balance += bill.total_amount;
    saveCustomers(customers);
  }

  return bill;
}

export function getBillById(billId: string): Bill | undefined {
  return getBills().find(b => b.id === billId);
}

/**
 * Update an existing bill with atomic customer ledger balance adjustment,
 * payment allocation safety check, and immutable audit logging.
 */
export function updateBill(
  billId: string,
  updatedFields: Omit<Bill, "id" | "created_at" | "bill_number" | "payment_status" | "status">,
  actor?: string
): { success: boolean; bill?: Bill; error?: string } {
  const bills = getBills();
  const idx = bills.findIndex(b => b.id === billId);
  if (idx === -1) {
    return { success: false, error: "Invoice not found." };
  }

  const existing = bills[idx];
  if (existing.status === "voided") {
    return { success: false, error: "Cannot edit a voided invoice." };
  }
  const dateCheck = validateTransactionDate(updatedFields.bill_date, {
    label: "Bill Date",
  });
  if (!dateCheck.ok) {
    return { success: false, error: dateCheck.error };
  }

  const allPayments = getPayments().filter(p => p.status === "posted");
  const allReturns = getReturns().filter(r => isApprovedReturn(r));
  const settlement = getBillSettlementInfo(billId, allPayments, allReturns);

  if (updatedFields.total_amount < settlement.allocated_payments_amount - MONEY_EPSILON) {
    return {
      success: false,
      error: `Cannot reduce invoice total (₹${updatedFields.total_amount}) below already-allocated payments (₹${settlement.allocated_payments_amount}). Reverse payment allocations first.`,
    };
  }

  if (
    existing.customer_id !== updatedFields.customer_id &&
    (settlement.allocations.length > 0 || settlement.approved_returns_amount > MONEY_EPSILON)
  ) {
    return {
      success: false,
      error: "Cannot change customer because payments or sales returns are already linked to this invoice.",
    };
  }

  let newPaymentStatus: Bill["payment_status"] = existing.payment_status;
  if (settlement.total_settled_amount > MONEY_EPSILON) {
    const remaining = Math.max(0, updatedFields.total_amount - settlement.total_settled_amount);
    newPaymentStatus = remaining <= MONEY_EPSILON ? "paid" : "partially_paid";
  } else if (
    existing.payment_status === "legacy_paid_yes" &&
    Math.abs(updatedFields.total_amount - existing.total_amount) <= MONEY_EPSILON
  ) {
    newPaymentStatus = "legacy_paid_yes";
  } else {
    newPaymentStatus = "unpaid";
  }

  const updatedBill: Bill = {
    ...existing,
    ...updatedFields,
    bill_date: dateCheck.ymd,
    id: existing.id,
    bill_number: existing.bill_number,
    payment_status: newPaymentStatus,
    status: existing.status,
    created_at: existing.created_at,
  };

  bills[idx] = updatedBill;
  saveBills(bills);
  reconcileInfluencerRecommendations(bills);

  // Reconcile customer balance delta
  const customers = getCustomers();
  if (existing.customer_id === updatedBill.customer_id) {
    const diff = updatedBill.total_amount - existing.total_amount;
    const custIdx = customers.findIndex(c => c.id === updatedBill.customer_id);
    if (custIdx >= 0 && Math.abs(diff) > 0) {
      customers[custIdx].total_bills_amount = Math.max(0, (customers[custIdx].total_bills_amount || 0) + diff);
      customers[custIdx].current_balance = (customers[custIdx].current_balance || 0) + diff;
      saveCustomers(customers);
    }
  } else {
    const oldCustIdx = customers.findIndex(c => c.id === existing.customer_id);
    if (oldCustIdx >= 0) {
      customers[oldCustIdx].total_bills_amount = Math.max(0, (customers[oldCustIdx].total_bills_amount || 0) - existing.total_amount);
      customers[oldCustIdx].current_balance = (customers[oldCustIdx].current_balance || 0) - existing.total_amount;
    }
    const newCustIdx = customers.findIndex(c => c.id === updatedBill.customer_id);
    if (newCustIdx >= 0) {
      customers[newCustIdx].total_bills_amount = (customers[newCustIdx].total_bills_amount || 0) + updatedBill.total_amount;
      customers[newCustIdx].current_balance = (customers[newCustIdx].current_balance || 0) + updatedBill.total_amount;
    }
    saveCustomers(customers);
  }

  addAuditLog({
    action: "UPDATE_BILL",
    entity: `Bill #${updatedBill.bill_number} (${updatedBill.customer_name})`,
    actor: actor || "System User",
    notes: `Edited invoice #${updatedBill.bill_number}: Total ₹${existing.total_amount} -> ₹${updatedBill.total_amount}, Date: ${updatedBill.bill_date || "Not Specified"}`,
  });

  return { success: true, bill: updatedBill };
}

/**
 * Delete an existing invoice with atomic customer ledger balance reversal,
 * payment/return linkage safety check, and immutable audit logging.
 * Stock overview automatically excludes deleted invoices on recalculation.
 */
export function deleteBill(
  billId: string,
  actor?: string
): { success: boolean; bill?: Bill; error?: string } {
  const bills = getBills();
  const idx = bills.findIndex(b => b.id === billId);
  if (idx === -1) {
    return { success: false, error: "Invoice not found." };
  }

  const existing = bills[idx];
  const allPayments = getPayments().filter(p => p.status === "posted");
  const allReturns = getReturns().filter(r => isApprovedReturn(r));
  const settlement = getBillSettlementInfo(billId, allPayments, allReturns);

  if (
    settlement.allocations.length > 0 ||
    settlement.allocated_payments_amount > MONEY_EPSILON ||
    settlement.approved_returns_amount > MONEY_EPSILON
  ) {
    return {
      success: false,
      error: `Cannot delete invoice #${existing.bill_number} because payments (₹${settlement.allocated_payments_amount.toFixed(2)}) or sales returns (₹${settlement.approved_returns_amount.toFixed(2)}) are linked to it. Reverse those allocations/returns first.`,
    };
  }

  bills.splice(idx, 1);
  saveBills(bills);
  reconcileInfluencerRecommendations(bills);

  if (existing.status === "posted") {
    const customers = getCustomers();
    const custIdx = customers.findIndex(c => c.id === existing.customer_id);
    if (custIdx >= 0) {
      customers[custIdx].total_bills_amount = Math.max(
        0,
        (customers[custIdx].total_bills_amount || 0) - (existing.total_amount || 0)
      );
      customers[custIdx].current_balance =
        (customers[custIdx].current_balance || 0) - (existing.total_amount || 0);
      saveCustomers(customers);
    }
  }

  addAuditLog({
    action: "DELETE_BILL",
    entity: `Bill #${existing.bill_number} (${existing.customer_name})`,
    actor: actor || "System User",
    notes: `Deleted invoice #${existing.bill_number} dated ${existing.bill_date || "Not Specified"} for ₹${existing.total_amount}. Customer ledger and stock automatically reconciled.`,
  });

  return { success: true, bill: existing };
}

/**
 * Sanitize card/payment entry metadata: never allow full card numbers, CVV, or PIN.
 */
function sanitizePaymentEntryInput(
  raw: Omit<PaymentEntry, "id" | "receipt_id">,
  idx: number,
  receiptId: string,
  fallbackDate: string
): PaymentEntry {
  const mode = (raw.payment_mode || "CASH").toUpperCase().trim() as PaymentMode;
  const amount = Math.round((Number(raw.amount) || 0) * 100) / 100;
  if (amount <= 0) {
    throw new Error(`Payment entry #${idx + 1} (${mode}) must have an amount greater than ₹0.`);
  }

  let normalizedDenominations = raw.denominations;
  let coinsAmt = raw.coins_amount;
  if (mode === "CASH" && (Array.isArray(raw.denominations) || raw.coins_amount !== undefined)) {
    normalizedDenominations = CASH_DENOMINATION_VALUES.map((denom) => {
      const match = (raw.denominations || []).find((d) => Number(d.denomination) === denom);
      const qty = Math.max(0, Math.floor(Number(match?.quantity) || 0));
      return {
        denomination: denom,
        quantity: qty,
        subtotal: denom * qty,
      };
    });
    coinsAmt = Math.max(0, Math.round((Number(raw.coins_amount) || 0) * 100) / 100);
    const denomTotal = computeCashDenominationsTotal(normalizedDenominations, coinsAmt);
    if (Math.abs(denomTotal - amount) > MONEY_EPSILON) {
      throw new Error(
        `Cash denomination total (₹${denomTotal.toFixed(2)}) does not match cash entry amount (₹${amount.toFixed(2)}).`
      );
    }
  }

  let paymentStatus: PaymentEntryStatus = raw.payment_status || "confirmed";
  let chequeStatus: ChequeStatus | undefined = raw.cheque_status;
  if (mode === "CHEQUE") {
    chequeStatus = raw.cheque_status || "received";
    paymentStatus = chequeStatus === "cleared" ? "confirmed" : chequeStatus === "bounced" ? "failed" : "pending";
  }

  const safeRef = (raw.transaction_reference || "").trim();
  const entry: PaymentEntry = {
    id: `pe-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
    receipt_id: receiptId,
    payment_mode: mode,
    amount,
    payment_status: paymentStatus,
    transaction_reference: safeRef || undefined,
    receiving_account_id: raw.receiving_account_id || undefined,
    receiving_account_label: raw.receiving_account_label || undefined,
    bank_name: raw.bank_name ? raw.bank_name.trim() : undefined,
    transfer_type: raw.transfer_type || undefined,
    provider: raw.provider ? raw.provider.trim() : undefined,
    upi_id: raw.upi_id ? raw.upi_id.trim() : undefined,
    card_type: raw.card_type || undefined,
    card_network: raw.card_network || undefined,
    cheque_number: raw.cheque_number ? raw.cheque_number.trim() : undefined,
    cheque_date: raw.cheque_date || undefined,
    deposit_date: raw.deposit_date || undefined,
    cleared_at: chequeStatus === "cleared" ? (raw.cleared_at || fallbackDate) : undefined,
    cheque_status: chequeStatus,
    payment_date: raw.payment_date || fallbackDate,
    denominations: normalizedDenominations,
    coins_amount: coinsAmt,
    attachments: Array.isArray(raw.attachments) ? raw.attachments.slice(0, 5) : undefined,
    notes: raw.notes ? raw.notes.trim() : undefined,
  };

  return entry;
}

/**
 * Record a payment (single or multi-mode split entries) and optionally allocate to specific bills.
 * Only confirmed payment entries (and cleared cheques) reduce customer balance or add allocatable credit.
 */
export function recordPayment(paymentData: {
  customer_id: string;
  customer_name: string;
  payment_date: string;
  amount: number;
  payment_mode: any;
  reference_number?: string;
  notes?: string;
  entries?: Omit<PaymentEntry, "id" | "receipt_id">[];
  allocations?: { bill_id: string; bill_number: string; allocated_amount: number }[];
}): Payment {
  const validPayDate = assertValidTransactionDate(paymentData.payment_date, {
    label: "Payment Date",
  });
  const payments = getPayments();
  const bills = getBills();
  const customers = getCustomers();

  const paymentId = `pay-${Date.now()}`;
  const receiptNo = generateNextPaymentReceiptNumber(payments, validPayDate);

  let normalizedEntries: PaymentEntry[] | undefined;
  if (Array.isArray(paymentData.entries) && paymentData.entries.length > 0) {
    normalizedEntries = paymentData.entries.map((raw, idx) =>
      sanitizePaymentEntryInput(raw, idx, paymentId, paymentData.payment_date)
    );
    const entriesSum = Math.round(normalizedEntries.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const expectedTotal = Math.round((Number(paymentData.amount) || entriesSum) * 100) / 100;
    if (Math.abs(entriesSum - expectedTotal) > MONEY_EPSILON) {
      throw new Error(
        `Total of payment entries (₹${entriesSum.toFixed(2)}) does not match receipt amount (₹${expectedTotal.toFixed(2)}).`
      );
    }
  }

  const confirmedAmt = normalizedEntries
    ? Math.round(
        normalizedEntries.reduce((s, e) => (isPaymentEntryConfirmed(e) ? s + e.amount : s), 0) * 100
      ) / 100
    : paymentData.amount;

  const pendingAmt = normalizedEntries
    ? Math.round(
        normalizedEntries.reduce((s, e) => (isPaymentEntryPending(e) ? s + e.amount : s), 0) * 100
      ) / 100
    : 0;

  const totalAllocated = (paymentData.allocations || []).reduce((acc, a) => acc + a.allocated_amount, 0);
  if (totalAllocated > confirmedAmt + MONEY_EPSILON) {
    throw new Error(
      `Bill allocation total (₹${totalAllocated.toFixed(2)}) exceeds confirmed receipt amount (₹${confirmedAmt.toFixed(2)}).`
    );
  }
  const unallocated = Math.max(0, Math.round((confirmedAmt - totalAllocated) * 100) / 100);

  const allocationStatus: Payment["allocation_status"] =
    confirmedAmt <= MONEY_EPSILON && pendingAmt > MONEY_EPSILON
      ? "pending_confirmation"
      : unallocated <= MONEY_EPSILON && confirmedAmt > MONEY_EPSILON
      ? "fully_allocated"
      : totalAllocated > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";

  const primaryMode = normalizedEntries && normalizedEntries.length > 0
    ? normalizedEntries[0].payment_mode
    : paymentData.payment_mode;

  const derivedRef =
    paymentData.reference_number ||
    normalizedEntries?.map((e) => e.transaction_reference || e.cheque_number).filter(Boolean).join(", ") ||
    undefined;

  const payment: Payment = {
    id: paymentId,
    receipt_number: receiptNo,
    payment_date: validPayDate,
    customer_id: paymentData.customer_id,
    customer_name: paymentData.customer_name,
    amount: paymentData.amount,
    payment_mode: primaryMode,
    reference_number: derivedRef,
    notes: paymentData.notes,
    unallocated_amount: unallocated,
    status: "posted",
    is_imported: false,
    confirmed_amount: confirmedAmt,
    pending_amount: pendingAmt,
    allocation_status: allocationStatus,
    entries: normalizedEntries,
    allocations: (paymentData.allocations || []).map(a => ({
      id: `alloc-${Date.now()}-${Math.random()}`,
      payment_id: paymentId,
      bill_id: a.bill_id,
      bill_number: a.bill_number,
      allocated_amount: a.allocated_amount,
      created_at: new Date().toISOString()
    })),
    created_at: new Date().toISOString()
  };

  payments.unshift(payment);
  savePayments(payments);

  // Update allocated bills status
  if (paymentData.allocations && paymentData.allocations.length > 0) {
    let updatedBills = false;
    const allReturns = getReturns().filter(r => isApprovedReturn(r));
    for (const alloc of paymentData.allocations) {
      const bIdx = bills.findIndex(b => b.id === alloc.bill_id);
      if (bIdx >= 0) {
        const settlement = getBillSettlementInfo(alloc.bill_id, payments, allReturns);
        bills[bIdx].payment_status = settlement.payment_status;
        updatedBills = true;
      }
    }
    if (updatedBills) {
      saveBills(bills);
    }
  }

  // Update customer balance ONLY by confirmed amount (pending/uncleared cheques wait until cleared)
  const cIdx = customers.findIndex(c => c.id === paymentData.customer_id);
  if (cIdx >= 0 && Math.abs(confirmedAmt) > MONEY_EPSILON) {
    customers[cIdx].total_paid_amount += confirmedAmt;
    customers[cIdx].current_balance -= confirmedAmt;
    saveCustomers(customers);
  }

  const modeSummary = normalizedEntries
    ? normalizedEntries.map((e) => `${e.payment_mode} ₹${e.amount}`).join(" + ")
    : `${payment.payment_mode} ₹${payment.amount}`;
  addAuditLog({
    action: "RECORD_PAYMENT",
    entity: `Receipt ${receiptNo} (${payment.customer_name})`,
    notes: `Recorded ₹${payment.amount} [${modeSummary}]. Confirmed credit: ₹${confirmedAmt}, Pending confirmation: ₹${pendingAmt}.`,
  });

  return payment;
}

/**
 * Update status of an individual payment entry (e.g. Cheque Received -> Deposited -> Cleared/Bounced,
 * or UPI/Bank/Card Pending -> Confirmed/Failed).
 * Atomically reconciles customer balance & receipt unallocated credit without duplicate counting.
 */
export function updatePaymentEntryStatus(params: {
  paymentId: string;
  entryId: string;
  payment_status?: PaymentEntryStatus;
  cheque_status?: ChequeStatus;
  deposit_date?: string;
  cleared_at?: string;
  notes?: string;
  actor?: string;
}): { success: boolean; payment?: Payment; error?: string } {
  const role = getStoredUserRole();
  if (role !== "owner" && role !== "manager" && role !== "admin") {
    return {
      success: false,
      error: "Authorization required: Only Owner, Manager or Admin can update cheque or payment verification status.",
    };
  }

  const payments = getPayments();
  const pIdx = payments.findIndex((p) => p.id === params.paymentId);
  if (pIdx === -1) return { success: false, error: "Payment receipt not found." };

  const existing = payments[pIdx];
  if (existing.status !== "posted") {
    return { success: false, error: "Cannot update entries on a voided payment receipt." };
  }

  const oldConfirmed = getPaymentConfirmedAmount(existing);
  const currentEntries = getNormalizedPaymentEntries(existing).map((e) => ({ ...e }));
  const eIdx = currentEntries.findIndex((e) => e.id === params.entryId);
  if (eIdx === -1) return { success: false, error: "Payment entry line not found." };

  const target = { ...currentEntries[eIdx] };
  const isCheque = (target.payment_mode || "").toUpperCase().trim() === "CHEQUE";

  if (isCheque && params.cheque_status) {
    target.cheque_status = params.cheque_status;
    target.payment_status =
      params.cheque_status === "cleared" ? "confirmed" : params.cheque_status === "bounced" ? "failed" : "pending";
    if (params.deposit_date) target.deposit_date = params.deposit_date;
    if (params.cheque_status === "cleared") {
      target.cleared_at = params.cleared_at || new Date().toISOString().slice(0, 10);
    } else {
      target.cleared_at = undefined;
    }
  } else if (params.payment_status) {
    target.payment_status = params.payment_status;
    if (isCheque) {
      target.cheque_status =
        params.payment_status === "confirmed" ? "cleared" : params.payment_status === "failed" ? "bounced" : "deposited";
    }
  }

  if (params.notes !== undefined) {
    target.notes = params.notes.trim() || undefined;
  }

  currentEntries[eIdx] = target;

  const updatedDraft: Payment = {
    ...existing,
    entries: currentEntries,
  };

  const newConfirmed = getPaymentConfirmedAmount(updatedDraft);
  const newPending = getPaymentPendingAmount(updatedDraft);
  const currentAllocated = (existing.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);

  if (newConfirmed + MONEY_EPSILON < currentAllocated) {
    return {
      success: false,
      error: `Cannot reduce confirmed amount below ₹${currentAllocated.toFixed(2)} because it is already allocated to bills.`,
    };
  }

  const newUnallocated = Math.max(0, Math.round((newConfirmed - currentAllocated) * 100) / 100);
  updatedDraft.confirmed_amount = newConfirmed;
  updatedDraft.pending_amount = newPending;
  updatedDraft.unallocated_amount = newUnallocated;
  updatedDraft.allocation_status =
    newConfirmed <= MONEY_EPSILON && newPending > MONEY_EPSILON
      ? "pending_confirmation"
      : newUnallocated <= MONEY_EPSILON && newConfirmed > MONEY_EPSILON
      ? "fully_allocated"
      : currentAllocated > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";

  payments[pIdx] = updatedDraft;
  savePayments(payments);

  const delta = Math.round((newConfirmed - oldConfirmed) * 100) / 100;
  if (Math.abs(delta) > MONEY_EPSILON) {
    const customers = getCustomers();
    const cIdx = customers.findIndex(
      (c) =>
        c.id === existing.customer_id ||
        c.name.trim().toUpperCase() === existing.customer_name.trim().toUpperCase()
    );
    if (cIdx >= 0) {
      customers[cIdx].total_paid_amount += delta;
      customers[cIdx].current_balance -= delta;
      saveCustomers(customers);
    }
  }

  addAuditLog({
    action: "UPDATE_PAYMENT_ENTRY_STATUS",
    entity: `Receipt ${existing.receipt_number} (${existing.customer_name})`,
    actor: params.actor,
    notes: `${target.payment_mode} entry ₹${target.amount} status set to "${target.cheque_status || target.payment_status}". Confirmed delta: ${delta >= 0 ? "+" : ""}₹${delta.toFixed(2)}.`,
  });

  return { success: true, payment: updatedDraft };
}

/**
 * Edit an existing posted payment receipt (customer, date, entries/modes/denominations, amount, notes).
 * Preserves receipt_number & existing bill allocations while atomically reconciling customer balance.
 */
export function updatePaymentReceipt(
  paymentId: string,
  paymentData: {
    customer_id: string;
    customer_name: string;
    payment_date: string;
    amount: number;
    payment_mode: PaymentMode;
    reference_number?: string;
    notes?: string;
    entries: Omit<PaymentEntry, "id" | "receipt_id">[];
  },
  actor?: string
): { success: boolean; payment?: Payment; error?: string } {
  const payments = getPayments();
  const pIdx = payments.findIndex((p) => p.id === paymentId);
  if (pIdx === -1) {
    return { success: false, error: "Payment receipt not found." };
  }

  const existing = payments[pIdx];
  if (existing.status !== "posted") {
    return { success: false, error: "Cannot edit a voided payment receipt." };
  }

  const allocatedTotal = (existing.allocations || []).reduce(
    (sum, a) => sum + (a.allocated_amount || 0),
    0
  );

  const sameCustomer =
    existing.customer_id === paymentData.customer_id ||
    existing.customer_name.trim().toUpperCase() === paymentData.customer_name.trim().toUpperCase();
  if (!sameCustomer && allocatedTotal > MONEY_EPSILON) {
    return {
      success: false,
      error: `Cannot change customer because ₹${allocatedTotal.toFixed(2)} of this receipt is already allocated to bills. Reverse allocations first.`,
    };
  }

  if (!Array.isArray(paymentData.entries) || paymentData.entries.length === 0) {
    return { success: false, error: "At least one payment entry is required." };
  }

  let normalizedEntries: PaymentEntry[];
  try {
    normalizedEntries = paymentData.entries.map((raw, idx) =>
      sanitizePaymentEntryInput(raw, idx, existing.id, paymentData.payment_date)
    );
  } catch (err: any) {
    return { success: false, error: err?.message || "Invalid payment entry values." };
  }

  const entriesSum = Math.round(normalizedEntries.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const expectedTotal = Math.round((Number(paymentData.amount) || 0) * 100) / 100;
  if (expectedTotal <= 0 || Math.abs(entriesSum - expectedTotal) > MONEY_EPSILON) {
    return {
      success: false,
      error: `Total of payment entries (₹${entriesSum.toFixed(2)}) must equal receipt amount (₹${expectedTotal.toFixed(2)}).`,
    };
  }

  const oldConfirmed = getPaymentConfirmedAmount(existing);
  const newConfirmed = Math.round(
    normalizedEntries.reduce((s, e) => (isPaymentEntryConfirmed(e) ? s + e.amount : s), 0) * 100
  ) / 100;
  const newPending = Math.round(
    normalizedEntries.reduce((s, e) => (isPaymentEntryPending(e) ? s + e.amount : s), 0) * 100
  ) / 100;

  if (newConfirmed + MONEY_EPSILON < allocatedTotal) {
    return {
      success: false,
      error: `Confirmed receipt amount (₹${newConfirmed.toFixed(2)}) cannot be less than ₹${allocatedTotal.toFixed(2)} already allocated to bills. Reverse allocations first.`,
    };
  }

  const newUnallocated = Math.max(0, Math.round((newConfirmed - allocatedTotal) * 100) / 100);
  const allocationStatus: Payment["allocation_status"] =
    newConfirmed <= MONEY_EPSILON && newPending > MONEY_EPSILON
      ? "pending_confirmation"
      : newUnallocated <= MONEY_EPSILON && newConfirmed > MONEY_EPSILON
      ? "fully_allocated"
      : allocatedTotal > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";

  const derivedRef =
    paymentData.reference_number ||
    normalizedEntries.map((e) => e.transaction_reference || e.cheque_number).filter(Boolean).join(", ") ||
    undefined;

  const updatedPayment: Payment = {
    ...existing,
    customer_id: paymentData.customer_id,
    customer_name: paymentData.customer_name,
    payment_date: paymentData.payment_date,
    amount: expectedTotal,
    payment_mode: normalizedEntries[0].payment_mode,
    reference_number: derivedRef,
    notes: paymentData.notes?.trim() || undefined,
    confirmed_amount: newConfirmed,
    pending_amount: newPending,
    unallocated_amount: newUnallocated,
    allocation_status: allocationStatus,
    entries: normalizedEntries,
    allocations: (existing.allocations || []).map((a) => ({
      ...a,
      payment_date: paymentData.payment_date,
    })),
  };

  payments[pIdx] = updatedPayment;
  savePayments(payments);

  // Reconcile customer balances atomically
  const customers = getCustomers();
  let customersDirty = false;
  if (sameCustomer) {
    const delta = Math.round((newConfirmed - oldConfirmed) * 100) / 100;
    if (Math.abs(delta) > MONEY_EPSILON) {
      const cIdx = customers.findIndex(
        (c) =>
          c.id === updatedPayment.customer_id ||
          c.name.trim().toUpperCase() === updatedPayment.customer_name.trim().toUpperCase()
      );
      if (cIdx >= 0) {
        customers[cIdx].total_paid_amount += delta;
        customers[cIdx].current_balance -= delta;
        customersDirty = true;
      }
    }
  } else {
    const oldIdx = customers.findIndex(
      (c) =>
        c.id === existing.customer_id ||
        c.name.trim().toUpperCase() === existing.customer_name.trim().toUpperCase()
    );
    if (oldIdx >= 0 && Math.abs(oldConfirmed) > MONEY_EPSILON) {
      customers[oldIdx].total_paid_amount -= oldConfirmed;
      customers[oldIdx].current_balance += oldConfirmed;
      customersDirty = true;
    }
    const newIdx = customers.findIndex(
      (c) =>
        c.id === updatedPayment.customer_id ||
        c.name.trim().toUpperCase() === updatedPayment.customer_name.trim().toUpperCase()
    );
    if (newIdx >= 0 && Math.abs(newConfirmed) > MONEY_EPSILON) {
      customers[newIdx].total_paid_amount += newConfirmed;
      customers[newIdx].current_balance -= newConfirmed;
      customersDirty = true;
    }
  }
  if (customersDirty) {
    saveCustomers(customers);
  }

  const modeSummary = normalizedEntries.map((e) => `${e.payment_mode} ₹${e.amount}`).join(" + ");
  addAuditLog({
    action: "UPDATE_PAYMENT",
    entity: `Receipt ${updatedPayment.receipt_number} (${updatedPayment.customer_name})`,
    actor,
    notes: `Edited receipt ${updatedPayment.receipt_number}: ₹${existing.amount} (confirmed ₹${oldConfirmed}) -> ₹${updatedPayment.amount} [${modeSummary}] (confirmed ₹${newConfirmed}).`,
  });

  return { success: true, payment: updatedPayment };
}

/* ------------------------------------------------------------------ */
/*  Payment Allocation & Bill Settlement Management                   */
/* ------------------------------------------------------------------ */

export interface BillAllocationDetail {
  allocation_id: string;
  payment_id: string;
  payment_receipt_number: string;
  payment_date: string | null;
  payment_mode: string;
  allocated_amount: number;
  allocated_by?: string;
  allocated_at: string;
  notes?: string;
}

export interface BillSettlementInfo {
  bill_id: string;
  bill_number: string;
  total_amount: number;
  allocated_payments_amount: number;
  approved_returns_amount: number;
  total_settled_amount: number;
  remaining_balance: number;
  payment_status: 'unpaid' | 'partially_paid' | 'paid';
  allocations: BillAllocationDetail[];
}

/**
 * Calculate the exact settled amount and remaining balance for a given bill,
 * combining all posted payment allocations and approved sales returns.
 */
export function getBillSettlementInfo(
  billId: string,
  allPayments?: Payment[],
  allReturns?: SalesReturn[]
): BillSettlementInfo {
  const bills = getBills();
  const bill = bills.find(b => b.id === billId);
  const billNumber = bill?.bill_number || "";
  const totalAmount = bill?.total_amount || 0;

  const payments = allPayments || getPayments().filter(p => p.status === "posted");
  const returns = allReturns || getReturns().filter(r => isApprovedReturn(r));

  let allocatedPaymentsAmount = 0;
  const allocations: BillAllocationDetail[] = [];

  for (const p of payments) {
    if (p.status !== "posted") continue;
    for (const alloc of p.allocations || []) {
      if (alloc.bill_id === billId) {
        allocatedPaymentsAmount += alloc.allocated_amount || 0;
        allocations.push({
          allocation_id: alloc.id,
          payment_id: p.id,
          payment_receipt_number: p.receipt_number,
          payment_date: p.payment_date,
          payment_mode: p.payment_mode,
          allocated_amount: alloc.allocated_amount,
          allocated_by: alloc.allocated_by,
          allocated_at: alloc.created_at,
          notes: alloc.notes,
        });
      }
    }
  }

  let approvedReturnsAmount = 0;
  for (const r of returns) {
    if (r.original_bill_id === billId && isApprovedReturn(r)) {
      approvedReturnsAmount += r.amount || 0;
    }
  }

  const totalSettledAmount = allocatedPaymentsAmount + approvedReturnsAmount;
  const remainingBalance = Math.max(0, totalAmount - totalSettledAmount);

  let paymentStatus: 'unpaid' | 'partially_paid' | 'paid' = 'unpaid';
  if (remainingBalance <= MONEY_EPSILON) {
    paymentStatus = 'paid';
  } else if (totalSettledAmount > MONEY_EPSILON) {
    paymentStatus = 'partially_paid';
  } else {
    paymentStatus = 'unpaid';
  }

  return {
    bill_id: billId,
    bill_number: billNumber,
    total_amount: totalAmount,
    allocated_payments_amount: allocatedPaymentsAmount,
    approved_returns_amount: approvedReturnsAmount,
    total_settled_amount: totalSettledAmount,
    remaining_balance: remainingBalance,
    payment_status: paymentStatus,
    allocations,
  };
}

/**
 * Retrieve all posted payments for a customer that have unallocated credit remaining (> ₹0.01).
 */
export function getCustomerUnallocatedPayments(customerIdOrName: string): Payment[] {
  const payments = getPayments().filter(p => p.status === "posted");
  const target = (customerIdOrName || "").trim().toUpperCase();

  return payments.filter(p => {
    const matchId = p.customer_id === customerIdOrName;
    const matchName = (p.customer_name || "").trim().toUpperCase() === target;
    if (!matchId && !matchName) return false;

    const confirmedAmt = getPaymentConfirmedAmount(p);
    const allocated = (p.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
    const unallocated = Math.max(0, confirmedAmt - allocated);
    return unallocated > MONEY_EPSILON;
  });
}

/**
 * Retrieve all posted bills for a customer that have an outstanding remaining balance (> ₹0.01).
 */
export function getCustomerOutstandingBills(
  customerIdOrName: string
): (Bill & BillSettlementInfo)[] {
  const bills = getBills().filter(b => b.status === "posted");
  const payments = getPayments().filter(p => p.status === "posted");
  const returns = getReturns().filter(r => isApprovedReturn(r));
  const target = (customerIdOrName || "").trim().toUpperCase();

  const custBills = bills.filter(b => {
    const matchId = b.customer_id === customerIdOrName;
    const matchName = (b.customer_name || "").trim().toUpperCase() === target;
    return matchId || matchName;
  });

  const list: (Bill & BillSettlementInfo)[] = [];
  for (const b of custBills) {
    const settlement = getBillSettlementInfo(b.id, payments, returns);
    if (settlement.remaining_balance > MONEY_EPSILON) {
      list.push({
        ...b,
        ...settlement,
      });
    }
  }

  list.sort((a, b) => (a.bill_date || "").localeCompare(b.bill_date || ""));
  return list;
}

export interface AllocationItemRequest {
  bill_id: string;
  allocated_amount: number;
  notes?: string;
}

export interface AllocationResult {
  success: boolean;
  error?: string;
  allocated_total?: number;
  payment?: Payment;
  audit_log?: AuditLog;
}

/**
 * Atomic Payment Allocation Transaction:
 * Links an existing customer payment to one or more outstanding bills.
 * - Enforces role authorization (Owner or Manager).
 * - Validates available unallocated credit on the payment.
 * - Validates remaining unpaid balance on each bill.
 * - Updates payment allocations and unallocated_amount.
 * - Automatically updates bill payment_status ('paid', 'partially_paid', 'unpaid').
 * - Writes immutable audit log entry.
 * - Never creates a duplicate payment.
 * - Never counts allocated payments twice in customer outstanding.
 */
export function allocatePaymentToBills(params: {
  payment_id: string;
  allocations: AllocationItemRequest[];
  notes?: string;
}): AllocationResult {
  const role = getStoredUserRole();
  if (role !== "owner" && role !== "manager" && role !== "admin") {
    return {
      success: false,
      error: "Authorization required: Only Owner, Manager or Admin can allocate payments."
    };
  }

  const payments = getPayments();
  const payIdx = payments.findIndex(p => p.id === params.payment_id);
  if (payIdx === -1) {
    return { success: false, error: "Payment receipt not found." };
  }
  const payment = payments[payIdx];
  if (payment.status !== "posted") {
    return { success: false, error: "Cannot allocate a voided payment." };
  }

  const confirmedAmt = getPaymentConfirmedAmount(payment);
  const currentAllocated = (payment.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
  const availableUnallocated = Math.max(0, confirmedAmt - currentAllocated);

  const validRequests = (params.allocations || []).filter(a => (a.allocated_amount || 0) > MONEY_EPSILON);
  if (validRequests.length === 0) {
    return { success: false, error: "Please enter an allocation amount greater than ₹0." };
  }

  const requestedTotal = validRequests.reduce((s, a) => s + (a.allocated_amount || 0), 0);
  if (requestedTotal > availableUnallocated + MONEY_EPSILON) {
    return {
      success: false,
      error: `Requested allocation (₹${requestedTotal.toFixed(2)}) exceeds available payment unallocated credit (₹${availableUnallocated.toFixed(2)}).`
    };
  }

  const bills = getBills();
  const returns = getReturns().filter(r => isApprovedReturn(r));

  for (const req of validRequests) {
    const bill = bills.find(b => b.id === req.bill_id);
    if (!bill) {
      return { success: false, error: `Bill not found for ID: ${req.bill_id}` };
    }
    if (bill.status !== "posted") {
      return { success: false, error: `Cannot allocate to non-posted bill ${bill.bill_number}.` };
    }
    if (
      bill.customer_id !== payment.customer_id &&
      bill.customer_name.trim().toUpperCase() !== payment.customer_name.trim().toUpperCase()
    ) {
      return {
        success: false,
        error: `Bill ${bill.bill_number} belongs to a different customer (${bill.customer_name}).`
      };
    }

    const settlement = getBillSettlementInfo(bill.id, payments, returns);
    if (req.allocated_amount > settlement.remaining_balance + MONEY_EPSILON) {
      return {
        success: false,
        error: `Allocation of ₹${req.allocated_amount.toFixed(2)} exceeds remaining balance on Bill #${bill.bill_number} (₹${settlement.remaining_balance.toFixed(2)}).`
      };
    }
  }

  // Atomic Execution
  const actorName = role === "owner" ? "Pramod Maharaj (Owner)" : role === "admin" ? "System Administrator (Admin)" : "Manager";
  const nowIso = new Date().toISOString();
  if (!payment.allocations) payment.allocations = [];

  const allocationDescriptions: string[] = [];

  for (const req of validRequests) {
    const bill = bills.find(b => b.id === req.bill_id)!;
    const allocItem: PaymentAllocation = {
      id: `alloc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      payment_id: payment.id,
      payment_receipt_number: payment.receipt_number,
      payment_date: payment.payment_date,
      bill_id: bill.id,
      bill_number: bill.bill_number,
      bill_date: bill.bill_date || undefined,
      allocated_amount: req.allocated_amount,
      allocated_by: actorName,
      notes: req.notes || params.notes,
      created_at: nowIso,
    };
    payment.allocations.push(allocItem);
    allocationDescriptions.push(`₹${req.allocated_amount.toFixed(2)} to Bill #${bill.bill_number}`);
  }

  const newTotalAllocated = payment.allocations.reduce((s, a) => s + (a.allocated_amount || 0), 0);
  payment.unallocated_amount = Math.max(0, confirmedAmt - newTotalAllocated);
  payment.allocation_status =
    payment.unallocated_amount <= MONEY_EPSILON && confirmedAmt > MONEY_EPSILON
      ? "fully_allocated"
      : newTotalAllocated > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";
  payments[payIdx] = payment;
  savePayments(payments);

  // Update status for all affected bills
  for (const req of validRequests) {
    const bIdx = bills.findIndex(b => b.id === req.bill_id);
    if (bIdx >= 0) {
      const updatedSettlement = getBillSettlementInfo(bills[bIdx].id, payments, returns);
      bills[bIdx].payment_status = updatedSettlement.payment_status;
    }
  }
  saveBills(bills);

  // Audit Log
  const auditEntry = addAuditLog({
    action: "PAYMENT_ALLOCATION",
    entity: `Payment ${payment.receipt_number} (${payment.customer_name})`,
    actor: actorName,
    notes: `Allocated total ₹${requestedTotal.toFixed(2)}: ${allocationDescriptions.join("; ")}.${params.notes ? ` Notes: ${params.notes}` : ""}`
  });

  return {
    success: true,
    allocated_total: requestedTotal,
    payment,
    audit_log: auditEntry
  };
}

/**
 * Reverse an incorrect payment allocation:
 * - Enforces role authorization (Owner or Manager).
 * - Restores unallocated amount to the payment.
 * - Recalculates affected bill's payment_status ('unpaid', 'partially_paid', 'paid').
 * - Logs audit trail with reversal reason.
 */
export function reversePaymentAllocation(params: {
  payment_id: string;
  allocation_id: string;
  reason?: string;
}): { success: boolean; error?: string; audit_log?: AuditLog } {
  const role = getStoredUserRole();
  if (role !== "owner" && role !== "manager" && role !== "admin") {
    return {
      success: false,
      error: "Authorization required: Only Owner, Manager or Admin can reverse payment allocations."
    };
  }

  const payments = getPayments();
  const payIdx = payments.findIndex(p => p.id === params.payment_id);
  if (payIdx === -1) {
    return { success: false, error: "Payment not found." };
  }
  const payment = payments[payIdx];

  const allocIdx = (payment.allocations || []).findIndex(a => a.id === params.allocation_id);
  if (allocIdx === -1) {
    return { success: false, error: "Allocation record not found." };
  }

  const allocation = payment.allocations[allocIdx];
  const billId = allocation.bill_id;
  const billNumber = allocation.bill_number;
  const reversedAmount = allocation.allocated_amount;

  payment.allocations.splice(allocIdx, 1);
  const totalAllocatedNow = payment.allocations.reduce((s, a) => s + (a.allocated_amount || 0), 0);
  payment.unallocated_amount = Math.max(0, payment.amount - totalAllocatedNow);
  payments[payIdx] = payment;
  savePayments(payments);

  const bills = getBills();
  const returns = getReturns().filter(r => isApprovedReturn(r));
  const bIdx = bills.findIndex(b => b.id === billId);
  if (bIdx >= 0) {
    const updatedSettlement = getBillSettlementInfo(billId, payments, returns);
    bills[bIdx].payment_status = updatedSettlement.payment_status;
    saveBills(bills);
  }

  const actorName = role === "owner" ? "Pramod Maharaj (Owner)" : role === "admin" ? "System Administrator (Admin)" : "Manager";
  const auditEntry = addAuditLog({
    action: "ALLOCATION_REVERSAL",
    entity: `Payment ${payment.receipt_number} ➔ Bill #${billNumber}`,
    actor: actorName,
    notes: `Reversed allocation of ₹${reversedAmount.toFixed(2)} from Receipt #${payment.receipt_number} to Bill #${billNumber}.${params.reason ? ` Reason: ${params.reason}` : ""}`
  });

  return { success: true, audit_log: auditEntry };
}

/* ------------------------------------------------------------------ */
/*  Master Data Catalogs & Admin Configuration Management             */
/* ------------------------------------------------------------------ */

export const INITIAL_CEMENT_BRANDS: CementBrand[] = [
  { id: "cb-1", name: "LNT", defaultRate: 340, isActive: true, notes: "L&T UltraTech OPC / PPC" },
  { id: "cb-2", name: "SUPPER", defaultRate: 345, isActive: true, notes: "Supper Cement Bags" },
  { id: "cb-3", name: "SHREE", defaultRate: 330, isActive: true, notes: "Shree Jung Rodhak" },
  { id: "cb-4", name: "MARBAL", defaultRate: 335, isActive: true, notes: "Marble special blend" },
  { id: "cb-5", name: "ROOFON", defaultRate: 360, isActive: true, notes: "Roofon concrete ready" },
  { id: "cb-6", name: "PRIMIUM", defaultRate: 350, isActive: true, notes: "Premium grade bags" },
  { id: "cb-7", name: "DSP", defaultRate: 380, isActive: true, notes: "Dalmia DSP high strength" },
  { id: "cb-8", name: "CON. SPECIAL", defaultRate: 375, isActive: true, notes: "Construction special formula" },
];

export const INITIAL_ROD_SIZES: RodSize[] = [
  { id: "rs-1", size: "8mm", defaultRate: 71.0, isActive: true, notes: "Fe 550D TMT Rebar" },
  { id: "rs-2", size: "10mm", defaultRate: 70.0, isActive: true, notes: "Fe 550D TMT Rebar" },
  { id: "rs-3", size: "12mm", defaultRate: 68.0, isActive: true, notes: "Fe 550D TMT Rebar" },
  { id: "rs-4", size: "16mm", defaultRate: 68.0, isActive: true, notes: "Fe 550D Structural Rebar" },
  { id: "rs-5", size: "20mm", defaultRate: 69.0, isActive: true, notes: "Heavy Foundation Rod" },
  { id: "rs-6", size: "25mm", defaultRate: 70.0, isActive: true, notes: "Heavy Foundation Rod" },
  { id: "rs-7", size: "Binding Wire", defaultRate: 75.0, isActive: true, notes: "GI / Annealed Wire" },
];

export const INITIAL_HARDWARE_ITEMS: HardwareItem[] = [
  { id: "hw-1", name: "Polycab 2.5mm Wire 90m Coil", unit: "Coils", defaultRate: 2450, openingStock: 25, isActive: true, notes: "FR Flame Retardant 90m" },
  { id: "hw-2", name: "Finolex 1.5mm Wire 90m Coil", unit: "Coils", defaultRate: 1650, openingStock: 30, isActive: true, notes: "FR Multi-strand PVC" },
  { id: "hw-3", name: "Anchor 16A One-Way Switch", unit: "Pcs", defaultRate: 45, openingStock: 120, isActive: true, notes: "Modular Switch" },
  { id: "hw-4", name: "Anchor 6A One-Way Switch", unit: "Pcs", defaultRate: 28, openingStock: 150, isActive: true, notes: "Modular Switch" },
  { id: "hw-5", name: "Havells 16A Single Pole MCB", unit: "Pcs", defaultRate: 185, openingStock: 40, isActive: true, notes: "C-Curve Miniature Circuit Breaker" },
  { id: "hw-6", name: "Anchor Roma Modular 6M Plate", unit: "Pcs", defaultRate: 95, openingStock: 50, isActive: true, notes: "6 Module Cover Plate" },
  { id: "hw-7", name: "PVC Conduit Pipe 25mm (3m)", unit: "Pcs", defaultRate: 85, openingStock: 80, isActive: true, notes: "Heavy Duty Electrical Pipe" },
  { id: "hw-8", name: "Cello Tape / PVC Insulation Tape", unit: "Pcs", defaultRate: 15, openingStock: 200, isActive: true, notes: "Electrical Joint Tape" },
];

export const INITIAL_PAYMENT_MODES: PaymentModeOption[] = [
  { id: "pm-1", code: "CASH", label: "Cash Payment", isActive: true, isSystem: true },
  { id: "pm-2", code: "UPI", label: "UPI (PhonePe / GooglePay / QR)", isActive: true, isSystem: true },
  { id: "pm-5", code: "BANK_TRANSFER", label: "Bank Transfer (NEFT / RTGS)", isActive: true, isSystem: true },
  { id: "pm-6", code: "CHEQUE", label: "Cheque Clearing", isActive: true, isSystem: true },
  { id: "pm-7", code: "CREDIT_CARD", label: "Credit Card (POS)", isActive: false, isSystem: true },
  { id: "pm-8", code: "DEBIT_CARD", label: "Debit Card (POS)", isActive: false, isSystem: true },
  { id: "pm-9", code: "NEFT", label: "NEFT Transfer", isActive: false, isSystem: true },
  { id: "pm-10", code: "RTGS", label: "RTGS Transfer", isActive: false, isSystem: true },
  { id: "pm-11", code: "IMPS", label: "IMPS Transfer", isActive: false, isSystem: true },
  { id: "pm-12", code: "OTHER", label: "Other Payment Mode", isActive: false, isSystem: true },
  { id: "pm-3", code: "CC UPI", label: "Credit Card UPI", isActive: false, isSystem: false },
  { id: "pm-4", code: "SBI", label: "SBI Current Account", isActive: false, isSystem: false },
];

export const INITIAL_BANK_ACCOUNTS: BusinessBankAccount[] = [
  {
    id: "ba-sbi-main",
    bank_name: "State Bank of India",
    account_display_name: "SBI Current Account (Primary)",
    account_number_masked: "XXXX-4821",
    account_type: "current",
    ifsc_code: "SBIN0001234",
    is_active: true,
    created_at: "2026-04-01T00:00:00.000Z",
  },
  {
    id: "ba-hdfc-main",
    bank_name: "HDFC Bank",
    account_display_name: "HDFC Business Current A/c",
    account_number_masked: "XXXX-9014",
    account_type: "current",
    ifsc_code: "HDFC0002468",
    is_active: true,
    created_at: "2026-04-01T00:00:00.000Z",
  },
];

export const INITIAL_UPI_PROVIDERS: UpiProviderOption[] = [
  { id: "upi-phonepe", name: "PhonePe", isActive: true, isSystem: true },
  { id: "upi-gpay", name: "Google Pay", isActive: true, isSystem: true },
  { id: "upi-paytm", name: "Paytm", isActive: true, isSystem: true },
  { id: "upi-bharatpe", name: "BharatPe", isActive: true, isSystem: true },
  { id: "upi-bhim", name: "BHIM", isActive: true, isSystem: true },
  { id: "upi-amazonpay", name: "Amazon Pay", isActive: true, isSystem: true },
  { id: "upi-other", name: "Other", isActive: true, isSystem: true },
];

export const INITIAL_EXPENSE_CATEGORIES: ExpenseCategoryOption[] = [
  { id: "ec-1", name: "Shop Expense", isActive: true },
  { id: "ec-2", name: "Godown Transfer", isActive: true },
  { id: "ec-3", name: "Supplier Payment", isActive: true },
  { id: "ec-4", name: "Staff Salary/Advance", isActive: true },
  { id: "ec-5", name: "Transport / Auto", isActive: true },
  { id: "ec-6", name: "Shop Rent", isActive: true },
  { id: "ec-7", name: "Electricity / Power", isActive: true },
  { id: "ec-8", name: "Uncategorized Outflow", isActive: true },
];

/* ---------------- CEMENT BRANDS CRUD ---------------- */

export function getCementBrands(): CementBrand[] {
  const list = readMemoryCollection<CementBrand>(STORAGE_KEYS.CEMENT_BRANDS, () => [
    ...INITIAL_CEMENT_BRANDS,
  ]);
  return list.length > 0 ? list : INITIAL_CEMENT_BRANDS;
}

export function saveCementBrands(brands: CementBrand[]): void {
  persistSyncedCollection(STORAGE_KEYS.CEMENT_BRANDS, brands);
}

export function addCementBrand(
  data: { name: string; defaultRate?: number; openingStock?: number; notes?: string },
  actor?: string
): { success: boolean; brand?: CementBrand; error?: string } {
  const name = (data.name || "").trim().toUpperCase();
  if (!name) {
    return { success: false, error: "Cement brand name is required." };
  }

  const brands = getCementBrands();
  if (brands.some(b => b.name.toUpperCase() === name)) {
    return { success: false, error: `Cement brand "${name}" already exists.` };
  }

  const newBrand: CementBrand = {
    id: `cb-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name,
    defaultRate: Number(data.defaultRate) || 0,
    openingStock: Number(data.openingStock) || 0,
    isActive: true,
    notes: data.notes?.trim() || "",
    updatedAt: new Date().toISOString(),
  };

  brands.push(newBrand);
  saveCementBrands(brands);

  addAuditLog({
    action: "ADD_CEMENT_BRAND",
    entity: `Cement Brand: ${name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Configured new cement brand "${name}" with default rate ₹${newBrand.defaultRate}/bag${newBrand.openingStock ? ` and opening stock ${newBrand.openingStock} bags` : ""}.`,
  });

  return { success: true, brand: newBrand };
}

export function updateCementBrand(
  id: string,
  updates: Partial<Pick<CementBrand, "name" | "defaultRate" | "openingStock" | "isActive" | "notes">>,
  actor?: string
): { success: boolean; brand?: CementBrand; error?: string } {
  const brands = getCementBrands();
  const idx = brands.findIndex(b => b.id === id);
  if (idx === -1) {
    return { success: false, error: "Cement brand not found." };
  }

  const oldBrand = brands[idx];
  const newName = updates.name ? updates.name.trim().toUpperCase() : oldBrand.name;

  if (updates.name && newName !== oldBrand.name && brands.some(b => b.id !== id && b.name.toUpperCase() === newName)) {
    return { success: false, error: `Another cement brand named "${newName}" already exists.` };
  }

  const updatedBrand: CementBrand = {
    ...oldBrand,
    name: newName,
    defaultRate: updates.defaultRate !== undefined ? Number(updates.defaultRate) : oldBrand.defaultRate,
    openingStock: updates.openingStock !== undefined ? Number(updates.openingStock) : (oldBrand.openingStock || 0),
    isActive: updates.isActive !== undefined ? updates.isActive : oldBrand.isActive,
    notes: updates.notes !== undefined ? updates.notes.trim() : oldBrand.notes,
    updatedAt: new Date().toISOString(),
  };

  brands[idx] = updatedBrand;
  saveCementBrands(brands);

  addAuditLog({
    action: "UPDATE_CEMENT_BRAND",
    entity: `Cement Brand: ${updatedBrand.name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Updated brand "${oldBrand.name}"${newName !== oldBrand.name ? ` to "${newName}"` : ""}. Rate: ₹${updatedBrand.defaultRate}, Opening Stock: ${updatedBrand.openingStock || 0} Bags, Status: ${updatedBrand.isActive ? "Active" : "Inactive"}.`,
  });

  return { success: true, brand: updatedBrand };
}

export function deleteCementBrand(
  id: string,
  actor?: string
): { success: boolean; error?: string } {
  const brands = getCementBrands();
  const idx = brands.findIndex(b => b.id === id);
  if (idx === -1) {
    return { success: false, error: "Cement brand not found." };
  }

  const brandToDelete = brands[idx];
  brands.splice(idx, 1);
  saveCementBrands(brands);

  addAuditLog({
    action: "REMOVE_CEMENT_BRAND",
    entity: `Cement Brand: ${brandToDelete.name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Permanently removed cement brand "${brandToDelete.name}" from active catalog.`,
  });

  return { success: true };
}

/* ---------------- ROD / STEEL SIZES CRUD ---------------- */

export function getRodSizes(): RodSize[] {
  const list = readMemoryCollection<RodSize>(STORAGE_KEYS.ROD_SIZES, () => [
    ...INITIAL_ROD_SIZES,
  ]);
  return list.length > 0 ? list : INITIAL_ROD_SIZES;
}

export function saveRodSizes(sizes: RodSize[]): void {
  persistSyncedCollection(STORAGE_KEYS.ROD_SIZES, sizes);
}

export function addRodSize(
  data: { size: string; defaultRate?: number; openingStock?: number; notes?: string },
  actor?: string
): { success: boolean; size?: RodSize; error?: string } {
  const size = (data.size || "").trim();
  if (!size) {
    return { success: false, error: "Rod size specification is required." };
  }

  const sizes = getRodSizes();
  if (sizes.some(s => s.size.toLowerCase() === size.toLowerCase())) {
    return { success: false, error: `Rod size "${size}" already exists.` };
  }

  const newSize: RodSize = {
    id: `rs-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    size,
    defaultRate: Number(data.defaultRate) || 0,
    openingStock: Number(data.openingStock) || 0,
    isActive: true,
    notes: data.notes?.trim() || "",
    updatedAt: new Date().toISOString(),
  };

  sizes.push(newSize);
  saveRodSizes(sizes);

  addAuditLog({
    action: "ADD_ROD_SIZE",
    entity: `Rod Size: ${size}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Added rod specification "${size}" with default rate ₹${newSize.defaultRate}/Kg${newSize.openingStock ? ` and opening stock ${newSize.openingStock} Kg` : ""}.`,
  });

  return { success: true, size: newSize };
}

export function updateRodSize(
  id: string,
  updates: Partial<Pick<RodSize, "size" | "defaultRate" | "openingStock" | "isActive" | "notes">>,
  actor?: string
): { success: boolean; size?: RodSize; error?: string } {
  const sizes = getRodSizes();
  const idx = sizes.findIndex(s => s.id === id);
  if (idx === -1) {
    return { success: false, error: "Rod size not found." };
  }

  const old = sizes[idx];
  const newSizeName = updates.size ? updates.size.trim() : old.size;

  if (updates.size && newSizeName.toLowerCase() !== old.size.toLowerCase() && sizes.some(s => s.id !== id && s.size.toLowerCase() === newSizeName.toLowerCase())) {
    return { success: false, error: `Another rod specification named "${newSizeName}" already exists.` };
  }

  const updated: RodSize = {
    ...old,
    size: newSizeName,
    defaultRate: updates.defaultRate !== undefined ? Number(updates.defaultRate) : old.defaultRate,
    openingStock: updates.openingStock !== undefined ? Number(updates.openingStock) : (old.openingStock || 0),
    isActive: updates.isActive !== undefined ? updates.isActive : old.isActive,
    notes: updates.notes !== undefined ? updates.notes.trim() : old.notes,
    updatedAt: new Date().toISOString(),
  };

  sizes[idx] = updated;
  saveRodSizes(sizes);

  addAuditLog({
    action: "UPDATE_ROD_SIZE",
    entity: `Rod Size: ${updated.size}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Updated rod size "${old.size}". Rate: ₹${updated.defaultRate}/Kg, Opening Stock: ${updated.openingStock || 0} Kg, Status: ${updated.isActive ? "Active" : "Inactive"}.`,
  });

  return { success: true, size: updated };
}

export function deleteRodSize(
  id: string,
  actor?: string
): { success: boolean; error?: string } {
  const sizes = getRodSizes();
  const idx = sizes.findIndex(s => s.id === id);
  if (idx === -1) {
    return { success: false, error: "Rod size not found." };
  }

  const deleted = sizes[idx];
  sizes.splice(idx, 1);
  saveRodSizes(sizes);

  addAuditLog({
    action: "REMOVE_ROD_SIZE",
    entity: `Rod Size: ${deleted.size}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Permanently removed rod size "${deleted.size}" from catalog.`,
  });

  return { success: true };
}

/* ---------------- HARDWARE / ELECTRICAL ITEMS CRUD ---------------- */

export function getHardwareItems(): HardwareItem[] {
  const list = readMemoryCollection<HardwareItem>(STORAGE_KEYS.HARDWARE_ITEMS, () => [
    ...INITIAL_HARDWARE_ITEMS,
  ]);
  return list.length > 0 ? list : INITIAL_HARDWARE_ITEMS;
}

export function saveHardwareItems(items: HardwareItem[]): void {
  persistSyncedCollection(STORAGE_KEYS.HARDWARE_ITEMS, items);
}

export function addHardwareItem(
  data: { name: string; unit?: string; defaultRate?: number; openingStock?: number; notes?: string },
  actor?: string
): { success: boolean; item?: HardwareItem; error?: string } {
  const name = (data.name || "").trim();
  if (!name) {
    return { success: false, error: "Hardware item name is required." };
  }

  const items = getHardwareItems();
  if (items.some(i => i.name.toLowerCase() === name.toLowerCase())) {
    return { success: false, error: `Hardware item "${name}" already exists.` };
  }

  const newItem: HardwareItem = {
    id: `hw-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name,
    unit: data.unit?.trim() || "Pcs",
    defaultRate: Number(data.defaultRate) || 0,
    openingStock: Number(data.openingStock) || 0,
    isActive: true,
    notes: data.notes?.trim() || "",
    updatedAt: new Date().toISOString(),
  };

  items.push(newItem);
  saveHardwareItems(items);

  addAuditLog({
    action: "ADD_HARDWARE_ITEM",
    entity: `Hardware Item: ${name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Added electrical & hardware item "${name}" (${newItem.unit}) with default rate ₹${newItem.defaultRate}${newItem.openingStock ? ` and opening stock ${newItem.openingStock} ${newItem.unit}` : ""}.`,
  });

  return { success: true, item: newItem };
}

export function updateHardwareItem(
  id: string,
  updates: Partial<Pick<HardwareItem, "name" | "unit" | "defaultRate" | "openingStock" | "isActive" | "notes">>,
  actor?: string
): { success: boolean; item?: HardwareItem; error?: string } {
  const items = getHardwareItems();
  const idx = items.findIndex(i => i.id === id);
  if (idx === -1) {
    return { success: false, error: "Hardware item not found." };
  }

  const old = items[idx];
  const newName = updates.name ? updates.name.trim() : old.name;

  if (updates.name && newName.toLowerCase() !== old.name.toLowerCase() && items.some(i => i.id !== id && i.name.toLowerCase() === newName.toLowerCase())) {
    return { success: false, error: `Another hardware item named "${newName}" already exists.` };
  }

  const updated: HardwareItem = {
    ...old,
    name: newName,
    unit: updates.unit !== undefined ? updates.unit.trim() : old.unit,
    defaultRate: updates.defaultRate !== undefined ? Number(updates.defaultRate) : old.defaultRate,
    openingStock: updates.openingStock !== undefined ? Number(updates.openingStock) : (old.openingStock || 0),
    isActive: updates.isActive !== undefined ? updates.isActive : old.isActive,
    notes: updates.notes !== undefined ? updates.notes.trim() : old.notes,
    updatedAt: new Date().toISOString(),
  };

  items[idx] = updated;
  saveHardwareItems(items);

  addAuditLog({
    action: "UPDATE_HARDWARE_ITEM",
    entity: `Hardware Item: ${updated.name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Updated item "${old.name}". Rate: ₹${updated.defaultRate}, Opening Stock: ${updated.openingStock || 0} ${updated.unit}, Status: ${updated.isActive ? "Active" : "Inactive"}.`,
  });

  return { success: true, item: updated };
}

export function deleteHardwareItem(
  id: string,
  actor?: string
): { success: boolean; error?: string } {
  const items = getHardwareItems();
  const idx = items.findIndex(i => i.id === id);
  if (idx === -1) {
    return { success: false, error: "Hardware item not found." };
  }

  const deleted = items[idx];
  items.splice(idx, 1);
  saveHardwareItems(items);

  addAuditLog({
    action: "REMOVE_HARDWARE_ITEM",
    entity: `Hardware Item: ${deleted.name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Permanently removed hardware item "${deleted.name}" from catalog.`,
  });

  return { success: true };
}

/* ---------------- AUTO-SAVED PRODUCT NAMES & SMART SUGGESTIONS ---------------- */

const EXCLUDED_SERVICE_PRODUCT_NAMES = new Set([
  "labour loading",
  "labour unloading",
  "labour extra load",
  "labour charge",
  "staff & stock charges",
  "transport charge",
]);

function normalizeProductDisplayName(raw: string): string {
  return String(raw || "").trim().replace(/\s+/g, " ");
}

function isIgnorableProductName(cleanName: string, unit?: string): boolean {
  if (unit && unit.toUpperCase() === "SERVICE") return true;
  if (cleanName.length < 2) return true;
  const lower = cleanName.toLowerCase();
  if (EXCLUDED_SERVICE_PRODUCT_NAMES.has(lower)) return true;
  if (lower.includes("labour") && (lower.includes("loading") || lower.includes("extra load"))) {
    return true;
  }
  return false;
}

function buildSavedProductId(normalizedLower: string): string {
  let hash = 2166136261;
  for (let i = 0; i < normalizedLower.length; i++) {
    hash ^= normalizedLower.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const slug = normalizedLower
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  return `prod-${slug || "item"}-${hex}`;
}

export function getSavedProducts(): SavedProductEntry[] {
  return readMemoryCollection<SavedProductEntry>(STORAGE_KEYS.SAVED_PRODUCTS, () => []);
}

export function saveSavedProducts(items: SavedProductEntry[]): void {
  persistSyncedCollection(STORAGE_KEYS.SAVED_PRODUCTS, items);
}

export interface UpsertSavedProductInput {
  name: string;
  category?: BillCategory;
  brand?: string;
  unit?: string;
  rate?: number;
  incrementUsage?: boolean;
}

function applySavedProductUpsert(
  list: SavedProductEntry[],
  input: UpsertSavedProductInput,
  nowIso: string
): { entry: SavedProductEntry | null; changed: boolean } {
  const cleanName = normalizeProductDisplayName(input.name);
  if (isIgnorableProductName(cleanName, input.unit)) {
    return { entry: null, changed: false };
  }

  const normalized = cleanName.toLowerCase();
  const cleanBrand = input.brand ? input.brand.trim() : undefined;
  const cleanUnit = input.unit && input.unit !== "UNIT" ? input.unit.trim() : undefined;
  const numericRate = Number(input.rate);
  const cleanRate = Number.isFinite(numericRate) && numericRate > 0 ? numericRate : undefined;

  const existingIdx = list.findIndex(
    (p) => (p.normalized_name || p.name.trim().toLowerCase()) === normalized
  );

  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    const nextBrand = cleanBrand || prev.brand;
    const nextUnit = cleanUnit || prev.unit || "Pcs";
    const nextRate = cleanRate ?? prev.last_rate;
    const nextCat = input.category || prev.category;
    const nextCount = input.incrementUsage ? (prev.usage_count || 1) + 1 : prev.usage_count || 1;

    const metadataChanged =
      prev.name !== cleanName ||
      prev.brand !== nextBrand ||
      prev.unit !== nextUnit ||
      prev.last_rate !== nextRate ||
      prev.category !== nextCat ||
      Boolean(input.incrementUsage);

    const updated: SavedProductEntry = {
      ...prev,
      name: cleanName,
      normalized_name: normalized,
      category: nextCat,
      brand: nextBrand,
      unit: nextUnit,
      last_rate: nextRate,
      usage_count: nextCount,
      last_used_at: metadataChanged ? nowIso : prev.last_used_at,
    };

    if (metadataChanged) {
      list.splice(existingIdx, 1);
      list.unshift(updated);
    }
    return { entry: updated, changed: metadataChanged };
  }

  const created: SavedProductEntry = {
    id: buildSavedProductId(normalized),
    name: cleanName,
    normalized_name: normalized,
    category: input.category,
    brand: cleanBrand,
    unit: cleanUnit || "Pcs",
    last_rate: cleanRate,
    usage_count: 1,
    last_used_at: nowIso,
  };
  list.unshift(created);
  return { entry: created, changed: true };
}

export function upsertSavedProduct(input: UpsertSavedProductInput): SavedProductEntry | null {
  const list = getSavedProducts();
  const { entry, changed } = applySavedProductUpsert(list, input, new Date().toISOString());
  if (changed) {
    saveSavedProducts(list);
  }
  return entry;
}

export function upsertSavedProductsBatch(
  inputs: UpsertSavedProductInput[]
): SavedProductEntry[] {
  if (!inputs || inputs.length === 0) return getSavedProducts();
  const list = getSavedProducts();
  const nowIso = new Date().toISOString();
  let anyChanged = false;
  for (const item of inputs) {
    const { changed } = applySavedProductUpsert(list, item, nowIso);
    if (changed) anyChanged = true;
  }
  if (anyChanged) {
    saveSavedProducts(list);
  }
  return list;
}

export function deleteSavedProduct(id: string): boolean {
  const list = getSavedProducts();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return false;
  saveSavedProducts(next);
  return true;
}

export function getUnifiedProductSuggestions(
  activeCategory?: BillCategory,
  overrides?: {
    savedProducts?: SavedProductEntry[];
    hardwareItems?: HardwareItem[];
    bills?: Bill[];
    purchaseBills?: PurchaseBill[];
  }
): ProductSuggestionItem[] {
  const saved = overrides?.savedProducts ?? getSavedProducts();
  const hardware = overrides?.hardwareItems ?? getHardwareItems();
  const bills = overrides?.bills ?? getBills();
  const purchaseBills = overrides?.purchaseBills ?? getPurchaseBills();

  const map = new Map<string, ProductSuggestionItem>();

  for (const p of saved) {
    const clean = normalizeProductDisplayName(p.name);
    if (isIgnorableProductName(clean, p.unit)) continue;
    const key = clean.toLowerCase();
    map.set(key, {
      name: clean,
      brand: p.brand || "",
      unit: p.unit || "Pcs",
      rate: Number(p.last_rate) || 0,
      category: p.category,
      source: "saved",
      savedId: p.id,
      usageCount: Number(p.usage_count) || 1,
      lastUsedAt: p.last_used_at,
    });
  }

  for (const h of hardware) {
    if (!h.isActive) continue;
    const clean = normalizeProductDisplayName(h.name);
    if (isIgnorableProductName(clean, h.unit)) continue;
    const key = clean.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        name: clean,
        brand: "",
        unit: h.unit || "Pcs",
        rate: Number(h.defaultRate) || 0,
        source: "catalog",
        usageCount: 0,
        lastUsedAt: h.updatedAt,
      });
    }
  }

  for (const b of bills) {
    if (b.status === "voided") continue;
    for (const it of b.items || []) {
      const itemCat = (it.item_category || b.bill_category) as BillCategory;
      if (
        (itemCat === "cement" || itemCat === "rod") &&
        activeCategory !== "cement" &&
        activeCategory !== "rod"
      ) {
        continue;
      }
      const clean = normalizeProductDisplayName(it.item_name || "");
      if (isIgnorableProductName(clean, it.unit)) continue;
      const key = clean.toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name: clean,
          brand: (it.brand || "").trim(),
          unit: it.unit && it.unit !== "UNIT" ? it.unit : "Pcs",
          rate: Number(it.unit_price) || 0,
          category: itemCat,
          source: "history",
          usageCount: 1,
          lastUsedAt: b.created_at,
        });
      } else if (existing.source === "history") {
        existing.usageCount += 1;
        if (!existing.brand && it.brand) existing.brand = it.brand.trim();
        if (existing.rate <= 0 && Number(it.unit_price) > 0) {
          existing.rate = Number(it.unit_price);
        }
      }
    }
  }

  for (const pb of purchaseBills) {
    if (pb.status === "voided") continue;
    for (const it of pb.items || []) {
      const itemCat = (it.item_category || pb.bill_category) as BillCategory;
      if (
        (itemCat === "cement" || itemCat === "rod") &&
        activeCategory !== "cement" &&
        activeCategory !== "rod"
      ) {
        continue;
      }
      const clean = normalizeProductDisplayName(it.item_name || "");
      if (isIgnorableProductName(clean, it.unit)) continue;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: clean,
          brand: (it.brand || "").trim(),
          unit: it.unit && it.unit !== "UNIT" ? it.unit : "Pcs",
          rate: 0,
          category: itemCat,
          source: "history",
          usageCount: 1,
          lastUsedAt: pb.created_at,
        });
      }
    }
  }

  const list = Array.from(map.values());
  list.sort((a, b) => {
    if (activeCategory) {
      const aCatMatch = a.category === activeCategory ? 1 : 0;
      const bCatMatch = b.category === activeCategory ? 1 : 0;
      if (aCatMatch !== bCatMatch) return bCatMatch - aCatMatch;
    }
    const sourceWeight = (s: ProductSuggestionItem["source"]) =>
      s === "saved" ? 3 : s === "catalog" ? 2 : 1;
    const swDiff = sourceWeight(b.source) - sourceWeight(a.source);
    if (swDiff !== 0) return swDiff;
    if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
    const tCmp = (b.lastUsedAt || "").localeCompare(a.lastUsedAt || "");
    if (tCmp !== 0) return tCmp;
    return a.name.localeCompare(b.name);
  });

  return list;
}

/* ---------------- PAYMENT MODES CRUD ---------------- */

const CORE_PAYMENT_MODE_ORDER = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE"] as const;

export function getPaymentModes(): PaymentModeOption[] {
  const stored = readMemoryCollection<PaymentModeOption>(STORAGE_KEYS.PAYMENT_MODES, () => [
    ...INITIAL_PAYMENT_MODES,
  ]);
  if (!stored.length) return INITIAL_PAYMENT_MODES;

  const existingCodes = new Set(stored.map((m) => (m.code || "").toUpperCase().trim()));
  const missingPresets = INITIAL_PAYMENT_MODES.filter((m) => !existingCodes.has(m.code));
  if (missingPresets.length === 0) return stored;

  const merged = [...stored, ...missingPresets].sort((a, b) => {
    const codeA = (a.code || "").toUpperCase().trim();
    const codeB = (b.code || "").toUpperCase().trim();
    const idxA = CORE_PAYMENT_MODE_ORDER.indexOf(codeA as (typeof CORE_PAYMENT_MODE_ORDER)[number]);
    const idxB = CORE_PAYMENT_MODE_ORDER.indexOf(codeB as (typeof CORE_PAYMENT_MODE_ORDER)[number]);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return 0;
  });
  writeMemoryCollectionSilent(STORAGE_KEYS.PAYMENT_MODES, merged);
  return merged;
}

export function savePaymentModes(modes: PaymentModeOption[]): void {
  persistSyncedCollection(STORAGE_KEYS.PAYMENT_MODES, modes);
}

export function addPaymentMode(
  data: { code: string; label: string },
  actor?: string
): { success: boolean; mode?: PaymentModeOption; error?: string } {
  const code = (data.code || "").trim().toUpperCase();
  const label = (data.label || "").trim();
  if (!code || !label) {
    return { success: false, error: "Payment mode code and display label are required." };
  }

  const modes = getPaymentModes();
  if (modes.some(m => m.code === code)) {
    return { success: false, error: `Payment mode code "${code}" already exists.` };
  }

  const newMode: PaymentModeOption = {
    id: `pm-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    code,
    label,
    isActive: true,
    isSystem: false,
  };

  modes.push(newMode);
  savePaymentModes(modes);

  addAuditLog({
    action: "ADD_PAYMENT_MODE",
    entity: `Payment Mode: ${code}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Configured new payment channel "${label}" [${code}].`,
  });

  return { success: true, mode: newMode };
}

export function updatePaymentMode(
  id: string,
  updates: Partial<Pick<PaymentModeOption, "label" | "isActive">>,
  actor?: string
): { success: boolean; mode?: PaymentModeOption; error?: string } {
  const modes = getPaymentModes();
  const idx = modes.findIndex(m => m.id === id);
  if (idx === -1) {
    return { success: false, error: "Payment mode not found." };
  }

  const old = modes[idx];
  const updated: PaymentModeOption = {
    ...old,
    label: updates.label ? updates.label.trim() : old.label,
    isActive: updates.isActive !== undefined ? updates.isActive : old.isActive,
  };

  modes[idx] = updated;
  savePaymentModes(modes);

  addAuditLog({
    action: "UPDATE_PAYMENT_MODE",
    entity: `Payment Mode: ${updated.code}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Updated payment channel "${updated.code}" (${updated.label}). Active: ${updated.isActive}.`,
  });

  return { success: true, mode: updated };
}

export function deletePaymentMode(
  id: string,
  actor?: string
): { success: boolean; error?: string } {
  const modes = getPaymentModes();
  const idx = modes.findIndex(m => m.id === id);
  if (idx === -1) {
    return { success: false, error: "Payment mode not found." };
  }

  const deleted = modes[idx];
  if (deleted.isSystem) {
    return { success: false, error: `System payment mode "${deleted.code}" cannot be deleted. You can deactivate it instead.` };
  }

  modes.splice(idx, 1);
  savePaymentModes(modes);

  addAuditLog({
    action: "REMOVE_PAYMENT_MODE",
    entity: `Payment Mode: ${deleted.code}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Removed custom payment channel "${deleted.code}".`,
  });

  return { success: true };
}

/* ---------------- BUSINESS BANK ACCOUNTS CRUD ---------------- */

export function getBusinessBankAccounts(): BusinessBankAccount[] {
  return readMemoryCollection<BusinessBankAccount>(STORAGE_KEYS.BANK_ACCOUNTS, () => [
    ...INITIAL_BANK_ACCOUNTS,
  ]);
}

export function saveBusinessBankAccounts(accounts: BusinessBankAccount[]): void {
  persistSyncedCollection(STORAGE_KEYS.BANK_ACCOUNTS, accounts);
}

function assertAdminOrOwner(actionName: string): string | null {
  const role = getStoredUserRole();
  if (role !== "owner" && role !== "admin") {
    return `Authorization required: Only Owner or Admin can ${actionName}.`;
  }
  return null;
}

export function addBusinessBankAccount(
  data: {
    bank_name: string;
    account_display_name: string;
    account_number_masked: string;
    account_type: BusinessBankAccount["account_type"];
    ifsc_code?: string;
  },
  actor?: string
): { success: boolean; account?: BusinessBankAccount; error?: string } {
  const authErr = assertAdminOrOwner("add business bank accounts");
  if (authErr) return { success: false, error: authErr };

  const bankName = (data.bank_name || "").trim();
  const displayName = (data.account_display_name || "").trim();
  const masked = (data.account_number_masked || "").trim();
  if (!bankName || !displayName || !masked) {
    return { success: false, error: "Bank name, account display name, and masked account number are required." };
  }

  const accounts = getBusinessBankAccounts();
  if (accounts.some((a) => a.account_display_name.toLowerCase() === displayName.toLowerCase())) {
    return { success: false, error: `A bank account named "${displayName}" already exists.` };
  }

  const cleanMasked =
    masked.length > 4 && !masked.includes("X") && !masked.includes("*")
      ? `XXXX-${masked.slice(-4)}`
      : masked;

  const newAccount: BusinessBankAccount = {
    id: `ba-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    bank_name: bankName,
    account_display_name: displayName,
    account_number_masked: cleanMasked,
    account_type: data.account_type || "current",
    ifsc_code: data.ifsc_code ? data.ifsc_code.trim().toUpperCase() : undefined,
    is_active: true,
    created_at: new Date().toISOString(),
  };

  accounts.push(newAccount);
  saveBusinessBankAccounts(accounts);

  addAuditLog({
    action: "ADD_BANK_ACCOUNT",
    entity: `Bank Account: ${newAccount.account_display_name}`,
    actor,
    notes: `Added ${newAccount.bank_name} (${newAccount.account_number_masked}, ${newAccount.account_type}).`,
  });

  return { success: true, account: newAccount };
}

export function updateBusinessBankAccount(
  id: string,
  updates: Partial<Pick<BusinessBankAccount, "bank_name" | "account_display_name" | "account_number_masked" | "account_type" | "ifsc_code" | "is_active">>,
  actor?: string
): { success: boolean; account?: BusinessBankAccount; error?: string } {
  const authErr = assertAdminOrOwner("update business bank accounts");
  if (authErr) return { success: false, error: authErr };

  const accounts = getBusinessBankAccounts();
  const idx = accounts.findIndex((a) => a.id === id);
  if (idx === -1) return { success: false, error: "Business bank account not found." };

  const old = accounts[idx];
  const updated: BusinessBankAccount = {
    ...old,
    bank_name: updates.bank_name !== undefined ? updates.bank_name.trim() : old.bank_name,
    account_display_name: updates.account_display_name !== undefined ? updates.account_display_name.trim() : old.account_display_name,
    account_number_masked: updates.account_number_masked !== undefined ? updates.account_number_masked.trim() : old.account_number_masked,
    account_type: updates.account_type !== undefined ? updates.account_type : old.account_type,
    ifsc_code: updates.ifsc_code !== undefined ? updates.ifsc_code.trim().toUpperCase() || undefined : old.ifsc_code,
    is_active: updates.is_active !== undefined ? updates.is_active : old.is_active,
    updated_at: new Date().toISOString(),
  };

  if (!updated.bank_name || !updated.account_display_name || !updated.account_number_masked) {
    return { success: false, error: "Bank name, display name, and masked number cannot be empty." };
  }

  accounts[idx] = updated;
  saveBusinessBankAccounts(accounts);

  addAuditLog({
    action: "UPDATE_BANK_ACCOUNT",
    entity: `Bank Account: ${updated.account_display_name}`,
    actor,
    notes: `Updated ${updated.bank_name} (${updated.account_number_masked}). Active: ${updated.is_active}.`,
  });

  return { success: true, account: updated };
}

/* ---------------- UPI PROVIDERS CRUD ---------------- */

export function getUpiProviders(): UpiProviderOption[] {
  const list = readMemoryCollection<UpiProviderOption>(STORAGE_KEYS.UPI_PROVIDERS, () => [
    ...INITIAL_UPI_PROVIDERS,
  ]);
  return list.length > 0 ? list : INITIAL_UPI_PROVIDERS;
}

export function saveUpiProviders(providers: UpiProviderOption[]): void {
  persistSyncedCollection(STORAGE_KEYS.UPI_PROVIDERS, providers);
}

export function addUpiProvider(
  name: string,
  actor?: string
): { success: boolean; provider?: UpiProviderOption; error?: string } {
  const authErr = assertAdminOrOwner("add UPI providers");
  if (authErr) return { success: false, error: authErr };

  const clean = (name || "").trim();
  if (!clean) return { success: false, error: "UPI provider name is required." };

  const providers = getUpiProviders();
  if (providers.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    return { success: false, error: `UPI provider "${clean}" already exists.` };
  }

  const created: UpiProviderOption = {
    id: `upi-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: clean,
    isActive: true,
    isSystem: false,
    created_at: new Date().toISOString(),
  };

  providers.push(created);
  saveUpiProviders(providers);

  addAuditLog({
    action: "ADD_UPI_PROVIDER",
    entity: `UPI Provider: ${created.name}`,
    actor,
    notes: `Added UPI provider "${created.name}".`,
  });

  return { success: true, provider: created };
}

export function updateUpiProvider(
  id: string,
  updates: Partial<Pick<UpiProviderOption, "name" | "isActive">>,
  actor?: string
): { success: boolean; provider?: UpiProviderOption; error?: string } {
  const authErr = assertAdminOrOwner("update UPI providers");
  if (authErr) return { success: false, error: authErr };

  const providers = getUpiProviders();
  const idx = providers.findIndex((p) => p.id === id);
  if (idx === -1) return { success: false, error: "UPI provider not found." };

  const old = providers[idx];
  const updated: UpiProviderOption = {
    ...old,
    name: updates.name !== undefined ? updates.name.trim() || old.name : old.name,
    isActive: updates.isActive !== undefined ? updates.isActive : old.isActive,
  };
  providers[idx] = updated;
  saveUpiProviders(providers);

  addAuditLog({
    action: "UPDATE_UPI_PROVIDER",
    entity: `UPI Provider: ${updated.name}`,
    actor,
    notes: `Updated UPI provider "${updated.name}". Active: ${updated.isActive}.`,
  });

  return { success: true, provider: updated };
}

export function deleteUpiProvider(
  id: string,
  actor?: string
): { success: boolean; error?: string } {
  const authErr = assertAdminOrOwner("remove UPI providers");
  if (authErr) return { success: false, error: authErr };

  const providers = getUpiProviders();
  const idx = providers.findIndex((p) => p.id === id);
  if (idx === -1) return { success: false, error: "UPI provider not found." };

  const target = providers[idx];
  if (target.isSystem) {
    return { success: false, error: `Default UPI provider "${target.name}" cannot be deleted. You can deactivate it instead.` };
  }

  providers.splice(idx, 1);
  saveUpiProviders(providers);

  addAuditLog({
    action: "REMOVE_UPI_PROVIDER",
    entity: `UPI Provider: ${target.name}`,
    actor,
    notes: `Removed custom UPI provider "${target.name}".`,
  });

  return { success: true };
}

/* ---------------- EXPENSE CATEGORIES CRUD ---------------- */

export function getExpenseCategories(): ExpenseCategoryOption[] {
  const list = readMemoryCollection<ExpenseCategoryOption>(STORAGE_KEYS.EXPENSE_CATEGORIES, () => [
    ...INITIAL_EXPENSE_CATEGORIES,
  ]);
  return list.length > 0 ? list : INITIAL_EXPENSE_CATEGORIES;
}

export function saveExpenseCategories(cats: ExpenseCategoryOption[]): void {
  persistSyncedCollection(STORAGE_KEYS.EXPENSE_CATEGORIES, cats);
}

export function addExpenseCategory(
  name: string,
  actor?: string
): { success: boolean; category?: ExpenseCategoryOption; error?: string } {
  const trimmed = (name || "").trim();
  if (!trimmed) {
    return { success: false, error: "Category name is required." };
  }

  const cats = getExpenseCategories();
  if (cats.some(c => c.name.toLowerCase() === trimmed.toLowerCase())) {
    return { success: false, error: `Expense category "${trimmed}" already exists.` };
  }

  const newCat: ExpenseCategoryOption = {
    id: `ec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: trimmed,
    isActive: true,
  };

  cats.push(newCat);
  saveExpenseCategories(cats);

  addAuditLog({
    action: "ADD_EXPENSE_CATEGORY",
    entity: `Category: ${trimmed}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Configured new cash outflow category "${trimmed}".`,
  });

  return { success: true, category: newCat };
}

export function updateExpenseCategory(
  id: string,
  updates: Partial<Pick<ExpenseCategoryOption, "name" | "isActive">>,
  actor?: string
): { success: boolean; category?: ExpenseCategoryOption; error?: string } {
  const cats = getExpenseCategories();
  const idx = cats.findIndex(c => c.id === id);
  if (idx === -1) {
    return { success: false, error: "Expense category not found." };
  }

  const old = cats[idx];
  const newName = updates.name ? updates.name.trim() : old.name;

  if (updates.name && newName.toLowerCase() !== old.name.toLowerCase() && cats.some(c => c.id !== id && c.name.toLowerCase() === newName.toLowerCase())) {
    return { success: false, error: `Another expense category named "${newName}" already exists.` };
  }

  const updated: ExpenseCategoryOption = {
    ...old,
    name: newName,
    isActive: updates.isActive !== undefined ? updates.isActive : old.isActive,
  };

  cats[idx] = updated;
  saveExpenseCategories(cats);

  addAuditLog({
    action: "UPDATE_EXPENSE_CATEGORY",
    entity: `Category: ${updated.name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Updated expense category "${old.name}" to "${updated.name}". Active: ${updated.isActive}.`,
  });

  return { success: true, category: updated };
}

export function deleteExpenseCategory(
  id: string,
  actor?: string
): { success: boolean; error?: string } {
  const cats = getExpenseCategories();
  const idx = cats.findIndex(c => c.id === id);
  if (idx === -1) {
    return { success: false, error: "Expense category not found." };
  }

  const deleted = cats[idx];
  cats.splice(idx, 1);
  saveExpenseCategories(cats);

  addAuditLog({
    action: "REMOVE_EXPENSE_CATEGORY",
    entity: `Category: ${deleted.name}`,
    actor: actor || "System Administrator (Admin Account)",
    notes: `Permanently removed expense category "${deleted.name}".`,
  });

  return { success: true };
}

/* ---------------- BUSINESS PROFILE CRUD ---------------- */

let businessProfileMemory: BusinessProfile | null = null;

export function getBusinessProfile(): BusinessProfile {
  const fallback: BusinessProfile = {
    name: "SHRI SAHU SONS",
    shortName: "SSS",
    tagline: "Building Materials, Cement, Steel & Electricals ERP",
    gstin: seedData.business.gstin,
    phone: seedData.business.phone,
    email: seedData.business.email,
    address: seedData.business.address,
  };

  if (!isClient() || !businessProfileMemory) return fallback;
  return businessProfileMemory;
}

export function saveBusinessProfile(
  profile: Partial<BusinessProfile>,
  actor?: string,
  options?: { skipAudit?: boolean }
): BusinessProfile {
  const current = getBusinessProfile();
  const nextName = (profile.name !== undefined ? profile.name : current.name).trim();
  const nextShortName = (
    profile.shortName !== undefined ? profile.shortName : current.shortName || "SSS"
  )
    .trim()
    .toUpperCase()
    .slice(0, 5);
  const nextTagline = (
    profile.tagline !== undefined ? profile.tagline : current.tagline || ""
  ).trim();

  const updated: BusinessProfile = {
    name: nextName || current.name,
    shortName: nextShortName || current.shortName || "SSS",
    tagline: nextTagline,
    gstin: (profile.gstin !== undefined ? profile.gstin : current.gstin).trim().toUpperCase(),
    phone: (profile.phone !== undefined ? profile.phone : current.phone).trim(),
    email: (profile.email !== undefined ? profile.email : current.email).trim(),
    address: (profile.address !== undefined ? profile.address : current.address).trim(),
    updatedAt: profile.updatedAt || new Date().toISOString(),
  };

  if (isClient()) {
    businessProfileMemory = updated;
    window.dispatchEvent(new Event("tpm_data_updated"));
  }

  if (!options?.skipAudit) {
    addAuditLog({
      action: "UPDATE_BUSINESS_PROFILE",
      entity: updated.name,
      actor: actor || "Owner / Administrator",
      notes: `Updated business profile: Phone: ${updated.phone}, Address: ${updated.address}, GSTIN: ${updated.gstin}, Email: ${updated.email}`,
    });
  }

  return updated;
}

export async function fetchAndSyncBusinessProfile(): Promise<BusinessProfile | null> {
  if (!isClient()) return null;
  try {
    const res = await fetch("/api/business", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    const remote = data?.profile as BusinessProfile | undefined;
    if (!remote?.name) return null;

    const current = getBusinessProfile();
    const changed =
      current.name !== remote.name ||
      (current.shortName || "") !== (remote.shortName || "") ||
      (current.tagline || "") !== (remote.tagline || "") ||
      current.gstin !== remote.gstin ||
      current.phone !== remote.phone ||
      current.email !== remote.email ||
      current.address !== remote.address;

    if (!changed) return current;
    return saveBusinessProfile(remote, undefined, { skipAudit: true });
  } catch {
    return null;
  }
}

export async function saveAndSyncBusinessProfile(
  profile: Partial<BusinessProfile>,
  actor?: string
): Promise<{ success: boolean; profile: BusinessProfile; error?: string }> {
  try {
    const res = await fetch("/api/business", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        profile: getBusinessProfile(),
        error: data?.error || "Unable to save company profile to Supabase.",
      };
    }

    const synced = saveBusinessProfile(data?.profile || profile, actor);
    return { success: true, profile: synced };
  } catch (err: any) {
    return {
      success: false,
      profile: getBusinessProfile(),
      error: err?.message || "Network error while saving company profile.",
    };
  }
}

/* ================================================================== */
/*  PURCHASE, SUPPLIER LEDGER & LIVE INVENTORY STOCK ENGINE           */
/* ================================================================== */

export const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: "sup-1",
    code: "SUP-0001",
    name: "L&T / ULTRATECH CEMENT DEPOT",
    phone: "+91 94370 88100",
    email: "depot.odisha@ultratech.in",
    address: "Jagatpur Industrial Estate, Cuttack, Odisha",
    gstin: "21AAACU1234A1Z1",
    supply_category: "cement",
    is_active: true,
    opening_balance: 0,
    current_balance: 0,
    total_purchases_amount: 0,
    total_paid_amount: 0,
    created_at: "2026-10-01T09:00:00.000Z",
  },
  {
    id: "sup-2",
    code: "SUP-0002",
    name: "SUPPER & DALMIA CEMENT DISTRIBUTORS",
    phone: "+91 98610 44200",
    email: "orders@dalmiadistributors.in",
    address: "Rasulgarh Industrial Area, Bhubaneswar, Odisha",
    gstin: "21AABCS5678B1Z5",
    supply_category: "cement",
    is_active: true,
    opening_balance: 0,
    current_balance: 0,
    total_purchases_amount: 0,
    total_paid_amount: 0,
    created_at: "2026-10-01T09:00:00.000Z",
  },
  {
    id: "sup-3",
    code: "SUP-0003",
    name: "ODISHA TMT STEEL & REBAR STOCKIST",
    phone: "+91 94371 55300",
    email: "sales@odishasteelyard.in",
    address: "Mancheswar Industrial Estate, Bhubaneswar, Odisha",
    gstin: "21AAACO9012C1Z9",
    supply_category: "rod",
    is_active: true,
    opening_balance: 0,
    current_balance: 0,
    total_purchases_amount: 0,
    total_paid_amount: 0,
    created_at: "2026-10-01T09:00:00.000Z",
  },
  {
    id: "sup-4",
    code: "SUP-0004",
    name: "KALINGA ELECTRICALS & HARDWARE WHOLESALE",
    phone: "+91 99370 66400",
    email: "kalingaelectricals@gmail.com",
    address: "Bapuji Nagar, Bhubaneswar, Odisha",
    gstin: "21AAACK3456D1Z2",
    supply_category: "daily",
    is_active: true,
    opening_balance: 0,
    current_balance: 0,
    total_purchases_amount: 0,
    total_paid_amount: 0,
    created_at: "2026-10-01T09:00:00.000Z",
  },
];

export function getSuppliers(): Supplier[] {
  return readMemoryCollection<Supplier>(STORAGE_KEYS.SUPPLIERS, () => [...INITIAL_SUPPLIERS]);
}

export function saveSuppliers(suppliers: Supplier[]): void {
  persistSyncedCollection(STORAGE_KEYS.SUPPLIERS, suppliers);
}

export function getPurchaseBills(): PurchaseBill[] {
  return readMemoryCollection<PurchaseBill>(STORAGE_KEYS.PURCHASE_BILLS, () => []);
}

export function savePurchaseBills(bills: PurchaseBill[]): void {
  persistSyncedCollection(STORAGE_KEYS.PURCHASE_BILLS, bills);
}

export function getSupplierPayments(): SupplierPayment[] {
  return readMemoryCollection<SupplierPayment>(STORAGE_KEYS.SUPPLIER_PAYMENTS, () => []);
}

export function saveSupplierPayments(payments: SupplierPayment[]): void {
  persistSyncedCollection(STORAGE_KEYS.SUPPLIER_PAYMENTS, payments);
}

export function getPurchaseReturns(): PurchaseReturn[] {
  return readMemoryCollection<PurchaseReturn>(STORAGE_KEYS.PURCHASE_RETURNS, () => []);
}

export function savePurchaseReturns(returns: PurchaseReturn[]): void {
  persistSyncedCollection(STORAGE_KEYS.PURCHASE_RETURNS, returns);
}

/** Reconciles all supplier balances from opening_balance + posted purchase bills - posted payments - approved purchase returns */
export function reconcileAllSuppliers(): Supplier[] {
  const suppliers = getSuppliers();
  const pBills = getPurchaseBills().filter(b => b.status === "posted");
  const sPayments = getSupplierPayments().filter(p => p.status === "posted");
  const pReturns = getPurchaseReturns().filter(r => r.status === "approved");

  let changed = false;
  const updated = suppliers.map(s => {
    const totalPurchases = pBills
      .filter(b => b.supplier_id === s.id || b.supplier_name.toUpperCase() === s.name.toUpperCase())
      .reduce((acc, b) => acc + (b.total_amount || 0), 0);
    const totalPaid = sPayments
      .filter(p => p.supplier_id === s.id || p.supplier_name.toUpperCase() === s.name.toUpperCase())
      .reduce((acc, p) => acc + getSupplierPaymentConfirmedAmount(p), 0);
    const totalReturns = pReturns
      .filter(r => r.supplier_id === s.id || r.supplier_name.toUpperCase() === s.name.toUpperCase())
      .reduce((acc, r) => acc + (r.amount || 0), 0);

    const netBal = (s.opening_balance || 0) + totalPurchases - totalPaid - totalReturns;
    if (
      Math.abs((s.total_purchases_amount || 0) - totalPurchases) > MONEY_EPSILON ||
      Math.abs((s.total_paid_amount || 0) - totalPaid) > MONEY_EPSILON ||
      Math.abs((s.current_balance || 0) - netBal) > MONEY_EPSILON
    ) {
      changed = true;
      return {
        ...s,
        total_purchases_amount: totalPurchases,
        total_paid_amount: totalPaid,
        current_balance: netBal,
      };
    }
    return s;
  });

  if (changed && isClient()) {
    writeMemoryCollectionSilent(STORAGE_KEYS.SUPPLIERS, updated);
  }
  return updated;
}

export function createSupplier(data: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  supply_category?: 'cement' | 'rod' | 'daily' | 'all';
  opening_balance?: number;
}): Supplier {
  const suppliers = getSuppliers();
  const cleanName = data.name.trim().toUpperCase();
  const existing = suppliers.find(s => s.name.toUpperCase() === cleanName);
  if (existing) return existing;

  const nextNum = suppliers.length + 1;
  const openBal = Number(data.opening_balance) || 0;

  const newSup: Supplier = {
    id: `sup-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    code: `SUP-${String(nextNum).padStart(4, "0")}`,
    name: cleanName,
    phone: data.phone?.trim() || "",
    email: data.email?.trim() || "",
    address: data.address?.trim() || "Bhubaneswar / Odisha",
    gstin: data.gstin?.trim().toUpperCase() || "",
    supply_category: data.supply_category || "all",
    is_active: true,
    opening_balance: openBal,
    current_balance: openBal,
    total_purchases_amount: 0,
    total_paid_amount: 0,
    created_at: new Date().toISOString(),
  };

  suppliers.push(newSup);
  saveSuppliers(suppliers);

  addAuditLog({
    action: "CREATE_SUPPLIER",
    entity: `${newSup.name} (${newSup.code})`,
    notes: `Created supplier account "${newSup.name}" with opening payable balance ₹${openBal.toFixed(2)}.`,
  });

  return newSup;
}

export interface PurchaseBillSettlementInfo {
  purchase_bill_id: string;
  purchase_number: string;
  bill_amount: number;
  allocated_payments: number;
  allocated_returns: number;
  total_settled: number;
  remaining_balance: number;
  payment_status: "unpaid" | "partially_paid" | "paid";
  allocations: SupplierPaymentAllocation[];
}

export function getPurchaseBillSettlementInfo(
  purchaseBillId: string,
  allPayments?: SupplierPayment[],
  allReturns?: PurchaseReturn[],
  allBills?: PurchaseBill[]
): PurchaseBillSettlementInfo {
  const bills = allBills || getPurchaseBills();
  const bill = bills.find(b => b.id === purchaseBillId);
  if (!bill) {
    return {
      purchase_bill_id: purchaseBillId,
      purchase_number: "",
      bill_amount: 0,
      allocated_payments: 0,
      allocated_returns: 0,
      total_settled: 0,
      remaining_balance: 0,
      payment_status: "unpaid",
      allocations: [],
    };
  }

  const payments = (allPayments || getSupplierPayments()).filter(p => p.status === "posted");
  const returns = (allReturns || getPurchaseReturns()).filter(r => r.status === "approved");

  const billAllocations: SupplierPaymentAllocation[] = [];
  for (const p of payments) {
    for (const alloc of p.allocations || []) {
      if (alloc.purchase_bill_id === bill.id || (alloc.purchase_number && alloc.purchase_number === bill.purchase_number)) {
        billAllocations.push({
          ...alloc,
          payment_voucher_number: alloc.payment_voucher_number || p.voucher_number,
          payment_date: alloc.payment_date || p.payment_date,
        });
      }
    }
  }

  const allocatedPayments = billAllocations.reduce((s, a) => s + (a.allocated_amount || 0), 0);
  const allocatedReturns = returns
    .filter(r => r.purchase_bill_id === bill.id || (r.purchase_number && r.purchase_number === bill.purchase_number))
    .reduce((s, r) => s + (r.amount || 0), 0);

  const billAmount = bill.total_amount || 0;
  const totalSettled = allocatedPayments + allocatedReturns;
  const remaining = Math.max(0, billAmount - totalSettled);

  let status: "unpaid" | "partially_paid" | "paid" = "unpaid";
  if (billAmount > 0 && remaining <= MONEY_EPSILON) {
    status = "paid";
  } else if (totalSettled > MONEY_EPSILON) {
    status = "partially_paid";
  }

  return {
    purchase_bill_id: bill.id,
    purchase_number: bill.purchase_number,
    bill_amount: billAmount,
    allocated_payments: allocatedPayments,
    allocated_returns: allocatedReturns,
    total_settled: totalSettled,
    remaining_balance: remaining,
    payment_status: status,
    allocations: billAllocations,
  };
}

export function createPurchaseBill(data: {
  supplier_id: string;
  supplier_name: string;
  supplier_invoice_number?: string;
  supplier_gstin?: string;
  dispatch_plant_address?: string;
  transporter_name?: string;
  challan_number?: string;
  bill_category: BillCategory;
  purchase_date: string;
  due_date?: string;
  vehicle_number?: string;
  subtotal: number;
  freight_amount?: number;
  labour_unloading_bags?: number;
  labour_unloading_rate?: number;
  labour_unloading_amount?: number;
  staff_stock_bags?: number;
  staff_stock_rate?: number;
  staff_stock_amount?: number;
  tax_type?: 'intra_state' | 'inter_state';
  gst_rate?: number;
  cgst_rate?: number;
  sgst_rate?: number;
  igst_rate?: number;
  cgst_amount?: number;
  sgst_amount?: number;
  igst_amount?: number;
  tax_amount?: number;
  total_amount: number;
  notes?: string;
  items: PurchaseBill["items"];
  cement_details?: PurchaseBill["cement_details"];
  rod_details?: PurchaseBill["rod_details"];
  daily_details?: PurchaseBill["daily_details"];
  // Optional immediate payment at bill entry
  paid_amount?: number;
  payment_mode?: PaymentMode;
  payment_reference?: string;
  payment_entries?: Omit<PaymentEntry, "id" | "receipt_id">[];
}): PurchaseBill {
  const validPurchaseDate = assertValidTransactionDate(data.purchase_date, {
    label: "Purchase Invoice Date",
  });
  const bills = getPurchaseBills();
  const nextSeq = bills.length + 1;
  const year = validPurchaseDate.slice(0, 4);
  const catPrefix = getCategoryConfig(data.bill_category).purchasePrefix || "PUR";
  const purchaseNumber = `${catPrefix}-${year}-${String(nextSeq).padStart(3, "0")}`;

  const billId = `pbill-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const subtotal = Number(data.subtotal) || 0;
  const freight = Number(data.freight_amount) || 0;

  const taxType = data.tax_type || "intra_state";
  let gstRate = Number(data.gst_rate) || 0;
  let cgstRate = 0;
  let sgstRate = 0;
  let igstRate = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;
  let totalTax = 0;

  if (taxType === "intra_state") {
    cgstRate = data.cgst_rate !== undefined ? Number(data.cgst_rate) : Number((gstRate / 2).toFixed(2));
    sgstRate = data.sgst_rate !== undefined ? Number(data.sgst_rate) : Number((gstRate / 2).toFixed(2));
    cgstAmount = data.cgst_amount !== undefined ? Number(data.cgst_amount) : Number(((subtotal * cgstRate) / 100).toFixed(2));
    sgstAmount = data.sgst_amount !== undefined ? Number(data.sgst_amount) : Number(((subtotal * sgstRate) / 100).toFixed(2));
    totalTax = Number((cgstAmount + sgstAmount).toFixed(2));
  } else {
    igstRate = data.igst_rate !== undefined ? Number(data.igst_rate) : gstRate;
    igstAmount = data.igst_amount !== undefined ? Number(data.igst_amount) : Number(((subtotal * igstRate) / 100).toFixed(2));
    totalTax = Number(igstAmount.toFixed(2));
  }

  // If explicit tax_amount was passed and higher, preserve it
  if (data.tax_amount !== undefined && totalTax === 0) {
    totalTax = Number(data.tax_amount) || 0;
  }

  const computedTotal = Number((subtotal + freight + totalTax).toFixed(2));
  const totalAmount = data.total_amount ? Number(data.total_amount) : computedTotal;
  const paidNow = Math.min(totalAmount, Math.max(0, Number(data.paid_amount) || 0));

  let initialStatus: "unpaid" | "partially_paid" | "paid" = "unpaid";
  if (totalAmount > 0 && Math.abs(paidNow - totalAmount) <= MONEY_EPSILON) {
    initialStatus = "paid";
  } else if (paidNow > MONEY_EPSILON) {
    initialStatus = "partially_paid";
  }

  const newBill: PurchaseBill = {
    id: billId,
    purchase_number: purchaseNumber,
    supplier_invoice_number: data.supplier_invoice_number?.trim() || purchaseNumber,
    bill_category: data.bill_category,
    purchase_date: validPurchaseDate,
    due_date: data.due_date || null,
    supplier_id: data.supplier_id,
    supplier_name: data.supplier_name,
    supplier_gstin: data.supplier_gstin?.trim() || "",
    dispatch_plant_address: data.dispatch_plant_address?.trim() || "",
    transporter_name: data.transporter_name?.trim() || "",
    challan_number: data.challan_number?.trim().toUpperCase() || "",
    vehicle_number: data.vehicle_number?.trim().toUpperCase() || "",
    subtotal: subtotal || totalAmount,
    freight_amount: freight,
    labour_unloading_bags: data.labour_unloading_bags !== undefined ? Number(data.labour_unloading_bags) || 0 : undefined,
    labour_unloading_rate: data.labour_unloading_rate !== undefined ? Number(data.labour_unloading_rate) || 0 : undefined,
    labour_unloading_amount: data.labour_unloading_amount !== undefined ? Number(data.labour_unloading_amount) || 0 : undefined,
    staff_stock_bags: data.staff_stock_bags !== undefined ? Number(data.staff_stock_bags) || 0 : undefined,
    staff_stock_rate: data.staff_stock_rate !== undefined ? Number(data.staff_stock_rate) || 0 : undefined,
    staff_stock_amount: data.staff_stock_amount !== undefined ? Number(data.staff_stock_amount) || 0 : undefined,
    tax_type: taxType,
    gst_rate: gstRate,
    cgst_rate: cgstRate,
    sgst_rate: sgstRate,
    igst_rate: igstRate,
    cgst_amount: cgstAmount,
    sgst_amount: sgstAmount,
    igst_amount: igstAmount,
    tax_amount: totalTax,
    total_amount: totalAmount,
    payment_status: initialStatus,
    status: "posted",
    notes: data.notes?.trim() || "",
    items: (data.items || []).map(it => ({ ...it, bill_id: billId })),
    cement_details: data.cement_details,
    rod_details: data.rod_details,
    daily_details: data.daily_details,
    created_at: new Date().toISOString(),
  };

  bills.unshift(newBill);
  savePurchaseBills(bills);

  const gstNote =
    taxType === "intra_state" && totalTax > 0
      ? ` (Taxable: ₹${subtotal.toFixed(2)}, CGST ${cgstRate}%: ₹${cgstAmount.toFixed(2)}, SGST ${sgstRate}%: ₹${sgstAmount.toFixed(2)})`
      : totalTax > 0
      ? ` (Taxable: ₹${subtotal.toFixed(2)}, IGST ${igstRate}%: ₹${igstAmount.toFixed(2)})`
      : "";

  addAuditLog({
    action: "CREATE_PURCHASE_BILL",
    entity: `Purchase #${purchaseNumber} (${data.supplier_name})`,
    notes: `Recorded ${data.bill_category.toUpperCase()} purchase bill #${purchaseNumber} from ${data.supplier_name} for ₹${totalAmount.toFixed(2)}${gstNote}.`,
  });

  // If paid immediately (full or partial), record supplier payment and link allocation
  if (paidNow > MONEY_EPSILON) {
    const supPay = recordSupplierPayment({
      supplier_id: data.supplier_id,
      supplier_name: data.supplier_name,
      payment_date: validPurchaseDate,
      amount: paidNow,
      payment_mode: data.payment_mode || "CASH",
      reference_number: data.payment_reference || `Settled with ${purchaseNumber}`,
      notes: `Immediate payment against Purchase Bill #${purchaseNumber}`,
      direct_bill_id: billId,
      entries: data.payment_entries,
    });
    const postPayInfo = getPurchaseBillSettlementInfo(billId);
    if (postPayInfo.payment_status !== newBill.payment_status) {
      newBill.payment_status = postPayInfo.payment_status;
      const latestBills = getPurchaseBills();
      const idx = latestBills.findIndex((b) => b.id === billId);
      if (idx >= 0) {
        latestBills[idx].payment_status = postPayInfo.payment_status;
        savePurchaseBills(latestBills);
      }
    }
    void supPay;
  } else {
    reconcileAllSuppliers();
  }

  return newBill;
}

function getConfirmedCashAmountFromSupplierEntries(
  entries: PaymentEntry[] | undefined,
  fallbackMode: PaymentMode,
  fallbackAmount: number
): number {
  if (Array.isArray(entries) && entries.length > 0) {
    return Math.round(
      entries
        .filter((e) => (e.payment_mode || "").toUpperCase().trim() === "CASH" && isPaymentEntryConfirmed(e))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0) * 100
    ) / 100;
  }
  return (fallbackMode || "").toUpperCase().trim() === "CASH" ? fallbackAmount : 0;
}

function syncSupplierCashOutflow(params: {
  payId: string;
  voucherNo: string;
  supplierName: string;
  payDate: string;
  cashAmount: number;
  notes?: string;
}): void {
  const txId = `cash-spay-${params.payId}`;
  const cashTxs = getCashTransactions();
  const idx = cashTxs.findIndex((t) => t.id === txId);
  if (params.cashAmount > MONEY_EPSILON) {
    const entry: CashTransaction = {
      id: txId,
      transaction_type: "cash_given",
      transaction_date: params.payDate,
      recipient_name: params.supplierName,
      category: "Supplier Payment",
      amount: params.cashAmount,
      payment_mode: "CASH",
      reference_number: params.voucherNo,
      notes: `Supplier Cash Payment (${params.voucherNo})${params.notes ? ` - ${params.notes}` : ""}`,
      is_categorized: true,
      is_verified: true,
      is_imported: false,
      created_at: idx >= 0 ? cashTxs[idx].created_at : new Date().toISOString(),
    };
    if (idx >= 0) {
      cashTxs[idx] = entry;
    } else {
      cashTxs.unshift(entry);
    }
    saveCashTransactions(cashTxs);
  } else if (idx >= 0) {
    cashTxs.splice(idx, 1);
    saveCashTransactions(cashTxs);
  }
}

export function recordSupplierPayment(data: {
  supplier_id: string;
  supplier_name: string;
  payment_date: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number?: string;
  notes?: string;
  direct_bill_id?: string;
  entries?: Omit<PaymentEntry, "id" | "receipt_id">[];
}): SupplierPayment {
  const validPayDate = assertValidTransactionDate(data.payment_date, {
    label: "Supplier Payment Date",
  });
  const payments = getSupplierPayments();
  const nextSeq = payments.length + 1;
  const year = validPayDate.slice(0, 4);
  const voucherNo = `SPAY-${year}-${String(nextSeq).padStart(3, "0")}`;
  const payId = `spay-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const payAmount = Math.round((Number(data.amount) || 0) * 100) / 100;

  let normalizedEntries: PaymentEntry[] | undefined;
  if (Array.isArray(data.entries) && data.entries.length > 0) {
    normalizedEntries = data.entries.map((raw, idx) =>
      sanitizePaymentEntryInput(raw, idx, payId, validPayDate)
    );
    const entriesSum = Math.round(normalizedEntries.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const expectedTotal = Math.round((payAmount || entriesSum) * 100) / 100;
    if (Math.abs(entriesSum - expectedTotal) > MONEY_EPSILON) {
      throw new Error(
        `Total of payment entries (₹${entriesSum.toFixed(2)}) does not match voucher amount (₹${expectedTotal.toFixed(2)}).`
      );
    }
  }

  const confirmedAmt = normalizedEntries
    ? Math.round(normalizedEntries.reduce((s, e) => (isPaymentEntryConfirmed(e) ? s + e.amount : s), 0) * 100) / 100
    : payAmount;
  const pendingAmt = normalizedEntries
    ? Math.round(normalizedEntries.reduce((s, e) => (isPaymentEntryPending(e) ? s + e.amount : s), 0) * 100) / 100
    : 0;

  const allocations: SupplierPaymentAllocation[] = [];
  let allocatedTotal = 0;

  const pBills = getPurchaseBills();
  const pReturns = getPurchaseReturns();

  if (data.direct_bill_id && confirmedAmt > MONEY_EPSILON) {
    const targetBill = pBills.find(b => b.id === data.direct_bill_id);
    if (targetBill) {
      const settlement = getPurchaseBillSettlementInfo(targetBill.id, payments, pReturns, pBills);
      const allocAmt = Math.min(confirmedAmt, settlement.remaining_balance);
      if (allocAmt > MONEY_EPSILON) {
        allocations.push({
          id: `spalloc-${Date.now()}-1`,
          supplier_payment_id: payId,
          payment_voucher_number: voucherNo,
          payment_date: validPayDate,
          purchase_bill_id: targetBill.id,
          purchase_number: targetBill.purchase_number,
          supplier_invoice_number: targetBill.supplier_invoice_number,
          purchase_date: targetBill.purchase_date,
          allocated_amount: allocAmt,
          notes: data.notes || "Direct settlement at purchase entry",
          created_at: new Date().toISOString(),
        });
        allocatedTotal = allocAmt;
      }
    }
  }

  const unallocated = Math.max(0, Math.round((confirmedAmt - allocatedTotal) * 100) / 100);
  const allocationStatus: SupplierPayment["allocation_status"] =
    confirmedAmt <= MONEY_EPSILON && pendingAmt > MONEY_EPSILON
      ? "pending_confirmation"
      : unallocated <= MONEY_EPSILON && confirmedAmt > MONEY_EPSILON
      ? "fully_allocated"
      : allocatedTotal > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";

  const primaryMode =
    normalizedEntries && normalizedEntries.length > 0
      ? normalizedEntries[0].payment_mode
      : data.payment_mode;
  const derivedRef =
    data.reference_number?.trim() ||
    normalizedEntries?.map((e) => e.transaction_reference || e.cheque_number).filter(Boolean).join(", ") ||
    "";

  const newPay: SupplierPayment = {
    id: payId,
    voucher_number: voucherNo,
    payment_date: validPayDate,
    supplier_id: data.supplier_id,
    supplier_name: data.supplier_name,
    amount: payAmount,
    payment_mode: primaryMode,
    reference_number: derivedRef,
    notes: data.notes?.trim() || "",
    unallocated_amount: unallocated,
    status: "posted",
    confirmed_amount: confirmedAmt,
    pending_amount: pendingAmt,
    allocation_status: allocationStatus,
    entries: normalizedEntries,
    allocations,
    created_at: new Date().toISOString(),
  };

  payments.unshift(newPay);
  saveSupplierPayments(payments);

  // Sync purchase bill status if allocated
  if (allocations.length > 0) {
    const updatedBills = pBills.map(b => {
      if (allocations.some(a => a.purchase_bill_id === b.id)) {
        const info = getPurchaseBillSettlementInfo(b.id, payments, pReturns, pBills);
        return { ...b, payment_status: info.payment_status };
      }
      return b;
    });
    savePurchaseBills(updatedBills);
  }

  // Sync Cash Outflows ONLY for confirmed Cash portion
  const confirmedCash = getConfirmedCashAmountFromSupplierEntries(normalizedEntries, primaryMode, payAmount);
  syncSupplierCashOutflow({
    payId,
    voucherNo,
    supplierName: data.supplier_name,
    payDate: validPayDate,
    cashAmount: confirmedCash,
    notes: data.notes?.trim(),
  });

  reconcileAllSuppliers();

  const modeSummary = normalizedEntries
    ? normalizedEntries.map((e) => `${e.payment_mode} ₹${e.amount}`).join(" + ")
    : `${primaryMode} ₹${payAmount}`;
  addAuditLog({
    action: "SUPPLIER_PAYMENT",
    entity: `Voucher #${voucherNo} (${data.supplier_name})`,
    notes: `Paid ₹${payAmount.toFixed(2)} to supplier ${data.supplier_name} [${modeSummary}]. Confirmed: ₹${confirmedAmt}, Pending: ₹${pendingAmt}.`,
  });

  return newPay;
}

export function updateSupplierPayment(
  paymentId: string,
  data: {
    supplier_id: string;
    supplier_name: string;
    payment_date: string;
    amount: number;
    payment_mode: PaymentMode;
    reference_number?: string;
    notes?: string;
    entries: Omit<PaymentEntry, "id" | "receipt_id">[];
  },
  actor?: string
): { success: boolean; payment?: SupplierPayment; error?: string } {
  const payments = getSupplierPayments();
  const pIdx = payments.findIndex((p) => p.id === paymentId);
  if (pIdx === -1) return { success: false, error: "Supplier payment voucher not found." };

  const existing = payments[pIdx];
  if (existing.status !== "posted") {
    return { success: false, error: "Cannot edit a voided supplier payment voucher." };
  }

  const dateCheck = validateTransactionDate(data.payment_date, { label: "Supplier Payment Date" });
  if (!dateCheck.ok) return { success: false, error: dateCheck.error };

  const allocatedTotal = (existing.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
  const sameSupplier =
    existing.supplier_id === data.supplier_id ||
    existing.supplier_name.trim().toUpperCase() === data.supplier_name.trim().toUpperCase();
  if (!sameSupplier && allocatedTotal > MONEY_EPSILON) {
    return {
      success: false,
      error: `Cannot change supplier because ₹${allocatedTotal.toFixed(2)} is already allocated to purchase bills. Reverse allocations first.`,
    };
  }

  if (!Array.isArray(data.entries) || data.entries.length === 0) {
    return { success: false, error: "At least one payment entry is required." };
  }

  let normalizedEntries: PaymentEntry[];
  try {
    normalizedEntries = data.entries.map((raw, idx) =>
      sanitizePaymentEntryInput(raw, idx, existing.id, dateCheck.ymd)
    );
  } catch (err: any) {
    return { success: false, error: err?.message || "Invalid payment entry values." };
  }

  const entriesSum = Math.round(normalizedEntries.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const expectedTotal = Math.round((Number(data.amount) || 0) * 100) / 100;
  if (expectedTotal <= 0 || Math.abs(entriesSum - expectedTotal) > MONEY_EPSILON) {
    return {
      success: false,
      error: `Total of payment entries (₹${entriesSum.toFixed(2)}) must equal voucher amount (₹${expectedTotal.toFixed(2)}).`,
    };
  }

  const newConfirmed = Math.round(
    normalizedEntries.reduce((s, e) => (isPaymentEntryConfirmed(e) ? s + e.amount : s), 0) * 100
  ) / 100;
  const newPending = Math.round(
    normalizedEntries.reduce((s, e) => (isPaymentEntryPending(e) ? s + e.amount : s), 0) * 100
  ) / 100;

  if (newConfirmed + MONEY_EPSILON < allocatedTotal) {
    return {
      success: false,
      error: `Confirmed payment amount (₹${newConfirmed.toFixed(2)}) cannot be less than ₹${allocatedTotal.toFixed(2)} already allocated to purchase bills.`,
    };
  }

  const newUnallocated = Math.max(0, Math.round((newConfirmed - allocatedTotal) * 100) / 100);
  const allocationStatus: SupplierPayment["allocation_status"] =
    newConfirmed <= MONEY_EPSILON && newPending > MONEY_EPSILON
      ? "pending_confirmation"
      : newUnallocated <= MONEY_EPSILON && newConfirmed > MONEY_EPSILON
      ? "fully_allocated"
      : allocatedTotal > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";

  const derivedRef =
    data.reference_number?.trim() ||
    normalizedEntries.map((e) => e.transaction_reference || e.cheque_number).filter(Boolean).join(", ") ||
    "";

  const updated: SupplierPayment = {
    ...existing,
    supplier_id: data.supplier_id,
    supplier_name: data.supplier_name,
    payment_date: dateCheck.ymd,
    amount: expectedTotal,
    payment_mode: normalizedEntries[0].payment_mode,
    reference_number: derivedRef,
    notes: data.notes?.trim() || "",
    confirmed_amount: newConfirmed,
    pending_amount: newPending,
    unallocated_amount: newUnallocated,
    allocation_status: allocationStatus,
    entries: normalizedEntries,
    allocations: (existing.allocations || []).map((a) => ({ ...a, payment_date: dateCheck.ymd })),
  };

  payments[pIdx] = updated;
  saveSupplierPayments(payments);

  const confirmedCash = getConfirmedCashAmountFromSupplierEntries(
    normalizedEntries,
    normalizedEntries[0].payment_mode,
    expectedTotal
  );
  syncSupplierCashOutflow({
    payId: existing.id,
    voucherNo: existing.voucher_number,
    supplierName: data.supplier_name,
    payDate: dateCheck.ymd,
    cashAmount: confirmedCash,
    notes: data.notes?.trim(),
  });

  reconcileAllSuppliers();

  addAuditLog({
    action: "UPDATE_SUPPLIER_PAYMENT",
    entity: `Voucher #${existing.voucher_number} (${data.supplier_name})`,
    actor,
    notes: `Updated supplier payment #${existing.voucher_number} to ₹${expectedTotal.toFixed(2)} [${normalizedEntries.map((e) => `${e.payment_mode} ₹${e.amount}`).join(" + ")}]. Confirmed: ₹${newConfirmed.toFixed(2)}.`,
  });

  return { success: true, payment: updated };
}

export function updateSupplierPaymentEntryStatus(params: {
  paymentId: string;
  entryId: string;
  payment_status?: PaymentEntryStatus;
  cheque_status?: ChequeStatus;
  deposit_date?: string;
  cleared_at?: string;
  notes?: string;
  actor?: string;
}): { success: boolean; payment?: SupplierPayment; error?: string } {
  const role = getStoredUserRole();
  if (role !== "owner" && role !== "manager" && role !== "admin") {
    return {
      success: false,
      error: "Authorization required: Only Owner, Manager or Admin can update cheque or payment verification status.",
    };
  }

  const payments = getSupplierPayments();
  const pIdx = payments.findIndex((p) => p.id === params.paymentId);
  if (pIdx === -1) return { success: false, error: "Supplier payment voucher not found." };

  const existing = payments[pIdx];
  if (existing.status !== "posted") {
    return { success: false, error: "Cannot update entries on a voided supplier payment." };
  }

  const oldConfirmed = getSupplierPaymentConfirmedAmount(existing);
  const currentEntries = getNormalizedSupplierPaymentEntries(existing).map((e) => ({ ...e }));
  const eIdx = currentEntries.findIndex((e) => e.id === params.entryId);
  if (eIdx === -1) return { success: false, error: "Payment entry line not found." };

  const target = { ...currentEntries[eIdx] };
  const isCheque = (target.payment_mode || "").toUpperCase().trim() === "CHEQUE";

  if (isCheque && params.cheque_status) {
    target.cheque_status = params.cheque_status;
    target.payment_status =
      params.cheque_status === "cleared" ? "confirmed" : params.cheque_status === "bounced" ? "failed" : "pending";
    if (params.deposit_date) target.deposit_date = params.deposit_date;
    if (params.cheque_status === "cleared") {
      target.cleared_at = params.cleared_at || new Date().toISOString().slice(0, 10);
    } else {
      target.cleared_at = undefined;
    }
  } else if (params.payment_status) {
    target.payment_status = params.payment_status;
    if (isCheque) {
      target.cheque_status =
        params.payment_status === "confirmed" ? "cleared" : params.payment_status === "failed" ? "bounced" : "deposited";
    }
  }

  if (params.notes !== undefined) {
    target.notes = params.notes.trim() || undefined;
  }

  currentEntries[eIdx] = target;
  const updatedDraft: SupplierPayment = { ...existing, entries: currentEntries };

  const newConfirmed = getSupplierPaymentConfirmedAmount(updatedDraft);
  const newPending = getSupplierPaymentPendingAmount(updatedDraft);
  const currentAllocated = (existing.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);

  if (newConfirmed + MONEY_EPSILON < currentAllocated) {
    return {
      success: false,
      error: `Cannot reduce confirmed amount below ₹${currentAllocated.toFixed(2)} because it is already allocated to purchase bills.`,
    };
  }

  const newUnallocated = Math.max(0, Math.round((newConfirmed - currentAllocated) * 100) / 100);
  updatedDraft.confirmed_amount = newConfirmed;
  updatedDraft.pending_amount = newPending;
  updatedDraft.unallocated_amount = newUnallocated;
  updatedDraft.allocation_status =
    newConfirmed <= MONEY_EPSILON && newPending > MONEY_EPSILON
      ? "pending_confirmation"
      : newUnallocated <= MONEY_EPSILON && newConfirmed > MONEY_EPSILON
      ? "fully_allocated"
      : currentAllocated > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";

  payments[pIdx] = updatedDraft;
  saveSupplierPayments(payments);

  const confirmedCash = getConfirmedCashAmountFromSupplierEntries(
    currentEntries,
    updatedDraft.payment_mode,
    updatedDraft.amount
  );
  syncSupplierCashOutflow({
    payId: existing.id,
    voucherNo: existing.voucher_number,
    supplierName: existing.supplier_name,
    payDate: existing.payment_date,
    cashAmount: confirmedCash,
    notes: existing.notes,
  });

  reconcileAllSuppliers();

  const delta = Math.round((newConfirmed - oldConfirmed) * 100) / 100;
  addAuditLog({
    action: "UPDATE_SUPPLIER_PAYMENT_ENTRY_STATUS",
    entity: `Voucher #${existing.voucher_number} (${existing.supplier_name})`,
    actor: params.actor,
    notes: `${target.payment_mode} entry ₹${target.amount} status set to "${target.cheque_status || target.payment_status}". Confirmed delta: ${delta >= 0 ? "+" : ""}₹${delta.toFixed(2)}.`,
  });

  return { success: true, payment: updatedDraft };
}

export function getSupplierUnallocatedPayments(supplierId: string): SupplierPayment[] {
  const suppliers = getSuppliers();
  const sup = suppliers.find(s => s.id === supplierId);
  const payments = getSupplierPayments().filter(p => p.status === "posted");

  return payments
    .filter(p => p.supplier_id === supplierId || (sup && p.supplier_name.toUpperCase() === sup.name.toUpperCase()))
    .map(p => {
      const confirmed = getSupplierPaymentConfirmedAmount(p);
      const allocatedSum = (p.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
      const unallocated = Math.max(0, Math.round((confirmed - allocatedSum) * 100) / 100);
      return { ...p, unallocated_amount: unallocated };
    })
    .filter(p => p.unallocated_amount > MONEY_EPSILON);
}

export function getSupplierOutstandingBills(
  supplierId: string
): Array<PurchaseBill & { settlement: PurchaseBillSettlementInfo }> {
  const suppliers = getSuppliers();
  const sup = suppliers.find(s => s.id === supplierId);
  const bills = getPurchaseBills().filter(b => b.status === "posted");
  const payments = getSupplierPayments().filter(p => p.status === "posted");
  const returns = getPurchaseReturns().filter(r => r.status === "approved");

  return bills
    .filter(b => b.supplier_id === supplierId || (sup && b.supplier_name.toUpperCase() === sup.name.toUpperCase()))
    .map(b => {
      const settlement = getPurchaseBillSettlementInfo(b.id, payments, returns, bills);
      return {
        ...b,
        payment_status: settlement.payment_status,
        settlement,
      };
    })
    .filter(b => b.settlement.remaining_balance > MONEY_EPSILON)
    .sort((a, b) => (a.purchase_date || "").localeCompare(b.purchase_date || ""));
}

export function allocateSupplierPaymentToBills(params: {
  supplier_payment_id: string;
  allocations: { purchase_bill_id: string; amount: number }[];
  notes?: string;
  actor_role?: UserRole;
}): {
  success: boolean;
  error?: string;
  payment?: SupplierPayment;
  allocated_total?: number;
} {
  const role = params.actor_role || getStoredUserRole();
  if (role !== "owner" && role !== "manager" && role !== "admin") {
    return {
      success: false,
      error: "Unauthorized: Only Owner, Manager, or Admin can allocate supplier payments.",
    };
  }

  const payments = getSupplierPayments();
  const payIdx = payments.findIndex(p => p.id === params.supplier_payment_id);
  if (payIdx === -1) {
    return { success: false, error: "Supplier payment voucher not found." };
  }
  const payment = payments[payIdx];

  const confirmedAmt = getSupplierPaymentConfirmedAmount(payment);
  const existingAllocSum = (payment.allocations || []).reduce((s, a) => s + (a.allocated_amount || 0), 0);
  const availableCredit = Math.max(0, Math.round((confirmedAmt - existingAllocSum) * 100) / 100);

  const requestedAllocations = (params.allocations || []).filter(a => a.amount > MONEY_EPSILON);
  if (requestedAllocations.length === 0) {
    return { success: false, error: "Please enter an allocation amount for at least one purchase bill." };
  }

  const requestedTotal = requestedAllocations.reduce((s, a) => s + a.amount, 0);
  if (requestedTotal - availableCredit > MONEY_EPSILON) {
    return {
      success: false,
      error: `Allocation total (₹${requestedTotal.toFixed(2)}) exceeds available payment credit (₹${availableCredit.toFixed(2)}).`,
    };
  }

  const bills = getPurchaseBills();
  const returns = getPurchaseReturns().filter(r => r.status === "approved");
  const newAllocations: SupplierPaymentAllocation[] = [];

  for (const req of requestedAllocations) {
    const bill = bills.find(b => b.id === req.purchase_bill_id);
    if (!bill) {
      return { success: false, error: `Purchase bill ${req.purchase_bill_id} not found.` };
    }
    const settlement = getPurchaseBillSettlementInfo(bill.id, payments, returns, bills);
    if (req.amount - settlement.remaining_balance > MONEY_EPSILON) {
      return {
        success: false,
        error: `Allocation of ₹${req.amount.toFixed(2)} for Bill #${bill.purchase_number} exceeds remaining balance (₹${settlement.remaining_balance.toFixed(2)}).`,
      };
    }

    newAllocations.push({
      id: `spalloc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      supplier_payment_id: payment.id,
      payment_voucher_number: payment.voucher_number,
      payment_date: payment.payment_date,
      purchase_bill_id: bill.id,
      purchase_number: bill.purchase_number,
      supplier_invoice_number: bill.supplier_invoice_number,
      purchase_date: bill.purchase_date,
      allocated_amount: Number(req.amount.toFixed(2)),
      allocated_by: role,
      notes: params.notes || `Allocated from Voucher #${payment.voucher_number}`,
      created_at: new Date().toISOString(),
    });
  }

  payment.allocations = [...(payment.allocations || []), ...newAllocations];
  const updatedAllocSum = payment.allocations.reduce((s, a) => s + (a.allocated_amount || 0), 0);
  const confirmedTotal = getSupplierPaymentConfirmedAmount(payment);
  payment.unallocated_amount = Math.max(0, Number((confirmedTotal - updatedAllocSum).toFixed(2)));
  payment.allocation_status =
    payment.unallocated_amount <= MONEY_EPSILON && confirmedTotal > MONEY_EPSILON
      ? "fully_allocated"
      : updatedAllocSum > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";
  payments[payIdx] = payment;
  saveSupplierPayments(payments);

  for (const alloc of newAllocations) {
    const bIdx = bills.findIndex(b => b.id === alloc.purchase_bill_id);
    if (bIdx >= 0) {
      const updatedSettlement = getPurchaseBillSettlementInfo(alloc.purchase_bill_id, payments, returns, bills);
      bills[bIdx].payment_status = updatedSettlement.payment_status;
    }
  }
  savePurchaseBills(bills);
  reconcileAllSuppliers();

  const billSummary = newAllocations.map(a => `#${a.purchase_number} (₹${a.allocated_amount.toFixed(2)})`).join(", ");
  addAuditLog({
    action: "SUPPLIER_PAYMENT_ALLOCATION",
    entity: `Voucher ${payment.voucher_number} (${payment.supplier_name})`,
    notes: `Allocated ₹${requestedTotal.toFixed(2)} from Supplier Voucher #${payment.voucher_number} across: ${billSummary}.`,
  });

  return {
    success: true,
    payment,
    allocated_total: requestedTotal,
  };
}

export function reverseSupplierPaymentAllocation(params: {
  supplier_payment_id: string;
  allocation_id: string;
  reason?: string;
  actor_role?: UserRole;
}): {
  success: boolean;
  error?: string;
} {
  const role = params.actor_role || getStoredUserRole();
  if (role !== "owner" && role !== "manager" && role !== "admin") {
    return {
      success: false,
      error: "Unauthorized: Only Owner, Manager, or Admin can reverse supplier payment allocations.",
    };
  }

  const payments = getSupplierPayments();
  const payIdx = payments.findIndex(p => p.id === params.supplier_payment_id);
  if (payIdx === -1) return { success: false, error: "Supplier payment voucher not found." };

  const payment = payments[payIdx];
  const allocIdx = (payment.allocations || []).findIndex(a => a.id === params.allocation_id);
  if (allocIdx === -1) return { success: false, error: "Allocation record not found." };

  const removed = payment.allocations[allocIdx];
  payment.allocations.splice(allocIdx, 1);
  const totalAllocNow = payment.allocations.reduce((s, a) => s + (a.allocated_amount || 0), 0);
  const confirmedTotal = getSupplierPaymentConfirmedAmount(payment);
  payment.unallocated_amount = Math.max(0, Number((confirmedTotal - totalAllocNow).toFixed(2)));
  payment.allocation_status =
    payment.unallocated_amount <= MONEY_EPSILON && confirmedTotal > MONEY_EPSILON
      ? "fully_allocated"
      : totalAllocNow > MONEY_EPSILON
      ? "partially_allocated"
      : "unallocated";
  payments[payIdx] = payment;
  saveSupplierPayments(payments);

  const bills = getPurchaseBills();
  const returns = getPurchaseReturns().filter(r => r.status === "approved");
  const bIdx = bills.findIndex(b => b.id === removed.purchase_bill_id);
  if (bIdx >= 0) {
    const info = getPurchaseBillSettlementInfo(removed.purchase_bill_id, payments, returns, bills);
    bills[bIdx].payment_status = info.payment_status;
    savePurchaseBills(bills);
  }
  reconcileAllSuppliers();

  addAuditLog({
    action: "SUPPLIER_ALLOCATION_REVERSAL",
    entity: `Voucher ${payment.voucher_number} ➔ Purchase #${removed.purchase_number}`,
    notes: `Reversed allocation of ₹${removed.allocated_amount.toFixed(2)} from Voucher #${payment.voucher_number} to Purchase Bill #${removed.purchase_number}.${params.reason ? ` Reason: ${params.reason}` : ""}`,
  });

  return { success: true };
}

export function createPurchaseReturn(data: {
  supplier_id: string;
  supplier_name: string;
  purchase_bill_id?: string;
  purchase_number?: string;
  return_date: string;
  item_type: "CEMENT" | "ROD" | "ELECTRIC";
  brand_or_size?: string;
  qty?: number;
  amount: number;
  reason?: string;
}): PurchaseReturn {
  const validReturnDate = assertValidTransactionDate(data.return_date, {
    label: "Purchase Return Date",
  });
  const returns = getPurchaseReturns();
  const nextSeq = returns.length + 1;
  const year = validReturnDate.slice(0, 4);
  const dnNumber = `DN-${year}-${String(nextSeq).padStart(3, "0")}`;

  const newRet: PurchaseReturn = {
    id: `pret-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    debit_note_number: dnNumber,
    purchase_bill_id: data.purchase_bill_id,
    purchase_number: data.purchase_number,
    supplier_id: data.supplier_id,
    supplier_name: data.supplier_name,
    return_date: validReturnDate,
    item_type: data.item_type,
    brand_or_size: data.brand_or_size?.trim() || "",
    qty: Number(data.qty) || 0,
    amount: Number(data.amount) || 0,
    reason: data.reason?.trim() || "Damaged / Excess stock returned to supplier",
    status: "approved",
    created_at: new Date().toISOString(),
  };

  returns.unshift(newRet);
  savePurchaseReturns(returns);
  reconcileAllSuppliers();

  addAuditLog({
    action: "PURCHASE_RETURN",
    entity: `Debit Note #${dnNumber} (${data.supplier_name})`,
    notes: `Issued Debit Note #${dnNumber} to ${data.supplier_name} for ₹${newRet.amount.toFixed(2)} (${data.item_type}${data.brand_or_size ? ` - ${data.brand_or_size}` : ""}).`,
  });

  return newRet;
}

export interface PurchaseSummaryMetrics {
  gross_purchases: number;
  purchase_returns: number;
  net_purchases: number;
  cement_purchases: number;
  cement_bags_purchased: number;
  rod_purchases: number;
  rod_kg_purchased: number;
  daily_purchases: number;
  category_totals: Record<BillCategory, number>;
  supplier_payments_total: number;
  total_supplier_payable: number;
  unpaid_purchase_bills_count: number;
  partially_paid_purchase_bills_count: number;
  unallocated_supplier_advances: number;
}

export function calculatePurchaseMetrics(range?: DateRange): PurchaseSummaryMetrics {
  const allBills = getPurchaseBills().filter(b => b.status === "posted");
  const allReturns = getPurchaseReturns().filter(r => r.status === "approved");
  const allPayments = getSupplierPayments().filter(p => p.status === "posted");
  const suppliers = reconcileAllSuppliers();

  const billsInPeriod = range
    ? allBills.filter(b => isDateInRange(b.purchase_date, range))
    : allBills;
  const returnsInPeriod = range
    ? allReturns.filter(r => isDateInRange(r.return_date, range))
    : allReturns;
  const paymentsInPeriod = range
    ? allPayments.filter(p => isDateInRange(p.payment_date, range))
    : allPayments;

  const categoryTotals: Record<BillCategory, number> = {
    mix: 0,
    cement: 0,
    rod: 0,
    daily: 0,
    plumbing: 0,
    hardware: 0,
    paints: 0,
    machinery: 0,
    ceramic: 0,
  };
  for (const b of billsInPeriod) {
    const cat = b.bill_category;
    if (cat && cat in categoryTotals) {
      categoryTotals[cat] += b.total_amount || 0;
    }
  }

  const cementBills = billsInPeriod.filter(b => b.bill_category === "cement");
  const rodBills = billsInPeriod.filter(b => b.bill_category === "rod");
  const dailyBills = billsInPeriod.filter(b => b.bill_category === "daily");

  const cementPurchases = cementBills.reduce((s, b) => s + (b.total_amount || 0), 0);
  const cementBags = cementBills.reduce((s, b) => s + (b.cement_details?.qty_bags || 0), 0);
  const rodPurchases = rodBills.reduce((s, b) => s + (b.total_amount || 0), 0);
  const rodKg = rodBills.reduce((s, b) => s + (b.rod_details?.qty_kg || 0), 0);
  const dailyPurchases = dailyBills.reduce((s, b) => s + (b.total_amount || 0), 0);

  const grossPurchases = billsInPeriod.reduce((s, b) => s + (b.total_amount || 0), 0);
  const purchaseReturns = returnsInPeriod.reduce((s, r) => s + (r.amount || 0), 0);
  const netPurchases = grossPurchases - purchaseReturns;
  const supplierPaymentsTotal = paymentsInPeriod.reduce((s, p) => s + (p.amount || 0), 0);

  let unpaidCount = 0;
  let partialCount = 0;
  for (const b of allBills) {
    const info = getPurchaseBillSettlementInfo(b.id, allPayments, allReturns, allBills);
    if (info.payment_status === "unpaid") unpaidCount++;
    else if (info.payment_status === "partially_paid") partialCount++;
  }

  const totalSupplierPayable = suppliers.reduce((s, sup) => s + Math.max(0, sup.current_balance || 0), 0);
  const unallocatedAdvances = allPayments.reduce((s, p) => s + (p.unallocated_amount || 0), 0);

  return {
    gross_purchases: grossPurchases,
    purchase_returns: purchaseReturns,
    net_purchases: netPurchases,
    cement_purchases: cementPurchases,
    cement_bags_purchased: cementBags,
    rod_purchases: rodPurchases,
    rod_kg_purchased: rodKg,
    daily_purchases: dailyPurchases,
    category_totals: categoryTotals,
    supplier_payments_total: supplierPaymentsTotal,
    total_supplier_payable: totalSupplierPayable,
    unpaid_purchase_bills_count: unpaidCount,
    partially_paid_purchase_bills_count: partialCount,
    unallocated_supplier_advances: unallocatedAdvances,
  };
}

/**
 * Real-Time Inventory & Godown Stock Calculation across Cement Brands (Bags), TMT Rod Sizes (Kg), and Electrical & Hardware (Units/Pcs/Coils)
 */
export function calculateInventoryStock(): {
  cementStock: StockItemSummary[];
  rodStock: StockItemSummary[];
  hardwareStock: StockItemSummary[];
  totalCementBagsAvailable: number;
  totalRodKgAvailable: number;
  totalHardwareUnitsAvailable: number;
  totalInventoryValue: number;
  lowStockCount: number;
} {
  const cementBrands = getCementBrands();
  const rodSizes = getRodSizes();
  const hardwareItems = getHardwareItems();

  const pBills = getPurchaseBills().filter(b => b.status === "posted");
  const pReturns = getPurchaseReturns().filter(r => r.status === "approved");
  const sBills = getBills().filter(b => b.status === "posted");
  const sReturns = getReturns().filter(r => isApprovedReturn(r));

  // 1. Cement Stock per Brand
  const cementStock: StockItemSummary[] = cementBrands.map(brand => {
    const bName = brand.name.toUpperCase();
    const opening = Number(brand.openingStock) || 0;

    const matchingPurchases = pBills.filter(
      b => b.bill_category === "cement" && b.cement_details?.cement_type?.toUpperCase() === bName
    );
    const purchasedQty = matchingPurchases.reduce((s, b) => s + (b.cement_details?.qty_bags || 0), 0);
    const purchasedValue = matchingPurchases.reduce((s, b) => s + (b.cement_details?.amount || b.total_amount || 0), 0);

    const purchaseReturnQty = pReturns
      .filter(r => r.item_type === "CEMENT" && r.brand_or_size?.toUpperCase() === bName)
      .reduce((s, r) => s + (r.qty || 0), 0);

    const soldQty = sBills.reduce((acc, b) => {
      if (b.bill_category !== "cement") return acc;
      if (b.items && b.items.length > 0) {
        const matching = b.items.filter(
          it => it.item_category === "cement" &&
          (it.item_name.toUpperCase().startsWith(bName) || it.item_name.toUpperCase().includes(bName))
        );
        if (matching.length > 0) {
          return acc + matching.reduce((sum, it) => sum + (it.quantity || 0), 0);
        }
      }
      if (b.cement_details?.cement_type?.toUpperCase() === bName) {
        return acc + (b.cement_details.qty_bags || 0);
      }
      return acc;
    }, 0);

    // Prefer exact itemized returned quantities when structured items exist, fallback to legacy heuristic
    const salesReturnQty = sReturns.reduce((s, r) => {
      if (r.items && r.items.length > 0) {
        const itemQty = r.items
          .filter(
            it =>
              it.item_category === "cement" &&
              (it.item_name.toUpperCase().startsWith(bName) ||
                it.item_name.toUpperCase().includes(bName) ||
                (it.brand || "").toUpperCase().includes(bName))
          )
          .reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
        return s + itemQty;
      }
      if (r.item_type === "CEMENT" && (r.reason || "").toUpperCase().includes(bName)) {
        const rate = brand.defaultRate || 340;
        return s + (r.amount ? Math.round(r.amount / rate) : 0);
      }
      return s;
    }, 0);

    const available = opening + purchasedQty - purchaseReturnQty - soldQty + salesReturnQty;
    const avgPurchaseRate =
      purchasedQty > 0
        ? purchasedValue / purchasedQty
        : Math.round((brand.defaultRate || 340) * 0.88);

    const stockValue = Math.max(0, available) * avgPurchaseRate;

    return {
      id: brand.id,
      category: "cement",
      name: brand.name,
      unit: "Bags",
      opening_stock: opening,
      purchased_qty: purchasedQty,
      purchase_return_qty: purchaseReturnQty,
      sold_qty: soldQty,
      sales_return_qty: salesReturnQty,
      available_stock: Number(available.toFixed(2)),
      avg_purchase_rate: Number(avgPurchaseRate.toFixed(2)),
      default_selling_rate: brand.defaultRate || 0,
      stock_value: Number(stockValue.toFixed(2)),
    };
  });

  // 2. Rod Stock per Size
  const rodStock: StockItemSummary[] = rodSizes.map(rod => {
    const rName = rod.size.toLowerCase();
    const opening = Number(rod.openingStock) || 0;

    const matchingPurchases = pBills.filter(
      b => b.bill_category === "rod" && b.rod_details?.rod_size?.toLowerCase() === rName
    );
    const purchasedQty = matchingPurchases.reduce((s, b) => s + (b.rod_details?.qty_kg || 0), 0);
    const purchasedValue = matchingPurchases.reduce((s, b) => s + (b.rod_details?.amount || b.total_amount || 0), 0);

    const purchaseReturnQty = pReturns
      .filter(r => r.item_type === "ROD" && r.brand_or_size?.toLowerCase() === rName)
      .reduce((s, r) => s + (r.qty || 0), 0);

    const soldQty = sBills.reduce((acc, b) => {
      if (b.bill_category !== "rod") return acc;
      if (b.items && b.items.length > 0) {
        const matching = b.items.filter(
          it => it.item_category === "rod" &&
          it.item_name.toLowerCase().includes(rName)
        );
        if (matching.length > 0) {
          return acc + matching.reduce((sum, it) => sum + (it.quantity || 0), 0);
        }
      }
      if (b.rod_details?.rod_size?.toLowerCase() === rName) {
        return acc + (b.rod_details.qty_kg || 0);
      }
      return acc;
    }, 0);

    const salesReturnQty = sReturns.reduce((s, r) => {
      if (r.items && r.items.length > 0) {
        const itemQty = r.items
          .filter(
            it =>
              it.item_category === "rod" &&
              it.item_name.toLowerCase().includes(rName)
          )
          .reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
        return s + itemQty;
      }
      if (r.item_type === "ROD" && (r.reason || "").toLowerCase().includes(rName)) {
        const rate = rod.defaultRate || 68;
        return s + (r.amount ? Number((r.amount / rate).toFixed(2)) : 0);
      }
      return s;
    }, 0);

    const available = opening + purchasedQty - purchaseReturnQty - soldQty + salesReturnQty;
    const avgPurchaseRate =
      purchasedQty > 0
        ? purchasedValue / purchasedQty
        : Number(((rod.defaultRate || 68) * 0.88).toFixed(2));

    const stockValue = Math.max(0, available) * avgPurchaseRate;

    return {
      id: rod.id,
      category: "rod",
      name: rod.size,
      unit: "Kg",
      opening_stock: opening,
      purchased_qty: Number(purchasedQty.toFixed(2)),
      purchase_return_qty: Number(purchaseReturnQty.toFixed(2)),
      sold_qty: Number(soldQty.toFixed(2)),
      sales_return_qty: Number(salesReturnQty.toFixed(2)),
      available_stock: Number(available.toFixed(2)),
      avg_purchase_rate: Number(avgPurchaseRate.toFixed(2)),
      default_selling_rate: rod.defaultRate || 0,
      stock_value: Number(stockValue.toFixed(2)),
    };
  });

  // 3. Electrical & Hardware Stock
  const matchesHardwareName = (billItemName: string, catalogItemName: string): boolean => {
    const b = (billItemName || "").trim().toLowerCase();
    const c = (catalogItemName || "").trim().toLowerCase();
    if (!b || !c) return false;
    if (b === c) return true;
    if (b.replace(/\s+/g, " ") === c.replace(/\s+/g, " ")) return true;
    if (b.includes(c) || c.includes(b)) {
      const bTokens: string[] = b.match(/\b\d+(\.\d+)?[a-z]*\b/g) || [];
      const cTokens: string[] = c.match(/\b\d+(\.\d+)?[a-z]*\b/g) || [];
      const hasConflict = bTokens.some(bt =>
        cTokens.length > 0 && !cTokens.includes(bt) && cTokens.some(ct => ct.replace(/^\d+/, "") === bt.replace(/^\d+/, ""))
      );
      if (!hasConflict) return true;
    }
    return false;
  };

  const configuredStock: StockItemSummary[] = hardwareItems.map(hw => {
    const opening = Number(hw.openingStock) || 0;

    let purchasedQty = 0;
    let purchasedValue = 0;
    for (const b of pBills) {
      if (b.items && b.items.length > 0) {
        for (const it of b.items) {
          if (matchesHardwareName(it.item_name, hw.name)) {
            const qty = Number(it.quantity) || 0;
            purchasedQty += qty;
            purchasedValue += Number(it.total_amount) || (qty * (Number(it.unit_price) || 0));
          }
        }
      }
    }

    const purchaseReturnQty = pReturns
      .filter(r => r.item_type === "ELECTRIC" && (
        matchesHardwareName(r.brand_or_size || "", hw.name) ||
        matchesHardwareName(r.reason || "", hw.name)
      ))
      .reduce((s, r) => s + (r.qty || 0), 0);

    let soldQty = 0;
    for (const b of sBills) {
      if (b.items && b.items.length > 0) {
        for (const it of b.items) {
          if (matchesHardwareName(it.item_name, hw.name)) {
            soldQty += Number(it.quantity) || 0;
          }
        }
      }
    }

    const salesReturnQty = sReturns.reduce((s, r) => {
      if (r.items && r.items.length > 0) {
        const itemQty = r.items
          .filter(it => matchesHardwareName(it.item_name, hw.name))
          .reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
        return s + itemQty;
      }
      if (r.item_type === "ELECTRIC" && matchesHardwareName(r.reason || "", hw.name)) {
        const rate = hw.defaultRate || 100;
        return s + (r.amount ? Math.round(r.amount / rate) : 0);
      }
      return s;
    }, 0);

    const available = opening + purchasedQty - purchaseReturnQty - soldQty + salesReturnQty;
    const avgPurchaseRate =
      purchasedQty > 0
        ? purchasedValue / purchasedQty
        : Number(((hw.defaultRate || 100) * 0.8).toFixed(2));

    const stockValue = Math.max(0, available) * avgPurchaseRate;

    return {
      id: hw.id,
      category: "daily",
      name: hw.name,
      unit: hw.unit || "Pcs",
      opening_stock: opening,
      purchased_qty: Number(purchasedQty.toFixed(2)),
      purchase_return_qty: Number(purchaseReturnQty.toFixed(2)),
      sold_qty: Number(soldQty.toFixed(2)),
      sales_return_qty: Number(salesReturnQty.toFixed(2)),
      available_stock: Number(available.toFixed(2)),
      avg_purchase_rate: Number(avgPurchaseRate.toFixed(2)),
      default_selling_rate: hw.defaultRate || 0,
      stock_value: Number(stockValue.toFixed(2)),
    };
  });

  // Check for any uncataloged electrical items in posted bills
  const uncatalogedMap = new Map<string, { purchasedQty: number; purchasedValue: number; soldQty: number }>();
  for (const b of pBills) {
    if (b.bill_category === "daily" && b.items) {
      for (const it of b.items) {
        const name = (it.item_name || "").trim();
        if (name && !hardwareItems.some(h => matchesHardwareName(name, h.name))) {
          const prev = uncatalogedMap.get(name) || { purchasedQty: 0, purchasedValue: 0, soldQty: 0 };
          const qty = Number(it.quantity) || 0;
          prev.purchasedQty += qty;
          prev.purchasedValue += Number(it.total_amount) || (qty * (Number(it.unit_price) || 0));
          uncatalogedMap.set(name, prev);
        }
      }
    }
  }
  for (const b of sBills) {
    if (b.bill_category === "daily" && b.items) {
      for (const it of b.items) {
        const name = (it.item_name || "").trim();
        if (name && !hardwareItems.some(h => matchesHardwareName(name, h.name))) {
          const prev = uncatalogedMap.get(name) || { purchasedQty: 0, purchasedValue: 0, soldQty: 0 };
          prev.soldQty += Number(it.quantity) || 0;
          uncatalogedMap.set(name, prev);
        }
      }
    }
  }

  const uncatalogedStock: StockItemSummary[] = Array.from(uncatalogedMap.entries()).map(([name, data], idx) => {
    const available = data.purchasedQty - data.soldQty;
    const avgPurchaseRate = data.purchasedQty > 0 ? data.purchasedValue / data.purchasedQty : 0;
    const stockValue = Math.max(0, available) * avgPurchaseRate;
    return {
      id: `hw-uncataloged-${idx}`,
      category: "daily",
      name,
      unit: "Pcs",
      opening_stock: 0,
      purchased_qty: Number(data.purchasedQty.toFixed(2)),
      purchase_return_qty: 0,
      sold_qty: Number(data.soldQty.toFixed(2)),
      sales_return_qty: 0,
      available_stock: Number(available.toFixed(2)),
      avg_purchase_rate: Number(avgPurchaseRate.toFixed(2)),
      default_selling_rate: Number((avgPurchaseRate * 1.25).toFixed(2)),
      stock_value: Number(stockValue.toFixed(2)),
    };
  });

  const hardwareStock = [...configuredStock, ...uncatalogedStock];

  const totalCementBagsAvailable = cementStock.reduce((s, i) => s + Math.max(0, i.available_stock), 0);
  const totalRodKgAvailable = rodStock.reduce((s, i) => s + Math.max(0, i.available_stock), 0);
  const totalHardwareUnitsAvailable = hardwareStock.reduce((s, i) => s + Math.max(0, i.available_stock), 0);

  const totalInventoryValue =
    cementStock.reduce((s, i) => s + i.stock_value, 0) +
    rodStock.reduce((s, i) => s + i.stock_value, 0) +
    hardwareStock.reduce((s, i) => s + i.stock_value, 0);

  const lowStockCount =
    cementStock.filter(c => c.available_stock <= 20).length +
    rodStock.filter(r => r.available_stock <= 100).length +
    hardwareStock.filter(h => h.available_stock <= 10).length;

  return {
    cementStock,
    rodStock,
    hardwareStock,
    totalCementBagsAvailable: Number(totalCementBagsAvailable.toFixed(2)),
    totalRodKgAvailable: Number(totalRodKgAvailable.toFixed(2)),
    totalHardwareUnitsAvailable: Number(totalHardwareUnitsAvailable.toFixed(2)),
    totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
    lowStockCount,
  };
}

/* ---------------- HOUSE CONSTRUCTION ESTIMATES CRUD ---------------- */

export function getEstimates(): HouseEstimate[] {
  return readMemoryCollection<HouseEstimate>(STORAGE_KEYS.ESTIMATES, () => []);
}

export function saveEstimates(estimates: HouseEstimate[]): void {
  persistSyncedCollection(STORAGE_KEYS.ESTIMATES, estimates);
}

export function generateEstimateNumber(): string {
  const estimates = getEstimates();
  const year = new Date().getFullYear();
  const nextSeq = estimates.length + 1;
  return `EST-${year}-${String(nextSeq).padStart(3, "0")}`;
}

export function createEstimate(
  data: Omit<HouseEstimate, "id" | "estimate_number" | "created_at">,
  actor?: string
): HouseEstimate {
  const estimates = getEstimates();
  const estimateNumber = generateEstimateNumber();

  const newEst: HouseEstimate = {
    ...data,
    id: `est-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    estimate_number: estimateNumber,
    created_at: new Date().toISOString(),
  };

  estimates.unshift(newEst);
  saveEstimates(estimates);

  addAuditLog({
    action: "CREATE_ESTIMATE",
    entity: `Estimate #${estimateNumber} (${newEst.customer_name || "Walk-in"})`,
    actor: actor || "System User",
    notes: `Generated House Cost Estimate #${estimateNumber} for ₹${newEst.grand_total.toFixed(2)} with ${newEst.total_items} items.`,
  });

  return newEst;
}

export function deleteEstimate(id: string, actor?: string): boolean {
  const estimates = getEstimates();
  const idx = estimates.findIndex(e => e.id === id);
  if (idx === -1) return false;

  const removed = estimates[idx];
  estimates.splice(idx, 1);
  saveEstimates(estimates);

  addAuditLog({
    action: "DELETE_ESTIMATE",
    entity: `Estimate #${removed.estimate_number}`,
    actor: actor || "System User",
    notes: `Deleted House Estimate #${removed.estimate_number} (${removed.customer_name}).`,
  });

  return true;
}

/* ---------------- CUSTOMER & SUPPLIER UPDATE FUNCTIONS (ADMIN / OWNER) ---------------- */

export function updateCustomer(
  id: string,
  data: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    opening_balance?: number;
  },
  actor?: string
): { success: boolean; customer?: Customer; error?: string } {
  const customers = getCustomers();
  const idx = customers.findIndex(c => c.id === id);
  if (idx === -1) {
    return { success: false, error: "Customer not found." };
  }

  const existing = customers[idx];
  const oldOpening = existing.opening_balance || 0;
  const newOpening = data.opening_balance !== undefined ? Number(data.opening_balance) : oldOpening;
  const diffOpening = newOpening - oldOpening;

  const updated: Customer = {
    ...existing,
    name: data.name !== undefined ? data.name.trim().toUpperCase() : existing.name,
    phone: data.phone !== undefined ? data.phone.trim() : existing.phone,
    email: data.email !== undefined ? data.email.trim() : existing.email,
    address: data.address !== undefined ? data.address.trim() : existing.address,
    gstin: data.gstin !== undefined ? data.gstin.trim().toUpperCase() : existing.gstin,
    opening_balance: newOpening,
    current_balance: existing.current_balance + diffOpening,
  };

  customers[idx] = updated;
  saveCustomers(customers);

  addAuditLog({
    action: "UPDATE_CUSTOMER",
    entity: `Customer #${updated.code || updated.id} (${updated.name})`,
    actor: actor || "System Administrator",
    notes: `Updated customer details.${diffOpening !== 0 ? ` Opening balance adjusted from ₹${oldOpening} to ₹${newOpening}.` : ""}`,
  });

  return { success: true, customer: updated };
}

export function updateSupplier(
  id: string,
  data: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    category?: "cement" | "rod" | "daily" | "all";
    opening_balance?: number;
  },
  actor?: string
): { success: boolean; supplier?: Supplier; error?: string } {
  const suppliers = getSuppliers();
  const idx = suppliers.findIndex(s => s.id === id);
  if (idx === -1) {
    return { success: false, error: "Supplier not found." };
  }

  const existing = suppliers[idx];
  const oldOpening = existing.opening_balance || 0;
  const newOpening = data.opening_balance !== undefined ? Number(data.opening_balance) : oldOpening;
  const diffOpening = newOpening - oldOpening;

  const updated: Supplier = {
    ...existing,
    name: data.name !== undefined ? data.name.trim().toUpperCase() : existing.name,
    phone: data.phone !== undefined ? data.phone.trim() : existing.phone,
    email: data.email !== undefined ? data.email.trim() : existing.email,
    address: data.address !== undefined ? data.address.trim() : existing.address,
    gstin: data.gstin !== undefined ? data.gstin.trim().toUpperCase() : existing.gstin,
    supply_category: data.category !== undefined ? data.category : existing.supply_category,
    opening_balance: newOpening,
    current_balance: existing.current_balance + diffOpening,
  };

  suppliers[idx] = updated;
  saveSuppliers(suppliers);

  addAuditLog({
    action: "UPDATE_SUPPLIER",
    entity: `Supplier #${updated.code || updated.id} (${updated.name})`,
    actor: actor || "System Administrator",
    notes: `Updated supplier details.${diffOpening !== 0 ? ` Opening balance adjusted from ₹${oldOpening} to ₹${newOpening}.` : ""}`,
  });

  return { success: true, supplier: updated };
}

/* ---------------- INFLUENCER REGISTRATION & KYC DIRECTORY ---------------- */

export function getInfluencers(): Influencer[] {
  return readMemoryCollection<Influencer>(STORAGE_KEYS.INFLUENCERS, () => []);
}

export function saveInfluencers(influencers: Influencer[]): void {
  persistSyncedCollection(STORAGE_KEYS.INFLUENCERS, influencers);
}

/**
 * Idempotently recompute each influencer's recommended bill count and attributed total
 * strictly from active posted bills without modifying customer ledger balances.
 */
export function reconcileInfluencerRecommendations(allBills?: Bill[]): Influencer[] {
  const influencers = getInfluencers();
  if (influencers.length === 0) return influencers;

  const postedBills = (allBills || getBills()).filter((b) => b.status === "posted");
  const totalsById = new Map<string, { amount: number; count: number }>();

  for (const bill of postedBills) {
    if (!bill.influencer_id) continue;
    const prev = totalsById.get(bill.influencer_id) || { amount: 0, count: 0 };
    const attributed = Math.round(
      ((bill.final_invoice_total ?? bill.attributed_amount ?? bill.total_amount) || 0) * 100
    ) / 100;
    prev.amount = Math.round((prev.amount + attributed) * 100) / 100;
    prev.count += 1;
    totalsById.set(bill.influencer_id, prev);
  }

  let changed = false;
  const next = influencers.map((inf) => {
    const agg = totalsById.get(inf.id) || { amount: 0, count: 0 };
    const prevAmt = Number(inf.total_recommended_amount) || 0;
    const prevCnt = Number(inf.total_recommended_bills) || 0;
    if (Math.abs(prevAmt - agg.amount) > 0.005 || prevCnt !== agg.count) {
      changed = true;
      return {
        ...inf,
        total_recommended_amount: agg.amount,
        total_recommended_bills: agg.count,
      };
    }
    return inf;
  });

  if (changed) {
    saveInfluencers(next);
  }
  return next;
}

export function generateNextInfluencerSssId(existing?: Influencer[]): string {
  const list = existing || getInfluencers();
  const maxNum = list.reduce((max, item) => {
    const match = (item.sss_id || "").match(/^INF(\d+)$/i);
    const num = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 0);
  const nextNum = Math.max(maxNum + 1, list.length + 1);
  return `INF${nextNum.toString().padStart(4, "0")}`;
}

export function createInfluencer(
  data: {
    name: string;
    registration_date: string;
    address: string;
    phone_1: string;
    phone_2?: string;
    segment: InfluencerSegment;
    aadhaar: {
      number: string;
      dob: string;
      guardian_name: string;
      address_home: string;
    };
    pan: {
      number: string;
      dob: string;
      father_name: string;
    };
    bank: {
      account_type_number: string;
      bank_name: string;
      branch_address: string;
      ifsc_code: string;
    };
  },
  actor?: string
): Influencer {
  const existing = getInfluencers();
  const sssId = generateNextInfluencerSssId(existing);
  const nowIso = new Date().toISOString();

  const created: Influencer = {
    id: `inf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sss_id: sssId,
    organization: "shrisahusons",
    name: data.name.trim(),
    registration_date: data.registration_date,
    address: data.address.trim(),
    phone_1: data.phone_1.trim(),
    phone_2: data.phone_2?.trim() || undefined,
    segment: data.segment,
    aadhaar: {
      number: data.aadhaar.number.replace(/\D/g, ""),
      dob: data.aadhaar.dob,
      guardian_name: data.aadhaar.guardian_name.trim(),
      address_home: data.aadhaar.address_home.trim(),
    },
    pan: {
      number: data.pan.number.trim().toUpperCase(),
      dob: data.pan.dob,
      father_name: data.pan.father_name.trim(),
    },
    bank: {
      account_type_number: data.bank.account_type_number.trim(),
      bank_name: data.bank.bank_name.trim(),
      branch_address: data.bank.branch_address.trim(),
      ifsc_code: data.bank.ifsc_code.trim().toUpperCase(),
    },
    is_active: true,
    created_at: nowIso,
  };

  saveInfluencers([created, ...existing]);

  addAuditLog({
    action: "REGISTER_INFLUENCER",
    entity: `${sssId} (${created.name})`,
    actor: actor || "System User",
    notes: `Registered influencer ${created.name} [${sssId}] under segment "${created.segment}" for shrisahusons.`,
  });

  return created;
}

/* ---------------- CUSTOMER DISCOUNTS GIVEN ---------------- */

export function getCustomerDiscounts(): CustomerDiscount[] {
  return readMemoryCollection<CustomerDiscount>(STORAGE_KEYS.CUSTOMER_DISCOUNTS, () => []);
}

export function saveCustomerDiscounts(discounts: CustomerDiscount[]): void {
  persistSyncedCollection(STORAGE_KEYS.CUSTOMER_DISCOUNTS, discounts);
}

export function generateDiscountNumber(existing?: CustomerDiscount[]): string {
  const list = existing || getCustomerDiscounts();
  const year = new Date().getFullYear();
  const maxNum = list.reduce((max, item) => {
    const match =
      (item.discount_number || "").match(/^DSC-(\d+)(?:-\d{4})?$/i) ||
      (item.discount_number || "").match(/(\d+)/);
    const num = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 0);
  const nextNum = Math.max(maxNum + 1, list.length + 1);
  return `DSC-${nextNum.toString().padStart(3, "0")}-${year}`;
}

export function createCustomerDiscount(
  data: {
    customer_id: string;
    customer_name: string;
    discount_date: string;
    amount: number;
    reason?: string;
    notes?: string;
  },
  actor?: string
): CustomerDiscount {
  const validDate = assertValidTransactionDate(data.discount_date, {
    label: "Discount Date",
  });
  const amt = Math.round((Number(data.amount) || 0) * 100) / 100;
  if (!(amt > 0)) {
    throw new Error("Discount amount must be greater than ₹0.");
  }

  const discounts = getCustomerDiscounts();
  const discountNumber = generateDiscountNumber(discounts);
  const nowIso = new Date().toISOString();

  const created: CustomerDiscount = {
    id: `disc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    discount_number: discountNumber,
    discount_date: validDate,
    customer_id: data.customer_id,
    customer_name: data.customer_name,
    amount: amt,
    reason: data.reason?.trim() || undefined,
    notes: data.notes?.trim() || undefined,
    status: "posted",
    created_by: actor || "System User",
    created_at: nowIso,
    updated_at: nowIso,
  };

  discounts.unshift(created);
  saveCustomerDiscounts(discounts);

  // Reduce customer ledger due balance immediately
  const customers = getCustomers();
  const custIdx = customers.findIndex((c) => c.id === created.customer_id);
  if (custIdx >= 0) {
    customers[custIdx].current_balance =
      Math.round(((customers[custIdx].current_balance || 0) - amt) * 100) / 100;
    saveCustomers(customers);
  }

  addAuditLog({
    action: "CREATE_CUSTOMER_DISCOUNT",
    entity: `${discountNumber} (${created.customer_name})`,
    actor: actor || "System User",
    notes: `Gave discount of ₹${amt.toFixed(2)} to ${created.customer_name} on ${validDate}${created.reason ? ` (${created.reason})` : ""}.`,
  });

  return created;
}

export function updateCustomerDiscount(
  discountId: string,
  updates: {
    customer_id: string;
    customer_name: string;
    discount_date: string;
    amount: number;
    reason?: string;
    notes?: string;
  },
  actor?: string
): { success: boolean; discount?: CustomerDiscount; error?: string } {
  const discounts = getCustomerDiscounts();
  const idx = discounts.findIndex((d) => d.id === discountId);
  if (idx === -1) {
    return { success: false, error: "Discount record not found." };
  }

  const dateCheck = validateTransactionDate(updates.discount_date, {
    label: "Discount Date",
  });
  if (!dateCheck.ok) {
    return { success: false, error: dateCheck.error };
  }

  const amt = Math.round((Number(updates.amount) || 0) * 100) / 100;
  if (!(amt > 0)) {
    return { success: false, error: "Discount amount must be greater than ₹0." };
  }

  const existing = discounts[idx];
  const updated: CustomerDiscount = {
    ...existing,
    customer_id: updates.customer_id,
    customer_name: updates.customer_name,
    discount_date: dateCheck.ymd,
    amount: amt,
    reason: updates.reason?.trim() || undefined,
    notes: updates.notes?.trim() || undefined,
    updated_at: new Date().toISOString(),
  };

  discounts[idx] = updated;
  saveCustomerDiscounts(discounts);

  // Reconcile customer balances
  const customers = getCustomers();
  if (existing.customer_id === updated.customer_id) {
    const custIdx = customers.findIndex((c) => c.id === updated.customer_id);
    if (custIdx >= 0) {
      const delta = amt - (existing.amount || 0);
      customers[custIdx].current_balance =
        Math.round(((customers[custIdx].current_balance || 0) - delta) * 100) / 100;
      saveCustomers(customers);
    }
  } else {
    const oldIdx = customers.findIndex((c) => c.id === existing.customer_id);
    if (oldIdx >= 0) {
      customers[oldIdx].current_balance =
        Math.round(((customers[oldIdx].current_balance || 0) + (existing.amount || 0)) * 100) / 100;
    }
    const newIdx = customers.findIndex((c) => c.id === updated.customer_id);
    if (newIdx >= 0) {
      customers[newIdx].current_balance =
        Math.round(((customers[newIdx].current_balance || 0) - amt) * 100) / 100;
    }
    saveCustomers(customers);
  }

  addAuditLog({
    action: "UPDATE_CUSTOMER_DISCOUNT",
    entity: `${updated.discount_number} (${updated.customer_name})`,
    actor: actor || "System User",
    notes: `Updated discount #${updated.discount_number}: ₹${(existing.amount || 0).toFixed(2)} -> ₹${amt.toFixed(2)}.`,
  });

  return { success: true, discount: updated };
}

export function deleteCustomerDiscount(
  discountId: string,
  actor?: string
): { success: boolean; error?: string } {
  const discounts = getCustomerDiscounts();
  const idx = discounts.findIndex((d) => d.id === discountId);
  if (idx === -1) {
    return { success: false, error: "Discount record not found." };
  }

  const existing = discounts[idx];
  discounts.splice(idx, 1);
  saveCustomerDiscounts(discounts);

  const customers = getCustomers();
  const custIdx = customers.findIndex((c) => c.id === existing.customer_id);
  if (custIdx >= 0) {
    customers[custIdx].current_balance =
      Math.round(((customers[custIdx].current_balance || 0) + (existing.amount || 0)) * 100) / 100;
    saveCustomers(customers);
  }

  addAuditLog({
    action: "DELETE_CUSTOMER_DISCOUNT",
    entity: `${existing.discount_number} (${existing.customer_name})`,
    actor: actor || "System User",
    notes: `Deleted discount #${existing.discount_number} (₹${(existing.amount || 0).toFixed(2)}) for ${existing.customer_name}.`,
  });

  return { success: true };
}

registerErpBootstrapCollector(() => ({
  [STORAGE_KEYS.CUSTOMERS]: getCustomers(),
  [STORAGE_KEYS.BILLS]: getBills(),
  [STORAGE_KEYS.PAYMENTS]: getPayments(),
  [STORAGE_KEYS.RETURNS]: getReturns(),
  [STORAGE_KEYS.CASH_GIVEN]: getCashTransactions(),
  [STORAGE_KEYS.AUDIT_LOGS]: getAuditLogs(),
  [STORAGE_KEYS.CEMENT_BRANDS]: getCementBrands(),
  [STORAGE_KEYS.ROD_SIZES]: getRodSizes(),
  [STORAGE_KEYS.HARDWARE_ITEMS]: getHardwareItems(),
  [STORAGE_KEYS.PAYMENT_MODES]: getPaymentModes(),
  [STORAGE_KEYS.BANK_ACCOUNTS]: getBusinessBankAccounts(),
  [STORAGE_KEYS.UPI_PROVIDERS]: getUpiProviders(),
  [STORAGE_KEYS.EXPENSE_CATEGORIES]: getExpenseCategories(),
  [STORAGE_KEYS.SUPPLIERS]: getSuppliers(),
  [STORAGE_KEYS.PURCHASE_BILLS]: getPurchaseBills(),
  [STORAGE_KEYS.SUPPLIER_PAYMENTS]: getSupplierPayments(),
  [STORAGE_KEYS.PURCHASE_RETURNS]: getPurchaseReturns(),
  [STORAGE_KEYS.ESTIMATES]: getEstimates(),
  [STORAGE_KEYS.INFLUENCERS]: getInfluencers(),
  [STORAGE_KEYS.SAVED_PRODUCTS]: getSavedProducts(),
  [STORAGE_KEYS.CUSTOMER_DISCOUNTS]: getCustomerDiscounts(),
}));





