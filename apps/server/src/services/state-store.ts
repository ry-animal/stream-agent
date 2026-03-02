/**
 * InMemoryStateStore — implements IStateStore using plain JS data structures.
 *
 * Why this exists:
 *  - Lets the server run with zero external dependencies in dev/test.
 *  - The interface matches Redis so swapping to ioredis is a one-file change.
 *  - TTL is implemented with setTimeout, mirroring Redis SETEX semantics.
 *
 * To swap to real Redis:
 *   1. Create RedisStateStore wrapping ioredis with the same interface.
 *   2. Change one import in apps/server/src/index.ts.
 *   Zero other changes required — consumers program against IStateStore only.
 *
 * note: This is the Adapter pattern.  The consumers (AgentService,
 * WebSocket plugin) program against IStateStore, not this class.
 */

import { EventEmitter } from "node:events";
import type { IStateStore } from "@stream-agent/shared";

export class InMemoryStateStore implements IStateStore {
  // ── Storage ──────────────────────────────────────────────────────────────

  /** Flat key → value store (STRING commands). */
  private readonly strings = new Map<string, string>();

  /** Hash store: outer key → (field → value). */
  private readonly hashes = new Map<string, Map<string, string>>();

  /** List store: key → ordered array of strings. */
  private readonly lists = new Map<string, string[]>();

  /** Active TTL timers so we can clear them on explicit del(). */
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  /**
   * Pub/Sub listeners: channel → set of listener functions.
   * Using a Set so the same function can't be registered twice on a channel.
   */
  private readonly pubSubListeners = new Map<
    string,
    Set<(message: string) => void>
  >();

  /** Internal EventEmitter backing pub/sub (avoids external dependencies). */
  private readonly emitter = new EventEmitter();

  // ── String commands ───────────────────────────────────────────────────────

  async get(key: string): Promise<string | null> {
    return this.strings.get(key) ?? null;
  }

  async set(key: string, value: string, ttlMs?: number): Promise<void> {
    // Cancel any existing TTL timer for this key before re-setting.
    this.clearTimer(key);
    this.strings.set(key, value);

    if (ttlMs !== undefined && ttlMs > 0) {
      // Schedule automatic deletion — mirrors Redis SETEX / SET EX behaviour.
      const timer = setTimeout(() => {
        this.strings.delete(key);
        this.timers.delete(key);
      }, ttlMs);
      this.timers.set(key, timer);
    }
  }

  async del(key: string): Promise<void> {
    this.clearTimer(key);
    this.strings.delete(key);
    this.hashes.delete(key);
    this.lists.delete(key);
  }

  // ── Hash commands ─────────────────────────────────────────────────────────

  async hget(key: string, field: string): Promise<string | null> {
    return this.hashes.get(key)?.get(field) ?? null;
  }

  async hset(key: string, field: string, value: string): Promise<void> {
    let hash = this.hashes.get(key);
    if (!hash) {
      hash = new Map();
      this.hashes.set(key, hash);
    }
    hash.set(field, value);
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const hash = this.hashes.get(key);
    if (!hash) return {};
    // Convert Map to plain object — matches ioredis hgetall return shape.
    return Object.fromEntries(hash.entries());
  }

  // ── List commands ─────────────────────────────────────────────────────────

  async lpush(key: string, ...values: string[]): Promise<number> {
    const list = this.getOrCreateList(key);
    // unshift prepends (left side), matching Redis LPUSH order.
    list.unshift(...values.reverse());
    return list.length;
  }

  async rpush(key: string, ...values: string[]): Promise<number> {
    const list = this.getOrCreateList(key);
    list.push(...values);
    return list.length;
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    const list = this.lists.get(key);
    if (!list) return [];

    // Redis uses -1 to mean "end of list" — translate to array slice indices.
    const end = stop === -1 ? list.length : stop + 1;
    return list.slice(start, end);
  }

  // ── Pub/Sub ───────────────────────────────────────────────────────────────

  async subscribe(
    channel: string,
    listener: (message: string) => void
  ): Promise<void> {
    // Track listener so unsubscribe() can remove the right function.
    let listeners = this.pubSubListeners.get(channel);
    if (!listeners) {
      listeners = new Set();
      this.pubSubListeners.set(channel, listeners);
    }
    listeners.add(listener);
    this.emitter.on(channel, listener);
  }

  async publish(channel: string, message: string): Promise<void> {
    this.emitter.emit(channel, message);
  }

  async unsubscribe(channel: string): Promise<void> {
    const listeners = this.pubSubListeners.get(channel);
    if (!listeners) return;
    for (const listener of listeners) {
      this.emitter.off(channel, listener);
    }
    this.pubSubListeners.delete(channel);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private getOrCreateList(key: string): string[] {
    let list = this.lists.get(key);
    if (!list) {
      list = [];
      this.lists.set(key, list);
    }
    return list;
  }

  private clearTimer(key: string): void {
    const timer = this.timers.get(key);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(key);
    }
  }
}

// ── Redis swap ────────────────────────────────────────────────────────────────
// Replace InMemoryStateStore with this class to use real Redis.
// Install: pnpm add ioredis && pnpm add -D @types/ioredis
// Env:     REDIS_URL=redis://localhost:6379
// Change one line in index.ts:
//   import { RedisStateStore } from "./services/state-store.js";
//   const store = new RedisStateStore();
//
// import Redis from "ioredis";
//
// export class RedisStateStore implements IStateStore {
//   private readonly client = new Redis(process.env["REDIS_URL"] ?? "redis://localhost:6379");
//
//   async get(key: string) { return this.client.get(key); }
//   async set(key: string, value: string, ttlMs?: number) {
//     if (ttlMs) await this.client.set(key, value, "PX", ttlMs);
//     else await this.client.set(key, value);
//   }
//   async del(key: string) { await this.client.del(key); }
//
//   async hget(key: string, field: string) { return this.client.hget(key, field); }
//   async hset(key: string, field: string, value: string) { await this.client.hset(key, field, value); }
//   async hgetall(key: string) { return this.client.hgetall(key) as Promise<Record<string, string>>; }
//
//   async lpush(key: string, ...values: string[]) { return this.client.lpush(key, ...values); }
//   async rpush(key: string, ...values: string[]) { return this.client.rpush(key, ...values); }
//   async lrange(key: string, start: number, stop: number) { return this.client.lrange(key, start, stop); }
//
//   async subscribe(channel: string, listener: (msg: string) => void) {
//     const sub = this.client.duplicate();
//     await sub.subscribe(channel);
//     sub.on("message", (_ch, msg) => listener(msg));
//   }
//   async publish(channel: string, message: string) { await this.client.publish(channel, message); }
//   async unsubscribe(channel: string) { await this.client.unsubscribe(channel); }
// }
// ─────────────────────────────────────────────────────────────────────────────
