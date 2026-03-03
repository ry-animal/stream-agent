/**
 * @stream-agent/shared — barrel export.
 *
 * Import everything from "@stream-agent/shared" in consuming packages.
 * Tree-shaking via tsup's ESM output keeps unused types out of bundles.
 */

export type {
  Message,
  MessageRole,
  Conversation,
  AgentStatus,
} from "./types/message.js";

export type {
  ClientEvents,
  ClientPayload,
  InternalEvents,
  ServerEvents,
  ServerPayload,
  WSEnvelope,
} from "./types/events.js";

export type { IStateStore } from "./types/store.js";

export type {
  MetricsSnapshot,
  NodeTiming,
  PipelineRequestMetrics,
} from "./types/metrics.js";

export {
  ALL_CONV_KEY,
  CONV_KEY_PREFIX,
  CONV_MESSAGES_KEY,
  DEFAULT_API_URL,
  DEFAULT_WS_URL,
  MAX_HISTORY,
  MSG_KEY_PREFIX,
  WS_RECONNECT,
} from "./types/constants.js";
