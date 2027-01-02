'use client';

import { uploadPrivateDoc } from '@/lib/uploads/client';
import type { DocTypeName } from '@/lib/uploads/shared';
import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import { DICTIONARY, type Locale } from '@/lib/i18n/dictionary';
import { rectFeetToSqyd, acresToSqyd } from '@/lib/geo/units';
import { BoundaryDrawer } from '@/components/listing/BoundaryDrawer';
import { OtpGateModal } from '@/components/auth/OtpGateModal';
import { RazorpayCheckoutButton } from '@/components/payments/RazorpayCheckoutButton';

interface ListLandModalProps {
  initialPin?: { lng: number; lat: number };
  locale: Locale;
  onClose: () => void;
  onCreated: () => void;
}

export function ListLandModal({ locale, onClose, onCreated, initialPin }: ListLandModalProps) {
  const t = DICTIONARY[locale];
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showOtp, setShowOtp] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [docFiles, setDocFiles] = useState<Partial<Record<DocTypeName, File>>>({});
  const [createdListingId, setCreatedListingId] = useState<string | null>(null);

  // Step 1 state
  const [landType, setLandType] = useState<'open_plot' | 'farm_land'>('open_plot');
  const [sellerRole, setSellerRole] = useState<'direct_owner' | 'authorized_mediator' | 'developer'>('direct_owner');
  const [farmPrivacyMode, setFarmPrivacyMode] = useState<'exact' | 'approximate_500m'>('exact');
  const [pin, setPin] = useState(() =>
    initialPin
      ? { lng: Number(initialPin.lng.toFixed(6)), lat: Number(initialPin.lat.toFixed(6)) }
      : { lng: 78.4721, lat: 17.1684 }
  );
  const [draftPolygon, setDraftPolygon] = useState<GeoJSON.Polygon | null>(null);

  // Step 2 state
  const [titleEn, setTitleEn] = useState('');
  const [district, setDistrict] = useState('Rangareddy');
  const [mandal, setMandal] = useState('Maheshwaram');
  const [village, setVillage] = useState('Mankhal');
  const [surveyOrLpNo, setSurveyOrLpNo] = useState('');

  // Suggest the location from the pin; the seller can still edit it in step 2
  useEffect(() => {
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/locations/reverse?lng=${pin.lng}&lat=${pin.lat}`).catch(() => null);
      const hit = res?.ok ? (await res.json()).location : null;
      if (!hit) return;
      setDistrict(hit.district);
      if (hit.mandal) setMandal(hit.mandal);
      setVillage(hit.village);
    }, 500);
    return () => clearTimeout(timer);
  }, [pin.lng, pin.lat]);

  const [dimMode, setDimMode] = useState<'rectangular' | 'irregular'>('rectangular');
  const [lengthFt, setLengthFt] = useState(60);
  const [breadthFt, setBreadthFt] = useState(30);
  const [northFt, setNorthFt] = useState(30);
  const [southFt, setSouthFt] = useState(30);
  const [eastFt, setEastFt] = useState(60);
  const [westFt, setWestFt] = useState(60);
  const [acresInput, setAcresInput] = useState(2);
  const [roadWidthFt, setRoadWidthFt] = useState(40);
  const [roadFrontageFt, setRoadFrontageFt] = useState(120);
  const [isCorner, setIsCorner] = useState(false);
  const [priceTotalInr, setPriceTotalInr] = useState(5000000);
  const [serviceCode, setServiceCode] = useState<'tier_1_free' | 'tier_2_remote_screening'>('tier_2_remote_screening');

  // Step 3 state (DPDP 2025 itemized checkboxes — NEVER pre-ticked)
  const [cKyc, setCKyc] = useState(false);
  const [cBoundary, setCBoundary] = useState(false);
  const [cContact, setCContact] = useState(false);
  const [cVideo, setCVideo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computedAreaSqyd =
    landType === 'open_plot'
      ? dimMode === 'rectangular'
        ? rectFeetToSqyd(lengthFt, breadthFt)
        : Math.round(((northFt + southFt) / 2) * ((eastFt + westFt) / 2) / 9)
      : acresToSqyd(acresInput);

  const allConsentsChecked = cKyc && cBoundary && cContact && cVideo;

  const handleSubmit = async () => {
    setError(null);
    if (!allConsentsChecked) {
      setError('Please tick all 4 itemized DPDP 2025 consent checkboxes to continue.');
      return;
    }
    setSubmitting(true);
    try {
      const dimensions_json =
        landType === 'open_plot'
          ? dimMode === 'rectangular'
            ? { mode: 'rectangular', length_ft: lengthFt, breadth_ft: breadthFt, facing: 'East' }
            : {
                mode: 'irregular',
                north_ft: northFt,
                south_ft: southFt,
                east_ft: eastFt,
                west_ft: westFt,
              }
          : { mode: 'frontage', frontage_ft: roadFrontageFt };

      const res = await fetch('/api/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          land_type: landType,
          seller_role: sellerRole,
          title_en:
            titleEn.trim() ||
            `${landType === 'open_plot' ? `${computedAreaSqyd} Sq.Yd Plot` : `${acresInput} Ac Farm Land`} in ${village}, ${mandal}`,
          district,
          mandal,
          village,
          survey_or_lp_no: surveyOrLpNo || 'Sy. No. Pending',
          area_sqyd: computedAreaSqyd,
          price_total_inr: priceTotalInr,
          dimensions_json,
          road_width_ft: roadWidthFt,
          road_frontage_ft: landType === 'farm_land' ? roadFrontageFt : breadthFt,
          is_corner: isCorner,
          pin,
          seller_draft_geojson: draftPolygon,
          farm_privacy_mode: landType === 'farm_land' ? farmPrivacyMode : 'exact',
          service_code: serviceCode,
          dpdp_consents: {
            locale,
            dpdp_kyc_screening: true,
            dpdp_public_boundary_display: true,
            dpdp_buyer_contact_sharing: true,
            dpdp_owner_consent_video: true,
          },
        }),
      });

      const data = (await res.json()) as { listing?: { id: string }; error?: string };
      if (res.status === 401) {
        setShowOtp(true);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Could not publish listing');

      // The listing now exists, so a failed file is reported rather than thrown (no duplicate listing)
      if (serviceCode === 'tier_2_remote_screening' && data.listing?.id) {
        const failed: string[] = [];
        for (const [docType, file] of Object.entries(docFiles) as [DocTypeName, File | undefined][]) {
          if (!file) continue;
          await uploadPrivateDoc(data.listing.id, docType, file).catch((e: Error) =>
            failed.push(`${file.name}: ${e.message}`)
          );
        }
        if (failed.length) setError(`Listing saved, but these files did not upload. ${failed.join('; ')}`);
      }

      if (serviceCode === 'tier_2_remote_screening' && data.listing?.id) {
        setCreatedListingId(data.listing.id);
        return;
      }

      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]">
        <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-2xl plotu-floating overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                List Land on Plotu · Step {step} of 3
              </h2>
              <p className="text-xs text-[#475569]">{t.brandTagline}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F8FAFC]"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {error && (
              <div className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                {error}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <div>
                    <div className="text-xs font-semibold text-[#111827]">
                      Seller Mobile Verification (+91 OTP)
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      {verifiedPhone
                        ? `Verified: ${verifiedPhone}`
                        : 'Turnstile-protected OTP required before publishing'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOtp(true)}
                    className="rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {verifiedPhone ? 'Verified ✓' : 'Verify +91'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#111827] mb-1">
                      Land Category
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['open_plot', 'farm_land'] as const).map((lt) => (
                        <button
                          key={lt}
                          type="button"
                          onClick={() => setLandType(lt)}
                          className={`rounded-xl border px-2.5 py-2 text-xs font-semibold ${
                            landType === lt
                              ? 'border-[#111827] bg-[#111827] text-white'
                              : 'border-[#E2E8F0] bg-white text-[#475569]'
                          }`}
                        >
                          {lt === 'open_plot' ? 'Open Plot' : 'Farm Land'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111827] mb-1">
                      Seller Role
                    </label>
                    <select
                      value={sellerRole}
                      onChange={(e) => setSellerRole(e.target.value as typeof sellerRole)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#111827]"
                    >
                      <option value="direct_owner">Direct Owner (Pattadar)</option>
                      <option value="authorized_mediator">Authorized Mediator</option>
                      <option value="developer">Developer / Venture</option>
                    </select>
                  </div>
                </div>

                {landType === 'farm_land' && (
                  <div className="rounded-xl bg-[#DCFCE7]/50 border border-[#15803D]/25 p-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-[#111827]">
                        Farm Land Boundary Privacy (Post-Verification)
                      </div>
                      <div className="text-[11px] text-[#475569]">
                        Unverified listings always show a 500m buffer. Choose visibility once verified.
                      </div>
                    </div>
                    <div className="flex rounded-lg bg-white border border-[#E2E8F0] p-0.5 text-[11px]">
                      {(['exact', 'approximate_500m'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFarmPrivacyMode(m)}
                          className={`px-2 py-1 rounded-md font-medium ${
                            farmPrivacyMode === m ? 'bg-[#111827] text-white' : 'text-[#475569]'
                          }`}
                        >
                          {m === 'exact' ? 'Exact' : '500m Circle'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                    Drop Pin & Optional Rough Boundary Sketch (saved to seller_draft_geom)
                  </label>
                  <BoundaryDrawer
                    landType={landType}
                    pin={pin}
                    onPinChange={setPin}
                    declaredAreaSqyd={computedAreaSqyd}
                    plotLengthFt={lengthFt}
                    plotBreadthFt={breadthFt}
                    initialPolygon={draftPolygon}
                    onPolygonChange={(poly) => setDraftPolygon(poly)}
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">District</label>
                    <input
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Mandal</label>
                    <input
                      value={mandal}
                      onChange={(e) => setMandal(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Village</label>
                    <input
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Listing Title
                    </label>
                    <input
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      placeholder="e.g., 200 Sq.Yd East-Facing HMDA Plot, Mankhal"
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Survey No. / LP No.
                    </label>
                    <input
                      value={surveyOrLpNo}
                      onChange={(e) => setSurveyOrLpNo(e.target.value)}
                      placeholder="e.g., Sy. No. 214/AA or LP No. 000412/HMDA"
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Dimensions & Auto-Sync Area */}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111827]">
                      Dimensions & Area ({computedAreaSqyd.toLocaleString('en-IN')} Sq.Yd)
                    </span>
                    {landType === 'open_plot' && (
                      <div className="flex rounded-lg bg-white border border-[#E2E8F0] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setDimMode('rectangular')}
                          className={`px-2 py-0.5 rounded-md ${
                            dimMode === 'rectangular' ? 'bg-[#111827] text-white' : 'text-[#475569]'
                          }`}
                        >
                          L × B
                        </button>
                        <button
                          type="button"
                          onClick={() => setDimMode('irregular')}
                          className={`px-2 py-0.5 rounded-md ${
                            dimMode === 'irregular' ? 'bg-[#111827] text-white' : 'text-[#475569]'
                          }`}
                        >
                          N/S/E/W
                        </button>
                      </div>
                    )}
                  </div>

                  {landType === 'open_plot' ? (
                    dimMode === 'rectangular' ? (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] text-[#475569]">Breadth (ft)</label>
                          <input
                            type="number"
                            value={breadthFt}
                            onChange={(e) => setBreadthFt(Number(e.target.value))}
                            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#475569]">Length (ft)</label>
                          <input
                            type="number"
                            value={lengthFt}
                            onChange={(e) => setLengthFt(Number(e.target.value))}
                            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#475569]">Road Width (ft)</label>
                          <input
                            type="number"
                            value={roadWidthFt}
                            onChange={(e) => setRoadWidthFt(Number(e.target.value))}
                            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          ['North (ft)', northFt, setNorthFt],
                          ['South (ft)', southFt, setSouthFt],
                          ['East (ft)', eastFt, setEastFt],
                          ['West (ft)', westFt, setWestFt],
                        ].map(([lbl, val, setter]) => (
                          <div key={lbl as string}>
                            <label className="block text-[11px] text-[#475569]">{lbl as string}</label>
                            <input
                              type="number"
                              value={val as number}
                              onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs tabular-nums"
                            />
                          </div>
                        ))}
                      </div>
                    )
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] text-[#475569]">Total Acres</label>
                        <input
                          type="number"
                          step="0.25"
                          value={acresInput}
                          onChange={(e) => setAcresInput(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#475569]">Road Frontage (ft)</label>
                        <input
                          type="number"
                          value={roadFrontageFt}
                          onChange={(e) => setRoadFrontageFt(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#475569]">Approach Road (ft)</label>
                        <input
                          type="number"
                          value={roadWidthFt}
                          onChange={(e) => setRoadWidthFt(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[#111827]">
                      <input
                        type="checkbox"
                        checked={isCorner}
                        onChange={(e) => setIsCorner(e.target.checked)}
                      />
                      Corner Plot / Two-Side Road
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-[#475569]">Total Price (₹)</label>
                      <input
                        type="number"
                        value={priceTotalInr}
                        onChange={(e) => setPriceTotalInr(Number(e.target.value))}
                        className="w-36 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Tier Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setServiceCode('tier_1_free')}
                    className={`rounded-xl border p-3 text-left ${
                      serviceCode === 'tier_1_free'
                        ? 'border-[#111827] bg-[#F8FAFC] ring-1 ring-[#111827]'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#111827]">Tier 1 — Basic Pin</span>
                      <span className="text-xs font-bold text-[#475569] tabular-nums">₹0 Free</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#475569]">
                      Unscreened listing — 500m approximate buffer only (no exact location).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setServiceCode('tier_2_remote_screening')}
                    className={`rounded-xl border p-3 text-left ${
                      serviceCode === 'tier_2_remote_screening'
                        ? 'border-[#047857] bg-[#D1FAE5]/30 ring-1 ring-[#047857]'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#047857] flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5" /> Tier 2 — Docs Screened
                      </span>
                      <span className="text-xs font-bold text-[#111827] tabular-nums">₹3,500</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#475569]">
                      Exact location + Bhu Bharati, 22-A, EC, LP/RERA, FTL + Land Card PDF (Razorpay).
                    </p>
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-[#475569] space-y-1">
                  <div className="font-semibold text-[#111827]">
                    Private Document Vault & EXIF Stripping
                  </div>
                  <p>
                    Public photos are EXIF-stripped automatically. Passbooks, ECs, LPs, KYC IDs, and
                    your 15-sec Owner Consent video are validated by magic bytes and stored in
                    encrypted private buckets (signed URLs expire in under 5 minutes).
                  </p>
                </div>

                {/* Standalone DPDP Rules 2025 Itemized Consents (NEVER pre-ticked) */}
                <div className="space-y-2.5 rounded-xl border border-[#E2E8F0] p-3.5">
                  <h3 className="text-xs font-bold text-[#111827]">
                    DPDP Rules 2025 — Itemized Consent ({locale === 'te' ? 'తెలుగు' : 'English'})
                  </h3>
                  {(
                    [
                      ['kyc', cKyc, setCKyc, t.dpdpConsents.dpdp_kyc_screening],
                      ['bnd', cBoundary, setCBoundary, t.dpdpConsents.dpdp_public_boundary_display],
                      ['cnt', cContact, setCContact, t.dpdpConsents.dpdp_buyer_contact_sharing],
                      ['vid', cVideo, setCVideo, t.dpdpConsents.dpdp_owner_consent_video],
                    ] as const
                  ).map(([id, checked, setter, label]) => (
                    <label
                      key={id}
                      className="flex items-start gap-2.5 text-xs text-[#111827] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setter(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#111827]"
                      />
                      <span className="leading-relaxed text-[#475569]">{label}</span>
                    </label>
                  ))}
                </div>

                {!createdListingId && serviceCode === 'tier_2_remote_screening' && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#475569]">
                      Documents (PDF or photo, up to 15 MB; video MP4, up to 25 MB)
                    </p>
                    {(
                      [
                        ['ror_1b_passbook', 'Passbook or title deed'],
                        ['ec_igrs', 'Encumbrance certificate'],
                        ['lp_rera', 'Layout permit or RERA certificate'],
                        ['consent_video', 'Owner video (optional)'],
                      ] as const
                    ).map(([docType, label]) => (
                      <label key={docType} className="block text-[11px] text-[#475569]">
                        {label}
                        <input
                          type="file"
                          accept={docType === 'consent_video' ? 'video/mp4' : 'application/pdf,image/jpeg,image/png,image/webp'}
                          onChange={(e) => setDocFiles((d) => ({ ...d, [docType]: e.target.files?.[0] }))}
                          className="mt-1 block w-full text-[11px]"
                        />
                      </label>
                    ))}
                  </div>
                )}

                {createdListingId && serviceCode === 'tier_2_remote_screening' && (
                  <div className="rounded-xl border border-[#047857] bg-[#D1FAE5]/30 p-4 space-y-2">
                    <div className="text-xs font-bold text-[#047857]">
                      Listing Draft Saved — Complete Secure Razorpay Payment (₹3,500)
                    </div>
                    <p className="text-[11px] text-[#475569]">
                      Payment is verified server-side via HMAC-SHA256 before opening your double-blind
                      verification ticket.
                    </p>
                    <RazorpayCheckoutButton
                      listingId={createdListingId}
                      onSuccess={() => onCreated()}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer Navigation */}
          <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            ) : (
              <span className="text-[11px] text-[#475569]">Zero-trust · DPDP 2025 compliant</span>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="flex items-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : createdListingId && serviceCode === 'tier_2_remote_screening' ? (
              <span className="text-xs font-semibold text-[#047857]">
                Use Razorpay Checkout above ↑
              </span>
            ) : (
              <button
                type="button"
                disabled={submitting || !allConsentsChecked}
                onClick={handleSubmit}
                className="flex items-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting
                  ? 'Publishing…'
                  : serviceCode === 'tier_2_remote_screening'
                  ? 'Continue to ₹3,500 Razorpay Checkout'
                  : 'Publish Free Tier 1 Listing'}
              </button>
            )}
          </div>
        </div>
      </div>

      {showOtp && (
        <OtpGateModal
          locale={locale}
          onClose={() => setShowOtp(false)}
          onVerified={(phone) => {
            setVerifiedPhone(phone);
            setShowOtp(false);
          }}
        />
      )}
    </>
  );
}
