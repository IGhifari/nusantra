'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import MapControls from './map/MapControls';
import {
  CARTO_ATTRIBUTION,
  CARTO_DARK_TILE_URL,
  CARTO_LIGHT_TILE_URL,
  INDONESIA_BOUNDS,
  JABODETABEK_CENTER,
  JABODETABEK_ZOOM,
  createClusterIcon,
  getDesktopPadding,
  prefersReducedMotion,
} from './map/mapIcons';
import { useRouteLayer } from './map/useRouteLayer';
import { useStopMarkersLayer } from './map/useStopMarkersLayer';

function readIsDarkDocument() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export default function TransitMap({
  activeRegion,
  stops,
  selectedStop,
  activeRoute,
  userLocation,
  onSelectStop,
  onReportStop,
  onNearby,
  onOpenSearch,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const corridorsLayerRef = useRef(null);
  const clusterLayerRef = useRef(null);
  const pulseLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerMapRef = useRef(new Map());
  const pulseMapRef = useRef(new Map());
  const userMarkerRef = useRef(null);
  const hasFitInitialRef = useRef(false);
  const lastViewportKeyRef = useRef(null);
  const [isDarkMap, setIsDarkMap] = useState(readIsDarkDocument);

  const regionCenterLat = activeRegion?.center?.lat ?? JABODETABEK_CENTER[0];
  const regionCenterLng = activeRegion?.center?.lng ?? JABODETABEK_CENTER[1];
  const regionZoom = activeRegion?.default_zoom ?? JABODETABEK_ZOOM;
  const regionCode = activeRegion?.code || 'jabodetabek';
  const regionName = activeRegion?.name || 'Jabodetabek – Jawa Barat';
  const viewportKey = `${regionCode}:${regionCenterLat}:${regionCenterLng}:${regionZoom}`;

  // Sync CartoDB muted light_all / dark_all tiles whenever html.dark class toggles
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const htmlEl = document.documentElement;
    const syncDark = () => {
      const nextDark = htmlEl.classList.contains('dark');
      setIsDarkMap(nextDark);
      if (tileLayerRef.current) {
        tileLayerRef.current.setUrl(nextDark ? CARTO_DARK_TILE_URL : CARTO_LIGHT_TILE_URL);
      }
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
    const initialDark = readIsDarkDocument();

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
      initialDark ? CARTO_DARK_TILE_URL : CARTO_LIGHT_TILE_URL,
      {
        subdomains: 'abcd',
        maxZoom: 20,
        attribution: CARTO_ATTRIBUTION,
      }
    ).addTo(map);

    corridorsLayerRef.current = L.layerGroup().addTo(map);
    pulseLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);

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
    lastViewportKeyRef.current = viewportKey;

    return () => {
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

  // Fly map to newly selected network center & default zoom
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !regionCode) return;
    if (lastViewportKeyRef.current === viewportKey) return;
    lastViewportKeyRef.current = viewportKey;
    if (activeRoute) return;
    hasFitInitialRef.current = true;
    map.closePopup();
    if (prefersReducedMotion()) {
      map.setView([regionCenterLat, regionCenterLng], regionZoom, { animate: false });
    } else {
      map.flyTo([regionCenterLat, regionCenterLng], regionZoom, { duration: 0.6 });
    }
  }, [viewportKey, regionCode, regionCenterLat, regionCenterLng, regionZoom, activeRoute]);

  useRouteLayer({ mapRef, routeLayerRef, activeRoute, isDark: isDarkMap });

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
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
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
    const handleClick = (e) => {
      const btn = e.target?.closest?.('[data-report-stop-id]');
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
      const coords = activeRoute.legs.flatMap((l) =>
        (l.stops || []).map((s) => [s.latitude, s.longitude])
      );
      if (coords.length > 0) {
        map.fitBounds(coords, { ...getDesktopPadding(), maxZoom: 14 });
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
        onOpenSearch={onOpenSearch}
        onNearby={onNearby}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onRecenter={handleRecenter}
      />
    </div>
  );
}
