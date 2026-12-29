-- The base table holds exact coordinates: clients may only read the masked view.
ALTER VIEW public.public_listings_view SET (security_invoker = false);
REVOKE SELECT ON public.listings FROM anon, authenticated;
GRANT SELECT ON public.public_listings_view TO anon, authenticated;

-- The API saves seller sketches with the service role, where auth.uid() is NULL.
CREATE OR REPLACE FUNCTION public.save_seller_draft_polygon(p_listing_id UUID, p_geojson TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_geom public.geometry;
BEGIN
  v_geom := public.ST_SetSRID(public.ST_GeomFromGeoJSON(p_geojson), 4326);
  IF public.ST_GeometryType(v_geom) <> 'ST_Polygon' OR NOT public.ST_IsValid(v_geom) THEN
    RAISE EXCEPTION 'Boundary draft must be a valid GeoJSON Polygon';
  END IF;
  UPDATE public.listings
  SET seller_draft_geom = v_geom, updated_at = NOW()
  WHERE id = p_listing_id
    AND (current_user = 'service_role' OR owner_id = auth.uid())
    AND verification_status = 'unscreened';
  RETURN FOUND;
END;
$$;
