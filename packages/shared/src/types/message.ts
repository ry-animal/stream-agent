/**
 * Core domain types for messages and conversations.
 *
 * Keeping these in @stream-agent/shared means the server and client are guaranteed to
 * agree on the shape of every object that crosses the wire.
 */

/** Who sent a message: a human user or the AI assistant. */
export type MessageRole = "user" | "assistant";

/**
 * A single chat turn — the atomic unit of conversation history.
 * Stored in the state store under key `msg:{id}`.
 */
export type Message = {
  id: string;
  conversationId: string;
  role: MessageRole;
  /** Full text content of the message (accumulated from stream chunks on the client). */
  content: string;
  /** ISO 8601 timestamp — set by the server at creation time. */
  createdAt: string;
};

/**
 * A conversation groups related messages under a single thread.
 * Stored in the state store hash `conv:{id}`.
 */
export type Conversation = {
  id: string;
  title: string;
  createdAt: string;
  /** Updated whenever a new message is added. Used for sort order. */
  updatedAt: string;
};

/**
 * The agent's current lifecycle state.
 *
 * - idle      — waiting for a user message
 * - thinking  — processing the user message (before first chunk)
 * - streaming — emitting response chunks
 * - error     — something went wrong; client should show error UI
 */
export type AgentStatus = "idle" | "thinking" | "streaming" | "error";
