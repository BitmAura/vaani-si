-- ==============================================================================
-- 028: GEO profiles + ACTIVE membership helpers + client RLS (live-safe)
-- Applied on project vanni-si (qwmxgqpmcbuvkhrsbibz)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_active_org_member(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NULLIF(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR auth.role() = 'service_role' THEN
    RETURN TRUE;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = target_org_id
      AND user_id = auth.uid()
      AND status = 'ACTIVE'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(org_id UUID, required_role VARCHAR)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role VARCHAR;
BEGIN
  IF NULLIF(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR auth.role() = 'service_role' THEN
    RETURN TRUE;
  END IF;

  SELECT role INTO user_role
  FROM public.organization_members
  WHERE organization_id = org_id
    AND user_id = auth.uid()
    AND status = 'ACTIVE';

  IF user_role IS NULL THEN
    RETURN FALSE;
  END IF;

  IF required_role = 'VIEWER' THEN
    RETURN user_role IN ('OWNER', 'ADMIN', 'MANAGER', 'VIEWER');
  ELSIF required_role = 'MANAGER' THEN
    RETURN user_role IN ('OWNER', 'ADMIN', 'MANAGER');
  ELSIF required_role = 'ADMIN' THEN
    RETURN user_role IN ('OWNER', 'ADMIN');
  ELSIF required_role = 'OWNER' THEN
    RETURN user_role = 'OWNER';
  END IF;

  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_org(lookup_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_active_org_member(lookup_org_id);
$$;

CREATE TABLE IF NOT EXISTS public.geo_profiles (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    industry TEXT NOT NULL DEFAULT 'GENERAL',
    tagline TEXT,
    description TEXT,
    url TEXT,
    telephone TEXT,
    address JSONB NOT NULL DEFAULT '{}'::jsonb,
    opening_hours TEXT,
    price_range TEXT,
    doctors_or_team JSONB NOT NULL DEFAULT '[]'::jsonb,
    services JSONB NOT NULL DEFAULT '[]'::jsonb,
    faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
    geo_enabled BOOLEAN NOT NULL DEFAULT false,
    voice_enabled BOOLEAN NOT NULL DEFAULT true,
    subscription_status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT'
        CHECK (subscription_status IN ('ACTIVE', 'PAST_DUE', 'CANCELLED', 'TRIAL', 'PENDING_PAYMENT')),
    pending_checkout JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_geo_profiles_org ON public.geo_profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_geo_profiles_subscription ON public.geo_profiles(subscription_status);

ALTER TABLE public.geo_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS geo_profiles_select_member ON public.geo_profiles;
CREATE POLICY geo_profiles_select_member ON public.geo_profiles
    FOR SELECT USING (
        organization_id IS NULL
        OR public.is_active_org_member(organization_id)
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS geo_profiles_write_admin ON public.geo_profiles;
CREATE POLICY geo_profiles_write_admin ON public.geo_profiles
    FOR ALL USING (
        auth.role() = 'service_role'
        OR (
            organization_id IS NOT NULL
            AND public.has_org_role(organization_id, 'ADMIN')
        )
    )
    WITH CHECK (
        auth.role() = 'service_role'
        OR (
            organization_id IS NOT NULL
            AND public.has_org_role(organization_id, 'ADMIN')
        )
    );

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_members_select ON public.organization_members;
CREATE POLICY org_members_select ON public.organization_members
    FOR SELECT USING (
        public.is_active_org_member(organization_id)
        OR user_id = auth.uid()
        OR auth.role() = 'service_role'
    );
DROP POLICY IF EXISTS org_members_admin_write ON public.organization_members;
CREATE POLICY org_members_admin_write ON public.organization_members
    FOR ALL USING (
        auth.role() = 'service_role'
        OR public.has_org_role(organization_id, 'ADMIN')
    )
    WITH CHECK (
        auth.role() = 'service_role'
        OR public.has_org_role(organization_id, 'ADMIN')
    );

DROP POLICY IF EXISTS org_select_members ON public.organizations;
CREATE POLICY org_select_members ON public.organizations
    FOR SELECT USING (
        public.is_active_org_member(id)
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS calls_select_members ON public.calls;
CREATE POLICY calls_select_members ON public.calls
    FOR SELECT USING (
        public.is_active_org_member(organization_id)
        OR auth.role() = 'service_role'
    );

DROP POLICY IF EXISTS leads_select_members ON public.leads;
CREATE POLICY leads_select_members ON public.leads
    FOR SELECT USING (
        public.is_active_org_member(organization_id)
        OR auth.role() = 'service_role'
    );
