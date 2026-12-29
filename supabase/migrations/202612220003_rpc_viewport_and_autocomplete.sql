-- ============================================================================
-- Migration 0003: PostGIS Viewport RPC (BBox Clamped), pg_trgm Autocomplete,
-- Double-Blind Ticket Claim, and Seller Draft Geometry Validation
-- ============================================================================

-- 1. Anti-scraping clamped viewport RPC returning listings + live viewport price stats
CREATE OR REPLACE FUNCTION public.get_listings_in_viewport(
  min_lng DOUBLE PRECISION,
  min_lat DOUBLE PRECISION,
  max_lng DOUBLE PRECISION,
  max_lat DOUBLE PRECISION,
  p_zoom INTEGER DEFAULT 12,
  p_land_type public.land_type DEFAULT NULL,
  p_min_price_total BIGINT DEFAULT NULL,
  p_max_price_total BIGINT DEFAULT NULL,
  p_min_area_sqyd NUMERIC DEFAULT NULL,
  p_max_area_sqyd NUMERIC DEFAULT NULL,
  p_screened_only BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_center_lng DOUBLE PRECISION;
  v_center_lat DOUBLE PRECISION;
  v_clamped_min_lng DOUBLE PRECISION;
  v_clamped_max_lng DOUBLE PRECISION;
  v_clamped_min_lat DOUBLE PRECISION;
  v_clamped_max_lat DOUBLE PRECISION;
  -- Max bounding box span (~3.5 deg = prevents bulk state-wide scraping in one call)
  v_max_span CONSTANT DOUBLE PRECISION := 3.5;
  v_bbox public.geometry;
  v_items JSONB;
  v_summary JSONB;
BEGIN
  v_center_lng := (min_lng + max_lng) / 2.0;
  v_center_lat := (min_lat + max_lat) / 2.0;

  v_clamped_min_lng := GREATEST(min_lng, v_center_lng - v_max_span / 2.0);
  v_clamped_max_lng := LEAST(max_lng, v_center_lng + v_max_span / 2.0);
  v_clamped_min_lat := GREATEST(min_lat, v_center_lat - v_max_span / 2.0);
  v_clamped_max_lat := LEAST(max_lat, v_center_lat + v_max_span / 2.0);

  v_bbox := public.ST_MakeEnvelope(
    v_clamped_min_lng, v_clamped_min_lat,
    v_clamped_max_lng, v_clamped_max_lat,
    4326
  );

  WITH filtered AS (
    SELECT *
    FROM public.public_listings_view v
    WHERE public.ST_Intersects(v.display_pin_geom, v_bbox)
      AND (p_land_type IS NULL OR v.land_type = p_land_type)
      AND (p_min_price_total IS NULL OR v.price_total_inr >= p_min_price_total)
      AND (p_max_price_total IS NULL OR v.price_total_inr <= p_max_price_total)
      AND (p_min_area_sqyd IS NULL OR v.area_sqyd >= p_min_area_sqyd)
      AND (p_max_area_sqyd IS NULL OR v.area_sqyd <= p_max_area_sqyd)
      AND (
        NOT p_screened_only
        OR v.verification_status IN ('docs_screened_pass', 'docs_screened_caution')
      )
    ORDER BY
      CASE WHEN v.verification_status = 'docs_screened_pass' THEN 0 ELSE 1 END,
      v.freshness_verified_at DESC
    LIMIT 120
  )
  SELECT
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', f.id,
          'listing_code', f.listing_code,
          'slug', f.slug,
          'land_type', f.land_type,
          'title_en', f.title_en,
          'title_te', f.title_te,
          'district', f.district,
          'mandal', f.mandal,
          'village', f.village,
          'corridor', f.corridor,
          'survey_or_lp_no', f.survey_or_lp_no,
          'venture_name', f.venture_name,
          'area_sqyd', f.area_sqyd,
          'area_acres', f.area_acres,
          'area_guntas', f.area_guntas,
          'price_total_inr', f.price_total_inr,
          'price_per_sqyd_inr', f.price_per_sqyd_inr,
          'price_per_acre_inr', f.price_per_acre_inr,
          'dimensions_json', f.dimensions_json,
          'road_width_ft', f.road_width_ft,
          'road_frontage_ft', f.road_frontage_ft,
          'is_corner', f.is_corner,
          'attributes_json', f.attributes_json,
          'pin', jsonb_build_object(
            'lng', public.ST_X(f.display_pin_geom),
            'lat', public.ST_Y(f.display_pin_geom)
          ),
          'boundary_geojson', CASE
            WHEN f.display_boundary_geom IS NOT NULL
              THEN public.ST_AsGeoJSON(f.display_boundary_geom)::jsonb
            ELSE NULL
          END,
          'boundary_tier', f.boundary_tier,
          'farm_privacy_mode', f.farm_privacy_mode,
          'seller_role', f.seller_role,
          'seller_badge', f.seller_badge,
          'verification_status', f.verification_status,
          'scorecard_json', f.scorecard_json,
          'screened_at', f.screened_at,
          'land_card_pdf_path', f.land_card_pdf_path,
          'public_photo_urls', f.public_photo_urls,
          'is_stale', f.is_stale,
          'freshness_verified_at', f.freshness_verified_at
        )
      ),
      '[]'::jsonb
    ),
    jsonb_build_object(
      'count', COUNT(*),
      'screened_count', COUNT(*) FILTER (WHERE f.verification_status IN ('docs_screened_pass', 'docs_screened_caution')),
      'min_price_total_inr', MIN(f.price_total_inr),
      'max_price_total_inr', MAX(f.price_total_inr),
      'min_price_per_acre_inr', MIN(f.price_per_acre_inr) FILTER (WHERE f.land_type = 'farm_land'),
      'max_price_per_acre_inr', MAX(f.price_per_acre_inr) FILTER (WHERE f.land_type = 'farm_land'),
      'min_price_per_sqyd_inr', MIN(f.price_per_sqyd_inr) FILTER (WHERE f.land_type = 'open_plot'),
      'max_price_per_sqyd_inr', MAX(f.price_per_sqyd_inr) FILTER (WHERE f.land_type = 'open_plot'),
      'zoom', p_zoom
    )
  INTO v_items, v_summary
  FROM filtered f;

  RETURN jsonb_build_object(
    'listings', v_items,
    'summary', v_summary
  );
