/**
 * Partner API hub · Wave 1 · Group C — /admin/partner-integrations, mounted: the overview card, the
 * partners list, one partner, and "New integration" with the environment confirmation.
 *
 * The production page is rendered; only `apiRequest` is faked, with the JSON shapes of W1_INTERFACES
 * section 3 (api_w1_c_harness.tsx). The guidance store answers empty, so every sentence asserted is
 * the seeded wording of its `partner_intake.admin.*` record.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { identity: { name: "Admin" }, isAdmin: true } }) }));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompany: () => ({ data: null }), useActiveCompanyId: () => null }));
vi.mock("@/lib/partner/usePartnerMembership", () => ({ usePartnerMembership: () => ({ ready: true, isPartner: false, identity: null }) }));
vi.mock("@/lib/legalDrawer", () => ({ useLegalDrawer: () => ({ openDrawer: vi.fn() }) }));
vi.mock("@/components/ChapterSelector", () => ({ ChapterSelector: () => null }));
vi.mock("@/components/feeds/MarketTicker", () => ({ MarketTicker: () => null }));
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/CompanySwitcher", () => ({ CompanySwitcher: () => null }));
vi.mock("@/components/CapCollectiveToggle", () => ({ CapCollectiveToggle: () => null }));
vi.mock("@/components/LegalFooterLinks", () => ({ LegalFooterLinks: () => null }));
vi.mock("@/components/ArchivedWorkspaceBanner", () => ({ ArchivedWorkspaceBanner: () => null }));
vi.mock("@/components/AuditChainP0Banner", () => ({ AuditChainP0Banner: () => null }));
vi.mock("@/components/CollectiveMemberGate", () => ({ CollectiveMemberGate: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/wishlist/WishList", () => ({
  WishListProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  WishListLauncher: () => null,
}));

import { cleanup, screen, waitFor } from "@testing-library/react";
import {
  baseRoutes, click, disabled, environment, fail, handle, harness, integration, json, mount, never, NOTICES_URL, partner, PARTNER_URL,
  resetHarness, seedBody, seedTitle, T1, tabUrl, text, type, writes,
} from "./api_w1_c_harness";

const NOT_AVAILABLE = seedBody("common.not_available");
const SHA = "ab".repeat(32);
const PARTNERS = "GET /api/admin/intake-partners";
const PARTNER = "GET /api/admin/intake-partners/ip_1";
const INTEGRATIONS = "GET /api/admin/partner-integrations";
const ENVIRONMENT = "GET /api/admin/partner-api/environment";
const HELD_1 = "/api/admin/partner-integrations/int_1/operations?state=held";

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
});
afterEach(() => cleanup());

describe("the overview card", () => {
  it("shows the three facts read from the admin routes", async () => {
    mount();
    await waitFor(() => expect(text("api-admin-overview-partners")).toBe("2"));
    expect(text("api-admin-overview-integrations")).toBe("1");
    expect(text("api-admin-overview-awaiting")).toBe("4"); /* invited 3 + held 1 */
    expect(text("api-admin-heading-overview-card")).toBe(seedTitle("overview.card"));
    expect(text("api-admin-label-overview-partners")).toBe(seedTitle("overview.partners"));
    expect(text("api-admin-label-overview-integrations")).toBe(seedTitle("overview.integrations"));
    expect(text("api-admin-label-overview-awaiting")).toBe("Awaiting first sign-in");
  });

  it("heads the partner view and the integration view too", async () => {
    mount(PARTNER_URL);
    await waitFor(() => expect(text("api-admin-overview-partners")).toBe("2"));
    cleanup();
    mount(tabUrl("batches"));
    await waitFor(() => expect(text("api-admin-overview-awaiting")).toBe("4"));
  });

  it("says Loading while a read is pending, and Not available (never 0) when a read fails", async () => {
    harness.routes[PARTNERS] = never;
    harness.routes[INTEGRATIONS] = fail;
    mount();
    expect(text("api-admin-overview-partners")).toBe(seedBody("common.loading"));
    await waitFor(() => expect(text("api-admin-overview-integrations")).toBe(NOT_AVAILABLE));
    expect(text("api-admin-overview-awaiting")).toBe(NOT_AVAILABLE);
    expect(NOT_AVAILABLE).toBe("Not available");
  });

  it.each([
    ["a null count", { items: [{ companyCounts: null }], total: 1 }],
    ["a count that is not a number", { items: [{ companyCounts: { invited: "3", held: 1 } }], total: 1 }],
    ["a list that is not complete", { items: [{ companyCounts: { invited: 3, held: 1 } }], total: 2 }],
  ])("awaiting first sign-in reads Not available for %s", async (_name, body) => {
    harness.routes[INTEGRATIONS] = () => json(body);
    mount();
    await waitFor(() => expect(text("api-admin-overview-awaiting")).toBe(NOT_AVAILABLE));
    expect(text("api-admin-overview-awaiting")).not.toBe("0");
  });

  it("Held operations: the sum of what each integration's held operations read counts, with the line that says a held item waits for an admin", async () => {
    harness.routes[INTEGRATIONS] = () => json({ items: [integration(), integration({ id: "int_2" })], total: 2 });
    harness.routes["GET /api/admin/partner-integrations/int_2/operations?state=held"] = () => json({ items: [], total: 3 });
    mount();
    await waitFor(() => expect(text("api-admin-overview-held")).toBe("4")); /* int_1 counts 1, int_2 counts 3 */
    expect(text("api-admin-overview-held-label")).toBe("Held operations");
    expect(text("api-admin-overview-held-row")).toBe(`Held operations: 4${seedBody("overview.held")}`);
    expect(text("api-admin-overview-held-note")).toBe(
      "Requests held across every integration. A held operation keeps the details the partner sent until an admin reconciles or refuses it. Open the integration and decide each one on its Held operations tab, so that nothing is left waiting.",
    );
    /* the count is read from the route the Held operations tab reads, once per integration, and from no other */
    const heldReads = harness.calls.filter((c) => c.url.includes("/operations"));
    expect(heldReads.map((c) => `${c.method} ${c.url}`).sort()).toEqual([
      "GET /api/admin/partner-integrations/int_1/operations?state=held",
      "GET /api/admin/partner-integrations/int_2/operations?state=held",
    ]);
  });

  it("Held operations: heads the partner view and the integration view too, and a true zero is 0", async () => {
    mount(PARTNER_URL);
    await waitFor(() => expect(text("api-admin-overview-held")).toBe("1"));
    cleanup();
    harness.routes[`GET ${HELD_1}`] = () => json({ items: [], total: 0 });
    mount(tabUrl("batches"));
    await waitFor(() => expect(text("api-admin-overview-held")).toBe("0"));
    cleanup();
    harness.routes[INTEGRATIONS] = () => json({ items: [], total: 0 });
    mount();
    await waitFor(() => expect(text("api-admin-overview-held")).toBe("0")); /* no integration holds nothing */
  });

  it("Held operations: Loading while a read is pending; Not available (never a part sum) when any read fails or is not a count", async () => {
    harness.routes[INTEGRATIONS] = () => json({ items: [integration(), integration({ id: "int_2" })], total: 2 });
    harness.routes["GET /api/admin/partner-integrations/int_2/operations?state=held"] = never;
    mount();
    await waitFor(() => expect(harness.calls.some((c) => c.url.includes("int_2/operations"))).toBe(true));
    expect(text("api-admin-overview-held")).toBe(seedBody("common.loading"));
    cleanup();
    for (const second of [fail, () => json({ items: [] }), () => json({ items: [], total: null }), () => json({ items: [], total: "3" })]) {
      harness.routes["GET /api/admin/partner-integrations/int_2/operations?state=held"] = second;
      mount();
      await waitFor(() => expect(text("api-admin-overview-held")).toBe(NOT_AVAILABLE));
      cleanup();
    }
    /* a list of integrations that is not the whole list, or that failed, gives no count either */
    harness.routes[INTEGRATIONS] = () => json({ items: [integration()], total: 2 });
    harness.calls = [];
    mount();
    await waitFor(() => expect(text("api-admin-overview-awaiting")).toBe(NOT_AVAILABLE));
    expect(text("api-admin-overview-held")).toBe(NOT_AVAILABLE);
    expect(harness.calls.some((c) => c.url.includes("/operations"))).toBe(false);
    cleanup();
    harness.routes[INTEGRATIONS] = fail;
    mount();
    await waitFor(() => expect(text("api-admin-overview-held")).toBe(NOT_AVAILABLE));
  });

  it("reads Not available when the server answers a null total, and shows a true zero as 0", async () => {
    harness.routes[PARTNERS] = () => json({ items: [], total: null });
    harness.routes[INTEGRATIONS] = () => json({ items: [], total: 0 });
    mount();
    await waitFor(() => expect(text("api-admin-overview-integrations")).toBe("0"));
    expect(text("api-admin-overview-awaiting")).toBe("0");
    expect(text("api-admin-overview-partners")).toBe(NOT_AVAILABLE);
  });
});

