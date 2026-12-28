export type UserRole = 'owner' | 'manager' | 'admin' | 'operator' | 'viewer';
export type PortalRole = 'owner' | 'manager' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: UserRole;
  businessId?: string;
  businessName?: string;
  isActive: boolean;
  avatarUrl?: string;
  lastLogin?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EnterpriseUserRecord extends AuthUser {
  passwordHash: string;
  allowedUsernames: string[];
}

export interface AuthSession {
  user: AuthUser;
  token: string;
  expiresAt: number;
}

export type BillCategory = 
  | 'mix'
  | 'cement'
  | 'rod'
  | 'daily'
  | 'plumbing'
  | 'hardware'
  | 'paints'
  | 'machinery'
  | 'ceramic';
export type BillStatus = 'draft' | 'posted' | 'voided';
export type BillPaymentStatus = 
  | 'unpaid' 
  | 'partially_paid' 
  | 'paid' 
  | 'legacy_paid_yes' 
  | 'legacy_paid_no' 
  | 'legacy_unspecified';

export interface Customer {
  id: string;
  code?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  is_unidentified: boolean; // For 'UNKNOWN' customer
  is_active: boolean;
  opening_balance: number;
  current_balance: number;
  total_bills_amount: number;
  total_paid_amount: number;
  created_at: string;
}

export interface BillItem {
  id: string;
  bill_id: string;
  item_name: string;
  brand?: string;
  item_category: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_amount: number;
}

export interface CementDetail {
  cement_type: string; // LNT, SUPPER, SHREE, MARBAL, ROOFON, etc.
  qty_bags: number;
  unit_rate: number;
  amount: number;
  legacy_paid_flag?: 'YES' | 'NO' | 'BLANK';
}

export interface RodDetail {
  rod_size: string; // 8mm, 10mm, 12mm, etc.
  qty_kg: number;
  rate_per_kg: number;
  amount: number;
}

export interface DailySaleDetail {
  item_type: string; // ELECTRIC, etc.
  amount: number;
}

export interface LabourChargeEntry {
  qty: number;
  rate: number;
  total: number;
}

export interface LabourDetails {
  loading?: LabourChargeEntry;
  unloading?: LabourChargeEntry;
  extra_load?: LabourChargeEntry;
  staff_stock?: LabourChargeEntry;
  total_labour: number;
}

export type DynamicDiscountType = 'percent' | 'flat' | 'target';

export interface DynamicDiscountInput {
  id: string;
  label?: string;
  type: DynamicDiscountType;
  value: number;
  isActive?: boolean;
}

export interface AppliedDynamicDiscount {
  id: string;
  label: string;
  type: DynamicDiscountType;
  value: number;
  base_before: number;
  applied_amount: number;
  remaining_after: number;
}

export interface Bill {
  id: string;
  bill_number: string;
  bill_category: BillCategory;
  bill_date: string | null; // YYYY-MM-DD
  due_date?: string | null;
  customer_id: string;
  customer_name: string;
  subtotal: number;
  categories_subtotal?: number;
  labour_amount?: number;
  staff_stock_amount?: number;
  labour_details?: LabourDetails;
  transport_amount?: number;
  discount_amount: number;
  dynamic_discounts_json?: string;
  total_dynamic_discount?: number;
  grand_total_before_round_off?: number;
  round_off_amount?: number;
  final_invoice_total?: number;
  tax_amount: number;
  total_amount: number;
  payment_status: BillPaymentStatus;
  status: BillStatus;
  notes?: string;
  source_sheet?: string;
  is_imported: boolean;
  influencer_id?: string;
  influencer_sss_id?: string;
  influencer_name?: string;
  attributed_amount?: number;
  items: BillItem[];
  cement_details?: CementDetail;
  rod_details?: RodDetail;
  daily_details?: DailySaleDetail;
  created_at: string;
}

export type PaymentMode =
  | 'CASH'
  | 'UPI'
  | 'BANK_TRANSFER'
  | 'CREDIT_CARD'
  | 'DEBIT_CARD'
  | 'CHEQUE'
  | 'NEFT'
  | 'RTGS'
  | 'IMPS'
  | 'OTHER'
  | 'CC UPI'
  | 'SBI';

export type CashDenominationValue = 500 | 200 | 100 | 50 | 20 | 10;

export interface CashDenominationLine {
  denomination: CashDenominationValue;
  quantity: number;
  subtotal: number;
}

