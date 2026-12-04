'use client';

import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '../lib/transitMeta';

export function useLiveReports({ onNewReport, onReportRemoved }) {
  const [wsLive, setWsLive] = useState(false);
  const [lastLiveEvent, setLastLiveEvent] = useState(null);
  const callbacksRef = useRef({ onNewReport, onReportRemoved });

  useEffect(() => {
    callbacksRef.current = { onNewReport, onReportRemoved };
  }, [onNewReport, onReportRemoved]);

  useEffect(() => {
    let ws;
    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        setWsLive(true);
        ws.send(JSON.stringify({ type: 'subscribe_all' }));
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'new_report' && msg.data) {
            callbacksRef.current.onNewReport?.(msg.data);
            setLastLiveEvent({ type: 'new_report', stopId: Number(msg.data.stop_id), report: msg.data, ts: Date.now() });
          } else if (msg.type === 'report_removed' && msg.stop_id != null) {
            callbacksRef.current.onReportRemoved?.(Number(msg.stop_id));
            setLastLiveEvent({ type: 'report_removed', stopId: Number(msg.stop_id), ts: Date.now() });
          }
        } catch {
          // Ignore malformed WS message
        }
      };
      ws.onclose = () => setWsLive(false);
      ws.onerror = () => setWsLive(false);
    } catch {
      setWsLive(false);
    }
    return () => {
      if (ws && ws.readyState <= 1) ws.close();
    };
  }, []);

  return { wsLive, lastLiveEvent };
}
