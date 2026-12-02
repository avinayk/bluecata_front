/**
 * Partner API hub · Wave 1 · Group C — the Keys tab and the one-time secret panel, mounted.
 *
 * The two secrets come from the issuance answer only. The page calls that route with `apiRequest`
 * directly, bypassing the query client, so no query or mutation cache ever holds the answer; this
 * file asserts it by reading every query and mutation the client holds, both storages, the address
 * and the document. The secret values are random bytes made at run time.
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

import { randomBytes } from "node:crypto";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { expiryDayHasEnded, keyExpiryInstant } from "../partnerIntegrations/KeysTab";
import {
  click, environment, handle, harness, INT, integration, json, mount, partnerKey, resetHarness, seedBody, seedTitle, tabUrl, text, type, writes,
} from "./api_w1_c_harness";

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
});
afterEach(() => cleanup());

/* Throwaway values made at run time: no secret is written in this file. */
const throwaway = () => ({
  keyId: `pk_${randomBytes(6).toString("hex")}`,
  apiSecret: randomBytes(24).toString("base64url"),
  signingSecret: randomBytes(32).toString("base64url"),
});

/** Everything the query client holds: every query's key and state, every mutation's state and variables. */
function everythingCached(): string {
  const queries = harness.client.getQueryCache().getAll().map((q) => ({ key: q.queryKey, state: q.state }));
  const mutations = harness.client.getMutationCache().getAll().map((m) => m.state);
  return JSON.stringify({ queries, mutations });
}
/** Everything the browser keeps outside the page: both storages, the address, the history state and cookies. */
function everythingStored(): string {
  const dump = (s: Storage) => Array.from({ length: s.length }, (_v, i) => `${s.key(i)}=${s.getItem(s.key(i) as string)}`).join("\n");
  return [dump(window.localStorage), dump(window.sessionStorage), window.location.href, JSON.stringify(window.history.state), document.cookie].join("\n");
}
const occurrences = (haystack: string, needle: string) => haystack.split(needle).length - 1;

async function issueKey() {
  await screen.findByTestId("api-admin-key-row-pk_1");
  click("api-admin-keys-issue");
  type("api-admin-input-key-label", "Sandbox importer");
  click("api-admin-scope-companies:read");
  type("api-admin-dialog-key-issue-reason", "First key for the sandbox");
  click("api-admin-dialog-key-issue-submit");
}

describe("a key's expiry day", () => {
  it("is sent as the last millisecond of the day chosen, in UTC", () => {
    expect(keyExpiryInstant("2099-06-30")).toBe("2099-06-30T23:59:59.999Z");
  });

  it("is refused once that day has ended in UTC; today in UTC and no date at all are allowed", () => {
    const now = new Date("2026-11-15T00:30:00.000Z"); /* 19:30 on 14 November in Toronto */
    expect(expiryDayHasEnded("2026-11-14", now)).toBe(true);
    expect(expiryDayHasEnded("2026-11-15", now)).toBe(false);
    expect(expiryDayHasEnded("2026-11-16", now)).toBe(false);
    expect(expiryDayHasEnded("", now)).toBe(false);
    /* the day sent is always after now when it is allowed, which is what the server asks for */
    expect(keyExpiryInstant("2026-11-15") > now.toISOString()).toBe(true);
    expect(keyExpiryInstant("2026-11-14") > now.toISOString()).toBe(false);
  });
});

