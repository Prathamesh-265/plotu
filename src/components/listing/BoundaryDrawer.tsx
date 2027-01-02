'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { combineFixes, type Fix } from '@/lib/geo/gps';
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import { Undo2, Trash2, Square, PenTool, MousePointerClick, AlertTriangle } from 'lucide-react';
import { sqmToSqyd, sqydToAcres } from '@/lib/geo/units';

type DrawMode = 'tap_corners' | 'plot_box_stamp' | 'assisted_freehand';

interface BoundaryDrawerProps {
  landType: 'open_plot' | 'farm_land';
  pin: { lng: number; lat: number };
  onPinChange: (next: { lng: number; lat: number }) => void;
  declaredAreaSqyd: number;
  plotLengthFt?: number;
  plotBreadthFt?: number;
  initialPolygon?: GeoJSON.Polygon | null;
  onPolygonChange: (poly: GeoJSON.Polygon | null, drawnSqyd: number | null) => void;
  guidePolygon?: GeoJSON.Polygon | null; // Optional faint amber seller sketch guide (used in Verifier mode)
  varianceThresholdPct?: number; // 15% for sellers, 8% for verifiers
}

const SAT_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    sat: {
      type: 'raster',
      tiles: [
        process.env.NEXT_PUBLIC_SATELLITE_TILE_URL ||
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18, // upscale beyond this instead of requesting missing imagery
    },
  },
  layers: [{ id: 'sat-layer', type: 'raster', source: 'sat' }],
};

