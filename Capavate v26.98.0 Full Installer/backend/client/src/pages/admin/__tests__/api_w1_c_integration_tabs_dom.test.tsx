/**
 * Partner API hub · Wave 1 · Group C — one integration at /admin/partner-integrations?integration=,
 * mounted: the page, and the Overview, Companies, Failed sends, Batches, Held operations and Activity
 * tabs (the Keys tab has its own file). Every row and figure comes from the faked JSON of
 * W1_INTERFACES section 3; the guidance store answers empty, so every sentence is the seeded wording.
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

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import {
  baseRoutes, click, company, environment, fail, handle, harness, INT, integration, json, mount, never, PARTNER_URL, resetHarness,
  seedBody, seedTitle, T0, T1, tabUrl, text, type, writes,
} from "./api_w1_c_harness";

const NOT_AVAILABLE = seedBody("common.not_available");
const ENVIRONMENT = "GET /api/admin/partner-api/environment";

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
});
afterEach(() => cleanup());

describe("the integration page", () => {
  it("has loading, error (with retry) and not-found states", async () => {
    harness.routes[`GET ${INT}`] = never;
    mount(tabUrl("overview"));
    expect(text("api-admin-loading-integration")).toBe(seedBody("common.loading"));
    cleanup();
    harness.routes[`GET ${INT}`] = fail;
    mount(tabUrl("overview"));
    expect((await screen.findByTestId("api-admin-error-integration")).textContent).toContain("The server could not be reached");
    harness.routes[`GET ${INT}`] = baseRoutes()[`GET ${INT}`];
    click("api-admin-retry-integration");
    await screen.findByTestId("api-admin-integration");
    cleanup();
    harness.routes[`GET ${INT}`] = () => json(null);
    mount(tabUrl("overview"));
    expect((await screen.findByTestId("api-admin-text-integration-not-found")).textContent).toBe(seedBody("integration.not_found"));
  });

  it("shows eleven tabs; the chosen tab is in the address and only its panel is mounted", async () => {
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration");
    const tabs = within(screen.getByTestId("api-admin-tabs")).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Overview", "Keys", "Companies", "Batches", "Held operations", "Activity", "Failed sends",
      "Sponsorships", "Receivables", "Webhooks", "Deliveries",
    ]);
    expect(screen.getByTestId("api-admin-tab-overview").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("api-admin-tab-keys").getAttribute("aria-selected")).toBe("false");
    expect(text("api-admin-heading-integration-details")).toBe(seedTitle("integration.details"));
    expect(text("api-admin-fact-integration-partner")).toBe("Northwind");
    expect(text("api-admin-chip-integration-mode")).toBe("Test");
    expect(screen.getByTestId("api-admin-back-partner").getAttribute("href")).toBe(PARTNER_URL);
    click("api-admin-tab-batches");
    await screen.findByTestId("api-admin-tabpanel-batches");
    expect(window.location.search).toBe("?integration=int_1&tab=batches");
    expect(screen.queryByTestId("api-admin-tabpanel-overview")).toBeNull();
    expect(text("api-admin-tab-summary")).toBe(seedBody("integration.tab_batches"));
    expect(screen.getByTestId("api-admin-tab-batches").getAttribute("aria-selected")).toBe("true");
  });

  it("a tab name the page does not know opens Overview", async () => {
    mount(tabUrl("secrets"));
    await screen.findByTestId("api-admin-tabpanel-overview");
  });
});

describe("the Overview tab", () => {
  it("shows the status, limits, claim window, test domains and environment the server answered", async () => {
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    expect(text("api-admin-chip-integration-status-current")).toBe("Disabled");
    expect(text("api-admin-fact-integration-read-limit")).toBe("600");
    expect(text("api-admin-fact-integration-write-limit")).toBe("120");
    expect(text("api-admin-fact-integration-rate-window")).toBe("60");
    expect(text("api-admin-fact-integration-invitations-per-day")).toBe("200");
    expect(text("api-admin-fact-integration-open-batches")).toBe("2");
    expect(text("api-admin-fact-integration-claim-window")).toBe("60");
    expect(text("api-admin-fact-integration-test-domains")).toBe("northwind.example");
    expect(text("api-admin-fact-integration-active-keys")).toBe("1");
    await waitFor(() => expect(text("api-admin-fact-environment-mail-mode")).toBe(seedBody("state.mail_dry_run")));
    expect(text("api-admin-fact-environment-key")).toBe(seedBody("environment.key_usable"));
    expect(text("api-admin-chip-environment-process")).toBe("Test");
    expect(text("api-admin-chip-environment-lock")).toBe("Test");
    expect(screen.getByTestId("api-admin-integration-status-active")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-integration-status-suspended")).toBeNull();
    expect(screen.queryByTestId("api-admin-integration-status-disabled")).toBeNull();
  });

  it("Held operations: the count of this integration's held operations, with the line that says a held item waits for an admin", async () => {
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({ items: [], total: 7 });
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    await waitFor(() => expect(text("api-admin-integration-held")).toBe("7"));
    expect(text("api-admin-integration-held-row")).toBe(`Held operations: 7${seedBody("integration.held")}`);
    expect(text("api-admin-integration-held-note")).toBe(
      "Requests of this integration that are held. A held operation keeps the details the partner sent until you reconcile or refuse it. Decide each one on the Held operations tab, so that nothing is left waiting.",
    );
    expect(text("api-admin-overview-held")).toBe("7"); /* the section card reads the same answer */
    expect(harness.calls.filter((c) => c.url.includes("/operations")).map((c) => c.url)).toEqual([`${INT}/operations?state=held`]);
    cleanup();
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({ items: [], total: 0 });
    mount(tabUrl("overview"));
    await waitFor(() => expect(text("api-admin-integration-held")).toBe("0"));
  });

  it("Held operations: Loading while the read is pending, and Not available (never 0) when it fails or is not a count", async () => {
    harness.routes[`GET ${INT}/operations?state=held`] = never;
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    expect(text("api-admin-integration-held")).toBe(seedBody("common.loading"));
    cleanup();
    for (const answer of [fail, () => json({ items: [] }), () => json({ items: [], total: null })]) {
      harness.routes[`GET ${INT}/operations?state=held`] = answer;
      mount(tabUrl("overview"));
      await waitFor(() => expect(text("api-admin-integration-held")).toBe(NOT_AVAILABLE));
      cleanup();
    }
  });

  it("Held operations: the count is read again after an admin refuses a held operation", async () => {
    let held = 1;
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({
      items: held ? [{ id: "op_1", operation: "POST /companies", idempotencyKey: "idem-1", state: "held", companyId: "co_9", holdReason: "ANSWER_NOT_STORED", parentOperationId: null, batchOrdinal: null, attempts: 2, createdAt: T0, updatedAt: T1 }] : [],
      total: held,
    });
    harness.routes[`POST ${INT}/operations/op_1/refuse`] = () => { held = 0; return json({ ok: true }); };
    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-held-row-op_1");
    expect(text("api-admin-overview-held")).toBe("1");
    click("api-admin-held-refuse-op_1");
    type("api-admin-dialog-held-action-reason", "Duplicate of an earlier request");
    click("api-admin-dialog-held-action-submit");
    await waitFor(() => expect(text("api-admin-overview-held")).toBe("0"));
  });

  it("Signing authority: the host the server answers, with the operator step beneath it", async () => {
    harness.routes[ENVIRONMENT] = () => json(environment({ authorityConfigured: true, authority: "capavate.com" }));
    mount(tabUrl("overview"));
    await waitFor(() => expect(text("api-admin-environment-authority")).toBe("capavate.com"));
    expect(text("api-admin-environment-authority-label")).toBe("Signing authority");
    expect(text("api-admin-environment-authority-row")).toBe(`Signing authority: capavate.com${seedBody("environment.authority")}`);
    expect(text("api-admin-environment-authority-note")).toBe(
      "The host name partners sign their requests for. The operator sets it on this server to the address partners call, for example capavate.com. When it is not set, the site address is used if it starts with https. Without it every signed request is answered as unavailable. Ask the operator to set it and restart the server, then reload this page.",
    );
  });

  it("Signing authority: not configured when the server says so; Not available when the server does not say", async () => {
    harness.routes[ENVIRONMENT] = () => json(environment({ authorityConfigured: false, authority: null }));
    mount(tabUrl("overview"));
    await waitFor(() => expect(text("api-admin-environment-authority")).toBe("Not configured"));
    expect(text("api-admin-environment-authority-row")).toBe(`Signing authority: Not configured${seedBody("environment.authority")}`);
    expect(seedBody("environment.authority_missing")).toBe("Not configured");
    cleanup();
    /* a host is shown only when the server says it is set; a host with the flag off is not shown as set */
    harness.routes[ENVIRONMENT] = () => json(environment({ authorityConfigured: false, authority: "capavate.com" }));
    mount(tabUrl("overview"));
    await waitFor(() => expect(text("api-admin-environment-authority")).toBe("Not configured"));
    cleanup();
    for (const over of [{}, { authorityConfigured: true, authority: null }, { authorityConfigured: true, authority: "  " }, { authorityConfigured: "yes", authority: "capavate.com" }, { authority: "capavate.com" }]) {
      harness.routes[ENVIRONMENT] = () => json(environment(over));
      mount(tabUrl("overview"));
      await waitFor(() => expect(text("api-admin-environment-authority")).toBe(NOT_AVAILABLE));
      cleanup();
    }
  });

  it("Mail mode: each mode the server answers is named in plain words, never as the stored word", async () => {
    const named: Array<[unknown, string]> = [
      ["smtp", "Real delivery"], ["dry_run", "Dry run, nothing is sent"], ["console", "Server log only, nothing is sent"], ["unknown", "Not known"],
      ["a_new_mode", "a_new_mode"], /* a mode this page has no record for is shown as stored, so nothing is hidden */
      [null, NOT_AVAILABLE], ["", NOT_AVAILABLE],
    ];
    for (const [mailMode, shown] of named) {
      harness.routes[ENVIRONMENT] = () => json(environment({ mailMode }));
      mount(tabUrl("overview"));
      await waitFor(() => expect(text("api-admin-fact-environment-mail-mode")).toBe(shown));
      cleanup();
    }
  });

  it("an active integration is offered Switch off and Suspend", async () => {
    harness.routes[`GET ${INT}`] = () => json({ ...integration({ status: "active" }), keys: [] });
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    expect(screen.getByTestId("api-admin-integration-status-disabled")).toBeTruthy();
    expect(screen.getByTestId("api-admin-integration-status-suspended")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-integration-status-active")).toBeNull();
  });

  it("a missing figure reads Not available; an unusable key, an unconfirmed environment and a failed environment read are said in words", async () => {
    harness.routes[`GET ${INT}`] = () => json({ ...integration({ readLimit: null, activeKeyCount: null, testRecipientDomains: [] }), keys: [] });
    harness.routes[ENVIRONMENT] = () => json(environment({ lock: null, kekUsable: false, kekVersion: null }));
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    expect(text("api-admin-fact-integration-read-limit")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-fact-integration-active-keys")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-fact-integration-test-domains")).toBe(seedBody("common.none"));
    await waitFor(() => expect(text("api-admin-fact-environment-key")).toBe(seedBody("environment.key_unusable")));
    expect(text("api-admin-fact-environment-lock")).toBe(seedBody("environment.not_confirmed"));
    cleanup();
    harness.routes[ENVIRONMENT] = fail;
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-error-environment");
    harness.routes[ENVIRONMENT] = baseRoutes()[ENVIRONMENT];
    click("api-admin-retry-environment");
    await waitFor(() => expect(text("api-admin-fact-environment-mail-mode")).toBe(seedBody("state.mail_dry_run")));
  });

  it("Edit limits starts from the server's figures and sends the change with the reason; a status change names the refusal", async () => {
    harness.routes[`PATCH ${INT}`] = () => json(integration());
    harness.routes[`POST ${INT}/status`] = () => json({ error: "INTAKE_PARTNER_NOT_ACTIVE", message: "partner not active" }, 409);
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    click("api-admin-integration-edit-limits");
    expect((screen.getByTestId("api-admin-input-integration-limits-read-limit") as HTMLInputElement).value).toBe("600");
    expect((screen.getByTestId("api-admin-input-integration-limits-claim-window") as HTMLInputElement).value).toBe("60");
    expect((screen.getByTestId("api-admin-input-integration-limits-test-domains") as HTMLTextAreaElement).value).toBe("northwind.example");
    type("api-admin-input-integration-limits-claim-window", "6");
    type("api-admin-dialog-integration-limits-reason", "Shorter window agreed");
    click("api-admin-dialog-integration-limits-submit");
    expect(text("api-admin-dialog-integration-limits-problem")).toBe(seedBody("integration.claim_window_invalid"));
    type("api-admin-input-integration-limits-write-limit", "0");
    click("api-admin-dialog-integration-limits-submit");
    expect(text("api-admin-dialog-integration-limits-problem")).toBe(seedBody("integration.limits_invalid"));
    expect(writes()).toEqual([]);
    type("api-admin-input-integration-limits-write-limit", "120");
    type("api-admin-input-integration-limits-claim-window", "30");
    click("api-admin-dialog-integration-limits-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({
      method: "PATCH", url: INT,
      body: {
        readLimit: 600, writeLimit: 120, rateWindowSeconds: 60, invitationsPerDay: 200, openBatchesMax: 2, claimWindowDays: 30,
        testRecipientDomains: ["northwind.example"], reason: "Shorter window agreed",
      },
    });
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-integration-limits-title")).toBeNull());

    click("api-admin-integration-status-active");
    expect(text("api-admin-dialog-integration-status-title")).toBe(seedTitle("integration.activate"));
    type("api-admin-dialog-integration-status-reason", "Key issued");
    click("api-admin-dialog-integration-status-submit");
    const problem = await screen.findByTestId("api-admin-dialog-integration-status-problem");
    expect(problem.textContent).toContain(seedBody("refusal.intake_partner_not_active"));
    expect(writes()[1]).toEqual({ method: "POST", url: `${INT}/status`, body: { status: "active", reason: "Key issued" } });
  });

  it("a live integration has no test domains to edit, and none are sent", async () => {
    harness.routes[`GET ${INT}`] = () => json({ ...integration({ mode: "live", testRecipientDomains: [] }), keys: [] });
    harness.routes[`PATCH ${INT}`] = () => json(integration({ mode: "live" }));
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration-limits");
    click("api-admin-integration-edit-limits");
    expect(screen.queryByTestId("api-admin-input-integration-limits-test-domains")).toBeNull();
    type("api-admin-dialog-integration-limits-reason", "No change");
    click("api-admin-dialog-integration-limits-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(Object.keys(writes()[0].body as object)).not.toContain("testRecipientDomains");
  });
});

