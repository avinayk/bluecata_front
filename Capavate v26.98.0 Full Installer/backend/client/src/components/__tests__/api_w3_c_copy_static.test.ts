/**
 * Partner API hub · Wave 3 · Group C — the wording rule of the access profile panel, the Network count and
 * the Network badge, read from the source (TypeScript syntax tree, no rendering):
 *
 *  1. the new page file (AccessProfilePanel.tsx) holds no sentence of its own, and the three files that
 *     gained parts (CompaniesTab.tsx, OverviewCard.tsx, IntakeSurfaces.tsx) still hold none;
 *  2. every guidance record those files name is seeded, by this release's records or an earlier release's;
 *  3. every `partner_intake.admin.*` record of this release is named: by its whole name in one of those
 *     files, by the stored word of a profile or a source (the panel builds the name from the word), by the
 *     Activity tab (an action), or by the reason dialog (a refusal);
 *  4. the seeded wording follows the copy standard and uses only the slots the page fills;
 *  5. every word the access profile code stores or answers, and the panel shows by name, has a record: the
 *     two profiles, the four sources, the three Activity actions and the four refusals. The lists are pinned
 *     here as they stand at the head of the access profile code (api/w3a 51d3231c); the second block reads
 *     them out of that code itself, which is on another branch until the lead merges it, so that block runs
 *     once the files are on disk.
 *
 * That migration 0310 holds exactly these records is checked by server/__tests__/api_w3_c_seed_verify.test.ts.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { PARTNER_INTAKE_ADMIN_SEED } from "../admin/partnerIntegrations/adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "../admin/partnerIntegrations/adminCopy.apiW2.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "../admin/partnerIntegrations/adminCopy.apiW3.generated";
import { storedPart } from "../admin/partnerIntegrations/copy";

const ROOT = path.resolve(__dirname, "../../../..");
const PREFIX = "partner_intake.admin.";
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel: string) => fs.existsSync(path.join(ROOT, rel));

const PAGES = "client/src/pages/admin/partnerIntegrations";
const PANEL = `${PAGES}/AccessProfilePanel.tsx`;
const COMPANIES_TAB = `${PAGES}/CompaniesTab.tsx`;
const OVERVIEW_CARD = `${PAGES}/OverviewCard.tsx`;
const SURFACES = "client/src/components/admin/partnerIntegrations/IntakeSurfaces.tsx";
const FILES = [PANEL, COMPANIES_TAB, OVERVIEW_CARD, SURFACES];

const short = (seed: Readonly<Record<string, unknown>>) => new Set(Object.keys(seed).map((k) => k.slice(PREFIX.length)));
const W1 = short(PARTNER_INTAKE_ADMIN_SEED);
const W2 = short(PARTNER_INTAKE_ADMIN_SEED_W2);
const W3 = short(PARTNER_INTAKE_ADMIN_SEED_W3);
const SEEDED = new Set([...W1, ...W2, ...W3]);
const GROUPS = new Set([...SEEDED].map((k) => k.split(".")[0]));
const record = (key: string) => (PARTNER_INTAKE_ADMIN_SEED_W3 as Record<string, { title: string | null; body: string }>)[`${PREFIX}${key}`];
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
    if (ts.isStringLiteralLike(node) && /^[a-z_]+\.[a-z0-9_]*[a-z0-9]$/.test(node.text) && inGroup(node.text)) out.keys.add(node.text);
    if (ts.isTemplateExpression(node) && /^[a-z_]+\.[a-z0-9_]*$/.test(node.head.text) && inGroup(node.head.text)) out.prefixes.add(node.head.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

const scans = new Map(FILES.map((rel) => [rel, scan(rel)]));
const namedKeys = new Set([...scans.values()].flatMap((s) => [...s.keys]));

/* ------------------------------------------------------------------ the lists at the head of the access profile code */

const PROFILES = ["full", "network"];
/** The three stored sources and the one the reader answers for a company with no stored profile. */
const STORED_SOURCES = ["partner_plan", "intake_default", "admin"];
const SOURCES = [...STORED_SOURCES, "legacy"];
const ACTIONS = ["access_profile.set", "access_profile.override_started", "access_profile.override_ended"];
/** The two refusals of the admin access profile routes, and the two answers of the company's own doors. */
const ADMIN_REFUSALS = ["PROFILE_WRITE_REFUSED", "PROFILE_NOT_LINKED"];
const ACCESS_ANSWERS = ["ACCESS_PROFILE_NETWORK", "ACCESS_PROFILE_UNAVAILABLE"];
/** The server's sentences at that head; the records repeat them (title and body together, or the body alone). */
const SENTENCES: Record<string, string> = {
  PROFILE_WRITE_REFUSED: "The access profile was not changed. This company's profile is protected from changes, or it was changed by someone else at the same moment. Reload and check the current profile before trying again.",
  PROFILE_NOT_LINKED: "This record has no company yet, so it has no access profile. The profile is set when the company is created.",
  ACCESS_PROFILE_NETWORK: "This company is on a network plan through {partner}. Rounds, cap table and exit waterfall changes open with a Capavate membership, bought directly or arranged through {partner}.",
  ACCESS_PROFILE_UNAVAILABLE: "The company's access profile could not be read. Nothing was changed. Try again shortly.",
};
const PARTNER_FALLBACK = "its partner";

