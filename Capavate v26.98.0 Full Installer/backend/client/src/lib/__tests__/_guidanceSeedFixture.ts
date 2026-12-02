/**
 * MSPV W0-08 phase 2 · test fixture: answers GET /api/guidance from the
 * version-1 seed records (scripts/guidance/seed_inputs/version1_extracted.json,
 * the rows 0259 inserts; verify_seed.mjs proves they read back unchanged).
 * Component tests that mock apiRequest use it so a guidance read returns what
 * the database would return after the seed.
 */
import fs from "node:fs";
import path from "node:path";
import type { GuidanceRecordView } from "../guidance";

interface SeedRecord { key: string; title: string | null; body: string; why: string | null; example: string | null }

const SEED_FILE = path.resolve(__dirname, "../../../../scripts/guidance/seed_inputs/version1_extracted.json");
const seed = JSON.parse(fs.readFileSync(SEED_FILE, "utf8")) as { records: SeedRecord[] };

const RECORDS: Record<string, GuidanceRecordView> = Object.fromEntries(
  seed.records.map((r) => [r.key, { body: r.body, title: r.title, why: r.why, example: r.example, ruleReference: null, glossaryKeys: null, version: 1 }]),
);

/* MSPV Wave 1 (LD-W1-18): the Wave 1 item files (the rows 0278 inserts) added to the version-1
   records. Only NEW keys are added: a Wave 1 revision of an existing key (a version-2 draft such as
   wizard.administrator_mode.help.next) is not served here, exactly as the W0-09 corrections in 0259
   are not, because this fixture is the version-1 state the byte-identity test compares the source
   catalogue against; approved revisions are what the database shows afterwards. */
interface Wave1Record extends SeedRecord { version?: number; rule_reference?: string | null; glossary_keys?: string[] }
/* MSPV Wave 2 (LD-W2-21): the Wave 2 item files (the rows 0290 inserts) are read the same way, after Wave 1. */
const LATER_WAVE_ITEMS: Array<[string, RegExp]> = [
  [path.resolve(__dirname, "../../../../scripts/guidance/seed_inputs/wave1/items"), /^W1-\d{2}\.json$/],
  [path.resolve(__dirname, "../../../../scripts/guidance/seed_inputs/wave2/items"), /^W2-\d{2}\.json$/],
  /* MSPV Wave 3: the Wave 3 item files (the rows 0298 inserts), after Wave 2. */
  [path.resolve(__dirname, "../../../../scripts/guidance/seed_inputs/wave3/items"), /^W3-\d{2}\.json$/],
];
for (const [dir, itemFile] of LATER_WAVE_ITEMS) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((n) => itemFile.test(n)).sort()) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Wave1Record[];
    for (const r of rows) {
      if (RECORDS[r.key]) continue;
      RECORDS[r.key] = { body: r.body, title: r.title, why: r.why, example: r.example, ruleReference: r.rule_reference ?? null, glossaryKeys: r.glossary_keys?.length ? r.glossary_keys : null, version: r.version ?? 1 };
    }
  }
}

export function seedGuidanceRecord(key: string): GuidanceRecordView | null {
  return RECORDS[key] ?? null;
}

export function isGuidanceRead(url: string): boolean {
  return url.startsWith("/api/guidance?");
}

/** The body GET /api/guidance would send for this URL once 0259 is applied. */
export function seedGuidanceBody(url: string): { ok: true; records: Record<string, GuidanceRecordView>; missing: string[] } {
  const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",").filter(Boolean);
  const records: Record<string, GuidanceRecordView> = {};
  const missing: string[] = [];
  for (const k of keys) {
    if (RECORDS[k]) records[k] = RECORDS[k];
    else missing.push(k);
  }
  return { ok: true, records, missing };
}

/** A Response-like answer for an apiRequest mock. */
export function seedGuidanceResponse(url: string): Response {
  const body = seedGuidanceBody(url);
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
