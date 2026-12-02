/**
 * MSPV Wave 3 · G3 · test fixture: answers GET /api/guidance from the version-1, Wave 1 and Wave 2 seed records (the shared
 * fixture) and from the Wave 3 item files of this group (W3-05 and W3-06), which the shared fixture does not read yet.
 * A key the shared fixture knows is answered by it; every other key is looked up in the two Wave 3 files.
 */
import fs from "node:fs";
import path from "node:path";
import type { GuidanceRecordView } from "../guidance";
import { seedGuidanceBody, seedGuidanceRecord } from "./_guidanceSeedFixture";

interface ItemRecord { key: string; title: string | null; body: string; why: string | null; example: string | null; rule_reference?: string | null }

const DIR = path.resolve(__dirname, "../../../../scripts/guidance/seed_inputs/wave3/items");
const W3: Record<string, GuidanceRecordView> = {};
for (const f of ["W3-05.json", "W3-06.json"]) {
  for (const r of JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as ItemRecord[]) {
    W3[r.key] = { body: r.body, title: r.title, why: r.why, example: r.example, ruleReference: r.rule_reference ?? null, glossaryKeys: null, version: 1 };
  }
}

export function g3GuidanceRecord(key: string): GuidanceRecordView | null {
  return seedGuidanceRecord(key) ?? W3[key] ?? null;
}

export function g3GuidanceResponse(url: string): Response {
  const base = seedGuidanceBody(url);
  const records: Record<string, GuidanceRecordView> = { ...base.records };
  const missing: string[] = [];
  for (const k of base.missing) { if (W3[k]) records[k] = W3[k]; else missing.push(k); }
  const body = { ok: true, records, missing };
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/** The text of a record with its tokens filled in, as GuidanceText renders it. */
export function g3Text(key: string, vars: Record<string, string | number> = {}): string {
  const r = g3GuidanceRecord(key);
  if (!r) throw new Error(`no seed record ${key}`);
  return Object.entries(vars).reduce((t, [k, v]) => t.split(`{${k}}`).join(String(v)), r.body);
}

/** The title of a seeded record, as `guidanceTitle` renders it (fix round 1, review C5). */
export function g3Title(key: string): string {
  const r = g3GuidanceRecord(key);
  if (!r || !r.title) throw new Error(`no seed record title ${key}`);
  return r.title;
}
