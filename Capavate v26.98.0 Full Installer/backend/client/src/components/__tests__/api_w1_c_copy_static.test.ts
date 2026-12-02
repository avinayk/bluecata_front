/**
 * Partner API hub · Wave 1 · Group C — the wording rule of the Partner integrations admin pages, read
 * from the source (TypeScript syntax tree, no rendering):
 *
 *  1. the page files hold no sentence of their own: no JSX text with a letter or a digit in it, and no
 *     copy attribute (placeholder, title, aria-label, alt, label) written as a literal;
 *  2. every guidance record the page files name is seeded by migration 0306;
 *  3. every seeded `partner_intake.admin.*` record is named by a page file (no orphan wording); the
 *     parts inserted into the dashboard and the company list are page files here; the one record no
 *     client file names is named by the server, and that is checked too;
 *  4. the seeded wording follows the copy standard: no exclamation mark, no emoji, no markup, and
 *     only slots the page fills;
 *  5. every word the server stores and the pages show by name (an Activity action, a held operation,
 *     a hold reason, a mail mode) and every refusal the admin routes answer has a seeded record, read
 *     from the server source, so a stored word is not shown to an administrator as it was stored.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { PARTNER_INTAKE_ADMIN_SEED } from "../admin/partnerIntegrations/adminCopy.generated";
/* PIN MOVE (lead, Wave 2 integration): the Wave 2 records live in their own generated file (Group C); the stored
   words of Groups A and B are seeded there, so "seeded" means either file. */
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "../admin/partnerIntegrations/adminCopy.apiW2.generated";
/* PIN MOVE (Wave 3 Group C): the Wave 3 records live in their own generated file; "seeded" means any of the three. */
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "../admin/partnerIntegrations/adminCopy.apiW3.generated";
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "../admin/partnerIntegrations/adminCopy.partnerBilling.generated"; /* PIN MOVE (lead, intake partner billing integration, R-N-19) */
import { PARTNER_INTAKE_ADMIN_SEED_WAVE_C } from "../admin/partnerIntegrations/adminCopy.waveC.generated"; /* PIN MOVE (lead, Wave C IR-C-5, R-C-23) */
import { storedPart } from "../admin/partnerIntegrations/copy";

const ROOT = path.resolve(__dirname, "../../../..");
const PREFIX = "partner_intake.admin.";
const dir = (rel: string) =>
  fs.readdirSync(path.join(ROOT, rel)).filter((f) => /\.tsx?$/.test(f) && !f.includes(".generated.") && !f.includes(".test.")).map((f) => `${rel}/${f}`);

const PAGE_FILES = [
  "client/src/pages/admin/PartnerIntegrations.tsx",
  ...dir("client/src/pages/admin/partnerIntegrations"),
  ...dir("client/src/components/admin/partnerIntegrations"),
];

/**
 * The one record no client file names: the label of the deal statistics company figure. That answer
 * has no page; the server names the record in the answer itself (`funnel.companiesGuidanceKey`).
 */
const SERVER_NAMED_RECORDS = ["deal_statistics.companies"];
const SERVER_ADAPTER = "server/lib/partnerIntake/adminVisibilityAdapter.ts";

const SEEDED = new Set(Object.keys(PARTNER_INTAKE_ADMIN_SEED).map((k) => k.slice(PREFIX.length)));
/* The Wave 1 page checks above keep SEEDED (the Wave 1 seed against the Wave 1 pages); the stored-word checks below
   accept a record from either seed, since Groups A and B's Wave 2 words are seeded by 0308 (Group C's own static
   test covers the Wave 2 pages against the Wave 2 seed). */
const SEEDED_ALL = new Set([...Object.keys(PARTNER_INTAKE_ADMIN_SEED), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_W2), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_W3), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_WAVE_C)].map((k) => k.slice(PREFIX.length)));
/* PIN MOVE (Wave 3 Group C): the three records the company list parts name for the network plan. They are in a
   Wave 1 group, so this scan sees them; they are seeded by migration 0310, not 0306. */
