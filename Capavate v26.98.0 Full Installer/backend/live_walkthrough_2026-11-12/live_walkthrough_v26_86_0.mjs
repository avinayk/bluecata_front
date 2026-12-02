#!/usr/bin/env node
/**
 * RL2781 (Capavate v26.80.0) — LIVE walkthrough runner.
 *
 * Copy of releases/v26.79.0/evidence/live_walkthrough_2026-11-05/live_walkthrough.mjs
 * with the RL2781 S10 pins added: fdPre === "10000000" on the preferred round's
 * price-lock preview (fresh and resumed runs; v26.79.0 counted the Formation
 * founders twice → 20,000,000), and a populated PROVED Cap Table read
 * (GET /api/companies/:id/securities?displayTruth=1 → 200, the walkthrough
 * holdings 6,000,000 · 4,000,000 · 10,000 · 20,000 · 6,250 = 10,036,250).
 * The transcript pins (10,000 @ 1.00; SAFE 20,000 @ 0.50; note 6,250 @ 0.80;
 * 10,036,250) were already here. Credentials are read from the environment
 * only (CW_FOUNDER_EMAIL / CW_FOUNDER_PASSWORD / CW_ADMIN_EMAIL /
 * CW_ADMIN_PASSWORD); nothing secret is written to the receipt or the trace.
 *
 * The text below is the v26.79.0 header, retained.
 *
 * Drives the real founder flow over HTTP against a production-mode server on a
 * scratch database, with real authentication: founder sign-up, investor
 * sign-up through the invitation link, cookies + CSRF exactly as the browser
 * sends them. No test headers, no fixture writes, no direct DB writes while the
 * server runs.
 *
 *   Formation round (founder shares)
 *   → SAFE round: invite → investor sign-up → soft circle → validate → funds
 *     received (attested) → commit-preview → attested commit → Close round
 *   → Note round with the five note terms: same funding path → Close round
 *   → Preferred round: conversion read → blockers → resolve (price-lock preview →
 *     attested lock; note terms / elections when asked) → locked issuance →
 *     funds received → commit-preview → attested commit → Close round
 *   → ledger shows founder_formation + conversion rows; manifest present;
 *     healthz still ok; zero error lines in the server log.
 *
 * Every figure the server writes is compared with the figure it previewed
 * (shares, price). A compact JSON receipt is written at the end (also on
 * failure, with the failing step).
 *
 * Usage (from the repository root):
 *   node rl2780/tools/dist_e2e_smoke.mjs --mode=dist            # node dist/index.cjs
 *   node rl2780/tools/dist_e2e_smoke.mjs --mode=tsx             # tsx server/index.ts
 *   options: --repo=<tree with dist/ or server/ and node_modules> (default cwd)
 *            --port=5179  --db=<scratch sqlite>  --receipt=<path>  --log=<server log path>
 * Nothing is written inside --repo: the database, log and trace go to /tmp and
 * the receipt beside this script.
 *
 * Operator steps the script performs before boot (exactly what a fresh
 * deployment does): create a fresh scratch SQLite file outside the tree
 * (DATABASE_URL=file:<--db, default /tmp/rl2780_dist_e2e_<mode>/data.db>),
 * run migrations (tsx server/db/migrate.ts), create one platform admin with
 * scripts/create_admin.ts. The admin is used for one thing only: production
 * refuses to register a round for a company without paid or comped access,
 * and the payment gateway cannot be reached offline, so the admin grants the
 * smoke company a comped membership through the real admin route.
 *
 * No new dependencies: node built-ins only (better-sqlite3, already a runtime
 * dependency, is used read-only AFTER the server has stopped, to cross-check
 * the manifest and ledger kinds).
 */
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";

/* ───────────────────────────── options ───────────────────────────── */
const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? "true"] : [a, "true"]; }));
const MODE = "live";
const PORT = Number(argv.port ?? 5179);
const REPO = path.resolve(argv.repo ?? process.cwd());
/* The receipt is written beside this script's own tree, never into --repo. */
const SCRIPT_TREE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const RECEIPT = path.resolve(argv.receipt ?? "/tmp/live_walkthrough/receipt.json");
const DB_PATH = path.resolve(argv.db ?? `/tmp/rl2781_dist_e2e_${MODE}/data.db`);
const LOG = path.resolve(argv.log ?? "/tmp/live_walkthrough/run.log");
const TRACE = LOG.replace(/\.log$/, "") + ".trace.jsonl";
const BASE = argv.base ?? "https://capavate.com";
const ORIGIN = "https://capavate.com"; // the production browser origin
const PUBLIC_URL = "https://smoke.capavate.invalid";
const TSX = path.join(REPO, "node_modules", ".bin", "tsx");
const tag = randomBytes(3).toString("hex");