describe("the partners list", () => {
  it("lists every partner with its status, agreement, integration count and an Open link", async () => {
    mount();
    await screen.findByTestId("api-admin-partner-row-ip_1");
    expect(text("api-admin-partner-name-ip_1")).toBe("Northwind");
    expect(text("api-admin-chip-partner-status-ip_1")).toBe(seedBody("state.partner_draft"));
    expect(text("api-admin-chip-partner-status-ip_2")).toBe("Active");
    expect(text("api-admin-partner-agreement-ip_1")).toBe(seedBody("partners.agreement_none"));
    expect(text("api-admin-partner-agreement-ip_2")).toBe("2026-10");
    expect(text("api-admin-partner-integrations-ip_1")).toBe("1");
    expect(text("api-admin-partner-integrations-ip_2")).toBe("0");
    expect(screen.getByTestId("api-admin-partner-open-ip_1").getAttribute("href")).toBe(PARTNER_URL);
  });

  it("an integration count the server did not answer reads Not available, never 0", async () => {
    harness.routes[PARTNERS] = () => json({ items: [partner({ integrationCount: null })], total: 1 });
    mount();
    await screen.findByTestId("api-admin-partner-row-ip_1");
    expect(text("api-admin-partner-integrations-ip_1")).toBe(NOT_AVAILABLE);
  });

  it("has loading, empty and error states; the error says the server could not be reached and retries", async () => {
    harness.routes[PARTNERS] = never;
    mount();
    expect(text("api-admin-loading-partners")).toBe(seedBody("common.loading"));
    cleanup();

    harness.routes[PARTNERS] = () => json({ items: [], total: 0 });
    mount();
    expect((await screen.findByTestId("api-admin-empty-partners")).textContent).toBe(seedBody("partners.empty"));
    cleanup();

    harness.routes[PARTNERS] = fail;
    mount();
    const error = await screen.findByTestId("api-admin-error-partners");
    expect(error.textContent).toContain(seedTitle("common.error"));
    expect(error.textContent).toContain("The server could not be reached");
    expect(screen.queryByTestId("api-admin-empty-partners")).toBeNull(); /* a failed read is not an empty list */
    harness.routes[PARTNERS] = baseRoutes()[PARTNERS];
    click("api-admin-retry-partners");
    await screen.findByTestId("api-admin-partner-row-ip_1");
  });

  it("New partner needs the four details, then sends them with the reason and opens the new partner", async () => {
    harness.routes["POST /api/admin/intake-partners"] = () => json(partner({ id: "ip_9" }), 201);
    harness.routes["GET /api/admin/intake-partners/ip_9"] = () => json({ ...partner({ id: "ip_9" }), history: [], integrations: [] });
    mount();
    await screen.findByTestId("api-admin-partner-row-ip_1");
    click("api-admin-partners-new");
    expect(text("api-admin-dialog-partner-new-title")).toBe(seedTitle("partners.new"));
    expect(text("api-admin-dialog-partner-new-description")).toBe(seedBody("partners.new"));
    type("api-admin-dialog-partner-new-reason", "Signed in October");
    click("api-admin-dialog-partner-new-submit");
    expect(text("api-admin-dialog-partner-new-problem")).toBe(seedBody("partners.form_incomplete"));
    expect(writes()).toEqual([]);
    type("api-admin-input-partner-new-legal-name", " Borealis Fund LP ");
    type("api-admin-input-partner-new-display-name", "Borealis");
    type("api-admin-input-partner-new-billing-email", "ap@borealis.example");
    type("api-admin-input-partner-new-billing-contact", "Sam Ortiz");
    click("api-admin-dialog-partner-new-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({
      method: "POST", url: "/api/admin/intake-partners",
      body: { legalName: "Borealis Fund LP", displayName: "Borealis", billingEmail: "ap@borealis.example", billingContactName: "Sam Ortiz", reason: "Signed in October" },
    });
    await waitFor(() => expect(window.location.search).toBe("?partner=ip_9"));
    expect((await screen.findByTestId("api-admin-empty-partner-history")).textContent).toBe(seedBody("partner.history_empty"));
    expect(text("api-admin-empty-partner-integrations")).toBe(seedBody("partner.integrations_empty"));
  });
});