describe("the access profile panel and the parts beside it hold no sentence of their own", () => {
  it("no JSX text with a letter or a digit in it, and no copy attribute written as a literal", () => {
    expect([...scans.values()].flatMap((s) => s.literalText)).toEqual([]);
    expect([...scans.values()].flatMap((s) => s.literalAttributes)).toEqual([]);
  });

  it("the scan itself sees a literal sentence, a literal attribute, a record name and a name prefix when there is one", () => {
    const seen = scan("probe.tsx", 'export const P = () => <button title="Save now" data-testid="x">Save {"it"}{c.t("access_profile.set")}{c.b(`access_profile.${g}_${w}`)}. </button>;\n');
    expect(seen.literalText.map((t) => t.split(": ")[1])).toEqual(["Save", "it"]);
    expect(seen.literalAttributes).toEqual(['probe.tsx: title="Save now"']);
    expect([...seen.keys]).toEqual(["access_profile.set"]);
    expect([...seen.prefixes]).toEqual(["access_profile."]);
  });
});

describe("every record the files name is seeded, and every record of this release is named", () => {
  it("every record named in the four files is seeded", () => {
    expect([...namedKeys].filter((k) => !SEEDED.has(k)).sort()).toEqual([]);
    expect([...scans.get(PANEL)!.keys].filter((k) => W3.has(k)).length).toBeGreaterThanOrEqual(26);
  });

  it("the panel builds the record of a profile or a source from the stored word, and falls back to the Not recognised record", () => {
    const panel = read(PANEL);
    /* three places build a record name: a stored profile or source, the two choices of the dialog, a refusal code */
    expect([...scans.get(PANEL)!.prefixes].sort()).toEqual(["access_profile.", "access_profile.profile_", "refusal."]);
    expect(panel).toContain("const key = code && STORED_WORD.test(code) && c.has(`refusal.${code}`) ? `refusal.${code}` : null;");
    expect(panel).toContain("const key = `access_profile.${group}_${stored}`;");
    expect(panel).toContain("return STORED_WORD.test(stored) && stored !== \"unknown\" && c.has(key) ? key : `access_profile.${group}_unknown`;");
    expect(panel).toContain('function wordKey(c: AdminCopy, group: "profile" | "source", stored: string): string {');
    for (const group of ["profile", "source"]) expect(W3.has(`access_profile.${group}_unknown`), group).toBe(true);
  });

  it("the three files that gained parts name this release's records for them", () => {
    const of = (rel: string) => [...scans.get(rel)!.keys].filter((k) => W3.has(k)).sort();
    expect(of(COMPANIES_TAB)).toEqual(["access_profile.open"]);
    expect(of(OVERVIEW_CARD)).toEqual(["count.network"]);
    expect(of(SURFACES)).toEqual(["company_list.badge_network", "company_list.filter_network", "company_list.network_unavailable", "count.network"]);
  });

  it("every record of this release is named by a file, a stored word, the Activity tab or (a refusal) the reason dialog", () => {
    const viaWord = new Set([
      ...[...PROFILES, "unknown"].map((w) => `access_profile.profile_${w}`),
      ...[...SOURCES, "unknown"].map((w) => `access_profile.source_${w}`),
    ]);
    expect(read(`${PAGES}/ActivityTab.tsx`)).toContain("named(`state.action_${storedPart(r.action)}`, r.action)");
    const viaActivity = (k: string) => k.startsWith("state.action_");
    const orphans = [...W3].filter((k) => !namedKeys.has(k) && !viaWord.has(k) && !viaActivity(k)).sort();
    /* what is left is the refusals; the reason dialog reads `refusal.<code in lower case>` for the code the server answered */
    expect(orphans).toEqual([...ADMIN_REFUSALS, ...ACCESS_ANSWERS].map((code) => `refusal.${code.toLowerCase()}`).sort());
    expect(read("client/src/components/admin/partnerIntegrations/api.ts")).toContain("return { title: c.t(`refusal.${code}`), body: c.b(`refusal.${code}`), detail: null };");
    expect(read("client/src/components/admin/partnerIntegrations/ReasonDialog.tsx")).toContain("setProblem(refusalText(c, err));");
    expect(read(PANEL)).toContain("<ReasonDialog");
  });

  it("no group of records exists for a page that is not there, and no record of an earlier release is seeded a second time", () => {
    expect([...new Set([...W3].map((k) => k.split(".")[0]))].sort()).toEqual(["access_profile", "company_list", "count", "refusal", "state"]);
    expect([...W3].filter((k) => W1.has(k) || W2.has(k))).toEqual([]);
    expect(W3.size).toBe(46);
  });
});

