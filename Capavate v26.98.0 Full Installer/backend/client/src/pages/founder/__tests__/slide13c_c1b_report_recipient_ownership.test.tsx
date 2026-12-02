/**
 * Actual Reports component and recipient registrar. Wire mutations are applied
 * only AFTER capturing the real HTTP DTO. Session boundary/chrome/transport
 * are test seams; membership, report projection and privacy are not mocked.
 */
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import express from "express";
import request from "supertest";
import { getDb, rawDb } from "../../../../../server/db/connection";
import { registerReportsRoutes } from "../../../../../server/reportsStore";
import { ensureVehicleReportingSchema } from "../../../../../server/lib/vehicleReporting/reportingSchema";
import { listMembersForCompany, upsertCapTablePositionForTests } from "../../../../../server/membershipStore";
import { writeUserPrivacy } from "../../../../../server/lib/userPrivacyResolver";
import { __setRuntimePersona } from "../../../../../server/lib/userContext";
import { signSessionValue } from "../../../../../server/lib/sessionCookie";
import { addCompanyForFounder } from "../../../../../server/multiCompanyStore";
import Reports from "../Reports";

const fixture = vi.hoisted(() => ({
  company: "co_c1b_reports_dom", report: "rpt_c1b_reports_dom", ledgerUser: "u_c1b_reports_ledger",
  app: null as any, wire: [] as any[], requests: [] as Array<{ method: string; url: string; body?: any }>,
  mutate: null as null | ((row: any) => any),
  signedFixture: false, signedApp: null as any, executeSend: false, sendResults: [] as any[],
}));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => fixture.company }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/AppShell", () => ({
  PageBody: ({ children }: { children?: ReactNode }) => <main>{children}</main>,
  PageHeader: ({ title }: { title?: string }) => <h1>{title}</h1>,
}));
vi.mock("../../../../../server/lib/userContext", async () => {
  const actual = await vi.importActual<typeof import("../../../../../server/lib/userContext")>("../../../../../server/lib/userContext");
  return {
    ...actual,
    getUserContext: (req: any) => fixture.signedFixture ? actual.getUserContext(req) : ({
      userId: "u_c1b_dom_founder", isAuthed: true, isAdmin: false,
      identity: { name: "Synthetic Founder", email: "founder@c1b.invalid" },
      founder: { companies: [{ companyId: fixture.company }], activeCompanyId: fixture.company },
    }),
    getUserContextForId: (id: string) => fixture.signedFixture ? actual.getUserContextForId(id) :
      ({ identity: { name: `Synthetic ${id}`, email: `${id}@c1b.invalid` } }),
  };
});
vi.mock("@/lib/queryClient", async () => ({
  ...await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient"),
  apiRequest: async (method: string, url: string, body?: any) => {
    fixture.requests.push({ method, url, body });
    // Inspect the unchanged send payload without calling a send writer.
    if (method === "POST" && url.endsWith("/send") && !fixture.executeSend) {
      return { json: async () => ({ recipientCount: body.recipients.length, sentCount: 0, failedCount: body.recipients.length }) };
    }
    if (method !== "GET" && !(fixture.executeSend && method === "POST" && url.endsWith("/send"))) {
      throw new Error("Unexpected mutation in C1B display test");
    }
    let http = method === "GET"
      ? request(fixture.signedFixture ? fixture.signedApp : fixture.app).get(url)
      : request(fixture.signedApp).post(url).send(body);
    if (fixture.signedFixture) http = http.set("Cookie", `cap_uid=${signSessionValue("u_c1b_dom_signed_founder")}`);
    const response = await http;
    if (method === "POST") fixture.sendResults.push({ status: response.status, body: response.body });
    if (response.status !== 200) throw new Error(`C1B GET ${response.status}`);
    let data = response.body;
    if (url.endsWith("/recipients")) {
      fixture.wire = structuredClone(data);
      if (fixture.mutate) data = data.map(fixture.mutate);
    }
    return { json: async () => data };
  },
}));

