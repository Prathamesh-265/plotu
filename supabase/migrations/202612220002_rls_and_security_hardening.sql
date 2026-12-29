-- ============================================================================
-- Migration 0002: Zero-Trust RLS, Auto-RLS Event Trigger, Immutable Audit Logs
-- Plotu (plotu.in) — Verified Open Plots & Agricultural Land in Telangana
-- ============================================================================

-- 1. Revoke default anon write privileges across public schema
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLES FROM anon;

-- 2. Enable RLS on 100% of tables in public schema
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telangana_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dpdp_consent_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_access_logs ENABLE ROW LEVEL SECURITY;

-- 3. Postgres Event Trigger: Auto-enable RLS on any future table created in public
CREATE OR REPLACE FUNCTION private_auth.auto_enable_rls_trigger()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  obj RECORD;
BEGIN
  FOR obj IN SELECT * FROM pg_event_trigger_ddl_commands()
  LOOP
    IF obj.object_type = 'table' AND obj.schema_name = 'public' THEN
      EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', obj.object_identity);
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %s FROM anon', obj.object_identity);
    END IF;
  END LOOP;
END;
$$;

DROP EVENT TRIGGER IF EXISTS trg_auto_enable_rls_on_new_table;
CREATE EVENT TRIGGER trg_auto_enable_rls_on_new_table
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS')
  EXECUTE FUNCTION private_auth.auto_enable_rls_trigger();

-- 4. Server-Controlled Role Helpers (NEVER reads user_metadata)
CREATE OR REPLACE FUNCTION private_auth.current_user_role()
RETURNS public.user_role
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  jwt_role TEXT;
  db_role public.user_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  -- Strictly inspect server-controlled app_metadata first, then protected public.users table
  jwt_role := NULLIF(auth.jwt() -> 'app_metadata' ->> 'plotu_role', '');
  IF jwt_role IN ('buyer', 'seller', 'verifier', 'admin') THEN
    RETURN jwt_role::public.user_role;
  END IF;

  SELECT u.role INTO db_role
  FROM public.users u
  WHERE u.id = auth.uid();

  RETURN db_role;
END;
$$;

CREATE OR REPLACE FUNCTION private_auth.is_verifier_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(private_auth.current_user_role() IN ('verifier', 'admin'), FALSE);
$$;

CREATE OR REPLACE FUNCTION private_auth.is_aal2_mfa()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((auth.jwt() ->> 'aal') = 'aal2', FALSE);
$$;

GRANT USAGE ON SCHEMA private_auth TO authenticated, anon;
GRANT EXECUTE ON FUNCTION private_auth.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private_auth.is_verifier_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private_auth.is_aal2_mfa() TO authenticated;

-- 5. Strict RLS Policies (Zero USING (true) or OR auth.uid() IS NULL on private tables)

-- public.users: strictly owner or admin (with MFA for admin reads)
CREATE POLICY users_select_own ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR (private_auth.current_user_role() = 'admin' AND private_auth.is_aal2_mfa()));

CREATE POLICY users_update_own_non_privileged ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT u.role FROM public.users u WHERE u.id = auth.uid())
  );

-- public.telangana_locations: read-only reference catalog
CREATE POLICY locations_public_read ON public.telangana_locations
  FOR SELECT TO anon, authenticated
  USING (location_type IN ('district', 'mandal', 'village', 'orr_exit', 'corridor'));

-- public.service_catalog: read-only active catalog
CREATE POLICY service_catalog_read_active ON public.service_catalog
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- public.listings: published rows readable publicly; drafts readable by owner or MFA verifier/admin
CREATE POLICY listings_select_published_or_owner ON public.listings
  FOR SELECT TO anon, authenticated
  USING (
    is_published = TRUE
    OR owner_id = auth.uid()
    OR (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa())
  );

-- Sellers may only insert unscreened listings with boundary_geom = NULL
CREATE POLICY listings_insert_owner ON public.listings
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND boundary_geom IS NULL
    AND boundary_tier = 'seller_sketch'
    AND verification_status = 'unscreened'
  );

-- Sellers may update their own unscreened listing details & seller_draft_geom (NEVER boundary_geom)
CREATE POLICY listings_update_owner ON public.listings
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND verification_status = 'unscreened')
  WITH CHECK (
    owner_id = auth.uid()
    AND boundary_geom IS NULL
    AND verification_status = 'unscreened'
  );

-- Verifiers/Admins with MFA aal2 may update verification fields & boundary_geom
CREATE POLICY listings_update_verifier ON public.listings
  FOR UPDATE TO authenticated
  USING (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa())
  WITH CHECK (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa());

