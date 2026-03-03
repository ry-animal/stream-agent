/**
 * Seed script — creates and populates inventory.db with outdoor retail data.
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
  // Footwear
  ["BT-001", "Merrell Moab 3 Mid Waterproof Hiking Boot",      24, 149.99],
  ["BT-002", "Salomon X Ultra 4 GTX Hiking Shoe",              18, 169.99],
  ["BT-003", "KEEN Targhee III Waterproof Hiking Boot",         31, 159.95],
  ["BT-004", "La Sportiva Ultra Raptor II Trail Runner",        12, 139.95],
  ["BT-005", "Danner Trail 2650 GTX Hiking Shoe",               8, 179.95],
  ["SD-001", "Teva Hurricane XLT2 Sandal",                     45, 69.99],

  // Backpacks
  ["BP-001", "Osprey Atmos AG 65 Backpack",                    10, 299.95],
  ["BP-002", "Gregory Baltoro 75 Backpack",                      5, 349.95],
  ["BP-003", "Deuter Aircontact Lite 50+10 Backpack",          14, 249.99],
  ["BP-004", "REI Co-op Flash 55 Backpack",                    22, 199.95],
  ["BP-005", "Osprey Daylite Plus Daypack",                    38, 74.95],

  // Tents
  ["TN-001", "Big Agnes Copper Spur HV UL2 Tent",               6, 449.95],
  ["TN-002", "MSR Hubba Hubba NX 2-Person Tent",                9, 479.95],
  ["TN-003", "REI Co-op Half Dome SL 2+ Tent",                 15, 279.95],
  ["TN-004", "NEMO Dagger Osmo 2P Tent",                        7, 429.95],

  // Sleeping bags & pads
  ["SB-001", "REI Co-op Magma 15 Sleeping Bag",                11, 369.95],
  ["SB-002", "Kelty Cosmic 20 Sleeping Bag",                   28, 99.95],
  ["SB-003", "Western Mountaineering UltraLite 20",             4, 530.00],
  ["SP-001", "Therm-a-Rest NeoAir XLite NXT Sleeping Pad",    16, 214.95],
  ["SP-002", "REI Co-op Flash Insulated Air Sleeping Pad",     20, 149.95],

  // Jackets & layers
  ["JK-001", "Patagonia Nano Puff Jacket",                     19, 249.00],
  ["JK-002", "Arc'teryx Atom LT Hoody",                         8, 289.00],
  ["JK-003", "REI Co-op Rainier Rain Jacket",                  32, 119.95],
  ["JK-004", "The North Face ThermoBall Eco Jacket",            15, 230.00],
  ["FL-001", "Patagonia R1 Air Full-Zip Fleece",               21, 169.00],

  // Camp kitchen
  ["CK-001", "MSR PocketRocket 2 Stove",                       40, 54.95],
  ["CK-002", "Jetboil Flash Cooking System",                   17, 124.95],
  ["CK-003", "GSI Outdoors Halulite Microdualist Cook Set",    25, 49.95],
  ["WB-001", "Nalgene Wide-Mouth 32oz Water Bottle",           60, 14.95],
  ["WF-001", "Sawyer Squeeze Water Filter",                    35, 37.95],

  // Trekking poles & accessories
  ["TP-001", "Black Diamond Trail Ergo Cork Trekking Poles",   20, 89.95],
  ["TP-002", "REI Co-op Traverse Trekking Poles",              30, 69.95],
  ["HL-001", "Black Diamond Spot 400 Headlamp",                42, 44.95],
  ["HL-002", "Petzl Actik Core Headlamp",                      28, 79.95],
];

db.transaction(() => { for (const row of items) insertItem.run(...row); })();

// ── Product docs (FTS5 full-text search) ────────────────────────────────────

const insertDoc = db.prepare(
  "INSERT INTO product_docs (title, body) VALUES (?, ?)"
);

const docs: [string, string][] = [
  [
    "Hiking Boots & Shoes",
    "We carry a full range of hiking boots and trail shoes from top brands. " +
    "The Merrell Moab 3 Mid (BT-001) is our best-selling hiking boot — waterproof, breathable, and " +
    "great for day hikes and light backpacking. The Salomon X Ultra 4 GTX (BT-002) offers " +
    "advanced chassis for stability on technical terrain. The KEEN Targhee III (BT-003) features " +
    "a roomy toe box and excellent waterproofing. For trail running, the La Sportiva Ultra Raptor II " +
    "(BT-004) provides aggressive grip and rock protection. The Danner Trail 2650 GTX (BT-005) " +
    "is a lightweight hiker with Vibram Megagrip outsole.",
  ],
  [
    "Footwear Sizing & Fit Guide",
    "Hiking boots should be fitted with the socks you plan to hike in. We recommend going " +
    "half a size up from your street shoe size. Toes should not touch the front of the boot " +
    "when going downhill. Break in leather boots for 2-3 short hikes before a long trip. " +
    "Trail runners generally fit true to size. We offer free in-store fitting consultations.",
  ],
  [
    "Backpacking Packs",
    "Our backpacking packs range from ultralight to full-featured expedition models. " +
    "The Osprey Atmos AG 65 (BP-001) uses Anti-Gravity suspension for exceptional comfort " +
    "on multi-day trips. The Gregory Baltoro 75 (BP-002) is built for heavy loads with " +
    "Response A3 suspension. The Deuter Aircontact Lite 50+10 (BP-003) offers great ventilation. " +
    "The REI Co-op Flash 55 (BP-004) is our best value ultralight option at under 2 lbs. " +
    "For day hikes, the Osprey Daylite Plus (BP-005) has 20L capacity with hydration compatibility.",
  ],
  [
    "Pack Fitting Guide",
    "A properly fitted pack distributes 80% of weight to your hips. Measure your torso length " +
    "from C7 vertebra to the iliac crest. Most packs come in S/M/L torso sizes. We offer " +
    "free pack fitting in-store. Load lifter straps should angle back at 45 degrees from your " +
    "shoulders. Hip belt should sit on top of your hip bones.",
  ],
  [
    "Tents & Shelters",
    "We carry 2-person and 3-person backpacking tents from leading brands. " +
    "The Big Agnes Copper Spur HV UL2 (TN-001) is ultralight at 2 lbs 12 oz with high-volume " +
    "architecture. The MSR Hubba Hubba NX (TN-002) is a classic 2-person tent with easy setup. " +
    "The REI Co-op Half Dome SL 2+ (TN-003) offers the best value with generous interior space. " +
    "The NEMO Dagger Osmo 2P (TN-004) uses Osmo fabric that resists stretching when wet.",
  ],
  [
    "Sleeping Bags",
    "Choose your sleeping bag based on the lowest temperature you expect. " +
    "The REI Magma 15 (SB-001) is a premium 850-fill down bag rated to 15F. " +
    "The Kelty Cosmic 20 (SB-002) is our best budget pick at $99 with synthetic insulation. " +
    "The Western Mountaineering UltraLite 20 (SB-003) is handmade in the USA with 850+ fill " +
    "goose down — the gold standard for ultralight backpacking.",
  ],
  [
    "Sleeping Pads",
    "A sleeping pad provides insulation (R-value) and cushioning. " +
    "The Therm-a-Rest NeoAir XLite NXT (SP-001) has an R-value of 4.5 and weighs just 12.5 oz — " +
    "ideal for 3-season backpacking. The REI Flash Insulated Air (SP-002) offers great comfort " +
    "at a lower price point with R-value 3.7.",
  ],
  [
    "Jackets & Outerwear",
    "Layer up with our selection of insulated jackets, rain shells, and fleeces. " +
    "The Patagonia Nano Puff (JK-001) is a versatile synthetic insulated jacket for cool conditions. " +
    "The Arc'teryx Atom LT Hoody (JK-002) uses Coreloft insulation and is a top-rated midlayer. " +
    "The REI Rainier Rain Jacket (JK-003) is a waterproof breathable shell at a great price. " +
    "The North Face ThermoBall Eco (JK-004) uses recycled ThermoBall insulation that performs " +
    "when wet. The Patagonia R1 Air (FL-001) is a breathable performance fleece for active use.",
  ],
  [
    "Layering System Guide",
    "Use a 3-layer system: base layer (moisture wicking), mid layer (insulation), " +
    "and outer layer (wind and rain protection). In summer, a lightweight base plus rain shell may be enough. " +
    "In winter or at altitude, add a puffy insulated jacket as a mid layer. Avoid cotton — " +
    "it absorbs moisture and loses insulation when wet. Merino wool and synthetic fabrics are best.",
  ],
  [
    "Camp Stoves & Cookware",
    "The MSR PocketRocket 2 (CK-001) is an ultralight canister stove weighing just 2.6 oz — " +
    "boils a liter in 3.5 minutes. The Jetboil Flash (CK-002) is an integrated cooking system " +
    "with a 1L insulated cup and push-button igniter — boils in 100 seconds. " +
    "The GSI Halulite Microdualist (CK-003) is a compact 2-person cook set. " +
    "All canister stoves use isobutane-propane fuel canisters (sold separately).",
  ],
  [
    "Water Treatment",
    "Always treat water from natural sources. The Sawyer Squeeze (WF-001) is our top-selling " +
    "filter — removes 99.99999% of bacteria and 99.9999% of protozoa. Weighs 3 oz and filters " +
    "up to 100,000 gallons. Attach directly to a water bottle or use with the included squeeze pouch. " +
    "For virus protection (international travel), consider chemical treatment or a purifier.",
  ],
  [
    "Trekking Poles",
    "Trekking poles reduce impact on knees by up to 25% on descents. " +
    "The Black Diamond Trail Ergo Cork (TP-001) has ergonomic cork grips and FlickLock adjustment. " +
    "The REI Traverse (TP-002) is our best-value aluminum pole with foam grips. " +
    "Set pole length so your elbow is at 90 degrees on flat ground. Shorten for uphill, " +
    "lengthen for downhill.",
  ],
  [
    "Headlamps",
    "A headlamp is essential gear for any outdoor trip. The Black Diamond Spot 400 (HL-001) " +
    "puts out 400 lumens with red night vision mode and weighs 2.7 oz. " +
    "The Petzl Actik Core (HL-002) is rechargeable via USB-C with 450 lumens and also accepts " +
    "AAA batteries as backup. Both are IPX68 waterproof rated.",
  ],
  [
    "Return Policy & Warranty",
    "We offer a 60-day return policy on all gear with original tags and packaging. " +
    "Used gear can be returned within 30 days if you are not satisfied. " +
    "Footwear must be tried on indoor surfaces only for full refund eligibility. " +
    "Most brands carry manufacturer warranties ranging from 1 year to lifetime. " +
    "We honor all manufacturer warranty claims in-store.",
  ],
  [
    "Store Services",
    "We offer free pack fitting, boot fitting, and gear consultations in-store. " +
    "Gear rentals available for tents, sleeping bags, and backpacks — starting at $25 per weekend. " +
    "We host free outdoor skills clinics every Saturday morning. " +
    "Members get 10% back on full-price purchases as an annual dividend.",
  ],
];

db.transaction(() => { for (const doc of docs) insertDoc.run(...doc); })();

const dbPath = join(__dirname, "../inventory.db");
console.log(`Seeded ${items.length} inventory rows and ${docs.length} product docs.`);
console.log(`Database: ${dbPath}`);