beforeAll(() => {
  expect(process.env.NODE_ENV).toBe("test");
  getDb();
  // Direct-writer harness: production installs 0283 through the migration runner.
  ensureVehicleReportingSchema();
  const db = rawDb(), now = "2026-09-23T00:00:00.000Z";
  upsertCapTablePositionForTests("u_c1b_reports_default", fixture.company);
  upsertCapTablePositionForTests("u_c1b_reports_positive", fixture.company, { ownershipPct: 0.2 });
  db.prepare(`INSERT INTO captable_commits
    (id, tenant_id, seq, ts, invitation_id, round_id, company_id, investor_id, amount, currency, shares, state, prev_hash, hash)
    VALUES ('commit_c1b_reports_dom', ?, 910001, ?, 'inv_c1b_reports_dom', 'round_c1b_reports_dom', ?, ?, '1', 'USD', '1', 'committed', 'fixture', 'fixture')`)
    .run(`tenant_co_${fixture.company}`, now, fixture.company, fixture.ledgerUser);
  db.prepare(`INSERT INTO reports (id, tenant_id, company_id, kind, title, status, content_json, delivery_targets_json, created_at)
    VALUES (?, ?, ?, 'adhoc', 'C1B recipient display', 'draft', '{}', '[]', ?)`)
    .run(fixture.report, `tenant_co_${fixture.company}`, fixture.company, now);
  writeUserPrivacy(fixture.ledgerUser, { visibleToCoMembers: false, screenName: "" });
  fixture.app = express();
  fixture.app.use(express.json());
  registerReportsRoutes(fixture.app);
});
beforeEach(() => {
  fixture.requests = []; fixture.wire = []; fixture.mutate = null;
  fixture.signedFixture = false; fixture.executeSend = false; fixture.sendResults = [];
  fixture.report = "rpt_c1b_reports_dom";
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected external transport"); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function mountPicker() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: async () => ({ id: "u_c1b_dom_founder" }) }, mutations: { retry: false } },
  });
  render(<QueryClientProvider client={qc}><Reports /></QueryClientProvider>);
  fireEvent.click(await screen.findByTestId(`button-send-${fixture.report}`));
  await screen.findByTestId(`checkbox-recipient-${fixture.ledgerUser}`);
  await waitFor(() => expect(fixture.wire.length).toBe(listMembersForCompany(fixture.company).length));
  return qc;
}
function suffix(userId: string) {
  const label = screen.getByTestId(`checkbox-recipient-${userId}`).closest("label")!;
  return label.querySelector(".text-xs")!.textContent!;
}
function dbSnapshot() {
  return ["reports", "captable_commits"].map((t) => rawDb().prepare(`SELECT * FROM ${t} ORDER BY rowid`).all());
}

describe("C1B mounted report recipient ownership", () => {
  it("keeps real wire identities, privacy, defaults and chosen send IDs without sending", async () => {
    const before = dbSnapshot(), members = listMembersForCompany(fixture.company);
    const qc = await mountPicker();
    expect(fixture.wire.map((r) => r.userId)).toEqual(members.map((m) => m.userId));
    for (const row of fixture.wire) {
      expect(row.ownershipDisplay.percent).toBeNull();
      expect(row).not.toHaveProperty("ownershipUnit");
      expect(suffix(row.userId)).toMatch(/Ownership (not on record|unavailable)$/);
      expect(suffix(row.userId).split(" · ").at(-1)).not.toMatch(/[%\d]/);
      expect(screen.getByTestId(`checkbox-recipient-${row.userId}`).getAttribute("data-state")).toBe("checked");
    }
    expect(screen.getByText("Private Investor")).toBeTruthy();
    expect(suffix(fixture.ledgerUser)).toContain(`${fixture.ledgerUser}@c1b.invalid`);
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(dbSnapshot()).toEqual(before);
    fireEvent.click(screen.getByTestId(`checkbox-recipient-${fixture.ledgerUser}`));
    fireEvent.click(screen.getByTestId("button-confirm-send"));
    await waitFor(() => expect(fixture.requests.some((r) => r.method === "POST")).toBe(true));
    expect(fixture.requests.find((r) => r.method === "POST")!.body.recipients)
      .toEqual(members.filter((m) => m.userId !== fixture.ledgerUser).map((m) => m.userId));
    expect(dbSnapshot()).toEqual(before); // POST was intercepted; no send writer.
    qc.clear();
  });

  const changes: Array<[string, (row: any) => any]> = [
    ["missing flag", ({ ownershipPctKnown: _removed, ...row }) => row],
    ["missing basis", ({ ownershipBasis: _removed, ...row }) => row],
    ["missing value", ({ ownershipPct: _removed, ...row }) => row],
    ["old wire", ({ ownershipPctKnown: _a, ownershipBasis: _b, ownershipDisplay: _c, ...row }) => row],
    ["string value", (row) => ({ ...row, ownershipPct: "0.2" })],
    ["null serialized nonfinite", (row) => ({ ...row, ownershipPct: null })],
    ["object value", (row) => ({ ...row, ownershipPct: {} })],
    ["malformed flag", (row) => ({ ...row, ownershipPctKnown: "true" })],
    ["demo positive", (row) => ({ ...row, ownershipPct: 0.041, ownershipPctKnown: true, ownershipBasis: "demo seed (fraction of fully-diluted shares)", ownershipUnit: "fraction" })],
    ["demo zero", (row) => ({ ...row, ownershipPct: 0, ownershipPctKnown: true, ownershipBasis: "demo seed (fraction of fully-diluted shares)" })],
    ["forged measured claim", (row) => ({ ...row, ownershipPctKnown: true, ownershipBasis: "recorded", ownershipUnit: "percent", ownershipDisplay: { known: true, percent: 88 } })],
  ];
  it.each(changes)("refuses %s on captured wire without dropping recipient controls", async (_name, mutate) => {
    fixture.mutate = mutate;
    const before = dbSnapshot(), qc = await mountPicker();
    for (const row of fixture.wire) {
      const text = suffix(row.userId).split(" · ").at(-1)!;
      expect(["Ownership not on record", "Ownership unavailable"]).toContain(text);
      expect(text).not.toMatch(/[%\d]/);
      expect(screen.getByTestId(`checkbox-recipient-${row.userId}`).getAttribute("data-state")).toBe("checked");
    }
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(dbSnapshot()).toEqual(before); qc.clear();
  });
});

