import type { RefObject } from 'react';
import type { LayerGroup, Map as LeafletMap, Marker, FeatureGroup } from 'leaflet';
import type { PlannedRoute, Stop } from './transit';

/** The small markercluster surface used by our map, without changing the plugin. */
export interface StopClusterGroup extends FeatureGroup<unknown> {
  addLayers(layers: Marker<unknown>[]): this;
  removeLayers(layers: Marker<unknown>[]): this;
  refreshClusters(markers: Marker<unknown>[]): this;
  zoomToShowLayer(marker: Marker<unknown>, callback?: () => void): void;
}
export interface StopCluster {
  getChildCount(): number;
  getAllChildMarkers(): Marker<unknown>[];
}
export interface MarkerEntry { marker: Marker<unknown>; stop: Stop; signature: string }
export interface RouteLayerOptions {
  mapRef: RefObject<LeafletMap | null>;
  routeLayerRef: RefObject<LayerGroup<unknown> | null>;
  activeRoute?: PlannedRoute | null;
  isDark?: boolean;
}
export interface StopMarkersOptions {
  mapRef: RefObject<LeafletMap | null>;
  corridorsLayerRef: RefObject<LayerGroup<unknown> | null>;
  clusterLayerRef: RefObject<StopClusterGroup | null>;
  pulseLayerRef: RefObject<LayerGroup<unknown> | null>;
  markerMapRef: RefObject<Map<number, MarkerEntry>>;
  pulseMapRef: RefObject<Map<number, Marker<unknown>>>;
  hasFitInitialRef: RefObject<boolean>;
  stops: Stop[];
  selectedStop?: Stop | null;
  activeRoute?: PlannedRoute | null;
  isDark?: boolean;
  skipInitialFit?: boolean;
  onSelectStop?: (stop: Stop) => void;
}
declare module 'leaflet' {
  interface MarkerOptions { tcHasReport?: boolean }
  function markerClusterGroup(options: {
    chunkedLoading?: boolean;
    maxClusterRadius?: number;
    disableClusteringAtZoom?: number;
    spiderfyOnMaxZoom?: boolean;
    showCoverageOnHover?: boolean;
    animate?: boolean;
    iconCreateFunction?: (cluster: StopCluster) => import('leaflet').DivIcon;
  }): StopClusterGroup;
}
declare global {
  interface Window {
    __tcMapStats?: {
      totalStops: number;
      markersTracked: number;
      lastAddedCount: number;
      lastUpdatedCount: number;
      lastRemovedCount: number;
    };
  }
}
