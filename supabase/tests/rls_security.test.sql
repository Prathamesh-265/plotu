-- ============================================================================
-- pgTAP Zero-Trust RLS & Security Hardening Test Suite
-- Run with: supabase test db
-- ============================================================================

BEGIN;
SELECT plan(12);

-- Test 1: 100% of tables in public schema have RLS enabled
SELECT is(
  (SELECT COUNT(*)::int FROM pg_tables t
   JOIN pg_class c ON c.relname = t.tablename
   JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.schemaname
   WHERE t.schemaname = 'public' AND c.relrowsecurity = FALSE AND c.relname <> 'spatial_ref_sys'),
  0,
  '100% of tables in public schema must have RLS enabled'
);

-- Test 2: Event trigger automatically enables RLS on newly created public tables
CREATE TABLE public._pgtap_auto_rls_probe (id INT PRIMARY KEY);
SELECT is(
  (SELECT c.relrowsecurity FROM pg_class c
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relname = '_pgtap_auto_rls_probe'),
  TRUE,
  'Event trigger must auto-enable RLS on new public tables'
);
DROP TABLE public._pgtap_auto_rls_probe;

-- Test 3: anon must not read the base listings table (it holds exact coordinates)
SELECT is(
  has_table_privilege('anon', 'public.listings', 'SELECT'),
  FALSE,
  'anon must only read listings through public_listings_view'
);

-- Test 4: anon role cannot read private tables (users, listing_documents, verification_tickets)
SET LOCAL ROLE anon;
SELECT throws_ok('SELECT * FROM public.users', '42501', NULL, 'anon cannot read public.users');
SELECT throws_ok('SELECT * FROM public.listing_documents', '42501', NULL, 'anon cannot read public.listing_documents');
SELECT throws_ok('SELECT * FROM public.verification_tickets', '42501', NULL, 'anon cannot read public.verification_tickets');

-- Test 5: anon cannot insert into listings
SELECT throws_ok(
  $$ INSERT INTO public.listings (listing_code, slug, owner_id, land_type, title_en, district, mandal, village, survey_or_lp_no, area_sqyd, price_total_inr, pin_geom, seller_role)
     VALUES ('PLTU-TS-HACK01', 'hack', gen_random_uuid(), 'open_plot', 'Hack', 'RR', 'M', 'V', '1', 200, 100000, ST_SetSRID(ST_MakePoint(78.4, 17.2), 4326), 'direct_owner') $$,
  NULL,
  'anon must be blocked from inserting into public.listings'
);
RESET ROLE;

-- Test 6: Spoofing role via auth.jwt() -> user_metadata does NOT grant verifier/admin privileges
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '33333333-3333-4333-8333-333333333333',
  'aal', 'aal2',
  'user_metadata', json_build_object('plotu_role', 'admin', 'role', 'admin'),
  'app_metadata', json_build_object()
)::text, true);
SELECT is(
  private_auth.is_verifier_or_admin(),
  FALSE,
  'Spoofing admin in user_metadata must NEVER grant verifier/admin privileges'
);
RESET ROLE;

-- Test 7: Immutable audit logs reject UPDATE and DELETE
INSERT INTO public.security_access_logs (event_type, resource_type, outcome)
VALUES ('pgtap_probe', 'test', 'allowed');

SELECT throws_ok(
  $$ UPDATE public.security_access_logs SET outcome = 'denied' WHERE event_type = 'pgtap_probe' $$,
  NULL,
  'security_access_logs must reject UPDATE mutations (CERT-In immutability)'
);

SELECT throws_ok(
  $$ DELETE FROM public.security_access_logs WHERE event_type = 'pgtap_probe' $$,
  NULL,
  'security_access_logs must reject DELETE mutations (CERT-In immutability)'
);

-- Test 8: Unverified listings NEVER expose exact boundary_geom in public_listings_view
SELECT is(
  (SELECT COUNT(*)::int FROM public.public_listings_view
   WHERE verification_status = 'unscreened' AND display_boundary_geom IS NOT NULL),
  0,
  'Unverified listings must NEVER expose display_boundary_geom in public_listings_view'
);

-- Test 9: Tier 2 verification fee is enforced at ₹3,500 (350000 paise)
SELECT is(
  (SELECT price_paise FROM public.service_catalog WHERE code = 'tier_2_remote_screening'),
  350000,
  'Tier 2 Remote Document Screening must be priced at 350000 paise (INR 3,500)'
);

SELECT * FROM finish();
ROLLBACK;
