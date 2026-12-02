/**
 * Partner API hub · Wave 2 · Group C — every word the sponsorship and delivery server code stores, and an
 * admin page shows by name, has a seeded record (read from the source, TypeScript syntax tree, no rendering,
 * no module of the server loaded).
 *
 * `api_w2_c_copy_static.test.ts` covers the words migration 0307 lets a state column hold. This file covers
 * the words only the server code decides:
 *
 *   why a sponsorship is held           state.sponsorship_hold_<word>      SponsorshipsTab
 *   why Capavate revoked a sponsorship  state.sponsorship_revoke_<word>    SponsorshipsTab
 *   why a delivery failed               state.delivery_error_<word>        DeliveriesTab
 *   an Activity action                  state.action_<word>                ActivityTab
 *   the operation of a held request     state.operation_<word>             HeldOperationsTab
 *   a refusal of an admin route         refusal.<code>                     the reason dialog
 *
 * The first describe block always runs: it pins the lists as they stood at the final heads of the plan and
 * sponsorship code (api/w2a a7a4e19d) and the webhook and delivery code (api/w2b 368ac364), and proves each
 * word has a record and each record of those groups has a word. The second block reads the lists out of that
 * code itself; the code is on other branches until the lead merges them, so it runs once the files are on disk.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { PARTNER_INTAKE_ADMIN_SEED } from "../admin/partnerIntegrations/adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "../admin/partnerIntegrations/adminCopy.apiW2.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "../admin/partnerIntegrations/adminCopy.apiW3.generated"; /* PIN MOVE (lead, Wave 3 integration) */
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "../admin/partnerIntegrations/adminCopy.partnerBilling.generated"; /* PIN MOVE (lead, intake partner billing integration, R-N-19) */
import { PARTNER_INTAKE_ADMIN_SEED_WAVE_C } from "../admin/partnerIntegrations/adminCopy.waveC.generated"; /* PIN MOVE (lead, Wave C IR-C-5, R-C-23) */
import { storedPart } from "../admin/partnerIntegrations/copy";

const ROOT = path.resolve(__dirname, "../../../..");
const PREFIX = "partner_intake.admin.";
const INTAKE = "server/lib/partnerIntake";
const short = (seed: Readonly<Record<string, unknown>>) => new Set(Object.keys(seed).map((k) => k.slice(PREFIX.length)));
const W1 = short(PARTNER_INTAKE_ADMIN_SEED);
const W2 = short(PARTNER_INTAKE_ADMIN_SEED_W2);
/* PIN MOVE (lead, Wave 3 integration, review A-MF-01): the two administrator codes Wave 3 added (PROFILE_WRITE_REFUSED,
   PROFILE_NOT_LINKED) have their records in migration 0310, so the "every code has a record" check reads that seed too;
   the "records of this seed" check below still names the Wave 2 codes only. */
const W3 = short(PARTNER_INTAKE_ADMIN_SEED_W3);
/* PIN MOVE (lead, intake partner billing integration, R-N-19): the five administrator codes that release added have
   their records in migration 0315. */
const WN = short(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING);
const WN_ADMIN_REFUSALS = ["INSTALMENT_STATE", "REFERRAL_BINDING_NONE", "REFERRAL_CODE_NOT_USABLE", "REFERRAL_MODEL_NOT_FOUNDER", "STATEMENT_ALREADY_REVIEWED"];
/* PIN MOVE (lead, Wave C IR-C-5, R-C-23): the ten webhook probe refusals and the webhook.test action have their
   records in migration 0321 (PARTNER_INTAKE_ADMIN_SEED_WAVE_C). */
const WC = short(PARTNER_INTAKE_ADMIN_SEED_WAVE_C);
const WC_ADMIN_REFUSALS = [
  "ENVIRONMENT_LOCK_MISMATCH",
  "INTEGRATION_MODE_MISMATCH",
  "INTEGRATION_NOT_ACTIVE",
  "KEK_UNUSABLE",
  "PROBE_IN_PROGRESS",
  "SETTINGS_UNREADABLE",
  "WEBHOOK_DISABLED",
  "WEBHOOK_PROBE_FAILED",
  "WEBHOOK_PROBE_RATE_LIMITED",
  "WEBHOOK_STATE_CHANGED",
];
const body = (key: string) => (PARTNER_INTAKE_ADMIN_SEED_W2 as Record<string, { title: string | null; body: string }>)[`${PREFIX}${key}`];

/* ------------------------------------------------------------------ the lists at the final heads */

