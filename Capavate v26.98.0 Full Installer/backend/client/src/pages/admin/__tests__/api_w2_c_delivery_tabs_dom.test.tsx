/**
 * Partner API hub · Wave 2 · Group C — the Webhooks and Deliveries tabs of one integration, mounted
 * at /admin/partner-integrations?integration=&tab=. Every row and count comes from the faked JSON of
 * W2_INTERFACES section 4; the guidance store answers empty, so every sentence is the seeded wording
 * of its record (migration 0308).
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
import { fmtLocaleDateTime } from "@/lib/format";
import { click, fail, handle, harness, INT, json, mount, never, resetHarness, T1, tabUrl, text, type, writes } from "./api_w1_c_harness";
import { body, delivery, T2, title, webhook } from "./api_w2_c_harness";

const NOT_AVAILABLE = body("common.not_available");
const NONE = body("common.none");
const when = (iso: string) => fmtLocaleDateTime(iso, undefined, undefined, NOT_AVAILABLE);

const WEBHOOKS = `GET ${INT}/webhooks`;
const DELIVERIES = `GET ${INT}/deliveries`;

const webhookRows = () => [
  webhook(),
  webhook({ id: "wh_2", url: "https://events.northwind.example/in", status: "active", activeSigningVersion: 2, pendingSigningVersion: null, verifiedAt: T1, subscribedEvents: ["membership.ending", "membership.ended", "company.expired", "founder.invitation_declined"] }),
  webhook({ id: "wh_3", url: "https://old.northwind.example/in", status: "disabled", activeSigningVersion: 1, pendingSigningVersion: null, verifiedAt: T1, subscribedEvents: [], deliveries: null }),
];

const deliveryRows = () => [
  delivery(),
  delivery({ id: "dl_2", eventId: "evt_2", eventType: "sponsorship.activated", endpointId: "wh_2", status: "delivered", attempts: 1, nextRetryAt: null, lastHttpStatus: 204, lastErrorCode: null, deliveredAt: T1 }),
  delivery({ id: "dl_3", eventId: "evt_3", eventType: "membership.ended", endpointId: "wh_2", status: "dead_letter", attempts: 8, nextRetryAt: null, lastHttpStatus: null, lastErrorCode: "TIMEOUT" }),
  delivery({ id: "dl_4", eventId: "evt_3", eventType: "membership.ended", endpointId: "wh_gone", status: "delivering", attempts: null, nextRetryAt: null, lastHttpStatus: null, lastErrorCode: "SOMETHING_NEW", replayedFromId: "dl_3" }),
];

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
  harness.routes[WEBHOOKS] = () => json({ items: webhookRows(), total: 3 });
  harness.routes[DELIVERIES] = () => json({ items: deliveryRows(), total: 4 });
});
afterEach(() => cleanup());

describe("the Webhooks tab", () => {
  it("is a tab of the integration page, named by its record, and is mounted only when chosen", async () => {
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration");
    expect(text("api-admin-tab-webhooks")).toBe(title("webhooks.tab"));
    expect(screen.queryByTestId("api-admin-webhooks")).toBeNull();
    expect(harness.calls.some((c) => c.url.includes("/webhooks"))).toBe(false);
    click("api-admin-tab-webhooks");
    await screen.findByTestId("api-admin-webhooks");
    expect(window.location.search).toContain("tab=webhooks");
  });

  it("has loading, error (with retry) and empty states, and says who registers a destination and how an address is checked", async () => {
    harness.routes[WEBHOOKS] = never;
    mount(tabUrl("webhooks"));
    expect((await screen.findByTestId("api-admin-loading-webhooks")).textContent).toBe(body("common.loading"));
    expect(text("api-admin-heading-webhooks-list")).toBe(title("webhooks.list"));
    expect(text("api-admin-text-webhooks-register-note")).toBe(body("webhooks.register_note"));
    expect(text("api-admin-text-webhooks-address-rules")).toBe(body("webhooks.address_rules"));
    cleanup();
    harness.routes[WEBHOOKS] = fail;
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-error-webhooks");
    harness.routes[WEBHOOKS] = () => json({ items: [], total: 0 });
    click("api-admin-retry-webhooks");
    expect((await screen.findByTestId("api-admin-empty-webhooks")).textContent).toBe(body("webhooks.empty"));
  });

  it("lists each destination with its status, events in plain words, signing versions, approval and delivery counts", async () => {
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    expect(text("api-admin-webhook-url-wh_1")).toBe("https://hooks.northwind.example/capavate");
    expect(text("api-admin-webhook-id-wh_1")).toBe("wh_1");
    expect(text("api-admin-chip-webhook-status-wh_1")).toBe(body("state.webhook_pending"));
    expect(text("api-admin-webhook-events-wh_1")).toBe(`${body("state.event_founder_invitation_accepted")}${body("state.event_sponsorship_activated")}`);
    expect(text("api-admin-webhook-active-version-wh_1")).toBe(`${title("webhooks.active_version")}: ${NONE}`);
    expect(text("api-admin-webhook-pending-version-wh_1")).toBe(`${title("webhooks.pending_version")}: 1`);
    expect(text("api-admin-webhook-approved-wh_1")).toBe(body("webhooks.not_approved"));
    expect(text("api-admin-webhook-queued-wh_1")).toBe(`${title("webhooks.count_queued")}: 3`);
    expect(text("api-admin-webhook-delivering-wh_1")).toBe(`${title("webhooks.count_delivering")}: 1`);
    expect(text("api-admin-webhook-delivered-wh_1")).toBe(`${title("webhooks.count_delivered")}: 40`);
    expect(text("api-admin-webhook-deadLetter-wh_1")).toBe(`${title("webhooks.count_dead_letter")}: 2`);

    expect(text("api-admin-chip-webhook-status-wh_2")).toBe(body("state.webhook_active"));
    expect(text("api-admin-webhook-events-wh_2")).toBe(
      `${body("state.event_membership_ending")}${body("state.event_membership_ended")}${body("state.event_company_expired")}${body("state.event_founder_invitation_declined")}`,
    );
    expect(text("api-admin-webhook-active-version-wh_2")).toBe(`${title("webhooks.active_version")}: 2`);
    expect(text("api-admin-webhook-pending-version-wh_2")).toBe(`${title("webhooks.pending_version")}: ${NONE}`);
    expect(text("api-admin-webhook-approved-wh_2")).toBe(when(T1));

    /* a destination with no events and no counts says so; a count that was not sent is not shown as zero */
    expect(text("api-admin-chip-webhook-status-wh_3")).toBe(body("state.webhook_disabled"));
    expect(text("api-admin-webhook-events-wh_3")).toBe(NONE);
    expect(text("api-admin-webhook-queued-wh_3")).toBe(`${title("webhooks.count_queued")}: ${NOT_AVAILABLE}`);
  });

  it("no signing secret is on the page", async () => {
    harness.routes[WEBHOOKS] = () => json({ items: [{ ...webhook(), signingSecret: "whsec_not_for_the_page", secretCiphertext: "c2VjcmV0" }], total: 1 });
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    const page = document.body.textContent ?? "";
    expect(page).not.toContain("whsec_not_for_the_page");
    expect(page).not.toContain("c2VjcmV0");
  });

  it("says the list is incomplete when the server holds more than it sent", async () => {
    harness.routes[WEBHOOKS] = () => json({ items: webhookRows(), total: 7 });
    mount(tabUrl("webhooks"));
    expect((await screen.findByTestId("api-admin-text-webhooks-partial")).textContent).toBe(body("webhooks.partial", { shown: 3, total: 7 }));
  });

  it("offers Activate for a waiting or disabled destination and Disable for a waiting or active one, and nothing else", async () => {
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    const offered = (id: string) => ["activate", "disable"].filter((k) => screen.queryByTestId(`api-admin-webhook-${k}-${id}`) !== null);
    expect(offered("wh_1")).toEqual(["activate", "disable"]);
    expect(offered("wh_2")).toEqual(["disable"]);
    expect(offered("wh_3")).toEqual(["activate"]);
    expect(text("api-admin-webhook-activate-wh_1")).toBe(title("webhooks.activate"));
    expect(text("api-admin-webhook-disable-wh_1")).toBe(title("webhooks.disable"));
    /* PIN MOVE (Group C, R-C-23): Send test event is offered beside Activate/Disable and disabled on disabled endpoints. */
    expect((screen.getByTestId("api-admin-webhook-test-wh_1") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("api-admin-webhook-test-wh_2") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("api-admin-webhook-test-wh_3") as HTMLButtonElement).disabled).toBe(true);
    expect(text("api-admin-webhook-test-wh_1")).toBe(title("webhooks.send_test"));
  });

  it("renders lastTest states, refetches lastTest after a failed activation, and runs Send test event", async () => {
    let failedOnce = false;
    harness.routes[WEBHOOKS] = () => json({
      items: [
        webhook({
          id: "wh_1",
          lastTest: failedOnce
            ? { outcome: "failed", signingVersion: 1, requestedAt: T1, finishedAt: T1, httpStatus: 503, errorCode: "HTTP_5XX" }
            : null,
        }),
        webhook({
          id: "wh_2",
          status: "active",
          activeSigningVersion: 2,
          pendingSigningVersion: null,
          verifiedAt: T1,
          lastTest: { outcome: "delivered", signingVersion: 2, requestedAt: T1, finishedAt: T1, httpStatus: 204, errorCode: null },
        }),
        webhook({
          id: "wh_3",
          status: "pending",
          lastTest: { outcome: "in_progress", signingVersion: 1, requestedAt: T1, finishedAt: null, httpStatus: null, errorCode: null },
        }),
        /* Phase 5a fold (review C 4): an unmapped stored code in plain words; "Not available" only with no code */
        webhook({ id: "wh_4", lastTest: { outcome: "failed", signingVersion: 1, requestedAt: T1, finishedAt: T1, httpStatus: null, errorCode: "TLS_HANDSHAKE_ODD" } }),
        webhook({ id: "wh_5", lastTest: { outcome: "failed", signingVersion: 1, requestedAt: T1, finishedAt: T1, httpStatus: null, errorCode: null } }),
      ],
      total: 5,
    });
    harness.routes[`POST ${INT}/webhooks/wh_1/activate`] = () => {
      failedOnce = true;
      return json({ ok: false, error: "WEBHOOK_PROBE_FAILED", message: "Probe failed" }, 409);
    };
    harness.routes[`POST ${INT}/webhooks/wh_2/test`] = () => json(webhook({ id: "wh_2", status: "active" }));
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    expect(text("api-admin-webhook-last-test-wh_1")).toBe(body("webhooks.not_tested"));
    expect(text("api-admin-webhook-last-test-wh_2")).toBe(body("webhooks.delivered", { date: when(T1), n: 2 }));
    expect(text("api-admin-webhook-last-test-wh_3")).toBe(body("webhooks.testing"));
    expect(text("api-admin-webhook-last-test-wh_4")).toBe(body("webhooks.failed", { reason: "tls handshake odd" }));
    expect(text("api-admin-webhook-last-test-wh_5")).toBe(body("webhooks.failed", { reason: body("common.not_available") }));

    click("api-admin-webhook-activate-wh_1");
    type("api-admin-dialog-webhook-action-reason", "Verify receiver");
    click("api-admin-dialog-webhook-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-webhook-action-problem")).toBe(`${title("refusal.webhook_probe_failed")}${body("refusal.webhook_probe_failed")}`));
    await waitFor(() => expect(text("api-admin-webhook-last-test-wh_1")).toBe(body("webhooks.failed", { reason: body("state.delivery_error_http_5xx") })));
    click("api-admin-dialog-webhook-action-cancel");

    click("api-admin-webhook-test-wh_2");
    expect(text("api-admin-dialog-webhook-action-title")).toBe(title("webhooks.send_test"));
    type("api-admin-dialog-webhook-action-reason", "Diagnostic probe");
    click("api-admin-dialog-webhook-action-submit");
    await waitFor(() => expect(writes().at(-1)).toEqual({ method: "POST", url: `${INT}/webhooks/wh_2/test`, body: { reason: "Diagnostic probe" } }));
  });

  it("Activate sends the reason and shows the destination as active afterwards", async () => {
    let active = false;
    harness.routes[WEBHOOKS] = () => json({ items: [webhook(active ? { status: "active", activeSigningVersion: 1, pendingSigningVersion: null, verifiedAt: T1 } : {})], total: 1 });
    harness.routes[`POST ${INT}/webhooks/wh_1/activate`] = () => { active = true; return json(webhook({ status: "active" })); };
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    click("api-admin-webhook-activate-wh_1");
    expect(text("api-admin-dialog-webhook-action-title")).toBe(title("webhooks.activate"));
    expect(text("api-admin-dialog-webhook-action-description")).toBe(body("webhooks.activate"));
    expect(text("api-admin-webhook-action-url")).toBe("https://hooks.northwind.example/capavate");
    click("api-admin-dialog-webhook-action-submit");
    expect(text("api-admin-dialog-webhook-action-problem")).toBe(body("common.reason_required"));
    expect(writes()).toEqual([]);
    type("api-admin-dialog-webhook-action-reason", "Address confirmed with the partner");
    click("api-admin-dialog-webhook-action-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/webhooks/wh_1/activate`, body: { reason: "Address confirmed with the partner" } }]));
    await waitFor(() => expect(text("api-admin-chip-webhook-status-wh_1")).toBe(body("state.webhook_active")));
    expect(text("api-admin-webhook-approved-wh_1")).toBe(when(T1));
  });

  it("a refused address is explained: the refusal record, and under it the server's sentence naming the kind of address", async () => {
    const served = "The webhook host name resolves to an address on a private network, so the endpoint was not activated. Ask the partner for a public address.";
    harness.routes[`POST ${INT}/webhooks/wh_1/activate`] = () => json({ ok: false, error: "WEBHOOK_ADDRESS_REFUSED", message: served }, 409);
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    click("api-admin-webhook-activate-wh_1");
    expect(screen.queryByTestId("api-admin-webhook-address-class")).toBeNull();
    type("api-admin-dialog-webhook-action-reason", "Address confirmed with the partner");
    click("api-admin-dialog-webhook-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-webhook-action-problem")).toBe(`${title("refusal.webhook_address_refused")}${body("refusal.webhook_address_refused")}`));
    expect(text("api-admin-webhook-address-class")).toBe(served);
    expect(text("api-admin-chip-webhook-status-wh_1")).toBe(body("state.webhook_pending"));
    /* the sentence does not outlive the dialog: opening another action starts clean */
    click("api-admin-dialog-webhook-action-cancel");
    click("api-admin-webhook-disable-wh_1");
    expect(screen.queryByTestId("api-admin-webhook-address-class")).toBeNull();
  });

  it("any other refusal shows its own record and no address sentence", async () => {
    harness.routes[`POST ${INT}/webhooks/wh_3/activate`] = () => json({ ok: false, error: "WEBHOOK_NOT_PENDING", message: "served" }, 409);
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_3");
    click("api-admin-webhook-activate-wh_3");
    type("api-admin-dialog-webhook-action-reason", "Trying again");
    click("api-admin-dialog-webhook-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-webhook-action-problem")).toBe(`${title("refusal.webhook_not_pending")}${body("refusal.webhook_not_pending")}`));
    expect(screen.queryByTestId("api-admin-webhook-address-class")).toBeNull();
  });

  it("Disable sends the reason", async () => {
    harness.routes[`POST ${INT}/webhooks/wh_2/disable`] = () => json(webhook({ id: "wh_2", status: "disabled" }));
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_2");
    click("api-admin-webhook-disable-wh_2");
    expect(text("api-admin-dialog-webhook-action-title")).toBe(title("webhooks.disable"));
    expect(text("api-admin-dialog-webhook-action-description")).toBe(body("webhooks.disable"));
    type("api-admin-dialog-webhook-action-reason", "Partner asked us to stop");
    click("api-admin-dialog-webhook-action-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/webhooks/wh_2/disable`, body: { reason: "Partner asked us to stop" } }]));
  });

  it("every column and control has its help", async () => {
    mount(tabUrl("webhooks"));
    await screen.findByTestId("api-admin-webhook-row-wh_1");
    /* PIN MOVE (Group C, R-C-23): Send test event header help added alongside Activate and Disable. */
    for (const [id, key] of [["address", "address"], ["status", "status"], ["events", "events"], ["signing", "signing"], ["approved", "approved"], ["deliveries", "deliveries"], ["activate", "activate"], ["disable", "disable"], ["send-test", "send_test"]]) {
      click(`api-admin-help-webhooks-${id}-toggle`);
      expect(text(`api-admin-help-webhooks-${id}-text`)).toBe(body(`webhooks.${key}`));
    }
  });
});

