'use client';

import { useCallback, useState } from 'react';
import { isReportMessage } from '../lib/contracts';
import type { Report, LiveEvent } from '../types/transit';
import { useTransitWebSocket } from './useTransitWebSocket';

const SUBSCRIBE_ALL_MESSAGE = JSON.stringify({ type: 'subscribe_all' });

export function useLiveReports({
  onNewReport,
  onReportRemoved,
  onReconnect,
}: {
  onNewReport?: (report: Report) => void;
  onReportRemoved?: (stopId: number, reportId?: number) => void;
  onReconnect?: () => void;
}) {
  const [lastLiveEvent, setLastLiveEvent] = useState<LiveEvent | null>(null);

  const handleMessage = useCallback(
    (raw: unknown) => {
      if (typeof raw !== 'string') return;
      try {
        const msg: unknown = JSON.parse(raw);
        if (!isReportMessage(msg)) return;
        if (msg.type === 'new_report' && msg.data) {
          onNewReport?.(msg.data);
          setLastLiveEvent({
            type: 'new_report',
            stopId: Number(msg.data.stop_id),
            report: msg.data,
            ts: Date.now(),
          });
        } else if (msg.type === 'report_removed' && msg.stop_id != null) {
          const removedReportId = msg.report_id != null ? Number(msg.report_id) : undefined;
          onReportRemoved?.(Number(msg.stop_id), removedReportId);
          setLastLiveEvent({
            type: 'report_removed',
            stopId: Number(msg.stop_id),
            ts: Date.now(),
          });
        }
      } catch {
        // Ignore malformed WS message
      }
    },
    [onNewReport, onReportRemoved]
  );

  const { connected: wsLive } = useTransitWebSocket({
    subscribeMessage: SUBSCRIBE_ALL_MESSAGE,
    onMessage: handleMessage,
    onReconnect,
  });

  return { wsLive, lastLiveEvent };
}
