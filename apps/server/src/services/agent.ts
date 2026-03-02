/**
 * AgentService — the core chat agent.
 *
 * Architecture notes:
 * ───────────────────
 * The agent is intentionally decoupled from both the WebSocket layer and the
 * HTTP routes.  It knows only about:
 *   1. The TypedEventBus (receives user messages, emits responses).
 *   2. The IStateStore (persists assistant messages).
 *
 * LLM + tool flow:
 * ────────────────
 * On each user message the agent:
 *   1. Spawns the MCP server (mcp-server.ts) as a stdio child process.
 *   2. Fetches the tool manifest (search_products, query_inventory).
 *   3. Runs an agentic loop — Claude calls tools as needed, receives results,
 *      then produces a final streaming response.
 *   4. Persists the completed assistant message and signals idle.
 *
 * Swapping the LLM model:
 *   Change the `model` field in the anthropic.messages.create() call.
 *
 * Swapping the tools:
 *   Edit mcp-server.ts — AgentService fetches the manifest at runtime so no
 *   changes are needed here.
 */

import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { Client as MCPClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { IStateStore, Message } from "@stream-agent/shared";
import { CONV_MESSAGES_KEY, MSG_KEY_PREFIX } from "@stream-agent/shared";
import type { TypedEventBus } from "./event-bus.js";

export class AgentService {
  private readonly store: IStateStore;
  private readonly bus: TypedEventBus;
  private readonly anthropic = new Anthropic();

  constructor(store: IStateStore, bus: TypedEventBus) {
    this.store = store;
    this.bus = bus;
  }

  /**
   * Wire up event subscriptions.
   * Call once during server bootstrap — after this the agent runs reactively.
   */
  start(): void {
    this.bus.on("store:message:added", (payload) => {
      void this.handleUserMessage(payload.message, payload.connectionId, payload.traceId);
    });
  }

  /**
   * Core message handler.
   *
   * Flow:
   *   1. Signal "thinking" to the client.
   *   2. Connect to the MCP server and fetch its tool manifest.
   *   3. Run the agentic loop until Claude stops calling tools.
   *   4. Persist the completed assistant message.
   *   5. Signal "idle".
   */
  private async handleUserMessage(
    userMessage: Message,
    connectionId: string,
    traceId: string
  ): Promise<void> {
    const { conversationId } = userMessage;

    // 1. Tell the client the agent is working.
    this.bus.emit("agent:status:changed", { status: "thinking", connectionId, traceId });
    await delay(200);

    // 2. Spawn the MCP server as a child process over stdio.
    const transport = new StdioClientTransport({
      command: "tsx",
      args: ["src/services/mcp-server.ts"],
    });
    const mcp = new MCPClient({ name: "agent", version: "1.0.0" }, {});
    await mcp.connect(transport);

    const { tools: mcpTools } = await mcp.listTools();
    const tools = mcpTools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema,
    }));

    // 3. Agentic loop — Claude calls tools until it has enough context to respond.
    const messageId = randomUUID();
    let fullContent = "";
    type MessageParam = Anthropic.MessageParam;
    const messages: MessageParam[] = [
      { role: "user", content: userMessage.content },
    ];

    this.bus.emit("agent:status:changed", { status: "streaming", connectionId, traceId });

    while (true) {
      const response = await this.anthropic.messages.create({
        model: "claude-opus-4-6",
        max_tokens: 1024,
        system:
          "You are an inventory assistant. Use your tools to look up " +
          "products and stock levels before answering.",
        tools: tools as Anthropic.Tool[],
        messages,
      });

      const toolUseBlocks = response.content.filter((b) => b.type === "tool_use");

      if (toolUseBlocks.length > 0) {
        // Execute each MCP tool call and feed results back to Claude.
        const toolResults: Anthropic.ToolResultBlockParam[] = await Promise.all(
          toolUseBlocks.map(async (block) => {
            const b = block as Anthropic.ToolUseBlock;
            const result = await mcp.callTool({
              name: b.name,
              arguments: b.input as Record<string, unknown>,
            });
            const text = (result.content as Array<{ text: string }>)
              .map((c) => c.text)
              .join("\n");
            return { type: "tool_result", tool_use_id: b.id, content: text };
          })
        );
        messages.push({ role: "assistant", content: response.content });
        messages.push({ role: "user", content: toolResults });
        continue;
      }

      // No more tool calls — emit the final response as stream chunks.
      for (const block of response.content) {
        if (block.type === "text") {
          const words = block.text.split(" ");
          for (let i = 0; i < words.length; i++) {
            const chunk = i === words.length - 1 ? words[i]! : words[i] + " ";
            fullContent += chunk;
            this.bus.emit("agent:stream:chunk", {
              chunk,
              messageId,
              conversationId,
              connectionId,
              traceId,
            });
          }
        }
      }
      break;
    }

    await mcp.close();

    // 4. Persist the completed assistant message.
    const assistantMessage: Message = {
      id: messageId,
      conversationId,
      role: "assistant",
      content: fullContent,
      createdAt: new Date().toISOString(),
    };

    await this.persistMessage(assistantMessage);

    this.bus.emit("agent:stream:complete", { message: assistantMessage, connectionId, traceId });

    // 5. Back to idle — client can send the next message.
    this.bus.emit("agent:status:changed", { status: "idle", connectionId, traceId });
  }

  /** Persist a message to the state store (string + list entry). */
  private async persistMessage(message: Message): Promise<void> {
    await this.store.set(`${MSG_KEY_PREFIX}${message.id}`, JSON.stringify(message));
    await this.store.rpush(CONV_MESSAGES_KEY(message.conversationId), message.id);
  }
}

/** Promisified setTimeout for cleaner async/await usage. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