-- public.service_orders: strictly owner or MFA admin
CREATE POLICY orders_select_own ON public.service_orders
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (private_auth.current_user_role() = 'admin' AND private_auth.is_aal2_mfa()));

-- public.verification_tickets: strictly MFA verifier/admin (never sellers or buyers)
CREATE POLICY tickets_verifier_select ON public.verification_tickets
  FOR SELECT TO authenticated
  USING (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa());

CREATE POLICY tickets_verifier_update ON public.verification_tickets
  FOR UPDATE TO authenticated
  USING (
    private_auth.is_verifier_or_admin()
    AND private_auth.is_aal2_mfa()
    AND (claimed_by IS NULL OR claimed_by = auth.uid() OR private_auth.current_user_role() = 'admin')
  )
  WITH CHECK (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa());

-- public.listing_documents: owner can see own metadata; MFA verifiers can see queued/claimed listing docs
CREATE POLICY docs_select_owner_or_verifier ON public.listing_documents
  FOR SELECT TO authenticated
  USING (
    uploaded_by = auth.uid()
    OR (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa())
  );

CREATE POLICY docs_insert_owner_or_verifier ON public.listing_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND (
      EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid())
      OR (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa())
    )
  );

-- public.dpdp_consent_ledger: owner read/insert only, never delete
CREATE POLICY dpdp_select_own ON public.dpdp_consent_ledger
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (private_auth.current_user_role() = 'admin' AND private_auth.is_aal2_mfa()));

CREATE POLICY dpdp_insert_own ON public.dpdp_consent_ledger
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- public.contact_unlocks: buyer sees own unlocks
CREATE POLICY unlocks_select_own ON public.contact_unlocks
  FOR SELECT TO authenticated
  USING (buyer_id = auth.uid() OR (private_auth.current_user_role() = 'admin' AND private_auth.is_aal2_mfa()));

CREATE POLICY unlocks_insert_own ON public.contact_unlocks
  FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid());

CREATE POLICY unlocks_update_own_feedback ON public.contact_unlocks
  FOR UPDATE TO authenticated
  USING (buyer_id = auth.uid())
  WITH CHECK (buyer_id = auth.uid());

-- public.otp_rate_limits: service_role only (zero policies for anon/authenticated)

-- 6. Immutable Append-Only Audit Logs (CERT-In 365-day retention)
CREATE POLICY audit_verify_select_admin ON public.verification_audit_logs
  FOR SELECT TO authenticated
  USING (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa());

CREATE POLICY audit_verify_insert_verifier ON public.verification_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa() AND actor_id = auth.uid());

CREATE POLICY security_logs_select_admin ON public.security_access_logs
  FOR SELECT TO authenticated
  USING (private_auth.current_user_role() = 'admin' AND private_auth.is_aal2_mfa());

-- Hard DB-level immutability triggers blocking UPDATE/DELETE even for privileged roles
CREATE OR REPLACE FUNCTION private_auth.block_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'CERT-In compliance violation: % is append-only and immutable', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_immutable_verification_audit_logs
  BEFORE UPDATE OR DELETE ON public.verification_audit_logs
  FOR EACH ROW EXECUTE FUNCTION private_auth.block_audit_mutation();

CREATE TRIGGER trg_immutable_security_access_logs
  BEFORE UPDATE OR DELETE ON public.security_access_logs
  FOR EACH ROW EXECUTE FUNCTION private_auth.block_audit_mutation();

-- 7. Supabase Storage Buckets & Strict storage.objects Policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('private-kyc-docs', 'private-kyc-docs', FALSE, 26214400, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4']),
  ('private-verification-proofs', 'private-verification-proofs', FALSE, 15728640, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('public-land-photos', 'public-land-photos', TRUE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('public-land-cards', 'public-land-cards', TRUE, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- Private KYC bucket: seller can upload under their own uid prefix; only MFA verifiers/admins or owner can read via signed URL
CREATE POLICY storage_private_kyc_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'private-kyc-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY storage_private_kyc_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'private-kyc-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR (private_auth.is_verifier_or_admin() AND private_auth.is_aal2_mfa())
    )
  );

-- Private verification proofs: strictly MFA verifiers/admins
CREATE POLICY storage_verification_proofs_all ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'private-verification-proofs'
    AND private_auth.is_verifier_or_admin()
    AND private_auth.is_aal2_mfa()
  )
  WITH CHECK (
    bucket_id = 'private-verification-proofs'
    AND private_auth.is_verifier_or_admin()
    AND private_auth.is_aal2_mfa()
  );

-- Public land photos: anyone can view; authenticated users upload to own folder
CREATE POLICY storage_public_photos_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'public-land-photos');

CREATE POLICY storage_public_photos_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'public-land-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
