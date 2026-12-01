'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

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

  // Draw station/stop markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    const bounds = [];

    for (const stop of stops) {
      const isKrl = stop.mode === 'krl';
      const color = isKrl ? '#D62828' : '#0055A5';

      const marker = L.circleMarker([stop.latitude, stop.longitude], {
        radius: isKrl ? 7 : 6,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      const transitNote = stop.metadata?.bus_transit
        ? `<div style="margin-top:4px;font-size:12px;color:#0f766e;">Transit: ${stop.metadata.bus_transit}</div>`
        : '';
      const distNote = typeof stop.distance_m === 'number'
        ? `<div style="margin-top:2px;font-size:12px;color:#1d4ed8;">Jarak: ${stop.distance_m} m</div>`
        : '';

      marker.bindPopup(
        `<div style="min-width:170px;">
          <div style="font-weight:700;font-size:14px;">${stop.name}</div>
          <div style="font-size:12px;color:#475569;">${stop.mode.toUpperCase()}${stop.code ? ` · ${stop.code}` : ''}</div>
          ${distNote}
          ${transitNote}
          <div style="margin-top:6px;"><a href="/stops/${stop.id}" style="color:#1d4ed8;font-size:12px;font-weight:600;text-decoration:underline;">Detail &amp; Laporan Komunitas &rarr;</a></div>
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
      {/* Floating map legend */}
      <div className="pointer-events-none absolute right-3 top-3 z-[400] flex flex-wrap gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-200">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D62828]" /> KRL Bogor Line
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0055A5]" /> TransJakarta
        </span>
      </div>
    </div>
  );
}
