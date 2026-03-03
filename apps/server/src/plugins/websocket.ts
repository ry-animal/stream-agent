/**
 * WebSocket Fastify plugin — the bridge between the wire and the event bus.
 *
 * Responsibilities:
 *  1. Register the `/ws` WebSocket route.
 *  2. Assign each connection a unique `connectionId`.
 *  3. Parse incoming WSEnvelope frames and emit them onto the TypedEventBus.
 *  4. Subscribe to outbound agent/store events and forward them to the correct
 *     client socket (matched by connectionId).
 *  5. Clean up listeners when a connection closes.
 *
 * What this plugin does NOT do:
 *  - It does not call the agent directly.
 *  - It does not touch the state store directly.
 *  - All business logic lives in AgentService; all state in InMemoryStateStore.
 *
 * This separation means:
 *  - You can test AgentService with a mock bus — no live WebSocket needed.
 *  - You can swap @fastify/websocket for Socket.IO or raw ws without touching
 *    agent or store code.
 */

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import type {
  ClientEvents,
  Conversation,
  IStateStore,
  Message,
  WSEnvelope,
} from "@stream-agent/shared";
import {
  ALL_CONV_KEY,
  CONV_KEY_PREFIX,
  CONV_MESSAGES_KEY,
  MSG_KEY_PREFIX,
} from "@stream-agent/shared";
import type { TypedEventBus } from "../services/event-bus.js";
import type { MetricsService } from "../services/metrics.js";
import type { WebSocket } from "ws";

/** Plugin options injected from index.ts */
export interface WebSocketPluginOptions {
  store: IStateStore;
  bus: TypedEventBus;
  metrics?: MetricsService;
}

/**
 * The plugin is wrapped with fastify-plugin so it does not create an isolated
 * Fastify scope — its decorators and routes are visible at the root level.
 */
