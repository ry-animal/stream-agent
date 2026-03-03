/**
 * LangGraphAgentService — drop-in replacement for AgentService.
 *
 * Uses a compiled LangGraph RAG pipeline (planner → retriever → synthesizer)
 * instead of spawning an MCP child process per message.
 *
 * Same constructor signature and start() contract as AgentService so the
 * rest of the server (EventBus, WS plugin, routes) remains unchanged.
 */

import { randomUUID } from "node:crypto";
import type { AIMessageChunk } from "@langchain/core/messages";
import type { IStateStore, Message } from "@stream-agent/shared";
import { CONV_MESSAGES_KEY, MSG_KEY_PREFIX } from "@stream-agent/shared";
import type { NodeTiming } from "@stream-agent/shared";
import type { TypedEventBus } from "./event-bus.js";
import { ragGraph } from "./langgraph/graph.js";
import type { RAGState } from "./langgraph/state.js";

export class LangGraphAgentService {
  private readonly store: IStateStore;
  private readonly bus: TypedEventBus;

  constructor(store: IStateStore, bus: TypedEventBus) {
    this.store = store;
    this.bus = bus;
  }

  /** Subscribe to events — call once during bootstrap. */
  start(): void {
    this.bus.on("store:message:added", (payload) => {
      void this.handleUserMessage(payload.message, payload.connectionId, payload.traceId);
    });
  }

  private async handleUserMessage(
    userMessage: Message,
    connectionId: string,
    traceId: string
  ): Promise<void> {
    const { conversationId } = userMessage;
    const messageId = randomUUID();
    const startTime = Date.now();
    let chunkCount = 0;
    let ttfcMs: number | null = null;
    let synthStartTime: number | null = null;
    let synthEndTime: number | null = null;

    // Per-node completion timestamps (relative to startTime).
    const nodeCompletionTimes = new Map<string, number>();

    // 1. Signal thinking.
    this.bus.emit("agent:status:changed", { status: "thinking", connectionId, traceId });

    // 2. Stream the graph with dual mode to get both tokens AND node updates.
    this.bus.emit("agent:status:changed", { status: "streaming", connectionId, traceId });

    let fullContent = "";
    // Captured from planner/retriever updates.
    let retrievalPaths: string[] = [];
    let retrievedChunkCount = 0;

    try {
      const stream = await ragGraph.stream(
        { userQuery: userMessage.content },
        { streamMode: ["messages", "updates"] }
      );

      for await (const event of stream) {
        // Dual-mode yields [eventType, eventData] tuples.
        const [eventType, eventData] = event as [string, unknown];

        if (eventType === "messages") {
          // eventData is [chunk, metadata].
          const [chunk, metadata] = eventData as [AIMessageChunk, { langgraph_node: string }];

          if (
            metadata.langgraph_node === "synthesizer" &&
            (chunk as AIMessageChunk).content
          ) {
            const text =
              typeof (chunk as AIMessageChunk).content === "string"
                ? ((chunk as AIMessageChunk).content as string)
                : "";

            if (text) {
              if (chunkCount === 0) {
                // First synthesizer chunk — record TTFC.
                ttfcMs = Date.now() - startTime;
                synthStartTime = Date.now();
              }
              fullContent += text;
              chunkCount++;
              this.bus.emit("agent:stream:chunk", {
                chunk: text,
                messageId,
                conversationId,
                connectionId,
                traceId,
              });
            }
          }
        } else if (eventType === "updates") {
          // eventData is { nodeName: nodeOutput }.
          const updates = eventData as Record<string, Partial<RAGState>>;
          const completedAt = Date.now();

          for (const [nodeName, nodeOutput] of Object.entries(updates)) {
            nodeCompletionTimes.set(nodeName, completedAt);

            if (nodeName === "planner" && nodeOutput.retrievalPaths) {
              retrievalPaths = nodeOutput.retrievalPaths as string[];
            }

            if (nodeName === "retriever" && nodeOutput.retrievedContext) {
              retrievedChunkCount = nodeOutput.retrievedContext.length;
            }

            if (nodeName === "synthesizer") {
              synthEndTime = completedAt;
            }
          }
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      fullContent = `I encountered an error processing your request: ${errorMsg}`;
    }

    const endTime = Date.now();

    // Build per-node timings from completion timestamps.
    // Node order is planner → retriever → synthesizer.
    // Start time of each node = completion time of the previous (or startTime for planner).
    const nodeOrder = ["planner", "retriever", "synthesizer"];
    const nodeTimings: NodeTiming[] = [];
    let prevTime = startTime;
    for (const node of nodeOrder) {
      const completedAt = nodeCompletionTimes.get(node);
      if (completedAt !== undefined) {
        nodeTimings.push({ node, durationMs: completedAt - prevTime });
        prevTime = completedAt;
      }
    }

    const tokensPerSecond =
      synthStartTime !== null && synthEndTime !== null && synthEndTime > synthStartTime
        ? Math.round(chunkCount / ((synthEndTime - synthStartTime) / 1000))
        : null;

    // 3. Persist the completed assistant message.
    const assistantMessage: Message = {
      id: messageId,
      conversationId,
      role: "assistant",
      content: fullContent,
      createdAt: new Date().toISOString(),
    };

    await this.persistMessage(assistantMessage);

    this.bus.emit("agent:stream:complete", { message: assistantMessage, connectionId, traceId });

    // 3b. Emit enriched pipeline metrics for the dashboard.
    this.bus.emit("agent:pipeline:completed", {
      metrics: {
        traceId,
        userQuery: userMessage.content,
        classification: retrievalPaths,
        retrievalPaths,
        chunkCount,
        durationMs: endTime - startTime,
        completedAt: new Date().toISOString(),
        ttfcMs,
        nodeTimings,
        tokensPerSecond,
        retrievedChunkCount,
      },
    });

    // 4. Back to idle.
    this.bus.emit("agent:status:changed", { status: "idle", connectionId, traceId });
  }

  private async persistMessage(message: Message): Promise<void> {
    await this.store.set(`${MSG_KEY_PREFIX}${message.id}`, JSON.stringify(message));
    await this.store.rpush(CONV_MESSAGES_KEY(message.conversationId), message.id);
  }
}
