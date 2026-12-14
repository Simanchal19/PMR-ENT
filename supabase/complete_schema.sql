-- ==============================================================================
-- THE PRAMOD MAHARAJ ENTERPRISES (PMR-ENT / TPM ERP)
-- COMPLETE SUPABASE POSTGRESQL SCHEMA
-- ==============================================================================
-- Consolidates all database migrations and aligns 100% with the TypeScript
-- application domain (src/lib/types.ts & src/lib/storage.ts):
--   1. Multi-tenancy, Auth Profiles & Role-Based Access Control (RBAC)
--   2. Master Catalogs (Cement Brands, Rod Sizes, Hardware Items, Payment Modes,
--      Bank Accounts, UPI Providers, Expense Categories)
--   3. Customers, Opening Balances, Multi-Category Sales Bills & Line Items
--   4. Payments, Multi-Mode Split Receipts, Cash Denominations & Allocations
--   5. Sales Returns & Verification Gate
--   6. Suppliers, GST Purchase Bills, Supplier Payments & Debit Notes
--   7. Cash Flow / Outflows
--   8. House Construction Estimates
--   9. Customer Loyalty & Reward Tiers + Sales Summary RPC
--  10. Audit Logs & Excel Import Batches
--  11. Indexes, updated_at Triggers, Helper Functions & Complete RLS Policies
-- ==============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 0. ENUMS (Idempotent)
-- ==============================================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE public.user_role AS ENUM ('owner', 'manager', 'admin', 'operator', 'viewer');
    ELSE
        ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'admin';
        ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'viewer';
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bill_category') THEN
        CREATE TYPE public.bill_category AS ENUM (
            'mix', 'cement', 'rod', 'daily', 'plumbing',
            'hardware', 'paints', 'machinery', 'ceramic'
        );
    ELSE
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'mix';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'plumbing';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'hardware';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'paints';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'machinery';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'ceramic';
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bill_status') THEN
        CREATE TYPE public.bill_status AS ENUM ('draft', 'posted', 'voided');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bill_payment_status') THEN
        CREATE TYPE public.bill_payment_status AS ENUM (
            'unpaid',
            'partially_paid',
            'paid',
            'legacy_paid_yes',
            'legacy_paid_no',
            'legacy_unspecified'
        );
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'return_status') THEN
        CREATE TYPE public.return_status AS ENUM ('pending_review', 'approved', 'rejected', 'voided');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'supply_category') THEN
        CREATE TYPE public.supply_category AS ENUM ('cement', 'rod', 'daily', 'all');
    END IF;
END $$;

-- ==============================================================================
-- SHARED TRIGGER FUNCTION FOR updated_at
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==============================================================================
-- 1. BUSINESSES (TENANCY & BUSINESS PROFILE)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    short_name VARCHAR(10) DEFAULT 'TPM',
    tagline VARCHAR(255),
    legal_name VARCHAR(255),
    gstin VARCHAR(15),
    phone VARCHAR(20),
    email VARCHAR(255),
    address TEXT,
    city VARCHAR(100) DEFAULT 'Bhubaneswar',
    state VARCHAR(100) DEFAULT 'Odisha',
    state_code VARCHAR(10) DEFAULT '21',
    currency VARCHAR(10) DEFAULT 'INR',
    timezone VARCHAR(50) DEFAULT 'Asia/Kolkata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS short_name VARCHAR(10) DEFAULT 'SSS',
    ADD COLUMN IF NOT EXISTS tagline VARCHAR(255);

-- ==============================================================================
-- 2. USER PROFILES & ROLES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    username VARCHAR(100),
    allowed_usernames TEXT[] NOT NULL DEFAULT '{}',
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    role public.user_role NOT NULL DEFAULT 'operator',
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_profile_business_email UNIQUE (business_id, email)
);

-- ==============================================================================
-- 3. MASTER CATALOGS & PAYMENT CONFIGURATION
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.cement_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    default_rate NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (default_rate >= 0),
    opening_stock NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_cement_brand_name UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.rod_sizes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    size VARCHAR(100) NOT NULL,
    default_rate NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (default_rate >= 0),
    opening_stock NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_rod_size_name UNIQUE (business_id, size)
);

CREATE TABLE IF NOT EXISTS public.hardware_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    unit VARCHAR(50) NOT NULL DEFAULT 'Pcs',
    default_rate NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (default_rate >= 0),
    opening_stock NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_hardware_item_name UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.payment_mode_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    label VARCHAR(120) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_payment_mode_code UNIQUE (business_id, code)
);

CREATE TABLE IF NOT EXISTS public.business_bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    bank_name VARCHAR(120) NOT NULL,
    account_display_name VARCHAR(150) NOT NULL,
    account_number_masked VARCHAR(30) NOT NULL, -- Masked display only e.g. XXXX-4821
    account_type VARCHAR(40) NOT NULL DEFAULT 'current'
        CHECK (account_type IN ('current', 'savings', 'overdraft', 'cc', 'other')),
    ifsc_code VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_bank_account_display UNIQUE (business_id, account_display_name)
);

CREATE TABLE IF NOT EXISTS public.upi_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_upi_provider UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.expense_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_expense_category_code UNIQUE (business_id, code)
);

CREATE TABLE IF NOT EXISTS public.business_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    setting_key VARCHAR(100) NOT NULL,
    setting_value JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_setting_key UNIQUE (business_id, setting_key)
);

-- ==============================================================================
-- 4. CUSTOMERS & OPENING BALANCES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    code VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(255),
    address TEXT,
    gstin VARCHAR(15),
    opening_balance NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    is_unidentified BOOLEAN NOT NULL DEFAULT false, -- True for UNKNOWN retail party
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_customer_business_name UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.customer_opening_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    as_of_date DATE NOT NULL,
    amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    balance_type VARCHAR(20) NOT NULL CHECK (balance_type IN ('receivable', 'payable')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_customer_opening_balance UNIQUE (customer_id, as_of_date)
);

-- ==============================================================================
-- 5. SALES BILLS & LINE ITEMS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    bill_number VARCHAR(100) NOT NULL,
    bill_category public.bill_category NOT NULL,
    bill_date DATE, -- Can be null for legacy unverified dates
    due_date DATE,
    subtotal NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    labour_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    labour_details JSONB, -- { loading, unloading, extra_load, total_labour }
    transport_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    payment_status public.bill_payment_status NOT NULL DEFAULT 'unpaid',
    status public.bill_status NOT NULL DEFAULT 'posted',
    notes TEXT,
    source_sheet VARCHAR(50),
    is_imported BOOLEAN NOT NULL DEFAULT false,
    import_row_id UUID,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_bill_number UNIQUE (business_id, bill_category, bill_number)
);

