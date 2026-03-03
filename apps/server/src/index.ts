/**
 * Server entry point — wires up all components and starts listening.
 *
 * Composition order matters:
 *   1. Create the state store (no dependencies).
 *   2. Create the event bus (no dependencies).
 *   3. Create and start the agent (depends on store + bus).
 *   4. Build the Fastify instance.
 *   5. Register plugins (WebSocket bridge — depends on store + bus).
 *   6. Register routes (depends on store).
 *   7. Start listening.
 *
 * All components are wired here so each individual file stays focused on its
 * own logic.  This "composition root" pattern makes dependencies explicit and
 * easy to swap in tests.
 */

import "dotenv/config";
import Fastify from "fastify";
import fastifyWebSocket from "@fastify/websocket";
import fastifyCors from "@fastify/cors";
import { InMemoryStateStore } from "./services/state-store.js";
import { eventBus } from "./services/event-bus.js";
import { LangGraphAgentService } from "./services/langgraph-agent.js";
import { MetricsService } from "./services/metrics.js";
import { websocketPlugin } from "./plugins/websocket.js";
import { healthRoutes } from "./routes/health.js";
import { conversationRoutes } from "./routes/conversations.js";
import { metricsRoutes } from "./routes/metrics.js";

const PORT = Number(process.env["PORT"] ?? 3001);
const HOST = process.env["HOST"] ?? "0.0.0.0";

async function bootstrap(): Promise<void> {
  // ── 1. State store ────────────────────────────────────────────────────
  // InMemoryStateStore for local dev. Swap to RedisStateStore for prod.
  const store = new InMemoryStateStore();

  // ── 2. Event bus ──────────────────────────────────────────────────────
  // The singleton is already created in event-bus.ts; import it here.
  // (Re-exported in case tests want to inject a fresh instance.)

  // ── 3. Agent ──────────────────────────────────────────────────────────
  const agent = new LangGraphAgentService(store, eventBus);
  agent.start(); // Subscribe to 'store:message:added' and begin listening.

  // ── 3b. Metrics ────────────────────────────────────────────────────
  const metrics = new MetricsService(eventBus);
  metrics.start();

  // ── 4. Fastify ────────────────────────────────────────────────────────
  // Build logger config separately to satisfy exactOptionalPropertyTypes —
  // we can't assign `undefined` to `transport` in the inline object.
  const isDev = process.env["NODE_ENV"] !== "production";
  const fastify = Fastify({
    logger: isDev
      ? {
          level: process.env["LOG_LEVEL"] ?? "info",
          transport: { target: "pino-pretty", options: { colorize: true } },
        }
      : { level: process.env["LOG_LEVEL"] ?? "info" },
  });

  // Inject pino into the bus so every emit() produces a structured log line.
  eventBus.setLogger(fastify.log);

  // ── 5. Plugins ────────────────────────────────────────────────────────

  // CORS — allow the Vite dev server on :5173 (and any other origin in dev).
  await fastify.register(fastifyCors, {
    origin:
      process.env["NODE_ENV"] === "production"
        ? process.env["ALLOWED_ORIGIN"] ?? false
        : true,
  });

  // WebSocket support — must be registered before any ws routes.
  await fastify.register(fastifyWebSocket);

  // Our WebSocket ↔ EventBus bridge plugin.
  await fastify.register(websocketPlugin, { store, bus: eventBus, metrics });

  // ── 6. Routes ─────────────────────────────────────────────────────────
  await fastify.register(healthRoutes);
  await fastify.register(conversationRoutes, { store });
  await fastify.register(metricsRoutes, { metrics });

  // ── 7. Start ──────────────────────────────────────────────────────────
  try {
    await fastify.listen({ port: PORT, host: HOST });
    fastify.log.info(`Server listening on http://${HOST}:${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

bootstrap().catch((err) => {
  console.error("Fatal error during bootstrap:", err);
  process.exit(1);
});
