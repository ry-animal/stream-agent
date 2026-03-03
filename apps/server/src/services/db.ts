/**
 * Shared SQLite query functions for the inventory database.
 *
 * Both the MCP server (standalone testing) and the LangGraph retriever
 * import from here, keeping query logic in one place.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = new Database(join(__dirname, "../../inventory.db"));

export interface ProductDoc {
  title: string;
  body: string;
  rank: number;
}

export interface InventoryRow {
  sku: string;
  name: string;
  stock: number;
  price: number;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "in", "on", "at", "to", "for", "of", "with", "and", "or",
  "is", "are", "was", "were", "be", "been", "do", "does", "did", "have", "has",
  "had", "i", "you", "we", "they", "he", "she", "it", "my", "your", "our",
  "what", "which", "who", "how", "many", "much", "some", "any", "all",
  "can", "could", "would", "should", "will", "about", "that", "this", "there",
]);

/** Extract meaningful keywords from a natural-language query. */
function extractKeywords(query: string): string[] {
  return query
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/** FTS5 full-text search over the product_docs table. */
export function searchProducts(query: string): ProductDoc[] {
  const keywords = extractKeywords(query);
  if (keywords.length === 0) return [];
  // Join with OR so any keyword can match; use * suffix for prefix matching.
  const ftsQuery = keywords.map((k) => `${k}*`).join(" OR ");
  return db
    .prepare(
      `SELECT title, body, rank
       FROM product_docs
       WHERE product_docs MATCH ?
       ORDER BY rank
       LIMIT 5`
    )
    .all(ftsQuery) as ProductDoc[];
}

/** LIKE search on the inventory table by product name or partial SKU. */
export function queryInventory(search: string): InventoryRow[] {
  const keywords = extractKeywords(search);
  if (keywords.length === 0) return [];
  // Match any keyword against the name column.
  const clauses = keywords.map(() => "name LIKE ?");
  const params = keywords.map((k) => `%${k}%`);
  return db
    .prepare(
      `SELECT sku, name, stock, price
       FROM inventory
       WHERE ${clauses.join(" OR ")}
       LIMIT 10`
    )
    .all(...params) as InventoryRow[];
}