CREATE TABLE IF NOT EXISTS public.bill_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    item_name VARCHAR(255) NOT NULL,
    brand VARCHAR(120),
    item_category VARCHAR(100) NOT NULL,
    quantity NUMERIC(15,3) NOT NULL DEFAULT 1.000,
    unit VARCHAR(50) NOT NULL DEFAULT 'UNIT',
    unit_price NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.cement_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.bill_items(id) ON DELETE SET NULL,
    cement_type VARCHAR(100) NOT NULL, -- LNT, SUPPER, SHREE, MARBAL, ROOFON, etc.
    qty_bags NUMERIC(12,2) NOT NULL DEFAULT 0,
    unit_type VARCHAR(50) DEFAULT 'BAGS',
    unit_rate NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    legacy_paid_flag VARCHAR(10), -- 'YES', 'NO', 'BLANK'
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.rod_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.bill_items(id) ON DELETE SET NULL,
    rod_size VARCHAR(100) NOT NULL, -- 8mm, 10mm, 12mm, etc.
    qty_kg NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    unit_type VARCHAR(50) DEFAULT 'KG',
    rate_per_kg NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.daily_sale_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.bill_items(id) ON DELETE SET NULL,
    item_type VARCHAR(100) NOT NULL DEFAULT 'ELECTRIC',
    amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 6. CUSTOMER PAYMENTS, MULTI-MODE RECEIPTS, DENOMINATIONS & ALLOCATIONS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    receipt_number VARCHAR(100) NOT NULL,
    payment_date DATE, -- Can be null for historical unverified records
    amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
    payment_mode VARCHAR(50) NOT NULL, -- CASH, UPI, BANK_TRANSFER, CHEQUE, etc.
    reference_number VARCHAR(100),
    notes TEXT,
    unallocated_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    confirmed_amount NUMERIC(15,2),
    pending_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    allocation_status VARCHAR(30) NOT NULL DEFAULT 'unallocated'
        CHECK (allocation_status IN ('unallocated', 'partially_allocated', 'fully_allocated', 'pending_confirmation')),
    status VARCHAR(20) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided')),
    is_imported BOOLEAN NOT NULL DEFAULT false,
    import_row_id UUID,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_receipt_no UNIQUE (business_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS public.payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    allocated_amount NUMERIC(15,2) NOT NULL CHECK (allocated_amount > 0),
    allocated_by VARCHAR(150),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.payment_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    legacy_payment_id UUID UNIQUE REFERENCES public.payments(id) ON DELETE SET NULL,
    receipt_number VARCHAR(100) NOT NULL,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    receipt_date DATE NOT NULL,
    total_amount NUMERIC(15,2) NOT NULL CHECK (total_amount >= 0),
    confirmed_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (confirmed_amount >= 0),
    pending_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (pending_amount >= 0),
    allocation_status VARCHAR(30) NOT NULL DEFAULT 'unallocated'
        CHECK (allocation_status IN ('unallocated', 'partially_allocated', 'fully_allocated', 'pending_confirmation')),
    status VARCHAR(20) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided')),
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_payment_receipts_number UNIQUE (business_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS public.payment_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    receipt_id UUID NOT NULL REFERENCES public.payment_receipts(id) ON DELETE CASCADE,
    payment_mode VARCHAR(50) NOT NULL CHECK (
        payment_mode IN (
            'CASH', 'UPI', 'BANK_TRANSFER', 'CREDIT_CARD', 'DEBIT_CARD',
            'CHEQUE', 'NEFT', 'RTGS', 'IMPS', 'OTHER', 'CC UPI', 'SBI'
        )
    ),
    amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
    payment_status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
        CHECK (payment_status IN ('pending', 'confirmed', 'failed')),
    cheque_status VARCHAR(20)
        CHECK (cheque_status IS NULL OR cheque_status IN ('received', 'deposited', 'cleared', 'bounced')),
    cheque_number VARCHAR(40),
    cheque_date DATE,
    deposit_date DATE,
    cleared_at DATE,
    transaction_reference VARCHAR(120),
    receiving_account_id UUID REFERENCES public.business_bank_accounts(id) ON DELETE SET NULL,
    bank_name VARCHAR(120),
    transfer_type VARCHAR(20)
        CHECK (transfer_type IS NULL OR transfer_type IN ('NEFT', 'RTGS', 'IMPS', 'OTHER')),
    provider VARCHAR(100),
    upi_id VARCHAR(120),
    card_type VARCHAR(20) CHECK (card_type IS NULL OR card_type IN ('debit', 'credit')),
    card_network VARCHAR(30) CHECK (card_network IS NULL OR card_network IN ('Visa', 'Mastercard', 'RuPay', 'Other')),
    payment_date TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    coins_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (coins_amount >= 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.cash_denominations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_entry_id UUID NOT NULL REFERENCES public.payment_entries(id) ON DELETE CASCADE,
    denomination INTEGER NOT NULL CHECK (denomination IN (500, 200, 100, 50, 20, 10)),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    subtotal NUMERIC(15,2) GENERATED ALWAYS AS (denomination * quantity) STORED,
    CONSTRAINT uq_entry_denomination UNIQUE (payment_entry_id, denomination)
);

CREATE TABLE IF NOT EXISTS public.payment_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    payment_entry_id UUID NOT NULL REFERENCES public.payment_entries(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    mime_type VARCHAR(100),
    file_size_bytes INTEGER CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 7. SALES RETURNS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.sales_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    original_bill_id UUID REFERENCES public.bills(id) ON DELETE SET NULL,
    return_number VARCHAR(100) NOT NULL,
    return_category public.bill_category,
    return_date DATE, -- Can be null for legacy unverified returns
    item_type VARCHAR(100) DEFAULT 'MIX',
    subtotal NUMERIC(15,2) DEFAULT 0.00,
    labour_amount NUMERIC(15,2) DEFAULT 0.00,
    labour_details JSONB,
    transport_amount NUMERIC(15,2) DEFAULT 0.00,
    total_amount NUMERIC(15,2), -- Nullable for legacy unverified returns missing amounts
    cement_details JSONB,
    rod_details JSONB,
    daily_details JSONB,
    reason TEXT,
    notes TEXT,
    status public.return_status NOT NULL DEFAULT 'pending_review',
    is_verified BOOLEAN NOT NULL DEFAULT false,
    is_imported BOOLEAN NOT NULL DEFAULT false,
    import_row_id UUID,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_return_number UNIQUE (business_id, return_number)
);

CREATE TABLE IF NOT EXISTS public.return_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID NOT NULL REFERENCES public.sales_returns(id) ON DELETE CASCADE,
    item_name VARCHAR(255) NOT NULL,
    brand VARCHAR(120),
    item_category VARCHAR(100) NOT NULL,
    quantity NUMERIC(15,3) NOT NULL DEFAULT 1.000,
    unit VARCHAR(50) NOT NULL DEFAULT 'UNIT',
    unit_price NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 8. SUPPLIERS, PURCHASES, SUPPLIER PAYMENTS & PURCHASE RETURNS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    code VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(255),
    address TEXT,
    gstin VARCHAR(15),
    supply_category public.supply_category NOT NULL DEFAULT 'all',
    opening_balance NUMERIC(15,2) NOT NULL DEFAULT 0.00, -- Amount owed to supplier initially
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_supplier_business_name UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.purchase_bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    purchase_number VARCHAR(100) NOT NULL,
    supplier_invoice_number VARCHAR(100),
    bill_category public.bill_category NOT NULL,
    purchase_date DATE NOT NULL,
    due_date DATE,
    supplier_gstin VARCHAR(15),
    dispatch_plant_address TEXT,
    transporter_name VARCHAR(255),
    challan_number VARCHAR(100),
    vehicle_number VARCHAR(50),
    subtotal NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    freight_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    labour_unloading_bags NUMERIC(12,2) DEFAULT 0,
    labour_unloading_rate NUMERIC(15,2) DEFAULT 0.00,
    labour_unloading_amount NUMERIC(15,2) DEFAULT 0.00,
    staff_stock_bags NUMERIC(12,2) DEFAULT 0,
    staff_stock_rate NUMERIC(15,2) DEFAULT 0.00,
    staff_stock_amount NUMERIC(15,2) DEFAULT 0.00,
    tax_type VARCHAR(20) DEFAULT 'intra_state' CHECK (tax_type IN ('intra_state', 'inter_state')),
    gst_rate NUMERIC(5,2) DEFAULT 0.00,
    cgst_rate NUMERIC(5,2) DEFAULT 0.00,
    sgst_rate NUMERIC(5,2) DEFAULT 0.00,
    igst_rate NUMERIC(5,2) DEFAULT 0.00,
    cgst_amount NUMERIC(15,2) DEFAULT 0.00,
    sgst_amount NUMERIC(15,2) DEFAULT 0.00,
    igst_amount NUMERIC(15,2) DEFAULT 0.00,
    tax_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid')),
    status VARCHAR(20) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided')),
    cement_details JSONB,
    rod_details JSONB,
    daily_details JSONB,
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_purchase_number UNIQUE (business_id, purchase_number)
);

CREATE TABLE IF NOT EXISTS public.purchase_bill_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_bill_id UUID NOT NULL REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
    item_name VARCHAR(255) NOT NULL,
    brand VARCHAR(120),
    item_category VARCHAR(100) NOT NULL,
    quantity NUMERIC(15,3) NOT NULL DEFAULT 1.000,
    unit VARCHAR(50) NOT NULL DEFAULT 'UNIT',
    unit_price NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.supplier_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    voucher_number VARCHAR(100) NOT NULL, -- e.g. SPAY-2026-001
    payment_date DATE NOT NULL,
    amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
    payment_mode VARCHAR(50) NOT NULL,
    reference_number VARCHAR(100),
    notes TEXT,
    unallocated_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided')),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_supplier_voucher UNIQUE (business_id, voucher_number)
);

