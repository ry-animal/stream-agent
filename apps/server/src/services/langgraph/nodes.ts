/**
 * LangGraph node functions for the RAG pipeline.
 *
 * planner     — Haiku classifies the query into retrieval paths.
 * retriever   — Pure function that calls SQLite based on planner output.
 * synthesizer — Sonnet generates the final answer from query + context.
 */

import { ChatAnthropic } from "@langchain/anthropic";
import { searchProducts, queryInventory } from "../db.js";
import type { RAGState, RetrievalPath, RetrievedChunk } from "./state.js";

// ── Models (lazy-initialized so dotenv/config has loaded by first use) ───────

let _plannerLLM: ChatAnthropic | undefined;
let _synthesizerLLM: ChatAnthropic | undefined;

function getPlannerLLM(): ChatAnthropic {
  _plannerLLM ??= new ChatAnthropic({
    model: "claude-haiku-4-5-20251001",
    temperature: 0,
    maxTokens: 256,
  });
  return _plannerLLM;
}

function getSynthesizerLLM(): ChatAnthropic {
  _synthesizerLLM ??= new ChatAnthropic({
    model: "claude-haiku-4-5-20251001",
    streaming: true,
    maxTokens: 1024,
  });
  return _synthesizerLLM;
}

// ── Planner ──────────────────────────────────────────────────────────────────

const PLANNER_SYSTEM = `You are a query classifier for an outdoor retail store.
Given a user query, decide which data sources to search.

Return ONLY a JSON array of strings. Valid values: "products", "inventory", "general".
- "products" — product descriptions, specs, policies, FAQs
- "inventory" — stock levels, pricing, availability
- "general" — no retrieval needed, answer from general knowledge

Examples:
  "What hiking boots do you have?" → ["products", "inventory"]
  "What's your return policy?" → ["products"]
  "How many trail runners are in stock?" → ["inventory"]
  "Hello" → ["general"]`;

export async function planner(state: RAGState): Promise<Partial<RAGState>> {
  const response = await getPlannerLLM().invoke([
    { role: "system", content: PLANNER_SYSTEM },
    { role: "user", content: state.userQuery },
  ]);

  let paths: RetrievalPath[];
  try {
    const text =
      typeof response.content === "string"
        ? response.content
        : (response.content[0] as { text: string }).text;
    const parsed = JSON.parse(text) as string[];
    paths = parsed.filter((p): p is RetrievalPath =>
      ["products", "inventory", "general"].includes(p)
    );
    if (paths.length === 0) paths = ["products", "inventory"];
  } catch {
    paths = ["products", "inventory"];
  }

  return { retrievalPaths: paths };
}

// ── Retriever ────────────────────────────────────────────────────────────────

export async function retriever(state: RAGState): Promise<Partial<RAGState>> {
  const chunks: RetrievedChunk[] = [];

  for (const path of state.retrievalPaths) {
    if (path === "products") {
      const rows = searchProducts(state.userQuery);
      const content =
        rows.length > 0
          ? rows.map((r) => `## ${r.title}\n${r.body}`).join("\n\n")
          : "No product documentation matched.";
      chunks.push({ source: "products", content });
    }

    if (path === "inventory") {
      const rows = queryInventory(state.userQuery);
      const content =
        rows.length > 0
          ? rows
              .map((r) => `${r.name} (${r.sku}): ${r.stock} in stock @ $${r.price}`)
              .join("\n")
          : "No inventory rows matched.";
      chunks.push({ source: "inventory", content });
    }

    // "general" path — no retrieval needed, skip.
  }

  return { retrievedContext: chunks };
}

// ── Synthesizer ──────────────────────────────────────────────────────────────

const SYNTHESIZER_SYSTEM = `You are a helpful outdoor retail assistant.
Use the retrieved context below to answer the user's question accurately.
If the context doesn't contain enough information, say so honestly.
Be concise and helpful.`;

export async function synthesizer(state: RAGState): Promise<Partial<RAGState>> {
  const contextBlock = state.retrievedContext
    .map((c) => `[${c.source}]\n${c.content}`)
    .join("\n\n---\n\n");

  const response = await getSynthesizerLLM().invoke([
    { role: "system", content: SYNTHESIZER_SYSTEM },
    {
      role: "user",
      content: `Retrieved context:\n${contextBlock}\n\nUser question: ${state.userQuery}`,
    },
  ]);

  const text =
    typeof response.content === "string"
      ? response.content
      : (response.content[0] as { text: string }).text;

  return { response: text };
}