export function BoundaryDrawer({
  landType,
  pin,
  onPinChange,
  declaredAreaSqyd,
  plotLengthFt = 60,
  plotBreadthFt = 30,
  initialPolygon = null,
  onPolygonChange,
  guidePolygon = null,
  varianceThresholdPct = 15,
}: BoundaryDrawerProps) {
  const [full, setFull] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const handlesRef = useRef<maplibregl.Marker[]>([]);
  const freehandPointsRef = useRef<[number, number][]>([]);
  const isDrawingFreehandRef = useRef(false);

  const [mode, setMode] = useState<DrawMode>('tap_corners');
  const [vertices, setVertices] = useState<[number, number][]>(() => {
    if (initialPolygon?.coordinates?.[0] && initialPolygon.coordinates[0].length >= 4) {
      return initialPolygon.coordinates[0].slice(0, -1) as [number, number][];
    }
    return [];
  });
  const [rotationDeg, setRotationDeg] = useState(0);
  const [mapReady, setMapReady] = useState(0);
  const [gps, setGps] = useState<{ lng: number; lat: number; accuracy: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const watchRef = useRef<number | null>(null);
  const pinChangeRef = useRef(onPinChange);
  useEffect(() => {
    pinChangeRef.current = onPinChange;
  });

  const stopGps = useCallback(() => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
  }, []);
  useEffect(() => stopGps, [stopGps]);

  // Watch for a few seconds and keep the most precise fix; the first one is often coarse
  const locate = () => {
    if (!navigator.geolocation) return setGpsStatus('This device cannot share its location.');
    stopGps();
    setGps(null);
    setGpsStatus('Finding you… stand still in the open for 20 seconds.');
    const fixes: Fix[] = [];
    watchRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        fixes.push({ lng: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy });
        const fix = combineFixes(fixes);
        setGps(fix);
        setGpsStatus(null);
        pinChangeRef.current({ lng: fix.lng, lat: fix.lat });
        mapRef.current?.flyTo({ center: [fix.lng, fix.lat], zoom: 18 });
        // Stop once there are enough readings to average a precise position
        if (fix.accuracy <= 8 && fixes.length >= 5) stopGps();
      },
      (err) => {
        stopGps();
        setGpsStatus(
          err.code === err.PERMISSION_DENIED
            ? 'Location is blocked. Allow it in your browser settings.'
            : 'Could not get your location. Drag the pin instead.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    setTimeout(stopGps, 20000);
  };
  const [kinkError, setKinkError] = useState<string | null>(null);
  const [drawnSqyd, setDrawnSqyd] = useState<number | null>(null);
  const [edgeLengthsFt, setEdgeLengthsFt] = useState<number[]>([]);

  // Stamp geodesic L x B rectangle centered on pin using @turf/destination
  const stampGeodesicPlotBox = useCallback(
    (center: { lng: number; lat: number }, lengthFt: number, breadthFt: number, angleDeg: number) => {
      const halfLKm = (lengthFt * 0.3048) / 2000;
      const halfBKm = (breadthFt * 0.3048) / 2000;
      const diagKm = Math.sqrt(halfLKm * halfLKm + halfBKm * halfBKm);
      const baseAngle = (Math.atan2(halfBKm, halfLKm) * 180) / Math.PI;
      const bearings = [
        angleDeg + baseAngle,
        angleDeg + 180 - baseAngle,
        angleDeg + 180 + baseAngle,
        angleDeg - baseAngle,
      ];
      const pt = turf.point([center.lng, center.lat]);
      const corners = bearings.map((b) => {
        const dest = turf.destination(pt, diagKm, b, { units: 'kilometers' });
        return dest.geometry.coordinates as [number, number];
      });
      setVertices(corners);
    },
    []
  );

  // Sync polygon, validate self-intersections (@turf/kinks), compute live area & edge lengths
  // Callers pass an inline callback; a ref keeps it out of the effect deps (avoids a render loop)
  const onChangeRef = useRef(onPolygonChange);
  useEffect(() => {
    onChangeRef.current = onPolygonChange;
  });

  useEffect(() => {
    if (vertices.length < 3) {
      setDrawnSqyd(null);
      setEdgeLengthsFt([]);
      setKinkError(null);
      onChangeRef.current(null, null);
      return;
    }

    const ring: [number, number][] = [...vertices, vertices[0]!];
    const poly = turf.polygon([ring]);
    const kinks = turf.kinks(poly);

    if (kinks.features.length > 0) {
      setKinkError('Boundary has a self-intersection. Drag corners to untangle.');
      onChangeRef.current(null, null);
      return;
    }

    setKinkError(null);
    const areaSqm = turf.area(poly);
    const sqyd = sqmToSqyd(areaSqm);
    setDrawnSqyd(sqyd);

    const edges: number[] = [];
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i]!;
      const b = vertices[(i + 1) % vertices.length]!;
      const km = turf.distance(turf.point(a), turf.point(b), { units: 'kilometers' });
      edges.push(Math.round(km * 3280.84));
    }
    setEdgeLengthsFt(edges);
    onChangeRef.current(poly.geometry, sqyd);
  }, [vertices, mapReady]);

  // Initialize MapLibre Satellite Canvas
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: SAT_STYLE,
      center: [pin.lng, pin.lat],
      zoom: landType === 'open_plot' ? 18 : 16,
    });
    mapRef.current = map;

    const pinMarker = new maplibregl.Marker({ color: '#111827', draggable: true })
      .setLngLat([pin.lng, pin.lat])
      .addTo(map);
    markerRef.current = pinMarker;

    pinMarker.on('dragend', () => {
      const ll = pinMarker.getLngLat();
      pinChangeRef.current({ lng: Number(ll.lng.toFixed(6)), lat: Number(ll.lat.toFixed(6)) });
    });

    map.on('load', () => {
      if (guidePolygon) {
        map.addSource('seller-guide', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: guidePolygon },
        });
        map.addLayer({
          id: 'seller-guide-fill',
          type: 'fill',
          source: 'seller-guide',
          paint: { 'fill-color': '#F59E0B', 'fill-opacity': 0.14 },
        });
        map.addLayer({
          id: 'seller-guide-line',
          type: 'line',
          source: 'seller-guide',
          paint: { 'line-color': '#F59E0B', 'line-width': 2, 'line-dasharray': [2, 2] },
        });
      }

      map.addSource('draft-poly', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'draft-poly-fill',
        type: 'fill',
        source: 'draft-poly',
        paint: { 'fill-color': '#F59E0B', 'fill-opacity': 0.16 },
      });
      map.addLayer({
        id: 'draft-poly-casing',
        type: 'line',
        source: 'draft-poly',
        paint: { 'line-color': '#111827', 'line-opacity': 0.65, 'line-width': 4 },
      });
      map.addLayer({
        id: 'draft-poly-stroke',
        type: 'line',
        source: 'draft-poly',
        paint: { 'line-color': '#F59E0B', 'line-width': 2, 'line-dasharray': [1.5, 2] },
      });
    });
    map.on('load', () => setMapReady((n) => n + 1));

    return () => {
      handlesRef.current.forEach((h) => h.remove());
      map.remove();
      mapRef.current = null;
    };
    // The pin is synced below; rebuilding the map on every move would wipe the drawing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidePolygon, landType]);

  useEffect(() => {
    markerRef.current?.setLngLat([pin.lng, pin.lat]);
  }, [pin.lng, pin.lat]);

  // Attach click & freehand listeners based on active DrawMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      if (mode !== 'tap_corners') return;
      setVertices((prev) => [
        ...prev,
        [Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6))],
      ]);
    };

    const handleMouseDown = (e: maplibregl.MapMouseEvent) => {
      if (mode !== 'assisted_freehand') return;
      map.dragPan.disable();
      isDrawingFreehandRef.current = true;
      freehandPointsRef.current = [[e.lngLat.lng, e.lngLat.lat]];
    };

    const handleMouseMove = (e: maplibregl.MapMouseEvent) => {
      if (!isDrawingFreehandRef.current || mode !== 'assisted_freehand') return;
      freehandPointsRef.current.push([e.lngLat.lng, e.lngLat.lat]);
    };

    const handleMouseUp = () => {
      if (!isDrawingFreehandRef.current || mode !== 'assisted_freehand') return;
      isDrawingFreehandRef.current = false;
      map.dragPan.enable();
      const raw = freehandPointsRef.current;
      if (raw.length >= 4) {
        const closed = [...raw, raw[0]!];
        const simplified = turf.simplify(turf.polygon([closed]), {
          tolerance: 0.00004,
          highQuality: true,
        });
        const coords = simplified.geometry.coordinates[0]?.slice(0, -1) as [number, number][];
        if (coords && coords.length >= 3) {
          setVertices(coords);
        }
      }
      freehandPointsRef.current = [];
    };

    map.on('click', handleClick);
    map.on('mousedown', handleMouseDown);
    map.on('mousemove', handleMouseMove);
    map.on('mouseup', handleMouseUp);

    return () => {
      map.off('click', handleClick);
      map.off('mousedown', handleMouseDown);
      map.off('mousemove', handleMouseMove);
      map.off('mouseup', handleMouseUp);
      map.dragPan.enable();
    };
  }, [mode]);

  // Render draggable vertex handles & polygon source
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    handlesRef.current.forEach((h) => h.remove());
    handlesRef.current = [];

    vertices.forEach((coord, idx) => {
      const el = document.createElement('div');
      el.className =
        'h-3.5 w-3.5 rounded-full bg-white border-2 border-[#111827] shadow cursor-move';
      const marker = new maplibregl.Marker({ element: el, draggable: true })
        .setLngLat(coord)
        .addTo(map);

      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        setVertices((prev) =>
          prev.map((v, i) =>
            i === idx ? [Number(ll.lng.toFixed(6)), Number(ll.lat.toFixed(6))] : v
          )
        );
      });
      handlesRef.current.push(marker);
    });

    const src = map.getSource('draft-poly') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      if (vertices.length >= 3) {
        src.setData({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Polygon', coordinates: [[...vertices, vertices[0]!]] },
        });
      } else {
        src.setData({ type: 'FeatureCollection', features: [] });
      }
    }
  }, [vertices, mapReady]);

  const variancePct =
    drawnSqyd && declaredAreaSqyd > 0
      ? Math.abs(((drawnSqyd - declaredAreaSqyd) / declaredAreaSqyd) * 100)
      : 0;

  return (
    <div className={full ? 'fixed inset-0 z-50 flex flex-col gap-2 overflow-y-auto bg-white p-2' : 'space-y-2.5'}>
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <button type="button" onClick={locate} className="rounded-lg bg-[#111827] px-3 py-1.5 font-semibold text-white">
          Use my live location
        </button>
        {gps && mode === 'tap_corners' && (
          <button
            type="button"
            disabled={gps.accuracy > 25}
            onClick={() => setVertices((v) => [...v, [gps.lng, gps.lat]])}
            className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 font-semibold text-[#111827] disabled:opacity-50"
          >
            Add corner where I stand
          </button>
        )}
        <span role="status" className={gps && gps.accuracy > 25 ? 'text-[#B45309]' : 'text-[#475569]'}>
          {gpsStatus ??
            (gps
              ? `Accurate to about ${gps.accuracy} m${gps.accuracy > 25 ? '. Too rough for a corner; try again outdoors.' : '. At each corner, tap “Use my live location” first.'}`
              : '')}
        </span>
      </div>

      {/* Mode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setMode('tap_corners')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
              mode === 'tap_corners' ? 'bg-[#111827] text-white' : 'text-[#475569]'
            }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" /> Tap Corners
          </button>

          {landType === 'open_plot' && (
            <button
              type="button"
              onClick={() => {
                setMode('plot_box_stamp');
                stampGeodesicPlotBox(pin, plotLengthFt, plotBreadthFt, rotationDeg);
              }}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
                mode === 'plot_box_stamp' ? 'bg-[#111827] text-white' : 'text-[#475569]'
              }`}
            >
              <Square className="h-3.5 w-3.5" /> Plot Box Stamp
            </button>
          )}

          <button
            type="button"
            onClick={() => setMode('assisted_freehand')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
              mode === 'assisted_freehand' ? 'bg-[#111827] text-white' : 'text-[#475569]'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" /> Assisted Freehand
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setVertices((prev) => prev.slice(0, -1))}
            disabled={vertices.length === 0}
            className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#111827] disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" /> Undo
          </button>
          <button
            type="button"
            onClick={() => setVertices([])}
            disabled={vertices.length === 0}
            className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#B91C1C] disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
      </div>

      {/* Rotation Slider for Plot Box Stamp */}
      {mode === 'plot_box_stamp' && landType === 'open_plot' && (
        <div className="flex items-center gap-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs">
          <span className="font-medium text-[#475569] shrink-0 tabular-nums">
            Rotation: {rotationDeg}°
          </span>
          <input
            type="range"
            min={0}
            max={360}
            value={rotationDeg}
            onChange={(e) => {
              const deg = Number(e.target.value);
              setRotationDeg(deg);
              stampGeodesicPlotBox(pin, plotLengthFt, plotBreadthFt, deg);
            }}
            className="w-full accent-[#111827]"
          />
        </div>
      )}

      {/* MapLibre Satellite Canvas */}
      <div className={`relative w-full overflow-hidden rounded-xl border border-[#E2E8F0] ${full ? 'min-h-[55vh] flex-1' : 'h-64'}`}>
        <button type="button" onClick={() => setFull(!full)} className="absolute bottom-8 left-2 z-10 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#111827] shadow">
          {full ? 'Done' : 'Full screen'}
        </button>
        <div ref={containerRef} className="h-full w-full" />
        <div className="pointer-events-none absolute top-2 left-2 rounded-lg bg-[#111827]/85 px-2.5 py-1 text-[10px] font-medium text-white tabular-nums">
          Pin: {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
        </div>
      </div>

      {/* Live Area, Edge Lengths & Variance Warning */}
      {drawnSqyd && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs tabular-nums">
          <div>
            <span className="text-[#475569]">Drawn Area: </span>
            <strong className="text-[#111827]">
              {Math.round(drawnSqyd).toLocaleString('en-IN')} Sq.Yd ({sqydToAcres(drawnSqyd)} Ac)
            </strong>
          </div>
          {edgeLengthsFt.length > 0 && (
            <div className="text-[11px] text-[#475569]">
              Edges: {edgeLengthsFt.map((e) => `${e}ft`).join(' · ')}
            </div>
          )}
        </div>
      )}

      {kinkError && (
        <div className="flex items-center gap-2 rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{kinkError}</span>
        </div>
      )}

      {!kinkError && variancePct > varianceThresholdPct && (
        <div className="flex items-center gap-2 rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#B45309] tabular-nums">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Drawn area differs by {variancePct.toFixed(1)}% from declared area (threshold{' '}
            {varianceThresholdPct}%). Non-blocking — refine corners if needed.
          </span>
        </div>
      )}
    </div>
  );
}