CREATE TABLE IF NOT EXISTS public.supplier_payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    supplier_payment_id UUID NOT NULL REFERENCES public.supplier_payments(id) ON DELETE CASCADE,
    purchase_bill_id UUID NOT NULL REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
    allocated_amount NUMERIC(15,2) NOT NULL CHECK (allocated_amount > 0),
    allocated_by VARCHAR(150),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.purchase_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    purchase_bill_id UUID REFERENCES public.purchase_bills(id) ON DELETE SET NULL,
    debit_note_number VARCHAR(100) NOT NULL, -- e.g. DN-2026-001
    return_date DATE NOT NULL,
    item_type VARCHAR(30) NOT NULL CHECK (item_type IN ('CEMENT', 'ROD', 'ELECTRIC')),
    brand_or_size VARCHAR(120),
    qty NUMERIC(15,3) DEFAULT 0.000,
    amount NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
    reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'voided')),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_debit_note UNIQUE (business_id, debit_note_number)
);

-- ==============================================================================
-- 9. CASH TRANSACTIONS (CASH GIVEN / OUTFLOWS / EXPENSES)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.cash_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL CHECK (transaction_type IN ('cash_given', 'cash_received', 'expense', 'transfer')),
    transaction_date DATE, -- Can be null for unverified legacy records
    recipient_name VARCHAR(255) NOT NULL,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,
    category_name VARCHAR(100),
    amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
    payment_mode VARCHAR(50) NOT NULL DEFAULT 'CASH',
    reference_number VARCHAR(100),
    notes TEXT,
    is_categorized BOOLEAN NOT NULL DEFAULT false,
    is_verified BOOLEAN NOT NULL DEFAULT false,
    is_imported BOOLEAN NOT NULL DEFAULT false,
    import_row_id UUID,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 10. HOUSE CONSTRUCTION ESTIMATES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.estimates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    estimate_number VARCHAR(100) NOT NULL, -- e.g. EST-2026-001
    estimate_date DATE NOT NULL,
    customer_name VARCHAR(255) NOT NULL,
    customer_phone VARCHAR(20),
    project_title VARCHAR(255),
    site_address TEXT,
    notes TEXT,
    total_items INTEGER NOT NULL DEFAULT 0,
    grand_total NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_estimate_number UNIQUE (business_id, estimate_number)
);

