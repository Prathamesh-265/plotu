-- Per-listing pin offset. A secret salt stops the public listing id being used to reverse it.
-- Listings still waiting for screening stay masked too.
CREATE TABLE private_auth.pin_salt (salt TEXT NOT NULL);
INSERT INTO private_auth.pin_salt VALUES (gen_random_uuid()::text);

CREATE OR REPLACE VIEW public.public_listings_view
WITH (security_invoker = false) AS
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
    WHEN l.verification_status IN ('unscreened', 'screening_in_progress')
      OR (l.land_type = 'farm_land' AND l.farm_privacy_mode = 'approximate_500m')
      THEN ST_Translate(l.pin_geom,
        ((0.0014 + (('x' || substr(md5(l.id::text || (SELECT salt FROM private_auth.pin_salt)), 5, 4))::bit(16)::int / 65536.0) * 0.0006) * cos(((('x' || substr(md5(l.id::text || (SELECT salt FROM private_auth.pin_salt)), 1, 4))::bit(16)::int / 65536.0) * 2 * pi())))::float8,
        ((0.0014 + (('x' || substr(md5(l.id::text || (SELECT salt FROM private_auth.pin_salt)), 5, 4))::bit(16)::int / 65536.0) * 0.0006) * sin(((('x' || substr(md5(l.id::text || (SELECT salt FROM private_auth.pin_salt)), 1, 4))::bit(16)::int / 65536.0) * 2 * pi())))::float8)
    ELSE l.pin_geom
  END AS display_pin_geom,
  -- NEVER return exact polygon for unverified parcels or approximate_500m farms
  CASE
    WHEN l.verification_status IN ('unscreened', 'screening_in_progress')
      OR (l.land_type = 'farm_land' AND l.farm_privacy_mode = 'approximate_500m')
      THEN NULL
    WHEN l.boundary_geom IS NOT NULL
      THEN l.boundary_geom
    ELSE NULL
  END AS display_boundary_geom,
  (l.verification_status NOT IN ('unscreened', 'screening_in_progress')) AS has_exact_location,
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
