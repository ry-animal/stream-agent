/**
 * Metrics REST route.
 *
 * GET /api/metrics → returns the current MetricsSnapshot for initial dashboard load.
 */

import type { FastifyInstance } from "fastify";
import type { MetricsService } from "../services/metrics.js";

export interface MetricsRouteOptions {
  metrics: MetricsService;
}

export async function metricsRoutes(
  fastify: FastifyInstance,
  opts: MetricsRouteOptions
): Promise<void> {
  fastify.get("/api/metrics", async (_req, reply) => {
    await reply.send(opts.metrics.getSnapshot());
  });
}
