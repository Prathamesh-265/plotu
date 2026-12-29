'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  X,
  ShieldCheck,
  AlertTriangle,
  OctagonAlert,
  Navigation,
  PhoneCall,
  FileDown,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Lock,
} from 'lucide-react';
import { DICTIONARY, type Locale } from '@/lib/i18n/dictionary';
import {
  formatInrCompact,
  formatInrFull,
  formatDimensionsSummary,
  sqydToAcres,
  sqydToGuntas,
} from '@/lib/geo/units';
import type { PublicListing } from '@/lib/data/listings';
import { OtpGateModal } from '@/components/auth/OtpGateModal';

interface PropertyDetailCardProps {
  listing: PublicListing;
  locale: Locale;
  corridorRange: { minInr: number; maxInr: number };
  onClose?: () => void;
  embedded?: boolean;
}

interface UnlockedPayload {
  seller_phone_e164: string;
  whatsapp_url: string;
  google_maps_url: string;
  unlocks_remaining_today: number;
}

const SCORECARD_LABELS: { key: string; label: string }[] = [
  { key: 'bhu_bharati_ror', label: 'Bhu Bharati ROR-1B & Bhudhaar' },
  { key: 'section_22a', label: 'Section 22-A Prohibited Lands' },
  { key: 'igrs_ec_1983', label: 'IGRS EC (1983–Present)' },
  { key: 'lp_rera', label: 'HMDA / DTCP LP & RERA' },
  { key: 'master_plan_ftl', label: 'Master Plan & FTL / Buffer' },
  { key: 'approach_road', label: 'Approach Road Access' },
];

