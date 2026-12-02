/**
 * MSPV W0-08 phase 2 · the wizard reader names a seeded record for every piece
 * of copy it shows, and that record, with its tokens filled in, is the source
 * text byte for byte.
 *
 * The sweep walks every step under every jurisdiction, both US exemptions and
 * every deal shape, then sets each listed answer to each of its options in
 * turn, so conditional fields and answer-chosen help are reached. A help part
 * shown today must resolve. An option or static value that does not resolve
 * must be one the extraction recorded as data or computed.
 */
import { describe, it, expect } from "vitest";
import { WIZARD_DEFAULTS, WIZARD_PHASES, WIZARD_STEPS, fieldsFor, makeCtx, type WizardCtx, type WizardField, type WizardValues } from "@shared/spvWizardCatalogue";
import { interpolateGuidance } from "@shared/guidanceKeys";
import {
  WIZARD_GUIDANCE_KEYS, /* MSPV Wave 1: the version-1 index united with the Wave 1 index */
  WIZARD_HELP_PARTS,
  WIZARD_VALUE_SELECTORS,
  resolveWizardKey,
  wizardGuidanceVars,
  wizardHelpKey,
  wizardOptionKey,
  wizardCompareKey,
  wizardGlossaryKey,
  wizardNeedsKey,
  wizardPhaseKey,
  wizardStepKeys,
  wizardTimelineKey,
  wizardValueKey,
} from "../guidanceWizard";
import { SPV_WIZARD_COMPARE, SPV_WIZARD_GLOSSARY, SPV_WIZARD_NEEDS, SPV_WIZARD_STEP_COPY, SPV_WIZARD_TIMELINE } from "@/pages/partner/spvWizard/spvWizardCopy";
import { WIZARD_VALUE_LOOKUPS } from "../guidanceWizardKeys.generated";
import { seedGuidanceRecord } from "./_guidanceSeedFixture";
import fs from "node:fs";
import path from "node:path";

const extraction = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../../scripts/guidance/seed_inputs/version1_extracted.json"), "utf8"),
) as { exclusions: Array<{ key: string }> };
const EXCLUDED = new Set(extraction.exclusions.map((e) => e.key));

const str = (x: unknown) => (x == null ? "" : String(x));

function scenarios(): Array<{ v: WizardValues; ctx: WizardCtx }> {
  const jurs = (fieldsFor(2, WIZARD_DEFAULTS, makeCtx(WIZARD_DEFAULTS)).find((f) => f.k === "jur")?.options ?? []).map((o) => o[0]);
  const out: Array<{ v: WizardValues; ctx: WizardCtx }> = [];
  /* answers typed rather than picked, which open further fields */
  /* MSPV Wave 1 (W1-01, W1-02): a managed administration answer at step 1 opens the managed-only
     fields of later steps (portfolio vote policy), which the same-step sweep cannot reach alone.
     MSPV Wave 2 (W2-02, LD-W2-08): the two record-only reference answers appear only once a round prefill has set
     them, so the typed scenario carries them. */
  const typed: WizardValues = { pref: "8", catchup: "partial", m1: "1", m2: "1", m5: "1", min_close: "1000", geo: ["other"], inv_geo: ["other"], administration: "sponsor_partner", reference_price_exact: "1.25", reference_minimum_minor: "2500000" };
  for (const jur of ["", ...jurs]) for (const us_exempt of ["506b", "506c"]) for (const deal of ["", "one", "pooled", "series"]) for (const extra of [{}, typed]) {
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur, us_exempt, deal, ...extra };
    out.push({ v, ctx: makeCtx(v) });
  }
  return out;
}

const optionValues = (f: WizardField): unknown[] =>
  f.type === "radio" || f.type === "select" ? (f.options ?? []).map((o) => o[0]) : f.type === "multi" ? (f.options ?? []).map((o) => [o[0]]) : [];

/**
 * Each base scenario, plus each listed answer set to each of its options; a
 * field that only appears after such an answer has its own options swept once
 * more, so fields two answers deep are reached.
 */
