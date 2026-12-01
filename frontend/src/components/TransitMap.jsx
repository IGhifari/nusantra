'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getStatusMeta } from '../lib/statusStyles';

const JABODETABEK_CENTER = [-6.28, 106.825];
const JABODETABEK_ZOOM = 11;

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function createPulseIcon(color, size = 26) {
  return L.divIcon({
    className: '',
    iconSize: [0, 0],
    html: `<div class="tc-pulse-wrapper">
      <span class="tc-pulse-ring" style="width:${size}px;height:${size}px;background:${color};"></span>
    </div>`,
  });
}

function buildPopupHtml(stop, statusMeta) {
  const isKrl = stop.mode === 'krl';
  const modeLabel = isKrl ? 'KRL Commuter' : 'TransJakarta BRT';
  const modeBg = isKrl ? 'rgba(239,68,68,0.12)' : 'rgba(37,99,235,0.12)';
  const modeColor = isKrl ? '#dc2626' : '#2563eb';

  const statusHtml = statusMeta
    ? `<div style="margin-top:8px;display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:${statusMeta.hex}1a;color:${statusMeta.hex};font-size:11px;font-weight:700;">
         <span style="width:7px;height:7px;border-radius:999px;background:${statusMeta.hex};display:inline-block;"></span>
         ${statusMeta.label} · ${stop.live_status.report_count} laporan aktif
       </div>`
    : '';

  const transitHtml = stop.metadata?.bus_transit
    ? `<div style="margin-top:6px;font-size:11.5px;color:#0f766e;">Transit: ${stop.metadata.bus_transit}</div>`
    : '';

  const distHtml =
    typeof stop.distance_m === 'number'
      ? `<div style="margin-top:4px;font-size:11.5px;font-weight:600;color:#2563eb;">Jarak ${stop.distance_m} m dari Anda</div>`
      : '';

  return `
    <div style="min-width:210px;max-width:250px;padding:13px 14px 12px;">
      <div style="display:flex;align-items:center;gap:6px;padding-right:20px;">
        <span style="display:inline-flex;align-items:center;padding:2px 7px;border-radius:6px;background:${modeBg};color:${modeColor};font-size:10px;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;">
          ${modeLabel}
        </span>
        ${stop.code ? `<span style="font-size:11px;font-weight:600;color:#64748b;">${stop.code}</span>` : ''}
      </div>
      <div style="margin-top:6px;font-weight:700;font-size:14.5px;line-height:1.25;">${stop.name}</div>
      ${statusHtml}
      ${distHtml}
      ${transitHtml}
      <div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.22);">
        <a href="/stops/${stop.id}" style="display:inline-flex;align-items:center;gap:4px;color:#2563eb;font-size:12px;font-weight:600;text-decoration:none;">
          Detail &amp; Lapor Kondisi &rarr;
        </a>
      </div>
    </div>
  `;
}

