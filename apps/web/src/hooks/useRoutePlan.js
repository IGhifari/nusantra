'use client';

import { useCallback, useMemo, useState } from 'react';
import { API_URL, formatLegModeName } from '../lib/transitMeta';

function toFriendlyRouteError(status, rawMessage) {
  const lower = String(rawMessage || '').toLowerCase();
  if (status === 404 || lower.includes('not found') || lower.includes('tidak ditemukan')) {
    return 'Rute tidak ditemukan. Coba pilih stasiun atau halte terdekat lain di koridor utama (mis. Manggarai, Dukuh Atas, atau Tanah Abang).';
  }
  if (status === 400 || lower.includes('invalid') || lower.includes('same')) {
    return 'Titik asal dan tujuan belum valid. Pastikan keduanya dipilih dan tidak sama.';
  }
  if (status >= 500) {
    return 'Layanan perencana rute sedang mengalami gangguan. Coba beberapa saat lagi.';
  }
  return rawMessage || 'Gagal mencari rute. Periksa koneksi internet lalu coba lagi.';
}

export function useRoutePlan({ onPlanSuccess } = {}) {
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [planResult, setPlanResult] = useState(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [planError, setPlanError] = useState('');
  const [planning, setPlanning] = useState(false);

  const executePlan = useCallback(
    async (srcId, dstId) => {
      setPlanError('');
      setPlanResult(null);
      if (!srcId || !dstId) {
        setPlanError('Pilih stasiun atau halte asal dan tujuan terlebih dahulu.');
        return;
      }
      if (String(srcId) === String(dstId)) {
        setPlanError('Asal dan tujuan tidak boleh sama. Pilih titik tujuan yang berbeda.');
        return;
      }

      setPlanning(true);
      try {
        const res = await fetch(`${API_URL}/api/routes/plan?from=${srcId}&to=${dstId}`);
        const data = await res.json();
        if (!res.ok) {
          setPlanError(toFriendlyRouteError(res.status, data.error));
        } else {
          setPlanResult(data);
          setSelectedRouteIdx(0);
          onPlanSuccess?.(data);
        }
      } catch {
        setPlanError(
          'Tidak dapat terhubung ke layanan rute. Periksa koneksi internet Anda lalu coba lagi.'
        );
      } finally {
        setPlanning(false);
      }
    },
    [onPlanSuccess]
  );

  const handleSwap = useCallback(() => {
    setFromId(toId);
    setToId(fromId);
  }, [fromId, toId]);

  const resetPlan = useCallback(() => {
    setPlanResult(null);
    setPlanError('');
    setSelectedRouteIdx(0);
  }, []);

  const activeRoute = planResult?.routes?.[selectedRouteIdx] || null;
  const activeRouteModes = useMemo(() => {
    if (!activeRoute?.legs) return '';
    const rides = activeRoute.legs.filter((l) => l.type === 'ride');
    return rides.map(formatLegModeName).join(' → ');
  }, [activeRoute]);

  return {
    fromId,
    setFromId,
    toId,
    setToId,
    planResult,
    selectedRouteIdx,
    setSelectedRouteIdx,
    planError,
    planning,
    activeRoute,
    activeRouteModes,
    executePlan,
    handleSwap,
    resetPlan,
  };
}
