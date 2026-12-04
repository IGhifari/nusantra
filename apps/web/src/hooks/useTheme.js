'use client';

import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'tc_theme';
const MODES = ['system', 'light', 'dark'];

function resolveDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDom(mode) {
  if (typeof document === 'undefined') return;
  const isDark = resolveDark(mode);
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.dataset.themeMode = mode;
}

export function useTheme() {
  const [mode, setMode] = useState('system');
  const [resolvedTheme, setResolvedTheme] = useState('light');

  useEffect(() => {
    let initial = 'system';
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        initial = saved;
      }
    } catch {
      // Ignore storage access errors
    }
    setMode(initial);
    const isDark = resolveDark(initial);
    setResolvedTheme(isDark ? 'dark' : 'light');
    applyThemeToDom(initial);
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

  const setThemeMode = useCallback((nextMode) => {
    const safeMode = MODES.includes(nextMode) ? nextMode : 'system';
    setMode(safeMode);
    try {
      window.localStorage.setItem(STORAGE_KEY, safeMode);
    } catch {
      // Ignore storage errors
    }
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
