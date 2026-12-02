// @vitest-environment jsdom
/**
 * Group B (R-C-6, R-C-10, R-C-11) — the administrator surfaces for the partner seat:
 *   applications dialog: partner seat and active-company count, approve refusals SEAT_RELEASED and
 *                        PARTNER_NO_ACTIVE_COMPANIES explained by their guidance sentences
 *   members page:        billing column, seat state, Allow renewal dialog (reason rule, request, NO_RELEASED_SEAT)
 *   partner record:      test-partner control and administrator seat release (reason rule, requests, refusals)
 * Only the network boundary is stubbed; the real pages are mounted.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

type Reply = { status: number; body: unknown };
type Handler = (method: string, url: string, body?: unknown) => Reply;
let handler: Handler;
const requests: Array<{ method: string; url: string; body?: unknown }> = [];

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      requests.push({ method, url, body });
      const r = handler(method, url, body);
      if (r.status >= 400) {
        const payload = r.body as { error?: string; message?: string };
        throw new actual.ApiError(r.status, payload?.message ?? "request failed", payload?.error ?? null, payload);
      }
      return { ok: true, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) } as unknown as Response;
    },
  };
});

import { queryClient as appQueryClient } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CollectiveApplications from "../CollectiveApplications";
import CollectiveMembers, { periodEndDate } from "../CollectiveMembers";
import AdminPartnerDetail from "../PartnerDetail";

const seed = (key: string) => COLLECTIVE_WAVE_C_SEED[key];
const body = (key: string) => seed(key).body;
const title = (key: string) => seed(key).title ?? seed(key).body;
const send = (writes: Record<string, (method: string, body?: unknown) => Reply> = {}, reads: Record<string, unknown> = {}): Handler =>
  (method, url, payload) => {
    const path = url.split("?")[0];
    if (writes[path]) return writes[path](method, payload);
    if (path in reads) return { status: 200, body: reads[path] };
    if (path === "/api/guidance") return { status: 200, body: { ok: true, records: {} } };
    /* the partner page's neighbouring reads fail cleanly, as the page's own suites stub them */
    if (path.startsWith("/api/admin/partners/") && method === "GET") return { status: 404, body: { ok: false, error: "unexpected_route_in_fixture" } };
    return { status: 200, body: {} };
  };

beforeEach(() => { toastSpy.mockReset(); requests.length = 0; appQueryClient.clear(); });
afterEach(() => cleanup());

function mountIn(node: React.ReactNode, path = "/") {
  const { hook } = memoryLocation({ path, static: true });
  return render(<QueryClientProvider client={appQueryClient}><RoleProvider><TooltipProvider><Router hook={hook}>{node}</Router></TooltipProvider></RoleProvider></QueryClientProvider>);
}

/* ───────────────────────── applications dialog (R-C-6) ───────────────────────── */
const APP = (extra: Record<string, unknown>) => ({
  id: "app_seat_1", path: "investor_membership", userId: "u_seat1", status: "submitted", submittedAt: "2026-11-10T12:00:00Z",
  applicantDisplayName: "Priya Investor", applicantEmail: "priya@example.test", memberCategory: "individual",
  memberCategoryLabel: "Individual investor", documents: [], accreditation: null, applicationFee: null, approval: null, membershipPayment: null, ...extra,
});
const appsRead = (row: Record<string, unknown>) => ({ "/api/admin/collective/applications": { items: [row], count: 1 } });

