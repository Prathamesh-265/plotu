-- ============================================================================
-- Seed Data: Service Catalog, 50 Telangana Locations, and 20 Telangana Parcels
-- Plotu (plotu.in) — Verified Open Plots & Agricultural Land in Telangana
-- ============================================================================

-- 1. Service Catalog (Extensible Tiers 1–4)
INSERT INTO public.service_catalog (code, tier_number, name_en, name_te, description_en, description_te, price_paise, is_active, deliverables_json)
VALUES
  (
    'tier_1_free', 1,
    'Tier 1 — Free Basic Map Pin',
    'టైర్ 1 — ఉచిత మ్యాప్ పిన్',
    'Drop a pin and publish an unscreened listing with a 500m approximate buffer zone (exact location & boundary unlock after Tier 2 verification).',
    'పిన్ వేసి, వివరాలు & కొలతలు నమోదు చేసి, ఉచితంగా లిస్టింగ్ ప్రచురించండి.',
    0, TRUE,
    '["Public Map Pin", "Optional Seller Rough Sketch", "OTP-Gated Buyer Leads"]'::jsonb
  ),
  (
    'tier_2_remote_screening', 2,
    'Tier 2 — Remote Document Screening + Verified Land Card PDF',
    'టైర్ 2 — డాక్యుమెంట్ స్క్రీనింగ్ + వెరిఫైడ్ ల్యాండ్ కార్డ్ PDF',
    'Independent remote check of Bhu Bharati ROR-1B & Bhudhaar, Section 22-A, IGRS EC (1983–present), HMDA/DTCP LP/RERA, Master Plan/FTL, Approach Road + refined indicative satellite polygon + downloadable Land Card PDF (delivered Pass or Fail).',
    'భూ భారతి ROR-1B, సెక్షన్ 22-A, IGRS EC (1983–ప్రస్తుతం), HMDA/DTCP LP/RERA, మాస్టర్ ప్లాన్/FTL తనిఖీ మరియు PDF ల్యాండ్ కార్డ్.',
    350000, TRUE,
    '["Bhu Bharati ROR-1B & Bhudhaar Check", "Section 22-A Prohibited Lands Check", "IGRS EC (1983–Present)", "HMDA/DTCP LP & RERA Check", "Indicative Satellite Boundary", "Plotu Verified Land Card PDF"]'::jsonb
  ),
  (
    'tier_3_dgps_survey', 3,
    'Tier 3 — Physical DGPS & FMB Ground Survey',
    'టైర్ 3 — భౌతిక DGPS & FMB సర్వే',
    'On-ground licensed surveyor DGPS boundary staking and FMB superposition (Coming Soon).',
    'క్షేత్రస్థాయి DGPS సర్వే మరియు FMB సరిపోలిక (త్వరలో).',
    499900, FALSE,
    '["Licensed DGPS Boundary", "FMB Overlay", "On-Site Boundary Photos"]'::jsonb
  ),
  (
    'tier_4_advocate_title_search', 4,
    'Tier 4 — 30-Year Advocate Title Opinion',
    'టైర్ 4 — 30 సంవత్సరాల అడ్వకేట్ టైటిల్ ఒపీనియన్',
    'Empaneled Telangana real estate advocate 30-year link document & litigation opinion (Coming Soon).',
    '30 సంవత్సరాల లింక్ డాక్యుమెంట్ మరియు కోర్టు కేసుల న్యాయ సలహా (త్వరలో).',
    999900, FALSE,
    '["30-Year Link Doc Review", "Court Litigation Check", "Signed Legal Opinion"]'::jsonb
  )
ON CONFLICT (code) DO NOTHING;