const HOLD_REASONS = ["existing_paid_standing", "existing_grant", "another_sponsorship", "plan_inactive", "configuration_unreadable"];
const REVOKE_REASONS = ["superseded_by_partner", "unclaimed_expired", "founder_declined"];
const DELIVERY_ERRORS = [
  "HTTP_5XX", "HTTP_429", "HTTP_4XX", "HTTP_3XX", "TIMEOUT", "CONNECT_FAILED", "TLS_FAILED", "ADDRESS_REFUSED",
  "CONFIG_MISSING", "RECHECK_FAILED", "ENDPOINT_DISABLED", "SECRET_UNAVAILABLE",
];
const ACTIONS = [
  "admin.plan.draft", "admin.plan.activate", "admin.plan.retire", "admin.sponsorship.revoke",
  "admin.receivable.invoiced", "admin.receivable.paid", "admin.receivable.written_off",
  "sponsorship.change", "sponsorship.cancel", "sponsorship.activate", "sponsorship.hold", "sponsorship.end", "event_not_queued",
  "webhook.register", "webhook.change", "webhook.activate", "webhook.disable", "delivery.replay",
];
/** The transport records a request it refuses before its operation is known as "<METHOD> request"; PATCH is new in this release. */
const TRANSPORT_ACTIONS = ["PATCH request"];
const OPERATIONS = ["PATCH /companies/{id}/sponsorship", "POST /webhook-endpoints", "PATCH /webhook-endpoints/{id}"];
const ADMIN_REFUSALS = [
  "PLAN_PRICE_RULE", "PLAN_CONSENT_REQUIRED", "PLAN_NOT_DRAFT", "PLAN_NOT_ACTIVE", "SPONSORSHIP_NOT_REVOCABLE", "OBLIGATION_STATE",
  "REFERENCE_REQUIRED", "WEBHOOK_NOT_PENDING", "WEBHOOK_ADDRESS_REFUSED", "DELIVERY_NOT_REPLAYABLE",
];
/** The six event names; an event name is not an Activity action even where it looks like one. */
const EVENTS = ["founder.invitation_accepted", "founder.invitation_declined", "company.expired", "sponsorship.activated", "membership.ending", "membership.ended"];

const GROUPS: Array<{ prefix: string; words: string[]; seeded: Set<string> }> = [
  { prefix: "state.sponsorship_hold_", words: HOLD_REASONS, seeded: W2 },
  { prefix: "state.sponsorship_revoke_", words: REVOKE_REASONS, seeded: W2 },
  { prefix: "state.delivery_error_", words: DELIVERY_ERRORS, seeded: W2 },
  { prefix: "state.action_", words: [...ACTIONS, ...TRANSPORT_ACTIONS], seeded: W2 },
  { prefix: "state.operation_", words: OPERATIONS, seeded: W2 },
  { prefix: "refusal.", words: ADMIN_REFUSALS, seeded: W2 },
];