describe("applications dialog and the partner seat", () => {
  it("names the partner and its active company count", async () => {
    handler = send({}, appsRead(APP({ partnerSeat: { partnerLabel: "Northwind Partners", activeCompanyCount: 3 } })));
    mountIn(<CollectiveApplications />);
    fireEvent.click(await screen.findByTestId("row-app_seat_1"));
    expect((await screen.findByTestId("text-partner-seat")).textContent).toBe("Partner seat: Northwind Partners");
    expect(screen.getByTestId("text-partner-active-companies").textContent).toBe("Active companies managed by the partner: 3");
    expect(screen.queryByTestId("text-partner-no-active-companies")).toBeNull();
  });
  it("warns, with the approval sentence, when the partner manages no active company", async () => {
    handler = send({}, appsRead(APP({ partnerSeat: { partnerLabel: "Northwind Partners", activeCompanyCount: 0 } })));
    mountIn(<CollectiveApplications />);
    fireEvent.click(await screen.findByTestId("row-app_seat_1"));
    expect((await screen.findByTestId("text-partner-no-active-companies")).textContent).toBe(body("collective.seat.partner_no_active_companies_approval"));
    expect(screen.getByTestId("text-partner-active-companies").textContent).toBe("Active companies managed by the partner: 0");
  });
  it("shows nothing about a seat for an application without one", async () => {
    handler = send({}, appsRead(APP({ partnerSeat: null })));
    mountIn(<CollectiveApplications />);
    fireEvent.click(await screen.findByTestId("row-app_seat_1"));
    await screen.findByTestId("detail-panel");
    expect(screen.queryByTestId("section-partner-seat")).toBeNull();
  });
  it.each([
    ["SEAT_RELEASED", "collective.admin.seat_released"],
    ["PARTNER_NO_ACTIVE_COMPANIES", "collective.seat.partner_no_active_companies_approval"],
  ])("explains the approve refusal %s with its guidance sentence", async (code, key) => {
    handler = send({
      "/api/admin/collective/applications/app_seat_1/approve": () => ({ status: 409, body: { ok: false, error: code, message: "server wording" } }),
    }, appsRead(APP({ partnerSeat: { partnerLabel: "Northwind Partners", activeCompanyCount: 2 } })));
    mountIn(<CollectiveApplications />);
    fireEvent.click(await screen.findByTestId("row-app_seat_1"));
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.variant).toBe("destructive");
    expect(t.title).toBe(title(key));
    expect(t.description).toBe(body(key));
    expect(JSON.stringify(t)).not.toContain(code);
  });
});

/* ───────────────────────── members page (R-C-10) ───────────────────────── */
const MEMBER = (id: string, extra: Record<string, unknown> = {}) => ({
  userId: id, userName: `Member ${id}`, userEmail: `${id}@example.test`, status: "active", tier: "standard",
  activatedAt: "2026-10-01T00:00:00.000Z", activatedBy: "u_admin", deactivatedAt: null, deactivatedBy: null, chapterId: "ch_main", ...extra,
});
const PERIOD_END = Date.UTC(2027, 2, 15, 12) / 1000;
const membersRead = (items: unknown[]) => ({ "/api/admin/collective/members": { items, count: items.length } });

describe("periodEndDate", () => {
  it("reads seconds, milliseconds and ISO text, and never invents a date", () => {
    const sec = periodEndDate(PERIOD_END);
    expect(sec).toBeTruthy();
    expect(periodEndDate(PERIOD_END * 1000)).toBe(sec);
    expect(periodEndDate(new Date(PERIOD_END * 1000).toISOString())).toBe(sec);
    expect(periodEndDate(String(PERIOD_END))).toBe(sec);
    for (const none of [null, undefined, "", 0, "not a date"]) expect(periodEndDate(none as never)).toBeNull();
  });
});

