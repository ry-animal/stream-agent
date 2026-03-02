/**
 * REST routes for conversation history.
 *
 * These exist so the frontend can load prior history on page load without
 * waiting for a WebSocket exchange.  They also make it easy to build a
 * history sidebar or search feature later.
 *
 * GET /api/conversations                    → Conversation[]
 * GET /api/conversations/:id/messages       → Message[]
 */

import type { FastifyInstance } from "fastify";
import type { IStateStore, Message, Conversation } from "@stream-agent/shared";
import {
  ALL_CONV_KEY,
  CONV_KEY_PREFIX,
  CONV_MESSAGES_KEY,
  MAX_HISTORY,
  MSG_KEY_PREFIX,
} from "@stream-agent/shared";

export interface ConversationRoutesOptions {
  store: IStateStore;
}

export async function conversationRoutes(
  fastify: FastifyInstance,
  opts: ConversationRoutesOptions
): Promise<void> {
  const { store } = opts;

  /** List all conversations (most recent first). */
  fastify.get("/api/conversations", async (_req, reply) => {
    const ids = await store.lrange(ALL_CONV_KEY, 0, -1);

    const conversations: Conversation[] = [];
    for (const id of ids) {
      const hash = await store.hgetall(`${CONV_KEY_PREFIX}${id}`);
      if (hash["id"]) {
        conversations.push(hash as unknown as Conversation);
      }
    }

    // Return newest first — most UIs want reverse chronological order.
    await reply.send(conversations.reverse());
  });

  /** Get all messages for a specific conversation. */
  fastify.get<{ Params: { id: string } }>(
    "/api/conversations/:id/messages",
    async (req, reply) => {
      const { id } = req.params;

      const messageIds = await store.lrange(
        CONV_MESSAGES_KEY(id),
        0,
        MAX_HISTORY - 1
      );

      const messages: Message[] = [];
      for (const msgId of messageIds) {
        const raw = await store.get(`${MSG_KEY_PREFIX}${msgId}`);
        if (raw) {
          messages.push(JSON.parse(raw) as Message);
        }
      }

      await reply.send(messages);
    }
  );
}
