export interface PublicListing {
  id: string;
  listing_code: string;
  slug: string;
  land_type: 'open_plot' | 'farm_land';
  title_en: string;
  title_te: string | null;
  district: string;
  mandal: string;
  village: string;
  corridor: string | null;
  survey_or_lp_no: string;
  venture_name: string | null;
  area_sqyd: number;
  area_acres: number;
  area_guntas: number;
  price_total_inr: number;
  price_per_sqyd_inr: number;
  price_per_acre_inr: number;
  dimensions_json: Record<string, unknown>;
  road_width_ft: number | null;
  road_frontage_ft: number | null;
  is_corner: boolean;
  attributes_json: Record<string, unknown>;
  pin: { lng: number; lat: number };
  boundary_geojson: GeoJSON.Polygon | null;
  boundary_tier: 'seller_sketch' | 'indicative_satellite' | 'dgps_surveyed';
  farm_privacy_mode: 'exact' | 'approximate_500m';
  seller_role: 'direct_owner' | 'authorized_mediator' | 'developer';
  seller_badge: 'Direct Owner ✓' | 'Authorized Mediator' | 'Developer';
  verification_status:
    | 'unscreened'
    | 'screening_in_progress'
    | 'docs_screened_pass'
    | 'docs_screened_caution'
    | 'docs_screened_blocker';
  scorecard_json: Record<string, string>;
  screened_at: string | null;
  land_card_pdf_path: string | null;
  public_photo_urls: string[];
  is_stale: boolean;
  freshness_verified_at: string;
}

export interface TelanganaLocationHit {
  id: string;
  name_en: string;
  name_te: string;
  location_type: 'district' | 'mandal' | 'village' | 'orr_exit' | 'corridor' | 'place';
  district: string;
  mandal: string | null;
  lng: number;
  lat: number;
  zoom_level: number;
}

export const FALLBACK_TELANGANA_LOCATIONS: TelanganaLocationHit[] = [
  { id: 'loc-1', name_en: 'Future City (Mucherla)', name_te: 'ఫ్యూచర్ సిటీ (ముచ్చెర్ల)', location_type: 'corridor', district: 'Rangareddy', mandal: 'Kandukur', lng: 78.5284, lat: 17.0785, zoom_level: 12 },
  { id: 'loc-2', name_en: 'Maheshwaram', name_te: 'మహేశ్వరం', location_type: 'mandal', district: 'Rangareddy', mandal: 'Maheshwaram', lng: 78.4352, lat: 17.1362, zoom_level: 13 },
  { id: 'loc-3', name_en: 'Shadnagar', name_te: 'షాద్‌నగర్', location_type: 'mandal', district: 'Rangareddy', mandal: 'Farooqnagar', lng: 78.2036, lat: 17.0681, zoom_level: 12 },
  { id: 'loc-4', name_en: 'Raviryal (ORR Exit 13)', name_te: 'రావిర్యాల (ORR ఎగ్జిట్ 13)', location_type: 'orr_exit', district: 'Rangareddy', mandal: 'Maheshwaram', lng: 78.4978, lat: 17.2134, zoom_level: 14 },
  { id: 'loc-5', name_en: 'Shankarpally', name_te: 'శంకర్‌పల్లి', location_type: 'mandal', district: 'Rangareddy', mandal: 'Shankarpally', lng: 78.1319, lat: 17.4547, zoom_level: 13 },
  { id: 'loc-6', name_en: 'Yadagirigutta', name_te: 'యాదగిరిగుట్ట', location_type: 'mandal', district: 'Yadadri Bhuvanagiri', mandal: 'Yadagirigutta', lng: 78.9445, lat: 17.5882, zoom_level: 13 },
  { id: 'loc-7', name_en: 'Mokila', name_te: 'మోకిల', location_type: 'village', district: 'Rangareddy', mandal: 'Shankarpally', lng: 78.1981, lat: 17.4342, zoom_level: 14 },
  { id: 'loc-8', name_en: 'Chevella', name_te: 'చేవెళ్ల', location_type: 'mandal', district: 'Rangareddy', mandal: 'Chevella', lng: 78.1369, lat: 17.3065, zoom_level: 12 },
  { id: 'loc-9', name_en: 'Tukkuguda (ORR Exit 14)', name_te: 'తుక్కుగూడ (ORR ఎగ్జిట్ 14)', location_type: 'orr_exit', district: 'Rangareddy', mandal: 'Maheshwaram', lng: 78.4774, lat: 17.1991, zoom_level: 14 },
  { id: 'loc-10', name_en: 'Kollur (ORR Exit 2)', name_te: 'కొల్లూరు (ORR ఎగ్జిట్ 2)', location_type: 'orr_exit', district: 'Sangareddy', mandal: 'Ramachandrapuram', lng: 78.2485, lat: 17.4694, zoom_level: 14 },
];

export const FALLBACK_LISTINGS: PublicListing[] = [];
