'use client';
import { isSavedRoute } from '../lib/contracts';


import type { EntityId, SavedRoute, SavedRouteInput } from '../types/transit';

import { useCallback, useEffect, useState } from 'react';

const FAVORITES_KEY = 'tc_route_favorites_v1';
const HISTORY_KEY = 'tc_route_history_v1';
const MAX_FAVORITES = 10;
const MAX_HISTORY = 6;

function safeReadArray(key: string): SavedRoute[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSavedRoute) : [];
  } catch {
    return [];
  }
}

function safeWriteArray(key: string, list: SavedRoute[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore quota/privacy storage errors
  }
}

export function buildRoutePairKey(fromId: EntityId, toId: EntityId) {
  return `${String(fromId)}->${String(toId)}`;
}

export function useSavedRoutes() {
  const [favorites, setFavorites] = useState<SavedRoute[]>([]);
  const [history, setHistory] = useState<SavedRoute[]>([]);

  useEffect(() => {
    setFavorites(safeReadArray(FAVORITES_KEY));
    setHistory(safeReadArray(HISTORY_KEY));
  }, []);

  const isFavorite = useCallback(
    (fromId: EntityId, toId: EntityId) => {
      if (!fromId || !toId) return false;
      const key = buildRoutePairKey(fromId, toId);
      return favorites.some((f) => f.key === key);
    },
    [favorites]
  );

  const toggleFavorite = useCallback((entry: SavedRouteInput) => {
    if (!entry?.fromId || !entry?.toId) return false;
    const key = buildRoutePairKey(entry.fromId, entry.toId);
    let added = false;

    setFavorites((prev) => {
      const exists = prev.some((f) => f.key === key);
      const next = exists
        ? prev.filter((f) => f.key !== key)
        : [
            {
              key,
              regionCode: entry.regionCode || 'jabodetabek',
              fromId: String(entry.fromId),
              fromName: entry.fromName || '',
              fromMode: entry.fromMode || '',
              toId: String(entry.toId),
              toName: entry.toName || '',
              toMode: entry.toMode || '',
              modes: Array.isArray(entry.modes) ? entry.modes : null,
              sort: entry.sort || 'fastest',
              savedAt: new Date().toISOString(),
            },
            ...prev,
          ].slice(0, MAX_FAVORITES);
      added = !exists;
      safeWriteArray(FAVORITES_KEY, next);
      return next;
    });

    return added;
  }, []);

  const removeFavorite = useCallback((key: string) => {
    setFavorites((prev) => {
      const next = prev.filter((f) => f.key !== key);
      safeWriteArray(FAVORITES_KEY, next);
      return next;
    });
  }, []);

  const recordHistory = useCallback((entry: SavedRouteInput) => {
    if (!entry?.fromId || !entry?.toId) return;
    const key = buildRoutePairKey(entry.fromId, entry.toId);
    setHistory((prev) => {
      const filtered = prev.filter((h) => h.key !== key);
      const next = [
        {
          key,
          regionCode: entry.regionCode || 'jabodetabek',
          fromId: String(entry.fromId),
          fromName: entry.fromName || '',
          fromMode: entry.fromMode || '',
          toId: String(entry.toId),
          toName: entry.toName || '',
          toMode: entry.toMode || '',
          modes: Array.isArray(entry.modes) ? entry.modes : null,
          sort: entry.sort || 'fastest',
          estMinutes: entry.estMinutes ?? null,
          estFareIdr: entry.estFareIdr ?? null,
          searchedAt: new Date().toISOString(),
        },
        ...filtered,
      ].slice(0, MAX_HISTORY);
      safeWriteArray(HISTORY_KEY, next);
      return next;
    });
  }, []);

  const removeHistoryItem = useCallback((key: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.key !== key);
      safeWriteArray(HISTORY_KEY, next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    safeWriteArray(HISTORY_KEY, []);
  }, []);

  return {
    favorites,
    history,
    isFavorite,
    toggleFavorite,
    removeFavorite,
    recordHistory,
    removeHistoryItem,
    clearHistory,
  };
}