END;
$$;

-- 2. Telangana pg_trgm Location Autocomplete RPC
CREATE OR REPLACE FUNCTION public.search_telangana_locations(
  p_query TEXT,
  p_limit INTEGER DEFAULT 8
)
RETURNS TABLE (
  id UUID,
  name_en TEXT,
  name_te TEXT,
  location_type TEXT,
  district TEXT,
  mandal TEXT,
  lng DOUBLE PRECISION,
  lat DOUBLE PRECISION,
  zoom_level INTEGER,
  score REAL
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    l.id,
    l.name_en,
    l.name_te,
    l.location_type,
    l.district,
    l.mandal,
    public.ST_X(l.centroid) AS lng,
    public.ST_Y(l.centroid) AS lat,
    l.zoom_level,
    GREATEST(
      public.similarity(l.search_text, lower(trim(p_query))),
      CASE WHEN lower(l.name_en) LIKE lower(trim(p_query)) || '%' THEN 0.95::real ELSE 0::real END
    ) AS score
  FROM public.telangana_locations l
  WHERE l.search_text OPERATOR(public.%) lower(trim(p_query))
     OR lower(l.name_en) ILIKE '%' || lower(trim(p_query)) || '%'
     OR l.name_te ILIKE '%' || trim(p_query) || '%'
  ORDER BY score DESC, l.zoom_level ASC
  LIMIT LEAST(GREATEST(p_limit, 1), 15);
$$;

-- 3. Strict Seller Draft Polygon Validator (NEVER writes to boundary_geom)
CREATE OR REPLACE FUNCTION public.save_seller_draft_polygon(
  p_listing_id UUID,
  p_geojson TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_geom public.geometry;
BEGIN
  v_geom := public.ST_SetSRID(public.ST_GeomFromGeoJSON(p_geojson), 4326);

  IF public.ST_GeometryType(v_geom) <> 'ST_Polygon' THEN
    RAISE EXCEPTION 'Boundary draft must be a valid GeoJSON Polygon';
  END IF;

  IF NOT public.ST_IsValid(v_geom) THEN
    RAISE EXCEPTION 'Boundary draft polygon has self-intersections or invalid rings';
  END IF;

  UPDATE public.listings
  SET
    seller_draft_geom = v_geom,
    updated_at = NOW()
  WHERE id = p_listing_id
    AND owner_id = auth.uid()
    AND verification_status = 'unscreened';

  RETURN FOUND;
END;
$$;

-- 4. Atomic Double-Blind Verification Ticket Claim (MFA + Verifier/Admin only)
CREATE OR REPLACE FUNCTION public.claim_next_verification_ticket()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ticket_id UUID;
  v_listing_id UUID;
  v_role public.user_role;
BEGIN
  IF NOT private_auth.is_verifier_or_admin() OR NOT private_auth.is_aal2_mfa() THEN
    RAISE EXCEPTION 'Unauthorized: verifier/admin role with AAL2 MFA required';
  END IF;

  v_role := private_auth.current_user_role();

  SELECT t.id, t.listing_id
  INTO v_ticket_id, v_listing_id
  FROM public.verification_tickets t
  WHERE t.status = 'queued'
  ORDER BY t.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_ticket_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.verification_tickets
  SET status = 'claimed', claimed_by = auth.uid(), claimed_at = NOW()
  WHERE id = v_ticket_id;

  UPDATE public.listings
  SET verification_status = 'screening_in_progress', updated_at = NOW()
  WHERE id = v_listing_id;

  INSERT INTO public.verification_audit_logs (ticket_id, listing_id, actor_id, actor_role, action, metadata)
  VALUES (v_ticket_id, v_listing_id, auth.uid(), v_role, 'ticket_claimed', jsonb_build_object('mode', 'double_blind'));

  RETURN v_ticket_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_listings_in_viewport TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_telangana_locations TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_seller_draft_polygon TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_verification_ticket TO authenticated;