describe("the partner page", () => {
  it("shows the details, the missing agreement, the history and the integrations", async () => {
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    expect(text("api-admin-fact-partner-display-name")).toBe("Northwind");
    expect(text("api-admin-fact-partner-legal-name")).toBe("Northwind Ventures Inc.");
    expect(text("api-admin-fact-partner-website")).toBe("https://northwind.example");
    expect(text("api-admin-fact-partner-billing-email")).toBe("billing@northwind.example");
    expect(text("api-admin-fact-partner-billing-contact")).toBe("Dana Reyes");
    expect(text("api-admin-chip-partner-status")).toBe("Draft");
    expect(text("api-admin-text-partner-agreement-missing")).toBe(seedBody("partner.agreement_missing"));
    const history = screen.getByTestId("api-admin-partner-history-row-h_1").textContent as string;
    expect(history).toContain(seedBody("partner.history_kind_created"));
    expect(history).toContain("admin_1");
    expect(history).toContain("First partner of the programme");
    expect(text("api-admin-chip-partner-integration-mode-int_1")).toBe("Test");
    expect(text("api-admin-chip-partner-integration-status-int_1")).toBe(seedBody("state.integration_disabled"));
    expect(screen.getByTestId("api-admin-partner-integration-open-int_1").getAttribute("href")).toBe(tabUrl("overview"));
    expect(screen.getByTestId("api-admin-back-partners").getAttribute("href")).toBe("/admin/partner-integrations");
    expect(screen.getByTestId("api-admin-partner-status-active")).toBeTruthy();
    expect(screen.getByTestId("api-admin-partner-status-ended")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-partner-status-suspended")).toBeNull(); /* a draft is not offered Suspend */
  });

  it("has loading, error (with retry) and not-found states", async () => {
    harness.routes[PARTNER] = never;
    mount(PARTNER_URL);
    expect(text("api-admin-loading-partner")).toBe(seedBody("common.loading"));
    cleanup();
    harness.routes[PARTNER] = fail;
    mount(PARTNER_URL);
    expect((await screen.findByTestId("api-admin-error-partner")).textContent).toContain("The server could not be reached");
    harness.routes[PARTNER] = baseRoutes()[PARTNER];
    click("api-admin-retry-partner");
    await screen.findByTestId("api-admin-partner");
    cleanup();
    harness.routes[PARTNER] = () => json(null);
    mount(PARTNER_URL);
    expect((await screen.findByTestId("api-admin-text-partner-not-found")).textContent).toBe(seedBody("partner.not_found"));
  });

  it("a partner answered without its history or its integrations shows an error there, not an empty list", async () => {
    harness.routes[PARTNER] = () => json(partner());
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    expect(screen.getByTestId("api-admin-error-partner-history")).toBeTruthy();
    expect(screen.getByTestId("api-admin-error-partner-integrations")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-empty-partner-history")).toBeNull();
    expect(screen.queryByTestId("api-admin-empty-partner-integrations")).toBeNull();
  });

  it("Record agreement checks the form and the fingerprint, then sends the record with the reason", async () => {
    harness.routes["POST /api/admin/intake-partners/ip_1/agreement"] = () => json(partner({ agreementVersion: "2026-11" }), 201);
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    click("api-admin-partner-record-agreement");
    expect(text("api-admin-dialog-partner-agreement-title")).toBe(seedTitle("partner.record_agreement"));
    for (const field of ["version", "signed-at", "sha256", "signed-by-name", "signed-by-title", "signed-by-email"]) {
      expect(screen.getByTestId(`api-admin-input-agreement-${field}`)).toBeTruthy();
    }
    type("api-admin-dialog-partner-agreement-reason", "Countersigned copy received");
    click("api-admin-dialog-partner-agreement-submit");
    expect(text("api-admin-dialog-partner-agreement-problem")).toBe(seedBody("partner.agreement_incomplete"));
    type("api-admin-input-agreement-version", "2026-11");
    type("api-admin-input-agreement-sha256", "not-a-fingerprint");
    type("api-admin-input-agreement-signed-by-name", "Dana Reyes");
    type("api-admin-input-agreement-signed-by-title", "General Partner");
    type("api-admin-input-agreement-signed-at", "2026-11-10");
    click("api-admin-dialog-partner-agreement-submit");
    expect(text("api-admin-dialog-partner-agreement-problem")).toBe(seedBody("partner.agreement_sha256_invalid"));
    expect(writes()).toEqual([]);
    type("api-admin-input-agreement-sha256", SHA.toUpperCase());
    click("api-admin-dialog-partner-agreement-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({
      method: "POST", url: "/api/admin/intake-partners/ip_1/agreement",
      body: {
        agreementVersion: "2026-11", agreementSha256: SHA, signedByName: "Dana Reyes", signedByTitle: "General Partner",
        signedAt: "2026-11-10T00:00:00.000Z", reason: "Countersigned copy received",
      },
    });
  });

  it("shows the recorded agreement, with the signing day read from the stored value", async () => {
    harness.routes[PARTNER] = () => json({
      ...partner({ status: "active", agreementVersion: "2026-11", agreementSignedAt: "2026-11-10T00:00:00.000Z", agreementRecordedAt: T1 }),
      history: [], integrations: [],
    });
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    expect(text("api-admin-fact-partner-agreement-version")).toBe("2026-11");
    expect(text("api-admin-fact-partner-agreement-signed")).toBe("Nov 10, 2026");
    expect(text("api-admin-fact-partner-agreement-recorded")).not.toBe(NOT_AVAILABLE);
    expect(screen.queryByTestId("api-admin-text-partner-agreement-missing")).toBeNull();
    expect(screen.getByTestId("api-admin-partner-status-suspended")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-partner-status-active")).toBeNull();
  });

  it("an ended partner is offered no status change", async () => {
    harness.routes[PARTNER] = () => json({ ...partner({ status: "ended" }), history: [], integrations: [] });
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    for (const s of ["active", "suspended", "ended"]) expect(screen.queryByTestId(`api-admin-partner-status-${s}`)).toBeNull();
  });

  it("Make active without an agreement shows the refusal in plain words and keeps the dialog open", async () => {
    harness.routes["POST /api/admin/intake-partners/ip_1/status"] = () => json({ error: "AGREEMENT_REQUIRED", message: "agreement required" }, 409);
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    click("api-admin-partner-status-active");
    expect(text("api-admin-dialog-partner-status-title")).toBe(seedTitle("partner.activate"));
    type("api-admin-dialog-partner-status-reason", "Ready to start");
    click("api-admin-dialog-partner-status-submit");
    const problem = await screen.findByTestId("api-admin-dialog-partner-status-problem");
    expect(problem.textContent).toContain("A signed agreement is needed");
    expect(problem.textContent).toContain(seedBody("refusal.agreement_required"));
    expect(problem.textContent).not.toContain("agreement required"); /* the plain sentence, not the server's code text */
    expect(writes()).toEqual([{ method: "POST", url: "/api/admin/intake-partners/ip_1/status", body: { status: "active", reason: "Ready to start" } }]);
    expect(screen.getByTestId("api-admin-dialog-partner-status-title")).toBeTruthy();
  });

  it("a refusal the page has no sentence for shows the general sentence and the server's own message", async () => {
    harness.routes["PATCH /api/admin/intake-partners/ip_1"] = () => json({ error: "SOMETHING_NEW", message: "The display name is already used by another partner." }, 409);
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    click("api-admin-partner-edit");
    expect((screen.getByTestId("api-admin-input-partner-edit-display-name") as HTMLInputElement).value).toBe("Northwind");
    type("api-admin-input-partner-edit-website", "");
    type("api-admin-dialog-partner-edit-reason", "Renamed");
    click("api-admin-dialog-partner-edit-submit");
    const problem = await screen.findByTestId("api-admin-dialog-partner-edit-problem");
    expect(problem.textContent).toContain(seedBody("common.save_failed"));
    expect(text("api-admin-dialog-partner-edit-problem-detail")).toBe("The display name is already used by another partner.");
    expect(writes()[0].body).toEqual({
      legalName: "Northwind Ventures Inc.", displayName: "Northwind", websiteUrl: null, billingEmail: "billing@northwind.example",
      billingContactName: "Dana Reyes", reason: "Renamed",
    });
  });
});

describe("New integration and the environment confirmation", () => {
  it("asks for the environment first when the database has no lock, explains that it cannot be undone, then opens the form", async () => {
    let locked = false;
    harness.routes[ENVIRONMENT] = () => json(environment({ lock: locked ? { environment: "test", setAt: T1, setBy: "admin_1" } : null }));
    harness.routes["POST /api/admin/partner-api/environment-lock"] = () => { locked = true; return json({ environment: "test" }, 201); };
    harness.routes["POST /api/admin/partner-integrations"] = () => json(integration({ id: "int_7" }), 201);
    harness.routes["GET /api/admin/partner-integrations/int_7"] = () => json({ ...integration({ id: "int_7" }), keys: [] });
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    await waitFor(() => expect(disabled("api-admin-new-integration-open")).toBe(false));
    click("api-admin-new-integration-open");

    expect(text("api-admin-dialog-environment-title")).toBe("Confirm the environment of this database");
    expect(text("api-admin-dialog-environment-description")).toBe(
      "One database holds one environment. Once you confirm, every integration in this database is test, and this cannot be undone. If this is the wrong database, cancel now.",
    );
    expect(text("api-admin-text-environment-word-instruction")).toBe(seedBody("environment.type_word").replace("{environment}", "test"));
    expect(screen.queryByTestId("api-admin-dialog-integration-new-title")).toBeNull();
    expect((screen.getByTestId("api-admin-select-environment-choice") as HTMLSelectElement).value).toBe("test"); /* starts from the server's own environment */

    type("api-admin-dialog-environment-reason", "Sandbox database for Northwind");
    click("api-admin-dialog-environment-submit");
    expect(text("api-admin-dialog-environment-problem")).toBe("Type the word test exactly as shown, then confirm.");
    type("api-admin-input-environment-word", "live");
    click("api-admin-dialog-environment-submit");
    expect(text("api-admin-dialog-environment-problem")).toBe("Type the word test exactly as shown, then confirm.");
    expect(writes()).toEqual([]);

    type("api-admin-input-environment-word", "test");
    click("api-admin-dialog-environment-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({
      method: "POST", url: "/api/admin/partner-api/environment-lock",
      body: { environment: "test", confirmationText: "test", reason: "Sandbox database for Northwind" },
    });

    /* the integration form opens only now, in the confirmed environment */
    await screen.findByTestId("api-admin-dialog-integration-new-title");
    expect(screen.queryByTestId("api-admin-dialog-environment-title")).toBeNull();
    expect(text("api-admin-chip-integration-new-mode")).toBe(seedBody("state.mode_test"));
    await screen.findByTestId("api-admin-select-integration-new-notice");
    type("api-admin-dialog-integration-new-reason", "First integration");
    click("api-admin-dialog-integration-new-submit");
    expect(text("api-admin-dialog-integration-new-problem")).toBe(seedBody("integration.notice_required"));
    type("api-admin-select-integration-new-notice", "g_notice_1");
    click("api-admin-dialog-integration-new-submit");
    expect(text("api-admin-dialog-integration-new-problem")).toBe(seedBody("integration.limits_invalid"));
    /* the page holds no default figure: every limit starts empty */
    for (const field of ["read-limit", "write-limit", "rate-window", "invitations-per-day", "open-batches", "claim-window"]) {
      expect((screen.getByTestId(`api-admin-input-integration-new-${field}`) as HTMLInputElement).value).toBe("");
    }
    type("api-admin-input-integration-new-read-limit", "600");
    type("api-admin-input-integration-new-write-limit", "120");
    type("api-admin-input-integration-new-rate-window", "60");
    type("api-admin-input-integration-new-invitations-per-day", "200");
    type("api-admin-input-integration-new-open-batches", "2");
    type("api-admin-input-integration-new-claim-window", "120");
    click("api-admin-dialog-integration-new-submit");
    expect(text("api-admin-dialog-integration-new-problem")).toBe(seedBody("integration.claim_window_invalid"));
    type("api-admin-input-integration-new-claim-window", "60");
    type("api-admin-input-integration-new-test-domains", "Northwind.example\n qa.northwind.example ");
    click("api-admin-dialog-integration-new-submit");
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]).toEqual({
      method: "POST", url: "/api/admin/partner-integrations",
      body: {
        intakePartnerId: "ip_1", mode: "test", readLimit: 600, writeLimit: 120, rateWindowSeconds: 60, invitationsPerDay: 200,
        openBatchesMax: 2, claimWindowDays: 60, testRecipientDomains: ["northwind.example", "qa.northwind.example"],
        authorityGuidanceId: "g_notice_1", reason: "First integration",
      },
    });
    await waitFor(() => expect(window.location.search).toBe("?integration=int_7&tab=overview"));
  });

  it("the environment refusal of the server is said in plain words", async () => {
    harness.routes[ENVIRONMENT] = () => json(environment({ lock: null }));
    harness.routes["POST /api/admin/partner-api/environment-lock"] = () => json({ error: "ENVIRONMENT_MISMATCH", message: "mismatch" }, 409);
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    await waitFor(() => expect(disabled("api-admin-new-integration-open")).toBe(false));
    click("api-admin-new-integration-open");
    type("api-admin-select-environment-choice", "live");
    expect(text("api-admin-dialog-environment-description")).toContain("every integration in this database is live");
    type("api-admin-input-environment-word", "live");
    type("api-admin-dialog-environment-reason", "Production database");
    click("api-admin-dialog-environment-submit");
    const problem = await screen.findByTestId("api-admin-dialog-environment-problem");
    expect(problem.textContent).toContain(seedBody("refusal.environment_mismatch"));
    expect(writes()[0].body).toEqual({ environment: "live", confirmationText: "live", reason: "Production database" });
    expect(screen.queryByTestId("api-admin-dialog-integration-new-title")).toBeNull();
  });

  it("goes straight to the form when the environment is already confirmed; says what to do when no founder notice is approved or readable", async () => {
    harness.routes[`GET ${NOTICES_URL}`] = () => json({ ok: true, records: [], approvers: [] });
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    await waitFor(() => expect(disabled("api-admin-new-integration-open")).toBe(false));
    click("api-admin-new-integration-open");
    await screen.findByTestId("api-admin-dialog-integration-new-title");
    expect(screen.queryByTestId("api-admin-dialog-environment-title")).toBeNull();
    expect((await screen.findByTestId("api-admin-text-notices-none")).textContent).toBe(seedBody("integration.notice_none"));
    type("api-admin-dialog-integration-new-reason", "First integration");
    click("api-admin-dialog-integration-new-submit");
    expect(text("api-admin-dialog-integration-new-problem")).toBe(seedBody("integration.notice_required"));
    expect(writes()).toEqual([]);
    cleanup();

    harness.routes[`GET ${NOTICES_URL}`] = fail;
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    await waitFor(() => expect(disabled("api-admin-new-integration-open")).toBe(false));
    click("api-admin-new-integration-open");
    expect((await screen.findByTestId("api-admin-text-notices-unavailable")).textContent).toBe(seedBody("integration.notice_unavailable"));
    harness.routes[`GET ${NOTICES_URL}`] = baseRoutes()[`GET ${NOTICES_URL}`];
    click("api-admin-retry-notices");
    await screen.findByTestId("api-admin-select-integration-new-notice");
  });

  it("cannot start while the server has no partner environment, and says so; a failed read offers retry", async () => {
    harness.routes[ENVIRONMENT] = () => json(environment({ processEnvironment: null, lock: null }));
    mount(PARTNER_URL);
    expect((await screen.findByTestId("api-admin-text-environment-process-missing")).textContent).toBe(seedBody("environment.process_missing"));
    expect(disabled("api-admin-new-integration-open")).toBe(true);
    cleanup();
    harness.routes[ENVIRONMENT] = fail;
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-error-environment");
    expect(disabled("api-admin-new-integration-open")).toBe(true);
    harness.routes[ENVIRONMENT] = baseRoutes()[ENVIRONMENT];
    click("api-admin-retry-environment");
    await waitFor(() => expect(disabled("api-admin-new-integration-open")).toBe(false));
  });
});