describe("the Keys tab", () => {
  it("lists keys with their scopes in words; Activate is offered for a pending key only and Revoke for a usable key only", async () => {
    mount(tabUrl("keys"));
    await screen.findByTestId("api-admin-key-row-pk_1");
    expect(text("api-admin-key-scopes-pk_1")).toBe(`${seedTitle("keys.scope_companies_read")}${seedTitle("keys.scope_companies_write")}`);
    expect(text("api-admin-chip-key-status-pk_1")).toBe("Pending");
    expect(text("api-admin-chip-key-status-pk_2")).toBe("Revoked");
    const pending = screen.getByTestId("api-admin-key-row-pk_1").textContent as string;
    expect(pending).toContain("Production importer");
    expect(pending).toContain(seedBody("keys.no_expiry"));
    expect(pending).toContain(seedBody("keys.never_used"));
    expect(screen.getByTestId("api-admin-key-row-pk_2").textContent).toContain("Rotated");
    expect(screen.getByTestId("api-admin-key-activate-pk_1")).toBeTruthy();
    expect(screen.getByTestId("api-admin-key-revoke-pk_1")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-key-activate-pk_2")).toBeNull();
    expect(screen.queryByTestId("api-admin-key-revoke-pk_2")).toBeNull();
    expect(screen.queryByTestId("api-admin-secret-panel")).toBeNull();
  });

  it("an active key is offered Revoke but not Activate", async () => {
    harness.routes[`GET ${INT}`] = () => json({ ...integration(), keys: [partnerKey({ status: "active" })] });
    mount(tabUrl("keys"));
    await screen.findByTestId("api-admin-key-row-pk_1");
    expect(screen.queryByTestId("api-admin-key-activate-pk_1")).toBeNull();
    expect(screen.getByTestId("api-admin-key-revoke-pk_1")).toBeTruthy();
  });

  it("no key is the empty state; a missing key list is an error; a server that cannot issue says so", async () => {
    harness.routes[`GET ${INT}`] = () => json({ ...integration(), keys: [] });
    harness.routes["GET /api/admin/partner-api/environment"] = () => json(environment({ kekUsable: false }));
    mount(tabUrl("keys"));
    expect((await screen.findByTestId("api-admin-empty-keys")).textContent).toBe(seedBody("keys.empty"));
    expect((await screen.findByTestId("api-admin-text-keys-issue-blocked")).textContent).toBe(seedBody("keys.issue_blocked"));
    cleanup();
    harness.routes[`GET ${INT}`] = () => json(integration());
    mount(tabUrl("keys"));
    expect((await screen.findByTestId("api-admin-error-keys")).textContent).toContain("The server could not be reached");
    expect(screen.queryByTestId("api-admin-empty-keys")).toBeNull();
  });

  it("Activate and Revoke each send the reason; Revoke says it cannot be undone", async () => {
    harness.routes[`POST ${INT}/keys/pk_1/activate`] = () => json({ ok: true });
    harness.routes[`POST ${INT}/keys/pk_1/revoke`] = () => json({ ok: true });
    mount(tabUrl("keys"));
    await screen.findByTestId("api-admin-key-row-pk_1");
    click("api-admin-key-activate-pk_1");
    expect(text("api-admin-dialog-key-action-title")).toBe(seedTitle("keys.activate"));
    type("api-admin-dialog-key-action-reason", "Partner confirmed storage");
    click("api-admin-dialog-key-action-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-key-action-title")).toBeNull());
    click("api-admin-key-revoke-pk_1");
    expect(text("api-admin-dialog-key-action-title")).toBe(seedTitle("keys.revoke"));
    expect(text("api-admin-dialog-key-action-description")).toContain("This cannot be undone");
    type("api-admin-dialog-key-action-reason", "Laptop lost");
    click("api-admin-dialog-key-action-submit");
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map((w) => [w.method, w.url, w.body])).toEqual([
      ["POST", `${INT}/keys/pk_1/activate`, { reason: "Partner confirmed storage" }],
      ["POST", `${INT}/keys/pk_1/revoke`, { reason: "Laptop lost" }],
    ]);
  });
});