describe("every stored word of the sponsorship and delivery code has a seeded record", () => {
  for (const g of GROUPS) {
    it(`${g.prefix}<word>: each word has a record of migration 0308, and each record of the group has a word`, () => {
      const wanted = g.words.map((w) => `${g.prefix}${storedPart(w)}`);
      expect(new Set(wanted).size).toBe(wanted.length); /* two stored words never share one record */
      expect(wanted.filter((k) => !g.seeded.has(k))).toEqual([]);
      const records = [...W2].filter((k) => k.startsWith(g.prefix)).sort();
      expect(records).toEqual([...wanted].sort());
      /* none of them repeats a record of migration 0306 */
      expect(wanted.filter((k) => W1.has(k))).toEqual([]);
    });
  }

  it("a stored word's record is a name: no title, no full stop, and not the stored word itself", () => {
    for (const g of GROUPS.filter((x) => x.prefix.startsWith("state."))) {
      for (const w of g.words) {
        const r = body(`${g.prefix}${storedPart(w)}`);
        expect(r.title, w).toBeNull();
        expect(r.body.endsWith("."), w).toBe(false);
        expect(r.body, w).not.toBe(w);
        expect(r.body, w).not.toMatch(/[_{}]|\b[A-Z]{2,}_[A-Z]/);
        expect(r.body.length, w).toBeGreaterThan(3);
      }
    }
  });

  it("every method the transport lets through has a record for the request it refuses early", () => {
    const transport = fs.readFileSync(path.join(ROOT, `${INTAKE}/transport.ts`), "utf8");
    expect(transport).toContain("action: `${req.method} request`");
    const allow = /\(method !== "GET" && method !== "POST" && method !== "PATCH"\)\) throw refusal\("NOT_FOUND"\)/;
    expect(transport).toMatch(allow);
    for (const method of ["GET", "POST", "PATCH"]) {
      const key = `state.action_${storedPart(`${method} request`)}`;
      expect(W1.has(key) || W2.has(key), key).toBe(true);
    }
    expect(TRANSPORT_ACTIONS.map((a) => `state.action_${storedPart(a)}`)).toEqual(["state.action_patch_request"]);
  });

  it("an event name has an event record and no action record", () => {
    for (const e of EVENTS) {
      expect(W2.has(`state.event_${storedPart(e)}`), e).toBe(true);
      expect(W2.has(`state.action_${storedPart(e)}`), e).toBe(false);
    }
  });

  it("the pages show these words through the record names above", () => {
    const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
    const pages = "client/src/pages/admin/partnerIntegrations";
    expect(read(`${pages}/sponsorship/SponsorshipsTab.tsx`)).toContain("`state.sponsorship_hold_${storedPart(s.holdReason)}`");
    expect(read(`${pages}/sponsorship/SponsorshipsTab.tsx`)).toContain("`state.sponsorship_revoke_${reason}`");
    expect(read(`${pages}/delivery/DeliveriesTab.tsx`)).toContain("`state.delivery_error_${storedPart(d.lastErrorCode)}`");
    expect(read(`${pages}/ActivityTab.tsx`)).toContain("`state.action_${storedPart(r.action)}`");
    expect(read(`${pages}/HeldOperationsTab.tsx`)).toContain("`state.operation_${storedPart(op.operation)}`");
  });
});

/* ------------------------------------------------------------------ the same lists, read from the code */

const FILES = {
  sponsorshipStore: `${INTAKE}/sponsorship/sponsorshipStore.ts`,
  eventSeam: `${INTAKE}/sponsorship/eventSeam.ts`,
  planRoutes: `${INTAKE}/api/planRoutes.ts`,
  webhookRoutes: `${INTAKE}/api/webhookRoutes.ts`,
  deliveryWorker: `${INTAKE}/delivery/deliveryWorker.ts`,
  webhookStore: `${INTAKE}/delivery/webhookStore.ts`,
  reasonMessages: `${INTAKE}/reasonMessages.ts`,
} as const;
const onDisk = (rel: string) => fs.existsSync(path.join(ROOT, rel));
const MERGED = Object.values(FILES).every(onDisk) && onDisk(`${INTAKE}/admin/planAdminRoutes.ts`) && onDisk(`${INTAKE}/admin/deliveryAdminRoutes.ts`);

function parse(rel: string): ts.SourceFile {
  return ts.createSourceFile(rel, fs.readFileSync(path.join(ROOT, rel), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}
/** The initialiser of the top-level `const <name>` of a file. */
function initialiser(rel: string, name: string): ts.Expression {
  let found: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer) found = node.initializer;
    else ts.forEachChild(node, visit);
  };
  visit(parse(rel));
  if (!found) throw new Error(`${rel} has no const ${name}`);
  return found;
}
/** Every string literal inside an expression, in order. */
function strings(node: ts.Node): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) out.push(n.text);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}
/** The property names of the object literal a const is initialised with (through `as const`, `satisfies`). */
function keysOf(rel: string, name: string): string[] {
  let node: ts.Expression = initialiser(rel, name);
  while (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) node = node.expression;
  if (!ts.isObjectLiteralExpression(node)) throw new Error(`${rel} ${name} is not an object`);
  return node.properties.map((p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : "")).filter(Boolean);
}
/** Every production file of the partner intake code (no test, no declaration file). */
function productionFiles(rel: string = INTAKE): string[] {
  return fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }).flatMap((e) => {
    const child = `${rel}/${e.name}`;
    if (e.isDirectory()) return e.name === "__tests__" ? [] : productionFiles(child);
    return /\.ts$/.test(e.name) && !/\.(test|d)\.ts$/.test(e.name) ? [child] : [];
  });
}

