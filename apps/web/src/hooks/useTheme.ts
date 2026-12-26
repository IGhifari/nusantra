'use client';

import { readLocal, writeLocal } from '../lib/storage';
import { isOneOf } from '@transit/shared';

import { useCallback, useEffect, useState } from 'react';

type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'tc_theme';
const MODES: ThemeMode[] = ['system', 'light', 'dark'];

function resolveDark(mode: string) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDom(mode: string) {
  if (typeof document === 'undefined') return;
  const isDark = resolveDark(mode);
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.dataset.themeMode = mode;
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>('system');
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const sync = (event?: StorageEvent) => {
      if (event && event.key !== null && event.key !== STORAGE_KEY) return;
      const saved = readLocal(STORAGE_KEY);
      const initial = isOneOf(saved, MODES) ? saved : 'system';
      setMode(initial);
      setResolvedTheme(resolveDark(initial) ? 'dark' : 'light');
      applyThemeToDom(initial);
    };
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => {
      if (mode === 'system') {
        applyThemeToDom('system');
        setResolvedTheme(mq.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [mode]);

  const setThemeMode = useCallback((nextMode: string) => {
    const safeMode = isOneOf(nextMode, MODES) ? nextMode : 'system';
    setMode(safeMode);
    writeLocal(STORAGE_KEY, safeMode);
    applyThemeToDom(safeMode);
    setResolvedTheme(resolveDark(safeMode) ? 'dark' : 'light');
  }, []);

  const cycleTheme = useCallback(() => {
    const idx = MODES.indexOf(mode);
    const next = MODES[(idx + 1) % MODES.length];
    setThemeMode(next);
  }, [mode, setThemeMode]);

  return { mode, resolvedTheme, setThemeMode, cycleTheme };
}
