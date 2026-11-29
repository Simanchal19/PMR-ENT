-- ==============================================================================
-- SHRI SAHU SONS / THE PRAMOD MAHARAJ ENTERPRISES ERP
-- SALES SUMMARY, CATEGORY ANALYTICS & CUSTOMER LOYALTY REWARD SYSTEM
-- ==============================================================================
-- Notes:
-- - Preserves all existing tables, relationships, and RLS policies.
-- - Adds configurable reward_settings & reward_tiers tables with strict RBAC RLS.
-- - Adds indexed SQL views and a parameterized RPC function for Sales Summary.

-- 1. Update bill_category enum safely if any newer ERP categories exist in production
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bill_category') THEN
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'mix';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'plumbing';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'hardware';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'paints';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'machinery';
        ALTER TYPE public.bill_category ADD VALUE IF NOT EXISTS 'ceramic';
    END IF;
END $$;

-- 2. Performance Indexes on Line Items & Returns for Sales Summary Aggregations
CREATE INDEX IF NOT EXISTS idx_bill_items_bill_id ON public.bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_bill_items_category ON public.bill_items(item_category);
CREATE INDEX IF NOT EXISTS idx_sales_returns_original_bill ON public.sales_returns(original_bill_id);

-- 3. Reward Configuration & Tier Tables
CREATE TABLE IF NOT EXISTS public.reward_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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

CREATE INDEX IF NOT EXISTS idx_reward_tiers_business_active
    ON public.reward_tiers(business_id, is_active, min_threshold);

-- 4. Row Level Security (RLS) for Reward Tables
ALTER TABLE public.reward_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view reward settings in own business" ON public.reward_settings
    FOR SELECT USING (business_id = public.current_user_business_id());

CREATE POLICY "Owners can manage reward settings in own business" ON public.reward_settings
    FOR ALL USING (
        business_id = public.current_user_business_id() AND
        public.current_user_role() = 'owner'
    )
    WITH CHECK (
        business_id = public.current_user_business_id() AND
        public.current_user_role() = 'owner'
    );

CREATE POLICY "Users can view reward tiers in own business" ON public.reward_tiers
    FOR SELECT USING (business_id = public.current_user_business_id());

CREATE POLICY "Owners can manage reward tiers in own business" ON public.reward_tiers
    FOR ALL USING (
        business_id = public.current_user_business_id() AND
        public.current_user_role() = 'owner'
    )
    WITH CHECK (
        business_id = public.current_user_business_id() AND
        public.current_user_role() = 'owner'
    );

-- 5. Category Normalization Helper for Line Items & Returns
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

-- 6. Optimized RPC for Date-Filtered Customer & Category Sales Summary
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
    -- Enforce tenant isolation when invoked with an authenticated JWT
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
            COALESCE(SUM(sr.total_amount), 0)::NUMERIC(15,2) AS returns_total,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, ''), sr.reason) = 'cement' THEN sr.total_amount ELSE 0 END) AS ret_cement,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, ''), sr.reason) = 'steel' THEN sr.total_amount ELSE 0 END) AS ret_steel,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, ''), sr.reason) = 'electrical' THEN sr.total_amount ELSE 0 END) AS ret_electrical,
            SUM(CASE WHEN public.map_sales_summary_category(COALESCE(ob.bill_category::TEXT, ''), sr.reason) = 'other' THEN sr.total_amount ELSE 0 END) AS ret_other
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
