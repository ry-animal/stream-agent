/**
 * useWebSocket — manages the raw WebSocket connection lifecycle.
 *
 * Responsibilities:
 *  1. Open a WS connection to the server.
 *  2. Parse incoming WSEnvelope frames and dispatch actions to Zustand.
 *  3. Reconnect automatically on close/error with exponential backoff + jitter.
 *  4. Expose a `send` function for typed outbound messages.
 *
 * Why exponential backoff?
 *  If many clients reconnect simultaneously after a server restart they would
 *  create a "thundering herd" — all hammering the server at the same instant.
 *  Jitter (±20% randomisation) spreads the load across a window of time.
 *
 * Reconnect algorithm:
 *   delay = min(INITIAL * FACTOR^attempt, MAX) * (0.8 + random()*0.4)
 *
 * note: This is a production-grade lifecycle that handles:
 *  - graceful close (code 1000) — no reconnect needed
 *  - abnormal close — reconnect
 *  - network errors — reconnect
 *  - React StrictMode double-mount — cleanup on effect teardown
 */

import { useCallback, useEffect, useRef } from "react";
import { randomUUID } from "../utils/uuid.js";
import type { ClientEvents, ServerEvents, WSEnvelope } from "@stream-agent/shared";
import { DEFAULT_WS_URL, WS_RECONNECT } from "@stream-agent/shared";
import { useChatStore } from "../stores/chat-store.js";
import { useMetricsStore } from "../stores/metrics-store.js";

/** The send function exposed to consumers. */
export type WSSend = <K extends keyof ClientEvents>(
  type: K,
  conversationId: string,
  payload: ClientEvents[K]
) => void;

export function useWebSocket(): { send: WSSend } {
  const socketRef = useRef<WebSocket | null>(null);
  const attemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);

  const {
    addMessage,
    appendChunk,
    commitStream,
    setAgentStatus,
    setConnectionStatus,
    upsertConversation,
  } = useChatStore();

  const setMetricsSnapshot = useMetricsStore((s) => s.setSnapshot);

  /** Dispatch an incoming server envelope to the appropriate Zustand action. */
  const handleEnvelope = useCallback(
    (envelope: WSEnvelope) => {
      const type = envelope.type as keyof ServerEvents;

      switch (type) {
        case "server:message:received": {
          const p = envelope.payload as ServerEvents["server:message:received"];
          addMessage(p.message);
          break;
        }
        case "server:agent:stream:chunk": {
          const p =
            envelope.payload as ServerEvents["server:agent:stream:chunk"];
          appendChunk(p.chunk, p.messageId);
          break;
        }
        case "server:agent:stream:complete": {
          const p =
            envelope.payload as ServerEvents["server:agent:stream:complete"];
          commitStream(p.message);
          break;
        }
        case "server:agent:status": {
          const p = envelope.payload as ServerEvents["server:agent:status"];
          setAgentStatus(p.status);
          break;
        }
        case "server:conversation:updated": {
          const p =
            envelope.payload as ServerEvents["server:conversation:updated"];
          upsertConversation(p.conversation);
          break;
        }
        case "server:metrics:snapshot": {
          const p = envelope.payload as ServerEvents["server:metrics:snapshot"];
          setMetricsSnapshot(p.metrics);
          break;
        }
        case "server:error": {
          const p = envelope.payload as ServerEvents["server:error"];
          console.error("[WS] Server error:", p.code, p.message);
          break;
        }
      }
    },
    [addMessage, appendChunk, commitStream, setAgentStatus, setMetricsSnapshot, upsertConversation]
  );

  /** Calculate the next reconnect delay with jitter. */
  const getReconnectDelay = useCallback((): number => {
    const base = Math.min(
      WS_RECONNECT.INITIAL_DELAY_MS *
        Math.pow(WS_RECONNECT.BACKOFF_FACTOR, attemptRef.current),
      WS_RECONNECT.MAX_DELAY_MS
    );
    // Add ±20% jitter to spread reconnect load.
    const jitter = base * (0.8 + Math.random() * 0.4);
    return Math.round(jitter);
  }, []);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;

    const wsUrl = import.meta.env["VITE_WS_URL"] ?? DEFAULT_WS_URL;
    setConnectionStatus(attemptRef.current === 0 ? "connecting" : "reconnecting");

    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      attemptRef.current = 0; // Reset backoff on successful connection.
      setConnectionStatus("connected");
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const envelope = JSON.parse(event.data) as WSEnvelope;
        handleEnvelope(envelope);
      } catch (err) {
        console.error("[WS] Failed to parse message:", err);
      }
    };

    ws.onclose = (event) => {
      socketRef.current = null;
      setConnectionStatus("disconnected");

      // Code 1000 = normal/intentional close; don't reconnect.
      if (event.code === 1000 || unmountedRef.current) return;

      const delay = getReconnectDelay();
      attemptRef.current++;
      reconnectTimerRef.current = setTimeout(connect, delay);
    };

    ws.onerror = () => {
      // The close event fires right after, which handles reconnect.
      // We log here for visibility.
      console.warn("[WS] Connection error on attempt", attemptRef.current);
    };
  }, [handleEnvelope, getReconnectDelay, setConnectionStatus]);

  // Mount: start the connection.
  useEffect(() => {
    unmountedRef.current = false;
    connect();

    return () => {
      // Cleanup: prevent reconnects and close the socket gracefully.
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close(1000, "Component unmounted");
      }
    };
    // connect is stable (wrapped in useCallback with no deps that change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Send a typed client event to the server. */
  const send: WSSend = useCallback(
    <K extends keyof ClientEvents>(
      type: K,
      conversationId: string,
      payload: ClientEvents[K]
    ) => {
      const ws = socketRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        console.warn("[WS] Cannot send — not connected");
        return;
      }
      const envelope: WSEnvelope<ClientEvents[K]> = {
        id: randomUUID(),
        type,
        conversationId,
        payload,
      };
      ws.send(JSON.stringify(envelope));
    },
    []
  );

  return { send };
}