describe("C1B signed mounted selection through the actual report-send writer", () => {
  let previousBypass: string | undefined, sequence = 0;
  const founder = "u_c1b_dom_signed_founder";
  beforeAll(() => {
    const now = "2026-09-23T00:00:00.000Z";
    for (const id of [founder, fixture.ledgerUser, "u_c1b_reports_default", "u_c1b_reports_positive"]) {
      const isFounder = id === founder, role = isFounder ? "founder" : "investor";
      rawDb().prepare("INSERT INTO users (id, tenant_id, email, name, role, is_demo) VALUES (?, 'tenant_platform', ?, ?, ?, 0)")
        .run(id, `${id}@c1b.invalid`, `Actual ${id}`, role);
      rawDb().prepare("INSERT INTO auth_users (id, email, password_hash, role, status, created_at) VALUES (?, ?, 'not-a-login-hash', ?, 'active', ?)")
        .run(id, `${id}@c1b.invalid`, role, now);
      __setRuntimePersona({ userId: id, email: `${id}@c1b.invalid`, name: `Actual ${id}`, isFounder, isInvestor: !isFounder, isAdmin: false, hasInvitations: false });
    }
    addCompanyForFounder(founder, {
      companyId: fixture.company, companyName: "Signed report company", legalName: "Signed report company Ltd", logoUrl: null,
      role: "founder", lastActiveAt: now, sector: "", stage: "", hq: "",
      kpi: { capTableHolders: 0, activeRoundsCount: 0, raisedThisYearUsd: 0, dataroomFiles: 0, pendingSoftCircles: 0, ownershipPct: 0 },
      collective: { status: "none" }, billing: { plan: "Founder Free", monthlyUsd: 0, nextBillingDate: now, cardLast4: null, invoiceCount: 0 },
    } as never);
    fixture.signedApp = express();
    fixture.signedApp.use(express.json());
    fixture.signedApp.use((req: any, _res: any, next: () => void) => {
      req.cookies = Object.fromEntries((req.headers.cookie ?? "").split(";").filter(Boolean).map((part: string) => {
        const i = part.indexOf("="); return [part.slice(0, i).trim(), part.slice(i + 1)];
      }));
      next();
    });
    registerReportsRoutes(fixture.signedApp);
  });
  beforeEach(() => {
    previousBypass = process.env.DISABLE_DEV_BYPASS;
    process.env.DISABLE_DEV_BYPASS = "1";
    fixture.signedFixture = true; fixture.executeSend = true;
    // Future runtime must retain Main's inert outward-transport envelope.
    expect(["dry_run", "disabled"]).toContain(process.env.SMTP_MODE);
    expect(process.env.BRIDGE_ENABLED).toBe("0");
    expect(process.env.BRIDGE_WORKER_ENABLED).toBe("0");
  });
  afterEach(() => {
    fixture.signedFixture = false; fixture.executeSend = false;
    if (previousBypass === undefined) delete process.env.DISABLE_DEV_BYPASS;
    else process.env.DISABLE_DEV_BYPASS = previousBypass;
  });
  function newDraft(recipients: string[] = []) {
    fixture.report = `rpt_c1b_signed_dom_${++sequence}`;
    rawDb().prepare(`INSERT INTO reports
      (id, tenant_id, company_id, kind, title, status, content_json, delivery_targets_json, created_at)
      VALUES (?, ?, ?, 'adhoc', 'Signed selection report', 'draft', '{}', ?, ?)`)
      .run(fixture.report, `tenant_co_${fixture.company}`, fixture.company, JSON.stringify(recipients), "2026-09-23T00:00:00.000Z");
  }
  const durableReport = () => rawDb().prepare("SELECT * FROM reports WHERE id = ?").get(fixture.report) as any;
  const checkbox = (uid: string) => screen.getByTestId(`checkbox-recipient-${uid}`);

  it("preserves default-all, toggle-all and deselect/reselect before real send persists captured IDs", async () => {
    newDraft();
    const qc = await mountPicker(), ids = fixture.wire.map((row) => row.userId);
    for (const id of ids) expect(checkbox(id).getAttribute("data-state")).toBe("checked");
    fireEvent.click(screen.getByTestId("button-toggle-all"));
    for (const id of ids) expect(checkbox(id).getAttribute("data-state")).toBe("unchecked");
    expect((screen.getByTestId("button-confirm-send") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-toggle-all"));
    for (const id of ids) expect(checkbox(id).getAttribute("data-state")).toBe("checked");
    fireEvent.click(checkbox(ids[0])); fireEvent.click(checkbox(ids[0]));
    fireEvent.click(checkbox(ids[1]));
    // Deleting then re-adding ids[0] moves it to the Set's end; ids[1] is
    // subsequently removed. Preserve that exact existing insertion order.
    const selectedIds = [...ids.slice(2), ids[0]];
    for (const id of ids) {
      expect(checkbox(id).getAttribute("data-state")).toBe(selectedIds.includes(id) ? "checked" : "unchecked");
    }
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(durableReport().status).toBe("draft");
    expect(screen.getByText("Private Investor")).toBeTruthy();
    for (const row of fixture.wire) {
      expect(row.email).toBe(`${row.userId}@c1b.invalid`);
      expect(suffix(row.userId).split(" · ").at(-1)).toMatch(/^Ownership (not on record|unavailable)$/);
    }
    fireEvent.click(screen.getByTestId("button-confirm-send"));
    await waitFor(() => expect(fixture.sendResults.length).toBe(1));
    expect(fixture.sendResults[0].status, JSON.stringify(fixture.sendResults[0].body)).toBe(200);
    const captured = fixture.requests.find((r) => r.method === "POST")!.body.recipients;
    expect(captured).toEqual(selectedIds);
    expect(fixture.sendResults[0].body.report.recipients).toEqual(captured);
    expect(JSON.parse(durableReport().delivery_targets_json)).toEqual(captured);
    expect(durableReport().status).toBe("sent");
    qc.clear();
  });

  it("retains explicit preselection and sends only those actual captured IDs", async () => {
    const selected = [fixture.ledgerUser];
    newDraft(selected);
    const qc = await mountPicker();
    for (const row of fixture.wire) {
      expect(checkbox(row.userId).getAttribute("data-state")).toBe(selected.includes(row.userId) ? "checked" : "unchecked");
    }
    fireEvent.click(screen.getByTestId("button-confirm-send"));
    await waitFor(() => expect(fixture.sendResults.length).toBe(1));
    expect(fixture.sendResults[0].status, JSON.stringify(fixture.sendResults[0].body)).toBe(200);
    expect(fixture.requests.find((r) => r.method === "POST")!.body.recipients).toEqual(selected);
    expect(JSON.parse(durableReport().delivery_targets_json)).toEqual(selected); qc.clear();
  });

  it("real send rejects an injected nonmember and leaves the mounted draft unchanged", async () => {
    newDraft();
    const qc = await mountPicker(), before = durableReport();
    const invalidId = "u_c1b_not_a_recipient";
    const response = await request(fixture.signedApp).post(`/api/founder/reports2/${fixture.report}/send`)
      .set("Cookie", `cap_uid=${signSessionValue(founder)}`).send({ recipients: [fixture.ledgerUser, invalidId] });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ ok: false, error: "INVALID_RECIPIENTS", invalid: [invalidId] });
    expect(durableReport()).toEqual(before);
    expect(checkbox(fixture.ledgerUser).getAttribute("data-state")).toBe("checked"); qc.clear();
  });
});
