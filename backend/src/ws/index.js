import { WebSocketServer } from 'ws';

/**
 * Attaches WebSocket server for live station/stop report updates (FR-15).
 * Clients send: { "type": "subscribe", "stopId": 123 }
 */
export function attachWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const subscriptions = new Map(); // stopId -> Set<WebSocket>

  wss.on('connection', (ws) => {
    ws.subscribedStopId = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'subscribe' && msg.stopId) {
          unsubscribe(ws);
          const key = String(msg.stopId);
          if (!subscriptions.has(key)) subscriptions.set(key, new Set());
          subscriptions.get(key).add(ws);
          ws.subscribedStopId = key;
          ws.send(JSON.stringify({ type: 'subscribed', stopId: key }));
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    ws.on('close', () => unsubscribe(ws));
  });

  function unsubscribe(ws) {
    if (ws.subscribedStopId && subscriptions.has(ws.subscribedStopId)) {
      subscriptions.get(ws.subscribedStopId).delete(ws);
      if (subscriptions.get(ws.subscribedStopId).size === 0) {
        subscriptions.delete(ws.subscribedStopId);
      }
    }
    ws.subscribedStopId = null;
  }

  function broadcastStopReport(stopId, payload) {
    const clients = subscriptions.get(String(stopId));
    if (!clients) return;
    const message = JSON.stringify({ type: 'new_report', stopId: String(stopId), data: payload });
    for (const client of clients) {
      if (client.readyState === 1) {
        client.send(message);
      }
    }
  }

  return { wss, broadcastStopReport };
}
