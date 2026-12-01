-- ==============================================================================
-- SHRI SAHU SONS ERP - ADVANCED PAYMENT COLLECTION & DENOMINATION RECEIPTS
-- Normalized Schema Migration (Non-destructive & Backward Compatible)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. BUSINESS BANK ACCOUNTS (Owner/Admin Managed)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_bank_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    bank_name VARCHAR(120) NOT NULL,
    account_display_name VARCHAR(150) NOT NULL,
    account_number_masked VARCHAR(30) NOT NULL, -- Masked display only e.g. XXXX-4821
    account_type VARCHAR(40) NOT NULL DEFAULT 'current' CHECK (account_type IN ('current', 'savings', 'overdraft', 'cc', 'other')),
    ifsc_code VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_bank_account_display UNIQUE (business_id, account_display_name)
);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_business_active
    ON public.business_bank_accounts (business_id, is_active);

-- ------------------------------------------------------------------------------
-- 2. UPI PROVIDER OPTIONS (Owner/Admin Manageable)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.upi_providers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_business_upi_provider UNIQUE (business_id, name)
);

-- ------------------------------------------------------------------------------
-- 3. PAYMENT RECEIPTS HEADER (Linked safely to legacy public.payments)
-- ------------------------------------------------------------------------------
-- Preserve existing public.payments rows & add summary tracking columns safely.
ALTER TABLE public.payments
    ADD COLUMN IF NOT EXISTS confirmed_amount NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS pending_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS allocation_status VARCHAR(30) NOT NULL DEFAULT 'unallocated'
        CHECK (allocation_status IN ('unallocated', 'partially_allocated', 'fully_allocated', 'pending_confirmation'));

UPDATE public.payments
SET confirmed_amount = amount
WHERE confirmed_amount IS NULL;

CREATE TABLE IF NOT EXISTS public.payment_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_payment_receipts_number UNIQUE (business_id, receipt_number)
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_customer_date
    ON public.payment_receipts (business_id, customer_id, receipt_date DESC);

-- ------------------------------------------------------------------------------
-- 4. PAYMENT ENTRIES (Multi-mode split lines inside one Payment Receipt)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    receipt_id UUID NOT NULL REFERENCES public.payment_receipts(id) ON DELETE CASCADE,
    payment_mode VARCHAR(50) NOT NULL CHECK (
        payment_mode IN (
            'CASH', 'UPI', 'BANK_TRANSFER', 'CREDIT_CARD', 'DEBIT_CARD',
            'CHEQUE', 'NEFT', 'RTGS', 'IMPS', 'OTHER', 'CC UPI', 'SBI'
        )
    ),
    amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
    payment_status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (
        payment_status IN ('pending', 'confirmed', 'failed')
    ),
    -- Cheque-specific lifecycle status; ONLY 'cleared' counts as cleared bank money
    cheque_status VARCHAR(20) CHECK (
        cheque_status IS NULL OR cheque_status IN ('received', 'deposited', 'cleared', 'bounced')
    ),
    cheque_number VARCHAR(40),
    cheque_date DATE,
    deposit_date DATE,
    cleared_at DATE,

    -- Transaction / Bank / UPI / Card metadata (never store full card PAN, CVV or PIN)
    transaction_reference VARCHAR(120),
    receiving_account_id UUID REFERENCES public.business_bank_accounts(id) ON DELETE SET NULL,
    bank_name VARCHAR(120),
    transfer_type VARCHAR(20) CHECK (
        transfer_type IS NULL OR transfer_type IN ('NEFT', 'RTGS', 'IMPS', 'OTHER')
    ),
    provider VARCHAR(100), -- UPI Provider (PhonePe, Google Pay, etc.) or POS provider
    upi_id VARCHAR(120),
    card_type VARCHAR(20) CHECK (card_type IS NULL OR card_type IN ('debit', 'credit')),
    card_network VARCHAR(30) CHECK (card_network IS NULL OR card_network IN ('Visa', 'Mastercard', 'RuPay', 'Other')),
    payment_date TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    coins_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (coins_amount >= 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payment_entries_receipt
    ON public.payment_entries (receipt_id);
CREATE INDEX IF NOT EXISTS idx_payment_entries_mode_status
    ON public.payment_entries (business_id, payment_mode, payment_status);
CREATE INDEX IF NOT EXISTS idx_payment_entries_account
    ON public.payment_entries (receiving_account_id);
CREATE INDEX IF NOT EXISTS idx_payment_entries_cheque_status
    ON public.payment_entries (business_id, cheque_status)
    WHERE payment_mode = 'CHEQUE';

-- ------------------------------------------------------------------------------
-- 5. CASH DENOMINATIONS (Note-wise breakdown for CASH payment entries)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cash_denominations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_entry_id UUID NOT NULL REFERENCES public.payment_entries(id) ON DELETE CASCADE,
    denomination INTEGER NOT NULL CHECK (denomination IN (500, 200, 100, 50, 20, 10)),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    subtotal NUMERIC(15,2) GENERATED ALWAYS AS (denomination * quantity) STORED,
    CONSTRAINT uq_entry_denomination UNIQUE (payment_entry_id, denomination)
);

