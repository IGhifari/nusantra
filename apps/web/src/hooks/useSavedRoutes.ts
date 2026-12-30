'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isSavedRoute } from '../lib/contracts';
import { readLocal, writeLocal } from '../lib/storage';
import type { EntityId, SavedRoute, SavedRouteInput } from '../types/transit';

export function buildRoutePairKey(fromId: EntityId, toId: EntityId) {
  return String(fromId) + '->' + String(toId);
}

const MAX_COLLECTION_LENGTH = 65_536;

// null is a missing key. undefined means the collection is unsafe to replace.
export function decodeJourneys(raw: string | null | undefined, limit: number) {
  if (raw === null) return [];
  if (!raw || raw.length > MAX_COLLECTION_LENGTH) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!Array.isArray(parsed)) return undefined;
  const entries: SavedRoute[] = [];
  for (const item of parsed) {
    if (isSavedRoute(item) && !entries.some(entry => entry.key === item.key)) entries.push(item);
    if (entries.length === limit) break;
  }
  return entries;
}

export function encodeJourneys(items: SavedRoute[]) {
  if (!items.length) return null;
  const raw = JSON.stringify(items);
  return raw.length <= MAX_COLLECTION_LENGTH ? raw : undefined;
}

function useJourneys(key: string, limit: number) {
  const [items, setItems] = useState<SavedRoute[]>([]);
  const [temporary, setTemporary] = useState(false);
  const persisted = useRef<string | null | undefined>(undefined);
  const current = useRef<SavedRoute[]>([]);

  useEffect(() => {
    const sync = (event?: StorageEvent) => {
      if (event && event.key !== null && event.key !== key) return;
      const raw = readLocal(key);
      const decoded = decodeJourneys(raw, limit);
      persisted.current = decoded ? raw : undefined;
      current.current = decoded ?? [];
      setItems(current.current);
      setTemporary(!decoded);
    };
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key, limit]);

  const update = useCallback((next: SavedRoute[], clear = false) => {
    current.current = next;
    setItems(next);
    // Never replace an unreadable or newer collection with a partial runtime view.
    const raw = encodeJourneys(next);
    const unchanged = persisted.current !== undefined && readLocal(key) === persisted.current;
    if (raw === undefined || (!clear && !unchanged) || !writeLocal(key, raw)) {
      setTemporary(true);
      return;
    }
    persisted.current = raw;
    setTemporary(false);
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
  const { save: saveHistory, update: updateHistory } = history;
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
    clearHistory: useCallback(() => updateHistory([], true), [updateHistory]),
  };
}