describe("the Deliveries tab", () => {
  it("is a tab of the integration page and has loading, error (with retry) and empty states", async () => {
    harness.routes[DELIVERIES] = never;
    mount(tabUrl("deliveries"));
    expect((await screen.findByTestId("api-admin-loading-deliveries")).textContent).toBe(body("common.loading"));
    expect(text("api-admin-tab-deliveries")).toBe(title("deliveries.tab"));
    expect(text("api-admin-heading-deliveries-list")).toBe(title("deliveries.list"));
    cleanup();
    harness.routes[DELIVERIES] = fail;
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-error-deliveries");
    harness.routes[DELIVERIES] = () => json({ items: [], total: 0 });
    click("api-admin-retry-deliveries");
    expect((await screen.findByTestId("api-admin-empty-deliveries")).textContent).toBe(body("deliveries.empty"));
  });

  it("lists each delivery with its event, destination, state, tries, next try, last answer and the failure in plain words", async () => {
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-delivery-row-dl_1");
    await screen.findByTestId("api-admin-delivery-endpoint-url-dl_1");
    expect(text("api-admin-delivery-event-dl_1")).toBe(body("state.event_founder_invitation_accepted"));
    expect(text("api-admin-delivery-event-id-dl_1")).toBe("evt_1");
    expect(text("api-admin-delivery-endpoint-url-dl_1")).toBe("https://hooks.northwind.example/capavate");
    expect(text("api-admin-delivery-endpoint-id-dl_1")).toBe("wh_1");
    expect(text("api-admin-chip-delivery-state-dl_1")).toBe(body("state.delivery_queued"));
    expect(text("api-admin-delivery-attempts-dl_1")).toBe("2");
    expect(text("api-admin-delivery-next-retry-dl_1")).toBe(when(T2));
    expect(text("api-admin-delivery-answer-dl_1")).toBe("503");
    expect(text("api-admin-delivery-error-dl_1")).toBe(body("state.delivery_error_http_5xx"));
    expect(text("api-admin-delivery-delivered-dl_1")).toBe(body("deliveries.not_delivered"));
    expect(screen.queryByTestId("api-admin-delivery-replay-of-dl_1")).toBeNull();

    expect(text("api-admin-chip-delivery-state-dl_2")).toBe(body("state.delivery_delivered"));
    expect(text("api-admin-delivery-answer-dl_2")).toBe("204");
    expect(text("api-admin-delivery-error-dl_2")).toBe(NONE);
    expect(text("api-admin-delivery-next-retry-dl_2")).toBe(NONE);
    expect(text("api-admin-delivery-delivered-dl_2")).toBe(when(T1));

    expect(text("api-admin-chip-delivery-state-dl_3")).toBe(body("state.delivery_dead_letter"));
    expect(text("api-admin-delivery-answer-dl_3")).toBe(NONE);
    expect(text("api-admin-delivery-error-dl_3")).toBe(body("state.delivery_error_timeout"));
    expect(text("api-admin-delivery-attempts-dl_3")).toBe("8");

    /* a destination the list does not hold shows its id only; a count that was not sent is not zero; an unknown code is shown as stored */
    expect(screen.queryByTestId("api-admin-delivery-endpoint-url-dl_4")).toBeNull();
    expect(text("api-admin-delivery-endpoint-id-dl_4")).toBe("wh_gone");
    expect(text("api-admin-delivery-attempts-dl_4")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-delivery-error-dl_4")).toBe("SOMETHING_NEW");
    expect(text("api-admin-chip-delivery-state-dl_4")).toBe(body("state.delivery_delivering"));
    expect(text("api-admin-delivery-replay-of-dl_4")).toBe(`${body("deliveries.replay_of")}: dl_3`);
  });

  it("every stored failure code this release writes has a plain name", () => {
    for (const code of ["HTTP_5XX", "HTTP_429", "HTTP_4XX", "TIMEOUT", "CONNECT_FAILED", "TLS_FAILED", "ADDRESS_REFUSED", "CONFIG_MISSING", "RECHECK_FAILED", "ENDPOINT_DISABLED", "SECRET_UNAVAILABLE"]) {
      expect(body(`state.delivery_error_${code.toLowerCase()}`).length, code).toBeGreaterThan(10);
    }
  });

  it("filters by state and by destination through the route", async () => {
    harness.routes[`${DELIVERIES}?state=dead_letter`] = () => json({ items: [deliveryRows()[2]], total: 1 });
    harness.routes[`${DELIVERIES}?state=dead_letter&endpointId=wh_1`] = () => json({ items: [], total: 0 });
    harness.routes[`${DELIVERIES}?endpointId=wh_1`] = () => json({ items: [deliveryRows()[0]], total: 1 });
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-delivery-row-dl_1");
    await screen.findByTestId("api-admin-delivery-endpoint-url-dl_1");
    expect(within(screen.getByTestId("api-admin-select-deliveries-state-filter")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      body("deliveries.state_all"), body("state.delivery_queued"), body("state.delivery_delivering"), body("state.delivery_delivered"), body("state.delivery_dead_letter"),
    ]);
    expect(within(screen.getByTestId("api-admin-select-deliveries-endpoint-filter")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      body("deliveries.endpoint_all"), "https://hooks.northwind.example/capavate", "https://events.northwind.example/in", "https://old.northwind.example/in",
    ]);
    type("api-admin-select-deliveries-state-filter", "dead_letter");
    await waitFor(() => expect(screen.queryByTestId("api-admin-delivery-row-dl_1")).toBeNull());
    await screen.findByTestId("api-admin-delivery-row-dl_3");
    type("api-admin-select-deliveries-endpoint-filter", "wh_1");
    expect((await screen.findByTestId("api-admin-empty-deliveries")).textContent).toBe(body("deliveries.empty_filter"));
    type("api-admin-select-deliveries-state-filter", "");
    await screen.findByTestId("api-admin-delivery-row-dl_1");
    expect(screen.queryByTestId("api-admin-delivery-row-dl_2")).toBeNull();
  });

  it("the destination filter is still usable when the destinations cannot be read: ids stay, no address is shown", async () => {
    harness.routes[WEBHOOKS] = fail;
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-delivery-row-dl_1");
    expect(screen.queryByTestId("api-admin-delivery-endpoint-url-dl_1")).toBeNull();
    expect(text("api-admin-delivery-endpoint-id-dl_1")).toBe("wh_1");
    expect(within(screen.getByTestId("api-admin-select-deliveries-endpoint-filter")).getAllByRole("option").map((o) => o.textContent)).toEqual([body("deliveries.endpoint_all")]);
  });

  it("says the list is incomplete when the server holds more than it sent", async () => {
    harness.routes[DELIVERIES] = () => json({ items: deliveryRows(), total: 9120 });
    mount(tabUrl("deliveries"));
    expect((await screen.findByTestId("api-admin-text-deliveries-partial")).textContent).toBe(body("deliveries.partial", { shown: 4, total: 9120 }));
  });

  it("offers Send again only for a delivered or stopped delivery, sends the reason and reads the list again", async () => {
    let replayed = false;
    harness.routes[DELIVERIES] = () => json({
      items: replayed ? [delivery({ id: "dl_9", eventId: "evt_3", eventType: "membership.ended", endpointId: "wh_2", status: "queued", attempts: 0, lastHttpStatus: null, lastErrorCode: null, replayedFromId: "dl_3" }), ...deliveryRows()] : deliveryRows(),
      total: replayed ? 5 : 4,
    });
    harness.routes[`POST ${INT}/deliveries/dl_3/replay`] = () => { replayed = true; return json(delivery({ id: "dl_9", replayedFromId: "dl_3" }), 201); };
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-delivery-row-dl_1");
    expect(screen.queryByTestId("api-admin-delivery-replay-dl_1")).toBeNull();
    expect(screen.queryByTestId("api-admin-delivery-replay-dl_4")).toBeNull();
    expect(text("api-admin-delivery-replay-dl_2")).toBe(title("deliveries.replay"));
    click("api-admin-delivery-replay-dl_3");
    expect(text("api-admin-dialog-delivery-replay-title")).toBe(title("deliveries.replay"));
    expect(text("api-admin-dialog-delivery-replay-description")).toBe(body("deliveries.replay"));
    click("api-admin-dialog-delivery-replay-submit");
    expect(text("api-admin-dialog-delivery-replay-problem")).toBe(body("common.reason_required"));
    type("api-admin-dialog-delivery-replay-reason", "Partner fixed its server");
    click("api-admin-dialog-delivery-replay-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/deliveries/dl_3/replay`, body: { reason: "Partner fixed its server" } }]));
    await screen.findByTestId("api-admin-delivery-row-dl_9");
    expect(text("api-admin-delivery-replay-of-dl_9")).toBe(`${body("deliveries.replay_of")}: dl_3`);
    expect(text("api-admin-delivery-event-id-dl_9")).toBe("evt_3");
  });

  it("shows the refusal in plain words when the server refuses to send again", async () => {
    harness.routes[`POST ${INT}/deliveries/dl_2/replay`] = () => json({ ok: false, error: "DELIVERY_NOT_REPLAYABLE", message: "served" }, 409);
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-delivery-row-dl_2");
    click("api-admin-delivery-replay-dl_2");
    type("api-admin-dialog-delivery-replay-reason", "Partner lost the first one");
    click("api-admin-dialog-delivery-replay-submit");
    await waitFor(() => expect(text("api-admin-dialog-delivery-replay-problem")).toBe(`${title("refusal.delivery_not_replayable")}${body("refusal.delivery_not_replayable")}`));
  });

  it("every column and control has its help", async () => {
    mount(tabUrl("deliveries"));
    await screen.findByTestId("api-admin-delivery-row-dl_1");
    const helps: Array<[string, string]> = [
      ["state-filter", "state_filter"], ["endpoint-filter", "endpoint_filter"], ["event", "event"], ["endpoint", "endpoint"], ["state", "state"],
      ["attempts", "attempts"], ["next-retry", "next_retry"], ["answer", "answer"], ["error", "error"], ["delivered", "delivered"], ["replay", "replay"],
    ];
    for (const [id, key] of helps) {
      click(`api-admin-help-deliveries-${id}-toggle`);
      expect(text(`api-admin-help-deliveries-${id}-text`)).toBe(body(`deliveries.${key}`));
    }
  });
});
