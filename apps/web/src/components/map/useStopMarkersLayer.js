'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { getStatusMeta } from '../../lib/statusStyles';
import { API_URL, MODE_COLORS, RAIL_CORRIDORS, getModeAccent, getStopColor } from '../../lib/transitMeta';
import {
  buildPopupHtml,
  createPulseIcon,
  createStopMarkerIcon,
  getDesktopPadding,
} from './mapIcons';

function getStopSignature(stop, statusMeta, isSelected, isOnRoute, dimmed) {
  const statusPart = statusMeta
    ? `${stop.live_status?.severity || ''}:${stop.live_status?.report_count || 0}`
    : 'none';
  return `${statusPart}|${isSelected ? 1 : 0}|${isOnRoute ? 1 : 0}|${dimmed ? 1 : 0}|${stop.distance_m ?? ''}`;
}

export function useStopMarkersLayer({
  mapRef,
  corridorsLayerRef,
  clusterLayerRef,
  pulseLayerRef,
  markerMapRef,
  pulseMapRef,
  hasFitInitialRef,
  stops,
  selectedStop,
  activeRoute,
  skipInitialFit = false,
  onSelectStop,
}) {
  const [routeShapes, setRouteShapes] = useState([]);
  const onSelectStopRef = useRef(onSelectStop);
  useEffect(() => {
    onSelectStopRef.current = onSelectStop;
  }, [onSelectStop]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/routes/shapes`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((body) => { if (body?.shapes) setRouteShapes(body.shapes); })
      .catch(() => { /* The existing stop-based corridors remain available offline. */ });
    return () => controller.abort();
  }, []);

  // Stable key for base rail corridors so WebSocket status updates never redraw polylines
  const corridorKey = useMemo(() => {
    const railIds = [];
    for (const s of stops) {
      if (
        s.mode === 'krl' ||
        s.mode === 'mrt' ||
        s.mode === 'lrt' ||
        s.mode === 'ka_lokal' ||
        s.mode === 'whoosh' ||
        s.mode === 'krl_diy' ||
        s.mode === 'ka_yia'
      ) {
        railIds.push(s.id);
      }
    }
    return `${Boolean(activeRoute?.legs?.length)}:${railIds.length}:${railIds[0] || ''}:${railIds[railIds.length - 1] || ''}`;
  }, [stops, activeRoute]);

  // Draw base rail corridors only when corridor set or activeRoute presence changes
  useEffect(() => {
    const corridorLayer = corridorsLayerRef.current;
    if (!corridorLayer) return;

    corridorLayer.clearLayers();
    const hasActiveRoute = Boolean(activeRoute?.legs?.length);

    const byCode = new Map(
      stops
        .filter(
          (s) =>
            s.code &&
            (s.mode === 'krl' ||
              s.mode === 'mrt' ||
              s.mode === 'lrt' ||
              s.mode === 'ka_lokal' ||
              s.mode === 'whoosh' ||
              s.mode === 'krl_diy' ||
              s.mode === 'ka_yia')
        )
        .map((s) => [`${s.mode}:${String(s.code).toUpperCase()}`, s])
    );

    const availableModes = new Set(stops.map((stop) => stop.mode));
    const shapedCorridors = new Set();
    const corridorIdByCode = {
      R: 'krl-rangkasbitung', T: 'krl-tangerang', TP: 'krl-tanjung-priok',
      M: 'mrt-jakarta',
    };
    for (const shape of routeShapes) {
      const points = shape.geometry?.coordinates;
      if (!availableModes.has(shape.mode) || !Array.isArray(points) || points.length < 2) continue;
      const coords = points.map(([longitude, latitude]) => [latitude, longitude]);
      if (coords.some(([latitude, longitude]) => !Number.isFinite(latitude) || !Number.isFinite(longitude))) continue;
      const corridorId = corridorIdByCode[shape.route_code];
      if (corridorId) shapedCorridors.add(corridorId);
      const corridorColor = RAIL_CORRIDORS.find((corridor) => corridor.id === corridorId)?.color;
      L.polyline(coords, {
        color: getModeAccent(shape.mode) || corridorColor || shape.color_hex || MODE_COLORS[shape.mode] || MODE_COLORS.krl,
        weight: hasActiveRoute ? 2 : 3,
        opacity: hasActiveRoute ? 0.18 : 0.48,
        className: `tc-route-shape-corridor tc-route-shape-corridor-${shape.route_code.toLowerCase()}`,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(corridorLayer);
    }

    for (const corridor of RAIL_CORRIDORS) {
      if (shapedCorridors.has(corridor.id)) continue;
      let corridorStops;
      if (corridor.dynamicPrefix) {
        corridorStops = stops
          .filter((s) => s.mode === corridor.mode && corridor.dynamicPrefix.test(String(s.code || '')))
          .sort((a, b) => Number(String(a.code).slice(1)) - Number(String(b.code).slice(1)));
      } else {
        corridorStops = (corridor.codes || [])
          .map((c) => byCode.get(`${corridor.mode}:${c}`))
          .filter(Boolean);
      }

      if (corridorStops.length >= 2) {
        L.polyline(
          corridorStops.map((s) => [s.latitude, s.longitude]),
          {
            color: corridor.color,
            weight: hasActiveRoute ? 2 : corridor.weight,
            opacity: hasActiveRoute ? 0.25 : corridor.opacity,
            dashArray: corridor.dashArray,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }
        ).addTo(corridorLayer);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corridorKey, routeShapes]);

  // Incremental diffing sync: WebSocket reports mutate ONLY the single affected marker
  useEffect(() => {
    const map = mapRef.current;
    const clusterLayer = clusterLayerRef.current;
    const pulseLayer = pulseLayerRef.current;
    if (!map || !clusterLayer || !pulseLayer) return;

    const routeStopIds = new Set();
    if (activeRoute?.legs) {
      for (const leg of activeRoute.legs) {
        for (const st of leg.stops || []) {
          routeStopIds.add(Number(st.id));
        }
      }
    }
    const hasActiveRoute = routeStopIds.size > 0;
    const incomingIds = new Set(stops.map((s) => Number(s.id)));

    // 1. Remove markers no longer present in filtered stops
    const toRemove = [];
    for (const [id, entry] of markerMapRef.current.entries()) {
      if (!incomingIds.has(id)) {
        toRemove.push(entry.marker);
        markerMapRef.current.delete(id);
        const pulse = pulseMapRef.current.get(id);
        if (pulse) {
          pulseLayer.removeLayer(pulse);
          pulseMapRef.current.delete(id);
        }
      }
    }
    if (toRemove.length > 0) {
      clusterLayer.removeLayers(toRemove);
    }

    // 2. Add brand-new markers or incrementally update only changed markers
    const toAdd = [];
    const refreshedMarkers = [];
    let updatedCount = 0;
    const bounds = [];

    for (const stop of stops) {
      const id = Number(stop.id);
      const statusMeta = getStatusMeta(stop.live_status);
      const isSelected = Boolean(selectedStop && Number(selectedStop.id) === id);
      const isOnRoute = routeStopIds.has(id);
      const dimmed = hasActiveRoute && !isOnRoute && !isSelected && !statusMeta;
      const signature = getStopSignature(stop, statusMeta, isSelected, isOnRoute, dimmed);

      const existing = markerMapRef.current.get(id);

      if (existing) {
        existing.stop = stop;
        if (existing.signature !== signature) {
          existing.signature = signature;
          existing.marker.options.tcHasReport = Boolean(statusMeta);
          existing.marker.setIcon(
            createStopMarkerIcon(stop, statusMeta, { isSelected, isOnRoute, dimmed })
          );
          existing.marker.setPopupContent(buildPopupHtml(stop, statusMeta));
          refreshedMarkers.push(existing.marker);
          updatedCount++;

          const oldPulse = pulseMapRef.current.get(id);
          if (oldPulse) {
            pulseLayer.removeLayer(oldPulse);
            pulseMapRef.current.delete(id);
          }
          if (statusMeta || isSelected) {
            const ringColor = statusMeta ? statusMeta.hex : getStopColor(stop);
            const pulseMarker = L.marker([stop.latitude, stop.longitude], {
              icon: createPulseIcon(ringColor, isSelected ? 38 : 30),
              interactive: false,
              keyboard: false,
            }).addTo(pulseLayer);
            pulseMapRef.current.set(id, pulseMarker);
          }
        }
      } else {
        const marker = L.marker([stop.latitude, stop.longitude], {
          icon: createStopMarkerIcon(stop, statusMeta, { isSelected, isOnRoute, dimmed }),
          title: stop.name,
          alt: `${stop.name} (${stop.mode.toUpperCase()})`,
          tcHasReport: Boolean(statusMeta),
        });

        marker.bindPopup(buildPopupHtml(stop, statusMeta), {
          closeButton: true,
          offset: [0, -2],
        });

        marker.on('click', () => {
          const current = markerMapRef.current.get(id)?.stop || stop;
          onSelectStopRef.current?.(current);
        });

        toAdd.push(marker);
        markerMapRef.current.set(id, { marker, stop, signature });

        if (statusMeta || isSelected) {
          const ringColor = statusMeta ? statusMeta.hex : getStopColor(stop);
          const pulseMarker = L.marker([stop.latitude, stop.longitude], {
            icon: createPulseIcon(ringColor, isSelected ? 38 : 30),
            interactive: false,
            keyboard: false,
          }).addTo(pulseLayer);
          pulseMapRef.current.set(id, pulseMarker);
        }
      }

      bounds.push([stop.latitude, stop.longitude]);
    }

    if (toAdd.length > 0) {
      clusterLayer.addLayers(toAdd);
    }

    if (refreshedMarkers.length > 0 && typeof clusterLayer.refreshClusters === 'function') {
      clusterLayer.refreshClusters(refreshedMarkers);
    }

    if (typeof window !== 'undefined') {
      window.__tcMapStats = {
        totalStops: stops.length,
        markersTracked: markerMapRef.current.size,
        lastAddedCount: toAdd.length,
        lastUpdatedCount: updatedCount,
        lastRemovedCount: toRemove.length,
      };
    }

    if (
      bounds.length > 0 &&
      !hasFitInitialRef.current &&
      !skipInitialFit &&
      !selectedStop &&
      !activeRoute
    ) {
      hasFitInitialRef.current = true;
      map.fitBounds(bounds, { ...getDesktopPadding(), maxZoom: 12 });
    }
  }, [
    mapRef,
    clusterLayerRef,
    pulseLayerRef,
    markerMapRef,
    pulseMapRef,
    hasFitInitialRef,
    stops,
    selectedStop,
    activeRoute,
    skipInitialFit,
  ]);
}
