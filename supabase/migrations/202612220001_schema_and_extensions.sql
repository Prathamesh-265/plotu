-- ============================================================================
-- Migration 0001: Core Schema, PostGIS, pg_trgm, Extensible Service Catalog
-- Plotu (plotu.in) — Verified Open Plots & Agricultural Land in Telangana
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Restricted internal schema for SECURITY DEFINER auth helpers
CREATE SCHEMA IF NOT EXISTS private_auth;
REVOKE ALL ON SCHEMA private_auth FROM PUBLIC;
REVOKE ALL ON SCHEMA private_auth FROM anon;
REVOKE ALL ON SCHEMA private_auth FROM authenticated;

CREATE OR REPLACE FUNCTION public.immutable_array_to_text(text[])
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$ SELECT array_to_string($1, ' ') $$;

-- Domain Enums
CREATE TYPE public.user_role AS ENUM ('buyer', 'seller', 'verifier', 'admin');
CREATE TYPE public.land_type AS ENUM ('open_plot', 'farm_land');
CREATE TYPE public.farm_privacy_mode AS ENUM ('exact', 'approximate_500m');
CREATE TYPE public.boundary_tier AS ENUM ('seller_sketch', 'indicative_satellite', 'dgps_surveyed');
CREATE TYPE public.seller_role AS ENUM ('direct_owner', 'authorized_mediator', 'developer');
CREATE TYPE public.verification_status AS ENUM (
  'unscreened',
  'screening_in_progress',
  'docs_screened_pass',
  'docs_screened_caution',
  'docs_screened_blocker'
);
CREATE TYPE public.order_status AS ENUM ('created', 'paid', 'failed', 'refunded');
CREATE TYPE public.ticket_status AS ENUM ('queued', 'claimed', 'completed', 'report_only_delivered');

-- 1. Protected Users Table (server-controlled roles, never auth.jwt()->user_metadata)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL UNIQUE CHECK (phone_e164 ~ '^\+91[6-9][0-9]{9}$'),
  full_name TEXT,
  kyc_verified_name TEXT,
  role public.user_role NOT NULL DEFAULT 'buyer',
  preferred_locale TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'te')),
  dpdp_export_requested_at TIMESTAMPTZ,
  dpdp_deletion_requested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Telangana Locations Autocomplete (Districts, Mandals, Villages, ORR Exits, Corridors)
CREATE TABLE public.telangana_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_en TEXT NOT NULL,
  name_te TEXT NOT NULL,
  location_type TEXT NOT NULL CHECK (location_type IN ('district', 'mandal', 'village', 'orr_exit', 'corridor')),
  district TEXT NOT NULL,
  mandal TEXT,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  centroid GEOMETRY(Point, 4326) NOT NULL,
  zoom_level INTEGER NOT NULL DEFAULT 13 CHECK (zoom_level BETWEEN 8 AND 17),
  search_text TEXT GENERATED ALWAYS AS (
    lower(name_en || ' ' || district || ' ' || COALESCE(mandal, '') || ' ' || public.immutable_array_to_text(aliases))
  ) STORED
);

CREATE INDEX idx_tg_loc_trgm ON public.telangana_locations USING GIN (search_text gin_trgm_ops);
CREATE INDEX idx_tg_loc_geom ON public.telangana_locations USING GIST (centroid);

