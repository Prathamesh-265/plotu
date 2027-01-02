'use client';

import React, { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import { Layers, Plus, Minus, Crosshair, RotateCcw } from 'lucide-react';
import { TopControlBar, type MapFilters } from '@/components/map/TopControlBar';
import { PropertyDetailCard } from '@/components/property/PropertyDetailCard';
import { MapLayers } from '@/components/map/MapLayers';
import { ListLandModal } from '@/components/listing/ListLandModal';
import { DICTIONARY, type Locale } from '@/lib/i18n/dictionary';
import type { Lang } from '@/lib/i18n/languages';
import { formatInrCompact, formatPillLabel } from '@/lib/geo/units';
import type { PublicListing, TelanganaLocationHit } from '@/lib/data/listings';
import { findCorridor, isWithin1km, type Corridor } from '@/lib/geo/corridors';

interface ViewportSummary {
  count: number;
  screened_count: number;
  min_price_total_inr: number | null;
  max_price_total_inr: number | null;
  min_price_per_acre_inr: number | null;
  max_price_per_acre_inr: number | null;
  min_price_per_sqyd_inr: number | null;
  max_price_per_sqyd_inr: number | null;
}

interface PlotuMapShellProps {
  initialListings: PublicListing[];
  canAccessVerifier?: boolean;
  signedIn?: boolean;
}

const DEFAULT_CENTER: [number, number] = [78.44, 17.28]; // Greater Hyderabad / Telangana corridors
const DEFAULT_ZOOM = 10.2;
const TELANGANA: [[number, number], [number, number]] = [[77.2, 15.8], [81.35, 19.95]];

const STREET_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  // Required by any layer that draws text (the boundary watermark)
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors · Plotu GIS',
    },
    satellite: {
      type: 'raster',
      tiles: [
        process.env.NEXT_PUBLIC_SATELLITE_TILE_URL ||
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: 'Imagery © Esri · Plotu GIS',
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#F4F5F7' } },
    { id: 'street-raster', type: 'raster', source: 'osm', layout: { visibility: 'visible' } },
    { id: 'sat-raster', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
  ],
};

export function PlotuMapShell({
  initialListings,
  canAccessVerifier = false,
  signedIn = false,
}: PlotuMapShellProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [lang, setLang] = useState<Lang>('en');
  const locale: Locale = lang === 'te' ? 'te' : 'en';
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const fetchRef = useRef<() => void>(() => {});
  const [readyMap, setReadyMap] = useState<maplibregl.Map | null>(null);
  const [isSatellite, setIsSatellite] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [allListings, setListings] = useState<PublicListing[]>(initialListings);
  const [corridor, setCorridor] = useState<Corridor | null>(null);
  // Corridor mode shows only screened parcels within 1,000 m of the highway line
  const listings = useMemo(
    () =>
      corridor
        ? allListings.filter(
            (l) =>
              ['docs_screened_pass', 'docs_screened_caution'].includes(l.verification_status) &&
              isWithin1km(l.pin, corridor)
          )
        : allListings,
    [allListings, corridor]
  );
  const [summary, setSummary] = useState<ViewportSummary>({
    count: initialListings.length,
    screened_count: initialListings.filter((l) =>
      ['docs_screened_pass', 'docs_screened_caution'].includes(l.verification_status)
    ).length,
    min_price_total_inr: null,
    max_price_total_inr: null,
    min_price_per_acre_inr: null,
    max_price_per_acre_inr: null,
    min_price_per_sqyd_inr: null,
    max_price_per_sqyd_inr: null,
  });
  const [filters, setFilters] = useState<MapFilters>({
    landType: 'all',
    screenedOnly: false,
  });
  const [selectedListing, setSelectedListing] = useState<PublicListing | null>(null);
  const [showListModal, setShowListModal] = useState(false);

  const t = DICTIONARY[locale];

  const fetchViewport = useCallback(async () => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    const params = new URLSearchParams({
      minLng: b.getWest().toFixed(5),
      minLat: b.getSouth().toFixed(5),
      maxLng: b.getEast().toFixed(5),
      maxLat: b.getNorth().toFixed(5),
      zoom: String(Math.round(map.getZoom())),
      screenedOnly: String(filters.screenedOnly),
    });
    if (filters.landType !== 'all') params.set('landType', filters.landType);
    if (filters.minPriceTotal) params.set('minPriceTotal', String(filters.minPriceTotal));
    if (filters.maxPriceTotal) params.set('maxPriceTotal', String(filters.maxPriceTotal));
    for (const key of ['minPerAcre', 'maxPerAcre', 'minPerSqyd', 'maxPerSqyd'] as const) {
      if (filters[key]) params.set(key, String(filters[key]));
    }
    if (filters.minAreaSqyd) params.set('minAreaSqyd', String(filters.minAreaSqyd));
    if (filters.maxAreaSqyd) params.set('maxAreaSqyd', String(filters.maxAreaSqyd));

    try {
      const res = await fetch(`/api/listings/viewport?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          listings: PublicListing[];
          summary: ViewportSummary;
        };
        setListings(data.listings ?? []);
        if (data.summary) setSummary(data.summary);
      }
    } catch {
      // Keep current viewport markers on transient error
    }
  }, [filters]);

  // Draw Cartographic Trust dual-stroke parcel polygon or 500m farm privacy circle
  const renderSelectedBoundary = useCallback((listing: PublicListing | null) => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const sourceId = 'plotu-selected-boundary';
    const layerIds = [
      'plotu-bnd-fill',
      'plotu-bnd-casing',
      'plotu-bnd-stroke',
      'plotu-bnd-watermark',
    ];

    for (const lid of layerIds) {
      if (map.getLayer(lid)) map.removeLayer(lid);
    }
    if (map.getSource(sourceId)) map.removeSource(sourceId);

    if (!listing) return;

    let feature: GeoJSON.Feature<GeoJSON.Polygon>;
    let fillColor = '#10B981';
    let fillOpacity = 0.16;
    let casingColor = '#FFFFFF';
    let casingOpacity = 0.85;
    let casingWidth = 4.5;
    let strokeColor = '#10B981';
    let strokeWidth = 2.5;
    let dashArray: number[] | undefined = [3, 2];
    let watermarkText = 'Indicative Screened Boundary — Verify via Physical FMB Survey';

    if (listing.land_type === 'farm_land' && listing.farm_privacy_mode === 'approximate_500m') {
      feature = turf.circle([listing.pin.lng, listing.pin.lat], 0.5, {
        steps: 64,
        units: 'kilometers',
      });
      fillColor = '#475569';
      fillOpacity = 0.1;
      casingColor = '#FFFFFF';
      casingOpacity = 0.5;
      casingWidth = 2.5;
      strokeColor = '#475569';
      strokeWidth = 1.5;
      dashArray = [4, 3];
      watermarkText = 'Approximate 500m Farm Privacy Zone';
    } else if (listing.boundary_geojson) {
      feature = {
        type: 'Feature',
        properties: { label: listing.listing_code },
        geometry: listing.boundary_geojson,
      };
      if (listing.boundary_tier === 'seller_sketch') {
        fillColor = '#F59E0B';
        fillOpacity = 0.12;
        casingColor = '#111827';
        casingOpacity = 0.6;
        casingWidth = 4;
        strokeColor = '#F59E0B';
        strokeWidth = 2;
        dashArray = [1.5, 2];
        watermarkText = 'Seller Rough Sketch — Unverified';
      } else if (listing.boundary_tier === 'dgps_surveyed') {
        fillColor = '#10B981';
        fillOpacity = 0.18;
        casingColor = '#FFFFFF';
        casingOpacity = 0.95;
        casingWidth = 5;
        strokeColor = '#10B981';
        strokeWidth = 3;
        dashArray = undefined;
        watermarkText = 'DGPS Surveyed Boundary';
      }
    } else {
      return;
    }

    map.addSource(sourceId, { type: 'geojson', data: feature });

    map.addLayer({
      id: 'plotu-bnd-fill',
      type: 'fill',
      source: sourceId,
      paint: { 'fill-color': fillColor, 'fill-opacity': fillOpacity },
    });

    map.addLayer({
      id: 'plotu-bnd-casing',
      type: 'line',
      source: sourceId,
      paint: {
        'line-color': casingColor,
        'line-opacity': casingOpacity,
        'line-width': casingWidth,
      },
    });

    map.addLayer({
      id: 'plotu-bnd-stroke',
      type: 'line',
      source: sourceId,
      paint: {
        'line-color': strokeColor,
        'line-width': strokeWidth,
        ...(dashArray ? { 'line-dasharray': dashArray } : {}),
      },
    });

    map.addLayer({
      id: 'plotu-bnd-watermark',
      type: 'symbol',
      source: sourceId,
      layout: {
        'text-field': watermarkText,
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-max-width': 20,
      },
      paint: {
        'text-color': '#111827',
        'text-halo-color': '#FFFFFF',
        'text-halo-width': 1.5,
      },
    });
  }, []);

  // Initialize MapLibre GL JS
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: STREET_STYLE,
      bounds: TELANGANA,
      fitBoundsOptions: { padding: 60 },
      minZoom: 5,
      maxBounds: [
        [68, 9],
        [90, 27],
      ],
    });

    mapRef.current = map;

    map.on('load', () => {
      map.addSource('telangana', { type: 'geojson', data: '/telangana.geojson' });
      map.addLayer({ id: 'telangana-line', type: 'line', source: 'telangana', paint: { 'line-color': '#111827', 'line-width': 2 } });
      setReadyMap(map);
      setZoom(map.getZoom());
      fetchRef.current();
    });

    map.on('moveend', () => {
      setZoom(map.getZoom());
      fetchRef.current();
    });

    return () => {
      markersRef.current.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Refetch when filters change
  useEffect(() => {
    fetchRef.current = fetchViewport;
    fetchViewport();
  }, [fetchViewport]);

  // Toggle Satellite/Hybrid basemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    map.setLayoutProperty('sat-raster', 'visibility', isSatellite ? 'visible' : 'none');
    map.setLayoutProperty('street-raster', 'visibility', isSatellite ? 'none' : 'visible');
  }, [isSatellite]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !corridor) return;
    map.addSource('corridor', { type: 'geojson', data: corridor });
    map.addLayer({
      id: 'corridor-line',
      type: 'line',
      source: 'corridor',
      paint: { 'line-color': '#F59E0B', 'line-width': 6, 'line-opacity': 0.75 },
    });
    return () => {
      if (mapRef.current !== map) return;
      map.removeLayer('corridor-line');
      map.removeSource('corridor');
    };
  }, [corridor]);

  // Render zoom-tiered markers (Zoom 8-12 corridor bubbles, 13-15 farm + LP venture pills, 16+ parcel pills)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (zoom < 12.2) {
      // Zoom 8–12: Corridor bubbles
      const byCorridor = new Map<string, PublicListing[]>();
      for (const l of listings) {
        const key = l.corridor || l.district;
        const arr = byCorridor.get(key) ?? [];
        arr.push(l);
        byCorridor.set(key, arr);
      }

      byCorridor.forEach((items, corridorName) => {
        const avgLng = items.reduce((s, i) => s + i.pin.lng, 0) / items.length;
        const avgLat = items.reduce((s, i) => s + i.pin.lat, 0) / items.length;
        const el = document.createElement('button');
        el.type = 'button';
        el.className =
          'rounded-full bg-[#111827] text-white px-3 py-1.5 text-xs font-semibold shadow-pill border border-white/80 hover:scale-105 transition-transform tabular-nums';
        el.textContent = `${corridorName} · ${items.length}`;
        el.onclick = () => {
          map.flyTo({ center: [avgLng, avgLat], zoom: 13.8, duration: 750 });
        };
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([avgLng, avgLat])
          .addTo(map);
        markersRef.current.push(marker);
      });
      return;
    }

    // Zoom 12.2+: Individual Farm pills & Open Plot / Venture pills
    for (const listing of listings) {
      const isSelected = selectedListing?.id === listing.id;
      const el = document.createElement('button');
      el.type = 'button';

      const dotColor =
        listing.verification_status === 'docs_screened_blocker'
          ? '#B91C1C'
          : listing.land_type === 'farm_land'
          ? '#15803D'
          : '#1D4ED8';

      el.className = isSelected
        ? 'flex items-center gap-1.5 rounded-full bg-[#111827] text-white px-3 py-1.5 text-xs font-semibold shadow-floating border border-[#111827] scale-105 transition-all tabular-nums z-20'
        : 'flex items-center gap-1.5 rounded-full bg-white text-[#111827] px-2.5 py-1 text-[11px] font-semibold shadow-pill border border-[#E2E8F0] hover:border-[#111827] transition-all tabular-nums';

      const dot = document.createElement('span');
      dot.style.width = '7px';
      dot.style.height = '7px';
      dot.style.borderRadius = '9999px';
      dot.style.backgroundColor = isSelected ? '#10B981' : dotColor;
      el.appendChild(dot);

      const label = document.createElement('span');
      label.textContent =
        zoom < 15.5 && listing.venture_name
          ? `${listing.venture_name} · ${formatInrCompact(listing.price_per_sqyd_inr)}/Yd`
          : formatPillLabel(listing);
      el.appendChild(label);

      el.onclick = () => {
        setSelectedListing(listing);
        map.flyTo({
          center: [listing.pin.lng, listing.pin.lat],
          zoom: Math.max(map.getZoom(), listing.land_type === 'open_plot' ? 17.2 : 15.5),
          duration: 700,
        });
      };

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([listing.pin.lng, listing.pin.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [listings, zoom, selectedListing]);

  useEffect(() => {
    renderSelectedBoundary(selectedListing);
  }, [selectedListing, renderSelectedBoundary]);

  const hasActiveFilters =
    filters.landType !== 'all' ||
    Boolean(filters.minPriceTotal) ||
    Boolean(filters.maxPriceTotal) ||
    Boolean(filters.minPerAcre) ||
    Boolean(filters.maxPerAcre) ||
    Boolean(filters.minPerSqyd) ||
    Boolean(filters.maxPerSqyd) ||
    Boolean(filters.minAreaSqyd) ||
    Boolean(filters.maxAreaSqyd) ||
    filters.screenedOnly;

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#F4F5F7]">
      {/* 95% Full-Bleed Map Canvas */}
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Top Floating Control Row */}
      <TopControlBar
        lang={lang}
        onChangeLang={setLang}
        filters={filters}
        onChangeFilters={setFilters}
        onSelectLocation={(loc: TelanganaLocationHit) => {
          void findCorridor(loc.name_en).then(setCorridor);
          searchMarkerRef.current?.remove();
          if (mapRef.current) {
            searchMarkerRef.current = new maplibregl.Marker({ color: '#DC2626' }).setLngLat([loc.lng, loc.lat]).addTo(mapRef.current);
          }
          mapRef.current?.flyTo({
            center: [loc.lng, loc.lat],
            zoom: loc.zoom_level,
            duration: 850,
          });
        }}
        onOpenListLand={() => setShowListModal(true)}
        canAccessVerifier={canAccessVerifier}
        signedIn={signedIn}
      />

      {corridor && (
        <button
          type="button"
          onClick={() => setCorridor(null)}
          className="absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full plotu-floating px-4 py-2 text-xs font-semibold text-[#111827]"
        >
          {corridor.properties.name}: {listings.length} screened within 1 km · Clear ✕
        </button>
      )}

      {readyMap && <MapLayers map={readyMap} canUpload={canAccessVerifier} />}

      {/* Floating Property Detail Card */}
      {selectedListing && (
        <PropertyDetailCard
          listing={selectedListing}
          locale={locale}
          corridorRange={{
            minInr:
              selectedListing.land_type === 'farm_land'
                ? summary.min_price_per_acre_inr ?? selectedListing.price_per_acre_inr * 0.8
                : summary.min_price_per_sqyd_inr ?? selectedListing.price_per_sqyd_inr * 0.8,
            maxInr:
              selectedListing.land_type === 'farm_land'
                ? summary.max_price_per_acre_inr ?? selectedListing.price_per_acre_inr * 1.25
                : summary.max_price_per_sqyd_inr ?? selectedListing.price_per_sqyd_inr * 1.25,
          }}
          onClose={() => setSelectedListing(null)}
        />
      )}

      {/* Bottom-Left: Satellite / Map Toggle */}
      <div className="fixed bottom-5 left-4 z-20">
        <button
          type="button"
          onClick={() => setIsSatellite((s) => !s)}
          className="flex items-center gap-2 rounded-xl plotu-floating px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8FAFC]"
        >
          <Layers className="h-4 w-4 text-[#475569]" />
          <span>{isSatellite ? t.streets : t.satellite}</span>
        </button>
      </div>

      {/* Bottom-Center: Live Viewport Price Range Summary Pill + Clear Filters */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full plotu-floating px-4 py-2 text-xs text-[#111827] tabular-nums max-w-[92vw]">
        <span className="font-semibold">{summary.count} parcels</span>
        <span className="text-[#CBD5E1]">|</span>
        <span className="text-[#047857] font-medium">{summary.screened_count} screened ✓</span>
        {summary.min_price_total_inr && summary.max_price_total_inr && (
          <>
            <span className="hidden sm:inline text-[#CBD5E1]">|</span>
            <span className="hidden sm:inline text-[#475569]">
              {formatInrCompact(summary.min_price_total_inr)} –{' '}
              {formatInrCompact(summary.max_price_total_inr)}
            </span>
          </>
        )}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => setFilters({ landType: 'all', screenedOnly: false })}
            className="ml-1 flex items-center gap-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 text-[11px] font-medium text-[#111827] hover:bg-[#E2E8F0]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t.clearFilters}</span>
          </button>
        )}
      </div>

      {/* Bottom-Right: Zoom & Recenter Controls */}
      <div className="fixed bottom-5 right-4 z-20 flex flex-col gap-1.5">
        <div className="flex flex-col rounded-xl plotu-floating overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="p-2.5 text-[#111827] hover:bg-[#F8FAFC] border-b border-[#E2E8F0]"
            aria-label="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="p-2.5 text-[#111827] hover:bg-[#F8FAFC]"
            aria-label="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() =>
            mapRef.current?.fitBounds(TELANGANA, { padding: 60, duration: 700 })
          }
          className="rounded-xl plotu-floating p-2.5 text-[#111827] hover:bg-[#F8FAFC]"
          aria-label="Recenter Telangana"
          title="Recenter Telangana"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>

      {/* 3-Step + List Land Wizard Modal */}
      {showListModal && (
        <ListLandModal
          initialPin={mapRef.current?.getCenter()}
          locale={locale}
          onClose={() => setShowListModal(false)}
          onCreated={() => {
            setShowListModal(false);
            fetchViewport();
          }}
        />
      )}
    </main>
  );
}
