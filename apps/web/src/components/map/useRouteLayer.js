'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import { MODE_COLORS } from '../../lib/transitMeta';
import { createHubIcon, createPinIcon, getDesktopPadding } from './mapIcons';

export function useRouteLayer({ mapRef, routeLayerRef, activeRoute }) {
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
        L.polyline(coords, {
          color: '#ffffff',
          weight: 6,
          opacity: 0.85,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        L.polyline(coords, {
          color: '#18181b',
          weight: 2.5,
          opacity: 0.95,
          dashArray: '3 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);
      } else {
        const isRailLeg =
          leg.mode === 'krl' ||
          leg.mode === 'mrt' ||
          leg.mode === 'lrt' ||
          leg.mode === 'ka_lokal' ||
          leg.mode === 'whoosh' ||
          leg.mode === 'krl_diy' ||
          leg.mode === 'ka_yia';
        const strokeColor = isRailLeg
          ? leg.color_hex || MODE_COLORS[leg.mode] || MODE_COLORS.krl
          : leg.mode === 'bus_bodetabek'
            ? MODE_COLORS.bus_bodetabek
            : leg.mode === 'mjt'
              ? MODE_COLORS.mjt
              : leg.mode === 'trans_cirebon'
                ? MODE_COLORS.trans_cirebon
                : leg.mode === 'damri'
                  ? MODE_COLORS.damri
                  : leg.mode === 'trans_jogja'
                    ? MODE_COLORS.trans_jogja
                    : MODE_COLORS.transjakarta;

        L.polyline(coords, {
          color: '#ffffff',
          weight: 7.5,
          opacity: 0.92,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        L.polyline(coords, {
          color: strokeColor,
          weight: isRailLeg ? 4 : 3.4,
          opacity: 0.98,
          dashArray: !isRailLeg && i > 0 ? '4 6' : undefined,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        for (const st of leg.stops.slice(1, -1)) {
          L.circleMarker([st.latitude, st.longitude], {
            radius: 3.4,
            color: strokeColor,
            weight: 1.8,
            fillColor: '#ffffff',
            fillOpacity: 1,
            interactive: false,
          }).addTo(layer);
        }
      }

      if (i > 0 && leg.from_stop) {
        L.marker([leg.from_stop.latitude, leg.from_stop.longitude], {
          icon: createHubIcon(),
          interactive: false,
          keyboard: false,
        }).addTo(layer);
      }

      routeBounds.push(...coords);
    }

    const firstLeg = activeRoute.legs[0];
    const lastLeg = activeRoute.legs[activeRoute.legs.length - 1];

    if (firstLeg?.from_stop) {
      const { latitude, longitude, name } = firstLeg.from_stop;
      L.marker([latitude, longitude], {
        icon: createHubIcon(),
        interactive: false,
        keyboard: false,
      })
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
      L.marker([latitude, longitude], {
        icon: createPinIcon(),
        interactive: false,
        keyboard: false,
      })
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
  }, [mapRef, routeLayerRef, activeRoute]);
}
