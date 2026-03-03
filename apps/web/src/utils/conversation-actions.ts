/**
 * Standalone conversation management functions.
 *
 * These use Zustand's outside-React API (useChatStore.getState()) so they can
 * be called from both useChat (inside a component) and AppShell (top-level).
 *
 * They are not hooks — they take an explicit `send` argument so callers control
 * which WS connection is used.
 */

import { randomUUID } from "./uuid.js";
import { DEFAULT_API_URL } from "@stream-agent/shared";
import type { Conversation, Message } from "@stream-agent/shared";
import type { WSSend } from "../hooks/useWebSocket.js";
import { useChatStore } from "../stores/chat-store.js";

const ACTIVE_CONV_KEY = "activeConvId";

// ── localStorage helpers ──────────────────────────────────────────────────────

export function readStoredConvId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CONV_KEY);
  } catch {
    return null;
  }
}

export function writeStoredConvId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_CONV_KEY, id);
  } catch {
    // Non-fatal — storage may be unavailable in private mode.
  }
}

// ── Conversation list ─────────────────────────────────────────────────────────

/** Fetch all conversations from REST and load them into the store. */
export async function loadConversationList(): Promise<void> {
  const apiBase = import.meta.env["VITE_API_URL"] ?? DEFAULT_API_URL;
  try {
    const res = await fetch(`${apiBase}/api/conversations`);
    if (res.ok) {
      const convs = (await res.json()) as Conversation[];
      useChatStore.getState().setConversations(convs);
    }
  } catch {
    // Non-fatal.
  }
}

// ── Message history ───────────────────────────────────────────────────────────

async function loadMessagesForConv(convId: string): Promise<void> {
  const apiBase = import.meta.env["VITE_API_URL"] ?? DEFAULT_API_URL;
  try {
    const res = await fetch(`${apiBase}/api/conversations/${convId}/messages`);
    if (res.ok) {
      const msgs = (await res.json()) as Message[];
      if (msgs.length > 0) useChatStore.getState().loadMessages(msgs);
    }
  } catch {
    // Non-fatal.
  }
}

// ── Switch conversation ───────────────────────────────────────────────────────

/**
 * Switch the active conversation:
 *  1. Update Zustand (clears message history, sets activeConvId).
 *  2. Persist to localStorage.
 *  3. Load message history from REST.
 *  4. Notify the server so it updates its connectionConvMap.
 */
export async function switchConversation(convId: string, send: WSSend): Promise<void> {
  useChatStore.getState().setActiveConvId(convId);
  writeStoredConvId(convId);
  await loadMessagesForConv(convId);
  send("client:conversation:switch", convId, { conversationId: convId });
}

// ── Create new conversation ───────────────────────────────────────────────────

/**
 * Create a brand-new conversation:
 *  1. Generate a UUID.
 *  2. Update Zustand + localStorage.
 *  3. Ask the server to create it (fires server:conversation:updated back).
 */
export function createNewConversation(send: WSSend): string {
  const convId = randomUUID();
  useChatStore.getState().setActiveConvId(convId);
  writeStoredConvId(convId);
  send("client:conversation:create", convId, {
    title: `Chat ${new Date().toLocaleDateString()}`,
  });
  return convId;
}
