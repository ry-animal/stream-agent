/**
 * useChat — the primary hook for chat components.
 *
 * Composes WebSocketContext (send function) + useChatStore (state) into a
 * single, clean API that components can consume without knowing about either.
 *
 * On mount:
 *  1. Gets the WS send function from context (connection managed by AppShell).
 *  2. Checks localStorage for a persisted conversation ID.
 *     - Found  → switch to it (load history, notify server).
 *     - Not found → create a new conversation.
 *  3. Loads the conversation list from REST.
 *
 * Exposes:
 *  - messages              — current conversation messages
 *  - streamingContent      — live chunk accumulation for the typing bubble
 *  - agentStatus           — idle | thinking | streaming | error
 *  - connectionStatus      — WS lifecycle state
 *  - conversations         — all known conversations
 *  - activeConvId          — the active conversation ID
 *  - sendMessage           — send a text message in the active conversation
 *  - switchConversation    — switch to an existing conversation
 *  - createNewConversation — start a fresh conversation
 */

import { useCallback, useEffect, useRef } from "react";
import { useChatStore } from "../stores/chat-store.js";
import { useWSSend } from "../contexts/WebSocketContext.js";
import {
  readStoredConvId,
  switchConversation as switchConv,
  createNewConversation as createConv,
} from "../utils/conversation-actions.js";

/**
 * Module-level flag — survives component remounts and React StrictMode's
 * double-invoke in dev. Ensures initSession runs at most once per page load.
 */
let sessionInitialised = false;

export function useChat() {
  const send = useWSSend();
  const {
    messages,
    agentStatus,
    connectionStatus,
    streamingContent,
    streamingMessageId,
    activeConvId,
    conversations,
  } = useChatStore();

  const activeConvIdRef = useRef<string | null>(activeConvId);
  activeConvIdRef.current = activeConvId;

  /** Initialise conversation session once the WS connection is established. */
  const initSession = useCallback(async () => {
    if (sessionInitialised) return;
    sessionInitialised = true;

    const storedId = readStoredConvId();
    if (storedId) {
      // Resume existing conversation — loads history + notifies server.
      await switchConv(storedId, send);
    } else {
      // No prior session — create a fresh conversation.
      createConv(send);
    }
  }, [send]);

  useEffect(() => {
    if (connectionStatus === "connected" && !sessionInitialised) {
      void initSession();
    }
  }, [connectionStatus, initSession]);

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

  const switchConversation = useCallback(
    (convId: string) => switchConv(convId, send),
    [send]
  );

  const createNewConversation = useCallback(
    () => createConv(send),
    [send]
  );

  return {
    messages,
    streamingContent,
    streamingMessageId,
    agentStatus,
    connectionStatus,
    conversations,
    activeConvId,
    sendMessage,
    switchConversation,
    createNewConversation,
  };
}
