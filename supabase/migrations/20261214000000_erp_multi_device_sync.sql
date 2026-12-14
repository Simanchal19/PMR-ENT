-- ==============================================================================
-- MULTI-DEVICE ERP DATA SYNC TABLE
-- Stores per-record state for all ERP modules so changes on any device
-- immediately sync across all devices in the same business.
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

CREATE INDEX IF NOT EXISTS idx_erp_sync_records_biz_col
    ON public.erp_sync_records(business_id, collection_key, is_deleted);

CREATE INDEX IF NOT EXISTS idx_erp_sync_records_updated
    ON public.erp_sync_records(business_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_erp_sync_records_updated_at ON public.erp_sync_records;
CREATE TRIGGER trg_erp_sync_records_updated_at
    BEFORE UPDATE ON public.erp_sync_records
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.erp_sync_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can sync ERP records in own business" ON public.erp_sync_records;
CREATE POLICY "Users can sync ERP records in own business" ON public.erp_sync_records
    FOR ALL USING (business_id = public.current_user_business_id())
    WITH CHECK (business_id = public.current_user_business_id());

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.erp_sync_records TO authenticated;
GRANT ALL ON public.erp_sync_records TO service_role;

NOTIFY pgrst, 'reload schema';
