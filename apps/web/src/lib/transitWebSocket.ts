import { computeReconnectDelayMs, WS_HEALTHY_CONNECTION_MS } from './wsReconnect';

export type TransitWebSocketDisconnectReason = 'close' | 'error' | 'connect_error' | 'offline';

export type WebSocketLike = Pick<
  WebSocket,
  'readyState' | 'onopen' | 'onmessage' | 'onclose' | 'onerror' | 'send' | 'close'
>;

export type WebSocketConstructorLike = new (url: string) => WebSocketLike;

export interface EventTargetLike {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface DocumentLike extends EventTargetLike {
  readonly visibilityState?: string;
}

export interface NavigatorLike {
  readonly onLine?: boolean;
}

export interface TransitWebSocketControllerOptions {
  url: string;
  subscribeMessage: string;
  onConnectedChange: (connected: boolean) => void;
  onMessage: (data: unknown) => void;
  onReconnect?: () => void;
  onOpen?: () => void;
  onDisconnect?: (reason: TransitWebSocketDisconnectReason) => void;
  onVisibilityChange?: (
    visible: boolean,
    state: { online: boolean; socketActive: boolean }
  ) => void;
  onDispose?: () => void;
  WebSocketImpl?: WebSocketConstructorLike;
  windowTarget?: EventTargetLike | null;
  documentTarget?: DocumentLike | null;
  navigatorTarget?: NavigatorLike | null;
  computeDelay?: (attempt: number) => number;
  healthyConnectionMs?: number;
}

export interface TransitWebSocketController {
  start: () => void;
  dispose: () => void;
  isConnected: () => boolean;
  isSocketActive: () => boolean;
}

export function createTransitWebSocketController(
  options: TransitWebSocketControllerOptions
): TransitWebSocketController {
  const win =
    options.windowTarget !== undefined
      ? options.windowTarget
      : typeof window !== 'undefined'
        ? window
        : null;
  const doc =
    options.documentTarget !== undefined
      ? options.documentTarget
      : typeof document !== 'undefined'
        ? document
        : null;
  const nav =
    options.navigatorTarget !== undefined
      ? options.navigatorTarget
      : typeof navigator !== 'undefined'
        ? navigator
        : null;
  const SocketCtor =
    options.WebSocketImpl ?? (typeof WebSocket !== 'undefined' ? WebSocket : undefined);
  const computeDelay = options.computeDelay ?? computeReconnectDelayMs;
  const healthyConnectionMs = options.healthyConnectionMs ?? WS_HEALTHY_CONNECTION_MS;

  let ws: WebSocketLike | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let healthyTimer: ReturnType<typeof setTimeout> | null = null;
  let connectionGen = 0;
  let attempt = 0;
  let hasConnectedOnce = false;
  let needsResyncOnOpen = false;
  let connected = false;
  let started = false;
  let disposed = false;

  const isOnline = (): boolean => nav === null || nav.onLine !== false;
  const isTabVisible = (): boolean => doc === null || doc.visibilityState !== 'hidden';
  const isSocketActive = (): boolean => ws !== null && ws.readyState <= 1;

  const setConnected = (next: boolean) => {
    connected = next;
    options.onConnectedChange(next);
  };

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (healthyTimer !== null) {
      clearTimeout(healthyTimer);
      healthyTimer = null;
    }
  };

  const closeActiveSocket = () => {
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
  };

  const scheduleReconnect = () => {
    if (disposed || reconnectTimer !== null || !isOnline() || !isTabVisible()) {
      return;
    }
    const delay = computeDelay(attempt);
    attempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (disposed || !isOnline()) {
      setConnected(false);
      return;
    }
    if (isSocketActive()) {
      return;
    }
    if (!SocketCtor) {
      setConnected(false);
      return;
    }
    clearTimers();
    const gen = ++connectionGen;
    try {
      const socket = new SocketCtor(options.url);
      ws = socket;
      socket.onopen = () => {
        if (disposed || gen !== connectionGen || ws !== socket) return;
        setConnected(true);
        options.onOpen?.();
        try {
          socket.send(options.subscribeMessage);
        } catch {
          // Socket closed immediately after open; onclose will schedule retry
        }
        healthyTimer = setTimeout(() => {
          healthyTimer = null;
          if (!disposed && gen === connectionGen && ws === socket && socket.readyState === 1) {
            attempt = 0;
          }
        }, healthyConnectionMs);
        if (needsResyncOnOpen) {
          needsResyncOnOpen = false;
          options.onReconnect?.();
        }
        hasConnectedOnce = true;
      };
      socket.onmessage = (event) => {
        if (disposed || gen !== connectionGen || ws !== socket) return;
        options.onMessage(event.data);
      };
      socket.onclose = () => {
        if (disposed || gen !== connectionGen || ws !== socket) return;
        if (healthyTimer !== null) {
          clearTimeout(healthyTimer);
          healthyTimer = null;
        }
        ws = null;
        setConnected(false);
        if (hasConnectedOnce) {
          needsResyncOnOpen = true;
        }
        options.onDisconnect?.('close');
        scheduleReconnect();
      };
      socket.onerror = () => {
        if (disposed || gen !== connectionGen || ws !== socket) return;
        if (healthyTimer !== null) {
          clearTimeout(healthyTimer);
          healthyTimer = null;
        }
        setConnected(false);
        options.onDisconnect?.('error');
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
      setConnected(false);
      if (hasConnectedOnce) {
        needsResyncOnOpen = true;
      }
      options.onDisconnect?.('connect_error');
      scheduleReconnect();
    }
  };

  const handleOffline = () => {
    if (disposed) return;
    clearTimers();
    closeActiveSocket();
    setConnected(false);
    if (hasConnectedOnce) {
      needsResyncOnOpen = true;
    }
    options.onDisconnect?.('offline');
  };

  const handleOnline = () => {
    if (disposed) return;
    attempt = 0;
    if (!isSocketActive()) {
      clearTimers();
      connect();
    }
  };

  const handleVisibilityChange = () => {
    if (disposed) return;
    const visible = isTabVisible();
    const online = isOnline();
    const socketActive = isSocketActive();
    options.onVisibilityChange?.(visible, { online, socketActive });
    if (!visible || !online) {
      return;
    }
    if (!socketActive) {
      clearTimers();
      connect();
    }
  };

  const start = () => {
    if (disposed || started) return;
    started = true;
    connect();
    win?.addEventListener('offline', handleOffline);
    win?.addEventListener('online', handleOnline);
    doc?.addEventListener('visibilitychange', handleVisibilityChange);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    connected = false;
    if (started) {
      win?.removeEventListener('offline', handleOffline);
      win?.removeEventListener('online', handleOnline);
      doc?.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    clearTimers();
    closeActiveSocket();
    options.onDispose?.();
  };

  return {
    start,
    dispose,
    isConnected: () => connected,
    isSocketActive,
  };
}
