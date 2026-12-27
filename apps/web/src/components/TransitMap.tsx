'use client';
import type { MarkerEntry, StopClusterGroup } from '../types/map';


import type { TransitMapProps } from '../types/components';


import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import MapControls from './map/MapControls';
import {
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  INDONESIA_BOUNDS,
  JABODETABEK_CENTER,
  JABODETABEK_ZOOM,
  createClusterIcon,
  getDesktopPadding,
  prefersReducedMotion,
} from './map/mapIcons';
import { getLegMapCoordinates, useRouteLayer } from './map/useRouteLayer';
import { useStopMarkersLayer } from './map/useStopMarkersLayer';

function readIsDarkDocument() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export default function TransitMap({
  activeRegion,
  stops,
  selectedStop,
  activeRoute,
  sheetSnap = 'half',
  hasSummaryCard = false,
  locatingNearby = false,
  skipInitialFit = false,
  userLocation,
  onSelectStop,
  onReportStop,
  onNearby,
  onOpenSearch,
  onViewportChange,
}: TransitMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const corridorsLayerRef = useRef<L.LayerGroup<unknown> | null>(null);
  const clusterLayerRef = useRef<StopClusterGroup | null>(null);
  const pulseLayerRef = useRef<L.LayerGroup<unknown> | null>(null);
  const routeLayerRef = useRef<L.LayerGroup<unknown> | null>(null);
  const markerMapRef = useRef(new Map<number, MarkerEntry>());
  const pulseMapRef = useRef(new Map<number, L.Marker<unknown>>());
  const userMarkerRef = useRef<L.CircleMarker<unknown> | null>(null);
  const hasFitInitialRef = useRef(false);
  const onViewportChangeRef = useRef(onViewportChange);
  onViewportChangeRef.current = onViewportChange;
  const sheetSnapRef = useRef(sheetSnap);
  sheetSnapRef.current = sheetSnap;
  const hasSummaryCardRef = useRef(hasSummaryCard);
  hasSummaryCardRef.current = hasSummaryCard;
  const lastBboxRef = useRef('');
  const [isDarkMap, setIsDarkMap] = useState(readIsDarkDocument);

  const regionCenterLat = activeRegion?.center?.lat ?? JABODETABEK_CENTER[0];
  const regionCenterLng = activeRegion?.center?.lng ?? JABODETABEK_CENTER[1];
  const regionZoom = activeRegion?.default_zoom ?? JABODETABEK_ZOOM;
  const regionName = activeRegion?.name || 'Indonesia';

  // Keep the keyless OSM layer in sync with the app theme.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const htmlEl = document.documentElement;
    const syncDark = () => {
      const nextDark = htmlEl.classList.contains('dark');
      setIsDarkMap(nextDark);
    };
    syncDark();
    const observer = new MutationObserver(syncDark);
    observer.observe(htmlEl, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Initialize Leaflet map + MarkerClusterGroup once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const markerMap = markerMapRef.current;
    const pulseMap = pulseMapRef.current;

    const map = L.map(containerRef.current, {
      center: [regionCenterLat, regionCenterLng],
      zoom: regionZoom,
      minZoom: 5,
      maxZoom: 18,
      maxBounds: INDONESIA_BOUNDS,
      maxBoundsViscosity: 0.75,
      zoomControl: false,
      preferCanvas: false,
      attributionControl: false,
    });

    L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

    tileLayerRef.current = L.tileLayer(
      OSM_TILE_URL,
      {
        subdomains: 'abc',
        maxZoom: 20,
        attribution: OSM_ATTRIBUTION,
      }
    ).addTo(map);

    corridorsLayerRef.current = L.layerGroup<unknown>().addTo(map);
    pulseLayerRef.current = L.layerGroup<unknown>().addTo(map);
    routeLayerRef.current = L.layerGroup<unknown>().addTo(map);

    clusterLayerRef.current = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 48,
      disableClusteringAtZoom: 15,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      animate: !prefersReducedMotion(),
      iconCreateFunction: createClusterIcon,
    }).addTo(map);

    mapRef.current = map;

    let viewportTimer: ReturnType<typeof setTimeout> | null = null;
    const emitViewport = () => {
      const b = map.getBounds();
      const minLng = Math.max(-180, Math.min(180, b.getWest()));
      const maxLng = Math.max(-180, Math.min(180, b.getEast()));
      const minLat = Math.max(-90, Math.min(90, b.getSouth()));
      const maxLat = Math.max(-90, Math.min(90, b.getNorth()));
      if (minLat >= maxLat || minLng === maxLng) return;
      const bbox = `${minLng.toFixed(4)},${minLat.toFixed(4)},${maxLng.toFixed(4)},${maxLat.toFixed(4)}`;
      if (bbox === lastBboxRef.current) return;
      lastBboxRef.current = bbox;
      onViewportChangeRef.current?.({ bbox, zoom: map.getZoom() });
    };
    const scheduleViewport = () => {
      if (viewportTimer) clearTimeout(viewportTimer);
      viewportTimer = setTimeout(emitViewport, 180);
    };
    map.on('moveend zoomend', scheduleViewport);
    emitViewport();

    return () => {
      if (viewportTimer) clearTimeout(viewportTimer);
      map.off('moveend zoomend', scheduleViewport);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      corridorsLayerRef.current = null;
      clusterLayerRef.current = null;
      pulseLayerRef.current = null;
      routeLayerRef.current = null;
      markerMap.clear();
      pulseMap.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useRouteLayer({ mapRef, routeLayerRef, activeRoute, isDark: isDarkMap });

  useEffect(() => {
    const map = mapRef.current;
    const legs = activeRoute?.legs;
    if (!map || !Array.isArray(legs) || legs.length === 0) return;
    const coords = legs.flatMap(getLegMapCoordinates);
    if (coords.length === 0) return;
    hasFitInitialRef.current = true;
    map.fitBounds(coords, {
      ...getDesktopPadding(sheetSnapRef.current, hasSummaryCardRef.current),
      maxZoom: 14,
    });
  }, [activeRoute]);

  useStopMarkersLayer({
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
    isDark: isDarkMap,
    skipInitialFit,
    onSelectStop,
  });

  // Smooth flyTo when user selects a stop from the drawer
  useEffect(() => {
    const map = mapRef.current;
    const clusterLayer = clusterLayerRef.current;
    if (!map || !selectedStop) return;

    const targetZoom = Math.max(map.getZoom(), 15);
    const entry = markerMapRef.current.get(Number(selectedStop.id));

    if (entry && clusterLayer && typeof clusterLayer.zoomToShowLayer === 'function') {
      clusterLayer.zoomToShowLayer(entry.marker, () => {
        entry.marker.openPopup();
      });
    } else if (prefersReducedMotion()) {
      map.setView([selectedStop.latitude, selectedStop.longitude], targetZoom, { animate: false });
    } else {
      map.flyTo([selectedStop.latitude, selectedStop.longitude], targetZoom, { duration: 0.5 });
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
      userMarkerRef.current = L.circleMarker<unknown>([userLocation.lat, userLocation.lng], {
        radius: 7,
        color: isDarkMap ? '#0B1116' : '#FFFFFF',
        weight: 3,
        fillColor: isDarkMap ? '#E6F0F5' : '#0F2937',
        fillOpacity: 1,
        className: 'tc-dot-shadow',
      })
        .bindTooltip('Lokasi Anda', { direction: 'top' })
        .addTo(map);
    }
  }, [userLocation, isDarkMap]);

  // Delegated click handler for "+ Laporkan kondisi" button inside Leaflet popups
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onReportStop) return;
    const handleClick = (e: MouseEvent) => {
      const btn = e.target instanceof Element ? e.target.closest('[data-report-stop-id]') : null;
      if (!btn) return;
      const stopId = Number(btn.getAttribute('data-report-stop-id'));
      const found = markerMapRef.current.get(stopId)?.stop;
      if (found) {
        mapRef.current?.closePopup();
        onReportStop(found);
      }
    };
    el.addEventListener('click', handleClick);
    return () => el.removeEventListener('click', handleClick);
  }, [onReportStop]);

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
      const coords = activeRoute.legs.flatMap(getLegMapCoordinates);
      if (coords.length > 0) {
        map.fitBounds(coords, {
          ...getDesktopPadding(sheetSnapRef.current, hasSummaryCardRef.current),
          maxZoom: 14,
        });
        return;
      }
    }
    if (prefersReducedMotion()) {
      map.setView([regionCenterLat, regionCenterLng], regionZoom, { animate: false });
    } else {
      map.flyTo([regionCenterLat, regionCenterLng], regionZoom, { duration: 0.55 });
    }
  }, [activeRoute, regionCenterLat, regionCenterLng, regionZoom]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={`Peta jaringan transportasi umum ${regionName}`}
      />
      <MapControls
        sheetSnap={sheetSnap}
        hasActiveRoute={Boolean(activeRoute?.legs?.length)}
        locatingNearby={locatingNearby}
        onOpenSearch={onOpenSearch}
        onNearby={onNearby}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onRecenter={handleRecenter}
      />
    </div>
  );
}
