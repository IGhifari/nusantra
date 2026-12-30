'use client';
import { readJson, isShapesResponse } from '../../lib/contracts';

import { lookup } from '@transit/shared';


import type { Stop, RouteShape } from '../../types/transit';
import type { StopMarkersOptions } from '../../types/map';

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { getStatusMeta } from '../../lib/statusStyles';
import { API_URL, MODE_COLORS, getModeAccent, getStopColor } from '../../lib/transitMeta';
import {
  buildPopupHtml,
  createPulseIcon,
  createStopMarkerIcon,
  getDesktopPadding,
} from './mapIcons';
import { buildActiveRouteStopRoles, type RouteStopRole } from '../../lib/mapPresentation';
import { buildBackgroundCorridors, buildCorridorMembershipKey } from './backgroundCorridors';

function getStopSignature(
  stop: Stop,
  statusMeta: ReturnType<typeof getStatusMeta>,
  isSelected: boolean,
  routeRole: RouteStopRole,
  dimmed: boolean,
) {
  const statusPart = statusMeta
    ? `${stop.live_status?.severity || ''}:${stop.live_status?.report_count || 0}`
    : 'none';
  return `${statusPart}|${isSelected ? 1 : 0}|${routeRole ?? 'none'}|${dimmed ? 1 : 0}|${stop.distance_m ?? ''}`;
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
  isDark = false,
  skipInitialFit = false,
  onSelectStop,
}: StopMarkersOptions) {
  const [routeShapes, setRouteShapes] = useState<RouteShape[]>([]);
  const onSelectStopRef = useRef(onSelectStop);
  useEffect(() => {
    onSelectStopRef.current = onSelectStop;
  }, [onSelectStop]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/routes/shapes`, { signal: controller.signal })
      .then((response) => response.ok ? readJson(response, isShapesResponse) : null)
      .then((body) => { if (body?.shapes) setRouteShapes(body.shapes); })
      .catch(() => { /* Markers remain usable when shapes are unavailable. */ });
    return () => controller.abort();
  }, []);

  // Stable key for corridor membership (active-route state + sorted unique available modes)
  // so viewport stop IDs, ordering, and WebSocket status updates never redraw polylines.
  const hasActiveRoute = Boolean(activeRoute?.legs?.length);
  const corridorKey = useMemo(
    () => buildCorridorMembershipKey(stops, hasActiveRoute),
    [stops, hasActiveRoute],
  );

  // Only verified OSM shapes appear in the background. No stop-to-stop lines.
  useEffect(() => {
    const corridorLayer = corridorsLayerRef.current;
    if (!corridorLayer) return;

    corridorLayer.clearLayers();

    const shapes = buildBackgroundCorridors(stops, routeShapes);
    for (const shape of shapes) {
      L.polyline(shape.runs, {
        color: getModeAccent(shape.mode) || shape.color_hex || lookup(MODE_COLORS, shape.mode) || MODE_COLORS.krl,
        weight: hasActiveRoute ? 1.5 : 2,
        opacity: hasActiveRoute ? (isDark ? 0.16 : 0.13) : (isDark ? 0.38 : 0.31),
        className: `tc-route-shape-corridor tc-route-shape-corridor-${shape.route_code.toLowerCase()} tc-route-shape-route-${shape.route_id} tc-route-shape-direction-${shape.direction_id}`,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(corridorLayer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corridorKey, routeShapes, isDark]);

  // Incremental diffing sync: WebSocket reports mutate ONLY the single affected marker
  useEffect(() => {
    const map = mapRef.current;
    const clusterLayer = clusterLayerRef.current;
    const pulseLayer = pulseLayerRef.current;
    if (!map || !clusterLayer || !pulseLayer) return;

    const routeRoles = buildActiveRouteStopRoles(activeRoute);
    const hasActiveRoute = routeRoles.size > 0;
    const incomingIds = new Set(stops.map((s) => Number(s.id)));

    // 1. Remove markers no longer present in filtered stops
    const toRemove: L.Marker<unknown>[] = [];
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
    const toAdd: L.Marker<unknown>[] = [];
    const refreshedMarkers: L.Marker<unknown>[] = [];
    let updatedCount = 0;
    const bounds: L.LatLngTuple[] = [];

    for (const stop of stops) {
      const id = Number(stop.id);
      const statusMeta = getStatusMeta(stop.live_status);
      const isSelected = Boolean(selectedStop && Number(selectedStop.id) === id);
      const routeRole = routeRoles.get(id) ?? null;
      const isOnRoute = routeRole !== null;
      const isNearby = typeof stop.distance_m === 'number';
      const dimmed = hasActiveRoute && !isOnRoute && !isSelected && !statusMeta;
      const signature = getStopSignature(stop, statusMeta, isSelected, routeRole, dimmed);

      const existing = markerMapRef.current.get(id);

      if (existing) {
        existing.stop = stop;
        if (existing.signature !== signature) {
          existing.signature = signature;
          existing.marker.options.tcHasReport = Boolean(statusMeta);
          existing.marker.setIcon(
            createStopMarkerIcon(stop, statusMeta, { isSelected, isOnRoute, routeRole, isNearby, dimmed })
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
            const pulseMarker = L.marker<unknown>([stop.latitude, stop.longitude], {
              icon: createPulseIcon(ringColor, isSelected ? 38 : 30),
              interactive: false,
              keyboard: false,
            }).addTo(pulseLayer);
            pulseMapRef.current.set(id, pulseMarker);
          }
        }
      } else {
        const marker = L.marker<unknown>([stop.latitude, stop.longitude], {
          icon: createStopMarkerIcon(stop, statusMeta, { isSelected, isOnRoute, routeRole, isNearby, dimmed }),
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
          const pulseMarker = L.marker<unknown>([stop.latitude, stop.longitude], {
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
