/**
 * Dashboard page — real-time metrics at /dashboard.
 *
 * Fetches an initial snapshot via REST, then receives live updates
 * every 2s from the server over WebSocket (via metrics-store).
 *
 * Three sections:
 *  1. System cards: connections, uptime, total messages, msgs/min, errors
 *  2. Pipeline cards: avg response time, TTFC, tok/s, classification & retrieval distributions
 *  3. Recent requests table: query, classification, chunks, duration, TTFC, tok/s, node timings
 */

import { useEffect } from "react";
import { DEFAULT_API_URL } from "@stream-agent/shared";
import type { MetricsSnapshot, NodeTiming, PipelineRequestMetrics } from "@stream-agent/shared";
import { useMetricsStore } from "../stores/metrics-store.js";

export function Dashboard() {
  const snapshot = useMetricsStore((s) => s.snapshot);
  const setSnapshot = useMetricsStore((s) => s.setSnapshot);

  // Fetch initial snapshot on mount.
  useEffect(() => {
    const apiBase = import.meta.env["VITE_API_URL"] ?? DEFAULT_API_URL;
    fetch(`${apiBase}/api/metrics`)
      .then((r) => r.json() as Promise<MetricsSnapshot>)
      .then(setSnapshot)
      .catch(() => {});
  }, [setSnapshot]);

  if (!snapshot) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted">
        Loading metrics...
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-5 space-y-6 chat-scroll">
      {/* System cards */}
      <section>
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wider mb-3">
          System
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <MetricCard label="Connections" value={snapshot.activeConnections} />
          <MetricCard label="Uptime" value={formatUptime(snapshot.uptimeSeconds)} />
          <MetricCard label="Total Messages" value={snapshot.totalMessagesProcessed} />
          <MetricCard label="Msgs / min" value={snapshot.messagesPerMinute} />
          <MetricCard label="Errors" value={snapshot.errorCount} {...(snapshot.errorCount > 0 ? { accent: "red" as const } : {})} />
        </div>
      </section>

      {/* Pipeline cards */}
      <section>
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wider mb-3">
          Pipeline
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
          <MetricCard label="Avg Response" value={`${snapshot.avgResponseTimeMs}ms`} />
          <MetricCard
            label="Avg TTFC"
            value={snapshot.avgTtfcMs > 0 ? `${snapshot.avgTtfcMs}ms` : "—"}
          />
          <MetricCard
            label="Avg Chunks/s"
            value={snapshot.avgTokensPerSecond > 0 ? `${snapshot.avgTokensPerSecond}` : "—"}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DistributionCard title="Classifications" data={snapshot.classificationDistribution} />
          <DistributionCard title="Retrieval Paths" data={snapshot.retrievalPathDistribution} />
        </div>
      </section>

      {/* Recent requests table */}
      <section>
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wider mb-3">
          Recent Requests
        </h2>
        {snapshot.recentRequests.length === 0 ? (
          <p className="text-muted text-sm">No requests yet. Send a message in Chat to see data here.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-2 text-muted text-left">
                  <th className="px-3 py-2 font-medium">Query</th>
                  <th className="px-3 py-2 font-medium">Classification</th>
                  <th className="px-3 py-2 font-medium text-right">Chunks</th>
                  <th className="px-3 py-2 font-medium text-right">TTFC</th>
                  <th className="px-3 py-2 font-medium text-right">Chunks/s</th>
                  <th className="px-3 py-2 font-medium text-right">Total</th>
                  <th className="px-3 py-2 font-medium">Nodes</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.recentRequests.map((req) => (
                  <RequestRow key={req.traceId} req={req} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ── Request row ───────────────────────────────────────────────────────────────

function RequestRow({ req }: { req: PipelineRequestMetrics }) {
  return (
    <tr className="border-t border-border hover:bg-surface/50">
      <td className="px-3 py-2 max-w-[180px] truncate">{req.userQuery}</td>
      <td className="px-3 py-2">
        {req.classification.length > 0
          ? req.classification.map((c) => (
              <span key={c} className="inline-block mr-1 px-1.5 py-0.5 text-xs rounded bg-accent/20 text-accent">
                {c}
              </span>
            ))
          : <span className="text-muted text-xs">—</span>}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{req.retrievedChunkCount ?? req.chunkCount}</td>
      <td className="px-3 py-2 text-right tabular-nums text-xs">
        {req.ttfcMs !== null ? `${req.ttfcMs}ms` : <span className="text-muted">—</span>}
      </td>
      <td className="px-3 py-2 text-right tabular-nums text-xs">
        {req.tokensPerSecond !== null ? req.tokensPerSecond : <span className="text-muted">—</span>}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{req.durationMs}ms</td>
      <td className="px-3 py-2">
        <NodeTimingBar timings={req.nodeTimings ?? []} totalMs={req.durationMs} />
      </td>
    </tr>
  );
}

// ── Node timing inline bar ────────────────────────────────────────────────────

const NODE_COLORS: Record<string, string> = {
  planner: "bg-blue-500/70",
  retriever: "bg-yellow-500/70",
  synthesizer: "bg-accent/70",
};

function NodeTimingBar({ timings, totalMs }: { timings: NodeTiming[]; totalMs: number }) {
  if (timings.length === 0) return <span className="text-muted text-xs">—</span>;

  return (
    <div className="flex items-center gap-1 min-w-[100px]">
      <div className="flex h-2 rounded overflow-hidden w-20 bg-surface-2">
        {timings.map((t) => (
          <div
            key={t.node}
            className={`${NODE_COLORS[t.node] ?? "bg-muted/50"} h-full`}
            style={{ width: `${Math.round((t.durationMs / totalMs) * 100)}%` }}
            title={`${t.node}: ${t.durationMs}ms`}
          />
        ))}
      </div>
      <span className="text-xs text-muted whitespace-nowrap">
        {timings.map((t) => `${t.node[0]}:${t.durationMs}ms`).join(" ")}
      </span>
    </div>
  );
}

// ── Helper components ──────────────────────────────────────────────────────

function MetricCard({ label, value, accent }: { label: string; value: string | number; accent?: "red" }) {
  const valueColor = accent === "red" ? "text-status-red" : "text-white";
  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <p className="text-xs text-muted mb-1">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${valueColor}`}>{value}</p>
    </div>
  );
}

function DistributionCard({ title, data }: { title: string; data: Record<string, number> }) {
  const entries = Object.entries(data);
  const max = entries.reduce((m, [, v]) => Math.max(m, v), 1);

  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <p className="text-xs text-muted mb-2">{title}</p>
      {entries.length === 0 ? (
        <p className="text-muted text-xs">No data yet</p>
      ) : (
        <div className="space-y-1.5">
          {entries.map(([key, count]) => (
            <div key={key}>
              <div className="flex justify-between text-xs mb-0.5">
                <span className="truncate mr-2">{key}</span>
                <span className="text-muted tabular-nums">{count}</span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
