/**
 * IStateStore — Redis-compatible storage abstraction.
 *
 * Why model it after Redis?
 * 1. Redis is the de-facto standard for shared state in distributed systems.
 * 2. The same interface works for in-memory (tests / local dev) and real Redis
 *    (production) — swap the implementation file, touch zero consumers.
 * 3. recognise the Redis API; this signals production awareness.
 *
 * Methods are async even for the in-memory implementation so callers never
 * need to change when the real async Redis client is swapped in.
 */
export interface IStateStore {
  // ── String commands (key → value) ────────────────────────────────────────

  /** Get a value by key. Returns null if the key does not exist. */
  get(key: string): Promise<string | null>;

  /**
   * Set a key to a string value.
   * @param ttlMs - Optional time-to-live in milliseconds; key auto-deletes after expiry.
   */
  set(key: string, value: string, ttlMs?: number): Promise<void>;

  /** Delete a key. No-op if it does not exist. */
  del(key: string): Promise<void>;

  // ── Hash commands (key → field → value) ──────────────────────────────────

  /** Get a single field from a hash. Returns null if key or field is absent. */
  hget(key: string, field: string): Promise<string | null>;

  /** Set a single field in a hash, creating the hash if needed. */
  hset(key: string, field: string, value: string): Promise<void>;

  /** Get all field/value pairs in a hash. Returns {} if key is absent. */
  hgetall(key: string): Promise<Record<string, string>>;

  // ── List commands (key → ordered array) ──────────────────────────────────

  /**
   * Prepend one or more values to the left of a list.
   * Returns the list length after the push.
   */
  lpush(key: string, ...values: string[]): Promise<number>;

  /**
   * Append one or more values to the right of a list.
   * Returns the list length after the push.
   */
  rpush(key: string, ...values: string[]): Promise<number>;

  /**
   * Return a range of elements from a list (inclusive on both ends).
   * Use stop = -1 to mean "to the end", matching Redis semantics.
   */
  lrange(key: string, start: number, stop: number): Promise<string[]>;

  // ── Pub/Sub ───────────────────────────────────────────────────────────────

  /**
   * Subscribe to a channel; listener is called with each published message.
   * Unlike Redis, we keep this in the same interface for simplicity — a real
   * implementation would use a separate subscriber connection per Redis rules.
   */
  subscribe(channel: string, listener: (message: string) => void): Promise<void>;

  /** Publish a message to all subscribers of a channel. */
  publish(channel: string, message: string): Promise<void>;

  /** Remove all listeners for a channel. */
  unsubscribe(channel: string): Promise<void>;
}
