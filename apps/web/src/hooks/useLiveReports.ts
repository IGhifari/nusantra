'use client';

import { useCallback } from 'react';
import { isReportMessage } from '../lib/contracts';
import type { Report } from '../types/transit';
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
  const handleMessage = useCallback(
    (raw: unknown) => {
      if (typeof raw !== 'string') return;
      try {
        const msg: unknown = JSON.parse(raw);
        if (!isReportMessage(msg)) return;
        if (msg.type === 'new_report' && msg.data) {
          onNewReport?.(msg.data);
        } else if (msg.type === 'report_removed' && msg.stop_id != null) {
          const removedReportId = msg.report_id != null ? Number(msg.report_id) : undefined;
          onReportRemoved?.(Number(msg.stop_id), removedReportId);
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

  return { wsLive };
}
