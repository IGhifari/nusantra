import type { IncomingMessage, Server } from 'node:http';
import net from 'node:net';
import type { EntityId } from '@transit/shared';
import { WebSocket } from 'ws';
export type BroadcastStopReport = (stopId: EntityId, payload: unknown) => void;
export type BroadcastReportRemoved = (stopId: EntityId, reportId: EntityId, reason?: string) => void;
export interface Broadcasters { broadcastStopReport?: BroadcastStopReport; broadcastReportRemoved?: BroadcastReportRemoved }
export interface WebSocketOptions {
  maxPayload?: number;
  heartbeatIntervalMs?: number;
  maxConnectionsPerIp?: number;
  maxTotalConnections?: number;
  maxBufferedAmount?: number;
  maxSubscriptionChanges?: number;
  corsOrigin?: string;
  nodeEnv?: string;
  trustProxy?: typeof env.trustProxy;
}
class HubSocket extends WebSocket {
  declare clientIp: string | null;
  declare subscribedStopId: string | null;
  declare isAlive: boolean;
  declare invalidMessageCount: number;
  declare subscriptionChanges: number;
}
import { WebSocketServer } from 'ws';
import { env } from '../config/env.js';
import { isWsOriginAllowed, parseOriginPolicy } from '../utils/corsOrigin.js';
import { parsePositiveIntId } from '../utils/validators.js';

const DEFAULT_MAX_PAYLOAD = 4 * 1024; // 4 KB
const DEFAULT_HEARTBEAT_MS = 30_000; // 30s
const DEFAULT_MAX_CONNECTIONS_PER_IP = 10;
const DEFAULT_MAX_TOTAL_CONNECTIONS = 500;
const DEFAULT_MAX_BUFFERED_AMOUNT = 64 * 1024; // 64 KB
const DEFAULT_MAX_SUBSCRIPTION_CHANGES = 20;
const MAX_INVALID_MESSAGES = 5;

function parsePositiveIntOption(value: number | undefined, fallback: number): number {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  return fallback;
}

type TrustMatcher = (addr: string, hopIndex: number) => boolean;

function normalizeIp(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('::ffff:')) {
    const mapped = trimmed.slice(7);
    if (net.isIPv4(mapped)) return mapped;
  }
  return trimmed;
}

function buildTrustMatcher(trustProxy: WebSocketOptions['trustProxy']): TrustMatcher {
  if (!trustProxy) return () => false;
  if (trustProxy === true) return () => true;
  if (typeof trustProxy === 'number') {
    const hops = Number.isInteger(trustProxy) && trustProxy > 0 ? trustProxy : 0;
    return (_addr, hopIndex) => hopIndex < hops;
  }

  const blockList = new net.BlockList();
  const entries = String(trustProxy)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const entry of entries) {
    const lower = entry.toLowerCase();
    if (lower === 'loopback') {
      blockList.addSubnet('127.0.0.1', 8, 'ipv4');
      blockList.addAddress('::1', 'ipv6');
      continue;
    }
    if (lower === 'linklocal') {
      blockList.addSubnet('169.254.0.0', 16, 'ipv4');
      blockList.addSubnet('fe80::', 10, 'ipv6');
      continue;
    }
    if (lower === 'uniquelocal') {
      blockList.addSubnet('10.0.0.0', 8, 'ipv4');
      blockList.addSubnet('172.16.0.0', 12, 'ipv4');
      blockList.addSubnet('192.168.0.0', 16, 'ipv4');
      blockList.addSubnet('fc00::', 7, 'ipv6');
      continue;
    }
    const slashIdx = entry.indexOf('/');
    try {
      if (slashIdx !== -1) {
        const ip = normalizeIp(entry.slice(0, slashIdx));
        const prefix = Number.parseInt(entry.slice(slashIdx + 1), 10);
        const ver = net.isIP(ip);
        if (ver === 4 && Number.isInteger(prefix) && prefix >= 0 && prefix <= 32) {
          blockList.addSubnet(ip, prefix, 'ipv4');
        } else if (ver === 6 && Number.isInteger(prefix) && prefix >= 0 && prefix <= 128) {
          blockList.addSubnet(ip, prefix, 'ipv6');
        }
      } else {
        const ip = normalizeIp(entry);
        const ver = net.isIP(ip);
        if (ver === 4) blockList.addAddress(ip, 'ipv4');
        else if (ver === 6) blockList.addAddress(ip, 'ipv6');
      }
    } catch {
      // Fail closed on invalid proxy rule entries
    }
  }

  return (addr: string) => {
    const normalized = normalizeIp(addr);
    const ver = net.isIP(normalized);
    if (ver === 4) return blockList.check(normalized, 'ipv4');
    if (ver === 6) return blockList.check(normalized, 'ipv6');
    return false;
  };
}