export default function TransitMap({ stops, selectedStop, activeRoute, userLocation, onSelectStop }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const pulseLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerMapRef = useRef(new Map());
  const userMarkerRef = useRef(null);
  const hasFitInitialRef = useRef(false);

  const [zoomLevel, setZoomLevel] = useState(JABODETABEK_ZOOM);
  const [isDark, setIsDark] = useState(false);

  // Watch system dark mode for CartoDB Positron vs Dark Matter
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setIsDark(mq.matches);
    const handler = (e) => setIsDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Initialize Leaflet map once (no default zoom control)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: JABODETABEK_CENTER,
      zoom: JABODETABEK_ZOOM,
      zoomControl: false,
      preferCanvas: false,
      attributionControl: false,
    });

    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);

    tileLayerRef.current = L.tileLayer(OSM_TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    pulseLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      pulseLayerRef.current = null;
      routeLayerRef.current = null;
      markersLayerRef.current = null;
      markerMapRef.current.clear();
    };
  }, []);

  // Draw smooth cased route polylines + intermediate hollow dots + pulsing origin/destination pins
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!activeRoute?.legs?.length) return;

    const routeBounds = [];

    for (const leg of activeRoute.legs) {
      const coords = (leg.stops || []).map((s) => [s.latitude, s.longitude]);
      if (coords.length < 2) continue;

      const isWalk = leg.type === 'transfer';
      const primaryColor = isWalk
        ? '#64748b'
        : leg.mode === 'krl'
          ? '#EF4444'
          : leg.color_hex || '#2563EB';

      if (isWalk) {
        // Subtle casing under walking dashed path
        L.polyline(coords, {
          color: isDark ? '#0f172a' : '#ffffff',
          weight: 7,
          opacity: 0.7,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        L.polyline(coords, {
          color: primaryColor,
          weight: 3.5,
          opacity: 0.9,
          dashArray: '2 8',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);
      } else {
        // Soft translucent outer glow/casing
        L.polyline(coords, {
          color: primaryColor,
          weight: 13,
          opacity: 0.2,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        // Crisp white/dark halo border for contrast
        L.polyline(coords, {
          color: isDark ? '#0f172a' : '#ffffff',
          weight: 8,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        // Primary rounded route stroke
        L.polyline(coords, {
          color: primaryColor,
          weight: 5,
          opacity: 0.98,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        // Clean intermediate stop dots along the active leg
        for (const st of leg.stops.slice(1, -1)) {
          L.circleMarker([st.latitude, st.longitude], {
            radius: 4,
            color: primaryColor,
            weight: 2,
            fillColor: isDark ? '#0f172a' : '#ffffff',
            fillOpacity: 1,
            interactive: false,
          }).addTo(layer);
        }
      }

      routeBounds.push(...coords);
    }

    // Pulsing origin (emerald) and destination (rose) markers
    const firstLeg = activeRoute.legs[0];
    const lastLeg = activeRoute.legs[activeRoute.legs.length - 1];
    if (firstLeg?.from_stop) {
      const { latitude, longitude, name } = firstLeg.from_stop;
      L.marker([latitude, longitude], { icon: createPulseIcon('#10b981', 30), interactive: false }).addTo(layer);
      L.circleMarker([latitude, longitude], {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#10b981',
        fillOpacity: 1,
        className: 'tc-dot-shadow',
      })
        .bindTooltip(`Asal: ${name}`, { direction: 'top', offset: [0, -8] })
        .addTo(layer);
    }
    if (lastLeg?.to_stop) {
      const { latitude, longitude, name } = lastLeg.to_stop;
      L.marker([latitude, longitude], { icon: createPulseIcon('#ef4444', 30), interactive: false }).addTo(layer);
      L.circleMarker([latitude, longitude], {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#ef4444',
        fillOpacity: 1,
        className: 'tc-dot-shadow',
      })
        .bindTooltip(`Tujuan: ${name}`, { direction: 'top', offset: [0, -8] })
        .addTo(layer);
    }

    if (routeBounds.length > 0) {
      map.fitBounds(routeBounds, { padding: [48, 48], maxZoom: 14 });
    }
  }, [activeRoute, isDark]);

  // Draw zoom-responsive, decluttered stop markers + live status pulse rings
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    const pulseLayer = pulseLayerRef.current;
    if (!map || !layer || !pulseLayer) return;

    layer.clearLayers();
    pulseLayer.clearLayers();
    markerMapRef.current.clear();

    const routeStopIds = new Set();
    if (activeRoute?.legs) {
      for (const leg of activeRoute.legs) {
        for (const st of leg.stops || []) {
          routeStopIds.add(Number(st.id));
        }
      }
    }

    const hasActiveRoute = routeStopIds.size > 0;
    const bounds = [];

    for (const stop of stops) {
      const isKrl = stop.mode === 'krl';
      const statusMeta = getStatusMeta(stop.live_status);
      const isSelected = selectedStop && Number(selectedStop.id) === Number(stop.id);
      const isOnRoute = routeStopIds.has(Number(stop.id));

      // Zoom-responsive decluttering: hide dense non-essential TJ stops when zoomed far out
      if (!isKrl && !statusMeta && !isSelected && !isOnRoute && zoomLevel < 12 && stops.length > 40) {
        bounds.push([stop.latitude, stop.longitude]);
        continue;
      }

      const baseColor = isKrl ? '#EF4444' : '#2563EB';
      const fillColor = statusMeta ? statusMeta.hex : baseColor;

      // Dim non-route stops when a planned route is active so the route pops
      const dimmed = hasActiveRoute && !isOnRoute && !isSelected && !statusMeta;

      let radius;
      if (isSelected) {
        radius = 8.5;
      } else if (statusMeta) {
        radius = 7.5;
      } else if (isKrl) {
        radius = zoomLevel >= 14 ? 7.5 : zoomLevel >= 12 ? 6.2 : 5;
      } else {
        radius = zoomLevel >= 14 ? 6 : zoomLevel >= 12 ? 4.5 : 3.5;
      }

      // Subtle pulsing ring for selected stop or stops with active community reports
      if (statusMeta || isSelected) {
        const ringColor = statusMeta ? statusMeta.hex : baseColor;
        L.marker([stop.latitude, stop.longitude], {
          icon: createPulseIcon(ringColor, isSelected ? 30 : 24),
          interactive: false,
        }).addTo(pulseLayer);
      }

      const marker = L.circleMarker([stop.latitude, stop.longitude], {
        radius,
        color: isDark ? '#0f172a' : '#ffffff',
        weight: dimmed ? 1 : 2,
        opacity: dimmed ? 0.35 : 0.95,
        fillColor,
        fillOpacity: dimmed ? 0.28 : 0.96,
        className: dimmed ? '' : 'tc-dot-shadow',
      });

      marker.bindPopup(buildPopupHtml(stop, statusMeta), {
        closeButton: true,
        offset: [0, -4],
      });

      marker.on('click', () => {
        if (onSelectStop) onSelectStop(stop);
      });

      marker.addTo(layer);
      markerMapRef.current.set(stop.id, marker);
      bounds.push([stop.latitude, stop.longitude]);
    }

    if (bounds.length > 0 && !hasFitInitialRef.current && !selectedStop && !activeRoute) {
      hasFitInitialRef.current = true;
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }
  }, [stops, selectedStop, activeRoute, zoomLevel, isDark, onSelectStop]);

  // Smooth flyTo when user selects a stop from the sidebar
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStop) return;

    map.flyTo([selectedStop.latitude, selectedStop.longitude], Math.max(map.getZoom(), 15), {
      duration: 0.55,
    });
    const marker = markerMapRef.current.get(selectedStop.id);
    if (marker) {
      marker.openPopup();
    }
  }, [selectedStop]);

  // User geolocation dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation) {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#2563eb',
        fillOpacity: 1,
        className: 'tc-dot-shadow',
      })
        .bindTooltip('Lokasi Anda', { direction: 'top' })
        .addTo(map);
    }
  }, [userLocation]);

  const handleZoomIn = useCallback(() => {
    mapRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    mapRef.current?.zoomOut();
  }, []);

  const handleRecenter = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (activeRoute?.legs?.length) {
      const coords = activeRoute.legs.flatMap((l) => (l.stops || []).map((s) => [s.latitude, s.longitude]));
      if (coords.length > 0) {
        map.fitBounds(coords, { padding: [48, 48], maxZoom: 14 });
        return;
      }
    }
    map.flyTo(JABODETABEK_CENTER, JABODETABEK_ZOOM, { duration: 0.55 });
  }, [activeRoute]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Peta stasiun KRL dan halte TransJakarta"
      />

      {/* Minimalist floating legend (top-right) */}
      <div className="pointer-events-none absolute right-3 top-3 z-[400] flex flex-col gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 text-[11px] font-medium text-slate-700 shadow-lg backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-200">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444] ring-2 ring-white dark:ring-slate-900" />
            KRL
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB] ring-2 ring-white dark:ring-slate-900" />
            TJ BRT
          </span>
          {zoomLevel < 12 && stops.length > 40 && (
            <span className="text-[10px] text-slate-400">Zoom in untuk halte TJ</span>
          )}
        </div>
        <div className="flex items-center gap-2.5 border-t border-slate-200/80 pt-1.5 dark:border-slate-700/80">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#16a34a] ring-2 ring-[#16a34a]/30" /> Lengang
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#f59e0b] ring-2 ring-[#f59e0b]/30" /> Ramai
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#dc2626] ring-2 ring-[#dc2626]/30" /> Penuh
          </span>
        </div>
      </div>

      {/* Custom floating glassmorphism controls (bottom-right) */}
      <div className="absolute bottom-5 right-3 z-[400] flex flex-col gap-2">
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white/90 shadow-lg backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Perbesar peta"
            title="Zoom in"
            className="flex h-10 w-10 items-center justify-center text-slate-700 transition hover:bg-slate-100/80 active:scale-95 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <div className="h-px bg-slate-200/80 dark:bg-slate-700/80" />
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Perkecil peta"
            title="Zoom out"
            className="flex h-10 w-10 items-center justify-center text-slate-700 transition hover:bg-slate-100/80 active:scale-95 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Pusatkan ke Jabodetabek"
          title="Recenter ke Jabodetabek"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white/90 text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-slate-100/80 active:scale-95 dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
          </svg>
        </button>
      </div>
    </div>
  );
}
