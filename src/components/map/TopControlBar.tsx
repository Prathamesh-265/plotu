'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, Plus, Search, SlidersHorizontal } from 'lucide-react';
import type { TelanganaLocationHit } from '@/lib/data/listings';
import { LANGS, words, type Lang } from '@/lib/i18n/languages';
import { acresToSqyd } from '@/lib/geo/units';


export interface MapFilters {
  landType: 'all' | 'farm_land' | 'open_plot';
  minPriceTotal?: number;
  maxPriceTotal?: number;
  minPerAcre?: number;
  maxPerAcre?: number;
  minPerSqyd?: number;
  maxPerSqyd?: number;
  minAreaSqyd?: number;
  maxAreaSqyd?: number;
  screenedOnly: boolean;
}

interface TopControlBarProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  filters: MapFilters;
  onChangeFilters: (next: MapFilters) => void;
  onSelectLocation: (loc: TelanganaLocationHit) => void;
  onOpenListLand: () => void;
  canAccessVerifier: boolean;
  signedIn: boolean;
}

const PRICES: [string, number?, number?][] = [['< ₹25 L', undefined, 2500000], ['₹25–75 L', 2500000, 7500000], ['₹75 L+', 7500000]];
const SIZES: [string, number?, number?][] = [['< 500 sq.yd', undefined, 500], ['500 sq.yd – 1 ac', 500, acresToSqyd(1)], ['1 ac+', acresToSqyd(1)]];
const box = 'rounded-xl plotu-floating px-3 py-2 text-xs font-semibold text-[#111827]';
const chip = (on: boolean) => `rounded-lg border px-2.5 py-1.5 text-xs ${on ? 'bg-[#111827] text-white border-[#111827]' : 'border-[#E2E8F0] text-[#111827]'}`;