const receipt = {
  tool: "rl2781/tools/live_walkthrough.mjs",
  mode: MODE,
  entry: BASE,
  startedAt: new Date().toISOString(),
  gitHead: (() => { try { return execFileSync("git", ["-C", REPO, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return null; } })(),
  repo: REPO,
  env: { target: "LIVE capavate.com — owner-authorised walkthrough company only" },
  ok: false,
  failedStep: null,
  error: null,
  steps: [],
  figures: {},
  checks: [],
  healthz: {},
  serverLog: { path: LOG, lines: 0, errorLines: 0, errorSamples: [] },
};

/* ───────────────────────────── helpers ───────────────────────────── */
let currentStep = "init";
const trace = fs.openSync(TRACE, "w");
function step(name) { currentStep = name; receipt.steps.push(name); process.stdout.write(`· ${name}\n`); }
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  receipt.checks.push(ok ? { name, ok } : { name, ok, actual, expected });
  if (!ok) throw new Error(`check failed: ${name}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}
function must(cond, msg, detail) { if (!cond) throw new Error(`${msg}${detail === undefined ? "" : ` — ${JSON.stringify(detail).slice(0, 1500)}`}`); }
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

class Actor {
  constructor(label) { this.label = label; this.jar = new Map(); this.id = null; this.email = null; this.password = null; }
  cookieHeader() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  absorb(res) {
    const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const c of list) {
      const first = c.split(";")[0]; const i = first.indexOf("="); if (i < 1) continue;
      const k = first.slice(0, i).trim(); const v = first.slice(i + 1).trim();
      if (v === "" || /max-age=0|expires=thu, 01 jan 1970/i.test(c)) this.jar.delete(k); else this.jar.set(k, v);
    }
  }
}
const anon = new Actor("anonymous");

async function http(actor, method, p, body) {
  const write = method !== "GET" && method !== "HEAD";
  const headers = { accept: "application/json" };
  if (write) { headers["content-type"] = "application/json"; headers.origin = ORIGIN; }
  const ck = actor.cookieHeader(); if (ck) headers.cookie = ck;
  const csrf = actor.jar.get("cap_csrf"); if (csrf && write) headers["x-csrf-token"] = decodeURIComponent(csrf);
  const res = await fetch(BASE + p, { method, headers, body: write ? JSON.stringify(body ?? {}) : undefined, redirect: "manual" });
  actor.absorb(res);
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = { _nonJson: text.slice(0, 300) }; }
  fs.writeSync(trace, JSON.stringify({ step: currentStep, actor: actor.label, method, path: p, status: res.status, body: redactBody(body), res: json }) + "\n");
  return { status: res.status, body: json };
}
function redactBody(b) { if (!b || typeof b !== "object") return b; const o = { ...b }; for (const k of ["password", "token"]) if (k in o) o[k] = "[redacted]"; return o; }
async function expectStatus(actor, method, p, body, want, msg) {
  const r = await http(actor, method, p, body);
  const wants = Array.isArray(want) ? want : [want];
  must(wants.includes(r.status), `${msg ?? `${method} ${p}`} returned ${r.status}`, r.body);
  return r.body;
}
const enc = encodeURIComponent;
const strongPassword = () => `Smoke-${randomBytes(9).toString("base64url")}-9a!`;

/* ───────────────────────────── server lifecycle ───────────────────────────── */
function portFree(port) {
  return new Promise((resolve) => { const s = net.connect(port, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(false); }); s.once("error", () => resolve(true)); });
}
const ADMIN = { email: `smoke-admin-${tag}@smoke.capavate.invalid`, password: strongPassword(), name: "Smoke Operator" };
const serverEnv = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(PORT),
  JWT_SECRET: randomBytes(32).toString("hex"),
  SMTP_MODE: "disabled",
  AIRWALLEX_MODE: "test",
  APP_URL: PUBLIC_URL,
  PUBLIC_BASE_URL: PUBLIC_URL,
  DATABASE_URL: `file:${DB_PATH}`,
};
for (const k of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "AIRWALLEX_API_KEY", "AIRWALLEX_CLIENT_ID", "SESSION_COOKIE_SECRET"]) delete serverEnv[k];

function freshDatabase() {
  must(!DB_PATH.startsWith(REPO + path.sep), `the scratch database must live outside the tree under test (${DB_PATH})`);
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  for (const sfx of ["", "-wal", "-shm", "-journal"]) fs.rmSync(DB_PATH + sfx, { force: true });
}
function runOperator(label, args) {
  const r = spawnSync(TSX, args, { cwd: REPO, env: serverEnv, encoding: "utf8", timeout: 600_000 });
  fs.appendFileSync(LOG, `\n===== operator: ${label} (exit ${r.status}) =====\n${r.stdout}\n${r.stderr}\n`);
  must(r.status === 0, `${label} exited ${r.status}`, (r.stderr || r.stdout).slice(-1500));
  return `${r.stdout}\n${r.stderr}`;
}
let server = null;
let serverLogStart = 0;
async function bootServer() {
  serverLogStart = fs.existsSync(LOG) ? fs.statSync(LOG).size : 0;
  const out = fs.openSync(LOG, "a");
  fs.writeSync(out, `\n===== server boot (${MODE}) =====\n`);
  serverLogStart = fs.statSync(LOG).size;
  const [cmd, args] = MODE === "dist" ? [process.execPath, ["dist/index.cjs"]] : [TSX, ["server/index.ts"]];
  server = spawn(cmd, args, { cwd: REPO, env: serverEnv, stdio: ["ignore", out, out] });
  let exited = null; server.once("exit", (code, sig) => { exited = { code, sig }; });
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    if (exited) throw new Error(`server exited during boot: ${JSON.stringify(exited)}`);
    try { const r = await fetch(`${BASE}/api/healthz`); if (r.status === 200) { const j = await r.json(); if (j?.ok === true) return j; } } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("server did not answer /api/healthz within 240s");
}
async function stopServer() {
  if (!server || server.exitCode !== null) return;
  await new Promise((resolve) => { const t = setTimeout(() => { server.kill("SIGKILL"); }, 15_000); server.once("exit", () => { clearTimeout(t); resolve(); }); server.kill("SIGTERM"); });
}
/* Under tsx (ESM source), and ONLY there, three boot messages are artefacts of
   running the source rather than the bundle: two self-heal modules read the
   CJS-only __dirname, and the version probe looks for package.json beside the
   bundle. They are listed separately in tsx mode and never excused in dist
   mode, where every error line fails the run. */
const TSX_ONLY_BOOT_ARTEFACTS = [
  /\[wave58f\] discount_pct domain heal FAILED .*__dirname is not defined/,
  /\[wave68\] term domain fence install FAILED .*__dirname is not defined/,
  /FAILED to resolve version — APP_VERSION env unset and package\.json not found/,
];
function scanServerLog() {
  const text = fs.readFileSync(LOG, "utf8").slice(serverLogStart);
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  const errors = [];
  const tsxOnly = [];
  for (const l of lines) {
    let level = null;
    if (l.trimStart().startsWith("{")) { try { level = JSON.parse(l).level; } catch { /* not JSON */ } }
    const isErr = level !== null ? (level === "error" || level === "fatal" || (typeof level === "number" && level >= 50)) : /\b(Error|Unhandled|Uncaught|FATAL)\b/.test(l);
    if (!isErr) continue;
    if (MODE === "tsx" && TSX_ONLY_BOOT_ARTEFACTS.some((re) => re.test(l))) { tsxOnly.push(l.slice(0, 400)); continue; }
    errors.push(l.slice(0, 400));
  }
  receipt.serverLog = { path: LOG, lines: lines.length, errorLines: errors.length, errorSamples: errors.slice(0, 10), ...(MODE === "tsx" ? { tsxOnlyBootArtefacts: tsxOnly } : {}) };
}

/* ───────────────────────────── founder flow ───────────────────────────── */
const founder = new Actor("founder");
const admin = new Actor("admin");
const investors = {};
let CO = null;
let FOUNDER_NAME = process.env.CW_FOUNDER_NAME || "Ozan Isinak";
const MAILBOX = process.env.CW_MAIL_LOCAL || "ozan.isinak"; const MAILDOM = process.env.CW_MAIL_DOMAIN || "gmail.com";
const today = new Date().toISOString().slice(0, 10);
const inAYear = new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10);

async function createRound(body) {
  const r = await http(founder, "POST", "/api/rounds", { companyId: CO, currency: "USD", openDate: today, closeDate: inAYear, creationAttestationSignedName: FOUNDER_NAME, creationAttestationAccepted: true, ...body });
  must(r.status === 200, `create round "${body.name}" returned ${r.status}`, r.body);
  return r.body;
}
async function accreditationDeclaration(inv) {
  const g = await expectStatus(inv, "GET", "/api/investor/compliance/accreditation-declaration", undefined, 200);
  const clause = g.clause;
  must(clause && clause.version && clause.clauseTextSha256 === sha256(clause.text), "accreditation clause digest", { version: clause?.version });
  await expectStatus(inv, "POST", "/api/investor/compliance/accreditation-declaration", {
    displayedClauseVersion: clause.version, displayedClauseTextSha256: clause.clauseTextSha256,
    signatureName: inv.displayName, criteria: ["us_income"], jurisdiction: "US",
  }, 201, "accreditation declaration");
}
/** Founder invites; a new investor signs up through the invitation link. */
async function inviteInvestor(roundId, key, first, last) {
  const email = `${MAILBOX}+cw-${key}-${tag}@${MAILDOM}`;
  const inv = await expectStatus(founder, "POST", `/api/rounds/${enc(roundId)}/invitations`, { investorName: `${first} ${last}`, investorEmail: email, investorFirstName: first, investorLastName: last }, 200, "invite investor");
  const invitationId = String(inv.invitation?.id ?? "");
  must(invitationId && typeof inv.redeemUrl === "string", "invitation id + redeem link", inv);
  let actor = investors[key];
  if (!actor) {
    actor = new Actor(key); actor.email = email; actor.password = strongPassword(); actor.displayName = `${first} ${last}`;
    const token = decodeURIComponent(new URL(inv.redeemUrl).pathname.split("/").pop());
    const pv = await expectStatus(anon, "GET", `/api/invitations/check?token=${enc(token)}`, undefined, 200, "invitation link check");
    must(pv.valid === true, "invitation link is valid", pv);
    const red = await http(actor, "POST", "/api/invitations/redeem", { token, password: actor.password, profile: { firstName: first, lastName: last } });
    must(red.status === 200, `investor sign-up through invitation returned ${red.status}`, red.body);
    const me = await expectStatus(actor, "GET", "/api/auth/me", undefined, 200, "investor session");
    actor.id = String(me.user?.id ?? me.id ?? me.userId ?? "");
    must(actor.id, "investor id from session", me);
    investors[key] = actor;
    try { const cf = path.join(path.dirname(RECEIPT), "investor_logins.txt"); fs.appendFileSync(cf, `${key}\t${email}\t${actor.password}\n`, { mode: 0o600 }); fs.chmodSync(cf, 0o600); } catch { /* best effort */ }
    await accreditationDeclaration(actor);
  }
  return { actor, invitationId };
}
/** soft circle → validate → funds received (attested) → commit-preview → attested commit. */
async function fundAndCommit(roundId, key, first, last, amount, expectShares) {
  const { actor, invitationId } = await inviteInvestor(roundId, key, first, last);
  await expectStatus(actor, "PATCH", `/api/rounds/${enc(roundId)}/invitations/${enc(invitationId)}/decision`, { action: "soft_circle", amount: Number(amount), currency: "USD", softCircleType: "definite" }, 200, "investor soft circle");
  const list = await expectStatus(founder, "GET", `/api/rounds/${enc(roundId)}/soft-circles`, undefined, 200);
  const sc = (Array.isArray(list) ? list : list.softCircles ?? []).find((s) => s.invitationId === invitationId);
  must(sc, "soft circle listed for the founder", list);
  await expectStatus(founder, "POST", `/api/rounds/${enc(roundId)}/soft-circle/${enc(sc.id)}/validate`, {}, 200, "founder validates");
  const fr = await expectStatus(founder, "POST", `/api/founder/rounds/${enc(roundId)}/soft-circle/${enc(sc.id)}/funds-received`, {
    receivedAmount: amount, currency: "USD", receivedDate: today, expectedCurrentAmount: amount,
    attestation: { accepted: true, signedName: FOUNDER_NAME },
  }, 200, "funds received");
  const cp = await expectStatus(founder, "POST", "/api/founder/captable/commit-preview", { companyId: CO, roundId, scope: "batch" }, 200, "commit-preview");
  const rows = cp.items ?? [];
  check(`commit-preview lists exactly this commitment (${key})`, rows.map((r) => r.invitationId), [invitationId]);
  const mine = rows[0];
  must(mine, "commit-preview row for this commitment", cp);
  if (expectShares !== undefined) check(`commit-preview shares = locked issuance (${key})`, String(mine.shares), String(expectShares));
  const cm = await expectStatus(founder, "POST", "/api/founder/captable/commit-funded-batch", { companyId: CO, roundId, attestation: { bindingHash: cp.bindingHash, signedName: FOUNDER_NAME, accepted: true } }, 200, "attested commit");
  return { actor, invitationId, softCircleId: sc.id, fundsReceived: fr, preview: cp, previewRow: mine, commit: cm };
}
async function closeRound(roundId, label) {
  const cs = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(roundId)}/close-state`, undefined, 200, `${label} close-state`);
  must(cs.readiness?.ready === true, `${label} is ready to close`, cs.readiness);
  const cl = await expectStatus(founder, "POST", `/api/founder/rounds/${enc(roundId)}/close`, { reason: `Smoke: ${label} fully funded` }, 200, `Close round (${label})`);
  return cl;
}
async function ledger() {
  const l = await expectStatus(founder, "GET", `/api/founder/captable/ledger?companyId=${enc(CO)}`, undefined, 200, "ledger");
  return l.entries ?? [];
}

const RESUME = (process.argv.find((a) => a.startsWith("--resume=")) ?? "").slice("--resume=".length) || null;
const FOUNDER_EVIDENCE = process.argv.includes("--founder-evidence");
async function main() {
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.writeFileSync(LOG, `v26.86.0 live walkthrough — ${new Date().toISOString()} — ${BASE}\n`);
  step("preflight: live healthz");
  const h0 = await expectStatus(anon, "GET", "/api/healthz", undefined, 200, "healthz");
  must(h0.version === "26.86.0" && h0.migrationLedgerAgree === true && h0.vaultKeyPresent === true, "live is 26.86.0 with an agreeing ledger and the vault key present", h0);
  receipt.healthz.before = { ok: h0.ok, version: h0.version, buildSha: h0.buildSha, degraded: h0.degraded, ledger: h0.migrationLedgerHighestApplied };

  step("founder login (owner's walkthrough founder) and a NEW walkthrough company");
  founder.email = process.env.CW_FOUNDER_EMAIL; founder.password = process.env.CW_FOUNDER_PASSWORD;
  must(founder.email && founder.password, "CW_FOUNDER_EMAIL / CW_FOUNDER_PASSWORD not set");
  await expectStatus(founder, "POST", "/api/auth/login", { email: founder.email, password: founder.password }, 200, "founder login");
  const me = await expectStatus(founder, "GET", "/api/auth/me", undefined, 200, "founder session");
  founder.id = String(me.user?.id ?? me.id ?? me.userId ?? "");
  const u = me.user ?? me; const nm = [u.firstName, u.lastName].filter(Boolean).join(" ").trim(); if (nm) FOUNDER_NAME = nm;
  receipt.figures.founder = { id: founder.id, name: FOUNDER_NAME, companiesBefore: (u.companies ?? me.companies ?? []).map((c) => c.companyId ?? c.id ?? c) };
  const FOUNDER_SHARES = "6000000"; const COFOUNDER_SHARES = "4000000";
  const FD_PRE = "10000000"; /* RL2781 S10: founders once — 6,000,000 + 4,000,000 */
  let SAFE, NOTE, PREF, safeFund, noteFund, pv, lk;
  if (RESUME) {
    /* resume an earlier live run (same founder) from the receipt: ids only, no credentials */
    const prev = JSON.parse(fs.readFileSync(RESUME, "utf8"));
    CO = prev.figures.company.id; receipt.resumedFrom = { receipt: RESUME, company: CO, failedStep: prev.failedStep ?? null };
    await expectStatus(founder, "POST", "/api/auth/login", { email: founder.email, password: founder.password }, 200, "founder re-login (company in session)");
    receipt.figures.company = prev.figures.company; receipt.figures.formation = prev.figures.formation;
    SAFE = { id: prev.figures.safe.roundId }; NOTE = { id: prev.figures.note.roundId };
    const L0 = await ledger();
    const inv = (rid) => L0.find((e) => (e.kind ?? "funding_commit") === "funding_commit" && e.roundId === rid)?.invitationId ?? null;
    safeFund = { invitationId: inv(SAFE.id) }; noteFund = { invitationId: inv(NOTE.id) };
    receipt.figures.safe = prev.figures.safe; receipt.figures.note = prev.figures.note;
    const rounds = await expectStatus(founder, "GET", `/api/rounds?companyId=${enc(CO)}`, undefined, 200, "rounds");
    PREF = (rounds.rounds ?? rounds.items ?? rounds).find((r) => r.instrument === "preferred" && !/^closed/.test(String(r.state)));
    must(PREF, "an open preferred round to resume", rounds);
    const conv = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(PREF.id)}/conversion`, undefined, 200, "conversion read");
    must(conv.lock?.status === "active", "the resumed round has an active price lock", conv.lock);
    lk = { lock: conv.lock };
    pv = await expectStatus(founder, "POST", `/api/founder/rounds/${enc(PREF.id)}/price-lock/preview`, { mode: "price_given", pricePerShare: conv.lock.pricePerShareExact }, 200, "price-lock preview (read-only re-run)");
    check("fdPre = 10,000,000 (price-lock preview, resumed; RL2781 S10)", String(pv.fdPre), FD_PRE);
    receipt.figures.priceLock = { ...prev.figures.priceLock, resumedLockId: conv.lock.id, previewAfterResume: { bindingHash: pv.bindingHash, totals: pv.totals, convertibles: (pv.convertibles ?? []).map(pickConvertible) } };
    check("resumed lock binding hash = earlier lock", conv.lock.bindingHash, prev.figures.priceLock.lockBindingHash);
  } else {
  CO = `co_walk_${tag}`;
  await expectStatus(founder, "POST", "/api/founder/companies", { companyId: CO, companyName: `Walkthrough ${tag.toUpperCase()} Inc.`, legalName: `Walkthrough ${tag.toUpperCase()} Inc.` }, [200, 201], "create walkthrough company");
  await expectStatus(founder, "POST", "/api/auth/login", { email: founder.email, password: founder.password }, 200, "founder re-login (company in session)");
  receipt.figures.company = { id: CO, name: `Walkthrough ${tag.toUpperCase()} Inc.` };

  step("access: platform admin grants the walkthrough company a comped membership (audited)");
  must(process.env.CW_ADMIN_EMAIL && process.env.CW_ADMIN_PASSWORD, "CW_ADMIN_EMAIL / CW_ADMIN_PASSWORD not set");
  await expectStatus(admin, "POST", "/api/auth/login", { email: process.env.CW_ADMIN_EMAIL, password: process.env.CW_ADMIN_PASSWORD }, 200, "admin login");
  const comp = await http(admin, "POST", "/api/admin/comped-memberships", { subjectKind: "company", subjectId: CO, reason: "v26.86.0 post-install walkthrough company (owner-authorised standing step D5, 12 Nov 2026)" });
  must([200, 201].includes(comp.status), `comp grant returned ${comp.status}`, comp.body);

  step("Formation round: founder shares");
  const F = await createRound({ type: "foundation", name: "Formation", instrument: "common", sharesAuthorized: "20000000", openDate: "2024-01-15", closeDate: today,
    formation: { clientRequestId: `walk_formation_${tag}`, holders: [
      { self: true, name: FOUNDER_NAME, shares: FOUNDER_SHARES, amountPaid: "60.00", effectiveIssueDate: "2024-01-15" },
      { self: false, name: "Walk Cofounder", email: null, shares: COFOUNDER_SHARES, amountPaid: null, effectiveIssueDate: "2024-01-15" } ] } });
  receipt.figures.formation = { roundId: F.id, state: F.state, holders: (F.formation?.holders ?? []).length, founderShares: FOUNDER_SHARES, cofounderShares: COFOUNDER_SHARES };
  if (!/^closed/.test(String(F.state))) await closeRound(F.id, "Formation");

  step("SAFE round: invite, investor sign-up, commit, funds received, close");
  SAFE = await createRound({ name: "Pre-Seed SAFE", type: "pre_seed", instrument: "safe_pre", targetAmount: "10000", valuationCap: "5000000", discount: "20" });
  safeFund = await fundAndCommit(SAFE.id, "safe", "Avery", "Stone", "10000");
  receipt.figures.safe = { roundId: SAFE.id, amount: "10000", commitPreview: pickRow(safeFund.previewRow) };
  await closeRound(SAFE.id, "SAFE round");

  step("Note round with the five note terms: fund, close");
  const NOTE_TERMS = { interestKind: "simple", compounding: "annual", interestTreatment: "paid_in_cash", capBasis: "pre_money", qualifyingFinancingMinimum: "1000000" };
  NOTE = await createRound({ name: "Bridge Note", type: "seed", instrument: "convertible_note", targetAmount: "5000", valuationCap: "8000000", discount: "15", interestRate: "8", maturityMonths: "24", ...NOTE_TERMS });
  noteFund = await fundAndCommit(NOTE.id, "note", "Blake", "Rivera", "5000");
  receipt.figures.note = { roundId: NOTE.id, amount: "5000", terms: NOTE_TERMS, commitPreview: pickRow(noteFund.previewRow) };
  await closeRound(NOTE.id, "Note round");

  step("Preferred round: conversion read and blockers");
  PREF = await createRound({ name: "Series Seed Preferred", type: "seed", instrument: "preferred", targetAmount: "10000", sharesAuthorized: "1000000", liquidationPreference: "1x non-participating", pricePerShare: 1, preMoney: 10_000_000, fdPreMoneyShares: 10_000_000 });
  const conv0 = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(PREF.id)}/conversion`, undefined, 200, "conversion read");
  const cs0 = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(PREF.id)}/close-state`, undefined, 200, "close-state before lock");
  const blockers0 = (cs0.readiness?.blockers ?? []).map((b) => b.code);
  receipt.figures.blockersBeforeLock = blockers0;
  must(blockers0.includes("conversion_price_not_locked"), "close is blocked until the price is locked", cs0.readiness);
  receipt.figures.conversionRead = { applies: conv0.applies ?? conv0.conversion?.applies ?? null, sources: (conv0.sources ?? conv0.convertibles ?? []).length };

  step("Preferred round: price-lock preview → attested lock");
  const PRICE = "1";
  pv = await expectStatus(founder, "POST", `/api/founder/rounds/${enc(PREF.id)}/price-lock/preview`, { mode: "price_given", pricePerShare: PRICE }, 200, "price-lock preview");
  must(Array.isArray(pv.convertibles) && pv.convertibles.length === 2, "preview lists the SAFE and the note", pv.convertibles);
  must(/^[0-9a-f]{64}$/.test(String(pv.bindingHash)), "preview binding hash", pv.bindingHash);
  check("fdPre = 10,000,000 (price-lock preview; RL2781 S10)", String(pv.fdPre), FD_PRE);
  lk = await expectStatus(founder, "POST", `/api/founder/rounds/${enc(PREF.id)}/price-lock`, { mode: "price_given", pricePerShare: PRICE, asOf: pv.asOf, bindingHash: pv.bindingHash, attestation: { signedName: FOUNDER_NAME, accepted: true } }, 200, "attested price lock");
  check("lock is active", lk.lock?.status, "active");
  receipt.figures.priceLock = { lockId: lk.lock?.id, previewPrice: pv.pricePerShare, lockPrice: lk.lock?.pricePerShareExact, previewBindingHash: pv.bindingHash, lockBindingHash: lk.lock?.bindingHash, previewTotals: pv.totals, lockTotals: lk.lock?.totals, convertibles: pv.convertibles.map(pickConvertible) };
  check("lock price = preview price", sameExact(lk.lock?.pricePerShareExact), sameExact(pv.pricePerShare));
  check("lock price = the price the founder typed", sameExact(lk.lock?.pricePerShareExact), sameExact(PRICE));
  check("lock binding hash = preview binding hash", lk.lock?.bindingHash, pv.bindingHash);
  check("lock conversion-share total = preview", String(lk.lock?.totals?.conversionShares), String(pv.totals?.conversionShares));
  } /* end of the fresh-run branch */

  step("Preferred round: resolve remaining conversion blockers (elections); 'not funded' is resolved by the next step");
  await resolveConversionBlockers(PREF.id, ["conversion_not_funded"], "BeforeFunding");
  /* the walkthrough book: the note is below its qualifying minimum, so its holder must elect to convert */

  step("Preferred round: locked issuance → funds received → commit-preview → attested commit");
  const NEW_MONEY = "10000";
  const li = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(PREF.id)}/locked-issuance?amount=${enc(NEW_MONEY)}`, undefined, 200, "locked issuance");
  const lockedShares = String(li.issuance?.shares);
  must(/^\d+$/.test(lockedShares), "locked issuance shares", li);
  check("locked issuance price = lock price", sameExact(li.issuance?.pricePerShareExact), sameExact(lk.lock?.pricePerShareExact));
  check("locked issuance belongs to the lock", li.issuance?.lockId, lk.lock?.id);
  const prefFund = await fundAndCommit(PREF.id, "pref", "Casey", "Morgan", NEW_MONEY, lockedShares);
  receipt.figures.preferredNewMoney = { amount: NEW_MONEY, lockedIssuanceShares: lockedShares, lockedIssuancePrice: li.issuance?.pricePerShareExact ?? null, commitPreview: pickRow(prefFund.previewRow) };

  step("Preferred round: close preview has no blockers → Close round");
  await resolveConversionBlockers(PREF.id, [], "AfterFunding");
  const cpv = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(PREF.id)}/conversion/close-preview`, undefined, 200, "conversion close-preview");
  must((cpv.blockers ?? []).length === 0, "no conversion blockers at close", cpv.blockers);
  must(cpv.lock?.id === lk.lock?.id && cpv.drift?.class === "none", "close preview is against the same lock with no drift", { lock: cpv.lock?.id, drift: cpv.drift?.class });
  const closePreviewRows = (cpv.preview?.convertibles ?? []).map(pickConvertible);
  must(closePreviewRows.length === 2, "close preview lists the SAFE and the note", cpv.preview);
  const closeNewMoney = (cpv.preview?.newMoney ?? []).map((n) => ({ holderName: n.holderName, amount: n.amount, shares: n.shares }));
  check("close-preview new-money shares = locked issuance", closeNewMoney.map((n) => String(n.shares)), [lockedShares]);
  check("close-preview price = lock price", sameExact(cpv.preview?.pricePerShare), sameExact(lk.lock?.pricePerShareExact));
  receipt.figures.closePreview = { lockId: cpv.lock?.id, drift: cpv.drift?.class, pricePerShare: cpv.preview?.pricePerShare, convertibles: closePreviewRows, newMoney: closeNewMoney, totals: cpv.preview?.totals ?? null };
  const cl = await closeRound(PREF.id, "Preferred round");
  check("preferred round state after Close round", cl.round?.state, "closed");
  receipt.figures.close = { state: cl.round?.state ?? null, alreadyClosed: cl.alreadyClosed ?? null, frozenChainHead: cl.frozenChainHead ?? null, lapsedCommitments: cl.lapsedCommitments ?? null };

  step("Cap table / ledger: founder_formation + conversion rows; figures equal the previews");
  const L = await ledger();
  const kinds = {}; for (const e of L) { const k = e.kind ?? "funding_commit"; kinds[k] = (kinds[k] ?? 0) + 1; }
  receipt.figures.ledgerKinds = kinds;
  must((kinds.founder_formation ?? 0) >= 1, "founder_formation row present", kinds);
  must((kinds.conversion ?? 0) === 2, "two conversion rows (SAFE + note)", kinds);
  must((kinds.conversion_source_closed ?? 0) === 2, "two conversion_source_closed rows", kinds);
  const formationRow = L.find((e) => e.kind === "founder_formation");
  check("formation shares", String(formationRow.shares), FOUNDER_SHARES);
  const prefRow = L.find((e) => (e.kind ?? "funding_commit") === "funding_commit" && e.roundId === PREF.id);
  must(prefRow, "preferred funding row", L.map((e) => ({ kind: e.kind, roundId: e.roundId })));
  check("preferred new-money shares = locked issuance = commit-preview", String(prefRow.shares), lockedShares);
  const convRows = L.filter((e) => e.kind === "conversion");
  receipt.figures.conversionRows = convRows.map((e) => { const ev = parseEvent(e); return { seq: e.seq, convertedFromSeq: e.convertedFromSeq ?? null, shares: String(e.shares), conversionPrice: ev.conversionPrice ?? null, interestAccrued: ev.interestAccrued ?? null, convertedAmount: ev.convertedAmount ?? null, lockId: ev.lockId ?? null }; });
  for (const r of receipt.figures.conversionRows) check(`conversion row ${r.seq} carries the lock id`, r.lockId, lk.lock?.id);
  const srcClosed = L.filter((e) => e.kind === "conversion_source_closed").map((e) => Number(e.convertedFromSeq)).sort();
  check("each converted source is closed out exactly once", srcClosed, convRows.map((e) => Number(e.convertedFromSeq)).sort());
  check("conversion sources are the SAFE and the note funding rows", convRows.map((e) => Number(e.convertedFromSeq)).sort(), [safeFund, noteFund].map((f) => Number(L.find((x) => x.invitationId === f.invitationId)?.seq)).sort());
  compareConversions(convRows, pv.convertibles, closePreviewRows, L);
  const cap = await expectStatus(founder, "GET", `/api/founder/captable?companyId=${enc(CO)}`, undefined, 200, "cap table");
  const expectTotal = [FOUNDER_SHARES, COFOUNDER_SHARES, lockedShares, ...convRows.map((e) => String(e.shares))].reduce((a, b) => a + BigInt(b), 0n).toString(); // ledger re-sum for the receipt check only
  /* engine-executed expectations (rl2780/evidence/walkthrough_book_transcript.json) */
  check("new-money shares = 10,000 at 1.00 (engine transcript)", lockedShares, "10000");
  const bySrc = Object.fromEntries(convRows.map((e) => [String(L.find((x) => Number(x.seq) === Number(e.convertedFromSeq))?.invitationId), { shares: String(e.shares), price: sameExact(parseEvent(e).conversionPrice) }]));
  check("SAFE converts at the cap price 0.50 → 20,000 shares (engine transcript)", bySrc[safeFund.invitationId], { shares: "20000", price: "0.5" });
  check("note converts at the cap price 0.80 → 6,250 shares (engine transcript)", bySrc[noteFund.invitationId], { shares: "6250", price: "0.8" });
  check("fully diluted after close = 10,036,250 (engine transcript)", expectTotal, "10036250");
  /* RL2781 S10 — the PROVED Cap Table read is populated (v26.79.0 answered 503 after a converting close). */
  const proved = await http(founder, "GET", `/api/companies/${enc(CO)}/securities?displayTruth=1`);
  check("proved Cap Table read answers 200", proved.status, 200);
  must(Array.isArray(proved.body) && proved.body.length > 0, "proved Cap Table read is populated", proved.body);
  check("proved Cap Table holdings (engine transcript)", proved.body.map((r) => String(r.shares)).sort((a, b) => Number(a) - Number(b)), ["6250", "10000", "20000", COFOUNDER_SHARES, FOUNDER_SHARES].sort((a, b) => Number(a) - Number(b)));
  check("proved Cap Table total = 10,036,250", proved.body.reduce((a, r) => a + Number(r.shares), 0), 10036250);
  receipt.figures.provedCapTable = { status: proved.status, rows: proved.body.length };
  receipt.figures.capTable = { totalShares: cap.totalShares ?? null, ledgerSum: expectTotal, keys: Object.keys(cap ?? {}).slice(0, 20) };
  if (cap.totalShares !== undefined && cap.totalShares !== null) check("cap table total = formation + new money + conversions", String(cap.totalShares), expectTotal);
  const postConv = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(PREF.id)}/conversion`, undefined, 200, "conversion read after close");
  const ms = Array.isArray(postConv.manifests) ? postConv.manifests : [];
  must(ms.length === 1, "the founder's conversion view shows exactly one manifest after close", postConv.manifests);
  check("round state in the conversion view", postConv.roundState, "closed");
  receipt.figures.conversionAfterClose = { roundState: postConv.roundState, priceLocked: postConv.priceLocked ?? null, manifests: ms.map((m) => ({ id: m.id ?? null, lockId: m.lockId ?? null, manifestHash: m.manifestHash ?? null, rows: Array.isArray(m.rows) ? m.rows.length : (m.rowCount ?? null) })) };
  receipt.figures.capTable.holders = Array.isArray(cap.holders) ? cap.holders.length : null;

  step("healthz after the flow");
  const h1 = await expectStatus(anon, "GET", "/api/healthz", undefined, 200, "healthz");
  must(h1.ok === true, "healthz ok", h1);
  receipt.healthz.after = { ok: h1.ok, version: h1.version, degraded: h1.degraded };

  step("investor view: elections list, portfolio and invitation detail read back");
  for (const [k, inv] of Object.entries(investors)) {
    const el = await expectStatus(inv, "GET", "/api/investor/conversion-elections", undefined, 200, `elections (${k})`);
    (receipt.figures.investorElections ??= {})[k] = (el.elections ?? el.items ?? []).map((e) => ({ roundId: e.roundId, sourceSeq: e.sourceSeq, state: e.state ?? e.status ?? null, needsDecision: e.needsDecision ?? e.pending ?? null }));
  }
  step("lifecycle e-mail outcomes (founder view) for the three rounds");
  for (const [label, id] of [["safe", SAFE.id], ["note", NOTE.id], ["preferred", PREF.id]]) {
    const lo = await http(founder, "GET", `/api/founder/rounds/${enc(id)}/lifecycle-emails`);
    (receipt.figures.lifecycleEmails ??= {})[label] = { status: lo.status, body: lo.body };
  }
  receipt.ok = true;
}

