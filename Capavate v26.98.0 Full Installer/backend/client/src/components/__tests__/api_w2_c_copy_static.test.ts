/**
 * Partner API hub · Wave 2 · Group C — the wording rule of the sponsorship and delivery admin surfaces
 * (the Sponsorship plans tab of the pricing console; the Sponsorships, Receivables, Webhooks and
 * Deliveries tabs of the integration page), read from the source (TypeScript syntax tree, no rendering):
 *
 *  1. the new page files hold no sentence of their own: no JSX text with a letter or a digit in it,
 *     and no copy attribute written as a literal;
 *  2. every guidance record they name is seeded, by migration 0308 or by migration 0306;
 *  3. every `partner_intake.admin.*` record of migration 0308 is named: by its whole name in a page
 *     file, by a name prefix a page file writes, by a chip kind, or (a refusal) by the reason dialog,
 *     which shows the record of whatever code the server answered;
 *  4. the seeded wording follows the copy standard, and uses only the slots the page fills;
 *  5. every word migration 0307 lets the database store in a state column the pages show by name has
 *     a seeded record, read from the migration's own CHECK lists;
 *  6. migration 0308 holds exactly the records of the generated wording file, and its mirror is the
 *     same file; no record of 0306 is seeded a second time.
 *
 * The stored words that only the server code of the sponsorship and delivery routes writes (hold
 * reasons, Activity actions, operations, delivery failures, admin refusals) are checked in
 * `api_w2_c_stored_words_static.test.ts`, which reads that server code.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { PARTNER_INTAKE_ADMIN_SEED } from "../admin/partnerIntegrations/adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "../admin/partnerIntegrations/adminCopy.apiW2.generated";
import { PARTNER_INTAKE_ADMIN_SEED_WAVE_C } from "../admin/partnerIntegrations/adminCopy.waveC.generated";
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "../admin/partnerIntegrations/adminCopy.partnerBilling.generated"; /* PIN MOVE (lead, intake partner billing integration) */
import { storedPart } from "../admin/partnerIntegrations/copy";

const ROOT = path.resolve(__dirname, "../../../..");
const PREFIX = "partner_intake.admin.";
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const dir = (rel: string) =>
  fs.readdirSync(path.join(ROOT, rel)).filter((f) => /\.tsx?$/.test(f) && !f.includes(".generated.") && !f.includes(".test.")).map((f) => `${rel}/${f}`);

const NEW_FILES = [
  ...dir("client/src/pages/admin/partnerIntegrations/sponsorship"),
  ...dir("client/src/pages/admin/partnerIntegrations/delivery"),
  ...dir("client/src/components/admin/partnerIntegrations/sponsorshipDelivery"),
];
/** The integration page names the four new tabs; the Wave 1 scan already holds it to the no-literal rule. */
const DETAIL = "client/src/pages/admin/partnerIntegrations/IntegrationDetail.tsx";
const WIDGETS = "client/src/components/admin/partnerIntegrations/widgets.tsx";

const short = (seed: Readonly<Record<string, unknown>>) => new Set(Object.keys(seed).map((k) => k.slice(PREFIX.length)));
const W1 = short(PARTNER_INTAKE_ADMIN_SEED);
const W2 = short(PARTNER_INTAKE_ADMIN_SEED_W2);
/* PIN MOVE (lead, intake partner billing integration, R-N-4, R-N-6, R-N-8): the Receivables tab, the statements section and
   the plans tab name records of migration 0315 too; the "more than 140 of this seed" floor on 0308 below is unchanged. */
const WN = short(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING);
const SEEDED = new Set([...W1, ...W2, ...WN, ...short(PARTNER_INTAKE_ADMIN_SEED_WAVE_C)]);
const GROUPS = new Set([...SEEDED].map((k) => k.split(".")[0]));
const COPY_ATTRIBUTES = new Set(["placeholder", "title", "aria-label", "alt", "label", "aria-description", "aria-placeholder"]);