export function TopControlBar({ lang, onChangeLang, filters, onChangeFilters, onSelectLocation, onOpenListLand, canAccessVerifier, signedIn }: TopControlBarProps) {
  const [, all, farm, plots, filterLabel, price, size, verified, clear, list, signIn, account, signOut, any] = words(lang);
  const placeholder = words(lang)[0];
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<TelanganaLocationHit[]>([]);
  const [showHits, setShowHits] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [note, setNote] = useState('');

  const search = async (text: string, enter: boolean, signal?: AbortSignal) => {
    setNote('Searching…');
    try {
      const res = await fetch(`/api/locations/search?q=${encodeURIComponent(text)}${enter ? '&enter=1' : ''}`, { signal });
      if (!res.ok) throw new Error();
      const found: TelanganaLocationHit[] = (await res.json()).locations ?? [];
      setHits(found);
      setNote(found.length ? '' : 'No place found in Telangana. Press Enter to search more.');
      return found;
    } catch {
      if (!signal?.aborted) setNote('Search failed. Please try again.');
      return [];
    }
  };

  const choose = (h: TelanganaLocationHit) => {
    onSelectLocation(h);
    setShowHits(false);
  };

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) { setHits([]); setNote(''); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(() => void search(text, false, ctrl.signal), 350);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [query]);

  // Enter always goes to the best match for exactly what is typed
  const submit = async () => {
    const text = query.trim();
    if (text.length < 2) return;
    setShowHits(true);
    const found = await search(text, true);
    if (found[0]) choose(found[0]);
  };

  const range = (label: string, items: [string, number?, number?][], minKey: 'minPriceTotal' | 'minAreaSqyd', maxKey: 'maxPriceTotal' | 'maxAreaSqyd') => (
    <div>
      <p className="mb-1 text-xs font-semibold text-[#111827]">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {[[any, undefined, undefined] as const, ...items].map(([name, min, max]) => (
          <button key={name} type="button" className={chip(filters[minKey] === min && filters[maxKey] === max)}
            onClick={() => onChangeFilters({ ...filters, [minKey]: min, [maxKey]: max })}>{name}</button>
        ))}
      </div>
    </div>
  );

  return (
    <header className="pointer-events-none fixed top-3 left-3 right-3 z-30 flex flex-wrap items-start justify-between gap-2">
      <div className="pointer-events-auto relative w-full sm:w-96">
        <div className={`${box} flex items-center gap-2`}>
          <Link href="/" className="font-display text-base font-bold">plotu</Link>
          <Search className="h-4 w-4 text-[#475569]" />
          <input value={query} placeholder={placeholder} aria-label={placeholder}
            onChange={(e) => { setQuery(e.target.value); setHits([]); setShowHits(true); }}
            onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
            className="w-full bg-transparent text-sm font-normal focus:outline-none" />
        </div>
        {showHits && note && (
          <p role="status" className="absolute top-full z-40 mt-2 w-full rounded-xl plotu-floating px-3 py-2 text-xs text-[#111827]">{note}</p>
        )}
        {showHits && hits.length > 0 && (
          <ul className="absolute top-full z-40 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl plotu-floating">
            {hits.map((h) => {
              const name = lang === 'te' ? h.name_te : h.name_en;
              return (
                <li key={h.id}>
                  <button type="button" className="flex w-full gap-2 px-3 py-2 text-left hover:bg-[#F8FAFC]"
                    onClick={() => choose(h)}>
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="text-sm text-[#111827]">{name}<small className="block text-[#475569]">{h.district}</small></span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        <div className="flex rounded-xl plotu-floating p-0.5">
          {([['all', all], ['farm_land', farm], ['open_plot', plots]] as const).map(([id, label]) => (
            <button key={id} type="button" className={chip(filters.landType === id)}
              onClick={() => onChangeFilters({ ...filters, landType: id })}>{label}</button>
          ))}
        </div>

        <div className="relative">
          <button type="button" className={`${box} flex items-center gap-1`} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />{filterLabel}
          </button>
          {showFilters && (
            <div className="absolute left-0 sm:left-auto sm:right-0 top-full z-40 mt-2 w-72 space-y-3 rounded-2xl plotu-floating p-3">
              {range(price!, PRICES, 'minPriceTotal', 'maxPriceTotal')}
              {range(size!, SIZES, 'minAreaSqyd', 'maxAreaSqyd')}
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  ['minPerAcre', 'Min ₹ lakh / acre', 100_000],
                  ['maxPerAcre', 'Max ₹ lakh / acre', 100_000],
                  ['minPerSqyd', 'Min ₹ / sq yd', 1],
                  ['maxPerSqyd', 'Max ₹ / sq yd', 1],
                ] as const).map(([key, label, scale]) => (
                  <label key={key} className="text-[11px] text-[#475569]">
                    {label}
                    <input
                      type="number"
                      min={0}
                      value={filters[key] ? filters[key] / scale : ''}
                      onChange={(e) => onChangeFilters({ ...filters, [key]: Math.round(Number(e.target.value) * scale) || undefined })}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2 py-1 text-xs"
                    />
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-[#111827]">
                <input type="checkbox" checked={!!filters.screenedOnly} onChange={(e) => onChangeFilters({ ...filters, screenedOnly: e.target.checked })} />
                {verified}
              </label>
              <button type="button" className="text-xs underline"
                onClick={() => onChangeFilters({ ...filters, minPriceTotal: undefined, maxPriceTotal: undefined, minPerAcre: undefined, maxPerAcre: undefined, minPerSqyd: undefined, maxPerSqyd: undefined, minAreaSqyd: undefined, maxAreaSqyd: undefined, screenedOnly: false })}>{clear}</button>
            </div>
          )}
        </div>

        <select value={lang} aria-label="Language" className={box} onChange={(e) => onChangeLang(e.target.value as Lang)}>
          {Object.entries(LANGS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>

        {signedIn ? (
          <>
            <Link href="/account" className={box}>{account}</Link>
            <button type="button" className={box} onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.reload(); }}>{signOut}</button>
          </>
        ) : <Link href="/login" className={box}>{signIn}</Link>}

        <button type="button" onClick={onOpenListLand} className="flex items-center gap-1 rounded-xl bg-[#111827] px-3 py-2 text-xs font-semibold text-white">
          <Plus className="h-3.5 w-3.5" />{list}
        </button>
        {canAccessVerifier && <Link href="/admin/verify" className={box}>Verifier</Link>}
      </div>
    </header>
  );
}