function pickRow(r) { if (!r) return null; return { amount: r.amount ?? null, currency: r.currency ?? null, shares: r.shares ?? null, lockedShares: r.lockedShares ?? null }; }
function pickConvertible(c) { if (!c) return null; return { sourceSeq: c.ledgerSeq ?? null, instrument: c.instrument ?? null, holderName: c.holderName ?? null, binding: c.binding ?? null, conversionPrice: c.conversionPrice ?? null, interestAccrued: c.interestAccrued ?? null, convertedAmount: c.convertedAmount ?? null, shares: c.shares ?? null, subSeries: c.subSeries ?? null }; }
function compareConversions(convRows, lockPreview, closePreview, L) {
  for (const row of convRows) {
    const src = Number(row.convertedFromSeq);
    const p = closePreview.find((c) => Number(c.sourceSeq) === src);
    const lp = lockPreview.map(pickConvertible).find((c) => Number(c.sourceSeq) === src);
    must(p || lp, `a preview figure for conversion source seq ${src}`, { closePreview, lockPreview: lockPreview.map(pickConvertible) });
    const ev = parseEvent(row);
    must(p && lp, `close-preview and price-lock preview figures for conversion source seq ${src}`, { closePreview, lockPreview: lockPreview.map(pickConvertible) });
    check(`conversion shares = close-preview (source seq ${src})`, String(row.shares), String(p.shares));
    check(`conversion price = close-preview (source seq ${src})`, sameExact(ev.conversionPrice), sameExact(p.conversionPrice));
    check(`conversion shares = price-lock preview (source seq ${src})`, String(row.shares), String(lp.shares));
    check(`conversion price = price-lock preview (source seq ${src})`, sameExact(ev.conversionPrice), sameExact(lp.conversionPrice));
    check(`converted amount = close-preview (source seq ${src})`, String(ev.convertedAmount), String(p.convertedAmount));
  }
  void L;
}
function parseEvent(e) { try { return typeof e.eventJson === "string" ? JSON.parse(e.eventJson) : (e.eventJson ?? {}); } catch { return {}; } }
const sameExact = (v) => { const s = String(v); if (!/^\d+(\.\d+)?$/.test(s)) return s; const [i, f = ""] = s.split("."); const t = f.replace(/0+$/, ""); return t ? `${i}.${t}` : i; };

