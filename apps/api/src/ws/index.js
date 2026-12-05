import { WebSocketServer } from 'ws';
import { env } from '../config/env.js';
import { parsePositiveIntId } from '../utils/validators.js';

const DEFAULT_MAX_PAYLOAD = 4 * 1024; // 4 KB
const DEFAULT_HEARTBEAT_MS = 30_000; // 30s
const DEFAULT_MAX_CONNECTIONS_PER_IP = 10;
const DEFAULT_MAX_SUBSCRIPTION_CHANGES = 20;
const MAX_INVALID_MESSAGES = 5;

function parseAllowedOrigins(corsOrigin) {
  return String(corsOrigin || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isOriginAllowed(origin, allowedOrigins, nodeEnv) {
  if (!origin) {
    return nodeEnv !== 'production';
  }
  if (allowedOrigins.includes('*')) return true;
  return allowedOrigins.includes(origin);
}

/**
 * Creates a hardened WebSocket hub for live station/stop report updates (FR-15).
 * Can be created before Express app/http.Server to avoid circular dependencies,
 * then attached via hub.attach(server).
 *
 * Clients send:
 *   - { "type": "subscribe", "stopId": 123 }   (single stop detail page)
 *   - { "type": "subscribe_all" }              (main map live status updates)
 */
export function createWebSocketHub(options = {}) {
  const maxPayload = options.maxPayload ?? DEFAULT_MAX_PAYLOAD;
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_MS;
  const maxConnectionsPerIp = options.maxConnectionsPerIp ?? DEFAULT_MAX_CONNECTIONS_PER_IP;
  const maxSubscriptionChanges = options.maxSubscriptionChanges ?? DEFAULT_MAX_SUBSCRIPTION_CHANGES;
  const corsOrigin = options.corsOrigin ?? env.corsOrigin;
  const nodeEnv = options.nodeEnv ?? env.nodeEnv;
  const trustProxy = options.trustProxy ?? env.trustProxy;
  const allowedOrigins = parseAllowedOrigins(corsOrigin);

  const subscriptions = new Map(); // stopId -> Set<WebSocket>
  const globalSubscribers = new Set();
  const connectionsByIp = new Map(); // ip -> number
  let wss = null;
  let heartbeatTimer = null;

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

  function decrementIpCount(ip) {
    const count = connectionsByIp.get(ip) || 0;
    if (count <= 1) {
      connectionsByIp.delete(ip);
    } else {
      connectionsByIp.set(ip, count - 1);
    }
  }

  function sendToStopAndGlobal(stopId, payloadObj) {
    const message = JSON.stringify(payloadObj);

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

  function broadcastStopReport(stopId, payload) {
    sendToStopAndGlobal(stopId, {
      type: 'new_report',
      stopId: String(stopId),
      data: payload,
    });
  }

  function broadcastReportRemoved(stopId, reportId, reason) {
    const payload = {
      type: 'report_removed',
      report_id: Number(reportId),
      stop_id: Number(stopId),
    };
    if (reason) payload.reason = reason;
    sendToStopAndGlobal(stopId, payload);
  }

  function attach(server) {
    wss = new WebSocketServer({ noServer: true, maxPayload });

    server.on('upgrade', (req, socket, head) => {
      let pathname = '';
      try {
        pathname = new URL(req.url || '/', 'http://localhost').pathname;
      } catch {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      if (pathname !== '/ws') {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const origin = req.headers.origin;
      if (!isOriginAllowed(origin, allowedOrigins, nodeEnv)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const clientIp = getClientIp(req, trustProxy);
      const currentCount = connectionsByIp.get(clientIp) || 0;
      if (currentCount >= maxConnectionsPerIp) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      connectionsByIp.set(clientIp, currentCount + 1);

      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.clientIp = clientIp;
        wss.emit('connection', ws, req);
      });
    });

    wss.on('connection', (ws) => {
      ws.subscribedStopId = null;
      ws.isAlive = true;
      ws.invalidMessageCount = 0;
      ws.subscriptionChanges = 0;

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('error', () => {
        // Prevent unhandled socket errors (e.g. WS_ERR_UNSUPPORTED_MESSAGE_LENGTH) from crashing process
      });

      ws.on('message', (raw) => {
        const recordInvalid = () => {
          ws.invalidMessageCount += 1;
          if (ws.invalidMessageCount >= MAX_INVALID_MESSAGES) {
            ws.close(1008, 'Too many invalid messages');
          }
        };

        let msg;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          recordInvalid();
          return;
        }

        if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
          recordInvalid();
          return;
        }

        if (msg.type === 'subscribe') {
          const validStopId = parsePositiveIntId(msg.stopId);
          if (validStopId === null) {
            recordInvalid();
            return;
          }
          if (ws.subscriptionChanges >= maxSubscriptionChanges) {
            ws.close(1008, 'Subscription limit exceeded');
            return;
          }
          ws.subscriptionChanges += 1;
          unsubscribe(ws);
          const key = String(validStopId);
          if (!subscriptions.has(key)) subscriptions.set(key, new Set());
          subscriptions.get(key).add(ws);
          ws.subscribedStopId = key;
          ws.send(JSON.stringify({ type: 'subscribed', stopId: key }));
        } else if (msg.type === 'subscribe_all') {
          if (ws.subscriptionChanges >= maxSubscriptionChanges) {
            ws.close(1008, 'Subscription limit exceeded');
            return;
          }
          ws.subscriptionChanges += 1;
          unsubscribe(ws);
          globalSubscribers.add(ws);
          ws.send(JSON.stringify({ type: 'subscribed_all' }));
        } else {
          // Unknown message type: safely ignore, count toward abuse threshold
          recordInvalid();
        }
      });

      ws.on('close', () => {
        unsubscribe(ws);
        if (ws.clientIp) {
          decrementIpCount(ws.clientIp);
          ws.clientIp = null;
        }
      });
    });

    if (heartbeatIntervalMs > 0) {
      heartbeatTimer = setInterval(() => {
        for (const ws of wss.clients) {
          if (ws.isAlive === false) {
            ws.terminate();
            continue;
          }
          ws.isAlive = false;
          ws.ping();
        }
      }, heartbeatIntervalMs);
      if (typeof heartbeatTimer.unref === 'function') {
        heartbeatTimer.unref();
      }
    }

    const cleanup = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };
    wss.on('close', cleanup);
    server.on('close', () => {
      cleanup();
      wss.close();
    });

    return wss;
  }

  return { attach, broadcastStopReport, broadcastReportRemoved };
}

export function attachWebSocket(server, options = {}) {
  const hub = createWebSocketHub(options);
  const wss = hub.attach(server);
  return {
    wss,
    broadcastStopReport: hub.broadcastStopReport,
    broadcastReportRemoved: hub.broadcastReportRemoved,
  };
}
