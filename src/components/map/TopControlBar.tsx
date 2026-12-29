'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Search,
  ChevronDown,
  ShieldCheck,
  Plus,
  Languages,
  Check,
  X,
  MapPin,
  LogIn,
} from 'lucide-react';
import { DICTIONARY, type Locale } from '@/lib/i18n/dictionary';
import {
  acresToSqyd,
  guntasToSqyd,
  formatInrCompact,
  type AreaUnit,
  type PriceUnit,
} from '@/lib/geo/units';
import type { TelanganaLocationHit } from '@/lib/data/listings';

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
  locale: Locale;
  onToggleLocale: () => void;
  filters: MapFilters;
  onChangeFilters: (next: MapFilters) => void;
  onSelectLocation: (loc: TelanganaLocationHit) => void;
  onOpenListLand: () => void;
  canAccessVerifier: boolean;
  signedIn: boolean;
}

const PRICE_PRESETS = [
  { label: 'Under ₹25L', min: undefined, max: 2_500_000 },
  { label: '₹25L – ₹75L', min: 2_500_000, max: 7_500_000 },
  { label: '₹75L – ₹2Cr', min: 7_500_000, max: 20_000_000 },
  { label: '₹2Cr+', min: 20_000_000, max: undefined },
];

const SIZE_PRESETS: { label: string; minSqyd?: number; maxSqyd?: number }[] = [
  { label: '150–300 Sq.Yd', minSqyd: 150, maxSqyd: 300 },
  { label: '300–600 Sq.Yd', minSqyd: 300, maxSqyd: 600 },
  { label: '1–5 Acres', minSqyd: acresToSqyd(1), maxSqyd: acresToSqyd(5) },
  { label: '5+ Acres', minSqyd: acresToSqyd(5), maxSqyd: undefined },
];

