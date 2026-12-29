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

