/**
 * Seed script — creates and populates inventory.db.
 *
 * Run from the repo root:
 *   pnpm --filter '@stream-agent/server' tsx scripts/seed.ts
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = new Database(join(__dirname, "../inventory.db"));

// ── Schema ──────────────────────────────────────────────────────────────────

db.exec(`
  DROP TABLE IF EXISTS inventory;
  CREATE TABLE inventory (
    sku   TEXT PRIMARY KEY,
    name  TEXT NOT NULL,
    stock INTEGER NOT NULL,
    price REAL NOT NULL
  );

  DROP TABLE IF EXISTS product_docs;
  CREATE VIRTUAL TABLE product_docs USING fts5(title, body);
`);

// ── Inventory rows ───────────────────────────────────────────────────────────

const insertItem = db.prepare(
  "INSERT INTO inventory (sku, name, stock, price) VALUES (?, ?, ?, ?)"
);

const items: [string, string, number, number][] = [
  ["WGT-001", "Widget A",            42,  9.99],
  ["WGT-002", "Widget B Pro",        18, 24.99],
  ["GDG-001", "Gadget Starter Kit",   7, 49.99],
  ["GDG-002", "Gadget Pro Bundle",    3, 99.99],
  ["CBL-001", "USB-C Cable 1m",      200,  4.99],
  ["CBL-002", "USB-C Cable 2m",      150,  6.99],
  ["PWR-001", "Power Adapter 65W",    55, 29.99],
  ["PWR-002", "Power Bank 20000mAh",  12, 39.99],
  ["MNT-001", "Desk Mount Arm",        8, 59.99],
  ["MNT-002", "Wall Mount Bracket",   22, 19.99],
];

db.transaction(() => { for (const row of items) insertItem.run(...row); })();

// ── Product docs (FTS5 full-text search) ────────────────────────────────────

const insertDoc = db.prepare(
  "INSERT INTO product_docs (title, body) VALUES (?, ?)"
);

const docs: [string, string][] = [
  [
    "Widget A",
    "Widget A (SKU: WGT-001) is a compact, durable component for light assembly. " +
    "Rated 10kg load. Grey or black. 1-year warranty. Compatible with Widget B Pro brackets.",
  ],
  [
    "Widget B Pro",
    "Widget B Pro (SKU: WGT-002) is the pro-grade version. Reinforced casing, 25kg load. " +
    "Includes mounting hardware. 2-year warranty. Best paired with Desk Mount Arm.",
  ],
  [
    "Gadget Starter Kit",
    "Gadget Starter Kit (SKU: GDG-001) includes one Gadget unit, USB-C cable, and quick-start guide. " +
    "Requires 65W power adapter (sold separately). Compatible with all Pro Bundle accessories.",
  ],
  [
    "Gadget Pro Bundle",
    "Gadget Pro Bundle (SKU: GDG-002) includes Gadget Pro unit, 65W adapter, 2m USB-C cable, " +
    "and premium carrying case. 3-year warranty. Recommended for professional use.",
  ],
  [
    "Power and Cables Policy",
    "All power adapters and cables carry 1-year warranty. USB-C cables rated for 100W fast charging. " +
    "Power Bank supports pass-through charging. 30-day returns with original packaging.",
  ],
  [
    "Mounting Solutions",
    "Desk Mount Arm (MNT-001) supports monitors up to 32in and 8kg. " +
    "Wall Mount Bracket (MNT-002) fits 75x75 and 100x100 VESA patterns. Hardware included.",
  ],
];

db.transaction(() => { for (const doc of docs) insertDoc.run(...doc); })();

const dbPath = join(__dirname, "../inventory.db");
console.log(`Seeded ${items.length} inventory rows and ${docs.length} product docs.`);
console.log(`Database: ${dbPath}`);