CREATE TABLE IF NOT EXISTS public.estimate_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    estimate_id UUID NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
    serial_no INTEGER NOT NULL DEFAULT 1,
    product_name VARCHAR(255) NOT NULL,
    quantity NUMERIC(15,3) NOT NULL DEFAULT 1.000,
    unit VARCHAR(50) NOT NULL DEFAULT 'Unit',
    rate NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 11. CUSTOMER LOYALTY & REWARD SETTINGS / TIERS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.reward_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    calculation_method VARCHAR(30) NOT NULL DEFAULT 'net_billed'
        CHECK (calculation_method IN ('net_billed', 'net_paid')),
    financial_year_start_month SMALLINT NOT NULL DEFAULT 4
        CHECK (financial_year_start_month BETWEEN 1 AND 12),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_reward_settings_business UNIQUE (business_id)
);

CREATE TABLE IF NOT EXISTS public.reward_tiers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    tier_name VARCHAR(100) NOT NULL,
    min_threshold NUMERIC(15,2) NOT NULL CHECK (min_threshold >= 0),
    reward_description TEXT NOT NULL DEFAULT '',
    reward_type VARCHAR(40) NOT NULL DEFAULT 'discount'
        CHECK (reward_type IN ('discount', 'gift', 'free_delivery', 'special_pricing', 'custom')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 12. AUDIT LOGS & EXCEL IMPORT BATCHES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    actor_name VARCHAR(255),
    action VARCHAR(50) NOT NULL, -- CREATE, UPDATE, VOID, APPROVE, REJECT, IMPORT, REVERSAL, etc.
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID,
    entity_label VARCHAR(255),
    old_values JSONB,
    new_values JSONB,
    reason TEXT,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL,
    file_hash VARCHAR(64),
    sheet_names TEXT[] NOT NULL,
    total_rows_detected INTEGER NOT NULL DEFAULT 0,
    imported_rows_count INTEGER NOT NULL DEFAULT 0,
    skipped_rows_count INTEGER NOT NULL DEFAULT 0,
    error_rows_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'in_progress'
        CHECK (status IN ('in_progress', 'completed', 'failed', 'dry_run')),
    summary_json JSONB,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES public.import_batches(id) ON DELETE CASCADE,
    sheet_name VARCHAR(50) NOT NULL,
    row_number INTEGER NOT NULL,
    raw_data JSONB NOT NULL,
    parsed_data JSONB,
    status VARCHAR(50) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('imported', 'flagged_warning', 'error', 'skipped', 'pending')),
    error_message TEXT,
    target_table VARCHAR(50),
    target_id UUID,
    is_duplicate BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_import_batch_sheet_row UNIQUE (batch_id, sheet_name, row_number)
);

-- ==============================================================================
-- 12B. MULTI-DEVICE ERP SYNC STORE
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.erp_sync_records (
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    collection_key VARCHAR(80) NOT NULL,
    record_id VARCHAR(180) NOT NULL,
    payload JSONB NOT NULL,
    sort_order BIGINT NOT NULL DEFAULT 0,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    PRIMARY KEY (business_id, collection_key, record_id)
);

-- ==============================================================================
-- 13. INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_business ON public.profiles(business_id);

CREATE INDEX IF NOT EXISTS idx_customers_business ON public.customers(business_id);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers(business_id, name);
CREATE INDEX IF NOT EXISTS idx_customers_is_unidentified ON public.customers(business_id, is_unidentified);

CREATE INDEX IF NOT EXISTS idx_bills_business_date ON public.bills(business_id, bill_date);
CREATE INDEX IF NOT EXISTS idx_bills_customer ON public.bills(customer_id);
CREATE INDEX IF NOT EXISTS idx_bills_category ON public.bills(business_id, bill_category);
CREATE INDEX IF NOT EXISTS idx_bills_status ON public.bills(business_id, status);
CREATE INDEX IF NOT EXISTS idx_bills_payment_status ON public.bills(payment_status);
CREATE INDEX IF NOT EXISTS idx_bills_number ON public.bills(bill_number);

CREATE INDEX IF NOT EXISTS idx_bill_items_bill_id ON public.bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_bill_items_category ON public.bill_items(item_category);

CREATE INDEX IF NOT EXISTS idx_cement_details_bill ON public.cement_details(bill_id);
CREATE INDEX IF NOT EXISTS idx_cement_details_type ON public.cement_details(cement_type);
CREATE INDEX IF NOT EXISTS idx_rod_details_bill ON public.rod_details(bill_id);
CREATE INDEX IF NOT EXISTS idx_daily_sale_details_bill ON public.daily_sale_details(bill_id);

CREATE INDEX IF NOT EXISTS idx_payments_business_date ON public.payments(business_id, payment_date);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_mode ON public.payments(payment_mode);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment ON public.payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_bill ON public.payment_allocations(bill_id);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_business_active ON public.business_bank_accounts(business_id, is_active);
CREATE INDEX IF NOT EXISTS idx_payment_receipts_customer_date ON public.payment_receipts(business_id, customer_id, receipt_date DESC);
CREATE INDEX IF NOT EXISTS idx_payment_entries_receipt ON public.payment_entries(receipt_id);
CREATE INDEX IF NOT EXISTS idx_payment_entries_mode_status ON public.payment_entries(business_id, payment_mode, payment_status);
CREATE INDEX IF NOT EXISTS idx_payment_entries_account ON public.payment_entries(receiving_account_id);
CREATE INDEX IF NOT EXISTS idx_payment_entries_cheque_status ON public.payment_entries(business_id, cheque_status) WHERE payment_mode = 'CHEQUE';
CREATE INDEX IF NOT EXISTS idx_cash_denominations_entry ON public.cash_denominations(payment_entry_id);
CREATE INDEX IF NOT EXISTS idx_payment_attachments_entry ON public.payment_attachments(payment_entry_id);

CREATE INDEX IF NOT EXISTS idx_returns_business_date ON public.sales_returns(business_id, return_date);
CREATE INDEX IF NOT EXISTS idx_returns_customer ON public.sales_returns(customer_id);
CREATE INDEX IF NOT EXISTS idx_returns_original_bill ON public.sales_returns(original_bill_id);
CREATE INDEX IF NOT EXISTS idx_returns_status ON public.sales_returns(status, is_verified);
CREATE INDEX IF NOT EXISTS idx_return_items_return_id ON public.return_items(return_id);

