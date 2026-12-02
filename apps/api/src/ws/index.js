import { WebSocketServer } from 'ws';

/**
 * Creates a WebSocket hub for live station/stop report updates (FR-15).
 * Can be created before Express app/http.Server to avoid circular dependencies,
 * then attached via hub.attach(server).
 *
 * Clients send:
 *   - { "type": "subscribe", "stopId": 123 }   (single stop detail page)
 *   - { "type": "subscribe_all" }              (main map live status updates)
 */
export function createWebSocketHub() {
  const subscriptions = new Map(); // stopId -> Set<WebSocket>
  const globalSubscribers = new Set();
  let wss = null;

  function unsubscribe(ws) {
    globalSubscribers.delete(ws);
    if (ws.subscribedStopId && subscriptions.has(ws.subscribedStopId)) {
      subscriptions.get(ws.subscribedStopId).delete(ws);
      if (subscriptions.get(ws.subscribedStopId).size === 0) {
        subscriptions.delete(ws.subscribedStopId);
      }
    }
    ws.subscribedStopId = null;
  }

  function broadcastStopReport(stopId, payload) {
    const message = JSON.stringify({ type: 'new_report', stopId: String(stopId), data: payload });

    const clients = subscriptions.get(String(stopId));
    if (clients) {
      for (const client of clients) {
        if (client.readyState === 1) client.send(message);
      }
    }
    for (const client of globalSubscribers) {
      if (client.readyState === 1) client.send(message);
    }
  }

  function attach(server) {
    wss = new WebSocketServer({ server, path: '/ws' });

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
          } else if (msg.type === 'subscribe_all') {
            unsubscribe(ws);
            globalSubscribers.add(ws);
            ws.send(JSON.stringify({ type: 'subscribed_all' }));
          }
        } catch {
          // Ignore malformed payloads
        }
      });

      ws.on('close', () => unsubscribe(ws));
    });

    return wss;
  }

  return { attach, broadcastStopReport };
}

export function attachWebSocket(server) {
  const hub = createWebSocketHub();
  const wss = hub.attach(server);
  return { wss, broadcastStopReport: hub.broadcastStopReport };
}
