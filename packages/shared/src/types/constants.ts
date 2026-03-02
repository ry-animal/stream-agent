/**
 * Shared constants used by both server and client.
 *
 * Keeping these here prevents magic strings from drifting between packages.
 */

/** Default WebSocket endpoint — overridden by VITE_WS_URL on the client. */
export const DEFAULT_WS_URL = "ws://localhost:3001/ws";

/** Default REST API base URL — overridden by VITE_API_URL on the client. */
export const DEFAULT_API_URL = "http://localhost:3001";

/** Key prefix for message objects in the state store. */
export const MSG_KEY_PREFIX = "msg:";

/** Key prefix for conversation hashes in the state store. */
export const CONV_KEY_PREFIX = "conv:";

/** List key template for a conversation's message IDs (chronological). */
export const CONV_MESSAGES_KEY = (convId: string) => `conv:${convId}:messages`;

/** Set key for all known conversation IDs. */
export const ALL_CONV_KEY = "conversations";

/** Maximum messages to return from history endpoints. */
export const MAX_HISTORY = 100;

/** Reconnect timing constants (used by the frontend WebSocket hook). */
export const WS_RECONNECT = {
  /** Initial delay in ms before first reconnect attempt. */
  INITIAL_DELAY_MS: 500,
  /** Each attempt multiplies the delay by this factor. */
  BACKOFF_FACTOR: 2,
  /** Maximum delay cap in ms. */
  MAX_DELAY_MS: 30_000,
  /** Max consecutive attempts before giving up (0 = infinite). */
  MAX_ATTEMPTS: 0,
} as const;
