'use client';


import { useCallback, useEffect, useRef, useState } from 'react';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 jam

export default function PwaRegister() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [reloading, setReloading] = useState(false);

  const reloadRequestedRef = useRef(false);
  const hasReloadedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined;
    }

    let disposed = false;
    let registrationRef: ServiceWorkerRegistration | null = null;
    let intervalId: number | null = null;

    const showUpdateIfControlled = (worker: ServiceWorker | null) => {
      if (disposed || !worker) return;
      // Hanya tampilkan toast pembaruan jika sudah ada controller aktif (bukan instalasi pertama)
      if (!navigator.serviceWorker.controller) return;
      setWaitingWorker(worker);
      setDismissed(false);
    };

    const watchInstalling = (installing: ServiceWorker | null, reg: ServiceWorkerRegistration) => {
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateIfControlled(reg.waiting || installing);
        }
      });
    };

    const handleControllerChange = () => {
      if (!reloadRequestedRef.current || hasReloadedRef.current) return;
      hasReloadedRef.current = true;
      window.location.reload();
    };

    const handleUpdateFound = () => {
      if (!registrationRef) return;
      watchInstalling(registrationRef.installing, registrationRef);
    };

    const checkForUpdate = () => {
      if (!registrationRef || disposed) return;
      registrationRef.update().catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        if (disposed) return;
        registrationRef = reg;

        if (reg.waiting) {
          showUpdateIfControlled(reg.waiting);
        }
        if (reg.installing) {
          watchInstalling(reg.installing, reg);
        }

        reg.addEventListener('updatefound', handleUpdateFound);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        intervalId = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      if (registrationRef) {
        registrationRef.removeEventListener('updatefound', handleUpdateFound);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, []);

  const handleApplyUpdate = useCallback(() => {
    if (!waitingWorker || reloadRequestedRef.current) return;
    reloadRequestedRef.current = true;
    setReloading(true);
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [waitingWorker]);

  const handleDismiss = useCallback(() => {
    setDismissed(true);
  }, []);

  if (!waitingWorker || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-build-id={process.env.NEXT_PUBLIC_BUILD_ID || undefined}
      className="pointer-events-none fixed inset-x-4 top-4 z-[650] flex justify-center sm:left-auto sm:right-4 sm:max-w-sm"
    >
      <div className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-xs text-foreground shadow-float">
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug text-foreground">Versi baru tersedia</p>
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
            Muat ulang untuk memakai pembaruan terbaru.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleApplyUpdate}
            disabled={reloading}
            className="min-h-[36px] rounded-pill bg-primary px-3.5 text-[11.5px] font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
          >
            {reloading ? 'Memuat ulang...' : 'Muat ulang'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={reloading}
            aria-label="Tutup pemberitahuan versi baru"
            title="Tutup"
            className="flex h-9 w-9 items-center justify-center rounded-pill border border-border bg-muted text-foreground hover:border-primary disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