describe("members page", () => {
  it("shows the period end and the ends-at-period-end badge, and a dash for a row without billing", async () => {
    handler = send({}, membersRead([
      MEMBER("u_bill", { billing: { status: "active", currentPeriodEnd: PERIOD_END, cancelAtPeriodEnd: true } }),
      MEMBER("u_nobill", { billing: null, seat: null }),
    ]));
    mountIn(<CollectiveMembers />);
    expect((await screen.findByTestId("th-billing")).textContent).toBe(title("collective.admin.members.period_end"));
    expect(screen.getByTestId("th-seat").textContent).toBe(title("collective.admin.members.seat_state"));
    expect((await screen.findByTestId("member-period-end-u_bill")).textContent).toBe(periodEndDate(PERIOD_END));
    expect(screen.getByTestId("member-ends-at-period-end-u_bill").textContent).toBe(title("collective.admin.members.ends_at_period_end"));
    expect(screen.queryByTestId("member-period-end-u_nobill")).toBeNull();
    expect(screen.getByTestId("member-billing-u_nobill").textContent).toBe("—");
    expect(screen.queryByTestId("member-ends-at-period-end-u_nobill")).toBeNull();
  });
  it("shows a held seat with its partner, and a released seat with its state and the renewed-after-release note", async () => {
    handler = send({}, membersRead([
      MEMBER("u_held", { seat: { state: "held", partnerLabel: "Northwind Partners", renewedAfterRelease: false, renewalAllowed: false } }),
      MEMBER("u_rel", { seat: { state: "released", partnerLabel: "Harbour Capital", renewedAfterRelease: true, renewalAllowed: true } }),
    ]));
    mountIn(<CollectiveMembers />);
    expect((await screen.findByTestId("member-seat-partner-u_held")).textContent).toBe("Partner seat: Northwind Partners");
    expect(screen.queryByTestId("member-seat-released-u_held")).toBeNull();
    expect(screen.getByTestId("member-seat-released-u_rel").textContent).toBe(title("collective.admin.seat_released"));
    expect(screen.getByTestId("member-renewed-after-release-u_rel").textContent).toBe(title("collective.admin.members.renewed_after_release"));
    expect(screen.queryByTestId("button-allow-renewal-u_held")).toBeNull();
    expect(screen.queryByTestId("button-allow-renewal-u_rel")).toBeNull(); // renewal already allowed
  });
  it("offers Allow renewal only for a released seat, requires a reason, and posts it with the chapter", async () => {
    handler = send({
      "/api/admin/collective/members/u_rel/allow-renewal": () => ({ status: 200, body: { ok: true } }),
    }, membersRead([
      MEMBER("u_rel", { seat: { state: "released", partnerLabel: "Harbour Capital", renewedAfterRelease: false, renewalAllowed: false } }),
      MEMBER("u_plain", { seat: null }),
    ]));
    mountIn(<CollectiveMembers />);
    expect(screen.queryByTestId("button-allow-renewal-u_plain")).toBeNull();
    fireEvent.click(await screen.findByTestId("button-allow-renewal-u_rel"));
    const confirm = (await screen.findByTestId("button-allow-renewal-confirm")) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-allow-renewal-reason"), { target: { value: "ab" } });
    expect(screen.getByTestId("text-allow-renewal-reason-problem").textContent).toBe(body("collective.admin.reason_required"));
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-allow-renewal-reason"), { target: { value: "x".repeat(501) } });
    expect(screen.getByTestId("text-allow-renewal-reason-problem").textContent).toBe(body("collective.admin.reason_too_long"));
    fireEvent.change(screen.getByTestId("input-allow-renewal-reason"), { target: { value: "  Agreed with the partner.  " } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(requests.some((r) => r.method === "POST" && r.url === "/api/admin/collective/members/u_rel/allow-renewal")).toBe(true));
    expect(requests.find((r) => r.url.endsWith("/allow-renewal"))!.body).toEqual({ chapterId: "ch_main", reason: "Agreed with the partner." });
    await waitFor(() => expect(screen.queryByTestId("dialog-allow-renewal")).toBeNull());
  });
  it("says there is no released seat when the server refuses with NO_RELEASED_SEAT, in the guidance sentence", async () => {
    handler = send({
      "/api/admin/collective/members/u_rel/allow-renewal": () => ({ status: 409, body: { ok: false, error: "NO_RELEASED_SEAT", message: "server wording" } }),
    }, membersRead([MEMBER("u_rel", { seat: { state: "released", partnerLabel: "Harbour Capital", renewedAfterRelease: false, renewalAllowed: false } })]));
    mountIn(<CollectiveMembers />);
    fireEvent.click(await screen.findByTestId("button-allow-renewal-u_rel"));
    fireEvent.change(await screen.findByTestId("input-allow-renewal-reason"), { target: { value: "Agreed with the partner." } });
    fireEvent.click(screen.getByTestId("button-allow-renewal-confirm"));
    expect((await screen.findByTestId("text-allow-renewal-refusal")).textContent).toBe(body("collective.admin.allow_renewal.no_released_seat"));
    expect(document.body.textContent).not.toContain("NO_RELEASED_SEAT");
  });
  it("never prints the member id: with no name and no e-mail the row shows the house fallback, and the id stays a key only", async () => {
    handler = send({
      "/api/admin/collective/members/u_noname_9f3c/allow-renewal": () => ({ status: 200, body: { ok: true } }),
    }, membersRead([
      MEMBER("u_noname_9f3c", { userName: undefined, userEmail: undefined, seat: { state: "released", partnerLabel: "Harbour Capital", renewedAfterRelease: false, renewalAllowed: false } }),
      MEMBER("u_email_only_77aa", { userName: "u_email_only_77aa", userEmail: undefined }),
    ]));
    mountIn(<CollectiveMembers />);
    const name = await screen.findByTestId("member-name-u_noname_9f3c");
    expect(name.textContent).toBe("Pending member");
    expect(screen.getByTestId("member-name-u_email_only_77aa").textContent).toBe("Pending member");
    expect(screen.getByTestId("member-email-u_noname_9f3c").textContent).toBe("—");
    /* the ids appear nowhere in the visible text of the page */
    expect(document.body.textContent).not.toContain("u_noname_9f3c");
    expect(document.body.textContent).not.toContain("u_email_only_77aa");
    expect(document.body.textContent).not.toMatch(/\bu_[a-z0-9_]{4,}/);
    /* … yet the id is still the test selector and the mutation argument */
    fireEvent.click(screen.getByTestId("button-allow-renewal-u_noname_9f3c"));
    expect(document.body.textContent).not.toContain("u_noname_9f3c");
    fireEvent.change(await screen.findByTestId("input-allow-renewal-reason"), { target: { value: "Agreed with the partner." } });
    fireEvent.click(screen.getByTestId("button-allow-renewal-confirm"));
    await waitFor(() => expect(requests.some((r) => r.method === "POST" && r.url === "/api/admin/collective/members/u_noname_9f3c/allow-renewal")).toBe(true));
  });
  it("never prints a raw id that is not in the u_ form: a name or e-mail equal to the id is suppressed, a real e-mail is kept", async () => {
    const UUID = "3f9c2b7e-5a1d-4c6e-9b08-1d2e3f4a5b6c";
    const INV = "inv_Zk39Qp77";
    const CON = "contact-88aa41";
    handler = send({}, membersRead([
      MEMBER(UUID, { userName: UUID, userEmail: UUID }),
      MEMBER(INV, { userName: INV, userEmail: INV }),
      MEMBER(CON, { userName: CON, userEmail: "real.person@example.test" }),
    ]));
    mountIn(<CollectiveMembers />);
    await screen.findByTestId(`member-name-${UUID}`);
    for (const id of [UUID, INV, CON]) {
      expect(screen.getByTestId(`member-name-${id}`).textContent).toBe("Pending member");
    }
    expect(screen.getByTestId(`member-email-${UUID}`).textContent).toBe("—");
    expect(screen.getByTestId(`member-email-${INV}`).textContent).toBe("—");
    expect(screen.getByTestId(`member-email-${CON}`).textContent).toBe("real.person@example.test");
    for (const id of [UUID, INV, CON]) expect(document.body.textContent).not.toContain(id);
  });
  it("titles an unrecognised failure with the seeded action title and the house failure wording", async () => {
    handler = send({
      "/api/admin/collective/members/u_rel/allow-renewal": () => ({ status: 500, body: { ok: false, error: "BOOM" } }),
    }, membersRead([MEMBER("u_rel", { seat: { state: "released", partnerLabel: "Harbour Capital", renewedAfterRelease: false, renewalAllowed: false } })]));
    mountIn(<CollectiveMembers />);
    fireEvent.click(await screen.findByTestId("button-allow-renewal-u_rel"));
    fireEvent.change(await screen.findByTestId("input-allow-renewal-reason"), { target: { value: "Agreed with the partner." } });
    fireEvent.click(screen.getByTestId("button-allow-renewal-confirm"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.title).toBe(title("collective.admin.allow_renewal.action"));
    expect(JSON.stringify(t)).not.toContain("BOOM");
  });
});

/* ───────────────────────── partner record (R-C-11) ───────────────────────── */
const PARTNER_ID = "ac_wc_b_partner";
const partnerRead = (extra: Record<string, unknown>) => ({
  [`/api/admin/partners/${PARTNER_ID}`]: { partner: { id: PARTNER_ID, kind: "partner", displayName: "Northwind Partners", status: "active", tier: "catalyst" }, ...extra },
  /* the page's neighbouring reads, answered empty so the page renders around the seat card */
  [`/api/admin/partners/${PARTNER_ID}/spvs`]: { ok: true, spvs: [], total: 0 },
  [`/api/admin/partners/${PARTNER_ID}/workspace/audit`]: { ok: true, partnerId: PARTNER_ID, partnerStatus: "active", auditedAt: "2026-11-19T00:00:00Z", teamMembers: [], notes: [], tasks: [], files: [] },
});
function mountPartner() {
  return mountIn(<Route path="/admin/partners/:id" component={AdminPartnerDetail} />, `/admin/partners/${PARTNER_ID}`);
}

describe("partner record seat card", () => {
  it("is not shown when the server does not say whether the partner is a test partner", async () => {
    handler = send({}, partnerRead({}));
    mountPartner();
    await screen.findByText("Northwind Partners", { selector: "h2" });
    expect(screen.queryByTestId("admin-partner-collective-seat")).toBeNull();
  });
  it("shows the switch off and no release control when no seat is held", async () => {
    handler = send({}, partnerRead({ testDesignated: false, heldSeat: false }));
    mountPartner();
    const sw = await screen.findByTestId("switch-test-partner");
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByTestId("button-release-partner-seat")).toBeNull();
    expect(screen.getByTestId("text-partner-seat-none-held").textContent).toBe(body("collective.seat.none_held"));
    expect(screen.queryByTestId("text-test-partner-refusal")).toBeNull();
  });
  it("designates a test partner only after a reason of three to 500 characters, with PUT", async () => {
    handler = send({
      [`/api/admin/partners/${PARTNER_ID}/test-designation`]: () => ({ status: 200, body: { ok: true } }),
    }, partnerRead({ testDesignated: false, heldSeat: false }));
    mountPartner();
    fireEvent.click(await screen.findByTestId("switch-test-partner"));
    const confirm = (await screen.findByTestId("button-partner-seat-confirm")) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-partner-seat-reason"), { target: { value: "ab" } });
    expect(screen.getByTestId("text-partner-seat-reason-problem").textContent).toBe(body("collective.admin.reason_required"));
    fireEvent.change(screen.getByTestId("input-partner-seat-reason"), { target: { value: "x".repeat(501) } });
    expect(screen.getByTestId("text-partner-seat-reason-problem").textContent).toBe(body("collective.admin.reason_too_long"));
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-partner-seat-reason"), { target: { value: "  Demo account for training.  " } });
    fireEvent.click(confirm);
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(requests.find((r) => r.method === "PUT")).toEqual({ method: "PUT", url: `/api/admin/partners/${PARTNER_ID}/test-designation`, body: { reason: "Demo account for training." } });
  });
  it("removes the designation with DELETE and shows the exclusion sentence while designated", async () => {
    handler = send({
      [`/api/admin/partners/${PARTNER_ID}/test-designation`]: () => ({ status: 200, body: { ok: true } }),
    }, partnerRead({ testDesignated: true, heldSeat: false }));
    mountPartner();
    expect((await screen.findByTestId("text-test-partner-refusal")).textContent).toBe(body("collective.admin.test_partner.refusal"));
    expect(screen.getByTestId("switch-test-partner").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByTestId("switch-test-partner"));
    fireEvent.change(await screen.findByTestId("input-partner-seat-reason"), { target: { value: "Real partner after all." } });
    fireEvent.click(screen.getByTestId("button-partner-seat-confirm"));
    await waitFor(() => expect(requests.some((r) => r.method === "DELETE")).toBe(true));
    expect(requests.find((r) => r.method === "DELETE")!.body).toEqual({ reason: "Real partner after all." });
  });
  it("explains TEST_DESIGNATION_UNCHANGED with its guidance sentence", async () => {
    handler = send({
      [`/api/admin/partners/${PARTNER_ID}/test-designation`]: () => ({ status: 409, body: { ok: false, error: "TEST_DESIGNATION_UNCHANGED", message: "server wording" } }),
    }, partnerRead({ testDesignated: false, heldSeat: false }));
    mountPartner();
    fireEvent.click(await screen.findByTestId("switch-test-partner"));
    fireEvent.change(await screen.findByTestId("input-partner-seat-reason"), { target: { value: "Demo account." } });
    fireEvent.click(screen.getByTestId("button-partner-seat-confirm"));
    expect((await screen.findByTestId("text-partner-seat-refusal")).textContent).toBe(body("collective.admin.test_partner.refused"));
    expect(document.body.textContent).not.toContain("TEST_DESIGNATION_UNCHANGED");
  });
  it("releases a held seat with POST and the reason, after confirmation", async () => {
    handler = send({
      [`/api/admin/partners/${PARTNER_ID}/collective-seat/release`]: () => ({ status: 200, body: { ok: true } }),
    }, partnerRead({ testDesignated: false, heldSeat: true }));
    mountPartner();
    fireEvent.click(await screen.findByTestId("button-release-partner-seat"));
    expect(requests.some((r) => r.method === "POST")).toBe(false);
    fireEvent.change(await screen.findByTestId("input-partner-seat-reason"), { target: { value: "Partner asked us to." } });
    fireEvent.click(screen.getByTestId("button-partner-seat-confirm"));
    await waitFor(() => expect(requests.some((r) => r.method === "POST")).toBe(true));
    expect(requests.find((r) => r.method === "POST")).toEqual({ method: "POST", url: `/api/admin/partners/${PARTNER_ID}/collective-seat/release`, body: { reason: "Partner asked us to." } });
  });
  it("explains SEAT_NOT_HELD with its guidance sentence", async () => {
    handler = send({
      [`/api/admin/partners/${PARTNER_ID}/collective-seat/release`]: () => ({ status: 409, body: { ok: false, error: "SEAT_NOT_HELD", message: "server wording" } }),
    }, partnerRead({ testDesignated: false, heldSeat: true }));
    mountPartner();
    fireEvent.click(await screen.findByTestId("button-release-partner-seat"));
    fireEvent.change(await screen.findByTestId("input-partner-seat-reason"), { target: { value: "Partner asked us to." } });
    fireEvent.click(screen.getByTestId("button-partner-seat-confirm"));
    expect((await screen.findByTestId("text-partner-seat-refusal")).textContent).toBe(body("collective.seat.not_held"));
  });
});
