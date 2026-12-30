'use client';

import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '../lib/transitMeta';
import {
  createTransitWebSocketController,
  type TransitWebSocketDisconnectReason,
} from '../lib/transitWebSocket';

export interface UseTransitWebSocketOptions {
  url?: string;
  enabled?: boolean;
  subscribeMessage: string;
  onMessage: (data: unknown) => void;
  onReconnect?: () => void;
  onOpen?: () => void;
  onDisconnect?: (reason: TransitWebSocketDisconnectReason) => void;
  onVisibilityChange?: (
    visible: boolean,
    state: { online: boolean; socketActive: boolean }
  ) => void;
  onDispose?: () => void;
}

export function useTransitWebSocket({
  url = WS_URL,
  enabled = true,
  subscribeMessage,
  onMessage,
  onReconnect,
  onOpen,
  onDisconnect,
  onVisibilityChange,
  onDispose,
}: UseTransitWebSocketOptions): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const callbacksRef = useRef({
    onMessage,
    onReconnect,
    onOpen,
    onDisconnect,
    onVisibilityChange,
    onDispose,
  });

  useEffect(() => {
    callbacksRef.current = {
      onMessage,
      onReconnect,
      onOpen,
      onDisconnect,
      onVisibilityChange,
      onDispose,
    };
  }, [onMessage, onReconnect, onOpen, onDisconnect, onVisibilityChange, onDispose]);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }

    setConnected(false);
    const controller = createTransitWebSocketController({
      url,
      subscribeMessage,
      onConnectedChange: setConnected,
      onMessage: (data) => callbacksRef.current.onMessage(data),
      onReconnect: () => callbacksRef.current.onReconnect?.(),
      onOpen: () => callbacksRef.current.onOpen?.(),
      onDisconnect: (reason) => callbacksRef.current.onDisconnect?.(reason),
      onVisibilityChange: (visible, state) =>
        callbacksRef.current.onVisibilityChange?.(visible, state),
      onDispose: () => callbacksRef.current.onDispose?.(),
    });

    controller.start();
    return () => {
      controller.dispose();
    };
  }, [enabled, url, subscribeMessage]);

  return { connected };
}
