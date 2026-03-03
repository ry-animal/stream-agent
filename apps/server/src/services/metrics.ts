/**
 * MetricsService — collects system and pipeline metrics, broadcasts snapshots.
 *
 * Subscribes to bus events to track message throughput, pipeline timings,
 * and error counts. Every 2 seconds it builds a MetricsSnapshot and emits
 * "metrics:broadcast" so the WS plugin can forward it to all clients.
 */

import type { MetricsSnapshot, PipelineRequestMetrics } from "@stream-agent/shared";
import type { TypedEventBus } from "./event-bus.js";

const BROADCAST_INTERVAL_MS = 2_000;
const MAX_RECENT_REQUESTS = 10;
const MAX_RESPONSE_TIMES = 100;
const MSGS_PER_MIN_WINDOW_MS = 60_000;

export class MetricsService {
  private readonly bus: TypedEventBus;
  private activeConnections = 0;
  private totalMessagesProcessed = 0;
  private errorCount = 0;
  private readonly startTime = Date.now();

  /** Timestamps of recent messages for msgs/min calculation. */
  private readonly messageTimestamps: number[] = [];

  /** Rolling buffer of response times for avg calculation. */
  private readonly responseTimes: number[] = [];

  /** Rolling buffer of TTFC values (null entries excluded). */
  private readonly ttfcValues: number[] = [];

  /** Rolling buffer of tokens/sec values (null entries excluded). */
  private readonly tpsValues: number[] = [];

  /** Last N pipeline request records. */
  private readonly recentRequests: PipelineRequestMetrics[] = [];

  /** Running tallies for classification and retrieval path distribution. */
  private readonly classificationCounts = new Map<string, number>();
  private readonly retrievalPathCounts = new Map<string, number>();

  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(bus: TypedEventBus) {
    this.bus = bus;
  }

  start(): void {
    // Track user messages.
    this.bus.on("store:message:added", () => {
      this.totalMessagesProcessed++;
      this.messageTimestamps.push(Date.now());
    });

    // Track pipeline completions.
    this.bus.on("agent:pipeline:completed", ({ metrics }) => {
      this.recentRequests.push(metrics);
      if (this.recentRequests.length > MAX_RECENT_REQUESTS) {
        this.recentRequests.shift();
      }

      this.responseTimes.push(metrics.durationMs);
      if (this.responseTimes.length > MAX_RESPONSE_TIMES) {
        this.responseTimes.shift();
      }

      if (metrics.ttfcMs !== null) {
        this.ttfcValues.push(metrics.ttfcMs);
        if (this.ttfcValues.length > MAX_RESPONSE_TIMES) this.ttfcValues.shift();
      }

      if (metrics.tokensPerSecond !== null) {
        this.tpsValues.push(metrics.tokensPerSecond);
        if (this.tpsValues.length > MAX_RESPONSE_TIMES) this.tpsValues.shift();
      }

      for (const c of metrics.classification) {
        this.classificationCounts.set(c, (this.classificationCounts.get(c) ?? 0) + 1);
      }
      for (const r of metrics.retrievalPaths) {
        this.retrievalPathCounts.set(r, (this.retrievalPathCounts.get(r) ?? 0) + 1);
      }
    });

    // Broadcast snapshot every 2s.
    this.intervalHandle = setInterval(() => {
      this.bus.emit("metrics:broadcast", { metrics: this.getSnapshot() });
    }, BROADCAST_INTERVAL_MS);
  }

  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  setActiveConnections(count: number): void {
    this.activeConnections = count;
  }

  incrementErrorCount(): void {
    this.errorCount++;
  }

  getSnapshot(): MetricsSnapshot {
    const now = Date.now();

    // Prune timestamps older than 1 minute.
    const cutoff = now - MSGS_PER_MIN_WINDOW_MS;
    while (this.messageTimestamps.length > 0 && this.messageTimestamps[0]! < cutoff) {
      this.messageTimestamps.shift();
    }

    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

    return {
      activeConnections: this.activeConnections,
      uptimeSeconds: Math.round((now - this.startTime) / 1000),
      totalMessagesProcessed: this.totalMessagesProcessed,
      messagesPerMinute: this.messageTimestamps.length,
      errorCount: this.errorCount,
      avgResponseTimeMs: avg(this.responseTimes),
      avgTtfcMs: avg(this.ttfcValues),
      avgTokensPerSecond: avg(this.tpsValues),
      recentRequests: [...this.recentRequests].reverse(),
      classificationDistribution: Object.fromEntries(this.classificationCounts),
      retrievalPathDistribution: Object.fromEntries(this.retrievalPathCounts),
    };
  }
}
