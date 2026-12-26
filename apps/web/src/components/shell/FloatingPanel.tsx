'use client';

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { IconButton } from '../ui';
import {
  getNextCollapseSnap,
  getNextExpandSnap,
  getSheetHeightClass,
  type SheetSnap,
} from './sheetState';

interface FloatingPanelProps {
  sheetSnap: SheetSnap;
  onChangeSheetSnap: (next: SheetSnap) => void;
  peekTitle: string;
  peekSubtitle?: string;
  disableEscapeCollapse?: boolean;
  banners?: ReactNode;
  header?: ReactNode;
  children: ReactNode;
}

export function FloatingPanel({
  sheetSnap,
  onChangeSheetSnap,
  peekTitle,
  peekSubtitle,
  disableEscapeCollapse = false,
  banners,
  header,
  children,
}: FloatingPanelProps) {
  // Mobile Escape collapses full -> half -> peek without trapping focus or intercepting modals/listboxes
  useEffect(() => {
    if (disableEscapeCollapse || sheetSnap === 'peek') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (typeof window !== 'undefined' && window.innerWidth >= 1024) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        if (active.getAttribute('role') === 'combobox' && active.getAttribute('aria-expanded') === 'true') {
          return;
        }
        if (active.closest('[role="dialog"], [role="alertdialog"], [role="listbox"]')) {
          return;
        }
      }
      onChangeSheetSnap(getNextCollapseSnap(sheetSnap));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disableEscapeCollapse, sheetSnap, onChangeSheetSnap]);

  const isPeek = sheetSnap === 'peek';
  const heightClass = getSheetHeightClass(sheetSnap);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      data-sheet-state={sheetSnap}
      className={`pointer-events-auto fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-[460] flex w-full flex-col overflow-hidden rounded-t-sheet border-t border-border bg-card shadow-float transition-[height] duration-base ease-transit motion-reduce:transition-none focus:outline-none lg:bottom-4 lg:left-[92px] lg:right-auto lg:top-[72px] lg:z-[450] lg:h-auto lg:max-h-none lg:w-[384px] lg:rounded-card lg:border xl:w-[404px] ${heightClass}`}
    >
      {/* Mobile-only compact peek bar when collapsed (explicit expand button; no fake drag handle) */}
      {isPeek && (
        <div className="flex h-full shrink-0 items-center justify-between gap-2 px-4 lg:hidden">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-bold tracking-tight text-foreground">{peekTitle}</p>
            {peekSubtitle && (
              <p className="truncate text-[11.5px] text-muted-foreground">{peekSubtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onChangeSheetSnap('half')}
            aria-expanded={false}
            aria-controls="home-sheet-body"
            aria-label="Perluas panel perjalanan"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill border border-border-interactive bg-brand px-3.5 text-xs font-semibold text-brand-ink transition-colors hover:bg-brand-hover"
          >
            <span>Buka panel</span>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="18 15 12 9 6 15" />
            </svg>
          </button>
        </div>
      )}

      {/* Banners (Offline & Disruption Alert) and header stay visible in half/full on mobile and always on desktop */}
      <div className={isPeek ? 'hidden lg:block' : 'block'}>
        {banners}
        {header}
      </div>

      {/* Dedicated internal scrolling body */}
      <div
        id="home-sheet-body"
        className={`tc-scroll flex-1 overflow-y-auto px-4 pb-5 lg:px-5 lg:pb-5 ${
          isPeek ? 'hidden lg:block' : 'block'
        }`}
      >
        {children}
      </div>
    </main>
  );
}

interface SheetResizeControlsProps {
  sheetSnap: SheetSnap;
  onChangeSheetSnap: (next: SheetSnap) => void;
}

export function SheetResizeControls({
  sheetSnap,
  onChangeSheetSnap,
}: SheetResizeControlsProps) {
  if (sheetSnap === 'peek') return null;
  return (
    <div className="flex items-center gap-1.5 lg:hidden">
      <IconButton
        variant="secondary"
        onClick={() => onChangeSheetSnap(getNextCollapseSnap(sheetSnap))}
        aria-label={
          sheetSnap === 'full'
            ? 'Perkecil panel ke setengah layar'
            : 'Perkecil panel ke tampilan peta'
        }
        title={sheetSnap === 'full' ? 'Setengah layar' : 'Lihat peta'}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </IconButton>
      {sheetSnap === 'half' && (
        <IconButton
          variant="secondary"
          onClick={() => onChangeSheetSnap(getNextExpandSnap(sheetSnap))}
          aria-label="Perluas panel ke layar penuh"
          title="Layar penuh"
          aria-expanded={false}
          aria-controls="home-sheet-body"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </IconButton>
      )}
    </div>
  );
}