CREATE INDEX IF NOT EXISTS idx_suppliers_business ON public.suppliers(business_id);
CREATE INDEX IF NOT EXISTS idx_purchase_bills_business_date ON public.purchase_bills(business_id, purchase_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_bills_supplier ON public.purchase_bills(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_bill_items_bill ON public.purchase_bill_items(purchase_bill_id);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_business_date ON public.supplier_payments(business_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_supplier ON public.supplier_payments(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_pay_alloc_pay ON public.supplier_payment_allocations(supplier_payment_id);
CREATE INDEX IF NOT EXISTS idx_supplier_pay_alloc_bill ON public.supplier_payment_allocations(purchase_bill_id);
CREATE INDEX IF NOT EXISTS idx_purchase_returns_business_date ON public.purchase_returns(business_id, return_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_returns_supplier ON public.purchase_returns(supplier_id);

CREATE INDEX IF NOT EXISTS idx_cash_transactions_date ON public.cash_transactions(business_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_type ON public.cash_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_status ON public.cash_transactions(is_categorized, is_verified);

CREATE INDEX IF NOT EXISTS idx_estimates_business_date ON public.estimates(business_id, estimate_date DESC);
CREATE INDEX IF NOT EXISTS idx_estimate_items_estimate ON public.estimate_items(estimate_id);

CREATE INDEX IF NOT EXISTS idx_reward_tiers_business_active ON public.reward_tiers(business_id, is_active, min_threshold);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_erp_sync_records_biz_col ON public.erp_sync_records(business_id, collection_key, is_deleted);
CREATE INDEX IF NOT EXISTS idx_erp_sync_records_updated ON public.erp_sync_records(business_id, updated_at DESC);

-- ==============================================================================
-- 14. updated_at TRIGGERS
-- ==============================================================================
DO $$
DECLARE
    tbl TEXT;
    tables_with_updated_at TEXT[] := ARRAY[
        'businesses', 'profiles', 'cement_brands', 'rod_sizes', 'hardware_items',
        'payment_mode_options', 'business_bank_accounts', 'business_settings',
        'customers', 'bills', 'payments', 'payment_receipts', 'payment_entries',
        'sales_returns', 'suppliers', 'purchase_bills', 'supplier_payments',
        'purchase_returns', 'cash_transactions', 'estimates',
        'reward_settings', 'reward_tiers', 'erp_sync_records'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables_with_updated_at LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END $$;

-- ==============================================================================
-- 15. HELPER FUNCTIONS & ANALYTICS RPC
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.current_user_business_id()
RETURNS UUID AS $$
    SELECT business_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_payment_entry_confirmed(
    p_mode VARCHAR,
    p_status VARCHAR,
    p_cheque_status VARCHAR
) RETURNS BOOLEAN AS $$
BEGIN
    IF p_status = 'failed' THEN
        RETURN false;
    END IF;
    IF UPPER(COALESCE(p_mode, '')) = 'CHEQUE' THEN
        RETURN COALESCE(p_cheque_status, 'received') = 'cleared';
    END IF;
    RETURN p_status = 'confirmed';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.map_sales_summary_category(
    p_category TEXT,
    p_item_name TEXT DEFAULT ''
)
RETURNS VARCHAR(30) AS $$
DECLARE
    v_cat TEXT := LOWER(COALESCE(TRIM(p_category), ''));
    v_name TEXT := LOWER(COALESCE(TRIM(p_item_name), ''));
BEGIN
    IF v_cat IN ('cement') OR v_name LIKE '%cement%' THEN
        RETURN 'cement';
    ELSIF v_cat IN ('rod', 'steel', 'tmt') OR v_name LIKE '%tmt%' OR v_name LIKE '%rebar%' OR v_name LIKE '%steel%' OR v_name LIKE '%rod%' THEN
        RETURN 'steel';
    ELSIF v_cat IN ('daily', 'electric', 'electrical', 'electricals') OR v_name LIKE '%wire%' OR v_name LIKE '%switch%' OR v_name LIKE '%mcb%' OR v_name LIKE '%electric%' THEN
        RETURN 'electrical';
    ELSE
        RETURN 'other';
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.get_sales_summary_customer_aggregates(
    p_business_id UUID,
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL
)
RETURNS TABLE (
    customer_id UUID,
    customer_code VARCHAR,
    customer_name VARCHAR,
    phone VARCHAR,
    address TEXT,
    cement_total NUMERIC(15,2),
    steel_total NUMERIC(15,2),
    electrical_total NUMERIC(15,2),
    other_total NUMERIC(15,2),
    gross_purchase_total NUMERIC(15,2),
    returns_total NUMERIC(15,2),
    net_purchase_total NUMERIC(15,2),
    period_paid_total NUMERIC(15,2),
    bill_count BIGINT,
    last_purchase_date DATE
) AS $$
BEGIN
    IF auth.uid() IS NOT NULL AND p_business_id <> public.current_user_business_id() THEN
        RAISE EXCEPTION 'Access denied for business %', p_business_id;
    END IF;

    RETURN QUERY
    WITH period_bills AS (
        SELECT b.id, b.customer_id, b.bill_category::TEXT AS bill_cat, b.bill_date, b.total_amount
        FROM public.bills b
        WHERE b.business_id = p_business_id
          AND b.status = 'posted'
          AND (p_start_date IS NULL OR b.bill_date >= p_start_date)
          AND (p_end_date IS NULL OR b.bill_date <= p_end_date)
    ),
    bill_item_buckets AS (
        SELECT
            pb.customer_id,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(NULLIF(bi.item_category, ''), pb.bill_cat), bi.item_name) = 'cement' THEN bi.total_amount ELSE 0 END) AS item_cement,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(NULLIF(bi.item_category, ''), pb.bill_cat), bi.item_name) = 'steel' THEN bi.total_amount ELSE 0 END) AS item_steel,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(NULLIF(bi.item_category, ''), pb.bill_cat), bi.item_name) = 'electrical' THEN bi.total_amount ELSE 0 END) AS item_electrical,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(NULLIF(bi.item_category, ''), pb.bill_cat), bi.item_name) = 'other' THEN bi.total_amount ELSE 0 END) AS item_other
        FROM period_bills pb
        LEFT JOIN public.bill_items bi ON bi.bill_id = pb.id AND bi.unit <> 'SERVICE'
        GROUP BY pb.customer_id
    ),
    bill_totals AS (
        SELECT
            pb.customer_id,
            COUNT(*)::BIGINT AS bill_count,
            COALESCE(SUM(pb.total_amount), 0)::NUMERIC(15,2) AS gross_total,
            MAX(pb.bill_date) AS last_purchase_date
        FROM period_bills pb
        GROUP BY pb.customer_id
    ),
    period_returns AS (
        SELECT
            sr.customer_id,
            COALESCE(SUM(COALESCE(sr.total_amount, 0)), 0)::NUMERIC(15,2) AS returns_total,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, sr.return_category::TEXT, ''), sr.reason) = 'cement' THEN COALESCE(sr.total_amount, 0) ELSE 0 END) AS ret_cement,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, sr.return_category::TEXT, ''), sr.reason) = 'steel' THEN COALESCE(sr.total_amount, 0) ELSE 0 END) AS ret_steel,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, sr.return_category::TEXT, ''), sr.reason) = 'electrical' THEN COALESCE(sr.total_amount, 0) ELSE 0 END) AS ret_electrical,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, sr.return_category::TEXT, ''), sr.reason) = 'other' THEN COALESCE(sr.total_amount, 0) ELSE 0 END) AS ret_other
        FROM public.sales_returns sr
        LEFT JOIN public.bills ob ON ob.id = sr.original_bill_id
        WHERE sr.business_id = p_business_id
          AND (sr.status = 'approved' OR sr.is_verified = true)
          AND sr.status NOT IN ('voided', 'rejected')
          AND (p_start_date IS NULL OR sr.return_date >= p_start_date)
          AND (p_end_date IS NULL OR sr.return_date <= p_end_date)
        GROUP BY sr.customer_id
    ),
    period_payments AS (
        SELECT
            p.customer_id,
            COALESCE(SUM(p.amount), 0)::NUMERIC(15,2) AS paid_total
        FROM public.payments p
        WHERE p.business_id = p_business_id
          AND p.status = 'posted'
          AND (p_start_date IS NULL OR p.payment_date >= p_start_date)
          AND (p_end_date IS NULL OR p.payment_date <= p_end_date)
        GROUP BY p.customer_id
    )
    SELECT
        c.id AS customer_id,
        c.code AS customer_code,
        c.name AS customer_name,
        c.phone,
        c.address,
        (COALESCE(bib.item_cement, 0) - COALESCE(pr.ret_cement, 0))::NUMERIC(15,2) AS cement_total,
        (COALESCE(bib.item_steel, 0) - COALESCE(pr.ret_steel, 0))::NUMERIC(15,2) AS steel_total,
        (COALESCE(bib.item_electrical, 0) - COALESCE(pr.ret_electrical, 0))::NUMERIC(15,2) AS electrical_total,
        (COALESCE(bib.item_other, 0) - COALESCE(pr.ret_other, 0))::NUMERIC(15,2) AS other_total,
        COALESCE(bt.gross_total, 0)::NUMERIC(15,2) AS gross_purchase_total,
        COALESCE(pr.returns_total, 0)::NUMERIC(15,2) AS returns_total,
        (COALESCE(bt.gross_total, 0) - COALESCE(pr.returns_total, 0))::NUMERIC(15,2) AS net_purchase_total,
        COALESCE(pp.paid_total, 0)::NUMERIC(15,2) AS period_paid_total,
        COALESCE(bt.bill_count, 0)::BIGINT AS bill_count,
        bt.last_purchase_date
    FROM public.customers c
    LEFT JOIN bill_item_buckets bib ON bib.customer_id = c.id
    LEFT JOIN bill_totals bt ON bt.customer_id = c.id
    LEFT JOIN period_returns pr ON pr.customer_id = c.id
    LEFT JOIN period_payments pp ON pp.customer_id = c.id
    WHERE c.business_id = p_business_id
      AND (COALESCE(bt.bill_count, 0) > 0 OR COALESCE(pr.returns_total, 0) > 0 OR COALESCE(pp.paid_total, 0) > 0)
    ORDER BY net_purchase_total DESC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY INVOKER;