-- 2. 50 Telangana Locations (Corridors, ORR Exits, Districts, Mandals, Villages)
INSERT INTO public.telangana_locations (name_en, name_te, location_type, district, mandal, aliases, centroid, zoom_level) VALUES
  ('Future City (Mucherla)', 'ఫ్యూచర్ సిటీ (ముచ్చెర్ల)', 'corridor', 'Rangareddy', 'Kandukur', ARRAY['fourth city','pharma city','mucherla','srisailam highway'], ST_SetSRID(ST_MakePoint(78.5284, 17.0785), 4326), 12),
  ('Maheshwaram', 'మహేశ్వరం', 'mandal', 'Rangareddy', 'Maheshwaram', ARRAY['fab city','e-city','tukkuguda'], ST_SetSRID(ST_MakePoint(78.4352, 17.1362), 4326), 13),
  ('Shadnagar', 'షాద్‌నగర్', 'mandal', 'Rangareddy', 'Farooqnagar', ARRAY['nh44','bangalore highway','farooqnagar'], ST_SetSRID(ST_MakePoint(78.2036, 17.0681), 4326), 12),
  ('Raviryal (ORR Exit 13)', 'రావిర్యాల (ORR ఎగ్జిట్ 13)', 'orr_exit', 'Rangareddy', 'Maheshwaram', ARRAY['exit 13','fab city','wonderla'], ST_SetSRID(ST_MakePoint(78.4978, 17.2134), 4326), 14),
  ('Shankarpally', 'శంకర్‌పల్లి', 'mandal', 'Rangareddy', 'Shankarpally', ARRAY['mokila','bhanur','west hyderabad'], ST_SetSRID(ST_MakePoint(78.1319, 17.4547), 4326), 13),
  ('Yadagirigutta', 'యాదగిరిగుట్ట', 'mandal', 'Yadadri Bhuvanagiri', 'Yadagirigutta', ARRAY['yadadri','warangal highway','nh163'], ST_SetSRID(ST_MakePoint(78.9445, 17.5882), 4326), 13),
  ('Tukkuguda (ORR Exit 14)', 'తుక్కుగూడ (ORR ఎగ్జిట్ 14)', 'orr_exit', 'Rangareddy', 'Maheshwaram', ARRAY['exit 14','srisailam highway','airport'], ST_SetSRID(ST_MakePoint(78.4774, 17.1991), 4326), 14),
  ('Shamshabad (ORR Exit 15)', 'శంషాబాద్ (ORR ఎగ్జిట్ 15)', 'orr_exit', 'Rangareddy', 'Shamshabad', ARRAY['exit 15','rgia','airport'], ST_SetSRID(ST_MakePoint(78.3965, 17.2403), 4326), 13),
  ('Mokila', 'మోకిల', 'village', 'Rangareddy', 'Shankarpally', ARRAY['villa plots','west corridor'], ST_SetSRID(ST_MakePoint(78.1981, 17.4342), 4326), 14),
  ('Chevella', 'చేవెళ్ల', 'mandal', 'Rangareddy', 'Chevella', ARRAY['bijapur highway','farmhouses','nh163'], ST_SetSRID(ST_MakePoint(78.1369, 17.3065), 4326), 12),
  ('Kandukur', 'కందుకూర్', 'mandal', 'Rangareddy', 'Kandukur', ARRAY['future city','srisailam road'], ST_SetSRID(ST_MakePoint(78.4812, 17.0715), 4326), 13),
  ('Kothur', 'కొత్తూరు', 'mandal', 'Rangareddy', 'Kothur', ARRAY['nh44','industrial corridor','thimmapur'], ST_SetSRID(ST_MakePoint(78.2889, 17.1436), 4326), 13),
  ('Ibrahimpatnam', 'ఇబ్రహీంపట్నం', 'mandal', 'Rangareddy', 'Ibrahimpatnam', ARRAY['nagarjuna sagar highway','mangalpally'], ST_SetSRID(ST_MakePoint(78.6458, 17.1892), 4326), 13),
  ('Adibatla', 'ఆదిభట్ల', 'village', 'Rangareddy', 'Ibrahimpatnam', ARRAY['tcs','aerospace sez','foxconn'], ST_SetSRID(ST_MakePoint(78.5542, 17.2321), 4326), 14),
  ('Bongloor (ORR Exit 12)', 'బొంగ్లూర్ (ORR ఎగ్జిట్ 12)', 'orr_exit', 'Rangareddy', 'Ibrahimpatnam', ARRAY['exit 12','sagar highway'], ST_SetSRID(ST_MakePoint(78.5776, 17.2356), 4326), 14),
  ('Pedda Amberpet (ORR Exit 11)', 'పెద్ద అంబర్‌పేట్ (ORR ఎగ్జిట్ 11)', 'orr_exit', 'Rangareddy', 'Abdullapurmet', ARRAY['exit 11','vijayawada highway','nh65'], ST_SetSRID(ST_MakePoint(78.6431, 17.3198), 4326), 14),
  ('Ghatkesar (ORR Exit 9)', 'ఘట్‌కేసర్ (ORR ఎగ్జిట్ 9)', 'orr_exit', 'Medchal-Malkajgiri', 'Ghatkesar', ARRAY['exit 9','warangal highway','infosys'], ST_SetSRID(ST_MakePoint(78.6819, 17.4485), 4326), 14),
  ('Keesara (ORR Exit 8)', 'కీసర (ORR ఎగ్జిట్ 8)', 'orr_exit', 'Medchal-Malkajgiri', 'Keesara', ARRAY['exit 8','east hyderabad'], ST_SetSRID(ST_MakePoint(78.6652, 17.5236), 4326), 14),
  ('Shamirpet (ORR Exit 7)', 'షామీర్‌పేట్ (ORR ఎగ్జిట్ 7)', 'orr_exit', 'Medchal-Malkajgiri', 'Shamirpet', ARRAY['exit 7','genome valley','karimnagar highway'], ST_SetSRID(ST_MakePoint(78.5714, 17.5968), 4326), 13),
  ('Medchal (ORR Exit 6)', 'మేడ్చల్ (ORR ఎగ్జిట్ 6)', 'orr_exit', 'Medchal-Malkajgiri', 'Medchal', ARRAY['exit 6','nagpur highway','nh44 north'], ST_SetSRID(ST_MakePoint(78.4867, 17.6297), 4326), 13),
  ('Patancheru (ORR Exit 3)', 'పటాన్‌చెరు (ORR ఎగ్జిట్ 3)', 'orr_exit', 'Sangareddy', 'Patancheru', ARRAY['exit 3','mumbai highway','nh65'], ST_SetSRID(ST_MakePoint(78.2648, 17.5287), 4326), 13),
  ('Kollur (ORR Exit 2)', 'కొల్లూరు (ORR ఎగ్జిట్ 2)', 'orr_exit', 'Sangareddy', 'Ramachandrapuram', ARRAY['exit 2','tellapur','neopolis'], ST_SetSRID(ST_MakePoint(78.2485, 17.4694), 4326), 14),
  ('Kokapet / Neopolis (ORR Exit 1)', 'కోకాపేట్ (ORR ఎగ్జిట్ 1)', 'orr_exit', 'Rangareddy', 'Gandipet', ARRAY['exit 1','financial district','gachibowli'], ST_SetSRID(ST_MakePoint(78.3324, 17.3921), 4326), 14),
  ('Bibinagar', 'బీబీనగర్', 'mandal', 'Yadadri Bhuvanagiri', 'Bibinagar', ARRAY['aiims','warangal highway'], ST_SetSRID(ST_MakePoint(78.7954, 17.4702), 4326), 13),
  ('Bhongir (Bhuvanagiri)', 'భువనగిరి', 'mandal', 'Yadadri Bhuvanagiri', 'Bhongir', ARRAY['bhuvanagiri','yadadri'], ST_SetSRID(ST_MakePoint(78.8913, 17.5112), 4326), 13),
  ('Choutuppal', 'చౌటుప్పల్', 'mandal', 'Yadadri Bhuvanagiri', 'Choutuppal', ARRAY['vijayawada highway','nh65','rrr'], ST_SetSRID(ST_MakePoint(78.8962, 17.2512), 4326), 13),
  ('Sangareddy', 'సంగారెడ్డి', 'district', 'Sangareddy', 'Sangareddy', ARRAY['iit hyderabad','kandi','mumbai highway'], ST_SetSRID(ST_MakePoint(78.0867, 17.6194), 4326), 12),
  ('Sadasivpet', 'సదాశివపేట్', 'mandal', 'Sangareddy', 'Sadasivpet', ARRAY['nh65','nimz','zaheerabad'], ST_SetSRID(ST_MakePoint(77.9511, 17.6219), 4326), 13),
  ('Zaheerabad', 'జహీరాబాద్', 'mandal', 'Sangareddy', 'Zaheerabad', ARRAY['nimz','mahindra','nh65'], ST_SetSRID(ST_MakePoint(77.6074, 17.6815), 4326), 12),
  ('Vikarabad', 'వికారాబాద్', 'district', 'Vikarabad', 'Vikarabad', ARRAY['ananthagiri','farm land','organic farms'], ST_SetSRID(ST_MakePoint(77.9048, 17.3364), 4326), 12),
  ('Moinabad', 'మొయినాబాద్', 'mandal', 'Rangareddy', 'Moinabad', ARRAY['chilkur','farmhouse','go 111'], ST_SetSRID(ST_MakePoint(78.2731, 17.3318), 4326), 13),
  ('Shabad', 'షాబాద్', 'mandal', 'Rangareddy', 'Shabad', ARRAY['welspun','amazon','chevella'], ST_SetSRID(ST_MakePoint(78.1325, 17.1995), 4326), 13),
  ('Balanagar (Mahabubnagar)', 'బాలానగర్', 'mandal', 'Mahabubnagar', 'Balanagar', ARRAY['nh44','polepally sez','jadcherla'], ST_SetSRID(ST_MakePoint(78.1632, 16.9564), 4326), 13),
  ('Jadcherla', 'జడ్చర్ల', 'mandal', 'Mahabubnagar', 'Jadcherla', ARRAY['nh44','pharma sez','mahabubnagar'], ST_SetSRID(ST_MakePoint(78.1381, 16.7623), 4326), 12),
  ('Amangal', 'ఆమనగల్లు', 'mandal', 'Rangareddy', 'Amangal', ARRAY['srisailam highway','rrr south'], ST_SetSRID(ST_MakePoint(78.5262, 16.8492), 4326), 13),
  ('Kadthal', 'కడ్తాల్', 'mandal', 'Rangareddy', 'Kadthal', ARRAY['pyramid','srisailam highway','future city'], ST_SetSRID(ST_MakePoint(78.4915, 16.9512), 4326), 13),
  ('Yacharam', 'యాచారం', 'mandal', 'Rangareddy', 'Yacharam', ARRAY['sagar highway','pharma city'], ST_SetSRID(ST_MakePoint(78.6654, 17.0581), 4326), 13),
  ('Toopran', 'తూప్రాన్', 'mandal', 'Medak', 'Toopran', ARRAY['nh44 north','rrr north'], ST_SetSRID(ST_MakePoint(78.4631, 17.8542), 4326), 13),
  ('Gajwel', 'గజ్వేల్', 'mandal', 'Siddipet', 'Gajwel', ARRAY['rajiv rahadari','rrr','kondapochamma'], ST_SetSRID(ST_MakePoint(78.6815, 17.8511), 4326), 13),
  ('Siddipet', 'సిద్దిపేట', 'district', 'Siddipet', 'Siddipet', ARRAY['komati cheruvu','karimnagar highway'], ST_SetSRID(ST_MakePoint(78.8521, 18.1019), 4326), 12),
  ('Aler', 'ఆలేరు', 'mandal', 'Yadadri Bhuvanagiri', 'Aler', ARRAY['warangal highway','yadadri'], ST_SetSRID(ST_MakePoint(79.0432, 17.6431), 4326), 13),
  ('Jangaon', 'జనగామ', 'district', 'Jangaon', 'Jangaon', ARRAY['warangal highway','nh163'], ST_SetSRID(ST_MakePoint(79.1524, 17.7248), 4326), 12),
  ('Warangal', 'వరంగల్', 'district', 'Hanumakonda', 'Hanumakonda', ARRAY['kazipet','hanumakonda','kakatiya'], ST_SetSRID(ST_MakePoint(79.5941, 17.9689), 4326), 11),
  ('Nalgonda', 'నల్గొండ', 'district', 'Nalgonda', 'Nalgonda', ARRAY['narketpally','miryalaguda'], ST_SetSRID(ST_MakePoint(79.2671, 17.0575), 4326), 12),
  ('Khammam', 'ఖమ్మం', 'district', 'Khammam', 'Khammam', ARRAY['wyra','greenfield highway'], ST_SetSRID(ST_MakePoint(80.1514, 17.2473), 4326), 12),
  ('Karimnagar', 'కరీంనగర్', 'district', 'Karimnagar', 'Karimnagar', ARRAY['manair','rajiv rahadari'], ST_SetSRID(ST_MakePoint(79.1288, 18.4386), 4326), 12),
  ('Nizamabad', 'నిజామాబాద్', 'district', 'Nizamabad', 'Nizamabad', ARRAY['armoor','nh44'], ST_SetSRID(ST_MakePoint(78.0941, 18.6725), 4326), 12),
  ('Kandi (IIT Hyderabad)', 'కంది (IIT హైదరాబాద్)', 'village', 'Sangareddy', 'Kandi', ARRAY['iit','nh65','sangareddy'], ST_SetSRID(ST_MakePoint(78.1232, 17.5947), 4326), 14),
  ('Mankhal', 'మంఖాల్', 'village', 'Rangareddy', 'Maheshwaram', ARRAY['fab city','tukkuguda','hardware park'], ST_SetSRID(ST_MakePoint(78.4721, 17.1684), 4326), 14),
  ('Nandigama', 'నందిగామ', 'mandal', 'Rangareddy', 'Nandigama', ARRAY['kothur','shadnagar','nh44'], ST_SetSRID(ST_MakePoint(78.2442, 17.1225), 4326), 13);

