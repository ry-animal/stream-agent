/**
 * Zustand chat store — the single source of truth for all UI state.
 *
 * Why Zustand?
 *  - Minimal boilerplate compared to Redux.
 *  - No context providers required — components subscribe directly.
 *  - Stores are plain objects + setter functions; easy to test.
 *  - Built-in support for slices and middleware (devtools, immer, persist).
 *
 * State shape:
 *  - messages          — all messages in the active conversation (chronological)
 *  - conversations     — all known conversations (from REST /api/conversations)
 *  - activeConvId      — which conversation is currently displayed
 *  - agentStatus       — idle | thinking | streaming | error
 *  - connectionStatus  — WebSocket lifecycle state
 *  - streamingContent  — accumulates in-flight chunk text until complete
 *
 * Streaming pattern:
 *  When a `server:agent:stream:chunk` arrives:
 *    1. appendChunk() adds to streamingContent.
 *  When `server:agent:stream:complete` arrives:
 *    2. commitStream() pushes the completed message into messages[].
 *    3. streamingContent resets to "".
 *  The ChatWindow renders both messages[] AND a live "typing" bubble fed by
 *  streamingContent — giving the user real-time feedback.
 */

import { create } from "zustand";
import type { AgentStatus, Conversation, Message } from "@stream-agent/shared";

export type ConnectionStatus =
  | "connecting"
  | "connected"
  | "disconnected"
  | "reconnecting";

interface ChatState {
  // ── Data ──────────────────────────────────────────────────────────────
  messages: Message[];
  conversations: Conversation[];
  activeConvId: string | null;

  // ── Status ────────────────────────────────────────────────────────────
  agentStatus: AgentStatus;
  connectionStatus: ConnectionStatus;
  /** Partial response text accumulating from stream chunks. */
  streamingContent: string;
  /** The messageId of the in-progress assistant message. */
  streamingMessageId: string | null;

  // ── Actions ───────────────────────────────────────────────────────────

  /** Add a fully formed message (user echo or committed assistant message). */
  addMessage: (message: Message) => void;

  /** Append a streaming chunk to streamingContent. */
  appendChunk: (chunk: string, messageId: string) => void;

  /**
   * Commit the completed assistant message and reset streaming state.
   * The message replaces the live streaming bubble with a permanent entry.
   */
  commitStream: (message: Message) => void;

  /** Set the agent lifecycle status. */
  setAgentStatus: (status: AgentStatus) => void;

  /** Set the WebSocket connection lifecycle status. */
  setConnectionStatus: (status: ConnectionStatus) => void;

  /** Replace the conversation list (typically after a REST load). */
  setConversations: (conversations: Conversation[]) => void;

  /** Upsert a single conversation (create or update). */
  upsertConversation: (conversation: Conversation) => void;

  /** Switch the active conversation and clear message history for the new view. */
  setActiveConvId: (id: string | null) => void;

  /** Load messages fetched from REST history into the store. */
  loadMessages: (messages: Message[]) => void;

  /** Clear everything (e.g. on disconnect + reconnect to a fresh session). */
  reset: () => void;
}

const initialState = {
  messages: [],
  conversations: [],
  activeConvId: null,
  agentStatus: "idle" as AgentStatus,
  connectionStatus: "connecting" as ConnectionStatus,
  streamingContent: "",
  streamingMessageId: null,
};

export const useChatStore = create<ChatState>((set) => ({
  ...initialState,

  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),

  appendChunk: (chunk, messageId) =>
    set((state) => ({
      streamingContent: state.streamingContent + chunk,
      streamingMessageId: messageId,
    })),

  commitStream: (message) =>
    set((state) => ({
      // Replace any existing entry with this id, or append if new.
      messages: state.messages.some((m) => m.id === message.id)
        ? state.messages.map((m) => (m.id === message.id ? message : m))
        : [...state.messages, message],
      streamingContent: "",
      streamingMessageId: null,
    })),

  setAgentStatus: (status) => set({ agentStatus: status }),

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  setConversations: (conversations) => set({ conversations }),

  upsertConversation: (conversation) =>
    set((state) => {
      const exists = state.conversations.some((c) => c.id === conversation.id);
      return {
        conversations: exists
          ? state.conversations.map((c) =>
              c.id === conversation.id ? conversation : c
            )
          : [...state.conversations, conversation],
      };
    }),

  setActiveConvId: (id) => set({ activeConvId: id, messages: [] }),

  loadMessages: (messages) => set({ messages }),

  reset: () => set(initialState),
}));
