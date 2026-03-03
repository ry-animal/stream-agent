/**
 * Event type maps and the WebSocket envelope format.
 *
 * Design principle: use TypeScript mapped types so that every event name is a
 * literal string key and its payload shape is statically enforced.  If you
 * typo an event name the compiler catches it before runtime.
 *
 * Three event namespaces:
 *  - ClientEvents   — messages the browser sends to the server over WS
 *  - ServerEvents   — messages the server sends to the browser over WS
 *  - InternalEvents — messages that flow only inside the server on the EventBus
 *                     (never sent over the wire)
 */

import type { AgentStatus, Conversation, Message } from "./message.js";
import type { MetricsSnapshot, PipelineRequestMetrics } from "./metrics.js";

// ─── Client → Server ────────────────────────────────────────────────────────

/**
 * Map of event type → payload shape for messages the client sends.
 * Used to type-check both the sender (useChat hook) and the receiver
 * (WebSocket plugin).
 */
export type ClientEvents = {
  /** User submits a new chat message. */
  "client:message:send": {
    content: string;
  };
  /** Client requests a new conversation thread to be created. */
  "client:conversation:create": {
    title?: string;
  };
  /** Client is switching to an existing conversation (updates server-side mapping). */
  "client:conversation:switch": {
    conversationId: string;
  };
};

// ─── Server → Client ────────────────────────────────────────────────────────

/**
 * Map of event type → payload shape for messages the server sends.
 */
export type ServerEvents = {
  /** Echo back the user message after persisting it. */
  "server:message:received": {
    message: Message;
  };
  /** A chunk of the agent's streaming response. */
  "server:agent:stream:chunk": {
    chunk: string;
    messageId: string;
  };
  /** The agent's response is complete; payload contains the full message. */
  "server:agent:stream:complete": {
    message: Message;
  };
  /** Agent lifecycle update (idle → thinking → streaming → idle). */
  "server:agent:status": {
    status: AgentStatus;
  };
  /** A conversation was created or updated. */
  "server:conversation:updated": {
    conversation: Conversation;
  };
  /** Something went wrong on the server. */
  "server:error": {
    code: string;
    message: string;
  };
  /** Periodic metrics snapshot for the dashboard. */
  "server:metrics:snapshot": {
    metrics: MetricsSnapshot;
  };
};

// ─── Internal (server-only EventBus) ────────────────────────────────────────

/**
 * Events that flow exclusively on the server-side TypedEventBus.
 * The WebSocket plugin translates between wire frames ↔ internal events.
 *
 * Separating internal from wire events makes it easy to change the wire
 * protocol without touching the agent or state store, and vice versa.
 */
export type InternalEvents = {
  // ── Inbound (WS plugin → Agent / Store) ──────────────────────────────────
  /** A user message arrived from a client connection. */
  "store:message:added": {
    message: Message;
    /** The WS connection ID so the agent can route its response back. */
    connectionId: string;
    traceId: string;
  };
  /** A new conversation was created. */
  "store:conversation:created": {
    conversation: Conversation;
    connectionId: string;
    traceId: string;
  };

  // ── Outbound (Agent → WS plugin) ─────────────────────────────────────────
  /** Agent is emitting a chunk — WS plugin forwards to the client. */
  "agent:stream:chunk": {
    chunk: string;
    messageId: string;
    conversationId: string;
    connectionId: string;
    traceId: string;
  };
  /** Agent finished streaming — WS plugin sends the completed message. */
  "agent:stream:complete": {
    message: Message;
    connectionId: string;
    traceId: string;
  };
  /** Agent lifecycle changed. */
  "agent:status:changed": {
    status: AgentStatus;
    connectionId: string;
    traceId: string;
  };
  /** A pipeline request completed — emitted by LangGraphAgentService. */
  "agent:pipeline:completed": {
    metrics: PipelineRequestMetrics;
  };
  /** MetricsService wants to broadcast a snapshot to all WS clients. */
  "metrics:broadcast": {
    metrics: MetricsSnapshot;
  };
};

// ─── Wire Envelope ───────────────────────────────────────────────────────────

/**
 * Every WebSocket message is wrapped in this envelope.
 *
 * Why an envelope instead of raw payloads?
 * - `id` enables request/response correlation (client can match ack to send).
 * - `type` acts as a discriminant for exhaustive switch handling.
 * - `conversationId` is always present so every handler knows its context.
 *
 * @template T - The payload type; defaults to `unknown` for safe parsing.
 */
export type WSEnvelope<T = unknown> = {
  /** Client-generated UUID for correlation (UUID v4 recommended). */
  id: string;
  /** Discriminant string matching a key in ClientEvents or ServerEvents. */
  type: keyof ClientEvents | keyof ServerEvents;
  conversationId: string;
  payload: T;
};

/** Helper to extract the payload type for a given event key. */
export type ClientPayload<K extends keyof ClientEvents> = ClientEvents[K];
export type ServerPayload<K extends keyof ServerEvents> = ServerEvents[K];