function getClientIpWithMatcher(req: IncomingMessage, isTrusted: TrustMatcher): string {
  const remoteRaw = req.socket?.remoteAddress || '';
  const remote = normalizeIp(remoteRaw) || 'unknown';
  if (!isTrusted(remote, 0)) {
    return remote;
  }

  const forwardedHeader = req.headers['x-forwarded-for'];
  const rawForwarded = Array.isArray(forwardedHeader)
    ? forwardedHeader.join(',')
    : forwardedHeader;
  if (typeof rawForwarded !== 'string' || !rawForwarded.trim()) {
    return remote;
  }

  const forwardedIps = rawForwarded
    .split(',')
    .map((part) => normalizeIp(part))
    .filter(Boolean);

  // Walk right-to-left (nearest proxy hop first), matching Express trusted proxy semantics.
  // Stop at the first untrusted address or non-IP token (fail closed to last valid peer).
  let resolved = remote;
  for (let offset = 0; offset < forwardedIps.length; offset++) {
    const candidate = forwardedIps[forwardedIps.length - 1 - offset];
    if (net.isIP(candidate) === 0) {
      break;
    }
    resolved = candidate;
    if (!isTrusted(candidate, offset + 1)) {
      break;
    }
  }
  return resolved;
}

export function resolveClientIp(
  req: IncomingMessage,
  trustProxy: WebSocketOptions['trustProxy']
): string {
  return getClientIpWithMatcher(req, buildTrustMatcher(trustProxy));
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
export function createWebSocketHub(options: WebSocketOptions = {}) {
  const maxPayload = parsePositiveIntOption(options.maxPayload, DEFAULT_MAX_PAYLOAD);
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_MS;
  const maxConnectionsPerIp = parsePositiveIntOption(options.maxConnectionsPerIp, DEFAULT_MAX_CONNECTIONS_PER_IP);
  const maxTotalConnections = parsePositiveIntOption(options.maxTotalConnections, DEFAULT_MAX_TOTAL_CONNECTIONS);
  const maxBufferedAmount = parsePositiveIntOption(options.maxBufferedAmount, DEFAULT_MAX_BUFFERED_AMOUNT);
  const maxSubscriptionChanges = parsePositiveIntOption(options.maxSubscriptionChanges, DEFAULT_MAX_SUBSCRIPTION_CHANGES);
  const corsOrigin = options.corsOrigin ?? env.corsOrigin;
  const nodeEnv = options.nodeEnv ?? env.nodeEnv;
  const trustProxy = options.trustProxy ?? env.trustProxy;
  const trustMatcher = buildTrustMatcher(trustProxy);
  const { allowedOrigins } = parseOriginPolicy(corsOrigin);

  const subscriptions = new Map<string, Set<HubSocket>>(); // stopId -> Set<WebSocket>
  const globalSubscribers = new Set<HubSocket>();
  const connectionsByIp = new Map<string, number>(); // ip -> number
  let activeConnections = 0;
  let pendingUpgrades = 0;
  let wss: InstanceType<typeof WebSocketServer<typeof HubSocket>> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  function unsubscribe(ws: HubSocket) {
    globalSubscribers.delete(ws);
    if (ws.subscribedStopId && subscriptions.has(ws.subscribedStopId)) {
      subscriptions.get(ws.subscribedStopId)!.delete(ws);
      if (subscriptions.get(ws.subscribedStopId)!.size === 0) {
        subscriptions.delete(ws.subscribedStopId);
      }
    }
    ws.subscribedStopId = null;
  }

  function decrementIpCount(ip: string) {
    const count = connectionsByIp.get(ip) || 0;
    if (count <= 1) {
      connectionsByIp.delete(ip);
    } else {
      connectionsByIp.set(ip, count - 1);
    }
  }

  function dropSlowOrBrokenClient(client: HubSocket) {
    unsubscribe(client);
    try {
      client.terminate();
    } catch {
      // Ignore terminate error on already closing socket
    }
  }

  function safeSend(client: HubSocket, message: string, messageBytes: number) {
    if (client.readyState !== WebSocket.OPEN) return;
    if (client.bufferedAmount + messageBytes > maxBufferedAmount) {
      dropSlowOrBrokenClient(client);
      return;
    }
    try {
      client.send(message, (err) => {
        if (err) {
          dropSlowOrBrokenClient(client);
        }
      });
    } catch {
      dropSlowOrBrokenClient(client);
    }
  }

  function sendToStopAndGlobal(stopId: string | number, payloadObj: unknown) {
    const message = JSON.stringify(payloadObj);
    const messageBytes = Buffer.byteLength(message, 'utf8');

    const clients = subscriptions.get(String(stopId));
    if (clients) {
      for (const client of [...clients]) {
        safeSend(client, message, messageBytes);
      }
    }
    for (const client of [...globalSubscribers]) {
      safeSend(client, message, messageBytes);
    }
  }

  function broadcastStopReport(stopId: string | number, payload: unknown) {
    sendToStopAndGlobal(stopId, {
      type: 'new_report',
      stopId: String(stopId),
      data: payload,
    });
  }

  function broadcastReportRemoved(stopId: string | number, reportId: string | number, reason?: string) {
    const payload: { type: string; report_id: number; stop_id: number; reason?: string } = {
      type: 'report_removed',
      report_id: Number(reportId),
      stop_id: Number(stopId),
    };
    if (reason) payload.reason = reason;
    sendToStopAndGlobal(stopId, payload);
  }

  function attach(server: Server) {
    wss = new WebSocketServer<typeof HubSocket>({ noServer: true, maxPayload, WebSocket: HubSocket });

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
      if (!isWsOriginAllowed(origin, allowedOrigins, nodeEnv)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const clientIp = getClientIpWithMatcher(req, trustMatcher);
      const currentCount = connectionsByIp.get(clientIp) || 0;
      if (currentCount >= maxConnectionsPerIp) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      if (activeConnections + pendingUpgrades >= maxTotalConnections) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      pendingUpgrades += 1;
      let upgradeSettled = false;
      const releasePending = () => {
        if (!upgradeSettled) {
          upgradeSettled = true;
          pendingUpgrades = Math.max(0, pendingUpgrades - 1);
        }
      };
      socket.once('close', releasePending);
      socket.once('error', releasePending);

      try {
        wss!.handleUpgrade(req, socket, head, (ws) => {
          socket.off('close', releasePending);
          socket.off('error', releasePending);
          releasePending();

          const latestCount = connectionsByIp.get(clientIp) || 0;
          if (latestCount >= maxConnectionsPerIp) {
            ws.close(1013, 'Too many connections');
            return;
          }
          if (activeConnections >= maxTotalConnections) {
            ws.close(1013, 'Server capacity reached');
            return;
          }
          connectionsByIp.set(clientIp, latestCount + 1);
          activeConnections += 1;
          ws.clientIp = clientIp;
          let released = false;
          ws.once('close', () => {
            if (released) return;
            released = true;
            activeConnections = Math.max(0, activeConnections - 1);
            if (ws.clientIp) {
              decrementIpCount(ws.clientIp);
              ws.clientIp = null;
            }
          });
          wss!.emit('connection', ws, req);
        });
      } catch {
        socket.off('close', releasePending);
        socket.off('error', releasePending);
        releasePending();
        socket.destroy();
      }
    });

    wss.on('connection', (socket) => {
      const ws = socket;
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

        let msg: unknown;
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

        if (('type' in msg ? msg.type : undefined) === 'subscribe') {
          const validStopId = parsePositiveIntId(('stopId' in msg ? msg.stopId : undefined));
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
          subscriptions.get(key)!.add(ws);
          ws.subscribedStopId = key;
          const ack = JSON.stringify({ type: 'subscribed', stopId: key });
          safeSend(ws, ack, Buffer.byteLength(ack, 'utf8'));
        } else if (('type' in msg ? msg.type : undefined) === 'subscribe_all') {
          if (ws.subscriptionChanges >= maxSubscriptionChanges) {
            ws.close(1008, 'Subscription limit exceeded');
            return;
          }
          ws.subscriptionChanges += 1;
          unsubscribe(ws);
          globalSubscribers.add(ws);
          const ack = JSON.stringify({ type: 'subscribed_all' });
          safeSend(ws, ack, Buffer.byteLength(ack, 'utf8'));
        } else {
          // Unknown message type: safely ignore, count toward abuse threshold
          recordInvalid();
        }
      });

      ws.on('close', () => {
        unsubscribe(ws);
      });
    });

    if (heartbeatIntervalMs > 0) {
      heartbeatTimer = setInterval(() => {
        for (const socket of wss!.clients) {
          const ws = socket;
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
      wss!.close();
    });

    return wss;
  }

  function getStats() {
    return {
      activeConnections,
      pendingUpgrades,
      subscriptionsCount: subscriptions.size,
      globalSubscribersCount: globalSubscribers.size,
    };
  }

  return { attach, broadcastStopReport, broadcastReportRemoved, getStats };
}

export function attachWebSocket(server: Server, options: WebSocketOptions = {}) {
  const hub = createWebSocketHub(options);
  const wss = hub.attach(server);
  return {
    wss,
    broadcastStopReport: hub.broadcastStopReport,
    broadcastReportRemoved: hub.broadcastReportRemoved,
  };
}
