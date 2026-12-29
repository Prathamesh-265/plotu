import React from 'react';
import { NextRequest, NextResponse } from 'next/server';
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  renderToBuffer,
} from '@react-pdf/renderer';
import QRCode from 'qrcode';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { FALLBACK_LISTINGS, type PublicListing } from '@/lib/data/listings';
import {
  formatInrFull,
  formatDimensionsSummary,
  sqydToAcres,
  sqydToGuntas,
} from '@/lib/geo/units';

const IdSchema = z.string().uuid();

const styles = StyleSheet.create({
  page: { padding: 32, fontFamily: 'Helvetica', fontSize: 10, color: '#111827', backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1.5, borderBottomColor: '#111827', paddingBottom: 12, marginBottom: 16 },
  brand: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  tagline: { fontSize: 8.5, color: '#475569', marginTop: 2 },
  badgeBox: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 4, backgroundColor: '#D1FAE5' },
  badgeText: { fontSize: 9, fontWeight: 'bold', color: '#047857' },
  title: { fontSize: 14, fontWeight: 'bold', marginBottom: 4 },
  sub: { fontSize: 9.5, color: '#475569', marginBottom: 14 },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  card: { flex: 1, padding: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 4 },
  label: { fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 3 },
  val: { fontSize: 11, fontWeight: 'bold', color: '#111827' },
  sectionTitle: { fontSize: 11, fontWeight: 'bold', marginTop: 10, marginBottom: 6, color: '#111827' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 0.75, borderBottomColor: '#E2E8F0' },
  disclaimer: { marginTop: 14, padding: 10, backgroundColor: '#FEF3C7', borderRadius: 4, fontSize: 8, color: '#92400E', lineHeight: 1.4 },
  footer: { marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 10 },
  qr: { width: 68, height: 68 },
});

