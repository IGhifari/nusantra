'use client';

import { readLocal, writeLocal } from '../lib/storage';
import { isOneOf } from '@transit/shared';

import { useSyncExternalStore } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeSnapshot {
  readonly mode: ThemeMode;
  readonly resolvedTheme: ResolvedTheme;
}

const STORAGE_KEY = 'tc_theme';
const MODES = ['system', 'light', 'dark'] as const;
const SERVER_SNAPSHOT: ThemeSnapshot = Object.freeze({
  mode: 'system',
  resolvedTheme: 'light',
});

function resolveDark(mode: ThemeMode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDom(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const isDark = resolveDark(mode);
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.dataset.themeMode = mode;
}

export function createThemeStore() {
  let snapshot: ThemeSnapshot = SERVER_SNAPSHOT;
  let initialized = false;
  const listeners = new Set<() => void>();
  let detachEnvListeners: (() => void) | null = null;

  const notify = () => {
    for (const listener of Array.from(listeners)) {
      listener();
    }
  };

  const commitMode = (nextMode: ThemeMode) => {
    const nextResolved: ResolvedTheme = resolveDark(nextMode) ? 'dark' : 'light';
    if (snapshot.mode === nextMode && snapshot.resolvedTheme === nextResolved) {
      return;
    }
    snapshot = Object.freeze({ mode: nextMode, resolvedTheme: nextResolved });
    notify();
  };

  const syncFromStorage = (raw?: string | null) => {
    const saved = raw === undefined ? readLocal(STORAGE_KEY) : raw;
    const nextMode: ThemeMode = isOneOf(saved, MODES) ? saved : 'system';
    initialized = true;
    applyThemeToDom(nextMode);
    commitMode(nextMode);
  };

  const attachEnvListeners = () => {
    if (typeof window === 'undefined' || detachEnvListeners) return;
    const win = window;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== STORAGE_KEY) return;
      const raw = event.key === STORAGE_KEY ? event.newValue : readLocal(STORAGE_KEY);
      syncFromStorage(raw);
    };
    const mq =
      typeof win.matchMedia === 'function'
        ? win.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const onMediaChange = () => {
      if (snapshot.mode !== 'system') return;
      applyThemeToDom('system');
      commitMode('system');
    };
    win.addEventListener('storage', onStorage);
    mq?.addEventListener('change', onMediaChange);
    detachEnvListeners = () => {
      win.removeEventListener('storage', onStorage);
      mq?.removeEventListener('change', onMediaChange);
      detachEnvListeners = null;
    };
  };

  const getServerSnapshot = (): ThemeSnapshot => SERVER_SNAPSHOT;

  const getSnapshot = (): ThemeSnapshot => {
    if (!initialized && typeof window !== 'undefined') {
      const saved = readLocal(STORAGE_KEY);
      const nextMode: ThemeMode = isOneOf(saved, MODES) ? saved : 'system';
      const nextResolved: ResolvedTheme = resolveDark(nextMode) ? 'dark' : 'light';
      initialized = true;
      snapshot = Object.freeze({ mode: nextMode, resolvedTheme: nextResolved });
    }
    return snapshot;
  };

  const subscribe = (listener: () => void) => {
    const wasEmpty = listeners.size === 0;
    listeners.add(listener);
    if (wasEmpty) {
      if (!initialized) {
        syncFromStorage();
      } else {
        applyThemeToDom(snapshot.mode);
        commitMode(snapshot.mode);
      }
      attachEnvListeners();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && detachEnvListeners) {
        detachEnvListeners();
      }
    };
  };

  const setThemeMode = (nextMode: string) => {
    const safeMode: ThemeMode = isOneOf(nextMode, MODES) ? nextMode : 'system';
    initialized = true;
    writeLocal(STORAGE_KEY, safeMode);
    applyThemeToDom(safeMode);
    commitMode(safeMode);
  };

  const cycleTheme = () => {
    const current = getSnapshot().mode;
    const idx = MODES.indexOf(current);
    const next = MODES[(idx + 1) % MODES.length];
    setThemeMode(next);
  };

  return {
    subscribe,
    getSnapshot,
    getServerSnapshot,
    setThemeMode,
    cycleTheme,
  };
}

const themeStore = createThemeStore();

export function useTheme() {
  const { mode, resolvedTheme } = useSyncExternalStore(
    themeStore.subscribe,
    themeStore.getSnapshot,
    themeStore.getServerSnapshot,
  );

  return {
    mode,
    resolvedTheme,
    setThemeMode: themeStore.setThemeMode,
    cycleTheme: themeStore.cycleTheme,
  };
}