-- Note: Seed listings require an auth.users record in local Supabase dev.
-- In local dev (`supabase db reset`), create a seed seller & verifier user in auth.users first,
-- or run the TypeScript seed runner `scripts/seed-dev.ts` which creates 20 parcels cleanly via service_role.
-- Below we also provide a direct SQL block guarded for local Supabase environments where auth.users is writable.
DO $$
DECLARE
  v_seller_id UUID := '11111111-1111-4111-8111-111111111111';
  v_verifier_id UUID := '22222222-2222-4222-8222-222222222222';
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
    INSERT INTO auth.users (id, instance_id, aud, role, email, phone, encrypted_password, email_confirmed_at, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    VALUES
      (v_seller_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seller-seed@plotu.in', '+919848011111', crypt('SeedOnly!2026', gen_salt('bf')), NOW(), NOW(), '{"plotu_role":"seller"}'::jsonb, '{}'::jsonb, NOW(), NOW()),
      (v_verifier_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verifier-seed@plotu.in', '+919848022222', crypt('SeedOnly!2026', gen_salt('bf')), NOW(), NOW(), '{"plotu_role":"verifier"}'::jsonb, '{}'::jsonb, NOW(), NOW())
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.users (id, phone_e164, full_name, kyc_verified_name, role)
    VALUES
      (v_seller_id, '+919848011111', 'Ramesh Reddy', 'K. Ramesh Reddy', 'seller'),
      (v_verifier_id, '+919848022222', 'Plotu GIS Verifier', 'Plotu GIS Verifier', 'verifier')
    ON CONFLICT (id) DO NOTHING;

    -- 20 Realistic Telangana Parcels (Open Plots & Agricultural Land)
    INSERT INTO public.listings (
      listing_code, slug, owner_id, land_type, title_en, title_te, district, mandal, village, corridor,
      survey_or_lp_no, venture_name, area_sqyd, price_total_inr, dimensions_json, road_width_ft, road_frontage_ft, is_corner,
      attributes_json, pin_geom, seller_draft_geom, boundary_geom, boundary_tier, farm_privacy_mode,
      seller_role, seller_badge, verification_status, scorecard_json, screened_at, is_published
    ) VALUES
    -- 1. Open Plot — Maheshwaram (Tier 2 Docs Screened Pass)
    ('PLTU-TS-MHS001', 'hmda-plot-267-sqyd-maheshwaram-mankhal', v_seller_id, 'open_plot',
      '267 Sq.Yd HMDA Corner Plot near ORR Exit 14, Mankhal', 'మహేశ్వరం మంఖాల్‌లో 267 గజాల HMDA కార్నర్ ప్లాట్',
      'Rangareddy', 'Maheshwaram', 'Mankhal', 'Maheshwaram', 'LP No. 000412/LO/Plg/HMDA/2023', 'Greenleaf Enclave',
      267, 6408000, '{"mode":"rectangular","length_ft":60,"breadth_ft":40,"facing":"East"}'::jsonb, 40, 40, TRUE,
      '{"hmda_approved":true,"rera_registered":true,"underground_drainage":true,"clear_title":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.4721, 17.1684), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.4719 17.1683,78.4723 17.1683,78.4723 17.1686,78.4719 17.1686,78.4719 17.1683))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"40ft_bt"}'::jsonb, NOW() - INTERVAL '4 days', TRUE),

    -- 2. Farm Land — Future City / Mucherla (Tier 2 Docs Screened Pass, Exact Boundary)
    ('PLTU-TS-FCT002', '6-5-acre-red-soil-farm-mucherla-future-city', v_seller_id, 'farm_land',
      '6.5 Acres Red Soil Agricultural Land — Mucherla Future City Belt', 'ముచ్చెర్ల ఫ్యూచర్ సిటీ సమీపంలో 6.5 ఎకరాల ఎర్ర నేల వ్యవసాయ భూమి',
      'Rangareddy', 'Kandukur', 'Mucherla', 'Future City', 'Sy. No. 214/AA, 214/E', NULL,
      31460, 27300000, '{"mode":"frontage","frontage_ft":210,"depth_approx_ft":1350}'::jsonb, 33, 210, FALSE,
      '{"soil_type":"Red Loamy","borewells":2,"fencing":"Chain Link","passbook":"Dharani / Bhu Bharati Digital"}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.5284, 17.0785), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.5276 17.0778,78.5293 17.0778,78.5293 17.0793,78.5276 17.0793,78.5276 17.0778))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"clear","approach_road":"33ft_bt"}'::jsonb, NOW() - INTERVAL '2 days', TRUE),

    -- 3. Farm Land — Shadnagar (Tier 2 Docs Screened Pass, Approximate 500m Privacy)
    ('PLTU-TS-SHD003', '4-25-acre-mango-orchard-shadnagar-farooqnagar', v_seller_id, 'farm_land',
      '4.25 Acres Mango Orchard with Borewell, Farooqnagar Shadnagar', 'షాద్‌నగర్ ఫరూక్‌నగర్‌లో 4.25 ఎకరాల మామిడి తోట',
      'Rangareddy', 'Farooqnagar', 'Elikatta', 'Shadnagar', 'Sy. No. 89/A/1', NULL,
      20570, 14875000, '{"mode":"frontage","frontage_ft":165}'::jsonb, 30, 165, FALSE,
      '{"soil_type":"Red Soil","borewells":2,"trees":"240 Banganapalli Mango","electricity":"3-Phase Free Agri"}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.2036, 17.0681), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.2029 17.0675,78.2043 17.0675,78.2043 17.0687,78.2029 17.0687,78.2029 17.0675))'), 4326),
      'indicative_satellite', 'approximate_500m', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"clear","approach_road":"30ft_gravel"}'::jsonb, NOW() - INTERVAL '6 days', TRUE),

    -- 4. Open Plot — Raviryal ORR Exit 13 (Tier 2 Docs Screened Pass)
    ('PLTU-TS-RVR004', '200-sqyd-east-facing-plot-raviryal-exit-13', v_seller_id, 'open_plot',
      '200 Sq.Yd East-Facing HMDA Plot — 1.8 km from ORR Exit 13', 'రావిర్యాల ORR ఎగ్జిట్ 13 వద్ద 200 గజాల తూర్పు ముఖం ప్లాట్',
      'Rangareddy', 'Maheshwaram', 'Raviryal', 'Raviryal', 'LP No. 000198/LO/HMDA/2022', 'Raviryal Crest',
      200, 6600000, '{"mode":"rectangular","length_ft":60,"breadth_ft":30,"facing":"East"}'::jsonb, 30, 30, FALSE,
      '{"hmda_approved":true,"rera_registered":true,"gated":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.4978, 17.2134), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.4976 17.2133,78.4979 17.2133,78.4979 17.2135,78.4976 17.2135,78.4976 17.2133))'), 4326),
      'indicative_satellite', 'exact', 'developer', 'Developer', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"30ft_cc"}'::jsonb, NOW() - INTERVAL '1 day', TRUE),

    -- 5. Open Plot — Shankarpally / Mokila (Tier 2 Docs Screened Pass)
    ('PLTU-TS-SHK005', '300-sqyd-villa-plot-mokila-shankarpally', v_seller_id, 'open_plot',
      '300 Sq.Yd Villa Plot in HMDA Gated Layout, Mokila', 'మోకిల శంకర్‌పల్లిలో 300 గజాల విల్లా ప్లాట్',
      'Rangareddy', 'Shankarpally', 'Mokila', 'Shankarpally', 'LP No. 000771/LO/HMDA/2021', 'Mokila Meadows',
      300, 14400000, '{"mode":"rectangular","length_ft":60,"breadth_ft":45,"facing":"North"}'::jsonb, 40, 45, FALSE,
      '{"hmda_approved":true,"rera_registered":true,"clubhouse":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.1981, 17.4342), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.1979 17.4341,78.1983 17.4341,78.1983 17.4344,78.1979 17.4344,78.1979 17.4341))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"40ft_bt"}'::jsonb, NOW() - INTERVAL '3 days', TRUE),

    -- 6. Open Plot — Yadagirigutta (Tier 1 Unscreened Seller Sketch)
    ('PLTU-TS-YDG006', '167-sqyd-dtcp-plot-yadagirigutta-nh163', v_seller_id, 'open_plot',
      '167 Sq.Yd DTCP Layout Plot off NH-163, Yadagirigutta', 'యాదగిరిగుట్ట NH-163 సమీపంలో 167 గజాల DTCP ప్లాట్',
      'Yadadri Bhuvanagiri', 'Yadagirigutta', 'Vangapally', 'Yadagirigutta', 'TLP No. 142/2023/H', 'Yadadri Heights',
      167, 2171000, '{"mode":"rectangular","length_ft":50,"breadth_ft":30,"facing":"West"}'::jsonb, 33, 30, FALSE,
      '{"dtcp_claimed":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.9445, 17.5882), 4326),
      ST_SetSRID(ST_GeomFromText('POLYGON((78.9443 17.5881,78.9446 17.5881,78.9446 17.5883,78.9443 17.5883,78.9443 17.5881))'), 4326),
      NULL, 'seller_sketch', 'exact', 'authorized_mediator', 'Authorized Mediator', 'unscreened',
      '{}'::jsonb, NULL, TRUE),

    -- 7. Farm Land — Chevella (Tier 2 Docs Screened Caution — Narrow Approach Road)
    ('PLTU-TS-CHV007', '3-acre-farm-land-chevella-shabad-road', v_seller_id, 'farm_land',
      '3.0 Acres Clear Passbook Land near Chevella', 'చేవెళ్ల సమీపంలో 3 ఎకరాల వ్యవసాయ భూమి',
      'Rangareddy', 'Chevella', 'Aloor', 'Chevella', 'Sy. No. 112/E', NULL,
      14520, 16500000, '{"mode":"frontage","frontage_ft":120}'::jsonb, 18, 120, FALSE,
      '{"soil_type":"Red Soil","borewells":1}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.1369, 17.3065), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.1363 17.3060,78.1375 17.3060,78.1375 17.3070,78.1363 17.3070,78.1363 17.3060))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_caution',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"clear","approach_road":"caution_18ft_kacha"}'::jsonb, NOW() - INTERVAL '5 days', TRUE),

    -- 8. Open Plot — Tukkuguda (Tier 2 Docs Screened Pass)
    ('PLTU-TS-TKG008', '240-sqyd-corner-plot-tukkuguda-srisailam-hwy', v_seller_id, 'open_plot',
      '240 Sq.Yd HMDA Plot off Srisailam Highway, Tukkuguda', 'తుక్కుగూడ శ్రీశైలం హైవే వద్ద 240 గజాల HMDA ప్లాట్',
      'Rangareddy', 'Maheshwaram', 'Tukkuguda', 'Maheshwaram', 'LP No. 000310/LO/HMDA/2023', 'SouthGate Greens',
      240, 8160000, '{"mode":"rectangular","length_ft":54,"breadth_ft":40,"facing":"North-East"}'::jsonb, 40, 40, TRUE,
      '{"hmda_approved":true,"rera_registered":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.4774, 17.1991), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.4772 17.1990,78.4776 17.1990,78.4776 17.1992,78.4772 17.1992,78.4772 17.1990))'), 4326),
      'indicative_satellite', 'exact', 'developer', 'Developer', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"40ft_bt"}'::jsonb, NOW() - INTERVAL '2 days', TRUE),

    -- 9. Farm Land — Vikarabad (Tier 1 Unscreened, Approximate 500m Privacy)
    ('PLTU-TS-VKB009', '8-acre-organic-farmland-vikarabad-ananthagiri', v_seller_id, 'farm_land',
      '8.0 Acres Scenic Agricultural Land near Ananthagiri Hills', 'అనంతగిరి కొండల వద్ద 8 ఎకరాల వ్యవసాయ భూమి',
      'Vikarabad', 'Vikarabad', 'Kerelly', 'Vikarabad', 'Sy. No. 54/A, 55/AA', NULL,
      38720, 19200000, '{"mode":"frontage","frontage_ft":280}'::jsonb, 25, 280, FALSE,
      '{"soil_type":"Red Gravel","borewells":1}'::jsonb,
      ST_SetSRID(ST_MakePoint(77.9048, 17.3364), 4326), NULL, NULL, 'seller_sketch', 'approximate_500m',
      'direct_owner', 'Direct Owner ✓', 'unscreened', '{}'::jsonb, NULL, TRUE),

    -- 10. Open Plot — Adibatla (Tier 2 Docs Screened Pass)
    ('PLTU-TS-ADB010', '180-sqyd-plot-adibatla-tcs-corridor', v_seller_id, 'open_plot',
      '180 Sq.Yd HMDA Plot — 1.2 km from TCS Adibatla', 'ఆదిభట్ల TCS సమీపంలో 180 గజాల HMDA ప్లాట్',
      'Rangareddy', 'Ibrahimpatnam', 'Adibatla', 'Raviryal', 'LP No. 000604/LO/HMDA/2022', 'AeroPark Phase 2',
      180, 5040000, '{"mode":"rectangular","length_ft":54,"breadth_ft":30,"facing":"East"}'::jsonb, 30, 30, FALSE,
      '{"hmda_approved":true,"rera_registered":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.5542, 17.2321), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.5540 17.2320,78.5543 17.2320,78.5543 17.2322,78.5540 17.2322,78.5540 17.2320))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"30ft_bt"}'::jsonb, NOW() - INTERVAL '7 days', TRUE),

    -- 11. Open Plot — Kollur ORR Exit 2 (Tier 2 Docs Screened Pass)
    ('PLTU-TS-KLR011', '350-sqyd-premium-plot-kollur-orr-exit-2', v_seller_id, 'open_plot',
      '350 Sq.Yd Premium Corner Plot near ORR Exit 2, Kollur', 'కొల్లూరు ORR ఎగ్జిట్ 2 వద్ద 350 గజాల కార్నర్ ప్లాట్',
      'Sangareddy', 'Ramachandrapuram', 'Kollur', 'Shankarpally', 'LP No. 000812/LO/HMDA/2023', 'Westwind Avenue',
      350, 26250000, '{"mode":"rectangular","length_ft":63,"breadth_ft":50,"facing":"North-East"}'::jsonb, 60, 50, TRUE,
      '{"hmda_approved":true,"rera_registered":true,"underground_power":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.2485, 17.4694), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.2483 17.4693,78.2487 17.4693,78.2487 17.4696,78.2483 17.4696,78.2483 17.4693))'), 4326),
      'indicative_satellite', 'exact', 'developer', 'Developer', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"60ft_bt"}'::jsonb, NOW() - INTERVAL '1 day', TRUE),

    -- 12. Farm Land — Kadthal Future City South (Tier 2 Docs Screened Pass)
    ('PLTU-TS-KDT012', '5-acre-bt-road-facing-farm-kadthal', v_seller_id, 'farm_land',
      '5.0 Acres BT Road Facing Agricultural Land, Kadthal', 'కడ్తాల్‌లో BT రోడ్డు ఫేసింగ్ 5 ఎకరాల వ్యవసాయ భూమి',
      'Rangareddy', 'Kadthal', 'Mudwin', 'Future City', 'Sy. No. 318/AA', NULL,
      24200, 17500000, '{"mode":"frontage","frontage_ft":195}'::jsonb, 40, 195, FALSE,
      '{"soil_type":"Red Soil","borewells":2,"fencing":"Precast Compound"}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.4915, 16.9512), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.4908 16.9506,78.4922 16.9506,78.4922 16.9518,78.4908 16.9518,78.4908 16.9506))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"clear","approach_road":"40ft_bt"}'::jsonb, NOW() - INTERVAL '3 days', TRUE),

    -- 13. Open Plot — Bibinagar AIIMS Corridor (Tier 2 Docs Screened Pass)
    ('PLTU-TS-BBN013', '200-sqyd-hmda-plot-bibinagar-aiims', v_seller_id, 'open_plot',
      '200 Sq.Yd HMDA Plot near AIIMS Bibinagar, Warangal Highway', 'బీబీనగర్ AIIMS వద్ద 200 గజాల HMDA ప్లాట్',
      'Yadadri Bhuvanagiri', 'Bibinagar', 'Gudur', 'Yadagirigutta', 'LP No. 000249/LO/HMDA/2023', 'Eastline Gardens',
      200, 3200000, '{"mode":"rectangular","length_ft":60,"breadth_ft":30,"facing":"East"}'::jsonb, 33, 30, FALSE,
      '{"hmda_approved":true,"rera_registered":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.7954, 17.4702), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.7952 17.4701,78.7955 17.4701,78.7955 17.4703,78.7952 17.4703,78.7952 17.4701))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"33ft_bt"}'::jsonb, NOW() - INTERVAL '4 days', TRUE),

    -- 14. Open Plot — Kothur NH-44 (Tier 1 Unscreened Seller Sketch)
    ('PLTU-TS-KTR014', '220-sqyd-plot-kothur-thimmapur-nh44', v_seller_id, 'open_plot',
      '220 Sq.Yd Open Plot near Thimmapur, Kothur NH-44', 'కొత్తూరు తిమ్మాపూర్ వద్ద 220 గజాల ఓపెన్ ప్లాట్',
      'Rangareddy', 'Kothur', 'Thimmapur', 'Shadnagar', 'LP No. 000188/LO/HMDA/2020', 'NH44 Enclave',
      220, 4180000, '{"mode":"irregular","north_ft":33,"south_ft":33,"east_ft":60,"west_ft":60}'::jsonb, 30, 33, FALSE,
      '{"hmda_claimed":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.2889, 17.1436), 4326),
      ST_SetSRID(ST_GeomFromText('POLYGON((78.2887 17.1435,78.2891 17.1435,78.2891 17.1437,78.2887 17.1437,78.2887 17.1435))'), 4326),
      NULL, 'seller_sketch', 'exact', 'authorized_mediator', 'Authorized Mediator', 'unscreened',
      '{}'::jsonb, NULL, TRUE),

    -- 15. Farm Land — Moinabad (Tier 2 Blocker — FTL / GO 111 Caution Flag for Demo Transparency)
    ('PLTU-TS-MNB015', '2-5-acre-farm-parcel-moinabad-buffer', v_seller_id, 'farm_land',
      '2.5 Acres Farm Parcel near Moinabad (Screening Flagged)', 'మొయినాబాద్ సమీపంలో 2.5 ఎకరాల భూమి (స్క్రీనింగ్ హెచ్చరిక)',
      'Rangareddy', 'Moinabad', 'Aziznagar', 'Chevella', 'Sy. No. 176/E', NULL,
      12100, 32500000, '{"mode":"frontage","frontage_ft":140}'::jsonb, 30, 140, FALSE,
      '{"soil_type":"Black Cotton"}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.2731, 17.3318), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.2726 17.3314,78.2736 17.3314,78.2736 17.3322,78.2726 17.3322,78.2726 17.3314))'), 4326),
      'indicative_satellite', 'exact', 'authorized_mediator', 'Authorized Mediator', 'docs_screened_blocker',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"blocker_ftl_buffer","approach_road":"30ft_bt"}'::jsonb, NOW() - INTERVAL '2 days', TRUE),

    -- 16. Farm Land — Sadasivpet NH-65 (Tier 2 Docs Screened Pass)
    ('PLTU-TS-SDS016', '7-acre-nh65-corridor-farmland-sadasivpet', v_seller_id, 'farm_land',
      '7.0 Acres Agricultural Land near Sadasivpet RRR Interchange', 'సదాశివపేట్ RRR వద్ద 7 ఎకరాల వ్యవసాయ భూమి',
      'Sangareddy', 'Sadasivpet', 'Aroor', 'Sangareddy', 'Sy. No. 402/A', NULL,
      33880, 22400000, '{"mode":"frontage","frontage_ft":240}'::jsonb, 33, 240, FALSE,
      '{"soil_type":"Red Soil","borewells":2}'::jsonb,
      ST_SetSRID(ST_MakePoint(77.9511, 17.6219), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((77.9502 17.6211,77.9520 17.6211,77.9520 17.6227,77.9502 17.6227,77.9502 17.6211))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"clear","approach_road":"33ft_bt"}'::jsonb, NOW() - INTERVAL '5 days', TRUE),

    -- 17. Open Plot — Kandi / IIT Hyderabad (Tier 2 Docs Screened Pass)
    ('PLTU-TS-KND017', '200-sqyd-hmda-plot-kandi-iit-hyderabad', v_seller_id, 'open_plot',
      '200 Sq.Yd HMDA Plot — 2 km from IIT Hyderabad, Kandi', 'కంది IIT హైదరాబాద్ వద్ద 200 గజాల HMDA ప్లాట్',
      'Sangareddy', 'Kandi', 'Kandi', 'Sangareddy', 'LP No. 000511/LO/HMDA/2023', 'IIT Enclave',
      200, 4800000, '{"mode":"rectangular","length_ft":60,"breadth_ft":30,"facing":"North"}'::jsonb, 40, 30, FALSE,
      '{"hmda_approved":true,"rera_registered":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.1232, 17.5947), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.1230 17.5946,78.1234 17.5946,78.1234 17.5948,78.1230 17.5948,78.1230 17.5946))'), 4326),
      'indicative_satellite', 'exact', 'developer', 'Developer', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"40ft_bt"}'::jsonb, NOW() - INTERVAL '2 days', TRUE),

    -- 18. Farm Land — Choutuppal NH-65 (Tier 2 Docs Screened Pass, Approximate 500m Privacy)
    ('PLTU-TS-CHT018', '5-5-acre-farm-land-choutuppal-vijayawada-hwy', v_seller_id, 'farm_land',
      '5.5 Acres Red Soil Land off Vijayawada Highway, Choutuppal', 'చౌటుప్పల్ విజయవాడ హైవే వద్ద 5.5 ఎకరాల వ్యవసాయ భూమి',
      'Yadadri Bhuvanagiri', 'Choutuppal', 'Tupranpet', 'Choutuppal', 'Sy. No. 266/AA', NULL,
      26620, 24750000, '{"mode":"frontage","frontage_ft":180}'::jsonb, 30, 180, FALSE,
      '{"soil_type":"Red Soil","borewells":1,"drip_irrigation":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.8962, 17.2512), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.8955 17.2506,78.8969 17.2506,78.8969 17.2518,78.8955 17.2518,78.8955 17.2506))'), 4326),
      'indicative_satellite', 'approximate_500m', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"na_agri","master_plan_ftl":"clear","approach_road":"30ft_bt"}'::jsonb, NOW() - INTERVAL '8 days', TRUE),

    -- 19. Open Plot — Shamirpet Genome Valley (Tier 2 Docs Screened Pass)
    ('PLTU-TS-SMP019', '250-sqyd-hmda-plot-shamirpet-orr-exit-7', v_seller_id, 'open_plot',
      '250 Sq.Yd HMDA Plot near Genome Valley, Shamirpet', 'షామీర్‌పేట్ జీనోమ్ వ్యాలీ వద్ద 250 గజాల HMDA ప్లాట్',
      'Medchal-Malkajgiri', 'Shamirpet', 'Turkapally', 'Shamirpet', 'LP No. 000488/LO/HMDA/2023', 'Biotech Greens',
      250, 7250000, '{"mode":"rectangular","length_ft":56.25,"breadth_ft":40,"facing":"East"}'::jsonb, 40, 40, TRUE,
      '{"hmda_approved":true,"rera_registered":true}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.5714, 17.5968), 4326), NULL,
      ST_SetSRID(ST_GeomFromText('POLYGON((78.5712 17.5967,78.5716 17.5967,78.5716 17.5969,78.5712 17.5969,78.5712 17.5967))'), 4326),
      'indicative_satellite', 'exact', 'direct_owner', 'Direct Owner ✓', 'docs_screened_pass',
      '{"bhu_bharati_ror":"pass","section_22a":"clear","igrs_ec_1983":"clear","lp_rera":"verified","master_plan_ftl":"clear","approach_road":"40ft_bt"}'::jsonb, NOW() - INTERVAL '3 days', TRUE),

    -- 20. Farm Land — Gajwel / Kondapochamma (Tier 1 Unscreened Seller Sketch)
    ('PLTU-TS-GJW020', '4-acre-irrigated-farmland-gajwel-rrr', v_seller_id, 'farm_land',
      '4.0 Acres Irrigated Farm Land near Gajwel RRR Belt', 'గజ్వేల్ RRR సమీపంలో 4 ఎకరాల సాగు భూమి',
      'Siddipet', 'Gajwel', 'Pragnapur', 'Gajwel', 'Sy. No. 91/E', NULL,
      19360, 11200000, '{"mode":"frontage","frontage_ft":150}'::jsonb, 24, 150, FALSE,
      '{"soil_type":"Red Loamy","borewells":1}'::jsonb,
      ST_SetSRID(ST_MakePoint(78.6815, 17.8511), 4326),
      ST_SetSRID(ST_GeomFromText('POLYGON((78.6809 17.8506,78.6821 17.8506,78.6821 17.8516,78.6809 17.8516,78.6809 17.8506))'), 4326),
      NULL, 'seller_sketch', 'exact', 'direct_owner', 'Direct Owner ✓', 'unscreened',
      '{}'::jsonb, NULL, TRUE)
    ON CONFLICT (listing_code) DO NOTHING;
  END IF;
END $$;