describe("the one-time secret panel", () => {
  it("Issue key needs a label and a scope; the secrets are shown once, from the issuance answer only, and are kept nowhere", async () => {
    const secret = throwaway();
    harness.routes[`POST ${INT}/keys`] = () => json({ key: partnerKey({ id: secret.keyId }), ...secret }, 201);
    mount(tabUrl("keys"));
    await screen.findByTestId("api-admin-key-row-pk_1");
    click("api-admin-keys-issue");
    type("api-admin-dialog-key-issue-reason", "First key for the sandbox");
    click("api-admin-dialog-key-issue-submit");
    expect(text("api-admin-dialog-key-issue-problem")).toBe(seedBody("keys.label_required"));
    type("api-admin-input-key-label", "Sandbox importer");
    click("api-admin-dialog-key-issue-submit");
    expect(text("api-admin-dialog-key-issue-problem")).toBe(seedBody("keys.scopes_required"));
    expect(writes()).toEqual([]);
    for (const scope of ["companies:read", "companies:write", "invitations:resend", "sponsorships:write", "webhooks:manage"]) {
      expect((screen.getByTestId(`api-admin-scope-${scope}`) as HTMLInputElement).checked).toBe(false); /* no scope is preselected */
    }
    click("api-admin-scope-companies:write");
    click("api-admin-scope-companies:read");
    click("api-admin-scope-webhooks:manage");
    click("api-admin-scope-webhooks:manage"); /* ticked, then cleared */
    /* a day that has already ended is refused before anything is sent */
    type("api-admin-input-key-expires", "2020-01-01");
    click("api-admin-dialog-key-issue-submit");
    expect(text("api-admin-dialog-key-issue-problem")).toBe(seedBody("keys.expiry_past"));
    expect(writes()).toEqual([]);
    type("api-admin-input-key-expires", "2099-06-30");
    click("api-admin-dialog-key-issue-submit");

    const panel = await screen.findByTestId("api-admin-secret-panel");
    expect(writes()).toEqual([{
      method: "POST", url: `${INT}/keys`,
      body: { label: "Sandbox importer", scopes: ["companies:write", "companies:read"], expiresAt: "2099-06-30T23:59:59.999Z", reason: "First key for the sandbox" },
    }]);
    expect(text("api-admin-secret-key-id")).toBe(secret.keyId);
    expect(text("api-admin-secret-api-secret")).toBe(secret.apiSecret);
    expect(text("api-admin-secret-signing-secret")).toBe(secret.signingSecret);
    expect(text("api-admin-secret-panel-title")).toBe(seedTitle("keys.secret_panel"));
    expect(text("api-admin-secret-panel-warning")).toBe(
      "These secrets will never be shown again. The partner must store them now. If they are lost, revoke this key and issue a new one.",
    );
    expect(panel.getAttribute("role")).toBe("alert");
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-key-issue-title")).toBeNull());

    for (const value of [secret.apiSecret, secret.signingSecret]) {
      /* shown once: the value is in the document exactly one time, as the text of its panel row and in no attribute */
      expect(occurrences(document.documentElement.outerHTML, value)).toBe(1);
      expect(occurrences(document.body.textContent as string, value)).toBe(1);
      /* kept nowhere: the issuance call bypasses the query client (apiRequest called directly), so no cache holds its answer */
      expect(everythingCached()).not.toContain(value);
      expect(everythingStored()).not.toContain(value);
    }
    expect(harness.client.getMutationCache().getAll()).toHaveLength(0);
    expect(harness.client.getQueryCache().getAll().some((q) => JSON.stringify(q.queryKey).includes("/keys"))).toBe(false);

    /* the copy buttons copy the value shown and say whether it worked */
    const copied: string[] = [];
    Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText: async (v: string) => { copied.push(v); } } });
    click("api-admin-secret-signing-secret-copy");
    expect((await screen.findByTestId("api-admin-secret-signing-secret-note")).textContent).toBe(seedBody("common.copied"));
    click("api-admin-secret-key-id-copy");
    await screen.findByTestId("api-admin-secret-key-id-note");
    expect(copied).toEqual([secret.signingSecret, secret.keyId]);
    Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("denied"); } } });
    click("api-admin-secret-api-secret-copy");
    expect((await screen.findByTestId("api-admin-secret-api-secret-note")).textContent).toBe(seedBody("common.copy_failed"));
    expect(everythingStored()).not.toContain(secret.signingSecret);

    /* the form does not keep the label or the scopes for a second key */
    click("api-admin-keys-issue");
    expect((screen.getByTestId("api-admin-input-key-label") as HTMLInputElement).value).toBe("");
    expect((screen.getByTestId("api-admin-scope-companies:read") as HTMLInputElement).checked).toBe(false);
    click("api-admin-dialog-key-issue-cancel");

    /* confirming drops the values for good */
    click("api-admin-secret-panel-done");
    expect(screen.queryByTestId("api-admin-secret-panel")).toBeNull();
    for (const value of [secret.apiSecret, secret.signingSecret]) {
      expect(document.documentElement.outerHTML).not.toContain(value);
      expect(everythingCached()).not.toContain(value);
      expect(everythingStored()).not.toContain(value);
    }
    /* the one POST is the only call that ever carried them: no read asks for a secret */
    expect(harness.calls.filter((c) => c.url.endsWith("/keys"))).toHaveLength(1);
  });

  it("never shows a secret again after leaving the tab, coming back, or opening the page again", async () => {
    const secret = throwaway();
    harness.routes[`POST ${INT}/keys`] = () => json({ key: partnerKey({ id: secret.keyId }), ...secret }, 201);
    mount(tabUrl("keys"));
    await issueKey();
    await screen.findByTestId("api-admin-secret-panel");
    expect(text("api-admin-secret-signing-secret")).toBe(secret.signingSecret);
    expect(window.location.href).not.toContain(secret.apiSecret);
    expect(window.location.href).not.toContain(secret.keyId);

    click("api-admin-tab-activity"); /* leaving without confirming */
    await screen.findByTestId("api-admin-tabpanel-activity");
    expect(document.documentElement.outerHTML).not.toContain(secret.apiSecret);
    expect(document.documentElement.outerHTML).not.toContain(secret.signingSecret);

    click("api-admin-tab-keys"); /* coming back */
    await screen.findByTestId("api-admin-key-row-pk_1");
    expect(screen.queryByTestId("api-admin-secret-panel")).toBeNull();
    for (const value of [secret.apiSecret, secret.signingSecret]) {
      expect(document.documentElement.outerHTML).not.toContain(value);
      expect(everythingCached()).not.toContain(value);
      expect(everythingStored()).not.toContain(value);
    }

    cleanup();
    mount(tabUrl("keys")); /* opening the page again */
    await screen.findByTestId("api-admin-key-row-pk_1");
    expect(screen.queryByTestId("api-admin-secret-panel")).toBeNull();
    expect(document.documentElement.outerHTML).not.toContain(secret.signingSecret);
    expect(harness.calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("a second key replaces the panel's values: the first key's secrets are gone", async () => {
    const first = throwaway();
    const second = throwaway();
    let n = 0;
    harness.routes[`POST ${INT}/keys`] = () => { n += 1; const s = n === 1 ? first : second; return json({ key: partnerKey({ id: s.keyId }), ...s }, 201); };
    mount(tabUrl("keys"));
    await issueKey();
    await waitFor(() => expect(text("api-admin-secret-api-secret")).toBe(first.apiSecret));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-key-issue-title")).toBeNull());
    await issueKey();
    await waitFor(() => expect(text("api-admin-secret-api-secret")).toBe(second.apiSecret));
    expect(document.documentElement.outerHTML).not.toContain(first.apiSecret);
    expect(document.documentElement.outerHTML).not.toContain(first.signingSecret);
    expect(screen.getAllByTestId("api-admin-secret-panel")).toHaveLength(1);
  });

  it("an answer without both secrets shows no panel, and a refused issuance says why in the dialog", async () => {
    harness.routes[`POST ${INT}/keys`] = () => json({ key: partnerKey({ id: "pk_3" }), keyId: "pk_3" }, 201);
    mount(tabUrl("keys"));
    await issueKey();
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-key-issue-title")).toBeNull());
    expect(screen.queryByTestId("api-admin-secret-panel")).toBeNull();
    cleanup();

    harness.routes[`POST ${INT}/keys`] = () => json({ error: "PARTNER_API_UNAVAILABLE", message: "The partner connection is not available on this server." }, 503);
    mount(tabUrl("keys"));
    await issueKey();
    const problem = await screen.findByTestId("api-admin-dialog-key-issue-problem");
    expect(problem.textContent).toContain(seedBody("common.save_failed"));
    expect(text("api-admin-dialog-key-issue-problem-detail")).toBe("The partner connection is not available on this server.");
    expect(screen.queryByTestId("api-admin-secret-panel")).toBeNull();
  });
});
