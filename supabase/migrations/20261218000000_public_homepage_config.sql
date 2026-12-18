-- ==============================================================================
-- PUBLIC HOMEPAGE CONFIGURATION POLICY
-- Allows anonymous visitors to read ONLY the public_homepage_config setting
-- while keeping all other business_settings restricted to authenticated staff.
-- ==============================================================================

DROP POLICY IF EXISTS "Public can read public homepage config" ON public.business_settings;
CREATE POLICY "Public can read public homepage config" ON public.business_settings
    FOR SELECT
    USING (setting_key = 'public_homepage_config');

GRANT SELECT ON public.business_settings TO anon;

NOTIFY pgrst, 'reload schema';
