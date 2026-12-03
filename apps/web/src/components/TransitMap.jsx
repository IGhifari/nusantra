'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getStatusMeta } from '../lib/statusStyles';

const JABODETABEK_CENTER = [-6.28, 106.825];
const JABODETABEK_ZOOM = 11;

// Keyless OpenStreetMap tiles styled to monochrome Positron aesthetic via CSS filter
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

function createPinIcon() {
  return L.divIcon({
    className: '',
    iconSize: [24, 30],
    iconAnchor: [12, 28],
    html: `<svg width="24" height="30" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.22));">
      <path d="M12 0C5.373 0 0 5.373 0 12C0 20.25 12 30 12 30C12 30 24 20.25 24 12C24 5.373 18.627 0 12 0Z" fill="#18181b"/>
      <circle cx="12" cy="11.5" r="4.2" fill="#ffffff"/>
    </svg>`,
  });
}

function createHubIcon() {
  return L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:rgba(24,24,27,0.14);display:flex;align-items:center;justify-content:center;">
      <div style="width:9px;height:9px;border-radius:9999px;background:#18181b;border:2px solid #ffffff;"></div>
    </div>`,
  });
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getDesktopPadding() {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return {
      paddingTopLeft: [470, 56],
      paddingBottomRight: [56, 170],
    };
  }
  return {
    paddingTopLeft: [32, 32],
    paddingBottomRight: [32, 32],
  };
}

function getKrlStopColor(stop) {
  if (stop?.metadata?.line === 'basoetta' || /^A\d+/i.test(String(stop?.code || ''))) {
    return '#2D2A70';
  }
  if (stop?.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(String(stop?.code || ''))) {
    return '#DB2777';
  }
  if (stop?.metadata?.line === 'tangerang' || /^T\d+/i.test(String(stop?.code || ''))) {
    return '#964B00';
  }
  if (stop?.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(String(stop?.code || ''))) {
    return '#15803D';
  }
  if (stop?.metadata?.line === 'cikarang' || /^C\d+/i.test(String(stop?.code || ''))) {
    return '#0084D6';
  }
  return '#D62828';
}

function getStopColor(stop) {
  if (stop.mode === 'mrt') {
    return '#0D9488';
  }
  if (stop.mode === 'lrt') {
    if (stop?.metadata?.operator === 'lrt_jakarta' || /^LJ\d+/i.test(String(stop?.code || ''))) {
      return '#D97706';
    }
    if (stop?.metadata?.line === 'bekasi' || /^BK\d+/i.test(String(stop?.code || ''))) {
      return '#7C3AED';
    }
    return '#EA580C';
  }
  if (stop.mode === 'krl') {
    return getKrlStopColor(stop);
  }
  return '#0055A5';
}

function buildPopupHtml(stop, statusMeta) {
  const isKrl = stop.mode === 'krl';
  const isMrt = stop.mode === 'mrt';
  const isLrt = stop.mode === 'lrt';
  const isBasoetta = isKrl && (stop?.metadata?.line === 'basoetta' || /^A\d+/i.test(String(stop?.code || '')));
  const isPink = isKrl && (stop?.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(String(stop?.code || '')));
  const isTangerang = isKrl && (stop?.metadata?.line === 'tangerang' || /^T\d+/i.test(String(stop?.code || '')));
  const isRangkas = isKrl && (stop?.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(String(stop?.code || '')));
  const isCikarang = isKrl && (stop?.metadata?.line === 'cikarang' || /^C\d+/i.test(String(stop?.code || '')));
  const isNambo = isKrl && (stop?.metadata?.branch === 'nambo' || /^B\d+N$/i.test(String(stop?.code || '')));
  const modeLabel = isMrt
    ? 'MRT JAKARTA'
    : isLrt
      ? stop?.metadata?.operator === 'lrt_jakarta' || /^LJ\d+/i.test(String(stop?.code || ''))
        ? 'LRT JAKARTA'
        : stop?.metadata?.line === 'bekasi' || /^BK\d+/i.test(String(stop?.code || ''))
          ? 'LRT JABODEBEK (BEKASI)'
          : stop?.metadata?.line === 'cibubur' || /^CB\d+/i.test(String(stop?.code || ''))
            ? 'LRT JABODEBEK (CIBUBUR)'
            : 'LRT JABODEBEK'
      : isKrl
        ? isBasoetta
          ? 'KA BANDARA'
          : isPink
            ? 'KRL TANJUNG PRIOK'
            : isTangerang
              ? 'KRL TANGERANG'
              : isRangkas
                ? 'KRL RANGKASBITUNG'
                : isCikarang
                  ? 'KRL CIKARANG'
                  : isNambo
                    ? 'KRL BOGOR (NAMBO)'
                    : 'KRL BOGOR'
        : 'TRANSJAKARTA';
  const badgeBg = isKrl || isMrt || isLrt ? getStopColor(stop) : '#18181b';

  const statusHtml = statusMeta
    ? `<div style="margin-top:8px;display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:${statusMeta.hex}33;color:#18181b;font-size:10px;font-weight:700;letter-spacing:0.02em;">
         <span style="width:6px;height:6px;border-radius:999px;background:${statusMeta.hex};display:inline-block;"></span>
         ${statusMeta.label} · ${stop.live_status.report_count} laporan
       </div>`
    : '';

  const transitHtml = stop.metadata?.bus_transit
    ? `<div style="margin-top:6px;font-size:11px;color:#52525b;">Transit: ${stop.metadata.bus_transit}</div>`
    : '';

  const distHtml =
    typeof stop.distance_m === 'number'
      ? `<div style="margin-top:4px;font-size:11px;font-weight:600;color:#18181b;">Jarak ${stop.distance_m} m dari Anda</div>`
      : '';

  return `
    <div style="min-width:210px;max-width:255px;padding:14px 15px 13px;">
      <div style="display:flex;align-items:center;gap:6px;padding-right:20px;">
        <span style="display:inline-flex;align-items:center;padding:2px 7px;border-radius:6px;background:${badgeBg};color:#ffffff;font-size:9.5px;font-weight:700;letter-spacing:0.04em;">
          ${modeLabel}
        </span>
        ${stop.code ? `<span style="font-size:11px;font-weight:600;color:#71717a;">${stop.code}</span>` : ''}
      </div>
      <div style="margin-top:6px;font-weight:700;font-size:14px;line-height:1.25;color:#18181b;">${stop.name}</div>
      ${statusHtml}
      ${distHtml}
      ${transitHtml}
      <div style="margin-top:10px;padding-top:9px;border-top:1px solid #f4f4f5;">
        <a href="/stops/${stop.id}" style="display:inline-flex;align-items:center;gap:4px;color:#18181b;font-size:12px;font-weight:600;text-decoration:none;">
          Detail &amp; Lapor Kondisi &rarr;
        </a>
      </div>
    </div>
  `;
}

export default function TransitMap({
  stops,
  selectedStop,
  activeRoute,
  userLocation,
  onSelectStop,
  onNearby,
  onOpenSearch,
}) {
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

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: JABODETABEK_CENTER,
      zoom: JABODETABEK_ZOOM,
      zoomControl: false,
      preferCanvas: false,
      attributionControl: false,
    });

    L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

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

  // Draw full-monochrome editorial route polylines (solid dark ride + dotted transfer + pin & hub markers)
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!activeRoute?.legs?.length) return;

    const routeBounds = [];

    for (let i = 0; i < activeRoute.legs.length; i++) {
      const leg = activeRoute.legs[i];
      const coords = (leg.stops || []).map((s) => [s.latitude, s.longitude]);
      if (coords.length < 2) continue;

      const isWalk = leg.type === 'transfer';

      if (isWalk) {
        // White backing + crisp monochrome dotted stroke for transfers
        L.polyline(coords, {
          color: '#ffffff',
          weight: 6,
          opacity: 0.75,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        L.polyline(coords, {
          color: '#18181b',
          weight: 2.5,
          opacity: 0.9,
          dashArray: '3 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);
      } else {
        const isRailLeg = leg.mode === 'krl' || leg.mode === 'mrt' || leg.mode === 'lrt';
        const strokeColor = isRailLeg ? leg.color_hex || '#D62828' : '#18181b';

        // Subtle white halo + sharp route stroke (rail modes by line color_hex, TJ in charcoal)
        L.polyline(coords, {
          color: '#ffffff',
          weight: 7.5,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        L.polyline(coords, {
          color: strokeColor,
          weight: isRailLeg ? 4 : 3.2,
          opacity: 0.98,
          dashArray: !isRailLeg && i > 0 ? '4 6' : undefined,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        // Minimal hollow dots along intermediate stops
        for (const st of leg.stops.slice(1, -1)) {
          L.circleMarker([st.latitude, st.longitude], {
            radius: 3.2,
            color: strokeColor,
            weight: 1.8,
            fillColor: '#ffffff',
            fillOpacity: 1,
            interactive: false,
          }).addTo(layer);
        }
      }

      // Transfer hub halo marker between legs (mirrors Farsta waypoint in reference)
      if (i > 0 && leg.from_stop) {
        L.marker([leg.from_stop.latitude, leg.from_stop.longitude], {
          icon: createHubIcon(),
          interactive: false,
        }).addTo(layer);
      }

      routeBounds.push(...coords);
    }

    const firstLeg = activeRoute.legs[0];
    const lastLeg = activeRoute.legs[activeRoute.legs.length - 1];

    if (firstLeg?.from_stop) {
      const { latitude, longitude, name } = firstLeg.from_stop;
      L.marker([latitude, longitude], { icon: createHubIcon() })
        .bindTooltip(name, {
          permanent: true,
          direction: 'right',
          offset: [12, 0],
          className: 'tc-pin-label',
        })
        .addTo(layer);
    }

    if (lastLeg?.to_stop) {
      const { latitude, longitude, name } = lastLeg.to_stop;
      L.marker([latitude, longitude], { icon: createPinIcon() })
        .bindTooltip(name, {
          permanent: true,
          direction: 'right',
          offset: [10, -14],
          className: 'tc-pin-label',
        })
        .addTo(layer);
    }

    if (routeBounds.length > 0) {
      map.fitBounds(routeBounds, { ...getDesktopPadding(), maxZoom: 14 });
    }
  }, [activeRoute]);

  // Draw decluttered monochrome stop markers + accent pulse rings for live reports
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

    // Draw KRL base corridors separately per line (Bogor Line red #D62828, Cikarang Line blue #0084D6)
    const krlByCode = new Map(
      stops.filter((s) => s.mode === 'krl' && s.code).map((s) => [String(s.code).toUpperCase(), s])
    );

    const bogorLineStops = stops
      .filter((s) => s.mode === 'krl' && /^B\d+$/i.test(String(s.code || '')))
      .sort((a, b) => Number(String(a.code).slice(1)) - Number(String(b.code).slice(1)));
    if (bogorLineStops.length >= 2) {
      L.polyline(
        bogorLineStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#D62828',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.72,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const namboBranchStops = ['B22', 'B23N', 'B24N', 'B26N']
      .map((c) => krlByCode.get(c))
      .filter(Boolean);
    if (namboBranchStops.length >= 2) {
      L.polyline(
        namboBranchStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#D62828',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.72,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const cikarangCorridors = [
      ['C26', 'C25', 'C24', 'C23', 'C22', 'C21', 'C20', 'C19', 'C18', 'C17', 'C16', 'C15', 'C14', 'B09', 'C12', 'C11', 'C10', 'C09', 'C08', 'C07'],
      ['C15', 'C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07'],
    ];
    for (const seqCodes of cikarangCorridors) {
      const corridorStops = seqCodes.map((c) => krlByCode.get(c)).filter(Boolean);
      if (corridorStops.length >= 2) {
        L.polyline(
          corridorStops.map((s) => [s.latitude, s.longitude]),
          {
            color: '#0084D6',
            weight: hasActiveRoute ? 2 : 3,
            opacity: hasActiveRoute ? 0.28 : 0.72,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }
        ).addTo(layer);
      }
    }

    const rangkasCodes = [
      'C10', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10',
      'R11', 'R12', 'R14', 'R15', 'R16', 'R18', 'R19', 'R20', 'R21', 'R22',
    ];
    const rangkasStops = rangkasCodes.map((c) => krlByCode.get(c)).filter(Boolean);
    if (rangkasStops.length >= 2) {
      L.polyline(
        rangkasStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#15803D',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.72,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const tangerangCodes = ['C09', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11'];
    const tangerangStops = tangerangCodes.map((c) => krlByCode.get(c)).filter(Boolean);
    if (tangerangStops.length >= 2) {
      L.polyline(
        tangerangStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#964B00',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.72,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const pinkStops = ['B01', 'C07', 'TP03', 'TP04', 'TP05']
      .map((c) => krlByCode.get(c))
      .filter(Boolean);
    if (pinkStops.length >= 2) {
      L.polyline(
        pinkStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#DB2777',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.78,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const basoettaStops = ['B09', 'C11', 'C09', 'T06', 'T09', 'A05']
      .map((c) => krlByCode.get(c))
      .filter(Boolean);
    if (basoettaStops.length >= 2) {
      L.polyline(
        basoettaStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#2D2A70',
          weight: hasActiveRoute ? 2 : 2.8,
          opacity: hasActiveRoute ? 0.3 : 0.8,
          dashArray: '6 5',
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    // Draw MRT Jakarta & LRT (Jabodebek + LRT Jakarta) base corridors
    const railByCode = new Map(
      stops
        .filter((s) => (s.mode === 'mrt' || s.mode === 'lrt') && s.code)
        .map((s) => [String(s.code).toUpperCase(), s])
    );

    const mrtStops = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M11', 'M12', 'M13']
      .map((c) => railByCode.get(c))
      .filter(Boolean);
    if (mrtStops.length >= 2) {
      L.polyline(
        mrtStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#0D9488',
          weight: hasActiveRoute ? 2 : 3.5,
          opacity: hasActiveRoute ? 0.28 : 0.84,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const lrtCibuburStops = ['JB01', 'JB02', 'JB03', 'JB04', 'JB05', 'JB06', 'JB07', 'JB08', 'CB09', 'CB10', 'CB11', 'CB12']
      .map((c) => railByCode.get(c))
      .filter(Boolean);
    if (lrtCibuburStops.length >= 2) {
      L.polyline(
        lrtCibuburStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#EA580C',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.8,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const lrtBekasiStops = ['JB08', 'BK09', 'BK10', 'BK11', 'BK12', 'BK13', 'BK14']
      .map((c) => railByCode.get(c))
      .filter(Boolean);
    if (lrtBekasiStops.length >= 2) {
      L.polyline(
        lrtBekasiStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#7C3AED',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.8,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    const lrtJakartaStops = ['LJ01', 'LJ02', 'LJ03', 'LJ04', 'LJ05', 'LJ06', 'LJ07', 'LJ08', 'LJ11']
      .map((c) => railByCode.get(c))
      .filter(Boolean);
    if (lrtJakartaStops.length >= 2) {
      L.polyline(
        lrtJakartaStops.map((s) => [s.latitude, s.longitude]),
        {
          color: '#D97706',
          weight: hasActiveRoute ? 2 : 3,
          opacity: hasActiveRoute ? 0.28 : 0.82,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }
      ).addTo(layer);
    }

    for (const stop of stops) {
      const isRail = stop.mode === 'krl' || stop.mode === 'mrt' || stop.mode === 'lrt';
      const statusMeta = getStatusMeta(stop.live_status);
      const isSelected = selectedStop && Number(selectedStop.id) === Number(stop.id);
      const isOnRoute = routeStopIds.has(Number(stop.id));

      const baseColor = getStopColor(stop);
      const fillColor = statusMeta ? statusMeta.hex : baseColor;
      const dimmed = hasActiveRoute && !isOnRoute && !isSelected && !statusMeta;

      let radius;
      if (isSelected) {
        radius = 7.5;
      } else if (statusMeta) {
        radius = 6.5;
      } else if (isRail) {
        radius = zoomLevel >= 14 ? 6.5 : zoomLevel >= 12 ? 5.2 : 4.5;
      } else {
        radius = zoomLevel >= 14 ? 5 : zoomLevel >= 12 ? 3.8 : 2.8;
      }

      if (statusMeta || isSelected) {
        const ringColor = statusMeta ? statusMeta.hex : baseColor;
        L.marker([stop.latitude, stop.longitude], {
          icon: createPulseIcon(ringColor, isSelected ? 28 : 22),
          interactive: false,
        }).addTo(pulseLayer);
      }

      const marker = L.circleMarker([stop.latitude, stop.longitude], {
        radius,
        color: '#ffffff',
        weight: dimmed ? 0.8 : isRail ? 2 : 1.2,
        opacity: dimmed ? 0.25 : 0.95,
        fillColor,
        fillOpacity: dimmed ? 0.18 : isRail ? 0.96 : 0.82,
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
      map.fitBounds(bounds, { ...getDesktopPadding(), maxZoom: 12 });
    }
  }, [stops, selectedStop, activeRoute, zoomLevel, onSelectStop]);

  // Smooth flyTo when user selects a stop from the drawer (respects reduced motion)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStop) return;

    const targetZoom = Math.max(map.getZoom(), 14);
    if (prefersReducedMotion()) {
      map.setView([selectedStop.latitude, selectedStop.longitude], targetZoom, { animate: false });
    } else {
      map.flyTo([selectedStop.latitude, selectedStop.longitude], targetZoom, { duration: 0.5 });
    }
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
        radius: 7,
        color: '#ffffff',
        weight: 3,
        fillColor: '#18181b',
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
        map.fitBounds(coords, { ...getDesktopPadding(), maxZoom: 14 });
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
        aria-label="Peta stasiun KRL, MRT, LRT, dan halte TransJakarta"
      />

      {/* Top-right floating square icon controls (min 44x44 touch target on mobile) */}
      <div className="absolute right-4 top-4 z-[400] flex items-center gap-2">
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Cari stasiun atau halte"
            title="Cari stasiun atau halte"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200/90 bg-white text-zinc-800 shadow-[0_6px_20px_-6px_rgba(0,0,0,0.14)] transition-colors hover:bg-zinc-50 lg:h-10 lg:w-10"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </button>
        )}

        <button
          type="button"
          onClick={onNearby || handleRecenter}
          aria-label="Cari halte terdekat"
          title="Cari halte terdekat"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200/90 bg-white text-zinc-800 shadow-[0_6px_20px_-6px_rgba(0,0,0,0.14)] transition-colors hover:bg-zinc-50 lg:h-10 lg:w-10"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
          </svg>
        </button>
      </div>

      {/* Compact zoom + recenter stack below top-right controls */}
      <div className="absolute right-4 top-[68px] z-[400] flex flex-col gap-2 lg:top-16">
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-[0_6px_20px_-6px_rgba(0,0,0,0.14)]">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Perbesar peta"
            title="Zoom in"
            className="flex h-11 w-11 items-center justify-center text-zinc-700 transition-colors hover:bg-zinc-50 lg:h-9 lg:w-10"
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <div className="h-px bg-zinc-200/80" />
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Perkecil peta"
            title="Zoom out"
            className="flex h-11 w-11 items-center justify-center text-zinc-700 transition-colors hover:bg-zinc-50 lg:h-9 lg:w-10"
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Pusatkan tampilan peta"
          title="Pusatkan peta"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200/90 bg-white text-zinc-700 shadow-[0_6px_20px_-6px_rgba(0,0,0,0.14)] transition-colors hover:bg-zinc-50 lg:h-9 lg:w-10"
        >
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
