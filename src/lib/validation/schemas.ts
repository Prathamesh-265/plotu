import { z } from 'zod';

export const IndianPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+91[6-9]\d{9}$/, 'Must be a valid Indian +91 mobile number');

export const GeoJsonPolygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z
    .array(
      z
        .array(z.tuple([z.number().min(76.5).max(81.5), z.number().min(15.5).max(20.0)]))
        .min(4)
    )
    .min(1),
});

export const ViewportQuerySchema = z.object({
  minLng: z.coerce.number().min(76.0).max(82.0),
  minLat: z.coerce.number().min(15.0).max(20.5),
  maxLng: z.coerce.number().min(76.0).max(82.0),
  maxLat: z.coerce.number().min(15.0).max(20.5),
  zoom: z.coerce.number().int().min(6).max(20).default(11),
  landType: z.enum(['open_plot', 'farm_land']).optional(),
  minPriceTotal: z.coerce.number().int().nonnegative().optional(),
  maxPriceTotal: z.coerce.number().int().positive().optional(),
  minPerAcre: z.coerce.number().positive().optional(),
  maxPerAcre: z.coerce.number().positive().optional(),
  minPerSqyd: z.coerce.number().positive().optional(),
  maxPerSqyd: z.coerce.number().positive().optional(),
  minAreaSqyd: z.coerce.number().positive().optional(),
  maxAreaSqyd: z.coerce.number().positive().optional(),
  screenedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .default(false),
});

export const DimensionsSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('rectangular'),
    length_ft: z.number().positive().max(10000),
    breadth_ft: z.number().positive().max(10000),
    facing: z.enum(['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West']).optional(),
  }),
  z.object({
    mode: z.literal('irregular'),
    north_ft: z.number().positive().max(10000),
    south_ft: z.number().positive().max(10000),
    east_ft: z.number().positive().max(10000),
    west_ft: z.number().positive().max(10000),
  }),
  z.object({
    mode: z.literal('frontage'),
    frontage_ft: z.number().positive().max(20000),
    depth_approx_ft: z.number().positive().max(20000).optional(),
  }),
]);

export const CreateListingSchema = z.object({
  land_type: z.enum(['open_plot', 'farm_land']),
  seller_role: z.enum(['direct_owner', 'authorized_mediator', 'developer']),
  title_en: z.string().trim().min(8).max(160),
  title_te: z.string().trim().max(180).optional(),
  district: z.string().trim().min(2).max(80),
  mandal: z.string().trim().min(2).max(80),
  village: z.string().trim().min(2).max(80),
  corridor: z.string().trim().max(80).optional(),
  survey_or_lp_no: z.string().trim().min(1).max(120),
  venture_name: z.string().trim().max(120).optional(),
  area_sqyd: z.number().positive().max(5000000),
  price_total_inr: z.number().int().positive().max(50000000000),
  dimensions_json: DimensionsSchema,
  road_width_ft: z.number().positive().max(300).optional(),
  road_frontage_ft: z.number().positive().max(10000).optional(),
  is_corner: z.boolean().default(false),
  attributes_json: z.record(z.union([z.string(), z.number(), z.boolean()])).default({}),
  pin: z.object({
    lng: z.number().min(77.0).max(81.5),
    lat: z.number().min(15.8).max(19.95),
  }),
  // Strictly saved to seller_draft_geom — NEVER boundary_geom
  seller_draft_geojson: GeoJsonPolygonSchema.nullable().optional(),
  farm_privacy_mode: z.enum(['exact', 'approximate_500m']).default('exact'),
  service_code: z.enum(['tier_1_free', 'tier_2_remote_screening']).default('tier_1_free'),
  public_photo_urls: z.array(z.string().url()).max(8).default([]),
  dpdp_consents: z.object({
    locale: z.enum(['en', 'te']),
    dpdp_kyc_screening: z.literal(true),
    dpdp_public_boundary_display: z.literal(true),
    dpdp_buyer_contact_sharing: z.literal(true),
    dpdp_owner_consent_video: z.literal(true),
  }),
});

export const SendOtpSchema = z.object({
  phoneE164: IndianPhoneSchema,
  turnstileToken: z.string().min(5),
});

export const VerifyOtpSchema = z.object({
  phoneE164: IndianPhoneSchema,
  token: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

export const AvailabilityFeedbackSchema = z.object({
  availability_feedback: z.enum([
    'available',
    'sold_out',
    'price_changed',
    'no_response',
    'wrong_location',
  ]),
  feedback_notes: z.string().trim().max(400).optional(),
});

export const VerifierDecisionSchema = z.object({
  decision: z.enum(['approve_publish', 'deliver_report_only']),
  verification_status: z.enum([
    'docs_screened_pass',
    'docs_screened_caution',
    'docs_screened_blocker',
  ]),
  pattadar_name_match: z.boolean(),
  proof_of_check_paths: z.array(z.string().min(5)).min(1, 'At least one Proof-of-Check upload is mandatory'),
  verified_boundary_geojson: GeoJsonPolygonSchema.nullable().optional(),
  verifier_area_variance_pct: z.number().min(0).max(500).optional(),
  scorecard_json: z.object({
    bhu_bharati_ror: z.enum(['pass', 'caution', 'blocker', 'not_applicable']),
    section_22a: z.enum(['clear', 'caution', 'blocker']),
    igrs_ec_1983: z.enum(['clear', 'caution', 'blocker']),
    lp_rera: z.enum(['verified', 'na_agri', 'caution', 'blocker']),
    master_plan_ftl: z.enum(['clear', 'caution', 'blocker_ftl_buffer']),
    approach_road: z.string().min(2).max(60),
  }),
  decision_notes: z.string().trim().min(10).max(2000),
});

export const DpdpRequestSchema = z.object({
  request_type: z.enum(['export', 'delete']),
  reason: z.string().trim().max(500).optional(),
});