-- ==============================================================================
-- 16. ROW LEVEL SECURITY (RLS) - ENABLE ON ALL TABLES
-- ==============================================================================
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cement_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rod_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hardware_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_mode_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upi_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cement_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rod_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_sale_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_denominations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estimate_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_sync_records ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- 17. RLS POLICIES (Idempotent DROP + CREATE)
-- ==============================================================================

-- Businesses
DROP POLICY IF EXISTS "Users can view own business" ON public.businesses;
CREATE POLICY "Users can view own business" ON public.businesses
    FOR SELECT USING (id = public.current_user_business_id());

DROP POLICY IF EXISTS "Owners and Admins can update own business" ON public.businesses;
CREATE POLICY "Owners and Admins can update own business" ON public.businesses
    FOR UPDATE USING (
        id = public.current_user_business_id()
        AND public.current_user_role() IN ('owner', 'admin')
    );

-- Profiles
DROP POLICY IF EXISTS "Users can view profiles in own business" ON public.profiles;
CREATE POLICY "Users can view profiles in own business" ON public.profiles
    FOR SELECT USING (id = auth.uid() OR business_id = public.current_user_business_id());

DROP POLICY IF EXISTS "Users can update own last_login" ON public.profiles;
CREATE POLICY "Users can update own last_login" ON public.profiles
    FOR UPDATE USING (id = auth.uid())
    WITH CHECK (
        id = auth.uid()
        AND business_id = public.current_user_business_id()
        AND role = public.current_user_role()
    );

DROP POLICY IF EXISTS "Owners and Admins can manage profiles in own business" ON public.profiles;
CREATE POLICY "Owners and Admins can manage profiles in own business" ON public.profiles
    FOR ALL USING (
        business_id = public.current_user_business_id()
        AND public.current_user_role() IN ('owner', 'admin')
    )
    WITH CHECK (
        business_id = public.current_user_business_id()
        AND public.current_user_role() IN ('owner', 'admin')
    );

-- Master Catalogs (Cement Brands, Rod Sizes, Hardware Items, Payment Modes, Expense Categories, Bank Accounts, UPI Providers, Settings)
DROP POLICY IF EXISTS "Users view cement brands" ON public.cement_brands;
CREATE POLICY "Users view cement brands" ON public.cement_brands
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Admins and Owners manage cement brands" ON public.cement_brands;
CREATE POLICY "Admins and Owners manage cement brands" ON public.cement_brands
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'));

