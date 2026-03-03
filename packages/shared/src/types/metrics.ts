/**
 * Metrics types for the real-time dashboard.
 *
 * PipelineRequestMetrics captures per-request data from the LangGraph pipeline.
 * MetricsSnapshot is the periodic broadcast payload sent to all WS clients.
 */

export interface NodeTiming {
  node: string;
  durationMs: number;
}

export interface PipelineRequestMetrics {
  traceId: string;
  userQuery: string;
  classification: string[];
  retrievalPaths: string[];
  chunkCount: number;
  durationMs: number;
  completedAt: string;
  /** Time from request start to first synthesizer token (ms). */
  ttfcMs: number | null;
  /** Per-node wall-clock durations. */
  nodeTimings: NodeTiming[];
  /** Synthesizer tokens per second. */
  tokensPerSecond: number | null;
  /** Number of context chunks retrieved. */
  retrievedChunkCount: number;
}

export interface MetricsSnapshot {
  activeConnections: number;
  uptimeSeconds: number;
  totalMessagesProcessed: number;
  messagesPerMinute: number;
  errorCount: number;
  avgResponseTimeMs: number;
  avgTtfcMs: number;
  avgTokensPerSecond: number;
  recentRequests: PipelineRequestMetrics[];
  classificationDistribution: Record<string, number>;
  retrievalPathDistribution: Record<string, number>;
}