/**
 * Generates the Plotu Verified Land Card PDF with PLTU-TS-... ID and plotu.in/land/[slug] QR code.
 * Delivered regardless of Pass, Caution, or Blocker outcome for complete buyer transparency.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid listing ID' }, { status: 400 });
  }

  let listing: PublicListing | null = null;
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase
        .from('public_listings_view')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (data) listing = data as unknown as PublicListing;
    } catch {
      // fallback
    }
  }
  if (!listing) {
    listing = FALLBACK_LISTINGS.find((l) => l.id === id) ?? null;
  }
  if (!listing) {
    return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://plotu.in';
  const permalink = `${siteUrl}/land/${listing.slug}`;
  const qrDataUrl = await QRCode.toDataURL(permalink, { margin: 1, width: 140 });

  // Tier 1 gets no Land Card: only screened listings (pass or fail) have one
  if (['unscreened', 'screening_in_progress'].includes(listing.verification_status)) {
    return NextResponse.json({ error: 'Land Card is available after document screening' }, { status: 404 });
  }

  const statusText =
    listing.verification_status === 'docs_screened_pass'
      ? 'TIER 2: DOCS SCREENED PASS'
      : listing.verification_status === 'docs_screened_blocker'
      ? 'TIER 2: LEGAL BLOCKER FLAGGED'
      : listing.verification_status === 'docs_screened_caution'
      ? 'TIER 2: SCREENED WITH CAUTION'
      : 'TIER 1: UNSCREENED LISTING';

  const scorecardRows = [
    ['Bhu Bharati ROR-1B & Bhudhaar', listing.scorecard_json?.bhu_bharati_ror ?? 'Not Screened'],
    ['Section 22-A Prohibited Lands', listing.scorecard_json?.section_22a ?? 'Not Screened'],
    ['IGRS EC (1983–Present)', listing.scorecard_json?.igrs_ec_1983 ?? 'Not Screened'],
    ['HMDA / DTCP LP & RERA', listing.scorecard_json?.lp_rera ?? 'Not Screened'],
    ['Master Plan & FTL / Buffer', listing.scorecard_json?.master_plan_ftl ?? 'Not Screened'],
    ['Approach Road Access', listing.scorecard_json?.approach_road ?? 'Not Screened'],
  ];

  const doc = (
    <Document title={`Plotu Land Card ${listing.listing_code}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>plotu</Text>
            <Text style={styles.tagline}>
              Verified Open Plots & Agricultural Land in Telangana · plotu.in
            </Text>
          </View>
          <View style={styles.badgeBox}>
            <Text style={styles.badgeText}>{statusText}</Text>
          </View>
        </View>

        <Text style={styles.title}>{listing.title_en}</Text>
        <Text style={styles.sub}>
          Card ID: {listing.listing_code} · {listing.village}, {listing.mandal}, {listing.district}{' '}
          · {listing.survey_or_lp_no}
        </Text>

        <View style={styles.grid}>
          <View style={styles.card}>
            <Text style={styles.label}>Asking Price</Text>
            <Text style={styles.val}>{formatInrFull(listing.price_total_inr)}</Text>
            <Text style={{ fontSize: 8.5, color: '#475569', marginTop: 2 }}>
              {listing.land_type === 'farm_land'
                ? `${formatInrFull(listing.price_per_acre_inr)} / Acre`
                : `${formatInrFull(listing.price_per_sqyd_inr)} / Sq.Yd`}
            </Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Area & Conversions</Text>
            <Text style={styles.val}>
              {Math.round(listing.area_sqyd).toLocaleString('en-IN')} Sq.Yd
            </Text>
            <Text style={{ fontSize: 8.5, color: '#475569', marginTop: 2 }}>
              {sqydToAcres(listing.area_sqyd)} Acres · {sqydToGuntas(listing.area_sqyd)} Guntas
            </Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Dimensions & Seller</Text>
            <Text style={styles.val}>{listing.seller_badge}</Text>
            <Text style={{ fontSize: 8.5, color: '#475569', marginTop: 2 }}>
              {formatDimensionsSummary(
                listing.dimensions_json,
                listing.road_width_ft,
                listing.road_frontage_ft,
                listing.is_corner
              )}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Document Screening Scorecard</Text>
        {scorecardRows.map(([label, val]) => (
          <View key={label} style={styles.row}>
            <Text style={{ color: '#475569' }}>{label}</Text>
            <Text style={{ fontWeight: 'bold' }}>{String(val).replaceAll('_', ' ')}</Text>
          </View>
        ))}

        <Text style={styles.sectionTitle}>Scope Matrix (Checked vs. Not Checked)</Text>
        <Text style={{ fontSize: 8.5, color: '#475569', lineHeight: 1.5 }}>
          CHECKED (Tier 2): Online Bhu Bharati ROR-1B & Bhudhaar extract, Section 22-A prohibited
          lands lookup, IGRS EC (1983–present), HMDA/DTCP LP & RERA status, Master Plan/FTL
          indicative overlay, and satellite boundary trace.{'\n'}
          NOT CHECKED: Physical on-ground FMB/DGPS boundary staking, 30-year advocate link document
          opinion, pending civil court litigation, or soil/groundwater testing.
        </Text>

        <View style={styles.disclaimer}>
          <Text>
            LEGAL DISCLAIMER: This Plotu Verified Land Card is a remote document & satellite
            screening report prepared on{' '}
            {listing.screened_at
              ? new Date(listing.screened_at).toLocaleDateString('en-IN')
              : new Date().toLocaleDateString('en-IN')}
            . It is delivered regardless of Pass or Fail outcome and does NOT constitute a legal
            title guarantee or licensed physical survey. Verify physical boundaries and consult a
            Telangana real estate advocate before executing any agreement or registration.
          </Text>
        </View>

        <View style={styles.footer}>
          <View>
            <Text style={{ fontWeight: 'bold', fontSize: 9 }}>Scan to verify live status on Plotu</Text>
            <Text style={{ fontSize: 8, color: '#475569', marginTop: 2 }}>{permalink}</Text>
            <Text style={{ fontSize: 8, color: '#475569', marginTop: 2 }}>
              ID: {listing.listing_code} · DPDP Rules 2025 Compliant
            </Text>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
          <Image src={qrDataUrl} style={styles.qr} />
        </View>
      </Page>
    </Document>
  );

  const pdfBuffer = await renderToBuffer(doc);
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${listing.listing_code}-land-card.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
