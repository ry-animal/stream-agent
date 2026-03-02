/**
 * TypedEventBus — a thin, type-safe wrapper around Node's EventEmitter.
 *
 * Why this pattern?
 * ─────────────────
 * The raw EventEmitter API uses untyped strings and `any` payloads.  Bugs
 * from typo'd event names or wrong payload shapes only surface at runtime.
 *
 * TypedEventBus uses TypeScript mapped types to:
 *  1. Constrain event names to keys of InternalEvents.
 *  2. Infer the correct payload type for each event name.
 *  3. Give callers full autocomplete in their IDE.
 *
 * This is the Mediator pattern:
 *  - The bus is the single hub.
 *  - WebSocket plugin, AgentService, and StateStore all emit/subscribe here.
 *  - None of them hold direct references to each other.
 *  - Adding a new component (e.g. analytics logger) means only subscribing
 *    to events — no existing code changes required.
 *
 * Usage:
 *   eventBus.emit("store:message:added", { message, connectionId });
 *   eventBus.on("agent:stream:chunk", (payload) => { ... });
 */

import { EventEmitter } from "node:events";
import type { InternalEvents } from "@stream-agent/shared";

// TypeScript helper: extract the value type for key K of a map type T.
type Payload<K extends keyof InternalEvents> = InternalEvents[K];

interface BusLogger {
  info(obj: object, msg: string): void;
}

const noopLogger: BusLogger = { info: () => undefined };

export class TypedEventBus {
  private readonly emitter = new EventEmitter();
  private logger: BusLogger = noopLogger;

  setLogger(logger: BusLogger): void {
    this.logger = logger;
  }

  constructor() {
    // Raise the default limit — we may have many concurrent connections each
    // adding listeners for agent events.
    this.emitter.setMaxListeners(100);
  }

  /**
   * Emit an internal event with a typed payload.
   * Callers get autocomplete for both the event name and payload fields.
   */
  emit<K extends keyof InternalEvents>(event: K, payload: Payload<K>): void {
    this.emitter.emit(event, payload);
    this.logger.info(
      { event, traceId: (payload as { traceId?: string }).traceId },
      "bus:emit"
    );
  }

  /**
   * Subscribe to an internal event.
   * The listener type is inferred from the event name — no casting needed.
   */
  on<K extends keyof InternalEvents>(
    event: K,
    listener: (payload: Payload<K>) => void
  ): void {
    // Cast required because EventEmitter's on() accepts (...args: any[]) => void.
    // The outer TypeScript signature still enforces correct types for callers.
    this.emitter.on(event, listener as (...args: unknown[]) => void);
  }

  /**
   * Subscribe to an event, but fire the listener only once then auto-remove.
   * Useful for one-shot response handling.
   */
  once<K extends keyof InternalEvents>(
    event: K,
    listener: (payload: Payload<K>) => void
  ): void {
    this.emitter.once(event, listener as (...args: unknown[]) => void);
  }

  /**
   * Remove a specific listener from an event.
   * Always pair with on() to avoid memory leaks when components shut down.
   */
  off<K extends keyof InternalEvents>(
    event: K,
    listener: (payload: Payload<K>) => void
  ): void {
    this.emitter.off(event, listener as (...args: unknown[]) => void);
  }

  /** Remove all listeners for an event (use for cleanup in tests). */
  removeAllListeners<K extends keyof InternalEvents>(event?: K): void {
    this.emitter.removeAllListeners(event);
  }
}

/**
 * Singleton event bus.
 *
 * Why a singleton?
 *  - All server components need the same bus instance.
 *  - In a monolith, a module-level singleton is safe and simple.
 *  - In a multi-process/distributed setup, replace this with a Redis
 *    pub/sub adapter that has the same emit/on interface.
 */
export const eventBus = new TypedEventBus();