-- 3. Extensible Service Catalog (Decouples Tier 1/2 from future Tier 3 DGPS & Tier 4 Advocate Title)
CREATE TABLE public.service_catalog (
  code TEXT PRIMARY KEY,
  tier_number INTEGER NOT NULL UNIQUE CHECK (tier_number >= 1),
  name_en TEXT NOT NULL,
  name_te TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_te TEXT NOT NULL,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deliverables_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Listings (Open Plots & Agricultural Land)
CREATE TABLE public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_code TEXT NOT NULL UNIQUE CHECK (listing_code ~ '^PLTU-TS-[A-Z0-9]{6,10}$'),
  slug TEXT NOT NULL UNIQUE,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  land_type public.land_type NOT NULL,
  title_en TEXT NOT NULL,
  title_te TEXT,
  district TEXT NOT NULL,
  mandal TEXT NOT NULL,
  village TEXT NOT NULL,
  corridor TEXT,
  survey_or_lp_no TEXT NOT NULL,
  venture_name TEXT,
  -- Area & Conversions (1 Acre = 40 Guntas = 4,840 Sq.Yd)
  area_sqyd NUMERIC(14, 2) NOT NULL CHECK (area_sqyd > 0),
  area_acres NUMERIC(12, 4) GENERATED ALWAYS AS (ROUND(area_sqyd / 4840.0, 4)) STORED,
  area_guntas NUMERIC(12, 2) GENERATED ALWAYS AS (ROUND((area_sqyd / 4840.0) * 40.0, 2)) STORED,
  -- Pricing (INR)
  price_total_inr BIGINT NOT NULL CHECK (price_total_inr > 0),
  price_per_sqyd_inr BIGINT GENERATED ALWAYS AS (ROUND(price_total_inr / NULLIF(area_sqyd, 0))) STORED,
  price_per_acre_inr BIGINT GENERATED ALWAYS AS (ROUND(price_total_inr / NULLIF(area_sqyd / 4840.0, 0))) STORED,
  -- Dimensions & Road Frontage
  dimensions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  road_width_ft NUMERIC(6, 1),
  road_frontage_ft NUMERIC(8, 1),
  is_corner BOOLEAN NOT NULL DEFAULT FALSE,
  attributes_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- PostGIS Spatial Columns
  pin_geom GEOMETRY(Point, 4326) NOT NULL,
  -- Seller sketch is STRICTLY isolated from verified boundary_geom
  seller_draft_geom GEOMETRY(Polygon, 4326) CHECK (seller_draft_geom IS NULL OR ST_IsValid(seller_draft_geom)),
  boundary_geom GEOMETRY(Polygon, 4326) CHECK (boundary_geom IS NULL OR ST_IsValid(boundary_geom)),
  boundary_tier public.boundary_tier NOT NULL DEFAULT 'seller_sketch',
  farm_privacy_mode public.farm_privacy_mode NOT NULL DEFAULT 'exact',
  -- Seller & Verification Trust Metadata
  seller_role public.seller_role NOT NULL,
  seller_badge TEXT NOT NULL DEFAULT 'Authorized Mediator' CHECK (
    seller_badge IN ('Direct Owner ✓', 'Authorized Mediator', 'Developer')
  ),
  pattadar_name_masked TEXT,
  verification_status public.verification_status NOT NULL DEFAULT 'unscreened',
  scorecard_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  screened_at TIMESTAMPTZ,
  land_card_pdf_path TEXT,
  public_photo_urls TEXT[] NOT NULL DEFAULT '{}',
  -- Freshness & Lifecycle
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  is_stale BOOLEAN NOT NULL DEFAULT FALSE,
  freshness_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '60 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_listings_pin_geom ON public.listings USING GIST (pin_geom);
CREATE INDEX idx_listings_boundary_geom ON public.listings USING GIST (boundary_geom);
CREATE INDEX idx_listings_filter ON public.listings (is_published, land_type, verification_status, price_total_inr);
CREATE INDEX idx_listings_corridor ON public.listings (corridor, district, mandal);

-- 5. Decoupled Service Orders (Razorpay webhook verified)
CREATE TABLE public.service_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  service_code TEXT NOT NULL REFERENCES public.service_catalog(code),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  status public.order_status NOT NULL DEFAULT 'created',
  webhook_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_service_orders_listing ON public.service_orders (listing_id, status);

-- 6. Double-Blind Verification Tickets
CREATE TABLE public.verification_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.service_orders(id) ON DELETE SET NULL,
  status public.ticket_status NOT NULL DEFAULT 'queued',
  claimed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ,
  pattadar_name_match BOOLEAN,
  proof_of_check_paths TEXT[] NOT NULL DEFAULT '{}',
  verifier_area_variance_pct NUMERIC(6, 2),
  decision_notes TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tickets_queue ON public.verification_tickets (status, created_at);

-- 7. Private Listing Documents (KYC, Passbooks, ECs, LPs, 15s Consent Videos)
CREATE TABLE public.listing_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  doc_type TEXT NOT NULL CHECK (
    doc_type IN ('kyc_id', 'ror_1b_passbook', 'ec_igrs', 'lp_rera', 'consent_video', 'proof_of_check', 'other')
  ),
  bucket_id TEXT NOT NULL CHECK (bucket_id IN ('private-kyc-docs', 'private-verification-proofs')),
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  sha256_hex TEXT NOT NULL,
  is_raw_kyc BOOLEAN NOT NULL DEFAULT FALSE,
  purge_after TIMESTAMPTZ,
  purged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_listing_docs_purge ON public.listing_documents (is_raw_kyc, purge_after) WHERE purged_at IS NULL;

-- 8. DPDP Rules 2025 Itemized Consent Ledger
CREATE TABLE public.dpdp_consent_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  consent_key TEXT NOT NULL CHECK (
    consent_key IN (
      'dpdp_kyc_screening',
      'dpdp_public_boundary_display',
      'dpdp_buyer_contact_sharing',
      'dpdp_owner_consent_video',
      'dpdp_whatsapp_intake'
    )
  ),
  locale TEXT NOT NULL CHECK (locale IN ('en', 'te')),
  consent_text_version TEXT NOT NULL DEFAULT 'v1.0-2025',
  granted BOOLEAN NOT NULL,
  ip_hash TEXT NOT NULL,
  user_agent TEXT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ
);