export function TopControlBar({
  locale,
  onToggleLocale,
  filters,
  onChangeFilters,
  onSelectLocation,
  onOpenListLand,
  canAccessVerifier,
  signedIn,
}: TopControlBarProps) {
  const t = DICTIONARY[locale];
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<TelanganaLocationHit[]>([]);
  const [openDropdown, setOpenDropdown] = useState<'none' | 'search' | 'price' | 'size'>('none');
  const [priceUnit, setPriceUnit] = useState<PriceUnit>('total');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('acres');
  const [sliderMaxLakhs, setSliderMaxLakhs] = useState<number>(350);
  const [customMinArea, setCustomMinArea] = useState<string>('');
  const [customMaxArea, setCustomMaxArea] = useState<string>('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenDropdown('none');
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/locations/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = (await res.json()) as { locations: TelanganaLocationHit[] };
          setHits(data.locations ?? []);
          setOpenDropdown('search');
        }
      } catch {
        setHits([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const applyCustomArea = () => {
    const minVal = parseFloat(customMinArea);
    const maxVal = parseFloat(customMaxArea);
    const toSqyd = (v: number) =>
      areaUnit === 'acres' ? acresToSqyd(v) : areaUnit === 'guntas' ? guntasToSqyd(v) : v;
    onChangeFilters({
      ...filters,
      minAreaSqyd: Number.isFinite(minVal) && minVal > 0 ? toSqyd(minVal) : undefined,
      maxAreaSqyd: Number.isFinite(maxVal) && maxVal > 0 ? toSqyd(maxVal) : undefined,
    });
    setOpenDropdown('none');
  };

  return (
    <header
      ref={containerRef}
      className="pointer-events-none fixed top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2"
    >
      {/* Left Cluster: Compact plotu Wordmark + Telangana pg_trgm Fuzzy Autocomplete */}
      <div className="pointer-events-auto relative flex items-center gap-2 rounded-2xl plotu-floating px-3 py-1.5 w-full sm:w-auto sm:min-w-[360px] max-w-[440px]">
        <Link
          href="/"
          className="flex items-center pr-2.5 border-r border-[#E2E8F0] shrink-0"
          title={`Plotu — ${t.brandTagline}`}
        >
          <span className="font-display font-bold text-[16px] tracking-tight text-[#111827]">
            plotu
          </span>
        </Link>

        <div className="relative flex-1 flex items-center">
          <Search className="h-4 w-4 text-[#475569] shrink-0 mr-1.5" />
          <input
            type="text"
            value={query}
            onFocus={() => hits.length > 0 && setOpenDropdown('search')}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full bg-transparent text-xs sm:text-sm text-[#111827] placeholder:text-[#64748B] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setHits([]);
              }}
              className="p-0.5 text-[#475569] hover:text-[#111827]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Autocomplete Results */}
        {openDropdown === 'search' && hits.length > 0 && (
          <div className="absolute left-0 top-full mt-2 w-full rounded-2xl plotu-floating overflow-hidden z-40">
            <ul className="divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto">
              {hits.map((loc) => (
                <li key={loc.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLocation(loc);
                      setQuery(locale === 'te' ? loc.name_te : loc.name_en);
                      setOpenDropdown('none');
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MapPin className="h-4 w-4 text-[#111827] shrink-0" />
                      <div className="truncate">
                        <div className="text-sm font-medium text-[#111827] truncate">
                          {locale === 'te' ? loc.name_te : loc.name_en}
                        </div>
                        <div className="text-[11px] text-[#475569] truncate">
                          {loc.district}
                          {loc.mandal ? ` · ${loc.mandal}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-medium uppercase text-[#475569]">
                      {loc.location_type.replace('_', ' ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Center/Right Cluster: Land Type Toggle, Price Popover, Size Popover, Screened Chip, Locale, Sign In, + List Land, Verifier */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        {/* All / Farm Land / Plots segmented control */}
        <div className="flex items-center rounded-xl plotu-floating p-0.5 text-xs font-medium">
          {(
            [
              { id: 'all', label: t.all },
              { id: 'farm_land', label: t.farmLand },
              { id: 'open_plot', label: t.openPlots },
            ] as const
          ).map((tab) => {
            const active = filters.landType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFilters({ ...filters, landType: tab.id })}
                className={`px-2.5 py-1.5 rounded-[10px] transition-colors ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'text-[#475569] hover:text-[#111827] hover:bg-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Price Range Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenDropdown(openDropdown === 'price' ? 'none' : 'price')}
            className={`flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium plotu-floating transition-colors ${
              filters.minPriceTotal || filters.maxPriceTotal
                ? '!bg-[#111827] !text-white !border-[#111827]'
                : 'text-[#111827] hover:bg-[#F8FAFC]'
            }`}
          >
            <span>{t.price}</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {openDropdown === 'price' && (
            <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl plotu-floating p-4 z-40">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-[#111827]">Budget Filter</span>
                <div className="flex rounded-lg bg-[#F8FAFC] p-0.5 text-[11px]">
                  {(['total', 'per_acre', 'per_sqyd'] as PriceUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setPriceUnit(u)}
                      className={`px-2 py-0.5 rounded-md ${
                        priceUnit === u ? 'bg-[#111827] text-white' : 'text-[#475569]'
                      }`}
                    >
                      {u === 'total' ? 'Total' : u === 'per_acre' ? '/Ac' : '/Sq.Yd'}
                    </button>
                  ))}
                </div>
              </div>

              {priceUnit !== 'total' && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(priceUnit === 'per_acre'
                    ? ([['minPerAcre', 'Min ₹ lakh/Ac', 100_000], ['maxPerAcre', 'Max ₹ lakh/Ac', 100_000]] as const)
                    : ([['minPerSqyd', 'Min ₹/Sq.Yd', 1], ['maxPerSqyd', 'Max ₹/Sq.Yd', 1]] as const)
                  ).map(([key, label, scale]) => (
                    <label key={key} className="text-[11px] text-[#475569]">
                      {label}
                      <input
                        type="number"
                        min={0}
                        value={filters[key] ? filters[key] / scale : ''}
                        onChange={(e) =>
                          onChangeFilters({ ...filters, [key]: Math.round(Number(e.target.value) * scale) || undefined })
                        }
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs tabular-nums"
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className={priceUnit === 'total' ? 'grid grid-cols-2 gap-1.5 mb-3' : 'hidden'}>
                {PRICE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      onChangeFilters({
                        ...filters,
                        minPriceTotal: p.min,
                        maxPriceTotal: p.max,
                      });
                      setOpenDropdown('none');
                    }}
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F8FAFC] tabular-nums"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <label className={priceUnit === 'total' ? 'block text-[11px] text-[#475569] mb-1 tabular-nums' : 'hidden'}>
                Max Total Budget: <strong className="text-[#111827]">{formatInrCompact(sliderMaxLakhs * 100_000)}</strong>
              </label>
              <input
                type="range"
                hidden={priceUnit !== 'total'}
                min={10}
                max={500}
                step={5}
                value={sliderMaxLakhs}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSliderMaxLakhs(val);
                  onChangeFilters({ ...filters, maxPriceTotal: val * 100_000 });
                }}
                className="w-full accent-[#111827]"
              />
            </div>
          )}
        </div>

        {/* Size Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenDropdown(openDropdown === 'size' ? 'none' : 'size')}
            className={`flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium plotu-floating transition-colors ${
              filters.minAreaSqyd || filters.maxAreaSqyd
                ? '!bg-[#111827] !text-white !border-[#111827]'
                : 'text-[#111827] hover:bg-[#F8FAFC]'
            }`}
          >
            <span>{t.size}</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {openDropdown === 'size' && (
            <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl plotu-floating p-4 z-40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#111827]">Area / Size</span>
                <div className="flex rounded-lg bg-[#F8FAFC] p-0.5 text-[11px]">
                  {(['acres', 'guntas', 'sqyd'] as AreaUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setAreaUnit(u)}
                      className={`px-2 py-0.5 rounded-md ${
                        areaUnit === u ? 'bg-[#111827] text-white' : 'text-[#475569]'
                      }`}
                    >
                      {u === 'acres' ? 'Ac' : u === 'guntas' ? 'Guntas' : 'Sq.Yd'}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[10px] text-[#475569] mb-2.5 tabular-nums">
                1 Acre = 40 Guntas = 4,840 Sq.Yd
              </p>

              <div className="grid grid-cols-2 gap-1.5 mb-3">
                {SIZE_PRESETS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      onChangeFilters({
                        ...filters,
                        minAreaSqyd: s.minSqyd,
                        maxAreaSqyd: s.maxSqyd,
                      });
                      setOpenDropdown('none');
                    }}
                    className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F8FAFC] tabular-nums"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  placeholder={`Min (${areaUnit})`}
                  value={customMinArea}
                  onChange={(e) => setCustomMinArea(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs tabular-nums"
                />
                <input
                  type="number"
                  placeholder={`Max (${areaUnit})`}
                  value={customMaxArea}
                  onChange={(e) => setCustomMaxArea(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs tabular-nums"
                />
                <button
                  type="button"
                  onClick={applyCustomArea}
                  className="rounded-lg bg-[#111827] text-white px-2.5 py-1.5 text-xs font-medium"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Docs Screened Only Chip */}
        <button
          type="button"
          onClick={() => onChangeFilters({ ...filters, screenedOnly: !filters.screenedOnly })}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold plotu-floating transition-colors ${
            filters.screenedOnly
              ? '!bg-[#D1FAE5] !text-[#047857] !border-[#047857]'
              : 'text-[#111827] hover:bg-[#F8FAFC]'
          }`}
        >
          {filters.screenedOnly ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" />
          )}
          <span>{t.screenedOnly}</span>
        </button>

        {/* EN / తెలుగు Switch */}
        <button
          type="button"
          onClick={onToggleLocale}
          className="flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold plotu-floating text-[#111827] hover:bg-[#F8FAFC]"
          title="Switch English / Telugu"
        >
          <Languages className="h-3.5 w-3.5 text-[#475569]" />
          <span>{locale === 'en' ? 'తెలుగు' : 'EN'}</span>
        </button>

        {signedIn && (
          <Link href="/account" className="rounded-xl px-3 py-2 text-xs font-semibold plotu-floating text-[#111827]">
            {locale === 'te' ? 'ఖాతా' : 'Account'}
          </Link>
        )}
        {signedIn ? (
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/auth/logout', { method: 'POST' });
              window.location.reload();
            }}
            className="rounded-xl px-3 py-2 text-xs font-semibold plotu-floating text-[#111827] hover:bg-[#F8FAFC]"
          >
            {locale === 'te' ? 'లాగ్ అవుట్' : 'Sign out'}
          </button>
        ) : (
        <Link
          href="/login"
          className="flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold plotu-floating text-[#111827] hover:bg-[#F8FAFC]"
        >
          <LogIn className="h-3.5 w-3.5 text-[#475569]" />
          <span>{t.signIn}</span>
        </Link>
        )}

        {/* + List Land CTA */}
        <button
          type="button"
          onClick={onOpenListLand}
          className="flex items-center gap-1 rounded-xl bg-[#111827] text-white px-3.5 py-2 text-xs font-semibold shadow-floating hover:bg-[#1F2937] transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.listLand.replace('+ ', '')}</span>
        </button>

        {/* Role-gated Verifier Mode */}
        {canAccessVerifier && (
          <Link
            href="/admin/verify"
            className="flex items-center gap-1 rounded-xl bg-[#047857] text-white px-3 py-2 text-xs font-semibold shadow-floating hover:opacity-95"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t.verifierMode}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
