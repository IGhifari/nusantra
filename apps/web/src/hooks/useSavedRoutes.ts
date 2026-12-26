'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isSavedRoute } from '../lib/contracts';
import { readJson, writeLocal } from '../lib/storage';
import type { EntityId, SavedRoute, SavedRouteInput } from '../types/transit';

export function buildRoutePairKey(fromId: EntityId, toId: EntityId) {
  return String(fromId) + '->' + String(toId);
}

function readJourneys(key: string, limit: number) {
  const raw = readJson(key, 65536);
  const entries: SavedRoute[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isSavedRoute(item) && !entries.some(entry => entry.key === item.key)) entries.push(item);
      if (entries.length === limit) break;
    }
  }
  return entries;
}

function useJourneys(key: string, limit: number) {
  const [items, setItems] = useState<SavedRoute[]>([]);
  const [temporary, setTemporary] = useState(false);
  const current = useRef<SavedRoute[]>([]);

  useEffect(() => {
    const sync = (event?: StorageEvent) => {
      if (event && event.key !== null && event.key !== key) return;
      current.current = readJourneys(key, limit);
      setItems(current.current);
      setTemporary(false);
    };
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key, limit]);

  const update = useCallback((next: SavedRoute[]) => {
    current.current = next;
    setItems(next);
    setTemporary(!writeLocal(key, next.length ? JSON.stringify(next) : null));
  }, [key]);

  const remove = useCallback((id: string) => {
    update(current.current.filter(item => item.key !== id));
  }, [update]);

  const save = useCallback((entry: SavedRouteInput, toggle: boolean) => {
    const fromId = String(entry.fromId);
    const toId = String(entry.toId);
    const id = buildRoutePairKey(fromId, toId);
    const rest = current.current.filter(item => item.key !== id);
    if (toggle && rest.length !== current.current.length) {
      update(rest);
      return;
    }
    const now = new Date().toISOString();
    const item = { ...entry, fromId, toId, key: id, ...(toggle ? { savedAt: now } : { searchedAt: now }) };
    if (isSavedRoute(item)) update([item, ...rest].slice(0, limit));
  }, [limit, update]);

  return { items, save, remove, update, temporary };
}

export function useSavedRoutes() {
  const favorites = useJourneys('tc_route_favorites_v1', 10);
  const history = useJourneys('tc_route_history_v1', 6);
  const { save: saveFavorite } = favorites;
  const { save: saveHistory } = history;
  return {
    favorites: favorites.items,
    history: history.items,
    temporary: favorites.temporary || history.temporary,
    isFavorite: (from: EntityId, to: EntityId) =>
      favorites.items.some(item => item.key === buildRoutePairKey(from, to)),
    toggleFavorite: useCallback((entry: SavedRouteInput) => saveFavorite(entry, true), [saveFavorite]),
    recordHistory: useCallback((entry: SavedRouteInput) => saveHistory(entry, false), [saveHistory]),
    removeFavorite: favorites.remove,
    removeHistoryItem: history.remove,
    clearHistory: () => history.update([]),
  };
}