export type PaymentEntryStatus = 'pending' | 'confirmed' | 'failed';

export type ChequeStatus = 'received' | 'deposited' | 'cleared' | 'bounced';

export type BankTransferType = 'NEFT' | 'RTGS' | 'IMPS' | 'OTHER';

export type CardType = 'debit' | 'credit';

export type CardNetwork = 'Visa' | 'Mastercard' | 'RuPay' | 'Other';

export interface BusinessBankAccount {
  id: string;
  bank_name: string;
  account_display_name: string;
  account_number_masked: string;
  account_type: 'current' | 'savings' | 'overdraft' | 'cc' | 'other';
  ifsc_code?: string;
  is_active: boolean;
  total_recommended_amount?: number;
  total_recommended_bills?: number;
  created_at: string;
  updated_at?: string;
}

export interface UpiProviderOption {
  id: string;
  name: string;
  isActive: boolean;
  isSystem?: boolean;
  created_at?: string;
}

export interface PaymentAttachmentMeta {
  id: string;
  payment_entry_id?: string;
  file_name: string;
  file_path: string; // Local data URL or storage path
  mime_type?: string;
  file_size_bytes?: number;
  uploaded_at: string;
}

export interface PaymentEntry {
  id: string;
  receipt_id?: string;
  payment_mode: PaymentMode;
  amount: number;
  payment_status: PaymentEntryStatus;
  transaction_reference?: string;
  receiving_account_id?: string;
  receiving_account_label?: string;
  bank_name?: string;
  transfer_type?: BankTransferType;
  provider?: string; // UPI Provider or Card POS Provider
  upi_id?: string;
  card_type?: CardType;
  card_network?: CardNetwork;
  cheque_number?: string;
  cheque_date?: string;
  deposit_date?: string;
  cleared_at?: string;
  cheque_status?: ChequeStatus;
  payment_date: string; // YYYY-MM-DD or YYYY-MM-DDTHH:mm
  denominations?: CashDenominationLine[];
  coins_amount?: number;
  attachments?: PaymentAttachmentMeta[];
  notes?: string;
}

export interface PaymentAllocation {
  id: string;
  payment_id: string;
  payment_receipt_number?: string;
  payment_date?: string | null;
  bill_id: string;
  bill_number: string;
  bill_date?: string | null;
  allocated_amount: number;
  allocated_by?: string;
  notes?: string;
  created_at: string;
}

export interface Payment {
  id: string;
  receipt_number: string;
  payment_date: string | null; // YYYY-MM-DD
  customer_id: string;
  customer_name: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number?: string;
  notes?: string;
  unallocated_amount: number;
  status: 'posted' | 'voided';
  is_imported: boolean;
  allocations: PaymentAllocation[];
  created_at: string;
  // Advanced Multi-Mode Receipt extensions (optional for legacy backward compatibility)
  entries?: PaymentEntry[];
  confirmed_amount?: number;
  pending_amount?: number;
  allocation_status?: 'unallocated' | 'partially_allocated' | 'fully_allocated' | 'pending_confirmation';
}

export type ReturnStatus = 'pending_review' | 'approved' | 'rejected' | 'voided';

export interface SalesReturn {
  id: string;
  return_number: string;
  original_bill_id?: string;
  original_bill_number?: string;
  return_category?: BillCategory;
  customer_id: string;
  customer_name: string;
  return_date: string | null;
  item_type: string;
  subtotal?: number;
  categories_subtotal?: number;
  labour_amount?: number;
  staff_stock_amount?: number;
  labour_details?: Bill['labour_details'];
  transport_amount?: number;
  grand_total_before_round_off?: number;
  round_off_amount?: number;
  final_invoice_total?: number;
  amount: number | null; // Missing amounts stored as null
  items?: BillItem[];
  cement_details?: Bill['cement_details'];
  rod_details?: Bill['rod_details'];
  daily_details?: Bill['daily_details'];
  reason?: string;
  notes?: string;
  status: ReturnStatus;
  is_verified: boolean;
  is_imported: boolean;
  created_at: string;
}

export type CashTransactionType = 'cash_given' | 'cash_received' | 'expense' | 'transfer';

export interface CashTransaction {
  id: string;
  transaction_type: CashTransactionType;
  transaction_date: string | null;
  recipient_name: string;
  customer_id?: string;
  category: string; // Godown, Shop Expense, Supplier, Staff, Rent, Transport, etc.
  amount: number;
  payment_mode: string;
  reference_number?: string;
  notes?: string;
  is_categorized: boolean;
  is_verified: boolean;
  is_imported: boolean;
  created_at: string;
}