async function resolveConversionBlockers(roundId, acceptable, label) {
  for (let pass = 0; pass < 3; pass++) {
    const cpv = await expectStatus(founder, "GET", `/api/founder/rounds/${enc(roundId)}/conversion/close-preview`, undefined, 200, "conversion close-preview");
    const blockers = cpv.blockers ?? [];
    (receipt.figures[`conversionBlockers${label}`] ??= []).push(blockers.map((b) => b.code ?? b));
    if (blockers.every((b) => acceptable.includes(b.code))) return;
    let acted = false;
    for (const inv of Object.values(investors)) {
      const el = await expectStatus(inv, "GET", "/api/investor/conversion-elections", undefined, 200, "investor elections list");
      for (const e of el.elections ?? el.items ?? []) {
        if (e.roundId !== roundId || !e.needsDecision) continue;
        /* the holder's own decision: a note below its qualifying minimum → convert; an MFN clause → adopt the better terms */
        const kind = e.needsDecision; const decision = kind === "below_threshold" ? "convert" : "adopt_terms";
        const r = await expectStatus(inv, "POST", `/api/investor/rounds/${enc(roundId)}/conversion/elections`, { sourceLedgerSeq: e.sourceLedgerSeq, kind, decision }, [200, 201], "investor election");
        (receipt.figures.elections ??= []).push({ holder: inv.label, sourceLedgerSeq: e.sourceLedgerSeq, kind, decision, electionId: r.electionId ?? r.election?.id ?? null, statusBefore: e.status });
        acted = true;
      }
    }
    if (!acted && FOUNDER_EVIDENCE) {
      /* the founder records the holder's signed decision with an evidence reference (the paper-decision path) */
      for (const b of blockers) {
        if (!/election/.test(String(b.code))) continue;
        const m = /Ledger entry #(\d+)/.exec(String(b.message ?? ""));
        for (const d of m ? [{ seq: Number(m[1]) }] : []) {
          const seq = d.seq;
          const kind = /mfn/.test(String(b.code)) ? "mfn" : "below_threshold";
          const decision = kind === "below_threshold" ? "convert" : "adopt_terms";
          const r = await expectStatus(founder, "POST", `/api/founder/rounds/${enc(roundId)}/conversion/elections`, { sourceLedgerSeq: seq, kind, decision, evidenceRef: "walkthrough: holder's signed election (owner-authorised test company)" }, [200, 201], "founder-evidence election");
          (receipt.figures.elections ??= []).push({ holder: "founder_evidence", sourceLedgerSeq: seq, kind, decision, electionId: r.electionId ?? null, blocker: b.code });
          acted = true;
        }
      }
      if (!acted) receipt.figures.unresolvedBlockerShape = blockers;
    }
    must(acted, "conversion blockers the smoke does not know how to resolve", blockers);
  }
}