CREATE INDEX IF NOT EXISTS idx_cash_denominations_entry
    ON public.cash_denominations (payment_entry_id);

-- ------------------------------------------------------------------------------
-- 6. PAYMENT ATTACHMENTS (Optional UPI / Cheque / Transfer Proof)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    payment_entry_id UUID NOT NULL REFERENCES public.payment_entries(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    mime_type VARCHAR(100),
    file_size_bytes INTEGER CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payment_attachments_entry
    ON public.payment_attachments (payment_entry_id);

-- ------------------------------------------------------------------------------
-- 7. CONFIRMED AMOUNT HELPER FUNCTION
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.business_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upi_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_denominations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view bank accounts in own business" ON public.business_bank_accounts
    FOR SELECT USING (business_id = public.current_user_business_id());
CREATE POLICY "Owners and Admins manage bank accounts" ON public.business_bank_accounts
    FOR ALL USING (
        business_id = public.current_user_business_id() AND
        public.current_user_role() IN ('owner', 'admin')
    );

CREATE POLICY "Users view upi providers in own business" ON public.upi_providers
    FOR SELECT USING (business_id = public.current_user_business_id());
CREATE POLICY "Owners and Admins manage upi providers" ON public.upi_providers
    FOR ALL USING (
        business_id = public.current_user_business_id() AND
        public.current_user_role() IN ('owner', 'admin')
    );

CREATE POLICY "Users view payment receipts in own business" ON public.payment_receipts
    FOR SELECT USING (business_id = public.current_user_business_id());
CREATE POLICY "Users insert payment receipts in own business" ON public.payment_receipts
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
CREATE POLICY "Owners and Managers update payment receipts" ON public.payment_receipts
    FOR UPDATE USING (
        business_id = public.current_user_business_id() AND
        public.current_user_role() IN ('owner', 'manager', 'admin')
    );

CREATE POLICY "Users view payment entries in own business" ON public.payment_entries
    FOR SELECT USING (business_id = public.current_user_business_id());
CREATE POLICY "Users insert payment entries in own business" ON public.payment_entries
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
CREATE POLICY "Owners and Managers update payment entries" ON public.payment_entries
    FOR UPDATE USING (
        business_id = public.current_user_business_id() AND
        public.current_user_role() IN ('owner', 'manager', 'admin')
    );

CREATE POLICY "Users manage cash denominations via own business entries" ON public.cash_denominations
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.payment_entries pe
            WHERE pe.id = cash_denominations.payment_entry_id
              AND pe.business_id = public.current_user_business_id()
        )
    );

CREATE POLICY "Users view payment attachments in own business" ON public.payment_attachments
    FOR SELECT USING (business_id = public.current_user_business_id());
CREATE POLICY "Users insert payment attachments in own business" ON public.payment_attachments
    FOR INSERT WITH CHECK (business_id = public.current_user_business_id());
