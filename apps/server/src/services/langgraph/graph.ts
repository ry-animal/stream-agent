/**
 * RAG graph assembly — wires planner → retriever → synthesizer into a
 * compiled StateGraph that can be streamed.
 */

import { StateGraph } from "@langchain/langgraph";
import { RAGStateAnnotation } from "./state.js";
import { planner, retriever, synthesizer } from "./nodes.js";

function buildRAGGraph() {
  return new StateGraph(RAGStateAnnotation)
    .addNode("planner", planner)
    .addNode("retriever", retriever)
    .addNode("synthesizer", synthesizer)
    .addEdge("__start__", "planner")
    .addEdge("planner", "retriever")
    .addEdge("retriever", "synthesizer")
    .addEdge("synthesizer", "__end__")
    .compile();
}

/** Compiled graph singleton — reused across all requests. */
export const ragGraph = buildRAGGraph();