function dbCrossCheck(prefRoundId, lockedShares) {
  const require = createRequire(path.join(REPO, "package.json"));
  const Database = require("better-sqlite3");
  const db = new Database(DB_PATH, { readonly: true, fileMustExist: true });
  try {
    const manifests = db.prepare("SELECT * FROM round_conversion_manifests WHERE round_id = ?").all(prefRoundId);
    must(manifests.length === 1, "exactly one conversion manifest for the preferred round", manifests.length);
    const m = manifests[0];
    receipt.figures.manifest = { id: m.id ?? null, columns: Object.keys(m).length, createdAt: m.created_at ?? m.closed_at ?? null };
    const kinds = db.prepare("SELECT COALESCE(kind,'funding_commit') AS kind, COUNT(*) AS n FROM captable_commits WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 1").all();
    receipt.figures.dbLedgerKinds = Object.fromEntries(kinds.map((k) => [k.kind, k.n]));
    const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
    check("DB ledger kinds = HTTP ledger kinds", sorted(receipt.figures.dbLedgerKinds), sorted(receipt.figures.ledgerKinds));
    const pref = db.prepare("SELECT shares FROM captable_commits WHERE round_id = ? AND COALESCE(kind,'funding_commit') = 'funding_commit' AND deleted_at IS NULL").all(prefRoundId);
    check("DB preferred funding shares", pref.map((r) => String(r.shares)), [lockedShares]);
    const freezes = db.prepare("SELECT COUNT(*) AS n FROM round_chain_head_freezes").get().n;
    receipt.figures.chainHeadFreezes = freezes;
  } finally { db.close(); }
}

const t0 = Date.now();
try {
  await main();
} catch (e) {
  receipt.ok = false;
  receipt.failedStep = currentStep;
  receipt.error = String(e?.message ?? e).slice(0, 4000);

} finally {
  receipt.finishedAt = new Date().toISOString();
  receipt.durationSec = Math.round((Date.now() - t0) / 1000);
  receipt.trace = TRACE;
  fs.closeSync(trace);
  fs.mkdirSync(path.dirname(RECEIPT), { recursive: true });
  fs.writeFileSync(RECEIPT, JSON.stringify(receipt, null, 2) + "\n");
  process.stdout.write(`${receipt.ok ? "PASS" : `FAIL at "${receipt.failedStep}": ${receipt.error}`}\nreceipt: ${RECEIPT}\n`);
  process.exitCode = receipt.ok ? 0 : 1;
}