export interface ImportSummary {
  batch_id: string;
  filename: string;
  imported_at: string;
  sheets: {
    sheet_name: string;
    total_rows: number;
    imported: number;
    warnings: number;
    errors: number;
    total_amount: number;
  }[];
}

export interface DashboardMetrics {
  gross_sales: number;
  approved_returns: number;
  net_sales: number;
  total_collections: number;
  outstanding_receivables: number;
  cash_outflows: number;
  cash_in_drawer: number;
  unverified_returns_count: number;
  unallocated_advances: number;
  data_quality_issues_count: number;
}

export interface AuditLog {
  id: string;
  action: string;
  entity: string;
  actor: string;
  timestamp: string;
  notes: string;
}

export interface CementBrand {
  id: string;
  name: string;
  defaultRate: number;
  openingStock?: number;
  isActive: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface RodSize {
  id: string;
  size: string;
  defaultRate: number;
  openingStock?: number;
  isActive: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface HardwareItem {
  id: string;
  name: string;
  unit: string;
  defaultRate: number;
  openingStock?: number;
  isActive: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface PaymentModeOption {
  id: string;
  code: string;
  label: string;
  isActive: boolean;
  isSystem?: boolean;
}

export interface ExpenseCategoryOption {
  id: string;
  name: string;
  isActive: boolean;
}

export interface BusinessProfile {
  name: string;
  shortName?: string;
  tagline?: string;
  gstin: string;
  phone: string;
  email: string;
  address: string;
  updatedAt?: string;
}

export interface Supplier {
  id: string;
  code?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  supply_category: 'cement' | 'rod' | 'daily' | 'all';
  is_active: boolean;
  opening_balance: number; // Amount owed to supplier initially
  current_balance: number; // Net payable due to supplier
  total_purchases_amount: number;
  total_paid_amount: number;
  created_at: string;
}

export interface PurchaseBill {
  id: string;
  purchase_number: string;          // Internal voucher e.g. PUR-2026-001
  supplier_invoice_number?: string; // Vendor's bill/challan number
  bill_category: BillCategory;      // 'cement' | 'rod' | 'daily'
  purchase_date: string;            // YYYY-MM-DD
  due_date?: string | null;
  supplier_id: string;
  supplier_name: string;
  supplier_gstin?: string;          // Supplier's GSTIN
  dispatch_plant_address?: string;  // Cement dispatch / factory plant address
  transporter_name?: string;        // Transporter / carrier name
  challan_number?: string;          // Supplier bill / challan #
  vehicle_number?: string;
  subtotal: number;                 // Taxable Goods Subtotal
  freight_amount: number;           // Freight / Transport / Extra Unloading Charges
  labour_unloading_bags?: number;
  labour_unloading_rate?: number;
  labour_unloading_amount?: number;
  staff_stock_bags?: number;
  staff_stock_rate?: number;
  staff_stock_amount?: number;
  tax_type?: 'intra_state' | 'inter_state'; // intra_state (CGST + SGST) or inter_state (IGST)
  gst_rate?: number;                // Total GST % (e.g. 28, 18, 12, 5, 0)
  cgst_rate?: number;               // CGST % (e.g. 14, 9, 6, 2.5, 0)
  sgst_rate?: number;               // SGST % (e.g. 14, 9, 6, 2.5, 0)
  igst_rate?: number;               // IGST % (e.g. 28, 18, 12, 5, 0)
  cgst_amount?: number;             // CGST in ₹
  sgst_amount?: number;             // SGST in ₹
  igst_amount?: number;             // IGST in ₹
  tax_amount: number;               // Total GST (cgst_amount + sgst_amount or igst_amount)
  total_amount: number;             // Grand Total (subtotal + freight + tax_amount)
  payment_status: 'unpaid' | 'partially_paid' | 'paid';
  status: 'posted' | 'voided';
  notes?: string;
  items: BillItem[];
  cement_details?: CementDetail;
  rod_details?: RodDetail;
  daily_details?: DailySaleDetail;
  created_at: string;
}

export interface SupplierPaymentAllocation {
  id: string;
  supplier_payment_id: string;
  payment_voucher_number?: string;
  payment_date?: string | null;
  purchase_bill_id: string;
  purchase_number: string;
  supplier_invoice_number?: string;
  purchase_date?: string | null;
  allocated_amount: number;
  allocated_by?: string;
  notes?: string;
  created_at: string;
}

export interface SupplierPayment {
  id: string;
  voucher_number: string; // e.g. SPAY-2026-001
  payment_date: string;
  supplier_id: string;
  supplier_name: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number?: string;
  notes?: string;
  unallocated_amount: number;
  status: 'posted' | 'voided';
  allocations: SupplierPaymentAllocation[];
  created_at: string;
  // Multi-Mode Disbursement extensions (optional for legacy backward compatibility)
  entries?: PaymentEntry[];
  confirmed_amount?: number;
  pending_amount?: number;
  allocation_status?: 'unallocated' | 'partially_allocated' | 'fully_allocated' | 'pending_confirmation';
}

export interface PurchaseReturn {
  id: string;
  debit_note_number: string; // e.g. DN-2026-001
  purchase_bill_id?: string;
  purchase_number?: string;
  supplier_id: string;
  supplier_name: string;
  return_date: string;
  item_type: 'CEMENT' | 'ROD' | 'ELECTRIC';
  brand_or_size?: string;
  qty?: number;
  amount: number;
  reason?: string;
  status: 'approved' | 'voided';
  created_at: string;
}

export interface StockItemSummary {
  id: string;
  category: 'cement' | 'rod' | 'daily';
  name: string; // Brand name (e.g. LNT), Rod size (e.g. 12mm), or Hardware item name
  unit: string; // 'Bags' | 'Kg' | 'Pcs' | 'Coils' | 'Mtrs' | 'Box' | 'Unit' | 'Nos'
  opening_stock: number;
  purchased_qty: number;
  purchase_return_qty: number;
  sold_qty: number;
  sales_return_qty: number;
  available_stock: number;
  avg_purchase_rate: number;
  default_selling_rate: number;
  stock_value: number;
}

export interface EstimateItem {
  id: string;
  serial_no: number;
  product_name: string;
  quantity: number;
  unit: string; // Bags, Kg, Pcs, Brass, Trips, Coils, Mtrs, Sq.Ft, Set, Unit, etc.
  rate: number;
  total_amount: number;
}

export interface HouseEstimate {
  id: string;
  estimate_number: string; // e.g. EST-2026-001
  date: string;
  customer_name: string;
  customer_phone?: string;
  project_title?: string; // e.g. "Residential House Construction"
  site_address?: string;
  notes?: string;
  items: EstimateItem[];
  total_items: number;
  grand_total: number;
  created_at: string;
}

export type SalesSummaryCategoryId = BillCategory;

export type RewardCalculationMethod = 'net_billed' | 'net_paid';

export type RewardType = 'discount' | 'gift' | 'free_delivery' | 'special_pricing' | 'custom';

export interface RewardTier {
  id: string;
  tier_name: string;
  min_threshold: number;
  reward_description: string;
  reward_type: RewardType;
  is_active: boolean;
  updated_at?: string;
}

export interface RewardSettings {
  calculation_method: RewardCalculationMethod;
  financial_year_start_month: number; // 1-12, default 4 (April)
  tiers: RewardTier[];
  updated_at?: string;
  updated_by?: string;
}

export type InfluencerSegment = string;

export interface Influencer {
  id: string;
  sss_id: string; // Auto-generated e.g. INF0001
  organization: string; // Tagged with "shrisahusons"
  name: string;
  registration_date: string; // YYYY-MM-DD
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
  is_active: boolean;
  total_recommended_amount?: number;
  total_recommended_bills?: number;
  created_at: string;
  updated_at?: string;
}

export interface SavedProductEntry {
  id: string;
  name: string;
  normalized_name: string;
  category?: BillCategory;
  brand?: string;
  unit?: string;
  last_rate?: number;
  usage_count: number;
  last_used_at: string;
}

export interface ProductSuggestionItem {
  name: string;
  brand: string;
  unit: string;
  rate: number;
  category?: BillCategory;
  source: "saved" | "catalog" | "history";
  savedId?: string;
  usageCount: number;
  lastUsedAt?: string;
}

export interface CustomerDiscount {
  id: string;
  discount_number: string; // e.g. DSC-001-2026
  discount_date: string; // YYYY-MM-DD
  customer_id: string;
  customer_name: string;
  amount: number;
  reason?: string;
  notes?: string;
  status: 'posted' | 'voided';
  created_by?: string;
  created_at: string;
  updated_at?: string;
}




