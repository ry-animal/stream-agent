/**
 * useChat — the primary hook for chat components.
 *
 * Composes useWebSocket (connection lifecycle) + useChatStore (state) into a
 * single, clean API that components can consume without knowing about either.
 *
 * On mount:
 *  1. Opens WebSocket connection (via useWebSocket).
 *  2. Creates a new conversation on the server.
 *  3. Loads conversation history from REST API (if any).
 *
 * Exposes:
 *  - messages        — current conversation messages
 *  - streamingContent — live chunk accumulation for the typing bubble
 *  - agentStatus     — idle | thinking | streaming | error
 *  - connectionStatus — WS lifecycle state
 *  - sendMessage     — send a text message in the active conversation
 */

import { useCallback, useEffect, useRef } from "react";
import { randomUUID } from "../utils/uuid.js";
import { DEFAULT_API_URL } from "@stream-agent/shared";
import type { Message } from "@stream-agent/shared";
import { useChatStore } from "../stores/chat-store.js";
import { useWebSocket } from "./useWebSocket.js";

export function useChat() {
  const { send } = useWebSocket();
  const {
    messages,
    agentStatus,
    connectionStatus,
    streamingContent,
    streamingMessageId,
    activeConvId,
    setActiveConvId,
    loadMessages,
  } = useChatStore();

  // Track whether we've already created a conversation for this mount.
  const convCreatedRef = useRef(false);
  // Store the active conversation ID in a ref so callbacks don't close over stale values.
  const activeConvIdRef = useRef<string | null>(activeConvId);
  activeConvIdRef.current = activeConvId;

  /**
   * Create a conversation on the server and load any existing history.
   * Called once on mount, after the WS connection is established.
   */
  const initConversation = useCallback(async () => {
    if (convCreatedRef.current) return;
    convCreatedRef.current = true;

    const convId = randomUUID();
    setActiveConvId(convId);
    activeConvIdRef.current = convId;

    // Ask the server to create the conversation.
    send("client:conversation:create", convId, {
      title: `Chat ${new Date().toLocaleDateString()}`,
    });

    // Load any prior messages from the REST endpoint (empty on first visit).
    try {
      const apiBase = import.meta.env["VITE_API_URL"] ?? DEFAULT_API_URL;
      const res = await fetch(`${apiBase}/api/conversations/${convId}/messages`);
      if (res.ok) {
        const history = (await res.json()) as Message[];
        if (history.length > 0) loadMessages(history);
      }
    } catch {
      // Non-fatal — history is nice-to-have, not required.
    }
  }, [send, setActiveConvId, loadMessages]);

  // Kick off conversation creation once connected.
  useEffect(() => {
    if (connectionStatus === "connected" && !convCreatedRef.current) {
      void initConversation();
    }
  }, [connectionStatus, initConversation]);

  /** Send a user chat message in the active conversation. */
  const sendMessage = useCallback(
    (content: string) => {
      const convId = activeConvIdRef.current;
      if (!convId) {
        console.warn("[useChat] No active conversation — message dropped");
        return;
      }
      send("client:message:send", convId, { content });
    },
    [send]
  );

  return {
    messages,
    streamingContent,
    streamingMessageId,
    agentStatus,
    connectionStatus,
    sendMessage,
  };
}
