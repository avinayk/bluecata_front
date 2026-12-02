/**
 * MSPV Wave 2 · G5 · W2-09, W2-11 · the term header line, the Term, Administration
 * cycle and Handover sections, the vehicle activity feed and the two admin pages.
 *
 * Guidance is mocked so that every record's body is its own key; a sentence on
 * screen is therefore proof that it came from a guidance record.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TermHeaderLine from "../TermHeaderLine";
import TermSection from "../TermSection";
import AdministrationCycleSection, { parseOffsets } from "../AdministrationCycleSection";
import HandoverSection from "../HandoverSection";
import { OPERATIONS_SECTIONS } from "../operationsSections";
import VehicleActivityFeed, { feedUrl } from "../../../VehicleActivityFeed";
import PackReview from "../../../../pages/admin/PackReview";
import TaxIdentityResidue from "../../../../pages/admin/TaxIdentityResidue";

const calls = vi.hoisted(() => ({ list: [] as Array<{ method: string; url: string; body: unknown }>, routes: {} as Record<string, unknown>, fail: new Set<string>(), refuse: null as null | { path: string; code: string; guidanceKey: string; details?: unknown } }));

// The notice state records are read from the seed input itself, so a DOM assertion proves the real sentence.
const realNoticeBodies = vi.hoisted(() => {
  let cache: Record<string, string> | null = null;
  return async (): Promise<Record<string, string>> => {
    if (!cache) {
      const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
      const rows = JSON.parse(fs.readFileSync("scripts/guidance/seed_inputs/wave2/items/W2-09.json", "utf8")) as Array<{ key: string; body: string }>;
      cache = Object.fromEntries(rows.filter((r) => r.key.startsWith("term.admin_notice.state.")).map((r) => [r.key, r.body]));
    }
    return cache;
  };
});

vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      calls.list.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
        const real = await realNoticeBodies();
        const records = Object.fromEntries(keys.map((k) => [k, { body: real[k] ?? `[${k}]`, title: null, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      const path = url.split("?")[0];
      if (method === "POST" && calls.refuse && path.endsWith(calls.refuse.path)) {
        throw new actual.ApiError(409, "refused", calls.refuse.code, { error: calls.refuse.code, guidanceKey: calls.refuse.guidanceKey, details: calls.refuse.details });
      }
      if (calls.fail.has(`${method} ${path}`)) throw new actual.ApiError(503, "unavailable", "TERM_UNAVAILABLE", { error: "TERM_UNAVAILABLE" });
      const hit = calls.routes[`${method} ${path}`];
      if (hit === undefined) throw new Error(`unrouted ${method} ${path}`);
      return { json: async () => hit };
    },
  };
});

afterEach(() => { cleanup(); calls.list = []; calls.routes = {}; calls.fail.clear(); calls.refuse = null; });
const mount = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const term = (over: Record<string, unknown> = {}) => ({
  spvId: "s1", state: "extension_window", openEnded: false, notEntered: false, optionKey: "five_years", termStart: "2026-01-10", termEnd: "2031-01-10",
  originalTermEnd: "2031-01-10", extensionWindowOpensOn: "2030-07-14", extensionsAllowed: 2, extensionsExercised: 0, extensionMonths: 12, windDownStarted: false,
  guidanceKey: "term.extension_window", ...over,
});
const cycle = (over: Record<string, unknown> = {}) => ({
  cycle: 1, startsOn: "2026-01-10", endsOn: "2032-01-10", months: 72, offsets: [90, 60, 30], source: "template_at_first_closing",
  defaultPendingDeclaration: false, declarationCount: 0, decision: null, decisionRecordedOn: null, notices: [], noticeSchedule: [], ended: false, ...over,
});
const response = (t = term(), cycles: unknown[] = [cycle()], openItems: unknown[] = [], milestones: unknown[] = [], meta: Record<string, unknown> = {}) => ({
  ok: true, term: t, extension: { canExtend: true, reasonCode: null, reasonGuidanceKey: null }, administrationCycles: cycles, currentCycle: 1, nextCycle: null, openItems, milestones, ...meta,
});
const hasText = async (testId: string, text: string) => { await waitFor(() => expect(screen.getByTestId(testId).textContent).toContain(text)); };
const route = (r: unknown) => { calls.routes["GET /api/partner/me/spv/s1/term"] = r; };

describe("term header line", () => {
  it("shows the guidance sentence the server names with the stored end date", async () => {
    route(response());
    mount(<TermHeaderLine spvId="s1" />);
    await hasText("term-header-state", "[term.extension_window]");
    expect(screen.getByTestId("term-header-end").textContent).toBe("2031-01-10");
  });

  it("marks an administration cycle that rests on a backfilled default and shows nothing for an unmanaged vehicle", async () => {
    route(response(term({ state: "running", guidanceKey: "term.state.running" }), [cycle({ defaultPendingDeclaration: true })]));
    mount(<TermHeaderLine spvId="s1" />);
    await screen.findByTestId("term-header-default-pending");
    await hasText("term-header-default-pending", "[term.admin_term.backfill_default]");
    cleanup();
    calls.routes = {};
    mount(<TermHeaderLine spvId="s1" />);
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/term"))).toBe(true));
    expect(screen.queryByTestId("term-header-line")).toBeNull();
  });
});

describe("Term section", () => {
  it("records an extension through the route and shows a refusal as the record the server names", async () => {
    route(response());
    mount(<TermSection spvId="s1" canWrite={false} can={(c) => c === "term_extension"} />);
    fireEvent.change(await screen.findByTestId("term-extend-resolution"), { target: { value: "doc_1" } });
    fireEvent.change(screen.getByTestId("term-extend-reason"), { target: { value: "members agreed" } });
    calls.refuse = { path: "/term/extend", code: "TERM_EXTENSION_RESOLUTION_REQUIRED", guidanceKey: "term.refusal.term_extension_resolution_required" };
    fireEvent.click(screen.getByTestId("term-extend-submit"));
    await screen.findByTestId("term-refusal");
    await hasText("term-refusal", "[term.refusal.term_extension_resolution_required]");
    calls.refuse = null;
    calls.routes["POST /api/partner/me/spv/s1/term/extend"] = { ok: true };
    fireEvent.click(screen.getByTestId("term-extend-submit"));
    await waitFor(() => expect(calls.list.some((c) => c.method === "POST" && c.url.endsWith("/term/extend") && JSON.stringify(c.body) === JSON.stringify({ resolutionDocumentInstanceId: "doc_1", reason: "members agreed" }))).toBe(true));
  });

  it("hides sponsor controls from a viewer without the capability and lists the dates and open items", async () => {
    route(response(term(), [cycle()], [{ kind: "extension_decision_pending", label: "x", guidanceKey: "term.extension_window", dueAt: "2031-01-10" }], [{ id: "m1", seq: 1, kind: "term_start", cycle: 1, effectiveAt: "2026-01-10T00:00:00Z", reason: "first closing", actor: "u1", evidenceDocumentInstanceId: null }]));
    mount(<TermSection spvId="s1" canWrite={true} can={() => false} />);
    expect((await screen.findByTestId("term-end")).textContent).toBe("2031-01-10");
    expect(screen.queryByTestId("term-extend-form")).toBeNull();
    expect(screen.getByTestId("term-open-extension_decision_pending")).toBeTruthy();
    expect(screen.getByTestId("term-milestone-m1").textContent).toContain("term start");
  });

  it("offers the declaration form only for the other option with no end entered", async () => {
    route(response(term({ state: "running", optionKey: "other", notEntered: true, termEnd: null, guidanceKey: "term.not_entered" })));
    mount(<TermSection spvId="s1" canWrite={true} />);
    expect(await screen.findByTestId("term-declare-form")).toBeTruthy();
  });
});

describe("Administration cycle section", () => {
  it("records a decision and a declaration with the stored field names", async () => {
    route(response(term(), [cycle()], [{ kind: "administration_decision_pending", label: "x", guidanceKey: "term.admin_term.decision" }]));
    calls.routes["POST /api/partner/me/spv/s1/term/administration-decision"] = { ok: true };
    calls.routes["POST /api/partner/me/spv/s1/term/administration-declare"] = { ok: true };
    mount(<AdministrationCycleSection spvId="s1" canWrite={true} />);
    await screen.findByTestId("admin-decision-prompt");
    await hasText("admin-decision-prompt", "[term.admin_term.decision]");
    fireEvent.change(screen.getByTestId("admin-decision-select"), { target: { value: "handover" } });
    fireEvent.change(screen.getByTestId("admin-decision-reason"), { target: { value: "sponsor choice" } });
    fireEvent.click(screen.getByTestId("admin-decision-submit"));
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/administration-decision") && JSON.stringify(c.body) === JSON.stringify({ decision: "handover", reason: "sponsor choice" }))).toBe(true));
    fireEvent.change(screen.getByTestId("admin-declare-evidence"), { target: { value: "doc_9" } });
    fireEvent.change(screen.getByTestId("admin-declare-months"), { target: { value: "60" } });
    fireEvent.change(screen.getByTestId("admin-declare-offsets"), { target: { value: "90, 30" } });
    fireEvent.change(screen.getByTestId("admin-declare-reason"), { target: { value: "signed agreement" } });
    fireEvent.click(screen.getByTestId("admin-declare-submit"));
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/administration-declare") && JSON.stringify(c.body) === JSON.stringify({ evidenceDocumentInstanceId: "doc_9", months: 60, offsets: [90, 30], reason: "signed agreement" }))).toBe(true));
    await screen.findByTestId("admin-declared");
    await hasText("admin-declared", "[term.admin_term.declared]");
  });

  it("shows the default-pending sentence and no controls without the capability", async () => {
    route(response(term(), [cycle({ defaultPendingDeclaration: true, source: "administrative_default" })]));
    mount(<AdministrationCycleSection spvId="s1" canWrite={true} can={() => false} />);
    await screen.findByTestId("admin-default-pending");
    await hasText("admin-default-pending", "[term.admin_term.backfill_default]");
    expect(screen.queryByTestId("admin-declare-form")).toBeNull();
    expect(parseOffsets("90, 60,,30")).toEqual([90, 60, 30]);
  });
});

describe("Handover section", () => {
  const exportRow = { id: "e1", kind: "handover", bytesSha256: "abc123", snapshotAt: "2032-01-11T00:00:00Z", actor: "u1", manifest: { entries: [{ fileName: "a.pdf", sha256: "x" }], unavailable: [{ name: "Side letter 3", reason: "not executed" }] } };

  it("stays hidden before a handover decision, then builds and lists exports with unavailable items by name", async () => {
    route(response());
    calls.routes["GET /api/partner/me/spv/s1/exports"] = { exports: [] };
    mount(<HandoverSection spvId="s1" canWrite={true} />);
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/exports"))).toBe(true));
    expect(screen.queryByTestId("handover-section")).toBeNull();
    cleanup();
    route(response(term(), [cycle({ decision: "handover", decisionRecordedOn: "2031-12-01" })], [{ kind: "handover_export_missing", label: "x", guidanceKey: "term.handover_export_missing" }]));
    calls.routes["GET /api/partner/me/spv/s1/exports"] = { exports: [exportRow, { ...exportRow, id: "e2", kind: "minute_book" }] };
    calls.routes["POST /api/partner/me/spv/s1/handover/export"] = { exportId: "e3" };
    mount(<HandoverSection spvId="s1" canWrite={false} can={(c) => c === "exports"} />);
    await screen.findByTestId("handover-missing");
    await hasText("handover-missing", "[term.handover_export_missing]");
    expect(screen.getByTestId("handover-unavailable-e1").textContent).toContain("Side letter 3: not executed");
    expect(screen.queryByTestId("handover-export-e2")).toBeNull();
    expect(screen.getByTestId("handover-download-e1").getAttribute("href")).toBe("/api/partner/me/spv/s1/exports/e1/download");
    fireEvent.click(screen.getByTestId("handover-build"));
    await waitFor(() => expect(calls.list.some((c) => c.method === "POST" && c.url.endsWith("/handover/export"))).toBe(true));
  });

  it("gives an administrator without the exports capability no build button", async () => {
    route(response(term(), [cycle({ decision: "handover", decisionRecordedOn: "2031-12-01" })]));
    calls.routes["GET /api/partner/me/spv/s1/exports"] = { exports: [exportRow] };
    mount(<HandoverSection spvId="s1" canWrite={true} can={() => false} />);
    await screen.findByTestId("handover-section");
    expect(screen.queryByTestId("handover-build")).toBeNull();
    expect(screen.queryByTestId("handover-download-e1")).toBeNull();
  });
});

describe("Handover refusal for unapproved guidance", () => {
  it("names the missing record keys under a guidance sentence", async () => {
    route(response(term(), [cycle({ decision: "handover", decisionRecordedOn: "2031-12-01" })]));
    calls.routes["GET /api/partner/me/spv/s1/exports"] = { exports: [] };
    mount(<HandoverSection spvId="s1" canWrite={true} />);
    calls.refuse = { path: "/handover/export", code: "MINUTE_BOOK_GUIDANCE_REQUIRED", guidanceKey: "", details: { requiredGuidanceKeys: ["minute_book.what", "handover.export.tax_unavailable"], missingGuidanceKeys: ["handover.export.tax_unavailable"] } };
    fireEvent.click(await screen.findByTestId("handover-build"));
    await screen.findByTestId("handover-guidance-required");
    await hasText("handover-guidance-required", "[term.refusal.minute_book_guidance_required]");
    expect(screen.getByTestId("handover-missing-key-handover.export.tax_unavailable")).toBeTruthy();
    expect(screen.queryByTestId("handover-missing-key-minute_book.what")).toBeNull();
  });
});

describe("operations section mounts", () => {
  it("registers the three G5 sections", () => {
    expect(Object.keys(OPERATIONS_SECTIONS)).toEqual(expect.arrayContaining(["term", "administration_cycle", "handover"]));
  });
});

describe("vehicle activity feed", () => {
  const rows = [
    { id: "n1", kind: "term.extension_window", guidanceKey: "term.extension_window", payload: {}, text: "The extension window is open.", read: false, createdAt: "2030-07-14T00:00:00Z" },
    { id: "n2", kind: "x", guidanceKey: "x.unapproved", payload: {}, text: null, read: true, createdAt: "2030-07-15T00:00:00Z" },
  ];

  it("builds the route for each audience and sends the entity selection", () => {
    expect(feedUrl({ audience: "partner", spvId: "s1" })).toBe("/api/partner/me/spv/s1/notifications");
    expect(feedUrl({ audience: "investor", spvId: "s1", entityId: "ent_a", limit: 5 })).toBe("/api/investor/me/spv/s1/notifications?limit=5&entityId=ent_a");
    expect(feedUrl({ audience: "investor", spvId: "s1", entityId: null })).toBe("/api/investor/me/spv/s1/notifications");
    expect(feedUrl({ audience: "founder", companyId: "c1" })).toBe("/api/founder/me/companies/c1/notifications");
    expect(feedUrl({ audience: "founder" })).toBeNull();
  });

  it("shows approved text, the unavailable text for an unapproved record, and marks a row read", async () => {
    calls.routes["GET /api/partner/me/spv/s1/notifications"] = { ok: true, notifications: rows };
    calls.routes["POST /api/me/vehicle-notifications/n1/read"] = { ok: true };
    mount(<VehicleActivityFeed audience="partner" spvId="s1" />);
    expect((await screen.findByTestId("vehicle-activity-n1")).textContent).toContain("The extension window is open.");
    expect(screen.getByTestId("vehicle-activity-n2").textContent).not.toContain("x.unapproved");
    expect(screen.queryByTestId("vehicle-activity-read-n2")).toBeNull();
    fireEvent.click(screen.getByTestId("vehicle-activity-read-n1"));
    await waitFor(() => expect(calls.list.some((c) => c.method === "POST" && c.url === "/api/me/vehicle-notifications/n1/read")).toBe(true));
  });
});

describe("responses without the expected keys", () => {
  it("shows the unavailable state, not an empty list, for an empty object, and keeps a valid empty list distinct", async () => {
    calls.routes["GET /api/partner/me/spv/s1/notifications"] = {};
    calls.routes["GET /api/partner/me/spv/s1/term"] = {};
    mount(<><VehicleActivityFeed audience="partner" spvId="s1" /><TermHeaderLine spvId="s1" /></>);
    await screen.findByTestId("vehicle-activity-unavailable");
    expect(screen.queryByTestId("vehicle-activity-list")).toBeNull();
    expect(screen.queryByTestId("term-header-line")).toBeNull();
    cleanup();
    calls.routes["GET /api/partner/me/spv/s1/notifications"] = { ok: true, notifications: [] };
    mount(<VehicleActivityFeed audience="partner" spvId="s1" />);
    await screen.findByTestId("vehicle-activity-list");
    expect(screen.queryByTestId("vehicle-activity-unavailable")).toBeNull();
  });
});

describe("admin pages", () => {
  it("lists every draft pack with its status and names the forms not seeded", async () => {
    calls.routes["GET /api/admin/jurisdiction-packs/review"] = {
      ok: true,
      review: {
        manifestPresent: true, packCount: 1, notSeededJurisdictions: [{ jurisdiction: "Estonia", typicalForms: "OU" }],
        rows: [{ jurisdictionCode: "canadian_lp", appendixLabel: "Canada", headline: "h", regulator: "r", counselGaps: "g", notSeededForms: ["Odd form"], packs: [{ id: "p1", legalForm: "Limited partnership", version: 1, status: "draft", counselReference: null, componentCounts: { ruleSet: 1, attestationTypes: 1, documentTemplates: 0, filingRules: 1, taxPackage: 0, distributionSequence: 0 }, missing: ["tax_package"] }] }],
      },
    };
    mount(<PackReview />);
    expect((await screen.findByTestId("pack-review-pack-p1")).textContent).toContain("draft");
    expect(screen.getByTestId("pack-review-not-seeded-canadian_lp").textContent).toContain("Odd form");
    expect(screen.getByTestId("pack-review-not-seeded-jurisdictions").textContent).toContain("Estonia");
    await hasText("pack-review-draft-note", "[packs.review.draft_not_approval]");
  });

  it("resolves a residue row with an outcome, reason and evidence", async () => {
    calls.routes["GET /api/admin/tax-identity/residue"] = { ok: true, open: [{ id: "inv1", residueClass: "numeric", deletedAt: null, last4: "6789" }], resolved: [] };
    calls.routes["POST /api/admin/tax-identity/residue/inv1/resolve"] = { ok: true };
    mount(<TaxIdentityResidue />);
    expect((await screen.findByTestId("residue-row-inv1")).textContent).toContain("6789");
    fireEvent.change(screen.getByTestId("residue-outcome-inv1"), { target: { value: "reentry_requested" } });
    fireEvent.change(screen.getByTestId("residue-reason-inv1"), { target: { value: "asked the investor" } });
    fireEvent.change(screen.getByTestId("residue-evidence-inv1"), { target: { value: "ticket 7" } });
    fireEvent.click(screen.getByTestId("residue-resolve-inv1"));
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/inv1/resolve") && JSON.stringify(c.body) === JSON.stringify({ outcome: "reentry_requested", reason: "asked the investor", evidenceReference: "ticket 7" }))).toBe(true));
  });
});

describe("fix round 1 (C-04, C-05, C-06, C-07)", () => {
  it("C-04: with an early renewal the decision and declaration forms target the cycle the server acts on", async () => {
    route(response(term(), [cycle(), cycle({ cycle: 2, startsOn: "2032-01-10", endsOn: "2038-01-10", source: "renewal" })], [], [], { currentCycle: 1, nextCycle: 2 }));
    mount(<AdministrationCycleSection spvId="s1" canWrite={true} />);
    const form = await screen.findByTestId("admin-decision-form");
    expect(form.textContent).toContain("Decision for cycle 1");
    expect(screen.getByTestId("admin-declare-form")).toBeTruthy();
    await hasText("admin-cycle-next-2", "[term.admin_term.next_cycle]");
    expect(screen.queryByTestId("admin-cycle-next-1")).toBeNull();
  });

  it("C-05: labels each notice by its stored state, with the real record sentence, and a send time only for a sent notice", async () => {
    const bodies = await realNoticeBodies();
    const noticeSchedule = [
      { offsetDays: 90, dueOn: "2031-10-12", state: "superseded", sentAt: null },
      { offsetDays: 60, dueOn: "2031-11-11", state: "sent", sentAt: "2031-11-12T08:30:00.000Z" },
      { offsetDays: 30, dueOn: "2031-12-11", state: "held", sentAt: null },
      { offsetDays: 20, dueOn: "2031-12-21", state: "due_unsent", sentAt: null },
      { offsetDays: 15, dueOn: "2031-12-26", state: "scheduled", sentAt: null },
    ];
    route(response(term(), [cycle({ noticeSchedule })]));
    mount(<AdministrationCycleSection spvId="s1" canWrite={true} />);
    await screen.findByTestId("admin-cycle-notices-1");
    await hasText("admin-notice-1-90", bodies["term.admin_notice.state.superseded"]);
    await hasText("admin-notice-1-60", bodies["term.admin_notice.state.sent"]);
    expect(screen.getByTestId("admin-notice-1-60").textContent).toContain("2031-11-12");
    await hasText("admin-notice-1-30", bodies["term.admin_notice.state.held"]);
    expect(screen.getByTestId("admin-notice-1-30").textContent).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(screen.getByTestId("admin-notice-1-90").textContent).not.toContain("Sent on");
    await hasText("admin-notice-1-15", bodies["term.admin_notice.state.scheduled"]);
    // A notice whose due date has passed with nothing recorded is never called not yet due.
    await hasText("admin-notice-1-20", bodies["term.admin_notice.state.due_unsent"]);
    expect(screen.getByTestId("admin-notice-1-20").textContent).toContain("no send is recorded");
    expect(screen.getByTestId("admin-notice-1-20").textContent).not.toContain("not yet due");
  });

  it("C-07: the extension control follows the server's canExtend, before the window, and shows the reason when it cannot", async () => {
    route(response(term({ state: "running", guidanceKey: "term.state.running", extensionWindowOpensOn: "2030-07-14" })));
    mount(<TermSection spvId="s1" canWrite={true} />);
    expect(await screen.findByTestId("term-extend-form")).toBeTruthy();
    cleanup();
    route(response(term({ state: "running", guidanceKey: "term.state.running" }), [cycle()], [], [], { extension: { canExtend: false, reasonCode: "TERM_EXTENSION_LIMIT", reasonGuidanceKey: "term.refusal.term_extension_limit" } }));
    mount(<TermSection spvId="s1" canWrite={true} />);
    await screen.findByTestId("term-section");
    await hasText("term-extend-unavailable", "[term.refusal.term_extension_limit]");
    expect(screen.queryByTestId("term-extend-form")).toBeNull();
  });

  describe("C-06: a failed read shows the unavailable sentence and a retry control", () => {
    const failing = (url: string) => { calls.fail.add(`GET ${url}`); };
    const expectUnavailableThenRetry = async (testId: string, url: string, recovered: unknown, recoveredTestId: string) => {
      await screen.findByTestId(testId);
      await waitFor(() => expect(screen.getByTestId("managed-error")).toBeTruthy());
      expect(screen.getByTestId("managed-error").textContent).toContain("[managed_error.");
      calls.fail.delete(`GET ${url}`);
      calls.routes[`GET ${url}`] = recovered;
      fireEvent.click(screen.getByTestId("read-retry"));
      await screen.findByTestId(recoveredTestId);
      expect(screen.queryByTestId(testId)).toBeNull();
    };

    it("Term section", async () => {
      failing("/api/partner/me/spv/s1/term");
      mount(<TermSection spvId="s1" canWrite={true} />);
      await expectUnavailableThenRetry("term-unavailable", "/api/partner/me/spv/s1/term", response(), "term-state");
    });

    it("Administration cycle section", async () => {
      failing("/api/partner/me/spv/s1/term");
      mount(<AdministrationCycleSection spvId="s1" canWrite={true} />);
      await expectUnavailableThenRetry("administration-cycle-unavailable", "/api/partner/me/spv/s1/term", response(), "admin-cycles");
    });

    it("vehicle activity feed", async () => {
      failing("/api/partner/me/spv/s1/notifications");
      mount(<VehicleActivityFeed audience="partner" spvId="s1" />);
      await expectUnavailableThenRetry("vehicle-activity-unavailable", "/api/partner/me/spv/s1/notifications", { ok: true, notifications: [] }, "vehicle-activity-list");
    });

    it("pack review page", async () => {
      failing("/api/admin/jurisdiction-packs/review");
      mount(<PackReview />);
      await expectUnavailableThenRetry("pack-review-unavailable", "/api/admin/jurisdiction-packs/review", { ok: true, review: { manifestPresent: true, packCount: 0, notSeededJurisdictions: [], rows: [] } }, "pack-review-count");
    });

    describe("a malformed 200 body is unavailable, not data, and a retry recovers", () => {
      const without = (o: Record<string, unknown>, key: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
      const expectMalformedThenRetry = async (ui: React.ReactElement, testId: string, url: string, malformed: unknown, recovered: unknown, recoveredTestId: string) => {
        calls.routes[`GET ${url}`] = malformed;
        mount(ui);
        await screen.findByTestId(testId);
        expect(screen.queryByTestId(recoveredTestId)).toBeNull();
        calls.routes[`GET ${url}`] = recovered;
        fireEvent.click(screen.getByTestId("read-retry"));
        await screen.findByTestId(recoveredTestId);
        expect(screen.queryByTestId(testId)).toBeNull();
        cleanup();
      };
      const TERM = "/api/partner/me/spv/s1/term";

      it("Term section: an empty object, and a term without its cycles", async () => {
        await expectMalformedThenRetry(<TermSection spvId="s1" canWrite={true} />, "term-unavailable", TERM, {}, response(), "term-state");
        await expectMalformedThenRetry(<TermSection spvId="s1" canWrite={true} />, "term-unavailable", TERM, without(response(), "administrationCycles"), response(), "term-state");
      });

      it("Administration cycle section: a missing or unknown current cycle is not guessed", async () => {
        await expectMalformedThenRetry(<AdministrationCycleSection spvId="s1" canWrite={true} />, "administration-cycle-unavailable", TERM, without(response(), "currentCycle"), response(), "admin-cycles");
        await expectMalformedThenRetry(<AdministrationCycleSection spvId="s1" canWrite={true} />, "administration-cycle-unavailable", TERM, response(term(), [cycle()], [], [], { currentCycle: 7 }), response(), "admin-cycles");
      });

      it("vehicle activity feed: an empty object and a row without an id", async () => {
        const URL = "/api/partner/me/spv/s1/notifications";
        await expectMalformedThenRetry(<VehicleActivityFeed audience="partner" spvId="s1" />, "vehicle-activity-unavailable", URL, {}, { ok: true, notifications: [] }, "vehicle-activity-list");
        await expectMalformedThenRetry(<VehicleActivityFeed audience="partner" spvId="s1" />, "vehicle-activity-unavailable", URL, { ok: true, notifications: [{ kind: "x" }] }, { ok: true, notifications: [] }, "vehicle-activity-list");
      });

      it("pack review page: an empty object", async () => {
        await expectMalformedThenRetry(<PackReview />, "pack-review-unavailable", "/api/admin/jurisdiction-packs/review", {}, { ok: true, review: { manifestPresent: true, packCount: 0, notSeededJurisdictions: [], rows: [] } }, "pack-review-count");
      });

      it("tax identity residue page: an empty object does not reach the row list", async () => {
        await expectMalformedThenRetry(<TaxIdentityResidue />, "residue-unavailable", "/api/admin/tax-identity/residue", {}, { ok: true, open: [], resolved: [] }, "residue-open");
      });
    });

    describe("a malformed member inside a list is unavailable, not a render error, and a retry recovers (round 3)", () => {
      const expectMalformedThenRetry = async (ui: React.ReactElement, testId: string, url: string, malformed: unknown, recovered: unknown, recoveredTestId: string) => {
        calls.routes[`GET ${url}`] = malformed;
        mount(ui);
        await screen.findByTestId(testId);
        expect(screen.queryByTestId(recoveredTestId)).toBeNull();
        calls.routes[`GET ${url}`] = recovered;
        fireEvent.click(screen.getByTestId("read-retry"));
        await screen.findByTestId(recoveredTestId);
        expect(screen.queryByTestId(testId)).toBeNull();
        cleanup();
      };
      const TERM = "/api/partner/me/spv/s1/term";
      const goodRow = { offsetDays: 90, dueOn: "2031-10-12", state: "scheduled", sentAt: null };
      const goodMilestone = { id: "m1", seq: 1, kind: "term_started", cycle: 1, effectiveAt: "2026-01-10T00:00:00.000Z", reason: "First closing", actor: "system", evidenceDocumentInstanceId: null };
      const goodTerm = response(term(), [cycle({ noticeSchedule: [goodRow] })], [], [goodMilestone]);

      it("noticeSchedule rows: a null row, a row without a date, and an unknown state", async () => {
        for (const bad of [null, { offsetDays: 90, state: "scheduled", sentAt: null }, { ...goodRow, state: "nonsense" }, { ...goodRow, sentAt: 5 }]) {
          await expectMalformedThenRetry(<AdministrationCycleSection spvId="s1" canWrite={true} />, "administration-cycle-unavailable", TERM, response(term(), [cycle({ noticeSchedule: [bad] })]), goodTerm, "admin-notice-1-90");
        }
        await expectMalformedThenRetry(<TermSection spvId="s1" canWrite={true} />, "term-unavailable", TERM, response(term(), [cycle({ noticeSchedule: [null] })]), goodTerm, "term-state");
      });

      it("milestones and open items: an empty object row, a row whose reason is not text, and an open item without its key", async () => {
        for (const bad of [{}, { ...goodMilestone, reason: { text: "x" } }, { ...goodMilestone, effectiveAt: 20260110 }]) {
          await expectMalformedThenRetry(<TermSection spvId="s1" canWrite={true} />, "term-unavailable", TERM, response(term(), [cycle()], [], [bad]), goodTerm, "term-milestone-m1");
        }
        await expectMalformedThenRetry(<TermSection spvId="s1" canWrite={true} />, "term-unavailable", TERM, response(term(), [cycle()], [{ kind: "x" }]), goodTerm, "term-state");
        await expectMalformedThenRetry(<TermSection spvId="s1" canWrite={true} />, "term-unavailable", TERM, response(term({ extensionsAllowed: "2" })), goodTerm, "term-state");
        await expectMalformedThenRetry(<AdministrationCycleSection spvId="s1" canWrite={true} />, "administration-cycle-unavailable", TERM, response(term(), [cycle({ months: "72" })]), goodTerm, "admin-cycles");
      });

      it("pack review: a null jurisdiction entry, an entry without its forms, and a pack whose counts or text are wrong", async () => {
        const URL = "/api/admin/jurisdiction-packs/review";
        const pack = { id: "p1", legalForm: "LLC", version: 1, status: "draft", counselReference: null, componentCounts: { ruleSet: 1, attestationTypes: 2, documentTemplates: 3, filingRules: 4, taxPackage: 1, distributionSequence: 1 }, missing: [] };
        const row = { jurisdictionCode: "XX", appendixLabel: "Label", headline: "Head", regulator: "Reg", counselGaps: "Gaps", notSeededForms: [], packs: [pack] };
        const review = (over: Record<string, unknown> = {}) => ({ ok: true, review: { manifestPresent: true, packCount: 1, notSeededJurisdictions: [{ jurisdiction: "YY", typicalForms: "Form" }], rows: [row], ...over } });
        const bads = [
          review({ notSeededJurisdictions: [null] }),
          review({ notSeededJurisdictions: [{ jurisdiction: "YY" }] }),
          review({ rows: [{ ...row, packs: [{ ...pack, componentCounts: { ...pack.componentCounts, ruleSet: "1" } }] }] }),
          review({ rows: [{ ...row, headline: { text: "x" } }] }),
          review({ rows: [{ ...row, packs: [{ ...pack, missing: [1] }] }] }),
          review({ packCount: "1" }),
        ];
        for (const bad of bads) await expectMalformedThenRetry(<PackReview />, "pack-review-unavailable", URL, bad, review(), "pack-review-pack-p1");
      });

      it("tax identity residue: a resolved reason that is an object, an unknown outcome, and an open row with a wrong last four", async () => {
        const URL = "/api/admin/tax-identity/residue";
        const open = { id: "inv1", residueClass: "stored_tin", deletedAt: null, last4: "1234" };
        const resolved = { id: "inv2", residueClass: "stored_tin", deletedAt: null, last4: null, outcome: "retained_reviewed", reason: "Checked", evidenceReference: "ref", resolvedBy: "admin", resolvedAt: "2026-02-01T00:00:00.000Z" };
        const good = { ok: true, open: [open], resolved: [resolved] };
        for (const bad of [
          { ok: true, open: [], resolved: [{ ...resolved, reason: { text: "x" } }] },
          { ok: true, open: [], resolved: [{ ...resolved, outcome: "nonsense" }] },
          { ok: true, open: [], resolved: [{ ...resolved, evidenceReference: null }] },
          { ok: true, open: [{ ...open, last4: 1234 }], resolved: [] },
          { ok: true, open: [null], resolved: [] },
        ]) await expectMalformedThenRetry(<TaxIdentityResidue />, "residue-unavailable", URL, bad, good, "residue-resolved-inv2");
      });
    });

    it("tax identity residue page", async () => {
      failing("/api/admin/tax-identity/residue");
      mount(<TaxIdentityResidue />);
      await expectUnavailableThenRetry("residue-unavailable", "/api/admin/tax-identity/residue", { ok: true, open: [], resolved: [] }, "residue-open");
    });
  });
});
