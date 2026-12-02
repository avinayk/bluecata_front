/**
 * MSPV Wave 3 · post-build fix round 1 (review C, finding C2): a screen that asks for a guidance key as one audience must
 * have a seeded record for that audience (or for `all`), because the reader (server/lib/guidanceStore.ts) answers only the
 * session's audiences plus `all`. The founder consent card asked for a partner-only record and would have shown the
 * unavailable text to every founder even after approval. This scans every literal `<GuidanceText k="…" audience="…">`
 * in the client against the seed item files of every wave and the version-1 extraction.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../../../..");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== "__tests__" && entry.name !== "node_modules") walk(p, out); }
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

function seededAudiences(): Map<string, Set<string>> {
  const recs = new Map<string, Set<string>>();
  const add = (key: string, audience: string | undefined) => {
    if (!recs.has(key)) recs.set(key, new Set());
    recs.get(key)!.add(audience ?? "all");
  };
  const inputs = path.join(root, "scripts/guidance/seed_inputs");
  for (const wave of fs.readdirSync(inputs).filter((n) => /^wave\d+$/.test(n))) {
    const items = path.join(inputs, wave, "items");
    if (!fs.existsSync(items)) continue;
    for (const f of fs.readdirSync(items).filter((n) => n.endsWith(".json"))) {
      for (const r of JSON.parse(fs.readFileSync(path.join(items, f), "utf8")) as Array<{ key: string; audience?: string }>) add(r.key, r.audience);
    }
  }
  const v1 = JSON.parse(fs.readFileSync(path.join(inputs, "version1_extracted.json"), "utf8")) as { records: Array<{ key: string; audience?: string }> };
  for (const r of v1.records) add(r.key, r.audience);
  return recs;
}

describe("MSPV Wave 3 · guidance audience consistency", () => {
  it("every literal GuidanceText with an explicit audience has a seeded record readable by that audience", () => {
    const recs = seededAudiences();
    const pattern = /<GuidanceText\s+k="([^"$]+)"([^>]*?)>/gs;
    const problems: string[] = [];
    let checked = 0;
    for (const file of walk(path.join(root, "client/src"))) {
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(pattern)) {
        const key = m[1];
        const audience = /audience="(\w+)"/.exec(m[2])?.[1];
        const auds = recs.get(key);
        /* keys seeded only by the Wave 0 SQL (0259 W0-07 rows) are not in the item files; audience checks need a record to compare */
        if (!auds || !audience) continue;
        checked += 1;
        if (!auds.has(audience) && !auds.has("all")) problems.push(`${path.relative(root, file)}: ${key} asked as ${audience}, seeded for ${[...auds].sort().join(", ")}`);
      }
    }
    expect(checked).toBeGreaterThan(50);
    expect(problems).toEqual([]);
  });

  it("the founder consent card asks for founder-readable records for the closing date and the vehicle's mode", () => {
    const src = fs.readFileSync(path.join(root, "client/src/components/founder/ConsentRequestCard.tsx"), "utf8");
    expect(src).toContain('k="vote.ui.founder.closes" audience="founder"');
    expect(src).toContain('k="vote.ui.founder.mode" audience="founder"');
    expect(src).not.toContain('k="vote.ui.partner.closes" audience="founder"');
    const recs = seededAudiences();
    for (const key of ["vote.ui.founder.closes", "vote.ui.founder.mode"]) expect(recs.get(key)?.has("founder"), key).toBe(true);
    for (const mode of ["lp_ballot", "mirror_similarly_situated", "company_proxy_pending", "proxied", "sponsor_discretion", "proxied_to_lead"]) {
      expect(recs.get(`vote.mode.${mode}`)?.has("all"), mode).toBe(true);
    }
  });
});
