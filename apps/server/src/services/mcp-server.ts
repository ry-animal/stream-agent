/**
 * MCP Server — exposes inventory tools to Claude via the Model Context Protocol.
 *
 * Why MCP?
 * ────────
 * Instead of manually injecting context into every prompt, MCP lets Claude
 * decide *when* and *how* to call each tool. Claude may call search_products,
 * then query_inventory, then synthesize — or skip tools entirely.
 *
 * Storage: single SQLite file (inventory.db).
 *   - product_docs  — FTS5 full-text search over product descriptions/specs
 *   - inventory     — live stock levels and pricing
 *
 * Tools exposed:
 *   search_products  — FTS5 full-text search over product docs
 *   query_inventory  — live stock + pricing rows
 *
 * Transport: stdio (spawned as a child process by AgentService).
 *
 * To test standalone with mcp-inspector:
 *   npx tsx src/services/mcp-server.ts
 *
 * To seed the database:
 *   pnpm --filter '@stream-agent/server' tsx scripts/seed.ts
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { searchProducts, queryInventory } from "./db.js";

const server = new Server(
  { name: "inventory-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

// ── Tool manifest ─────────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "search_products",
      description:
        "Full-text search over the product knowledge base " +
        "(descriptions, specs, policies, FAQs). " +
        "Use this before answering any product question.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Keywords to search for" },
        },
        required: ["query"],
      },
    },
    {
      name: "query_inventory",
      description:
        "Query live stock levels and pricing from the inventory database. " +
        "Use this when the user asks about availability, stock counts, or price.",
      inputSchema: {
        type: "object",
        properties: {
          search: {
            type: "string",
            description: "Product name or partial SKU to filter by",
          },
        },
        required: ["search"],
      },
    },
  ],
}));

// ── Tool implementations ──────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "search_products") {
    const { query } = args as { query: string };
    const rows = searchProducts(query);
    const text =
      rows.length > 0
        ? rows.map((r) => `## ${r.title}\n${r.body}`).join("\n\n")
        : "No product documentation matched.";
    return { content: [{ type: "text", text }] };
  }

  if (name === "query_inventory") {
    const { search } = args as { search: string };
    const rows = queryInventory(search);
    const text =
      rows.length > 0
        ? rows
            .map((r) => `${r.name} (${r.sku}): ${r.stock} in stock @ $${r.price}`)
            .join("\n")
        : "No inventory rows matched.";
    return { content: [{ type: "text", text }] };
  }

  throw new Error(`Unknown tool: ${name}`);
});

// ── Start ─────────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
