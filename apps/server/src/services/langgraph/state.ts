/**
 * RAG pipeline state definition using LangGraph's Annotation system.
 *
 * Each field has a reducer that controls how updates are merged:
 *  - retrievalPaths: overwrite (last writer wins)
 *  - retrievedContext: append (accumulates across retriever iterations)
 *  - userQuery / response: overwrite (simple value replacement)
 */

import { Annotation } from "@langchain/langgraph";

export type RetrievalPath = "products" | "inventory" | "general";

export interface RetrievedChunk {
  source: RetrievalPath;
  content: string;
}

export const RAGStateAnnotation = Annotation.Root({
  /** Original user message. */
  userQuery: Annotation<string>,

  /** Planner output — which retrieval paths to execute. */
  retrievalPaths: Annotation<RetrievalPath[]>,

  /** Accumulated retriever results (append reducer). */
  retrievedContext: Annotation<RetrievedChunk[]>({
    reducer: (current, update) => current.concat(update),
    default: () => [],
  }),

  /** Final synthesized answer. */
  response: Annotation<string>,
});

export type RAGState = typeof RAGStateAnnotation.State;
