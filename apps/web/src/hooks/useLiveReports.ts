'use client';
import { isReportMessage } from '../lib/contracts';


import type { Report, LiveEvent } from '../types/transit';

import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '../lib/transitMeta';

export function useLiveReports({ onNewReport, onReportRemoved }: { onNewReport?: (report: Report) => void; onReportRemoved?: (stopId: number) => void }) {
  const [wsLive, setWsLive] = useState(false);
  const [lastLiveEvent, setLastLiveEvent] = useState<LiveEvent | null>(null);
  const callbacksRef = useRef({ onNewReport, onReportRemoved });

  useEffect(() => {
    callbacksRef.current = { onNewReport, onReportRemoved };
  }, [onNewReport, onReportRemoved]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let disposed = false;

    function disconnect() {
      setWsLive(false);
      if (ws && ws.readyState <= 1) {
        try {
          ws.close();
        } catch {
          // Ignore close error on already dropped socket
        }
      }
      ws = null;
    }

    function connect() {
      if (disposed || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setWsLive(false);
        return;
      }
      disconnect();
      try {
        const socket = new WebSocket(WS_URL);
        ws = socket;
        socket.onopen = () => {
          if (disposed || ws !== socket) return;
          setWsLive(true);
          socket.send(JSON.stringify({ type: 'subscribe_all' }));
        };
        socket.onmessage = (event) => {
          if (disposed || ws !== socket) return;
          try {
            const msg: unknown = JSON.parse(event.data);
            if (!isReportMessage(msg)) return;
            if (msg.type === 'new_report' && msg.data) {
              callbacksRef.current.onNewReport?.(msg.data);
              setLastLiveEvent({
                type: 'new_report',
                stopId: Number(msg.data.stop_id),
                report: msg.data,
                ts: Date.now(),
              });
            } else if (msg.type === 'report_removed' && msg.stop_id != null) {
              callbacksRef.current.onReportRemoved?.(Number(msg.stop_id));
              setLastLiveEvent({
                type: 'report_removed',
                stopId: Number(msg.stop_id),
                ts: Date.now(),
              });
            }
          } catch {
            // Ignore malformed WS message
          }
        };
        socket.onclose = () => {
          if (ws === socket) setWsLive(false);
        };
        socket.onerror = () => {
          if (ws === socket) setWsLive(false);
        };
      } catch {
        setWsLive(false);
      }
    }

    const handleOffline = () => disconnect();
    const handleOnline = () => connect();

    connect();
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      disposed = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      disconnect();
    };
  }, []);

  return { wsLive, lastLiveEvent };
}
