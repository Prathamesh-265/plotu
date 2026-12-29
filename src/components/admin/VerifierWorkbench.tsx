'use client';

import { uploadPrivateDoc } from '@/lib/uploads/client';
import React, { useState } from 'react';
import { ShieldCheck, FileText, Copy, CheckCircle2, AlertTriangle, Send } from 'lucide-react';
import { BoundaryDrawer } from '@/components/listing/BoundaryDrawer';

interface ClaimedTicket {
  id: string;
  listing_id: string;
  listings: {
    id: string;
    listing_code: string;
    title_en: string;
    land_type: 'open_plot' | 'farm_land';
    district: string;
    mandal: string;
    village: string;
    survey_or_lp_no: string;
    area_sqyd: number;
    seller_role: string;
    seller_draft_geom: GeoJSON.Polygon | null;
    pin_geom: GeoJSON.Point | null;
  };
}

interface SignedDoc {
  id: string;
  doc_type: string;
  mime_type: string;
  signed_url: string | null;
  expires_in_sec: number;
}

export function VerifierWorkbench({ verifierRole }: { verifierRole: string }) {
  const [ticket, setTicket] = useState<ClaimedTicket | null>(null);
  const [docs, setDocs] = useState<SignedDoc[]>([]);
  const [pattadarMatch, setPattadarMatch] = useState(false);
  const [proofPath, setProofPath] = useState('');
  const [verifiedPoly, setVerifiedPoly] = useState<GeoJSON.Polygon | null>(null);
  const [drawnSqyd, setDrawnSqyd] = useState<number | null>(null);
  const [pin, setPin] = useState({ lng: 78.4721, lat: 17.1684 });
  const [cloneCount, setCloneCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scorecard, setScorecard] = useState({
    bhu_bharati_ror: 'pass' as 'pass' | 'caution' | 'blocker' | 'not_applicable',
    section_22a: 'clear' as 'clear' | 'caution' | 'blocker',
    igrs_ec_1983: 'clear' as 'clear' | 'caution' | 'blocker',
    lp_rera: 'verified' as 'verified' | 'na_agri' | 'caution' | 'blocker',
    master_plan_ftl: 'clear' as 'clear' | 'caution' | 'blocker_ftl_buffer',
    approach_road: '40ft_bt',
  });
  const [decisionNotes, setDecisionNotes] = useState('');

  const claimNext = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch('/api/admin/tickets/claim', { method: 'POST' });
    const data = (await res.json()) as { ticket?: ClaimedTicket | null; message?: string; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || 'Unable to claim ticket');
      return;
    }
    if (!data.ticket) {
      setStatusMsg(data.message || 'Queue is empty.');
      return;
    }
    // Never carry one ticket's drawing or documents into the next
    setVerifiedPoly(null);
    setDrawnSqyd(null);
    setDocs([]);
    setPattadarMatch(false);
    setProofPath('');
    setDecisionNotes('');
    const [lng, lat] = data.ticket.listings.pin_geom?.coordinates ?? [];
    if (lng !== undefined && lat !== undefined) setPin({ lng, lat });
    setTicket(data.ticket);
    const docRes = await fetch(`/api/admin/tickets/${data.ticket.id}/docs`);
    if (docRes.ok) {
      const docData = (await docRes.json()) as { documents: SignedDoc[] };
      setDocs(docData.documents ?? []);
    }
  };

  const submitDecision = async (decision: 'approve_publish' | 'deliver_report_only') => {
    if (!ticket) return;
    setErrorMsg(null);
    if (!proofPath.trim()) {
      setErrorMsg('Upload a proof-of-check file before completing screening.');
      return;
    }

    const declaredSqyd = ticket.listings.area_sqyd;
    const variancePct =
      drawnSqyd && declaredSqyd > 0
        ? Number((Math.abs((drawnSqyd - declaredSqyd) / declaredSqyd) * 100).toFixed(2))
        : 0;

    const overallStatus =
      scorecard.section_22a === 'blocker' || scorecard.master_plan_ftl === 'blocker_ftl_buffer'
        ? 'docs_screened_blocker'
        : scorecard.bhu_bharati_ror === 'caution' || scorecard.igrs_ec_1983 === 'caution'
        ? 'docs_screened_caution'
        : 'docs_screened_pass';

    const res = await fetch(`/api/admin/tickets/${ticket.id}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        verification_status: overallStatus,
        pattadar_name_match: pattadarMatch,
        proof_of_check_paths: [proofPath.trim()],
        verified_boundary_geojson: verifiedPoly,
        verifier_area_variance_pct: variancePct,
        scorecard_json: scorecard,
        decision_notes: decisionNotes || 'Independent Tier 2 screening completed per SOP.',
      }),
    });
    const data = (await res.json()) as { landCardPdfUrl?: string; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || 'Failed to record decision');
      return;
    }
    setStatusMsg(
      `Decision logged to immutable audit trail. Land Card PDF ready: ${data.landCardPdfUrl}`
    );
    setTicket(null);
  };

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl plotu-floating p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#047857]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#111827]">
              Plotu Verifier Workbench (AAL2 MFA Verified)
            </h1>
            <p className="text-xs text-[#475569]">
              Double-blind queue · Signed docs expire in &lt;5 min · Role: {verifierRole}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={claimNext}
          className="rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
        >
          Claim Next Ticket
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#FEE2E2] px-4 py-2.5 text-xs font-medium text-[#B91C1C]">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-[#D1FAE5] px-4 py-2.5 text-xs font-medium text-[#047857]">
          {statusMsg}
        </div>
      )}

      {ticket ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left: Private Signed Doc Viewer + Scorecard + Pattadar Match */}
          <div className="rounded-2xl plotu-floating p-5 space-y-4">
            <div>
              <span className="font-mono text-xs text-[#475569]">
                {ticket.listings.listing_code}
              </span>
              <h2 className="text-base font-bold text-[#111827]">{ticket.listings.title_en}</h2>
              <p className="text-xs text-[#475569]">
                {ticket.listings.village}, {ticket.listings.mandal}, {ticket.listings.district} ·{' '}
                {ticket.listings.survey_or_lp_no}
              </p>
            </div>

            {/* Under-5-Min Signed Private Document Viewer */}
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2">
              <div className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#475569]" /> Private Vault Docs (&lt;5m Signed URLs)
              </div>
              {docs.length === 0 ? (
                <p className="text-xs text-[#475569]">No private documents attached yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#111827]">{d.doc_type}</span>
                      {d.signed_url ? (
                        <a
                          href={d.signed_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1D4ED8] underline font-medium"
                        >
                          Open ({Math.floor(d.expires_in_sec / 60)}m expiry)
                        </a>
                      ) : (
                        <span className="text-[#64748B]">Unavailable</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Pattadar Name Match Check */}
            <label className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] p-3 text-xs font-semibold text-[#111827] cursor-pointer">
              <input
                type="checkbox"
                checked={pattadarMatch}
                onChange={(e) => setPattadarMatch(e.target.checked)}
                className="h-4 w-4 accent-[#047857]"
              />
              <span>
                KYC ID matches Bhu Bharati Pattadar Name (grants &quot;Direct Owner ✓&quot; badge)
              </span>
            </label>

            {/* Scorecard Controls */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-[#475569] mb-1">Bhu Bharati ROR-1B</label>
                <select
                  value={scorecard.bhu_bharati_ror}
                  onChange={(e) =>
                    setScorecard({
                      ...scorecard,
                      bhu_bharati_ror: e.target.value as typeof scorecard.bhu_bharati_ror,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5"
                >
                  <option value="pass">Pass</option>
                  <option value="caution">Caution</option>
                  <option value="blocker">Blocker</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#475569] mb-1">Section 22-A</label>
                <select
                  value={scorecard.section_22a}
                  onChange={(e) =>
                    setScorecard({
                      ...scorecard,
                      section_22a: e.target.value as typeof scorecard.section_22a,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5"
                >
                  <option value="clear">Clear</option>
                  <option value="caution">Caution</option>
                  <option value="blocker">Blocker (Prohibited)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#475569] mb-1">IGRS EC (1983–Now)</label>
                <select
                  value={scorecard.igrs_ec_1983}
                  onChange={(e) =>
                    setScorecard({
                      ...scorecard,
                      igrs_ec_1983: e.target.value as typeof scorecard.igrs_ec_1983,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5"
                >
                  <option value="clear">Clear</option>
                  <option value="caution">Caution</option>
                  <option value="blocker">Blocker</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#475569] mb-1">Master Plan / FTL</label>
                <select
                  value={scorecard.master_plan_ftl}
                  onChange={(e) =>
                    setScorecard({
                      ...scorecard,
                      master_plan_ftl: e.target.value as typeof scorecard.master_plan_ftl,
                    })
                  }
                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5"
                >
                  <option value="clear">Clear</option>
                  <option value="caution">Caution</option>
                  <option value="blocker_ftl_buffer">Blocker (FTL/Buffer)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                Mandatory Proof-of-Check Storage Path
              </label>
              <input
                type="file"
                key={ticket.id}
                aria-label="Proof-of-check file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  setProofPath('');
                  setErrorMsg(null);
                  if (!file) return;
                  try {
                    setProofPath(await uploadPrivateDoc(ticket.listing_id, 'proof_of_check', file));
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
                  }
                }}
                className="w-full text-xs"
              />
              {proofPath && <p className="text-[11px] text-[#047857]">Proof uploaded.</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                Verifier Notes (logged to immutable audit trail)
              </label>
              <textarea
                rows={3}
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                placeholder="Document findings, EC period checked, and FTL overlay notes…"
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Right: MapLibre Satellite Polygon Editor with Faint Amber Guide + 1-Click Clone + 8% Variance */}
          <div className="rounded-2xl plotu-floating p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111827]">
                  Satellite Indicative Boundary Editor
                </h3>
                <p className="text-[11px] text-[#475569]">
                  {ticket.listings.seller_draft_geom
                    ? 'Amber guide is the seller’s sketch · Variance alert above 8%'
                    : 'The seller did not draw a boundary · Variance alert above 8%'}
                </p>
              </div>
              <button
                type="button"
                disabled={!ticket.listings.seller_draft_geom}
                onClick={() => {
                  setVerifiedPoly(ticket.listings.seller_draft_geom);
                  setCloneCount((n) => n + 1); // remount so the editor loads the cloned corners
                }}
                className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FEF3C7] px-3 py-1.5 text-[11px] font-semibold text-[#B45309]"
              >
                <Copy className="h-3.5 w-3.5" /> Clone Seller Sketch to Verified Editor
              </button>
            </div>

            <BoundaryDrawer
              key={`${ticket.id}-${cloneCount}`}
              landType={ticket.listings.land_type}
              pin={pin}
              onPinChange={setPin}
              declaredAreaSqyd={ticket.listings.area_sqyd}
              initialPolygon={verifiedPoly}
              guidePolygon={ticket.listings.seller_draft_geom}
              varianceThresholdPct={8}
              onPolygonChange={(poly, sqyd) => {
                setVerifiedPoly(poly);
                setDrawnSqyd(sqyd);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => submitDecision('approve_publish')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#047857] py-2.5 text-xs font-semibold text-white hover:opacity-95"
              >
                <CheckCircle2 className="h-4 w-4" /> Approve, Generate PDF & Publish Live
              </button>
              <button
                type="button"
                onClick={() => submitDecision('deliver_report_only')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#111827] py-2.5 text-xs font-semibold text-white hover:bg-[#1F2937]"
              >
                <Send className="h-4 w-4" /> Deliver Screening Report Only
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl plotu-floating p-8 text-center space-y-2">
          <AlertTriangle className="h-6 w-6 text-[#475569] mx-auto" />
          <p className="text-sm font-semibold text-[#111827]">No active ticket claimed</p>
          <p className="text-xs text-[#475569]">
            Click &quot;Claim Next Ticket&quot; to pull the next FIFO Tier 2 screening job
            double-blind.
          </p>
        </div>
      )}
    </div>
  );
}