-- 9. OTP-Gated Buyer Contact Unlocks & Post-Call Availability Feedback (15/day cap)
CREATE TABLE public.contact_unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  availability_feedback TEXT CHECK (
    availability_feedback IN ('available', 'sold_out', 'price_changed', 'no_response', 'wrong_location')
  ),
  feedback_notes TEXT,
  feedback_at TIMESTAMPTZ
);

CREATE INDEX idx_contact_unlocks_daily ON public.contact_unlocks (buyer_id, unlocked_at);

-- 10. Anti-OTP Pumping Rate Limit Table
CREATE TABLE public.otp_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_otp_rate_phone ON public.otp_rate_limits (phone_hash, requested_at DESC);
CREATE INDEX idx_otp_rate_ip ON public.otp_rate_limits (ip_hash, requested_at DESC);

-- 11. CERT-In 365-Day Immutable Verification Audit Logs (Append-Only)
CREATE TABLE public.verification_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id UUID REFERENCES public.verification_tickets(id) ON DELETE RESTRICT,
  listing_id UUID REFERENCES public.listings(id) ON DELETE RESTRICT,
  actor_id UUID NOT NULL,
  actor_role public.user_role NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. CERT-In 365-Day Immutable Security Access Logs (Append-Only)
CREATE TABLE public.security_access_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID,
  event_type TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied', 'rate_limited', 'error')),
  ip_hash TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Public-safe view using security_invoker = true (hides private farm exact polygon & owner PII)
CREATE VIEW public.public_listings_view
WITH (security_invoker = true) AS
SELECT
  l.id,
  l.listing_code,
  l.slug,
  l.land_type,
  l.title_en,
  l.title_te,
  l.district,
  l.mandal,
  l.village,
  l.corridor,
  l.survey_or_lp_no,
  l.venture_name,
  l.area_sqyd,
  l.area_acres,
  l.area_guntas,
  l.price_total_inr,
  l.price_per_sqyd_inr,
  l.price_per_acre_inr,
  l.dimensions_json,
  l.road_width_ft,
  l.road_frontage_ft,
  l.is_corner,
  l.attributes_json,
  -- Mask pin slightly (~180m deterministic offset) for farm_land with approximate_500m privacy
  CASE
    WHEN l.land_type = 'farm_land' AND l.farm_privacy_mode = 'approximate_500m'
      THEN ST_Translate(l.pin_geom, 0.0012, -0.0009)
    ELSE l.pin_geom
  END AS display_pin_geom,
  -- Hide exact polygon for approximate_500m farms; return verified boundary or seller sketch otherwise
  CASE
    WHEN l.land_type = 'farm_land' AND l.farm_privacy_mode = 'approximate_500m'
      THEN NULL
    WHEN l.boundary_geom IS NOT NULL
      THEN l.boundary_geom
    ELSE l.seller_draft_geom
  END AS display_boundary_geom,
  l.boundary_tier,
  l.farm_privacy_mode,
  l.seller_role,
  l.seller_badge,
  l.verification_status,
  l.scorecard_json,
  l.screened_at,
  l.land_card_pdf_path,
  l.public_photo_urls,
  l.is_stale,
  l.freshness_verified_at,
  l.created_at
FROM public.listings l
WHERE l.is_published = TRUE;