const W3_COMPANY_LIST_RECORDS = ["company_list.badge_network", "company_list.filter_network", "company_list.network_unavailable"];
/* PIN MOVE (lead, intake partner billing integration, R-N-9, R-N-19): the intake partner record names the three referral
   refusals of migration 0315 (the partner referral discount card, Group C). */
const WN_PARTNER_RECORDS = ["refusal.referral_binding_none", "refusal.referral_code_not_usable", "refusal.referral_model_not_founder"];
const GROUPS = new Set([...SEEDED].map((k) => k.split(".")[0]));
const COPY_ATTRIBUTES = new Set(["placeholder", "title", "aria-label", "alt", "label", "aria-description", "aria-placeholder"]);

interface Scan { literalText: string[]; literalAttributes: string[]; keys: Set<string>; keyPrefixes: Set<string> }

function scan(rel: string, text: string = fs.readFileSync(path.join(ROOT, rel), "utf8")): Scan {
  const source = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Scan = { literalText: [], literalAttributes: [], keys: new Set(), keyPrefixes: new Set() };
  /* a record is named `group.name`; the one record with no group (`reason_hint`) is named whole */
  const looksLikeKey = (s: string) => (/^[a-z_]+\.[a-z0-9_]+$/.test(s) && GROUPS.has(s.split(".")[0])) || (/^[a-z_]+$/.test(s) && SEEDED.has(s));
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && /[A-Za-z0-9]/.test(node.text)) out.literalText.push(`${rel}: ${node.text.trim()}`);
    if (ts.isJsxAttribute(node) && COPY_ATTRIBUTES.has(node.name.getText(source))) {
      const init = node.initializer;
      const literal = init && (ts.isStringLiteral(init) || (ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)));
      if (literal) out.literalAttributes.push(`${rel}: ${node.getText(source)}`);
    }
    /* a literal handed straight to JSX as a child, e.g. {"Save"} */
    if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteralLike(node.expression) && !ts.isJsxAttribute(node.parent) && /[A-Za-z0-9]/.test(node.expression.text)) {
      out.literalText.push(`${rel}: ${node.expression.text}`);
    }
    if (ts.isStringLiteralLike(node) && looksLikeKey(node.text)) out.keys.add(node.text);
    if (ts.isTemplateExpression(node) && /^[a-z_]+\.[a-z0-9_]*$/.test(node.head.text) && GROUPS.has(node.head.text.split(".")[0])) out.keyPrefixes.add(node.head.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

const scans = PAGE_FILES.map((rel) => scan(rel));
const namedKeys = new Set(scans.flatMap((s) => [...s.keys]));
const namedPrefixes = new Set(scans.flatMap((s) => [...s.keyPrefixes]));

describe("the Partner integrations page files hold no sentence of their own", () => {
  it("scans the page, its seven tabs and the shared parts", () => {
    expect(PAGE_FILES.length).toBeGreaterThanOrEqual(17);
    for (const f of ["KeysTab.tsx", "CompaniesTab.tsx", "BatchesTab.tsx", "HeldOperationsTab.tsx", "ActivityTab.tsx", "OverviewTab.tsx", "ReasonDialog.tsx", "widgets.tsx"]) {
      expect(PAGE_FILES.some((p) => p.endsWith(`/${f}`))).toBe(true);
    }
  });

  it("no JSX text with a letter or a digit in it", () => {
    expect(scans.flatMap((s) => s.literalText)).toEqual([]);
  });

  it("no copy attribute written as a literal", () => {
    expect(scans.flatMap((s) => s.literalAttributes)).toEqual([]);
  });

  it("the scan itself sees a literal sentence and a literal attribute when there is one", () => {
    const seen = scan("probe.tsx", 'export const P = () => <button title="Save now" data-testid="x">Save {"it"}{c.t("keys.issue")}. </button>;\n');
    expect(seen.literalText.map((t) => t.split(": ")[1])).toEqual(["Save", "it"]);
    expect(seen.literalAttributes).toEqual(['probe.tsx: title="Save now"']);
    expect([...seen.keys]).toEqual(["keys.issue"]);
    expect([...scan("probe.tsx", 'export const P = () => <p className="reason_hint_x">{c.b("reason_hint")}{c.b("common")}</p>;\n').keys]).toEqual(["reason_hint"]);
  });
});

describe("every record the page names is seeded, and every seeded record is named", () => {
  it("every record named in a page file is seeded by migration 0306", () => {
    expect([...namedKeys].filter((k) => !SEEDED.has(k)).sort()).toEqual([...W3_COMPANY_LIST_RECORDS, ...WN_PARTNER_RECORDS].sort());
    for (const k of W3_COMPANY_LIST_RECORDS) expect(Object.keys(PARTNER_INTAKE_ADMIN_SEED_W3)).toContain(`${PREFIX}${k}`);
    for (const k of WN_PARTNER_RECORDS) expect(Object.keys(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING)).toContain(`${PREFIX}${k}`);
    expect(namedKeys.size).toBeGreaterThan(150);
  });

  it("every record built from a prefix has at least one seeded record", () => {
    expect([...namedPrefixes].sort()).toEqual([
      "batches.", "partner.history_kind_", "refusal.", "state.", "state.action_", "state.actor_", "state.hold_", "state.link_", "state.mail_", "state.mode_",
      "state.operation_", "state.outcome_",
    ]);
    for (const p of namedPrefixes) expect([...SEEDED].some((k) => k.startsWith(p))).toBe(true);
  });

  it("every seeded record is named by a page file, apart from the one the server names in its answer", () => {
    const viaPrefix = (k: string) => [...namedPrefixes].some((p) => k.startsWith(p));
    const orphans = [...SEEDED].filter((k) => !namedKeys.has(k) && !viaPrefix(k)).sort();
    expect(orphans).toEqual([...SERVER_NAMED_RECORDS].sort());
    const adapter = fs.readFileSync(path.join(ROOT, SERVER_ADAPTER), "utf8");
    for (const k of SERVER_NAMED_RECORDS) expect(adapter).toContain(`"${PREFIX}${k}"`);
  });

  it("the parts inserted into the dashboard and the company list are scanned with the page, and name their records", () => {
    const surfaces = scans[PAGE_FILES.findIndex((p) => p.endsWith("/IntakeSurfaces.tsx"))];
    expect([...surfaces.keys].sort()).toEqual([
      "common.help", "common.not_available", "company_list.badge", "company_list.badge_network", "company_list.filter", "company_list.filter_all",
      "company_list.filter_network", "company_list.filter_none", "company_list.network_unavailable", "company_list.unavailable", "dashboard.awaiting",
      "dashboard.expired",
    ]);
    expect([...surfaces.keyPrefixes]).toEqual(["state.link_"]);
  });

  it("the seeded SQL of migration 0306 holds exactly these records, and its mirror is the same file", () => {
    const sql = fs.readFileSync(path.join(ROOT, "migrations/0306_mspv_api_w1_guidance_seed.sql"), "utf8");
    const mirror = fs.readFileSync(path.join(ROOT, "server/db/migrations/0306_mspv_api_w1_guidance_seed.sql"), "utf8");
    expect(mirror).toBe(sql);
    const inSql = new Set(sql.match(/partner_intake\.admin\.[a-z0-9_.]+/g) ?? []);
    expect([...inSql].sort()).toEqual(Object.keys(PARTNER_INTAKE_ADMIN_SEED).sort());
  });
});

describe("the seeded wording follows the copy standard", () => {
  const records = Object.entries(PARTNER_INTAKE_ADMIN_SEED);
  /** The slots the page fills, by record. A slot left unfilled would be shown to the admin as written. */
  const SLOTS: Record<string, string[]> = {
    "common.help": ["name"],
    "companies.partial": ["shown", "total"],
    "batches.partial": ["shown", "total"],
    "held.partial": ["shown", "total"],
    "environment.confirm_dialog": ["environment"],
    "environment.type_word": ["environment"],
    "environment.word_mismatch": ["environment"],
    "integration.details": ["partner"],
    "company_list.badge": ["partner"],
  };

  /**
   * The one record that shows a command to type: the place of the file's name is written <file>, the way
   * a command is usually written. The page shows the record as text, so the angle brackets are not markup.
   */
  const COMMAND_RECORDS: Record<string, string[]> = { "partner.agreement_sha256": ["<file>"] };

  it("no exclamation mark, emoji, markup, dash used as punctuation, or internal name", () => {
    const bad: string[] = [];
    for (const [key, r] of records) {
      const allowed = COMMAND_RECORDS[key.slice(PREFIX.length)] ?? [];
      for (const written of [r.title ?? "", r.body]) {
        const s = allowed.reduce((text, part) => text.split(part).join(""), written);
        if (/[!*_`<>]|\p{Extended_Pictographic}|—|–/u.test(s)) bad.push(`${key}: ${s}`);
        if (/\b(W1|Wave \d|Group [ABC]|AM-API|kek|KEK|hidden_unclaimed|TODO)\b/.test(s)) bad.push(`${key}: ${s}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("the place of a file name is written in angle brackets in the fingerprint help only, once for each command", () => {
    const withBrackets = records.filter(([, r]) => /[<>]/.test(`${r.title ?? ""}${r.body}`)).map(([key]) => key.slice(PREFIX.length));
    expect(withBrackets).toEqual(["partner.agreement_sha256"]);
    const body = PARTNER_INTAKE_ADMIN_SEED[`${PREFIX}partner.agreement_sha256`].body;
    expect(body.match(/<[^<>]*>/g)).toEqual(["<file>", "<file>"]);
    expect(body).toContain("shasum -a 256 <file>");
    expect(body).toContain("certutil -hashfile <file> SHA256");
  });

  it("the deal statistics company figure says what it counts: every active company apart from an unclaimed partner company", () => {
    expect(PARTNER_INTAKE_ADMIN_SEED[`${PREFIX}deal_statistics.companies`].body).toBe(
      "Active companies on Capavate, excluding partner-referred companies whose founder has not yet claimed the account.",
    );
  });

  it("every record has a body, and a help text ends with a full stop", () => {
    for (const [key, r] of records) {
      expect(r.body.trim().length, key).toBeGreaterThan(0);
      if (r.title !== null && !/\{[a-z_]+\}$/.test(r.body)) expect(r.body, key).toMatch(/[.?]$/);
    }
  });

  it("a record uses only the slots the page fills for it", () => {
    for (const [key, r] of records) {
      const short = key.slice(PREFIX.length);
      const used = [...new Set(`${r.title ?? ""} ${r.body}`.match(/\{[a-z_]+\}/g) ?? [])].map((s) => s.slice(1, -1)).sort();
      expect(used, key).toEqual([...(SLOTS[short] ?? [])].sort());
    }
  });
});

describe("every stored word the pages show by name has a seeded record", () => {
  const SERVER_DIR = "server/lib/partnerIntake";
  const serverFiles = (rel: string): string[] =>
    fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? serverFiles(`${rel}/${e.name}`) : /\.ts$/.test(e.name) && !e.name.includes(".test.") ? [`${rel}/${e.name}`] : []);
  const server = serverFiles(SERVER_DIR).map((rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
  const all = (text: string, re: RegExp) => [...text.matchAll(re)].flatMap((m) => m.slice(1).filter((v): v is string => typeof v === "string"));
  const unseeded = (prefix: string, stored: readonly string[]) => stored.filter((v) => !SEEDED_ALL.has(`${prefix}${storedPart(v)}`)).sort();

  it("the record name part of a stored word", () => {
    expect(storedPart("intake_partner.create")).toBe("intake_partner_create");
    expect(storedPart("POST /companies/{id}/resend-invitation")).toBe("post_companies_id_resend_invitation");
    expect(storedPart("ANSWER_NOT_STORED")).toBe("answer_not_stored");
    expect(storedPart("[redacted]")).toBe("redacted");
    expect(storedPart("dry_run")).toBe("dry_run");
  });

  it("every action the server writes to Activity", () => {
    /* an action is written as `action: "a.b"`, as either side of a choice there, or handed to change(), activityRow() or recordRefusal() */
    const dotted = '"([a-z_]+(?:\\.[a-z_]+)+)"';
    const actions = new Set([
      ...all(server, new RegExp(`\\baction:\\s*${dotted}`, "g")),
      ...all(server, new RegExp(`\\baction:[^,\\n]*\\?\\s*${dotted}\\s*:\\s*${dotted}`, "g")),
      ...all(server, new RegExp(`\\bchange\\(\\s*${dotted}`, "g")),
      ...all(server, new RegExp(`\\bactivityRow\\(\\w+,\\s*${dotted}`, "g")),
      ...all(server, new RegExp(`\\brecordRefusal\\([^"\\n]*${dotted}`, "g")),
    ]);
    /* PIN MOVE (lead, Wave 2 integration): Group A's nine scanned actions and Group B's five join the list. Group A's
       sponsorship.activate, sponsorship.cancel, sponsorship.hold and event_not_queued go through a local helper the scan
       does not see; they are asserted seeded just below.
       PIN MOVE (lead, intake partner billing integration, R-N-1, R-N-6, R-N-9): the three per-instalment actions, the
       statement review and the two referral binding actions join the list; their records are in migration 0315. */
    expect([...actions].sort()).toEqual([
      "admin.company.retry_send", "admin.instalment.invoiced", "admin.instalment.paid", "admin.instalment.written_off",
      "admin.plan.activate", "admin.plan.draft", "admin.plan.retire",
      "admin.receivable.invoiced", "admin.receivable.paid", "admin.receivable.written_off", "admin.sponsorship.revoke", "admin.statement.reviewed",
      "cofounder.claim", "cofounder.expire", "company.claim", "company.create", "company.decline", "company.expire", "company_batch.reserve",
      "delivery.replay",
      "environment.lock", "intake_partner.agreement", "intake_partner.create", "intake_partner.referral_discount.bind", "intake_partner.referral_discount.close", "intake_partner.status", "intake_partner.update",
      "integration.create", "integration.status", "integration.update", "invitation.resend", "invitation.send", "key.activate", "key.issue", "key.revoke",
      "operation.reconcile", "operation.refuse",
      "sponsorship.change", "sponsorship.end",
      /* PIN MOVE (R-C-23): manual webhook probe action added */
      "webhook.activate", "webhook.change", "webhook.disable", "webhook.register", "webhook.test",
    ]);
    expect(unseeded("state.action_", ["sponsorship.activate", "sponsorship.cancel", "sponsorship.hold", "event_not_queued"])).toEqual([]);
    expect(unseeded("state.action_", [...actions])).toEqual([]);
    /* a call refused before it reached a route is written as the method and the word request; the store writes these two when an action is missing or unsafe */
    expect(read(`${SERVER_DIR}/transport.ts`)).toContain("action: `${req.method} request`");
    expect(read(`${SERVER_DIR}/activityStore.ts`)).toContain('export const REDACTED = "[redacted]"');
    expect(unseeded("state.action_", ["GET request", "POST request", "PATCH request", "unknown", "[redacted]"])).toEqual([]);
  });

  it("every operation a partner can ask for", () => {
    /* PIN MOVE (lead, Wave 2 integration, AM-API-47): PATCH operations are stored too. */
    const operations = new Set(all(server, /\bOPERATION_[A-Z_]+ = "((?:POST|PATCH) [^"]+)"/g));
    expect([...operations].sort()).toEqual([
      "PATCH /companies/{id}/sponsorship", "PATCH /webhook-endpoints/{id}",
      "POST /companies", "POST /companies/{id}/resend-invitation", "POST /company-batches", "POST /webhook-endpoints",
    ]);
    expect(unseeded("state.operation_", [...operations])).toEqual([]);
  });

  it("every reason an operation is held for", () => {
    /* the reasons written as a word, the word used when none is given, and every refusal of 500 or above (a failed request is held under its reason code) */
    const written = all(server, /\bhold(?:Quietly)?\([^()\n]*"([A-Z_]+)"/g);
    const unavailable = all(read(`${SERVER_DIR}/reasonMessages.ts`), /^\s*([A-Z_]+): \{ status: 5\d\d\b/gm);
    expect([...new Set(written)].sort()).toEqual(["ANSWER_NOT_STORED", "ITEM_FAILED", "LINK_UNREADABLE", "PAYLOAD_UNREADABLE", "RESPONSE_NOT_STORED"]);
    /* PIN MOVE (lead, Wave 3 integration): the access profile's 503 joins the list; it is a refusal of the founder's
     * own write, never a hold of a partner request, so no state.hold_ record is owed for it. */
    expect(unavailable.sort()).toEqual(["ACCESS_PROFILE_UNAVAILABLE", "PARTNER_API_CONFIG_MISSING", "PARTNER_API_MAIL_MODE", "PARTNER_API_UNAVAILABLE", "VISIBILITY_UNAVAILABLE"]);
    expect(read(`${SERVER_DIR}/operations.ts`)).toContain('HOLD_REASON_RE.test(holdReason) ? holdReason : "HELD"');
    /* A partner request is never held under ACCESS_PROFILE_UNAVAILABLE (the access routes answer it to a founder or an
     * administrator directly), so it owes no hold record; every other 5xx code is a hold reason and has one. */
    const heldUnder = unavailable.filter((code) => code !== "ACCESS_PROFILE_UNAVAILABLE");
    expect(unseeded("state.hold_", [...written, ...heldUnder, "HELD"])).toEqual([]);
  });

  it("every mail mode the environment answer can carry", () => {
    const environment = read(`${SERVER_DIR}/environment.ts`);
    expect(environment).toContain('return mode === "smtp" || mode === "console" || mode === "dry_run" ? mode : "unknown";');
    expect(unseeded("state.mail_", ["smtp", "console", "dry_run", "unknown"])).toEqual([]);
  });

  it("every refusal the admin routes answer", () => {
    const text = read(`${SERVER_DIR}/reasonMessages.ts`);
    const block = text.slice(text.indexOf("export const PARTNER_ADMIN_REASONS"), text.indexOf("export type PartnerApiReasonCode"));
    const codes = all(block, /^\s*([A-Z_]+): \{ status: \d{3}\b/gm);
    /* PIN MOVE (lead, Wave 2 integration): 17 plus Group A's seven and Group B's three.
     * PIN MOVE (lead, Wave 3 integration): plus PROFILE_WRITE_REFUSED and PROFILE_NOT_LINKED (seeded by 0310).
     * PIN MOVE (lead, intake partner billing integration, R-N-19): plus INSTALMENT_STATE, STATEMENT_ALREADY_REVIEWED,
     * REFERRAL_CODE_NOT_USABLE, REFERRAL_MODEL_NOT_FOUNDER and REFERRAL_BINDING_NONE (seeded by 0315).
     * PIN MOVE (R-C-23): +10 webhook probe refusal codes in PARTNER_ADMIN_REASONS (seeded by 0321). */
    expect(codes).toHaveLength(44);
    expect(codes.filter((code) => !SEEDED_ALL.has(`refusal.${code.toLowerCase()}`)).sort()).toEqual([]);
  });
});
