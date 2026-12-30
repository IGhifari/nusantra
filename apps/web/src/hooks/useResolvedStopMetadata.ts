'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isStopDetail, readJson } from '../lib/contracts';
import { isValidStopIdParam } from '../lib/routePlanHelpers';
import { API_URL } from '../lib/transitMeta';
import type { SearchStop } from '../types/transit';

const MAX_RECORDED_STOPS = 32;

function upsertBoundedStopMap(
  prev: ReadonlyMap<string, SearchStop>,
  stop: SearchStop
): Map<string, SearchStop> {
  const key = String(stop.id);
  const existing = prev.get(key);
  if (
    existing &&
    existing.region_code === stop.region_code &&
    existing.name === stop.name &&
    existing.mode === stop.mode &&
    existing.code === stop.code
  ) {
    return prev instanceof Map ? prev : new Map(prev);
  }
  const next = new Map(prev);
  next.delete(key);
  next.set(key, stop);
  if (next.size > MAX_RECORDED_STOPS) {
    const oldestKey = next.keys().next().value;
    if (oldestKey !== undefined) next.delete(oldestKey);
  }
  return next;
}

interface UseResolvedStopMetadataOptions {
  originId: string;
  knownStops: readonly SearchStop[];
  enabled?: boolean;
}

export function useResolvedStopMetadata({
  originId,
  knownStops,
  enabled = true,
}: UseResolvedStopMetadataOptions) {
  const [recordedStops, setRecordedStops] = useState<Map<string, SearchStop>>(() => new Map());
  const requestSeqRef = useRef(0);

  const recordStop = useCallback((stop: SearchStop | null | undefined) => {
    if (!stop || stop.id == null) return;
    setRecordedStops((prev) => upsertBoundedStopMap(prev, stop));
  }, []);

  const normalizedOriginId = originId.trim();

  const localOriginStop = useMemo(() => {
    if (!normalizedOriginId) return null;
    const fromKnown = knownStops.find((s) => String(s.id) === normalizedOriginId);
    if (fromKnown) return fromKnown;
    return recordedStops.get(normalizedOriginId) ?? null;
  }, [normalizedOriginId, knownStops, recordedStops]);

  useEffect(() => {
    const seq = ++requestSeqRef.current;
    if (!enabled || !normalizedOriginId || localOriginStop || !isValidStopIdParam(normalizedOriginId)) {
      return undefined;
    }

    const controller = new AbortController();
    fetch(`${API_URL}/api/stops/${encodeURIComponent(normalizedOriginId)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return readJson(res, isStopDetail);
      })
      .then((detail) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current || !detail?.stop) return;
        if (String(detail.stop.id) !== normalizedOriginId) return;
        setRecordedStops((prev) => upsertBoundedStopMap(prev, detail.stop));
      })
      .catch(() => {
        // Offline or unreachable: leave origin unresolved rather than fabricating metadata.
      });

    return () => {
      requestSeqRef.current += 1;
      controller.abort();
    };
  }, [enabled, normalizedOriginId, localOriginStop]);

  const findStopById = useCallback(
    (id: string): SearchStop | null => {
      const clean = id.trim();
      if (!clean) return null;
      return knownStops.find((s) => String(s.id) === clean) ?? recordedStops.get(clean) ?? null;
    },
    [knownStops, recordedStops]
  );

  return {
    originStop: localOriginStop,
    recordStop,
    findStopById,
  };
}