interface Scan { literalText: string[]; literalAttributes: string[]; keys: Set<string>; prefixes: Set<string> }

function scan(rel: string, text: string = read(rel)): Scan {
  const source = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Scan = { literalText: [], literalAttributes: [], keys: new Set(), prefixes: new Set() };
  const inGroup = (s: string) => GROUPS.has(s.split(".")[0]);
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && /[A-Za-z0-9]/.test(node.text)) out.literalText.push(`${rel}: ${node.text.trim()}`);
    if (ts.isJsxAttribute(node) && COPY_ATTRIBUTES.has(node.name.getText(source))) {
      const init = node.initializer;
      const literal = init && (ts.isStringLiteral(init) || (ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)));
      if (literal) out.literalAttributes.push(`${rel}: ${node.getText(source)}`);
    }
    if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteralLike(node.expression) && !ts.isJsxAttribute(node.parent) && /[A-Za-z0-9]/.test(node.expression.text)) {
      out.literalText.push(`${rel}: ${node.expression.text}`);
    }
    if (ts.isStringLiteralLike(node) && inGroup(node.text)) {
      /* a whole record name, or the first part of one handed to storedOption (it ends with an underscore) */
      if (/^[a-z_]+\.[a-z0-9_]*[a-z0-9]$/.test(node.text)) out.keys.add(node.text);
      else if (/^[a-z_]+\.[a-z0-9_]*_$/.test(node.text)) out.prefixes.add(node.text);
    }
    if (ts.isTemplateExpression(node) && /^[a-z_]+\.[a-z0-9_]*$/.test(node.head.text) && inGroup(node.head.text)) out.prefixes.add(node.head.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

const scans = NEW_FILES.map((rel) => scan(rel));
const detail = scan(DETAIL);
const namedKeys = new Set([...scans, detail].flatMap((s) => [...s.keys]));
const namedPrefixes = new Set(scans.flatMap((s) => [...s.prefixes]));

/** The chip kinds this release adds: a chip shows the record `state.<kind>_<stored word>`. */
const widgets = read(WIDGETS);
const NEW_CHIP_KINDS = ["plan", "sponsorship", "obligation", "webhook", "delivery"];

describe("the sponsorship and delivery admin files hold no sentence of their own", () => {
  it("scans the five surfaces and their shared file", () => {
    /* PIN MOVE (lead, intake partner billing integration, R-N-6): the statements section (Group B) sits in the sponsorship
       folder and is held to the same no-literal rule. */
    expect(NEW_FILES.map((f) => f.split("/").slice(-2).join("/")).sort()).toEqual([
      "delivery/DeliveriesTab.tsx", "delivery/WebhooksTab.tsx", "sponsorship/ReceivablesTab.tsx", "sponsorship/SponsorshipPlansTab.tsx",
      "sponsorship/SponsorshipsTab.tsx", "sponsorship/StatementsSection.tsx", "sponsorshipDelivery/api.ts",
    ]);
  });

  it("no JSX text with a letter or a digit in it", () => {
    expect(scans.flatMap((s) => s.literalText)).toEqual([]);
  });

  it("no copy attribute written as a literal", () => {
    expect(scans.flatMap((s) => s.literalAttributes)).toEqual([]);
  });

  it("the scan itself sees a literal sentence, a literal attribute, a record name and a name prefix when there is one", () => {
    const seen = scan("probe.tsx", 'export const P = () => <button title="Save now" data-testid="x">Save {"it"}{c.t("plans.new")}{storedOption(c, "state.event_", e)}{c.b(`state.delivery_error_${x}`)}. </button>;\n');
    expect(seen.literalText.map((t) => t.split(": ")[1])).toEqual(["Save", "it"]);
    expect(seen.literalAttributes).toEqual(['probe.tsx: title="Save now"']);
    expect([...seen.keys]).toEqual(["plans.new"]);
    expect([...seen.prefixes]).toEqual(["state.event_", "state.delivery_error_"]);
  });
});

describe("every record the new files name is seeded, and every record of migration 0308 is named", () => {
  it("every record named in a new file is seeded by migration 0308 or by migration 0306", () => {
    expect([...namedKeys].filter((k) => !SEEDED.has(k)).sort()).toEqual([]);
    expect([...namedKeys].filter((k) => W2.has(k)).length).toBeGreaterThan(140);
  });

  it("the integration page names the four new tabs by their own records", () => {
    for (const k of ["sponsorships.tab", "receivables.tab", "webhooks.tab", "deliveries.tab"]) {
      expect(detail.keys.has(k), k).toBe(true);
      expect(W2.has(k), k).toBe(true);
    }
  });

  it("the name prefixes the new files write, each with at least one seeded record", () => {
    /* PIN MOVE (lead, intake partner billing integration, R-N-1): the instalment state chip of the Receivables tab. */
    expect([...namedPrefixes].sort()).toEqual([
      "receivables.instalment_state_",
      "state.delivery_", "state.delivery_error_", "state.event_", "state.invoice_", "state.mode_", "state.obligation_", "state.sponsorship_", "state.sponsorship_hold_",
      "state.sponsorship_revoke_",
    ]);
    for (const p of namedPrefixes) expect([...SEEDED].some((k) => k.startsWith(p)), p).toBe(true);
  });

  it("the chip kinds this release adds are kinds of the shared chip, which shows the record state.<kind>_<word>", () => {
    const union = widgets.slice(widgets.indexOf("export type ChipKind ="), widgets.indexOf("const POSITIVE"));
    for (const kind of NEW_CHIP_KINDS) {
      expect(union).toContain(`"${kind}"`);
      expect(NEW_FILES.some((f) => read(f).includes(`kind="${kind}"`)), kind).toBe(true);
    }
    expect(widgets).toContain("const key = `state.${kind}_${value}`;");
  });

  it("every admin record of migration 0308 is named by a page file, a prefix, a chip kind or (a refusal) the reason dialog", () => {
    const viaPrefix = (k: string) => [...namedPrefixes].some((p) => k.startsWith(p));
    const viaChip = (k: string) => NEW_CHIP_KINDS.some((kind) => k.startsWith(`state.${kind}_`));
    /* the Activity and Held operations tabs of the first release name an action and an operation by the stored word */
    const pages = "client/src/pages/admin/partnerIntegrations";
    expect(read(`${pages}/ActivityTab.tsx`)).toContain("named(`state.action_${storedPart(r.action)}`, r.action)");
    expect(read(`${pages}/HeldOperationsTab.tsx`)).toContain("storedName(c, `state.operation_${storedPart(op.operation)}`, op.operation)");
    const viaEarlierTab = (k: string) => k.startsWith("state.action_") || k.startsWith("state.operation_");
    expect([...W2].filter(viaEarlierTab).length).toBe(22);
    const orphans = [...W2].filter((k) => !namedKeys.has(k) && !viaPrefix(k) && !viaChip(k) && !viaEarlierTab(k)).sort();
    /* what is left is the refusals; the reason dialog reads `refusal.<code in lower case>` for the code the server answered */
    expect(orphans.every((k) => k.startsWith("refusal."))).toBe(true);
    expect(orphans.length).toBeGreaterThan(0);
    expect(read("client/src/components/admin/partnerIntegrations/api.ts")).toContain("return { title: c.t(`refusal.${code}`), body: c.b(`refusal.${code}`), detail: null };");
    expect(read("client/src/components/admin/partnerIntegrations/ReasonDialog.tsx")).toContain("setProblem(refusalText(c, err));");
    for (const f of NEW_FILES.filter((f) => f.endsWith("Tab.tsx"))) expect(read(f), f).toContain("<ReasonDialog");
  });

  it("no group of records exists for a page that is not there", () => {
    expect([...new Set([...W2].map((k) => k.split(".")[0]))].sort()).toEqual(["deliveries", "plans", "receivables", "refusal", "sponsorships", "state", "webhooks"]);
  });
});

describe("the seeded wording of migration 0308 follows the copy standard", () => {
  const records = Object.entries(PARTNER_INTAKE_ADMIN_SEED_W2);
  /** The slots the page fills, by record. A slot left unfilled would be shown to the admin as written. */
  const SLOTS: Record<string, string[]> = {
    "plans.integration_option": ["partner", "mode"],
    "plans.consent_ready_version": ["version"],
    "plans.replaces": ["version"],
    "plans.partial": ["shown", "total"],
    "sponsorships.partial": ["shown", "total"],
    "webhooks.partial": ["shown", "total"],
    "deliveries.partial": ["shown", "total"],
    "receivables.currency_group": ["currency"],
  };

  it("no exclamation mark, emoji, markup, dash used as punctuation, or internal name", () => {
    const bad: string[] = [];
    for (const [key, r] of records) {
      for (const s of [r.title ?? "", r.body]) {
        if (/[!*_`<>]|\p{Extended_Pictographic}|—|–/u.test(s)) bad.push(`${key}: ${s}`);
        if (/\b(W1|W2|Wave \d|Group [ABC]|AM-API|D-API|kek|KEK|dead_letter|pending_acceptance|written_off|TODO)\b/.test(s)) bad.push(`${key}: ${s}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("every record has a body, and a help text ends with a full stop", () => {
    for (const [key, r] of records) {
      expect(r.body.trim().length, key).toBeGreaterThan(0);
      if (r.title !== null) expect(r.body, key).toMatch(/[.?]$/);
    }
  });

  it("a record uses only the slots the page fills for it, and the page fills every one", () => {
    for (const [key, r] of records) {
      const name = key.slice(PREFIX.length);
      const used = [...new Set(`${r.title ?? ""} ${r.body}`.match(/\{[a-z_]+\}/g) ?? [])].map((s) => s.slice(1, -1)).sort();
      expect(used, key).toEqual([...(SLOTS[name] ?? [])].sort());
    }
    /* the page hands the slots in the same call or element that names the record */
    const sources = NEW_FILES.map((f) => read(f)).join("\n");
    for (const [name, slots] of Object.entries(SLOTS)) {
      const at = sources.indexOf(`"${name}"`);
      expect(at, name).toBeGreaterThan(-1);
      const open = sources.indexOf("{ ", at);
      const filled = sources.slice(open, sources.indexOf("}", open));
      expect(open - at, name).toBeLessThan(80);
      for (const slot of slots) expect(filled, `${name} ${slot}`).toMatch(new RegExp(`\\b${slot}:`));
    }
  });

  it("a state name is a name, not a sentence: no title and no full stop", () => {
    for (const [key, r] of records) {
      if (!key.startsWith(`${PREFIX}state.`)) continue;
      expect(r.title, key).toBeNull();
      expect(r.body, key).not.toMatch(/\.$/);
    }
  });

  it("a refusal says what happened in its title and what to do in its body", () => {
    const refusals = records.filter(([key]) => key.startsWith(`${PREFIX}refusal.`));
    expect(refusals.length).toBeGreaterThanOrEqual(10);
    for (const [key, r] of refusals) {
      expect(r.title, key).not.toBeNull();
      expect(r.body, key).toMatch(/\.$/);
    }
  });

  it("the plans tab says the price rule and the consent requirement in words an administrator can act on", () => {
    const b = (k: string) => PARTNER_INTAKE_ADMIN_SEED_W2[`${PREFIX}${k}`].body;
    expect(b("plans.rule_paid")).toContain("an amount above zero and its currency");
    expect(b("plans.rule_zero")).toContain("a written reason");
    expect(b("plans.rule_network")).toContain("No term, no amount and no currency");
    expect(b("plans.consent_missing")).toContain("activation will be refused until the wording is approved");
    expect(b("sponsorships.revoke")).toBe(
      "Withdraws a sponsorship that is waiting for the founder or is held. The company keeps its account and gets no included membership; the founder can buy a membership directly. A sponsorship that is active or ended cannot be revoked here.",
    );
    expect(b("webhooks.register_note")).toBe("A partner registers its own destinations and signing secrets through the API. Capavate staff do not enter a partner's secret here.");
  });
});

describe("the admin help says what the server does (post-build review, AM-API-63)", () => {
  const inputs = (file: string) => JSON.parse(read(`scripts/guidance/seed_inputs/api_w2/items/${file}`)) as Array<{ key: string; body: string }>;
  const input = (file: string, k: string) => inputs(file).find((r) => r.key === `${PREFIX}${k}`)?.body;

  it("the price rule is checked when a draft is saved as well as at activation, and a draft stores a consent version", () => {
    expect(input("API2-02.json", "plans.price_rule")).toBe("Choose the arrangement before saving. Capavate checks this rule when you save the draft and again when you activate it.");
    expect(input("API2-02.json", "plans.consent_version")).toBe(
      "The version of the founder wording stored with this plan. A draft records the wording available when it is saved. Activation records the approved wording then in force.",
    );
  });

  it("a delivery has several tries, and a counted try is not proof of receipt", () => {
    expect(input("API2-04.json", "deliveries.list")).toBe(
      "Each event delivery to a destination, newest first. A delivery can have several tries. If it fails, Capavate waits longer before trying again until the limit is reached. The partner checks the event id to recognise repeats.",
    );
    expect(input("API2-04.json", "deliveries.attempts")).toBe(
      "The number of tries started for this delivery. A try is counted before the request is sent, so this is not proof that the partner received it.",
    );
  });

  it("the address rules lead with what the operator does next and say that activation does not test the receiver", () => {
    expect(input("API2-04.json", "webhooks.address_rules")).toBe(
      "The partner must use a public HTTPS host name that Capavate can find. Internal, local and reserved addresses are refused. Ask the partner to correct the destination or its public address records, then try activation again. Activation checks the address only; it does not send a test event or prove that the receiver accepts events. Check Deliveries after an eligible event occurs.",
    );
  });
});

describe("every state word migration 0307 lets the database store has a seeded record", () => {
  const schema = read("migrations/0307_mspv_api_w2_sponsorship_delivery.sql");
  /** The words of `<column> TEXT ... CHECK (<column> [IS NULL OR <column>] IN ('a','b'))` in the named table. */
  function allowed(table: string, column: string): string[] {
    const start = schema.indexOf(`CREATE TABLE IF NOT EXISTS ${table} (`);
    expect(start, table).toBeGreaterThan(-1);
    const body = schema.slice(start, schema.indexOf("\n);", start));
    const m = new RegExp(`\\b${column} TEXT[^\\n]*?${column} IN \\(([^)]*)\\)`, "s").exec(body) ?? new RegExp(`\\b${column} TEXT[^,]*?${column} IN \\(([^)]*)\\)`, "s").exec(body);
    expect(m, `${table}.${column}`).not.toBeNull();
    return [...(m as RegExpExecArray)[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  }
  const unseeded = (prefix: string, stored: readonly string[]) => stored.filter((v) => !W2.has(`${prefix}${storedPart(v)}`));

  it("a plan version's status and its invoicing", () => {
    expect(allowed("partner_sponsorship_plan", "status")).toEqual(["draft", "active", "retired"]);
    expect(unseeded("state.plan_", allowed("partner_sponsorship_plan", "status"))).toEqual([]);
    expect(allowed("partner_sponsorship_plan", "invoice_policy")).toEqual(["monthly_arrears", "annual_advance"]);
    expect(unseeded("state.invoice_", allowed("partner_sponsorship_plan", "invoice_policy"))).toEqual([]);
  });

  it("a sponsorship's state", () => {
    expect(allowed("company_sponsorship", "status")).toEqual(["pending_acceptance", "active", "ended", "revoked", "held"]);
    expect(unseeded("state.sponsorship_", allowed("company_sponsorship", "status"))).toEqual([]);
  });

  it("the state of an amount owed", () => {
    expect(allowed("partner_sponsorship_obligation", "state")).toEqual(["pending", "invoiced", "paid", "written_off"]);
    expect(unseeded("state.obligation_", allowed("partner_sponsorship_obligation", "state"))).toEqual([]);
  });

  it("a webhook destination's status, a delivery's state and every event", () => {
    expect(allowed("partner_integration_webhook", "status")).toEqual(["pending", "active", "disabled"]);
    expect(unseeded("state.webhook_", allowed("partner_integration_webhook", "status"))).toEqual([]);
    expect(allowed("partner_integration_delivery", "status")).toEqual(["queued", "delivering", "delivered", "dead_letter"]);
    expect(unseeded("state.delivery_", allowed("partner_integration_delivery", "status"))).toEqual([]);
    const events = allowed("partner_integration_event", "event_type");
    expect(events).toEqual(["founder.invitation_accepted", "founder.invitation_declined", "company.expired", "sponsorship.activated", "membership.ending", "membership.ended"]);
    expect(unseeded("state.event_", events)).toEqual([]);
  });

  it("the lists the pages offer as filters and choices are the migration's lists", async () => {
    const lists = await import("../admin/partnerIntegrations/sponsorshipDelivery/api");
    expect([...lists.INVOICE_POLICIES].sort()).toEqual(allowed("partner_sponsorship_plan", "invoice_policy").sort());
    expect([...lists.SPONSORSHIP_STATES].sort()).toEqual(allowed("company_sponsorship", "status").sort());
    expect([...lists.DELIVERY_STATES].sort()).toEqual(allowed("partner_integration_delivery", "status").sort());
  });
});

describe("migration 0308 and the generated wording are one build", () => {
  const sql = read("migrations/0308_mspv_api_w2_guidance_seed.sql");

  it("the SQL holds exactly the admin records of the generated file, and its mirror is the same file", () => {
    expect(read("server/db/migrations/0308_mspv_api_w2_guidance_seed.sql")).toBe(sql);
    const inSql = new Set(sql.match(/partner_intake\.admin\.[a-z0-9_.]+/g) ?? []);
    expect([...inSql].sort()).toEqual(Object.keys(PARTNER_INTAKE_ADMIN_SEED_W2).sort());
  });

  it("no record of migration 0306 is seeded a second time", () => {
    expect([...W2].filter((k) => W1.has(k))).toEqual([]);
  });

  it("the five founder records of the included membership are seeded with the wording of the shared constants", async () => {
    const shared = await import("@shared/partnerIntakeGuidance");
    expect(shared.PARTNER_INTAKE_SPONSORSHIP_GUIDANCE_SEEDS.map((s) => s.key).sort()).toEqual([
      "partner_intake.consent.sponsorship", "partner_intake.sponsorship.end_date", "partner_intake.sponsorship.ended",
      "partner_intake.sponsorship.held", "partner_intake.sponsorship.unavailable",
    ]);
    const items = JSON.parse(read("scripts/guidance/seed_inputs/api_w2/items/API2-01.json")) as Array<{ key: string; title: string | null; body: string; audience: string }>;
    expect(items.map((i) => i.key).sort()).toEqual(shared.PARTNER_INTAKE_SPONSORSHIP_GUIDANCE_SEEDS.map((s) => s.key).sort());
    for (const seed of shared.PARTNER_INTAKE_SPONSORSHIP_GUIDANCE_SEEDS) {
      const item = items.find((i) => i.key === seed.key);
      expect(item?.title, seed.key).toBe(seed.title);
      expect(item?.body, seed.key).toBe(seed.body);
      expect(item?.audience, seed.key).toBe("founder");
      expect(sql).toContain(seed.key);
    }
  });

  /* Post-build fold: the migration was rebuilt once from the changed inputs. Each check below reads the SQL
     and the generated file, so it fails on a migration that was not rebuilt. */
  const inSql = (text: string) => `'${text.replace(/'/g, "''")}'`;

  it("the rebuilt migration seeds the title and the body of every founder record, word for word", async () => {
    const shared = await import("@shared/partnerIntakeGuidance");
    for (const seed of shared.PARTNER_INTAKE_SPONSORSHIP_GUIDANCE_SEEDS) {
      const row = sql.split("\n").find((l) => l.includes(`'${seed.key}', 'founder'`));
      expect(row, seed.key).toBeDefined();
      expect(row, seed.key).toContain(`'draft', 'notice', ${inSql(seed.title ?? "")}, ${inSql(seed.body)}`);
    }
    expect(sql).toContain(inSql("Your membership could not be checked"));
    expect(sql).toContain(inSql("The Capavate membership included by {partner} ended on {endDate}. You can buy a membership directly with Capavate."));
  });

  it("the rebuilt migration and the generated file carry the reworded admin help and the group line of the plans tab", () => {
    const inputs = (file: string) => JSON.parse(read(`scripts/guidance/seed_inputs/api_w2/items/${file}`)) as Array<{ key: string; title: string | null; body: string }>;
    const reworded: Array<[string, string]> = [
      ["API2-02.json", "plans.price_rule"], ["API2-02.json", "plans.consent_version"], ["API2-02.json", "plans.group_note"],
      ["API2-04.json", "deliveries.list"], ["API2-04.json", "deliveries.attempts"], ["API2-04.json", "webhooks.address_rules"],
    ];
    for (const [file, name] of reworded) {
      const item = inputs(file).find((r) => r.key === `${PREFIX}${name}`);
      expect(item, name).toBeDefined();
      expect(PARTNER_INTAKE_ADMIN_SEED_W2[`${PREFIX}${name}`], name).toEqual({ title: item?.title ?? null, body: item?.body });
      expect(sql, name).toContain(inSql(item?.body ?? ""));
    }
    expect(PARTNER_INTAKE_ADMIN_SEED_W2[`${PREFIX}plans.group_note`]).toEqual({
      title: null, body: "Memberships an intake partner includes for its companies. These plans are separate from Consortium Partner membership.",
    });
    /* the sentences the review replaced are gone from the migration */
    for (const replaced of ["A draft has none yet", "Capavate checks the shape when you press Activate", "How many times this delivery has been sent", "Each attempt to tell this partner about an event", "When you activate a destination, Capavate looks up its host name once"]) {
      expect(sql, replaced).not.toContain(replaced);
    }
  });

  it("the manifest counts the rebuilt migration: every row is an admin record of the generated file or one of the five founder drafts", () => {
    const manifest = JSON.parse(read("scripts/guidance/manifest_api_w2.json")) as { rows: { total: number; approved: number; draft: number }; byAudience: Record<string, number> };
    const inserts = sql.split("\n").filter((l) => l.startsWith("INSERT OR IGNORE INTO guidance_record ")).length;
    const admin = Object.keys(PARTNER_INTAKE_ADMIN_SEED_W2).length;
    expect(manifest.rows).toMatchObject({ total: inserts, approved: admin, draft: 5 });
    expect(manifest.byAudience).toEqual({ admin, founder: 5 });
    expect(inserts).toBe(admin + 5);
    expect(sql.split("\n")[3]).toBe(`-- ${inserts} rows: ${admin} approved (refusal wording), 5 drafts. No history rows (LD-24).`);
  });
});