DROP POLICY IF EXISTS "Users view rod sizes" ON public.rod_sizes;
CREATE POLICY "Users view rod sizes" ON public.rod_sizes
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Admins and Owners manage rod sizes" ON public.rod_sizes;
CREATE POLICY "Admins and Owners manage rod sizes" ON public.rod_sizes
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'));

DROP POLICY IF EXISTS "Users view hardware items" ON public.hardware_items;
CREATE POLICY "Users view hardware items" ON public.hardware_items
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Admins and Owners manage hardware items" ON public.hardware_items;
CREATE POLICY "Admins and Owners manage hardware items" ON public.hardware_items
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'));

DROP POLICY IF EXISTS "Users view payment modes" ON public.payment_mode_options;
CREATE POLICY "Users view payment modes" ON public.payment_mode_options
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Admins and Owners manage payment modes" ON public.payment_mode_options;
CREATE POLICY "Admins and Owners manage payment modes" ON public.payment_mode_options
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Users view bank accounts in own business" ON public.business_bank_accounts;
CREATE POLICY "Users view bank accounts in own business" ON public.business_bank_accounts
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Admins manage bank accounts" ON public.business_bank_accounts;
CREATE POLICY "Owners and Admins manage bank accounts" ON public.business_bank_accounts
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Users view upi providers in own business" ON public.upi_providers;
CREATE POLICY "Users view upi providers in own business" ON public.upi_providers
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Admins manage upi providers" ON public.upi_providers;
CREATE POLICY "Owners and Admins manage upi providers" ON public.upi_providers
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Users view expense categories" ON public.expense_categories;
CREATE POLICY "Users view expense categories" ON public.expense_categories
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Admins and Owners manage expense categories" ON public.expense_categories;
CREATE POLICY "Admins and Owners manage expense categories" ON public.expense_categories
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin', 'manager'));

DROP POLICY IF EXISTS "Users view business settings" ON public.business_settings;
CREATE POLICY "Users view business settings" ON public.business_settings
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Admins manage business settings" ON public.business_settings;
CREATE POLICY "Owners and Admins manage business settings" ON public.business_settings
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

-- Customers & Opening Balances
DROP POLICY IF EXISTS "Users can manage customers in own business" ON public.customers;
CREATE POLICY "Users can manage customers in own business" ON public.customers
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

DROP POLICY IF EXISTS "Users can manage customer opening balances" ON public.customer_opening_balances;
CREATE POLICY "Users can manage customer opening balances" ON public.customer_opening_balances
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

-- Bills & Line Item Details
DROP POLICY IF EXISTS "Users can view bills in own business" ON public.bills;
CREATE POLICY "Users can view bills in own business" ON public.bills
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Staff can insert bills in own business" ON public.bills;
CREATE POLICY "Staff can insert bills in own business" ON public.bills
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin', 'operator'));
DROP POLICY IF EXISTS "Managers Owners Admins can update bills" ON public.bills;
CREATE POLICY "Managers Owners Admins can update bills" ON public.bills
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users manage bill items via own business bills" ON public.bill_items;
CREATE POLICY "Users manage bill items via own business bills" ON public.bill_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = bill_items.bill_id AND b.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = bill_items.bill_id AND b.business_id = public.current_user_business_id())
    );

DROP POLICY IF EXISTS "Users manage cement details via own business bills" ON public.cement_details;
CREATE POLICY "Users manage cement details via own business bills" ON public.cement_details
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = cement_details.bill_id AND b.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = cement_details.bill_id AND b.business_id = public.current_user_business_id())
    );

DROP POLICY IF EXISTS "Users manage rod details via own business bills" ON public.rod_details;
CREATE POLICY "Users manage rod details via own business bills" ON public.rod_details
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = rod_details.bill_id AND b.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = rod_details.bill_id AND b.business_id = public.current_user_business_id())
    );

DROP POLICY IF EXISTS "Users manage daily sale details via own business bills" ON public.daily_sale_details;
CREATE POLICY "Users manage daily sale details via own business bills" ON public.daily_sale_details
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = daily_sale_details.bill_id AND b.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.bills b WHERE b.id = daily_sale_details.bill_id AND b.business_id = public.current_user_business_id())
    );

-- Payments, Allocations, Receipts, Entries, Denominations & Attachments
DROP POLICY IF EXISTS "Users can view payments in own business" ON public.payments;
CREATE POLICY "Users can view payments in own business" ON public.payments
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users can insert payments in own business" ON public.payments;
CREATE POLICY "Users can insert payments in own business" ON public.payments
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin', 'operator'));
DROP POLICY IF EXISTS "Owners and Managers can manage payments" ON public.payments;
CREATE POLICY "Owners and Managers can manage payments" ON public.payments
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users manage payment allocations in own business" ON public.payment_allocations;
CREATE POLICY "Users manage payment allocations in own business" ON public.payment_allocations
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

DROP POLICY IF EXISTS "Users view payment receipts in own business" ON public.payment_receipts;
CREATE POLICY "Users view payment receipts in own business" ON public.payment_receipts
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users insert payment receipts in own business" ON public.payment_receipts;
CREATE POLICY "Users insert payment receipts in own business" ON public.payment_receipts
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Managers update payment receipts" ON public.payment_receipts;
CREATE POLICY "Owners and Managers update payment receipts" ON public.payment_receipts
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users view payment entries in own business" ON public.payment_entries;
CREATE POLICY "Users view payment entries in own business" ON public.payment_entries
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users insert payment entries in own business" ON public.payment_entries;
CREATE POLICY "Users insert payment entries in own business" ON public.payment_entries
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Managers update payment entries" ON public.payment_entries;
CREATE POLICY "Owners and Managers update payment entries" ON public.payment_entries
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users manage cash denominations via own business entries" ON public.cash_denominations;
CREATE POLICY "Users manage cash denominations via own business entries" ON public.cash_denominations
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.payment_entries pe WHERE pe.id = cash_denominations.payment_entry_id AND pe.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.payment_entries pe WHERE pe.id = cash_denominations.payment_entry_id AND pe.business_id = public.current_user_business_id())
    );

DROP POLICY IF EXISTS "Users view payment attachments in own business" ON public.payment_attachments;
CREATE POLICY "Users view payment attachments in own business" ON public.payment_attachments
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users insert payment attachments in own business" ON public.payment_attachments;
CREATE POLICY "Users insert payment attachments in own business" ON public.payment_attachments
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());