export function PropertyDetailCard({
  listing,
  locale,
  corridorRange,
  onClose,
  embedded = false,
}: PropertyDetailCardProps) {
  const t = DICTIONARY[locale];
  const [showOtp, setShowOtp] = useState(false);
  const [unlocked, setUnlocked] = useState<UnlockedPayload | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<string | null>(null);

  const unitRate =
    listing.land_type === 'farm_land' ? listing.price_per_acre_inr : listing.price_per_sqyd_inr;
  const unitSuffix = listing.land_type === 'farm_land' ? '/Acre' : '/Sq.Yd';

  const rangeSpan = Math.max(1, corridorRange.maxInr - corridorRange.minInr);
  const rangePct = Math.min(
    100,
    Math.max(0, ((unitRate - corridorRange.minInr) / rangeSpan) * 100)
  );

  const attemptUnlock = async () => {
    setUnlockError(null);
    const res = await fetch(`/api/listings/${listing.id}/unlock`, { method: 'POST' });
    if (res.status === 401) {
      setShowOtp(true);
      return;
    }
    const data = (await res.json()) as UnlockedPayload & { error?: string };
    if (!res.ok) {
      setUnlockError(data.error || 'Could not unlock contact details');
      return;
    }
    setUnlocked(data);
  };

  const sendFeedback = async (status: 'available' | 'sold_out' | 'price_changed' | 'no_response') => {
    const res = await fetch(`/api/listings/${listing.id}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ availability_feedback: status }),
    });
    if (res.ok) setFeedbackSent(status);
  };

  const statusBadge = (() => {
    if (listing.verification_status === 'docs_screened_pass') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.docsScreened}
        </span>
      );
    }
    if (listing.verification_status === 'docs_screened_blocker') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
          <OctagonAlert className="h-3.5 w-3.5" /> {t.blocker}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
        <AlertTriangle className="h-3.5 w-3.5" />{' '}
        {listing.verification_status === 'docs_screened_caution' ? t.caution : t.unscreened}
      </span>
    );
  })();

  const wrapperClass = embedded
    ? 'w-full rounded-2xl plotu-floating overflow-hidden'
    : 'fixed top-20 right-3 bottom-20 z-20 w-[calc(100vw-24px)] sm:w-[410px] rounded-2xl plotu-floating overflow-y-auto';

  return (
    <>
      <aside className={wrapperClass}>
        <div className="p-4 space-y-4">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#475569]">
                {t.launchBeta}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  listing.land_type === 'farm_land'
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'bg-[#DBEAFE] text-[#1D4ED8]'
                }`}
              >
                {listing.land_type === 'farm_land' ? t.farmLand : t.openPlots}
              </span>
              {statusBadge}
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-[#475569] hover:bg-[#F8FAFC] shrink-0"
                aria-label="Close detail card"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Title & Location */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-[#475569]">{listing.listing_code}</span>
              <span className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 text-[11px] font-semibold text-[#111827]">
                {listing.seller_badge}
              </span>
            </div>
            <h1 className="mt-1 text-base font-bold text-[#111827] leading-snug">
              {locale === 'te' && listing.title_te ? listing.title_te : listing.title_en}
            </h1>
            <p className="mt-0.5 text-xs text-[#475569]">
              {listing.village}, {listing.mandal}, {listing.district} · {listing.survey_or_lp_no}
            </p>
          </div>

          {/* Price & Automatic Unit Conversions */}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2.5">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-xl font-bold text-[#111827] tabular-nums">
                  {formatInrCompact(listing.price_total_inr)}
                </div>
                <div className="text-[11px] text-[#475569] tabular-nums">
                  {formatInrFull(unitRate)}
                  {unitSuffix}
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs font-semibold text-[#111827]">
                  {sqydToAcres(listing.area_sqyd)} Ac · {sqydToGuntas(listing.area_sqyd)} Guntas
                </div>
                <div className="text-[11px] text-[#475569]">
                  {Math.round(listing.area_sqyd).toLocaleString('en-IN')} Sq.Yd
                </div>
              </div>
            </div>

            {/* Corridor Price Range Indicator Bar */}
            <div>
              <div className="flex items-center justify-between text-[10px] text-[#475569] mb-1 tabular-nums">
                <span>{listing.corridor || listing.mandal} Range</span>
                <span>
                  {formatInrCompact(corridorRange.minInr)} – {formatInrCompact(corridorRange.maxInr)}
                  {unitSuffix}
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-[#E2E8F0]">
                <div
                  className="absolute top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-[#111827] border-2 border-white shadow"
                  style={{ left: `calc(${rangePct}% - 7px)` }}
                />
              </div>
            </div>

            {/* Dimensions & Road Frontage */}
            <div className="pt-1 border-t border-[#E2E8F0] text-xs font-medium text-[#111827] tabular-nums">
              {formatDimensionsSummary(
                listing.dimensions_json,
                listing.road_width_ft,
                listing.road_frontage_ft,
                listing.is_corner
              )}
            </div>
          </div>

          {/* Date-Stamped Document Screening Scorecard */}
          <div className="rounded-xl border border-[#E2E8F0] p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-bold text-[#111827]">Document Screening Scorecard</h2>
              <span className="text-[10px] text-[#475569] tabular-nums">
                {listing.screened_at
                  ? `Screened ${new Date(listing.screened_at).toLocaleDateString('en-IN')}`
                  : 'Tier 1 Unscreened'}
              </span>
            </div>
            <div className="space-y-1.5">
              {SCORECARD_LABELS.map((item) => {
                const val = listing.scorecard_json?.[item.key];
                const isClear = val === 'pass' || val === 'clear' || val === 'verified' || (val && !val.includes('caution') && !val.includes('blocker') && val !== 'na_agri');
                const isBlocker = val?.includes('blocker');
                const isCaution = val?.includes('caution');
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between text-xs py-1 border-b border-[#F1F5F9] last:border-0"
                  >
                    <span className="text-[#475569]">{item.label}</span>
                    <span
                      className={`font-semibold ${
                        !val
                          ? 'text-[#64748B]'
                          : isBlocker
                          ? 'text-[#B91C1C]'
                          : isCaution
                          ? 'text-[#B45309]'
                          : isClear
                          ? 'text-[#047857]'
                          : 'text-[#475569]'
                      }`}
                    >
                      {val ? val.replaceAll('_', ' ') : 'Not Screened'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Explicit Checked vs. Not Checked Scope Matrix */}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#111827]">
              Checked vs. Not Checked Scope Matrix
            </h3>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="space-y-1">
                <div className="font-semibold text-[#047857] flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Checked (Tier 2)
                </div>
                <ul className="text-[#475569] space-y-0.5 pl-4 list-disc">
                  <li>Bhu Bharati ROR-1B / Bhudhaar</li>
                  <li>Section 22-A Prohibited List</li>
                  <li>IGRS EC (1983–Present)</li>
                  <li>Indicative Satellite Polygon</li>
                </ul>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-[#B45309] flex items-center gap-1">
                  <XCircle className="h-3.5 w-3.5" /> Not Checked
                </div>
                <ul className="text-[#475569] space-y-0.5 pl-4 list-disc">
                  <li>Physical FMB / DGPS Survey</li>
                  <li>30-Yr Advocate Link Opinion</li>
                  <li>Pending Civil Court Suits</li>
                  <li>Soil / Groundwater Testing</li>
                </ul>
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-[#475569] pt-1 border-t border-[#E2E8F0]">
              {t.scopeDisclaimer}
            </p>
          </div>

          {/* Unlocked Contact / Directions Panel OR OTP-Gated CTAs */}
          {unlockError && (
            <div className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
              {unlockError}
            </div>
          )}

          {unlocked ? (
            <div className="rounded-xl border border-[#047857]/30 bg-[#D1FAE5]/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#047857]">Unlocked via Verified OTP</span>
                <span className="text-[10px] text-[#475569] tabular-nums">
                  {unlocked.unlocks_remaining_today}/15 unlocks left today
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={unlocked.google_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white border border-[#E2E8F0] py-2 text-xs font-semibold text-[#111827]"
                >
                  <Navigation className="h-3.5 w-3.5" /> Maps Pin
                </a>
                <a
                  href={unlocked.whatsapp_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#111827] py-2 text-xs font-semibold text-white"
                >
                  <PhoneCall className="h-3.5 w-3.5" /> {unlocked.seller_phone_e164}
                </a>
              </div>

              {/* Post-Call Availability Feedback */}
              <div className="pt-2 border-t border-[#047857]/20">
                <p className="text-[11px] font-medium text-[#111827] mb-1.5">
                  Spoke to seller? Help keep Plotu fresh:
                </p>
                {feedbackSent ? (
                  <p className="text-[11px] font-semibold text-[#047857]">
                    Thank you! Feedback recorded ({feedbackSent.replace('_', ' ')}).
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['available', 'Still Available'],
                        ['sold_out', 'Sold Out'],
                        ['price_changed', 'Price Changed'],
                        ['no_response', 'No Answer'],
                      ] as const
                    ).map(([code, label]) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => sendFeedback(code)}
                        className="rounded-lg bg-white border border-[#E2E8F0] px-2 py-1 text-[10px] font-medium text-[#111827] hover:bg-[#F8FAFC]"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={attemptUnlock}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F8FAFC]"
              >
                <Lock className="h-3.5 w-3.5 text-[#475569]" />
                <span>{t.unlockDirections}</span>
              </button>
              <button
                type="button"
                onClick={attemptUnlock}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white hover:bg-[#1F2937]"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{t.callWhatsapp}</span>
              </button>
            </div>
          )}

          {/* Share Land Card PDF & SEO Permalink */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={async () => {
                const url = `${window.location.origin}/land/${listing.slug}`;
                try {
                  if (navigator.share) await navigator.share({ title: 'Plotu land listing', url });
                  else {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                  }
                } catch {
                  // the person closed the share sheet or the browser blocked the clipboard
                }
              }}
              className="text-xs font-semibold text-[#111827] hover:underline"
            >
              {copied ? 'Link copied' : locale === 'te' ? 'షేర్ చేయండి' : 'Share'}
            </button>
            {!['unscreened', 'screening_in_progress'].includes(listing.verification_status) && (
            <a
              href={`/api/listings/${listing.id}/land-card-pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827] hover:underline"
            >
              <FileDown className="h-4 w-4 text-[#047857]" />
              <span>{t.shareLandCard}</span>
            </a>
            )}
            {!embedded && (
              <Link
                href={`/land/${listing.slug}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#111827]"
              >
                <span>Full Page</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </aside>

      {showOtp && (
        <OtpGateModal
          locale={locale}
          onClose={() => setShowOtp(false)}
          onVerified={() => {
            setShowOtp(false);
            attemptUnlock();
          }}
        />
      )}
    </>
  );
}