export const websocketPlugin = fp(
  async (fastify: FastifyInstance, opts: WebSocketPluginOptions) => {
    const { store, bus, metrics } = opts;

    /** Map of connectionId → active WebSocket, used to route agent events. */
    const connections = new Map<string, WebSocket>();

    // ── Outbound: agent events → client sockets ──────────────────────────

    // Forward streaming chunks to the right client.
    const onChunk = (payload: {
      chunk: string;
      messageId: string;
      conversationId: string;
      connectionId: string;
      traceId: string;
    }) => {
      fastify.log.info(
        { traceId: payload.traceId, connectionId: payload.connectionId, type: "server:agent:stream:chunk" },
        "ws:send"
      );
      sendToConnection(connections, payload.connectionId, {
        id: randomUUID(),
        type: "server:agent:stream:chunk",
        conversationId: payload.conversationId,
        payload: { chunk: payload.chunk, messageId: payload.messageId },
      });
    };
    bus.on("agent:stream:chunk", onChunk);

    // Forward completed assistant message.
    const onComplete = (payload: { message: Message; connectionId: string; traceId: string }) => {
      fastify.log.info(
        { traceId: payload.traceId, connectionId: payload.connectionId, type: "server:agent:stream:complete" },
        "ws:send"
      );
      sendToConnection(connections, payload.connectionId, {
        id: randomUUID(),
        type: "server:agent:stream:complete",
        conversationId: payload.message.conversationId,
        payload: { message: payload.message },
      });
    };
    bus.on("agent:stream:complete", onComplete);

    // Forward agent status updates.
    const onStatus = (payload: {
      status: string;
      connectionId: string;
      traceId: string;
    }) => {
      fastify.log.info(
        { traceId: payload.traceId, connectionId: payload.connectionId, type: "server:agent:status" },
        "ws:send"
      );
      // We need the conversationId for the envelope; look it up from a stored
      // mapping — simplest approach is to track it per connection.
      const convId = connectionConvMap.get(payload.connectionId) ?? "";
      sendToConnection(connections, payload.connectionId, {
        id: randomUUID(),
        type: "server:agent:status",
        conversationId: convId,
        payload: { status: payload.status },
      });
    };
    bus.on("agent:status:changed", onStatus);

    // Broadcast metrics snapshots to ALL connected clients.
    const onMetricsBroadcast = (payload: { metrics: import("@stream-agent/shared").MetricsSnapshot }) => {
      const envelope: WSEnvelope = {
        id: randomUUID(),
        type: "server:metrics:snapshot",
        conversationId: "",
        payload: { metrics: payload.metrics },
      };
      const data = JSON.stringify(envelope);
      for (const socket of connections.values()) {
        if (socket.readyState === 1) {
          socket.send(data);
        }
      }
    };
    bus.on("metrics:broadcast", onMetricsBroadcast);

    /** Tracks connectionId → active conversationId (set on first message). */
    const connectionConvMap = new Map<string, string>();

    // ── WebSocket route ───────────────────────────────────────────────────

    fastify.get(
      "/ws",
      { websocket: true },
      (socket: WebSocket, _req) => {
        const connectionId = randomUUID();
        connections.set(connectionId, socket);
        metrics?.setActiveConnections(connections.size);

        fastify.log.info({ connectionId }, "WebSocket client connected");

        socket.on("message", (raw) => {
          void handleMessage(raw.toString(), connectionId, socket);
        });

        socket.on("close", () => {
          fastify.log.info({ connectionId }, "WebSocket client disconnected");
          connections.delete(connectionId);
          connectionConvMap.delete(connectionId);
          metrics?.setActiveConnections(connections.size);
        });

        socket.on("error", (err) => {
          fastify.log.error({ connectionId, err }, "WebSocket error");
        });
      }
    );

    // ── Message handler ───────────────────────────────────────────────────

    async function handleMessage(
      raw: string,
      connectionId: string,
      socket: WebSocket
    ): Promise<void> {
      let envelope: WSEnvelope;
      try {
        envelope = JSON.parse(raw) as WSEnvelope;
      } catch {
        sendToSocket(socket, {
          id: randomUUID(),
          type: "server:error",
          conversationId: "",
          payload: { code: "PARSE_ERROR", message: "Invalid JSON envelope" },
        });
        return;
      }

      const { type, conversationId, payload } = envelope;
      const traceId = envelope.id;

      fastify.log.info({ traceId, connectionId, type }, "ws:recv");

      switch (type as keyof ClientEvents) {
        case "client:conversation:create": {
          const p = payload as ClientEvents["client:conversation:create"];
          // Use the client-supplied conversationId so the server's stored UUID
          // matches what the client already set as activeConvId. If no id was
          // provided in the envelope fall back to generating one.
          const conversation = await createConversation(conversationId || undefined, p.title);
          connectionConvMap.set(connectionId, conversation.id);
          // Notify event bus so other subscribers (e.g. analytics) can react.
          bus.emit("store:conversation:created", { conversation, connectionId, traceId });
          // Echo the new conversation back to the client.
          sendToSocket(socket, {
            id: randomUUID(),
            type: "server:conversation:updated",
            conversationId: conversation.id,
            payload: { conversation },
          });
          break;
        }

        case "client:message:send": {
          const p = payload as ClientEvents["client:message:send"];
          if (!conversationId) {
            sendToSocket(socket, {
              id: randomUUID(),
              type: "server:error",
              conversationId: "",
              payload: {
                code: "MISSING_CONV_ID",
                message: "conversationId is required to send a message",
              },
            });
            return;
          }

          connectionConvMap.set(connectionId, conversationId);

          const message = await persistUserMessage(p.content, conversationId);

          // Echo the user's message back so the client can render it.
          sendToSocket(socket, {
            id: randomUUID(),
            type: "server:message:received",
            conversationId,
            payload: { message },
          });

          // Notify the agent (via event bus) — agent handles its own response.
          bus.emit("store:message:added", { message, connectionId, traceId });
          break;
        }

        case "client:conversation:switch": {
          connectionConvMap.set(connectionId, conversationId);
          break;
        }

        default:
          sendToSocket(socket, {
            id: randomUUID(),
            type: "server:error",
            conversationId: conversationId ?? "",
            payload: {
              code: "UNKNOWN_EVENT",
              message: `Unknown event type: ${String(type)}`,
            },
          });
      }
    }

    // ── Store helpers ─────────────────────────────────────────────────────

    async function persistUserMessage(
      content: string,
      conversationId: string
    ): Promise<Message> {
      const message: Message = {
        id: randomUUID(),
        conversationId,
        role: "user",
        content,
        createdAt: new Date().toISOString(),
      };
      await store.set(`${MSG_KEY_PREFIX}${message.id}`, JSON.stringify(message));
      await store.rpush(CONV_MESSAGES_KEY(conversationId), message.id);
      // Update the conversation's updatedAt timestamp.
      await store.hset(
        `${CONV_KEY_PREFIX}${conversationId}`,
        "updatedAt",
        message.createdAt
      );
      return message;
    }

    async function createConversation(id?: string, title?: string): Promise<Conversation> {
      const now = new Date().toISOString();
      const conversation: Conversation = {
        id: id ?? randomUUID(),
        title: title ?? `Chat ${new Date().toLocaleDateString()}`,
        createdAt: now,
        updatedAt: now,
      };
      // Persist as a hash — each field is independently updatable.
      await store.hset(
        `${CONV_KEY_PREFIX}${conversation.id}`,
        "id",
        conversation.id
      );
      await store.hset(
        `${CONV_KEY_PREFIX}${conversation.id}`,
        "title",
        conversation.title
      );
      await store.hset(
        `${CONV_KEY_PREFIX}${conversation.id}`,
        "createdAt",
        conversation.createdAt
      );
      await store.hset(
        `${CONV_KEY_PREFIX}${conversation.id}`,
        "updatedAt",
        conversation.updatedAt
      );
      // Track the ID in the global conversations list.
      await store.rpush(ALL_CONV_KEY, conversation.id);
      return conversation;
    }
  }
);

// ── Socket send helpers ─────────────────────────────────────────────────────

function sendToSocket(socket: WebSocket, envelope: WSEnvelope): void {
  if (socket.readyState === 1 /* OPEN */) {
    socket.send(JSON.stringify(envelope));
  }
}

function sendToConnection(
  connections: Map<string, WebSocket>,
  connectionId: string,
  envelope: WSEnvelope
): void {
  const socket = connections.get(connectionId);
  if (socket) sendToSocket(socket, envelope);
}
