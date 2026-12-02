/**
 * Actual PartnerContacts and contact-detail registrar; real membership rows
 * and attribution joins feed the DOM. Malformed fixtures mutate captured HTTP
 * holdings, not a hand-invented successful numeric DTO.
 */
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import express from "express";
import request from "supertest";
import { getDb, rawDb } from "../../../../../server/db/connection";
import { registerPartnerWorkspaceV19Routes } from "../../../../../server/partnerWorkspaceV19Store";
import { partnerAttributionStore, partnerTeamStore } from "../../../../../server/partnerWorkspaceStore";
import { _registerSeedPartner } from "../../../../../server/adminContactsStoreShim";
import { listMembersForCompany, upsertCapTablePositionForTests } from "../../../../../server/membershipStore";
import { partnerClientCrmStore } from "../../../../../server/partnerClientCrmStore";
import PartnerContacts from "../PartnerContacts";

const fixture = vi.hoisted(() => ({
  partner: "ac_c1b_dom_partner", actor: "u_c1b_dom_partner", user: "u_c1b_contact_holder",
  contact: "contact_c1b_ownership_dom",
  companies: ["co_c1b_dom_ledger", "co_c1b_dom_default", "co_c1b_dom_positive"],
  app: null as any, wire: null as any, requests: [] as Array<{ method: string; url: string }>,
  mutate: null as null | ((row: any) => any),
  actorOverride: null as string | null,
}));
vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <main>{children}</main>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div>{title}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true, error: null, identity: { partnerId: fixture.partner, tier: "builder", subRole: "managing_partner", identity: { userId: fixture.actor } },
  }),
}));
vi.mock("../../../../../server/lib/userContext", async () => ({
  ...await vi.importActual<typeof import("../../../../../server/lib/userContext")>("../../../../../server/lib/userContext"),
  getUserContext: () => ({
    userId: fixture.actorOverride ?? fixture.actor, isAuthed: true, isAdmin: false,
    identity: { name: "Synthetic Partner", email: "partner@c1b.invalid" }, founder: { companies: [] },
  }),
}));
vi.mock("@/lib/queryClient", async () => ({
  ...await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient"),
  apiRequest: async (method: string, url: string) => {
    fixture.requests.push({ method, url });
    if (method !== "GET") throw new Error("Unexpected writer in C1B contact display test");
    const response = await request(fixture.app).get(url);
    if (response.status !== 200) throw new Error(`C1B GET ${response.status}`);
    let data = response.body;
    if (url === `/api/partner/me/crm/contacts/${fixture.contact}`) {
      fixture.wire = structuredClone(data);
      if (fixture.mutate) {
        data = { ...data, connections: { ...data.connections, capTableHoldings: data.connections.capTableHoldings.map(fixture.mutate) } };
      }
    }
    return { json: async () => data };
  },
}));

