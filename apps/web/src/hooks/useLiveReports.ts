'use client';
import { isReportMessage } from '../lib/contracts';
import type { Report, LiveEvent } from '../types/transit';
import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '../lib/transitMeta';
import { computeReconnectDelayMs, WS_HEALTHY_CONNECTION_MS } from '../lib/wsReconnect';

export function useLiveReports({
  onNewReport,
  onReportRemoved,
  onReconnect,
}: {
  onNewReport?: (report: Report) => void;
  onReportRemoved?: (stopId: number, reportId?: number) => void;
  onReconnect?: () => void;
}) {
  const [wsLive, setWsLive] = useState(false);
  const [lastLiveEvent, setLastLiveEvent] = useState<LiveEvent | null>(null);
  const callbacksRef = useRef({ onNewReport, onReportRemoved, onReconnect });

  useEffect(() => {
    callbacksRef.current = { onNewReport, onReportRemoved, onReconnect };
  }, [onNewReport, onReportRemoved, onReconnect]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let healthyTimer: ReturnType<typeof setTimeout> | null = null;
    let connectionGen = 0;
    let attempt = 0;
    let hasConnectedOnce = false;
    let needsResyncOnOpen = false;
    let disposed = false;

    function clearTimers() {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (healthyTimer !== null) {
        clearTimeout(healthyTimer);
        healthyTimer = null;
      }
    }

    function closeActiveSocket() {
      connectionGen += 1;
      const prev = ws;
      ws = null;
      if (prev && prev.readyState <= 1) {
        try {
          prev.close();
        } catch {
          // Ignore close error on already dropped socket
        }
      }
    }

    function isOnline(): boolean {
      return typeof navigator === 'undefined' || navigator.onLine !== false;
    }

    function isTabVisible(): boolean {
      return typeof document === 'undefined' || document.visibilityState !== 'hidden';
    }

    function scheduleReconnect() {
      if (disposed || reconnectTimer !== null || !isOnline() || !isTabVisible()) {
        return;
      }
      const delay = computeReconnectDelayMs(attempt);
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    }

    function connect() {
      if (disposed || !isOnline()) {
        setWsLive(false);
        return;
      }
      if (ws && ws.readyState <= 1) {
        return;
      }
      clearTimers();
      const gen = ++connectionGen;
      try {
        const socket = new WebSocket(WS_URL);
        ws = socket;
        socket.onopen = () => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
          setWsLive(true);
          try {
            socket.send(JSON.stringify({ type: 'subscribe_all' }));
          } catch {
            // Socket closed immediately after open; onclose will schedule retry
          }
          healthyTimer = setTimeout(() => {
            healthyTimer = null;
            if (!disposed && gen === connectionGen && ws === socket && socket.readyState === 1) {
              attempt = 0;
            }
          }, WS_HEALTHY_CONNECTION_MS);
          if (needsResyncOnOpen) {
            needsResyncOnOpen = false;
            callbacksRef.current.onReconnect?.();
          }
          hasConnectedOnce = true;
        };
        socket.onmessage = (event) => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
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
              const removedReportId = msg.report_id != null ? Number(msg.report_id) : undefined;
              callbacksRef.current.onReportRemoved?.(Number(msg.stop_id), removedReportId);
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
          if (disposed || gen !== connectionGen || ws !== socket) return;
          if (healthyTimer !== null) {
            clearTimeout(healthyTimer);
            healthyTimer = null;
          }
          ws = null;
          setWsLive(false);
          if (hasConnectedOnce) {
            needsResyncOnOpen = true;
          }
          scheduleReconnect();
        };
        socket.onerror = () => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
          setWsLive(false);
          if (socket.readyState >= 2) {
            ws = null;
            if (hasConnectedOnce) {
              needsResyncOnOpen = true;
            }
            scheduleReconnect();
          }
        };
      } catch {
        ws = null;
        setWsLive(false);
        if (hasConnectedOnce) {
          needsResyncOnOpen = true;
        }
        scheduleReconnect();
      }
    }

    const handleOffline = () => {
      clearTimers();
      closeActiveSocket();
      setWsLive(false);
      if (hasConnectedOnce) {
        needsResyncOnOpen = true;
      }
    };

    const handleOnline = () => {
      if (disposed) return;
      attempt = 0;
      if (!ws || ws.readyState >= 2) {
        clearTimers();
        connect();
      }
    };

    const handleVisibilityChange = () => {
      if (disposed || !isTabVisible() || !isOnline()) return;
      if (!ws || ws.readyState >= 2) {
        clearTimers();
        connect();
      }
    };

    connect();
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearTimers();
      closeActiveSocket();
    };
  }, []);

  return { wsLive, lastLiveEvent };
}