-- Sales Returns & Return Items
DROP POLICY IF EXISTS "Users can view returns in own business" ON public.sales_returns;
CREATE POLICY "Users can view returns in own business" ON public.sales_returns
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users can create returns" ON public.sales_returns;
CREATE POLICY "Users can create returns" ON public.sales_returns
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Managers can approve/modify returns" ON public.sales_returns;
CREATE POLICY "Owners and Managers can approve/modify returns" ON public.sales_returns
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users manage return items via own business returns" ON public.return_items;
CREATE POLICY "Users manage return items via own business returns" ON public.return_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.sales_returns sr WHERE sr.id = return_items.return_id AND sr.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.sales_returns sr WHERE sr.id = return_items.return_id AND sr.business_id = public.current_user_business_id())
    );

-- Suppliers, Purchase Bills, Supplier Payments & Purchase Returns
DROP POLICY IF EXISTS "Users manage suppliers in own business" ON public.suppliers;
CREATE POLICY "Users manage suppliers in own business" ON public.suppliers
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

DROP POLICY IF EXISTS "Users view purchase bills in own business" ON public.purchase_bills;
CREATE POLICY "Users view purchase bills in own business" ON public.purchase_bills
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Staff insert purchase bills in own business" ON public.purchase_bills;
CREATE POLICY "Staff insert purchase bills in own business" ON public.purchase_bills
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin', 'operator'));
DROP POLICY IF EXISTS "Managers Owners Admins update purchase bills" ON public.purchase_bills;
CREATE POLICY "Managers Owners Admins update purchase bills" ON public.purchase_bills
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users manage purchase bill items via own business bills" ON public.purchase_bill_items;
CREATE POLICY "Users manage purchase bill items via own business bills" ON public.purchase_bill_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.purchase_bills pb WHERE pb.id = purchase_bill_items.purchase_bill_id AND pb.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.purchase_bills pb WHERE pb.id = purchase_bill_items.purchase_bill_id AND pb.business_id = public.current_user_business_id())
    );

DROP POLICY IF EXISTS "Users view supplier payments in own business" ON public.supplier_payments;
CREATE POLICY "Users view supplier payments in own business" ON public.supplier_payments
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users insert supplier payments in own business" ON public.supplier_payments;
CREATE POLICY "Users insert supplier payments in own business" ON public.supplier_payments
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin', 'operator'));
DROP POLICY IF EXISTS "Managers Owners Admins update supplier payments" ON public.supplier_payments;
CREATE POLICY "Managers Owners Admins update supplier payments" ON public.supplier_payments
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

DROP POLICY IF EXISTS "Users manage supplier payment allocations" ON public.supplier_payment_allocations;
CREATE POLICY "Users manage supplier payment allocations" ON public.supplier_payment_allocations
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

DROP POLICY IF EXISTS "Users manage purchase returns in own business" ON public.purchase_returns;
CREATE POLICY "Users manage purchase returns in own business" ON public.purchase_returns
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

-- Cash Transactions
DROP POLICY IF EXISTS "Users can view cash transactions" ON public.cash_transactions;
CREATE POLICY "Users can view cash transactions" ON public.cash_transactions
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Users can insert cash transactions" ON public.cash_transactions;
CREATE POLICY "Users can insert cash transactions" ON public.cash_transactions
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners and Managers can verify/categorize cash transactions" ON public.cash_transactions;
CREATE POLICY "Owners and Managers can verify/categorize cash transactions" ON public.cash_transactions
    FOR UPDATE USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));

-- House Estimates
DROP POLICY IF EXISTS "Users manage estimates in own business" ON public.estimates;
CREATE POLICY "Users manage estimates in own business" ON public.estimates
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

DROP POLICY IF EXISTS "Users manage estimate items via own business estimates" ON public.estimate_items;
CREATE POLICY "Users manage estimate items via own business estimates" ON public.estimate_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.estimates e WHERE e.id = estimate_items.estimate_id AND e.business_id = public.current_user_business_id())
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.estimates e WHERE e.id = estimate_items.estimate_id AND e.business_id = public.current_user_business_id())
    );

-- Reward Settings & Reward Tiers
DROP POLICY IF EXISTS "Users can view reward settings in own business" ON public.reward_settings;
CREATE POLICY "Users can view reward settings in own business" ON public.reward_settings
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners can manage reward settings in own business" ON public.reward_settings;
CREATE POLICY "Owners can manage reward settings in own business" ON public.reward_settings
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Users can view reward tiers in own business" ON public.reward_tiers;
CREATE POLICY "Users can view reward tiers in own business" ON public.reward_tiers
    FOR SELECT USING (business_id = public.current_user_business_id());
DROP POLICY IF EXISTS "Owners can manage reward tiers in own business" ON public.reward_tiers;
CREATE POLICY "Owners can manage reward tiers in own business" ON public.reward_tiers
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

-- Audit Logs
DROP POLICY IF EXISTS "Owners can view audit logs" ON public.audit_logs;
CREATE POLICY "Owners can view audit logs" ON public.audit_logs
    FOR SELECT USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'manager', 'admin'));
DROP POLICY IF EXISTS "System can insert audit logs" ON public.audit_logs;
CREATE POLICY "System can insert audit logs" ON public.audit_logs
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());

-- Import Batches & Rows
DROP POLICY IF EXISTS "Owners can manage import batches" ON public.import_batches;
CREATE POLICY "Owners can manage import batches" ON public.import_batches
    FOR ALL USING (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'))
    WITH CHECK (business_id = public.current_user_business_id() AND public.current_user_role() IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Owners can manage import rows" ON public.import_rows;
CREATE POLICY "Owners can manage import rows" ON public.import_rows
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.import_batches b
            WHERE b.id = import_rows.batch_id
              AND b.business_id = public.current_user_business_id()
              AND public.current_user_role() IN ('owner', 'admin')
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.import_batches b
            WHERE b.id = import_rows.batch_id
              AND b.business_id = public.current_user_business_id()
              AND public.current_user_role() IN ('owner', 'admin')
        )
    );

-- Multi-Device ERP Sync Records
DROP POLICY IF EXISTS "Users can sync ERP records in own business" ON public.erp_sync_records;
CREATE POLICY "Users can sync ERP records in own business" ON public.erp_sync_records
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

-- ==============================================================================
-- 18. SCHEMA, TABLE, SEQUENCE & FUNCTION PRIVILEGES
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;
