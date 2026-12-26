'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import ThemeToggle from '../ThemeToggle';
import type { HomeSection } from './sheetState';

interface AppNavigationProps {
  activeSection: HomeSection;
  reportedCount: number;
  favoritesCount: number;
  onSelectSection: (section: HomeSection) => void;
}

interface NavItemConfig {
  id: HomeSection;
  label: string;
  ariaLabel: string;
  icon: ReactNode;
  hasDot?: boolean;
}

export function AppNavigation({
  activeSection,
  reportedCount,
  favoritesCount,
  onSelectSection,
}: AppNavigationProps) {
  const items: NavItemConfig[] = [
    {
      id: 'route',
      label: 'Rute',
      ariaLabel: 'Rute',
      icon: (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="19" r="3" />
          <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
          <circle cx="18" cy="5" r="3" />
        </svg>
      ),
    },
    {
      id: 'explore',
      label: 'Jelajah',
      ariaLabel: reportedCount > 0 ? `Jelajah (${reportedCount} laporan aktif)` : 'Jelajah',
      hasDot: reportedCount > 0,
      icon: (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      id: 'saved',
      label: 'Tersimpan',
      ariaLabel: favoritesCount > 0 ? `Tersimpan (${favoritesCount} favorit)` : 'Tersimpan',
      icon: (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      id: 'settings',
      label: 'Setelan',
      ariaLabel: 'Setelan',
      icon: (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      ),
    },
  ];

  return (
    <nav
      aria-label="Navigasi utama"
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-[480] border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:bottom-4 lg:left-4 lg:right-auto lg:top-[72px] lg:z-[450] lg:flex lg:w-[64px] lg:flex-col lg:items-center lg:justify-between lg:rounded-card lg:border lg:py-3 lg:pb-3 lg:shadow-float"
    >
      {/* Primary destinations: horizontal bottom bar on mobile, vertical rail on desktop */}
      <div className="grid h-14 grid-cols-4 items-center px-1 lg:flex lg:h-auto lg:flex-col lg:items-center lg:gap-1.5 lg:px-0">
        {items.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.ariaLabel}
              title={item.label}
              className={`relative flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-control px-1 text-[10.5px] font-semibold transition-colors duration-fast ease-transit lg:h-11 lg:w-11 lg:min-h-0 lg:px-0 ${
                active
                  ? 'bg-accent-selected-bg text-accent-selected font-bold lg:bg-brand lg:text-brand-ink lg:shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {item.icon}
              <span className="leading-none lg:sr-only">{item.label}</span>
              {item.hasDot && (
                <span
                  aria-hidden="true"
                  className="absolute right-3 top-1.5 h-2 w-2 rounded-pill bg-destructive ring-2 ring-card lg:right-2 lg:top-2"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop utility links: Theme, About, Admin moderation */}
      <div className="hidden lg:flex lg:flex-col lg:items-center lg:gap-2">
        <ThemeToggle variant="icon" />
        <Link
          href="/tentang"
          title="Tentang dan Data"
          aria-label="Tentang dan Data"
          className="flex h-10 w-10 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </Link>
        <Link
          href="/admin"
          title="Panel Moderasi Admin"
          aria-label="Panel Moderasi Admin"
          className="flex h-10 w-10 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </Link>
      </div>
    </nav>
  );
}
