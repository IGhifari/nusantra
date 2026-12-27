'use client';
import { isRailMode, lookup } from '@transit/shared';


import type { RouteLayerOptions } from '../../types/map';
import type { RideLeg, RouteLeg, LegStop } from '../../types/transit';

import { useEffect } from 'react';
import L from 'leaflet';
import { getModeAccent, MODE_COLORS } from '../../lib/transitMeta';
import { createHubIcon, createPinIcon, createStartIcon, getDesktopPadding } from './mapIcons';
import { formatSafeEndpointLabel } from './mapHtmlSafety';

function getLegStrokeColor(leg: RideLeg) {
  const isRailLeg = isRailMode(leg.mode);

  if (isRailLeg) {
    return { isRailLeg, color: leg.color_hex || lookup(MODE_COLORS, leg.mode) || MODE_COLORS.krl };
  }
  return { isRailLeg, color: getModeAccent(leg.mode) || MODE_COLORS.transjakarta };
}

function formatEndpointLabel(stop: LegStop | null | undefined) {
  return formatSafeEndpointLabel(stop);
}

export function getLegMapCoordinates(leg: RouteLeg): L.LatLngTuple[] {
  const shape = leg.geometry?.type === 'LineString' && Array.isArray(leg.geometry.coordinates)
    ? leg.geometry.coordinates : null;
  if (shape && shape.length >= 2 && shape.every((point) => Array.isArray(point) &&
      point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]))) {
    return shape.map<L.LatLngTuple>(([longitude, latitude]) => [latitude, longitude]);
  }
  return (leg.stops || []).map((stop) => [stop.latitude, stop.longitude]);
}

export function useRouteLayer({ mapRef, routeLayerRef, activeRoute, isDark = false }: RouteLayerOptions) {
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!activeRoute?.legs?.length) return;

    const casingColor = isDark ? '#0B1116' : '#FFFFFF';
    const walkStrokeColor = isDark ? '#94A3B8' : '#0F2937';
    const routeBounds: L.LatLngTuple[] = [];

    for (let i = 0; i < activeRoute.legs.length; i++) {
      const leg = activeRoute.legs[i];
      const coords = getLegMapCoordinates(leg);
      if (coords.length < 2) continue;

      const isWalk = leg.type === 'transfer';

      if (isWalk) {
        // Outer casing for walking segment
        L.polyline(coords, {
          color: casingColor,
          weight: 6.5,
          opacity: 0.92,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        // Dashed walking wayfinding line
        L.polyline(coords, {
          color: walkStrokeColor,
          weight: 2.6,
          opacity: 0.95,
          dashArray: '4 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);
      } else {
        const { isRailLeg, color: strokeColor } = getLegStrokeColor(leg);

        // High-contrast outer casing (#FFFFFF light / #0B1116 dark)
        L.polyline(coords, {
          color: casingColor,
          weight: isRailLeg ? 9.5 : 8.5,
          opacity: 0.96,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        // Mode-colored inner wayfinding polyline
        L.polyline(coords, {
          color: strokeColor,
          weight: isRailLeg ? 5.2 : 4.5,
          opacity: 1,
          className: leg.geometry_source ? 'tc-route-shape-leg' : undefined,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        for (const st of leg.stops.slice(1, -1)) {
          L.circleMarker([st.latitude, st.longitude], {
            radius: 3.6,
            color: strokeColor,
            weight: 2,
            fillColor: casingColor,
            fillOpacity: 1,
            interactive: false,
          }).addTo(layer);
        }
      }

      if (i > 0 && leg.from_stop) {
        const transferAccent = leg.type === 'transfer' ? walkStrokeColor : getLegStrokeColor(leg).color;
        L.marker<unknown>([leg.from_stop.latitude, leg.from_stop.longitude], {
          icon: createHubIcon(transferAccent),
          interactive: false,
          keyboard: false,
        }).addTo(layer);
      }

      routeBounds.push(...coords);
    }

    const firstLeg = activeRoute.legs[0];
    const lastLeg = activeRoute.legs[activeRoute.legs.length - 1];

    if (firstLeg?.from_stop) {
      const firstColor =
        firstLeg.type === 'transfer' ? walkStrokeColor : getLegStrokeColor(firstLeg).color;
      const { latitude, longitude } = firstLeg.from_stop;
      L.marker<unknown>([latitude, longitude], {
        icon: createStartIcon(firstColor),
        interactive: false,
        keyboard: false,
      })
        .bindTooltip(formatEndpointLabel(firstLeg.from_stop), {
          permanent: true,
          direction: 'right',
          offset: [13, 0],
          className: 'tc-pin-label',
        })
        .addTo(layer);
    }

    if (lastLeg?.to_stop) {
      const lastColor =
        lastLeg.type === 'transfer' ? walkStrokeColor : getLegStrokeColor(lastLeg).color;
      const { latitude, longitude } = lastLeg.to_stop;
      L.marker<unknown>([latitude, longitude], {
        icon: createPinIcon(lastColor),
        interactive: false,
        keyboard: false,
      })
        .bindTooltip(formatEndpointLabel(lastLeg.to_stop), {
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

    // Keep permanent labels inside the map and clear of the mobile control rail.
    function positionLabels() {
      if (!map) return;
      const container = map.getContainer();
      const bounds = container.getBoundingClientRect();
      const mobile = window.matchMedia('(max-width: 1023px)').matches;
      const right = bounds.right - 68;
      for (const label of container.querySelectorAll<HTMLElement>('.tc-pin-label')) {
        label.style.translate = '';
        if (!mobile) continue;
        const rect = label.getBoundingClientRect();
        if (rect.left > bounds.right || rect.right < bounds.left) continue;
        const shift = Math.max(bounds.left + 8 - rect.left, Math.min(0, right - rect.right));
        label.style.translate = shift + 'px';
      }
    }
    positionLabels();
    map.on('moveend resize', positionLabels);
    return () => { map.off('moveend resize', positionLabels); };
  }, [mapRef, routeLayerRef, activeRoute, isDark]);
}
