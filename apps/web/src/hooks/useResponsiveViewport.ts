'use client';

import { useSyncExternalStore } from 'react';

export const MOBILE_BREAKPOINT_QUERY = '(max-width: 1023px)';

export function getMediaQuerySnapshot(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
}

export function subscribeMediaQuery(query: string, onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia(query);
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }
  mql.addListener(onChange);
  return () => mql.removeListener(onChange);
}

const subscribeMobile = (onChange: () => void) =>
  subscribeMediaQuery(MOBILE_BREAKPOINT_QUERY, onChange);

const getMobileSnapshot = () => getMediaQuerySnapshot(MOBILE_BREAKPOINT_QUERY);

const getServerSnapshot = () => false;

export function useIsMobileViewport(): boolean {
  return useSyncExternalStore(subscribeMobile, getMobileSnapshot, getServerSnapshot);
}