describe.runIf(MERGED)("the lists above are the lists of the code", () => {
  it("why a sponsorship is held, and why Capavate revoked one", () => {
    expect(strings(initialiser(FILES.sponsorshipStore, "SPONSORSHIP_HOLD_REASONS"))).toEqual(HOLD_REASONS);
    const revoke = ["REVOKE_REASON_SUPERSEDED", "REVOKE_REASON_UNCLAIMED_EXPIRED", "REVOKE_REASON_FOUNDER_DECLINED"].flatMap((n) => strings(initialiser(FILES.sponsorshipStore, n)));
    expect(revoke).toEqual(REVOKE_REASONS);
    /* no further REVOKE_REASON_ constant exists */
    const named = [...fs.readFileSync(path.join(ROOT, FILES.sponsorshipStore), "utf8").matchAll(/\bconst (REVOKE_REASON_[A-Z_]+) =/g)].map((m) => m[1]);
    expect(named.length).toBe(REVOKE_REASONS.length);
  });

  it("why a delivery failed, and the six events", () => {
    expect(strings(initialiser(FILES.deliveryWorker, "DELIVERY_ERROR_CODES"))).toEqual(DELIVERY_ERRORS);
    expect(strings(initialiser(FILES.webhookStore, "WEBHOOK_EVENT_TYPES"))).toEqual(EVENTS);
  });

  it("the operations of the three signed writes", () => {
    expect([
      ...strings(initialiser(FILES.planRoutes, "OPERATION_SPONSORSHIP_CHANGE")),
      ...strings(initialiser(FILES.webhookRoutes, "OPERATION_WEBHOOK_REGISTER")),
      ...strings(initialiser(FILES.webhookRoutes, "OPERATION_WEBHOOK_CHANGE")),
    ]).toEqual(OPERATIONS);
    /* every `METHOD /path` operation name the intake code writes has a record, of this seed or of migration 0306 */
    const names = new Set<string>();
    for (const rel of productionFiles()) for (const s of strings(parse(rel))) if (/^(POST|PATCH|PUT|DELETE) \/[a-z{}\/-]+$/.test(s)) names.add(s);
    for (const o of OPERATIONS) expect(names.has(o), o).toBe(true);
    expect([...names].filter((o) => !W1.has(`state.operation_${storedPart(o)}`) && !W2.has(`state.operation_${storedPart(o)}`))).toEqual([]);
  });

  it("the Activity actions: every action name the code writes for plans, sponsorships, amounts owed, webhooks and deliveries", () => {
    const shape = /^(admin\.)?(plan|sponsorship|receivable|webhook|delivery)\.[a-z_]+$/;
    const found = new Set<string>(strings(initialiser(FILES.eventSeam, "EVENT_NOT_QUEUED_ACTION")));
    for (const rel of productionFiles()) for (const s of strings(parse(rel))) if (shape.test(s) && !EVENTS.includes(s)) found.add(s);
    /* PIN MOVE (R-C-23): webhook.test action copy lives in PARTNER_INTAKE_ADMIN_SEED_WAVE_C */
    expect([...found].filter((a) => a !== "webhook.test").sort()).toEqual([...ACTIONS].sort());
    expect(WC.has("state.action_webhook_test")).toBe(true);
  });

  it("the refusals only an administrator can receive: every code of the admin reason list has a record", () => {
    const admin = keysOf(FILES.reasonMessages, "PARTNER_ADMIN_REASONS");
    for (const code of ADMIN_REFUSALS) expect(admin, code).toContain(code);
    const missing = admin.filter((code) => !W1.has(`refusal.${storedPart(code)}`) && !W2.has(`refusal.${storedPart(code)}`) && !W3.has(`refusal.${storedPart(code)}`) && !WN.has(`refusal.${storedPart(code)}`) && !WC.has(`refusal.${storedPart(code)}`));
    expect(missing).toEqual([]);
    /* and the records of this seed are exactly the codes Wave 2 added to that list (Wave 3's two are in 0310; the intake
       partner billing release's five are in 0315) */
    const added = admin.filter((code) => !W1.has(`refusal.${storedPart(code)}`) && !W3.has(`refusal.${storedPart(code)}`) && !WN.has(`refusal.${storedPart(code)}`) && !WC.has(`refusal.${storedPart(code)}`));
    expect([...added].sort()).toEqual([...ADMIN_REFUSALS].sort());
    expect(admin.filter((code) => W3.has(`refusal.${storedPart(code)}`)).sort()).toEqual(["PROFILE_NOT_LINKED", "PROFILE_WRITE_REFUSED"]);
    expect(admin.filter((code) => WN.has(`refusal.${storedPart(code)}`)).sort()).toEqual(WN_ADMIN_REFUSALS);
    /* PIN MOVE (R-C-23): the Wave C set, explicitly */
    expect(admin.filter((code) => WC.has(`refusal.${storedPart(code)}`)).sort()).toEqual(WC_ADMIN_REFUSALS);
  });
});
