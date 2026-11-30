'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER = [-6.35, 106.83];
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
      zoomControl: true,
    });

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

  // Draw active planned route polylines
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
        opacity: 0.9,
        dashArray: isWalk ? '6 6' : undefined,
      }).addTo(layer);

      routeBounds.push(...coords);
    }

    if (routeBounds.length > 0) {
      map.fitBounds(routeBounds, { padding: [32, 32], maxZoom: 14 });
    }
  }, [activeRoute]);

  // Draw stop markers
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
        radius: isKrl ? 7 : 5,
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
        `<div style="min-width:165px;">
          <div style="font-weight:700;font-size:14px;">${stop.name}</div>
          <div style="font-size:12px;color:#475569;">${stop.mode.toUpperCase()}${stop.code ? ` · ${stop.code}` : ''}</div>
          ${distNote}
          ${transitNote}
          <div style="margin-top:6px;"><a href="/stops/${stop.id}" style="color:#1d4ed8;font-size:12px;text-decoration:underline;">Detail &amp; Laporan</a></div>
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
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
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
    <div
      ref={containerRef}
      className="h-[360px] w-full rounded-xl border border-slate-200 dark:border-slate-800 sm:h-[420px]"
      aria-label="Peta stasiun KRL dan halte TransJakarta"
    />
  );
}