describe("the seeded wording of this release follows the copy standard", () => {
  const records = Object.entries(PARTNER_INTAKE_ADMIN_SEED_W3);
  /** The slots the page fills, by record. A slot left unfilled would be shown to the admin as written. */
  const SLOTS: Record<string, string[]> = {
    "access_profile.history_change_value": ["from", "to"],
    "access_profile.history_first_value": ["to"],
    "access_profile.set_now": ["profile", "version"],
  };

  it("no exclamation mark, emoji, markup, dash used as punctuation, stored word or internal name", () => {
    const bad: string[] = [];
    for (const [key, r] of records) {
      for (const s of [r.title ?? "", r.body]) {
        if (/[!*_`<>]|\p{Extended_Pictographic}|—|–/u.test(s)) bad.push(`${key}: ${s}`);
        if (/\b(W1|W2|W3|Wave \d|Group [ABC]|AM-API|D-API|kek|KEK|TODO|Narro|resolver|override|legacy|partner_plan|intake_default|network_private|hidden_unclaimed)\b/.test(s)) bad.push(`${key}: ${s}`);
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
    /* the panel hands the slots in the call or element that names the record */
    const panel = read(PANEL);
    for (const [name, slots] of Object.entries(SLOTS)) {
      const at = panel.indexOf(`"${name}"`);
      expect(at, name).toBeGreaterThan(-1);
      const open = panel.indexOf("{ ", at);
      const filled = panel.slice(open, panel.indexOf("}", open));
      expect(open - at, name).toBeLessThan(120);
      for (const slot of slots) expect(filled, `${name} ${slot}`).toMatch(new RegExp(`\\b${slot}:`));
    }
  });

  it("an action's record is a name: no title, no full stop, and not the stored word", () => {
    for (const action of ACTIONS) {
      const r = record(`state.action_${storedPart(action)}`);
      expect(r, action).toBeDefined();
      expect(r.title, action).toBeNull();
      expect(r.body.endsWith("."), action).toBe(false);
      expect(r.body, action).not.toMatch(/[_{}]|access_profile/);
      expect(r.body.length, action).toBeGreaterThan(3);
    }
    expect([...W3].filter((k) => k.startsWith("state.")).sort()).toEqual(ACTIONS.map((a) => `state.action_${storedPart(a)}`).sort());
  });

  it("a profile and a source are shown by a name with an explanation, never by the stored word", () => {
    for (const [group, words] of [["profile", PROFILES], ["source", SOURCES]] as const) {
      for (const w of words) {
        const r = record(`access_profile.${group}_${w}`);
        expect(r, `${group} ${w}`).toBeDefined();
        expect(r.title, `${group} ${w}`).not.toBeNull();
        expect(r.title, `${group} ${w}`).not.toMatch(/_/);
        /* a name, written as a name: the network profile is called Network, with a capital, and the body says what it means */
        expect(r.title, `${group} ${w}`).not.toBe(w);
        expect(r.title, `${group} ${w}`).toMatch(/^[A-Z]/);
        expect(r.body.length, `${group} ${w}`).toBeGreaterThan(40);
        expect(r.body, `${group} ${w}`).toMatch(/\.$/);
      }
    }
    expect(record("access_profile.profile_full").title).toBe("Full access");
    expect(record("access_profile.profile_network").title).toBe("Network");
    /* each record of the two groups has a word, apart from the Not recognised record */
    expect([...W3].filter((k) => k.startsWith("access_profile.profile_")).sort()).toEqual([...PROFILES, "unknown"].map((w) => `access_profile.profile_${w}`).sort());
    expect([...W3].filter((k) => k.startsWith("access_profile.source_")).sort()).toEqual([...SOURCES, "unknown"].map((w) => `access_profile.source_${w}`).sort());
  });

  it("a refusal says what happened in its title and repeats the server's sentence", () => {
    for (const code of [...ADMIN_REFUSALS, ...ACCESS_ANSWERS]) {
      const r = record(`refusal.${code.toLowerCase()}`);
      expect(r, code).toBeDefined();
      expect(r.title, code).not.toBeNull();
      expect(r.body, code).toMatch(/\.$/);
      const sentence = SENTENCES[code].split("{partner}").join(PARTNER_FALLBACK);
      /* the body is the server's sentence, or the title and the body together are */
      expect([r.body, `${r.title}. ${r.body}`], code).toContain(sentence);
    }
    expect([...W3].filter((k) => k.startsWith("refusal.")).length).toBe(4);
  });

  it("the Network count and the Network badge say what they count and what the plan closes", () => {
    expect(record("count.network").title).toBe("Network");
    expect(record("count.network").body).toBe(
      "Companies on the network plan whose founder has signed in. They are not counted in the companies figure, and they are not shown to investors or the Collective.",
    );
    expect(record("company_list.badge_network").title).toBe("Network");
    expect(record("company_list.badge_network").body).toContain("cannot register a round or change the cap table");
    expect(record("company_list.network_unavailable").body).toContain("could not be read, so no Network badge is shown");
  });
});

/* ------------------------------------------------------------------ the same lists, read from the code */

const ACCESS = "server/lib/partnerIntake/access";
const CODE = {
  profileStore: `${ACCESS}/profileStore.ts`,
  profileResolver: `${ACCESS}/profileResolver.ts`,
  overrideAuditJob: `${ACCESS}/overrideAuditJob.ts`,
  reasonMessages: "server/lib/partnerIntake/reasonMessages.ts",
};
/** The access profile code is on another branch until the lead merges it. */
const merged = exists(CODE.profileStore) && exists(CODE.profileResolver) && exists(CODE.overrideAuditJob) && read(CODE.reasonMessages).includes("PARTNER_ACCESS_REASONS");

describe.runIf(merged)("the lists above are the lists of the access profile code (runs once that code is merged)", () => {
  const quoted = (text: string) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  it("the two profiles and the four sources", () => {
    const store = read(CODE.profileStore);
    expect(quoted(/export const ACCESS_PROFILES: readonly AccessProfile\[\] = \[([^\]]*)\]/.exec(store)![1])).toEqual(PROFILES);
    expect(quoted(/export type ProfileSourceKind = ([^;]*);/.exec(store)![1])).toEqual(STORED_SOURCES);
    expect(read(CODE.profileResolver)).toContain('export type AccessProfileSource = ProfileSourceKind | "legacy";');
  });

  it("the three Activity actions", () => {
    const actions = [
      /export const ACCESS_PROFILE_SET_ACTION = "([^"]+)";/.exec(read(CODE.profileStore))![1],
      /export const ACCESS_PROFILE_OVERRIDE_STARTED_ACTION = "([^"]+)";/.exec(read(CODE.overrideAuditJob))![1],
      /export const ACCESS_PROFILE_OVERRIDE_ENDED_ACTION = "([^"]+)";/.exec(read(CODE.overrideAuditJob))![1],
    ];
    expect(actions).toEqual(ACTIONS);
    /* no other access profile action is written anywhere in the access profile code */
    const all = fs.readdirSync(path.join(ROOT, ACCESS)).filter((f) => f.endsWith(".ts")).map((f) => read(`${ACCESS}/${f}`)).join("\n");
    expect([...new Set([...all.matchAll(/= "(access_profile\.[a-z_]+)";/g)].map((m) => m[1]))].sort()).toEqual([...ACTIONS].sort());
  });

  it("the refusals and their sentences", () => {
    const reasons = read(CODE.reasonMessages);
    const block = (name: string) => {
      const start = reasons.indexOf(`export const ${name} = {`);
      return reasons.slice(start, reasons.indexOf("} as const", start));
    };
    const entries = (text: string) => Object.fromEntries([...text.matchAll(/^\s+([A-Z_]+): \{ status: \d+, message: "([^"]*)" \},?$/gm)].map((m) => [m[1], m[2]]));
    const access = entries(block("PARTNER_ACCESS_REASONS"));
    expect(Object.keys(access).filter((code) => code.startsWith("ACCESS_PROFILE_")).sort()).toEqual([...ACCESS_ANSWERS].sort());
    const admin = entries(block("PARTNER_ADMIN_REASONS"));
    expect(Object.keys(admin).filter((code) => code.startsWith("PROFILE_")).sort()).toEqual([...ADMIN_REFUSALS].sort());
    for (const code of ACCESS_ANSWERS) expect(access[code], code).toBe(SENTENCES[code]);
    for (const code of ADMIN_REFUSALS) expect(admin[code], code).toBe(SENTENCES[code]);
    expect(reasons).toContain(`export const ACCESS_PROFILE_PARTNER_FALLBACK = "${PARTNER_FALLBACK}";`);
  });
});
