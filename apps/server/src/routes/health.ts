/**
 * Health check route.
 *
 * GET /health → 200 { status: "ok", uptime: <seconds> }
 *
 * Used by load balancers and Docker health checks to determine if the
 * server is alive.  Kept minimal — no database pings on the hot path.
 */

import type { FastifyInstance } from "fastify";

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get("/health", async (_req, reply) => {
    await reply.send({
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });
}