beforeAll(() => {
  expect(process.env.NODE_ENV).toBe("test");
  getDb();
  const db = rawDb(), now = "2026-09-23T00:00:00.000Z";
  for (const id of [fixture.user, fixture.actor]) {
    db.prepare("INSERT INTO users (id, tenant_id, email, name, role, is_demo) VALUES (?, 'tenant_platform', ?, 'Synthetic person', 'user', 0)")
      .run(id, `${id}@c1b.invalid`);
  }
  _registerSeedPartner({ id: fixture.partner, legalName: "C1B DOM Partner", displayName: "C1B DOM Partner", email: "partner@c1b.invalid", region: "US", regionCode: "US", tier: "builder", partnerType: "accelerator" });
  partnerTeamStore.add(fixture.partner, fixture.actor, "managing_partner", fixture.actor, { isSeed: true });
  for (const company of fixture.companies) {
    partnerAttributionStore.create(fixture.partner, company, fixture.actor, "admin_manual", null, { strict: true });
  }
  upsertCapTablePositionForTests(fixture.user, fixture.companies[1]);
  upsertCapTablePositionForTests(fixture.user, fixture.companies[2], { ownershipPct: 0.2 });
  db.prepare(`INSERT INTO captable_commits
    (id, tenant_id, seq, ts, invitation_id, round_id, company_id, investor_id, amount, currency, shares, state, prev_hash, hash)
    VALUES ('commit_c1b_contact_dom', ?, 920001, ?, 'inv_c1b_contact_dom', 'round_c1b_contact_dom', ?, ?, '1', 'USD', '1', 'committed', 'fixture', 'fixture')`)
    .run(`tenant_co_${fixture.companies[0]}`, now, fixture.companies[0], fixture.user);
  db.prepare(`INSERT INTO partner_crm_contacts (id, tenant_id, partner_id, email, name, first_name, last_name, created_at, updated_at)
    VALUES (?, 'tenant_platform', ?, ?, 'C1B Contact Person', 'C1B Contact', 'Person', ?, ?)`)
    .run(fixture.contact, fixture.partner, `${fixture.user}@c1b.invalid`, now, now);
  fixture.app = express();
  fixture.app.use(express.json());
  registerPartnerWorkspaceV19Routes(fixture.app);
});
beforeEach(() => {
  fixture.requests = []; fixture.wire = null; fixture.mutate = null;
  fixture.actorOverride = null; fixture.contact = "contact_c1b_ownership_dom";
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected external transport"); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function mountContact() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><PartnerContacts /></QueryClientProvider>);
  fireEvent.click(await screen.findByTestId(`contacts-row-${fixture.contact}`));
  await screen.findByTestId(`conn-cap-${fixture.companies[0]}`);
  await waitFor(() => expect(fixture.wire).not.toBeNull());
  return qc;
}
function ownershipCell(company: string) {
  const row = screen.getByTestId(`conn-cap-${company}`);
  return row.querySelectorAll("span")[1].textContent!;
}
function dbSnapshot() {
  return ["captable_commits", "partner_crm_contacts", "partner_attributions"]
    .map((table) => rawDb().prepare(`SELECT * FROM ${table} ORDER BY rowid`).all());
}

describe("C1B mounted partner cap-table connection display", () => {
  it("retains actual contact/company identity, raw metadata, counts and other connection groups", async () => {
    const before = dbSnapshot(), qc = await mountContact();
    const connections = fixture.wire.connections;
    expect(fixture.wire.contact.id).toBe(fixture.contact);
    expect(connections.resolvedUserId).toBe(fixture.user);
    expect(connections.capTableHoldings.map((h: any) => h.companyId)).toEqual(fixture.companies);
    for (const row of connections.capTableHoldings) {
      const source = listMembersForCompany(row.companyId).find((r) => r.userId === fixture.user)!;
      expect(row).toMatchObject({ ownershipPct: source.ownershipPct, ownershipPctKnown: source.ownershipPctKnown, ownershipBasis: source.ownershipBasis });
      expect(row.ownershipDisplay.percent).toBeNull();
      expect(row).not.toHaveProperty("ownershipUnit");
      expect(ownershipCell(row.companyId)).toMatch(/^Ownership (not on record|unavailable)$/);
      expect(ownershipCell(row.companyId)).not.toMatch(/[%\d]/);
    }
    expect(screen.getByTestId("contacts-connections").querySelectorAll('[data-testid^="conn-cap-"]').length)
      .toBe(connections.capTableHoldings.length);
    expect(screen.getByText("SPV LP memberships")).toBeTruthy();
    expect(screen.getByText("Portfolio")).toBeTruthy();
    expect(screen.getByTestId("conn-collective")).toBeTruthy();
    expect(connections.spvLpMemberships).toEqual([]); expect(connections.portfolio).toEqual([]);
    expect(connections.collectiveMembership).toBeNull(); expect(connections.client).toBeNull();
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(dbSnapshot()).toEqual(before); qc.clear();
  });

  const changes: Array<[string, (row: any) => any]> = [
    ["missing flag", ({ ownershipPctKnown: _removed, ...row }) => row],
    ["missing basis", ({ ownershipBasis: _removed, ...row }) => row],
    ["missing value", ({ ownershipPct: _removed, ...row }) => row],
    ["old wire", ({ ownershipPctKnown: _a, ownershipBasis: _b, ownershipDisplay: _c, ...row }) => row],
    ["string value", (row) => ({ ...row, ownershipPct: "0.2" })],
    ["null serialized nonfinite", (row) => ({ ...row, ownershipPct: null })],
    ["object value", (row) => ({ ...row, ownershipPct: {} })],
    ["malformed basis", (row) => ({ ...row, ownershipBasis: {} })],
    ["demo positive", (row) => ({ ...row, ownershipPct: 0.041, ownershipPctKnown: true, ownershipBasis: "demo seed (fraction of fully-diluted shares)", ownershipUnit: "fraction" })],
    ["demo zero", (row) => ({ ...row, ownershipPct: 0, ownershipPctKnown: true, ownershipBasis: "demo seed (fraction of fully-diluted shares)" })],
    ["forged measured claim", (row) => ({ ...row, ownershipPctKnown: true, ownershipBasis: "recorded", ownershipUnit: "percent", ownershipDisplay: { known: true, percent: 88 } })],
  ];
  it.each(changes)("refuses %s on captured wire without dropping the holding", async (_name, mutate) => {
    fixture.mutate = mutate;
    const before = dbSnapshot(), qc = await mountContact();
    for (const row of fixture.wire.connections.capTableHoldings) {
      expect(["Ownership not on record", "Ownership unavailable"]).toContain(ownershipCell(row.companyId));
      expect(ownershipCell(row.companyId)).not.toMatch(/[%\d]/);
    }
    expect(screen.getByTestId(`contacts-row-${fixture.contact}`)).toBeTruthy();
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(dbSnapshot()).toEqual(before); qc.clear();
  });
});

describe("C1B nonempty adjacent connection groups on captured real contact wire", () => {
  const otherPartner = "ac_c1b_dom_other_partner", otherActor = "u_c1b_dom_other_partner";
  const groupHolder = "u_c1b_dom_groups_holder";
  const otherCompany = "co_c1b_dom_other_attribution";
  const contactIds = ["contact_c1b_groups_a", "contact_c1b_groups_b"];
  const spvIds = ["spv_c1b_groups_a", "spv_c1b_groups_b"];
  const portfolioIds = ["portfolio_c1b_groups_a", "portfolio_c1b_groups_b"];
  beforeAll(() => {
    const db = rawDb(), now = "2026-09-23T00:00:00.000Z", companyId = fixture.companies[0];
    db.prepare("INSERT INTO users (id, tenant_id, email, name, role, is_demo) VALUES (?, 'tenant_platform', ?, 'Other synthetic partner', 'user', 0)")
      .run(otherActor, `${otherActor}@c1b.invalid`);
    // A distinct holder preserves the original contact fixture and respects
    // the real partner/email uniqueness index without bypassing deduplication.
    db.prepare("INSERT INTO users (id, tenant_id, email, name, role, is_demo) VALUES (?, 'tenant_platform', ?, 'Groups holder', 'user', 0)")
      .run(groupHolder, `${groupHolder}@c1b.invalid`);
    _registerSeedPartner({ id: otherPartner, legalName: "C1B Other DOM Partner", displayName: "C1B Other DOM Partner", email: `${otherActor}@c1b.invalid`, region: "US", regionCode: "US", tier: "builder", partnerType: "accelerator" });
    partnerTeamStore.add(otherPartner, otherActor, "managing_partner", otherActor, { isSeed: true });
    partnerAttributionStore.create(otherPartner, otherCompany, otherActor, "admin_manual", null, { strict: true });
    for (const company of [...fixture.companies, otherCompany]) {
      upsertCapTablePositionForTests(groupHolder, company);
    }
    for (const [index, partner] of [fixture.partner, otherPartner].entries()) {
      const actor = index === 0 ? fixture.actor : otherActor;
      db.prepare(`INSERT INTO spvs
        (id, tenant_id, partner_id, name, structure_type, status, terms, curr_hash, created_at, updated_at)
        VALUES (?, 'tenant_platform', ?, ?, 'spv', 'active', '{}', 'fixture', ?, ?)`)
        .run(spvIds[index], partner, index === 0 ? "Own legacy vehicle" : "Other legacy vehicle", now, now);
      db.prepare(`INSERT INTO spv_commitments
        (id, tenant_id, spv_id, lp_user_id, amount_minor, status, curr_hash, created_at, updated_at)
        VALUES (?, 'tenant_platform', ?, ?, 1, 'signed', 'fixture', ?, ?)`)
        .run(`commit_${spvIds[index]}`, spvIds[index], groupHolder, now, now);
      db.prepare(`INSERT INTO partner_portfolio_companies
        (id, tenant_id, partner_id, company_id, display_name, stage, curr_hash, created_at, updated_at)
        VALUES (?, 'tenant_platform', ?, ?, ?, 'seed', 'fixture', ?, ?)`)
        .run(portfolioIds[index], partner, companyId, index === 0 ? "Own portfolio company" : "Other portfolio company", now, now);
      db.prepare(`INSERT INTO partner_crm_contacts
        (id, tenant_id, partner_id, email, name, first_name, last_name, company_id, created_at, updated_at)
        VALUES (?, 'tenant_platform', ?, ?, ?, 'Groups', ?, ?, ?, ?)`)
        .run(contactIds[index], partner, `${groupHolder}@c1b.invalid`, `Groups ${index === 0 ? "Own" : "Other"}`, index === 0 ? "Own" : "Other", companyId, now, now);
      partnerClientCrmStore.setStage(partner, companyId, index === 0 ? "engaged" : "committed", actor);
      partnerClientCrmStore.addActivity(partner, companyId, { activityType: "note", body: `Private fixture activity ${partner}`, actorUserId: actor });
    }
    db.prepare(`INSERT INTO chapter_memberships
      (id, tenant_id, user_id, chapter_id, role, status, joined_at, created_at)
      VALUES ('cm_c1b_dom_groups', 'tenant_platform', ?, 'chapter_c1b_dom_groups', 'member', 'active', ?, ?)`)
      .run(groupHolder, now, now);
  });

  function adjacentSnapshot() {
    return ["spvs", "spv_commitments", "partner_portfolio_companies", "chapter_memberships", "partner_crm_contacts"]
      .map((table) => rawDb().prepare(`SELECT * FROM ${table} ORDER BY rowid`).all());
  }
  // Authentication remains the explicitly documented DOM session seam; the
  // separate signed-cookie chain fixture exercises real session resolution.
  it.each([0, 1])("keeps all nonempty groups and excludes the opposite partner for side %s", async (index) => {
    fixture.actorOverride = index === 0 ? fixture.actor : otherActor;
    fixture.contact = contactIds[index];
    const before = adjacentSnapshot();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    render(<QueryClientProvider client={qc}><PartnerContacts /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId(`contacts-row-${fixture.contact}`));
    const spvCell = await screen.findByTestId(`conn-spv-${spvIds[index]}`);
    await waitFor(() => expect(fixture.wire?.connections.client).toBeTruthy());
    const c = fixture.wire.connections;
    expect(c.spvLpMemberships.map((r: any) => r.spvId)).toEqual([spvIds[index]]);
    expect(c.portfolio.map((r: any) => r.id)).toEqual([portfolioIds[index]]);
    expect(c.resolvedUserId).toBe(groupHolder);
    expect(c.collectiveMembership).toMatchObject({ userId: groupHolder, chapterId: "chapter_c1b_dom_groups", role: "member", status: "active" });
    const partner = index === 0 ? fixture.partner : otherPartner;
    expect(c.client).toEqual({
      companyId: fixture.companies[0], stage: partnerClientCrmStore.getStage(partner, fixture.companies[0]),
      lastActivityAt: partnerClientCrmStore.listActivity(partner, fixture.companies[0])[0].occurredAt,
    });
    expect(spvCell.textContent).toContain(c.spvLpMemberships[0].spvName);
    expect(screen.queryByTestId(`conn-spv-${spvIds[1 - index]}`)).toBeNull();
    expect(screen.getByTestId(`conn-portfolio-${fixture.companies[0]}`).textContent).toContain(c.portfolio[0].displayName);
    expect(screen.getByTestId("contacts-connections").textContent).not.toContain(index === 0 ? "Other portfolio company" : "Own portfolio company");
    expect(screen.getByTestId("conn-collective").textContent).toContain("Member");
    expect(screen.getByTestId("conn-collective").textContent).toContain("Active");
    expect(screen.getByTestId("conn-client").textContent).toContain(index === 0 ? "Engaged" : "Committed");
    expect(c.capTableHoldings.map((h: any) => h.companyId)).toEqual(index === 0 ? fixture.companies : [otherCompany]);
    for (const row of c.capTableHoldings) expect(ownershipCell(row.companyId)).toMatch(/^Ownership (not on record|unavailable)$/);
    expect(screen.queryByTestId(`contacts-row-${contactIds[1 - index]}`)).toBeNull();
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(adjacentSnapshot()).toEqual(before); qc.clear();
  });

  it("malformed ownership cannot remove or rewrite any nonempty adjacent group", async () => {
    fixture.contact = contactIds[0];
    fixture.mutate = (row) => ({ ...row, ownershipPct: { forged: true }, ownershipDisplay: { known: true, percent: 50 } });
    const before = adjacentSnapshot(), qc = await mountContact();
    const c = fixture.wire.connections;
    expect(c.resolvedUserId).toBe(groupHolder);
    expect(c.spvLpMemberships.map((r: any) => r.spvId)).toEqual([spvIds[0]]);
    expect(c.portfolio.map((r: any) => r.id)).toEqual([portfolioIds[0]]);
    expect(screen.getByTestId(`conn-spv-${spvIds[0]}`)).toBeTruthy();
    expect(screen.getByTestId(`conn-portfolio-${fixture.companies[0]}`)).toBeTruthy();
    expect(screen.getByTestId("conn-collective").textContent).toContain("Active");
    expect(screen.getByTestId("conn-client").textContent).toContain("Engaged");
    for (const row of c.capTableHoldings) expect(ownershipCell(row.companyId)).toBe("Ownership unavailable");
    expect(fixture.requests.every((r) => r.method === "GET")).toBe(true);
    expect(adjacentSnapshot()).toEqual(before); qc.clear();
  });
});
