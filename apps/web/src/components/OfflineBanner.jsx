'use client';

import { useEffect, useState } from 'react';

export default function OfflineBanner({ isStaleData = false, message }) {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const syncStatus = () => setIsOffline(!navigator.onLine);
    syncStatus();
    window.addEventListener('online', syncStatus);
    window.addEventListener('offline', syncStatus);
    return () => {
      window.removeEventListener('online', syncStatus);
      window.removeEventListener('offline', syncStatus);
    };
  }, []);

  if (!isOffline && !isStaleData) return null;

  const text =
    message ||
    (isStaleData
      ? 'Mode offline — menampilkan data halte tersimpan (tanpa status kepadatan langsung).'
      : 'Tidak ada koneksi internet — laporan komunitas langsung dan pencarian rute tidak tersedia.');

  return (
    <div
      role="status"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
    >
      {text}
    </div>
  );
}