describe("the Companies and Failed sends tabs", () => {
  it("Companies: rows, a name that is no longer kept, the state filter, and Send again for a failed send", async () => {
    harness.routes[`POST ${INT}/companies/lnk_2/retry-send`] = () => json({ ok: true });
    mount(tabUrl("companies"));
    await screen.findByTestId("api-admin-company-row-lnk_1");
    expect(text("api-admin-company-ref-lnk_1")).toBe("NW-0001");
    expect(text("api-admin-company-name-lnk_1")).toBe("Acme Robotics");
    expect(text("api-admin-chip-company-state-lnk_1")).toBe("Invited");
    expect(text("api-admin-chip-company-send-lnk_1")).toBe(seedBody("state.send_handed_off"));
    expect(text("api-admin-company-cofounders-lnk_1")).toBe("2");
    expect(text("api-admin-company-resends-lnk_1")).toBe("1");
    expect(text("api-admin-company-deadline-lnk_1")).not.toBe(NOT_AVAILABLE);
    expect(text("api-admin-company-deadline-lnk_1")).toContain("2026");
    expect(text("api-admin-company-name-lnk_2")).toBe(seedBody("companies.name_not_kept"));
    expect(text("api-admin-chip-company-state-lnk_2")).toBe("Expired");
    expect(text("api-admin-chip-company-send-lnk_2")).toBe("Failed");
    expect(screen.queryByTestId("api-admin-company-retry-lnk_1")).toBeNull(); /* only a failed send can be sent again */

    click("api-admin-company-retry-lnk_2");
    expect(text("api-admin-dialog-company-retry-title")).toBe(seedTitle("companies.retry_send"));
    type("api-admin-dialog-company-retry-reason", "Mail settings corrected");
    click("api-admin-dialog-company-retry-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({ method: "POST", url: `${INT}/companies/lnk_2/retry-send`, body: { reason: "Mail settings corrected" } });

    const options = Array.from((screen.getByTestId("api-admin-select-companies-state") as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options).toEqual(["All states", "Invited", "Held", "Accepted", "Declined", "Expired", "Revoked"]);
    type("api-admin-select-companies-state", "expired");
    await waitFor(() => expect(screen.queryByTestId("api-admin-company-row-lnk_1")).toBeNull());
    await screen.findByTestId("api-admin-company-row-lnk_2");
    expect(harness.calls.some((c) => c.url === `${INT}/companies?state=expired`)).toBe(true);
  });

  it("Companies: counts and dates the server did not answer read Not available", async () => {
    harness.routes[`GET ${INT}/companies`] = () => json({
      items: [company({ coFounderCount: null, resendCount: null, claimDeadlineAt: null, invitationSendState: null })], total: 1,
    });
    mount(tabUrl("companies"));
    await screen.findByTestId("api-admin-company-row-lnk_1");
    expect(text("api-admin-company-cofounders-lnk_1")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-company-resends-lnk_1")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-company-deadline-lnk_1")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-chip-company-send-lnk_1")).toBe(NOT_AVAILABLE);
  });

  it("a failed co-founder email after the founder has signed in is listed under Failed sends, counted, and offered Send again", async () => {
    /* the founder claimed, so the founder's own send is cancelled; two co-founder emails failed */
    const claimed = company({ linkId: "lnk_3", companyId: "co_3", externalRef: "NW-0003", state: "accepted", invitationSendState: "cancelled", failedCofounderSends: 2 });
    harness.routes[`GET ${INT}/companies`] = () => json({ items: [company(), claimed], total: 2 });
    harness.routes[`POST ${INT}/companies/lnk_3/retry-send`] = () => json({ ok: true });
    mount(tabUrl("failed_sends"));
    await screen.findByTestId("api-admin-company-row-lnk_3");
    expect(screen.queryByTestId("api-admin-company-row-lnk_1")).toBeNull(); /* no failed email of either kind */
    expect(text("api-admin-chip-company-send-lnk_3")).toBe(seedBody("state.send_cancelled"));
    expect(text("api-admin-company-cofounder-failed-lnk_3")).toBe("Co-founder emails failed: 2");
    click("api-admin-company-retry-lnk_3");
    type("api-admin-dialog-company-retry-reason", "Mail settings corrected");
    click("api-admin-dialog-company-retry-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({ method: "POST", url: `${INT}/companies/lnk_3/retry-send`, body: { reason: "Mail settings corrected" } });
    cleanup();

    /* the Companies tab shows the same count and the same button; a company with none shows neither */
    mount(tabUrl("companies"));
    await screen.findByTestId("api-admin-company-row-lnk_3");
    expect(text("api-admin-company-cofounder-failed-lnk_3")).toBe("Co-founder emails failed: 2");
    expect(screen.getByTestId("api-admin-company-retry-lnk_3")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-company-cofounder-failed-lnk_1")).toBeNull();
    expect(screen.queryByTestId("api-admin-company-retry-lnk_1")).toBeNull();
  });

  it("a co-founder count the server did not answer reads Not available, never none, and is not offered Send again on its own", async () => {
    for (const failedCofounderSends of [undefined, null, "2", -1, 1.5]) {
      harness.routes[`GET ${INT}/companies`] = () => json({ items: [company({ failedCofounderSends })], total: 1 });
      mount(tabUrl("companies"));
      await screen.findByTestId("api-admin-company-row-lnk_1");
      expect(text("api-admin-company-cofounder-failed-lnk_1")).toBe(`Co-founder emails failed: ${NOT_AVAILABLE}`);
      expect(screen.queryByTestId("api-admin-company-retry-lnk_1")).toBeNull();
      cleanup();
      mount(tabUrl("failed_sends"));
      await screen.findByTestId("api-admin-empty-failed-sends");
      cleanup();
    }
  });

  it("Send again refused: nothing to retry is said in the seeded words; any other refusal shows the server's own message", async () => {
    harness.routes[`POST ${INT}/companies/lnk_2/retry-send`] = () => json({ ok: false, error: "NOTHING_TO_RETRY", message: "server words" }, 409);
    mount(tabUrl("failed_sends"));
    await screen.findByTestId("api-admin-company-row-lnk_2");
    click("api-admin-company-retry-lnk_2");
    type("api-admin-dialog-company-retry-reason", "Mailbox restored");
    click("api-admin-dialog-company-retry-submit");
    const problem = await screen.findByTestId("api-admin-dialog-company-retry-problem");
    expect(problem.textContent).toBe(
      "There is no failed email to send again" +
      "Neither the founder invitation nor any co-founder invitation is currently marked as failed. Reload the page to see the latest delivery status.",
    );
    expect(screen.queryByTestId("api-admin-dialog-company-retry-problem-detail")).toBeNull();

    harness.routes[`POST ${INT}/companies/lnk_2/retry-send`] = () =>
      json({ ok: false, error: "VALIDATION_FAILED", field: "reason", message: "Write the reason without an email address." }, 400);
    click("api-admin-dialog-company-retry-submit");
    await waitFor(() => expect(text("api-admin-dialog-company-retry-problem-detail")).toBe("Write the reason without an email address."));
    expect(screen.getByTestId("api-admin-dialog-company-retry-problem").textContent).toContain(seedBody("common.save_failed"));
  });

  it("Failed sends: the same list preset to the failed send state, with Send again and its own empty state", async () => {
    harness.routes[`POST ${INT}/companies/lnk_2/retry-send`] = () => json({ ok: true });
    mount(tabUrl("failed_sends"));
    await screen.findByTestId("api-admin-company-row-lnk_2");
    expect(screen.queryByTestId("api-admin-company-row-lnk_1")).toBeNull();
    expect(screen.queryByTestId("api-admin-select-companies-state")).toBeNull();
    expect(text("api-admin-heading-failed-sends-list")).toBe(seedTitle("failed_sends.list"));
    click("api-admin-company-retry-lnk_2");
    type("api-admin-dialog-company-retry-reason", "Mailbox restored");
    click("api-admin-dialog-company-retry-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].url).toBe(`${INT}/companies/lnk_2/retry-send`);
    cleanup();

    harness.routes[`GET ${INT}/companies`] = () => json({ items: [company()], total: 1 });
    mount(tabUrl("failed_sends"));
    expect((await screen.findByTestId("api-admin-empty-failed-sends")).textContent).toBe(seedBody("failed_sends.empty"));
    expect(screen.queryByTestId("api-admin-text-failed-sends-partial")).toBeNull();
    cleanup();

    /* a list the server answered only in part is said to be incomplete */
    harness.routes[`GET ${INT}/companies`] = () => json({ items: [company()], total: 40 });
    mount(tabUrl("failed_sends"));
    expect((await screen.findByTestId("api-admin-text-failed-sends-partial")).textContent).toBe(
      "Only 1 of 40 companies were read, so this list is incomplete. Choose a state to narrow it.",
    );
  });
});

describe("the Batches, Held operations and Activity tabs", () => {
  it("Batches: the five counts of each batch, a batch still running, and a missing count as Not available", async () => {
    mount(tabUrl("batches"));
    await screen.findByTestId("api-admin-batch-row-b_1");
    expect(["accepted", "invited", "refused", "held", "pending"].map((n) => text(`api-admin-batch-${n}-b_1`))).toEqual(["40", "30", "4", "1", "5"]);
    expect(text("api-admin-chip-batch-state-b_1")).toBe("Running");
    expect(screen.getByTestId("api-admin-batch-row-b_1").textContent).toContain(seedBody("batches.not_completed"));
    cleanup();
    harness.routes[`GET ${INT}/batches`] = () => json({ items: [{ id: "b_2", state: "complete", counts: null, createdAt: T0, completedAt: T1 }], total: 1 });
    mount(tabUrl("batches"));
    await screen.findByTestId("api-admin-batch-row-b_2");
    for (const n of ["accepted", "invited", "refused", "held", "pending"]) expect(text(`api-admin-batch-${n}-b_2`)).toBe(NOT_AVAILABLE);
    expect(screen.getByTestId("api-admin-batch-row-b_2").textContent).not.toContain(seedBody("batches.not_completed"));
  });

  it("Batches and Held operations: when the server lists fewer than it counts, the page says the list is incomplete", async () => {
    mount(tabUrl("batches"));
    await screen.findByTestId("api-admin-batch-row-b_1");
    expect(screen.queryByTestId("api-admin-text-batches-partial")).toBeNull();
    cleanup();
    const batch = (id: string) => ({ id, state: "complete", counts: { accepted: 1, invited: 1, refused: 0, held: 0, pending: 0 }, createdAt: T0, completedAt: T1 });
    harness.routes[`GET ${INT}/batches`] = () => json({ items: [batch("b_7"), batch("b_8")], total: 612 });
    mount(tabUrl("batches"));
    expect((await screen.findByTestId("api-admin-text-batches-partial")).textContent).toBe(
      "Only the newest 2 of 612 batches are shown, so this list is incomplete. The partner can read an older batch with its batch id.",
    );
    expect(screen.getByTestId("api-admin-batch-row-b_8")).toBeTruthy();
    cleanup();
    /* no row read but a count above zero is an incomplete list, not "No batch has been sent" */
    harness.routes[`GET ${INT}/batches`] = () => json({ items: [], total: 3 });
    mount(tabUrl("batches"));
    await screen.findByTestId("api-admin-text-batches-partial");
    expect(screen.queryByTestId("api-admin-empty-batches")).toBeNull();
    cleanup();

    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-held-row-op_1");
    expect(screen.queryByTestId("api-admin-text-held-partial")).toBeNull();
    cleanup();
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({
      items: [{ id: "op_1", operation: "POST /companies", idempotencyKey: "idem-1", state: "held", companyId: null, holdReason: "ANSWER_NOT_STORED", parentOperationId: null, batchOrdinal: null, attempts: 1, createdAt: T0, updatedAt: T1 }],
      total: 501,
    });
    mount(tabUrl("held"));
    expect((await screen.findByTestId("api-admin-text-held-partial")).textContent).toBe(
      "Only the newest 1 of 501 held operations are shown, so this list is incomplete. Decide the ones shown, then reload the page to see the rest.",
    );
    expect(screen.getByTestId("api-admin-held-row-op_1")).toBeTruthy();
    cleanup();
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({ items: [], total: 2 });
    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-text-held-partial");
    expect(screen.queryByTestId("api-admin-empty-held")).toBeNull();
  });

  it("Held operations: reconcile and refuse each send the reason; nothing to reconcile is said in plain words", async () => {
    harness.routes[`POST ${INT}/operations/op_1/reconcile`] = () => json({ error: "NOTHING_TO_RECONCILE", message: "nothing" }, 409);
    harness.routes[`POST ${INT}/operations/op_1/refuse`] = () => json({ ok: true });
    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-held-row-op_1");
    /* what was asked for and why it is held are named in plain words, never as the stored words */
    expect(text("api-admin-held-operation-op_1")).toBe("Send a company");
    expect(text("api-admin-held-why-op_1")).toBe("The answer could not be saved");
    expect(screen.getByTestId("api-admin-held-row-op_1").textContent).not.toMatch(/POST|ANSWER_NOT_STORED/);
    click("api-admin-held-reconcile-op_1");
    expect(text("api-admin-dialog-held-action-title")).toBe(seedTitle("held.reconcile"));
    type("api-admin-dialog-held-action-reason", "Company exists");
    click("api-admin-dialog-held-action-submit");
    expect((await screen.findByTestId("api-admin-dialog-held-action-problem")).textContent).toContain(seedBody("refusal.nothing_to_reconcile"));
    click("api-admin-dialog-held-action-cancel");
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-held-action-title")).toBeNull());
    click("api-admin-held-refuse-op_1");
    expect(text("api-admin-dialog-held-action-title")).toBe(seedTitle("held.refuse"));
    type("api-admin-dialog-held-action-reason", "Partner will send it again");
    click("api-admin-dialog-held-action-submit");
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map((w) => [w.method, w.url, w.body])).toEqual([
      ["POST", `${INT}/operations/op_1/reconcile`, { reason: "Company exists" }],
      ["POST", `${INT}/operations/op_1/refuse`, { reason: "Partner will send it again" }],
    ]);
  });

  it("Held operations: the company's name and the partner's own id beside the id when the server sends them; only the id otherwise", async () => {
    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-held-row-op_1");
    expect(text("api-admin-held-company-name-op_1")).toBe("Northwind Robotics");
    expect(text("api-admin-held-company-ref-op_1")).toBe(`${seedTitle("companies.external_ref")}: NW-0009`);
    expect(text("api-admin-held-company-id-op_1")).toBe("co_9");
    cleanup();

    const held = (over: Record<string, unknown>) => ({
      id: "op_1", operation: "POST /company-batches", idempotencyKey: "idem-1", state: "held", companyId: "co_9", holdReason: "ITEM_FAILED",
      parentOperationId: null, batchOrdinal: null, attempts: 1, createdAt: T0, updatedAt: T1, ...over,
    });
    /* no link row, or a company that is no longer kept: the server answers null, and an older server answers neither field */
    for (const over of [{ companyName: null, externalRef: null }, {}, { companyName: "", externalRef: 7 }]) {
      harness.routes[`GET ${INT}/operations?state=held`] = () => json({ items: [held(over)], total: 1 });
      mount(tabUrl("held"));
      await screen.findByTestId("api-admin-held-row-op_1");
      expect(screen.queryByTestId("api-admin-held-company-name-op_1")).toBeNull();
      expect(screen.queryByTestId("api-admin-held-company-ref-op_1")).toBeNull();
      expect(text("api-admin-held-company-id-op_1")).toBe("co_9");
      expect(text("api-admin-held-operation-op_1")).toBe("Send a batch of companies");
      expect(text("api-admin-held-why-op_1")).toBe("The company could not be finished");
      cleanup();
    }

    /* a company that is no longer kept still has the partner's own id: the name is left out and the id stays */
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({ items: [held({ companyName: null, externalRef: "NW-0009" })], total: 1 });
    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-held-row-op_1");
    expect(screen.queryByTestId("api-admin-held-company-name-op_1")).toBeNull();
    expect(text("api-admin-held-company-ref-op_1")).toBe(`${seedTitle("companies.external_ref")}: NW-0009`);
    cleanup();

    /* no company at all, no reason, and words this page has no record for: None, Not available, and the words as stored */
    harness.routes[`GET ${INT}/operations?state=held`] = () => json({
      items: [held({ companyId: null, holdReason: null, operation: "POST /something-new" }), held({ id: "op_2", holdReason: "A_NEW_REASON" })], total: 2,
    });
    mount(tabUrl("held"));
    await screen.findByTestId("api-admin-held-row-op_1");
    expect(text("api-admin-held-company-id-op_1")).toBe(seedBody("common.none"));
    expect(text("api-admin-held-why-op_1")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-held-operation-op_1")).toBe("POST /something-new");
    expect(text("api-admin-held-why-op_2")).toBe("A_NEW_REASON");
  });

  const activityRow = (n: number, over: Record<string, unknown> = {}) => ({
    id: `a_${n}`, keyId: "pk_1", operationId: null, requestId: `r_${n}`, actorKind: "integration_key", actorId: null, action: n % 2 ? "company.create" : "POST request", targetKind: null,
    targetId: null, outcome: n % 2 ? "allowed" : "refused", httpStatus: n % 2 ? 200 : 403, reasonCode: n % 2 ? null : "SCOPE_MISSING",
    safeDetail: { n }, createdAt: T1, ...over,
  });

  it("Activity: the redacted detail as the server stores it, and older pages by cursor", async () => {
    harness.routes[`GET ${INT}/activity?limit=50`] = () => json({ items: Array.from({ length: 50 }, (_v, i) => activityRow(100 - i)), total: 51 });
    harness.routes[`GET ${INT}/activity?limit=50&before=a_51`] = () => json({ items: [activityRow(50)], total: 51 });
    mount(tabUrl("activity"));
    await screen.findByTestId("api-admin-activity-row-a_100");
    expect(text("api-admin-activity-detail-a_100")).toBe('{"n":100}');
    /* who acted and the outcome are named in plain words; a value the page has no record for is shown as recorded */
    expect(text("api-admin-activity-outcome-a_100")).toBe("Refused");
    expect(text("api-admin-activity-outcome-a_99")).toBe("Allowed");
    expect(text("api-admin-activity-actor-a_100")).toBe("Key");
    expect(text("api-admin-activity-action-a_100")).toBe("Write request");
    expect(text("api-admin-activity-action-a_99")).toBe("Send a company");
    expect(screen.getByTestId("api-admin-activity-row-a_99").textContent).not.toContain("company.create");
    expect(screen.getByTestId("api-admin-activity-row-a_100").textContent).toContain("403 SCOPE_MISSING");
    expect(screen.getByTestId("api-admin-activity-row-a_100").textContent).toContain("pk_1");
    expect(screen.queryByTestId("api-admin-text-activity-end")).toBeNull();
    click("api-admin-activity-older");
    await screen.findByTestId("api-admin-activity-row-a_50");
    expect(screen.getByTestId("api-admin-activity-row-a_100")).toBeTruthy(); /* the newer rows stay */
    expect(text("api-admin-text-activity-end")).toBe(seedBody("activity.end"));
    expect(screen.queryByTestId("api-admin-activity-older")).toBeNull();
    expect(harness.calls.filter((c) => c.url.includes("/activity")).map((c) => c.url)).toEqual([`${INT}/activity?limit=50`, `${INT}/activity?limit=50&before=a_51`]);
  });

  it("Activity: a first page shorter than a page is the end; a failed older page is an error with retry and the rows read stay", async () => {
    mount(tabUrl("activity"));
    await screen.findByTestId("api-admin-activity-row-a_2");
    expect(text("api-admin-activity-detail-a_2")).toBe('{"externalRef":"NW-0001"}');
    expect(text("api-admin-text-activity-end")).toBe(seedBody("activity.end"));
    expect(screen.queryByTestId("api-admin-activity-older")).toBeNull();
    cleanup();

    const admin = { keyId: null, actorKind: "admin", actorId: "admin_1", outcome: "allowed", httpStatus: 200, reasonCode: null, safeDetail: null };
    harness.routes[`GET ${INT}/activity?limit=50`] = () => json({ items: Array.from({ length: 50 }, (_v, i) => activityRow(50 - i, admin)), total: 60 });
    harness.routes[`GET ${INT}/activity?limit=50&before=a_1`] = fail;
    mount(tabUrl("activity"));
    await screen.findByTestId("api-admin-activity-row-a_50");
    expect(text("api-admin-activity-actor-a_50")).toBe("Administrator");
    expect(screen.getByTestId("api-admin-activity-row-a_50").textContent).toContain("admin_1");
    expect(text("api-admin-activity-detail-a_50")).toBe("");
    expect(screen.getByTestId("api-admin-activity-row-a_50").textContent).toContain("admin_1");
    click("api-admin-activity-older");
    await screen.findByTestId("api-admin-error-activity-older");
    expect(screen.getByTestId("api-admin-activity-row-a_50")).toBeTruthy();
    harness.routes[`GET ${INT}/activity?limit=50&before=a_1`] = () => json({ items: [activityRow(0, admin)], total: 60 });
    click("api-admin-retry-activity-older");
    await screen.findByTestId("api-admin-activity-row-a_0");
    expect(screen.queryByTestId("api-admin-error-activity-older")).toBeNull();
  });
});

describe("every list of the integration page has loading, empty and error states", () => {
  it.each([
    ["companies", "/companies", "companies", "companies.empty"],
    ["failed_sends", "/companies", "failed-sends", "failed_sends.empty"],
    ["batches", "/batches", "batches", "batches.empty"],
    ["held", "/operations?state=held", "held", "held.empty"],
    ["activity", "/activity?limit=50", "activity", "activity.empty"],
  ])("%s", async (tab, path, id, emptyKey) => {
    const route = `GET ${INT}${path}`;
    harness.routes[route] = never;
    mount(tabUrl(tab));
    expect((await screen.findByTestId(`api-admin-loading-${id}`)).textContent).toBe(seedBody("common.loading"));
    cleanup();

    harness.routes[route] = () => json({ items: [], total: 0 });
    mount(tabUrl(tab));
    expect((await screen.findByTestId(`api-admin-empty-${id}`)).textContent).toBe(seedBody(emptyKey));
    cleanup();

    let attempts = 0;
    harness.routes[route] = () => { attempts += 1; return attempts === 1 ? fail() : json({ items: [], total: 0 }); };
    mount(tabUrl(tab));
    const error = await screen.findByTestId(`api-admin-error-${id}`);
    expect(error.textContent).toContain("The server could not be reached");
    expect(error.getAttribute("role")).toBe("alert");
    expect(screen.queryByTestId(`api-admin-empty-${id}`)).toBeNull(); /* a failed read is not an empty list */
    expect(text(`api-admin-retry-${id}`)).toBe("Try again");
    click(`api-admin-retry-${id}`);
    await screen.findByTestId(`api-admin-empty-${id}`);
    cleanup();

    /* an answer without the list shape is an error too, never an empty list */
    harness.routes[route] = () => json({ unexpected: true });
    mount(tabUrl(tab));
    await screen.findByTestId(`api-admin-error-${id}`);
    expect(screen.queryByTestId(`api-admin-empty-${id}`)).toBeNull();
  });
});