function sweep(visit: (f: WizardField, step: number, v: WizardValues, ctx: WizardCtx) => void) {
  const walk = (step: number, v: WizardValues, known: ReadonlySet<string>, depth: number) => {
    const ctx = makeCtx(v);
    const fields = fieldsFor(step, v, ctx);
    for (const f of fields) visit(f, step, v, ctx);
    if (depth === 0) return;
    const here = new Set(fields.map((x) => x.k));
    for (const f of fields) {
      if (known.has(f.k)) continue;
      for (const value of optionValues(f)) walk(step, { ...v, [f.k]: value }, here, depth - 1);
    }
  };
  for (const base of scenarios()) for (let step = 0; step < WIZARD_STEPS.length; step++) walk(step, base.v, new Set(), 2);
}

const shown = (key: string, v: WizardValues, ctx: WizardCtx) => {
  const r = seedGuidanceRecord(key);
  return r ? interpolateGuidance(r.body, wizardGuidanceVars(v, ctx)) : null;
};

describe("W0-08 wizard reader · keys and byte identity", () => {
  it("every help part shown resolves to a seeded record equal to the source text", () => {
    let checked = 0;
    const bad: string[] = [];
    sweep((f, _step, v, ctx) => {
      for (const p of WIZARD_HELP_PARTS) {
        const text = f.help?.[p];
        if (!text) continue;
        const key = wizardHelpKey(f.k, p, ctx, v);
        checked++;
        if (!key) bad.push(`${f.k}.${p}: no key`);
        else if (shown(key, v, ctx) !== text) bad.push(`${key}: record differs from the source text`);
      }
    });
    expect(bad.slice(0, 10)).toEqual([]);
    expect(checked).toBeGreaterThan(1000);
  });

  it("every option label and description resolves and matches, or is data the extraction excluded", () => {
    let checked = 0;
    const bad: string[] = [];
    sweep((f, _step, v, ctx) => {
      if (f.type !== "radio" && f.type !== "select" && f.type !== "multi") return;
      for (const [value, label, desc] of f.options ?? []) {
        const parts: Array<["label" | "description", string | undefined]> = [["label", label], ["description", desc]];
        for (const [part, text] of parts) {
          if (!text) continue;
          checked++;
          const key = wizardOptionKey(f.k, value, part, ctx, v);
          if (!key) {
            if (!EXCLUDED.has(`wizard.${f.k}.option`)) bad.push(`${f.k} ${value} ${part}: no key and not excluded`);
          } else if (shown(key, v, ctx) !== text) bad.push(`${key}: record differs from the source text`);
        }
      }
    });
    expect(bad.slice(0, 10)).toEqual([]);
    expect(checked).toBeGreaterThan(500);
  });

  it("every plain static value resolves and matches, or is computed or HTML as recorded", () => {
    let checked = 0;
    const bad: string[] = [];
    sweep((f, step, v, ctx) => {
      if (f.type !== "static") return;
      const text = str(f.value);
      checked++;
      if (text.includes("<")) {
        if (!EXCLUDED.has(`wizard.${f.k}.value`)) bad.push(`${f.k}: HTML value not recorded as excluded`);
        return;
      }
      const key = wizardValueKey(f.k, step, ctx, v);
      if (!key) {
        if (!EXCLUDED.has(`wizard.${f.k}.value`)) bad.push(`${f.k} (step ${step}): no key and not excluded`);
      } else if (shown(key, v, ctx) !== text) bad.push(`${key}: record differs from the source text`);
    });
    expect(bad.slice(0, 10)).toEqual([]);
    expect(checked).toBeGreaterThan(50);
  });

  it("the sweep and the step, glossary, compare, needs, timeline and phase lists reach every seeded wizard key", () => {
    const reached = new Set<string>();
    const add = (k: string | null) => { if (k) reached.add(k); };
    sweep((f, step, v, ctx) => {
      for (const p of WIZARD_HELP_PARTS) if (f.help?.[p]) add(wizardHelpKey(f.k, p, ctx, v));
      for (const [value, , desc] of f.options ?? []) { add(wizardOptionKey(f.k, value, "label", ctx, v)); if (desc) add(wizardOptionKey(f.k, value, "description", ctx, v)); }
      if (f.type === "static") add(wizardValueKey(f.k, step, ctx, v));
    });
    for (const c of SPV_WIZARD_STEP_COPY) { const k = wizardStepKeys(c.id); add(k.title); add(k.question); add(k.intro); }
    Object.keys(SPV_WIZARD_GLOSSARY).forEach((t) => add(wizardGlossaryKey(t)));
    Object.keys(SPV_WIZARD_COMPARE).forEach((t) => add(wizardCompareKey(t)));
    Object.keys(SPV_WIZARD_NEEDS).forEach((t) => add(wizardNeedsKey(t)));
    SPV_WIZARD_TIMELINE.forEach((t) => add(wizardTimelineKey(t[0])));
    WIZARD_PHASES.forEach(([label]) => add(wizardPhaseKey(label)));
    expect([...WIZARD_GUIDANCE_KEYS].filter((k) => !reached.has(k))).toEqual([]);
    expect([...reached].filter((k) => !WIZARD_GUIDANCE_KEYS.has(k))).toEqual([]);
  });

  it("step copy, glossary, compare, needs, timeline and phase records equal the source", () => {
    const body = (k: string | null) => (k ? seedGuidanceRecord(k)?.body : undefined);
    for (const c of SPV_WIZARD_STEP_COPY) {
      const k = wizardStepKeys(c.id);
      expect(body(k.title)).toBe(c.t);
      expect(body(k.question)).toBe(c.q);
      expect(k.intro ? body(k.intro) : "").toBe(c.intro ?? "");
    }
    for (const [term, def] of Object.entries(SPV_WIZARD_GLOSSARY)) {
      expect(seedGuidanceRecord(wizardGlossaryKey(term))?.title).toBe(term);
      expect(body(wizardGlossaryKey(term))).toBe(def);
    }
    for (const [name, card] of Object.entries(SPV_WIZARD_COMPARE)) {
      const t = JSON.parse(body(wizardCompareKey(name))!);
      expect(t.cols).toEqual(card.cols);
      expect(t.rows).toEqual(card.rows);
    }
    for (const [name, list] of Object.entries(SPV_WIZARD_NEEDS)) expect(JSON.parse(body(wizardNeedsKey(name))!)).toEqual(list);
    for (const row of SPV_WIZARD_TIMELINE) expect(JSON.parse(body(wizardTimelineKey(row[0]))!)).toEqual([...row]);
    for (const [label] of WIZARD_PHASES) expect(body(wizardPhaseKey(label))).toBe(label);
  });

  it("the answer-chosen help follows the condition and the default branch", () => {
    const base = { ...WIZARD_DEFAULTS, jur: "delaware" };
    const b = { ...base, us_exempt: "506b" };
    const c = { ...base, us_exempt: "506c" };
    expect(resolveWizardKey("wizard.scope.help.next", makeCtx(b), b)).toBe("wizard.scope.help.next.us_506b");
    expect(resolveWizardKey("wizard.scope.help.next", makeCtx(c), c)).toBe("wizard.scope.help.next.otherwise");
  });

  it("every value lookup selector is implemented, and an unknown code falls to .unset", () => {
    for (const selector of Object.values(WIZARD_VALUE_LOOKUPS)) expect(WIZARD_VALUE_SELECTORS[selector]).toBeTypeOf("function");
    const v = { ...WIZARD_DEFAULTS, deal: "", mode: "" };
    expect(wizardValueKey("mode", 1, makeCtx(v), v)).toMatch(/^wizard\.mode\.value(\.step_[a-z0-9_]+)?\.unset$/);
  });

  it("a key that is not seeded is data and resolves to nothing", () => {
    const v = { ...WIZARD_DEFAULTS };
    expect(wizardOptionKey("company", "co_123", "label", makeCtx(v), v)).toBeNull();
    expect(resolveWizardKey("wizard.no_such_field.help.what", makeCtx(v), v)).toBeNull();
  });

  it("every step's title and question are seeded, and an intro key is named only where one is seeded", () => {
    for (const s of WIZARD_STEPS) {
      const k = wizardStepKeys(s.id);
      expect(WIZARD_GUIDANCE_KEYS.has(k.title)).toBe(true);
      expect(WIZARD_GUIDANCE_KEYS.has(k.question)).toBe(true);
      if (k.intro) expect(WIZARD_GUIDANCE_KEYS.has(k.intro)).toBe(true);
    }
  });
});
