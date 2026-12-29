-- ============================================================================
-- Migration 0004: ₹3,500 Tier 2 Pricing, Road Corridor Search (Ratan Tata
-- Greenfield Road), and Strict Unverified 500m Buffer Masking at DB Layer
-- ============================================================================

-- 1. Update Tier 2 Verification Fee to ₹3,500 (350,000 paise)
UPDATE public.service_catalog
SET
  price_paise = 350000,
  description_en = 'Independent remote check of Bhu Bharati ROR-1B & Bhudhaar, Section 22-A, IGRS EC (1983–present), HMDA/DTCP LP/RERA, Master Plan/FTL, Approach Road + exact verified boundary & pin + Plotu Verified Land Card PDF (₹3,500 per listing; free for buyers).'
WHERE code = 'tier_2_remote_screening';

-- 2. Add Road Corridor & Proximity Metadata for Roadside Bit Discovery
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS road_corridor TEXT,
  ADD COLUMN IF NOT EXISTS road_proximity TEXT;

CREATE INDEX IF NOT EXISTS idx_listings_road_corridor ON public.listings (road_corridor) WHERE road_corridor IS NOT NULL;

-- Expand telangana_locations location_type check to include greenfield_road and highway
ALTER TABLE public.telangana_locations
  DROP CONSTRAINT IF EXISTS telangana_locations_location_type_check;

ALTER TABLE public.telangana_locations
  ADD CONSTRAINT telangana_locations_location_type_check
  CHECK (location_type IN ('district', 'mandal', 'village', 'orr_exit', 'corridor', 'greenfield_road', 'highway'));

-- Update RLS policy on telangana_locations to allow reading new road corridor types
DROP POLICY IF EXISTS locations_public_read ON public.telangana_locations;
CREATE POLICY locations_public_read ON public.telangana_locations
  FOR SELECT TO anon, authenticated
  USING (location_type IN ('district', 'mandal', 'village', 'orr_exit', 'corridor', 'greenfield_road', 'highway'));

-- Seed Ratan Tata Greenfield Road & NH-44 corridors
INSERT INTO public.telangana_locations (name_en, name_te, location_type, district, mandal, aliases, centroid, zoom_level)
VALUES
  (
    'Ratan Tata Greenfield Road (Future City Corridor)',
    'రతన్ టాటా గ్రీన్‌ఫీల్డ్ రోడ్డు (ఫ్యూచర్ సిటీ)',
    'greenfield_road',
    'Rangareddy',
    'Kandukur – Maheshwaram',
    ARRAY['ratan tata','ratan tata road','green field road','greenfield road','road side bit','future city radial road'],
    ST_SetSRID(ST_MakePoint(78.5040, 17.1180), 4326),
    12
  ),
  (
    'NH-44 Bangalore Highway (Shadnagar – Kothur)',
    'NH-44 బెంగళూరు హైవే (షాద్‌నగర్)',
    'highway',
    'Rangareddy',
    'Shadnagar – Kothur',
    ARRAY['nh44','bangalore highway','shadnagar highway','road side nh44'],
    ST_SetSRID(ST_MakePoint(78.2460, 17.1050), 4326),
    12
  )
ON CONFLICT DO NOTHING;

-- 3. Hardened public_listings_view (WITH security_invoker = true):
--    STRICT PRIVACY: Unverified parcels ('unscreened') NEVER expose exact pin_geom or exact boundary_geom!
DROP VIEW IF EXISTS public.public_listings_view;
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
  l.road_corridor,
  l.road_proximity,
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
  -- Offset pin (~180m) for ALL unverified parcels OR approximate_500m farms
  CASE
    WHEN l.verification_status = 'unscreened'
      OR (l.land_type = 'farm_land' AND l.farm_privacy_mode = 'approximate_500m')
      THEN ST_Translate(l.pin_geom, 0.0012, -0.0009)
    ELSE l.pin_geom
  END AS display_pin_geom,
  -- NEVER return exact polygon for unverified parcels or approximate_500m farms
  CASE
    WHEN l.verification_status = 'unscreened'
      OR (l.land_type = 'farm_land' AND l.farm_privacy_mode = 'approximate_500m')
      THEN NULL
    WHEN l.boundary_geom IS NOT NULL
      THEN l.boundary_geom
    ELSE NULL
  END AS display_boundary_geom,
  (l.verification_status <> 'unscreened') AS has_exact_location,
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
