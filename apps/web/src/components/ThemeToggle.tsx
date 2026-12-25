'use client';


import { useTheme } from '../hooks/useTheme';

const MODE_LABELS = {
  system: 'Ikuti sistem',
  light: 'Tema terang',
  dark: 'Tema gelap',
};

const NEXT_LABELS = {
  system: 'Beralih ke tema terang',
  light: 'Beralih ke tema gelap',
  dark: 'Ikuti tema sistem',
};

function ThemeIcon({ mode }: { mode: string }) {
  if (mode === 'light') {
    return (
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  }
  if (mode === 'dark') {
    return (
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8m-4-4v4" />
    </svg>
  );
}

export default function ThemeToggle({ variant = 'icon' }: { variant?: string }) {
  const { mode, setThemeMode, cycleTheme } = useTheme();

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Pilih tema tampilan"
        className="inline-flex items-center rounded-pill border border-border bg-subtle p-1"
      >
        {[
          { id: 'light', label: 'Terang' },
          { id: 'dark', label: 'Gelap' },
          { id: 'system', label: 'Sistem' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={mode === item.id}
            onClick={() => setThemeMode(item.id)}
            className={`min-h-[44px] min-w-[44px] rounded-pill px-2.5 text-[11px] font-semibold lg:min-h-[36px] ${
              mode === item.id
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={`Tema: ${MODE_LABELS[mode]} (${NEXT_LABELS[mode]})`}
      aria-label={`Tema saat ini: ${MODE_LABELS[mode]}. ${NEXT_LABELS[mode]}`}
      className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-foreground lg:h-10 lg:w-10"
    >
      <ThemeIcon mode={mode} />
    </button>
  );
}
