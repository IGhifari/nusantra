'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getStatusMeta } from '../lib/statusStyles';

const DEFAULT_CENTER = [-6.32, 106.825];
const DEFAULT_ZOOM = 11;

export default function TransitMap({ stops, selectedStop, activeRoute, userLocation, onSelectStop }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerMapRef = useRef(new Map());
  const userMarkerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      markersLayerRef.current = null;
      markerMapRef.current.clear();
    };
  }, []);

  // Draw active planned route polylines + origin/destination endpoint halos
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
      L.polyline(coords, {
        color: isWalk ? '#475569' : (leg.color_hex || '#D62828'),
        weight: isWalk ? 4 : 6,
        opacity: 0.92,
        dashArray: isWalk ? '6 8' : undefined,
      }).addTo(layer);

      routeBounds.push(...coords);
    }

    const firstLeg = activeRoute.legs[0];
    const lastLeg = activeRoute.legs[activeRoute.legs.length - 1];
    if (firstLeg?.from_stop) {
      L.circleMarker([firstLeg.from_stop.latitude, firstLeg.from_stop.longitude], {
        radius: 10,
        color: '#ffffff',
        weight: 3,
        fillColor: '#10b981',
        fillOpacity: 1,
      })
        .bindTooltip(`Asal: ${firstLeg.from_stop.name}`, { direction: 'top' })
        .addTo(layer);
    }
    if (lastLeg?.to_stop) {
      L.circleMarker([lastLeg.to_stop.latitude, lastLeg.to_stop.longitude], {
        radius: 10,
        color: '#ffffff',
        weight: 3,
        fillColor: '#e11d48',
        fillOpacity: 1,
      })
        .bindTooltip(`Tujuan: ${lastLeg.to_stop.name}`, { direction: 'top' })
        .addTo(layer);
    }

    if (routeBounds.length > 0) {
      map.fitBounds(routeBounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [activeRoute]);

  // Draw station/stop markers with live crowding/disruption halos
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    const bounds = [];

    for (const stop of stops) {
      const isKrl = stop.mode === 'krl';
      const statusMeta = getStatusMeta(stop.live_status);
      const baseColor = isKrl ? '#D62828' : '#0055A5';
      const fillColor = statusMeta ? statusMeta.hex : baseColor;

      // Outer halo ring for stations with active community reports
      if (statusMeta) {
        L.circleMarker([stop.latitude, stop.longitude], {
          radius: 14,
          color: statusMeta.hex,
          weight: 2,
          opacity: 0.75,
          fillColor: statusMeta.hex,
          fillOpacity: 0.25,
          interactive: false,
        }).addTo(layer);
      }

      const marker = L.circleMarker([stop.latitude, stop.longitude], {
        radius: statusMeta ? 8 : (isKrl ? 7 : 6),
        color: '#ffffff',
        weight: 2.5,
        fillColor,
        fillOpacity: 0.98,
      });

      const statusBadge = statusMeta
        ? `<div style="margin-top:6px;display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;background:${statusMeta.hex}20;color:${statusMeta.hex};font-size:11px;font-weight:700;">
             <span style="width:7px;height:7px;border-radius:999px;background:${statusMeta.hex};display:inline-block;"></span>
             ${statusMeta.label} · ${stop.live_status.report_count} laporan aktif
           </div>`
        : '';
      const transitNote = stop.metadata?.bus_transit
        ? `<div style="margin-top:4px;font-size:12px;color:#0f766e;">Transit: ${stop.metadata.bus_transit}</div>`
        : '';
      const distNote = typeof stop.distance_m === 'number'
        ? `<div style="margin-top:2px;font-size:12px;color:#1d4ed8;">Jarak: ${stop.distance_m} m</div>`
        : '';

      marker.bindPopup(
        `<div style="min-width:185px;">
          <div style="font-weight:700;font-size:14px;">${stop.name}</div>
          <div style="font-size:12px;color:#475569;">${stop.mode.toUpperCase()}${stop.code ? ` · ${stop.code}` : ''}</div>
          ${statusBadge}
          ${distNote}
          ${transitNote}
          <div style="margin-top:8px;"><a href="/stops/${stop.id}" style="color:#1d4ed8;font-size:12px;font-weight:600;text-decoration:underline;">Detail &amp; Lapor Kondisi &rarr;</a></div>
        </div>`
      );

      marker.on('click', () => {
        if (onSelectStop) onSelectStop(stop);
      });

      marker.addTo(layer);
      markerMapRef.current.set(stop.id, marker);
      bounds.push([stop.latitude, stop.longitude]);
    }

    if (bounds.length > 0 && !selectedStop && !activeRoute) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
    }
  }, [stops, onSelectStop, selectedStop, activeRoute]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStop) return;

    map.flyTo([selectedStop.latitude, selectedStop.longitude], 15, { duration: 0.6 });
    const marker = markerMapRef.current.get(selectedStop.id);
    if (marker) {
      marker.openPopup();
    }
  }, [selectedStop]);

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
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 1,
      })
        .bindPopup('Lokasi Anda')
        .addTo(map);
    }
  }, [userLocation]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Peta stasiun KRL dan halte TransJakarta"
      />
      {/* Floating map legend (modes + live crowding status) */}
      <div className="pointer-events-none absolute right-3 top-3 z-[400] flex flex-col gap-1 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-200">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D62828]" /> KRL
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0055A5]" /> TransJakarta
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200 pt-1 dark:border-slate-700">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a] ring-2 ring-[#16a34a]/30" /> Lengang
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b] ring-2 ring-[#f59e0b]/30" /> Ramai
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626] ring-2 ring-[#dc2626]/30" /> Penuh/Gangguan
          </span>
        </div>
      </div>
    </div>
  );
}
