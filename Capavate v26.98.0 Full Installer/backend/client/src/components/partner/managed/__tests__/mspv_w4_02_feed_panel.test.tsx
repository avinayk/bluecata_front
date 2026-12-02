import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body: unknown }>, routes: {} as Record<string, unknown> }));
vi.mock("@/lib/queryClient", async (original) => ({ ...await original<any>(), apiRequest: async (method: string, url: string, body?: unknown) => {
  api.calls.push({ method, url, body });
  const handler = api.routes[`${method} ${url}`];
  const result = typeof handler === "function" ? handler(body) : handler;
  if (result === undefined) throw new Error(`Unrouted fixture ${method} ${url}`);
  if (result instanceof Error) throw result;
  return { json: async () => result };
} }));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k }: { k: string }) => k,
  useGuidance: (keys: string[]) => ({ status: "ready", records: Object.fromEntries(keys.map((k) => [k, { body: k, title: null }])), missing: [] }),
  guidanceBody: (_: unknown, key: string) => key, interpolate: (body: string) => body, GUIDANCE_UNAVAILABLE_TEXT: "guidance.unavailable",
}));
import { ApiError } from "@/lib/queryClient";
import LedgerPanel from "../LedgerPanel";

const base = "/api/partner/me/spv/spv_feed_fixture";
const connectionRef = "bank_feed_connection:feed_one";
const cursorRef = "bank_feed_cursor:feed_one:revision:3";
const figure = (value: number, sourceRefs: string[]) => ({ value, sourceRefs });
const connection = () => ({
  id: "feed_one", adapterKey: "stub_feed", accountMasked: "ending 4321", currency: "USD", status: "active",
  consentExpiresAt: "2099-01-01T00:00:00.000Z", consentExpired: false, sourceRefs: [connectionRef],
  lastSyncAt: "2026-04-08T10:11:12.000Z", lastSyncSourceRefs: [cursorRef],
  linesImported: figure(2, ["bank_statement_line:line_one", "bank_statement_line:line_two"]),
  skippedKnownIds: figure(1, [cursorRef]), flaggedDuplicates: figure(1, ["bank_statement_line:line_two"]),
  changedKnownIds: ["provider_changed"], cursorRevision: 3, lastImportId: "import_one",
});
const feed = (connections: unknown[] = [connection()], adapters: unknown[] = [{ key: "stub_feed", displayName: "Read-only fixture" }]) => ({ connections, adapters });
function setup(value: unknown = feed()) {
  api.routes[`GET ${base}/bank-feed`] = value;
  api.routes[`GET ${base}/bank-statements`] = { imports: [], coverage: [] };
  api.routes[`GET ${base}/funds-receipts`] = { asOf: "2026-04-08", receipts: [], paidIn: [], subjects: [] };
  api.routes[`GET ${base}/reconciliation-summary`] = { summary: { currencies: [] } };
}
function mount(canWrite = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><LedgerPanel spvId="spv_feed_fixture" canWrite={canWrite}
    can={(cap) => canWrite && cap === "ledger_reconcile"} /></QueryClientProvider>);
}
const writes = () => api.calls.filter((call) => call.method !== "GET");
afterEach(() => { cleanup(); api.calls.length = 0; api.routes = {}; });

describe("Wave 4 bank feed Ledger region", () => {
  it("shows no vendor guidance and a real empty state, with no creation or credential form", async () => {
    setup(feed([], [])); mount();
    const region = screen.getByTestId("ledger-feed");
    expect(await within(region).findByText("bank_feed.no_vendor")).toBeTruthy();
    expect(within(region).getByText("bank_feed.ui.no_connections")).toBeTruthy();
    expect(region.querySelector("input, form, button")).toBeNull();
    expect(writes()).toEqual([]);
  });

  it("shows recorded state, cumulative imports, current flags and last-sync figures with their sources", async () => {
    setup(); mount();
    const card = await screen.findByTestId("ledger-feed-feed_one");
    expect(within(card).getByText("ending 4321 USD")).toBeTruthy();
    expect(within(card).getByText("bank_feed.ui.status.active")).toBeTruthy();
    expect(screen.getByTestId("feed-last-sync-feed_one").textContent).toContain("2026-04-08T10:11:12.000Z");
    expect(screen.getByTestId("feed-last-sync-feed_one").getAttribute("data-source-refs")).toBe(cursorRef);
    const imports = screen.getByTestId("feed-lines_imported-feed_one");
    expect(within(imports).getByText("2")).toBeTruthy();
    expect(imports.getAttribute("data-source-refs")).toBe("bank_statement_line:line_one bank_statement_line:line_two");
    const skipped = screen.getByTestId("feed-skipped_known_ids-feed_one");
    expect(within(skipped).getByText("1")).toBeTruthy();
    expect(skipped.getAttribute("data-source-refs")).toBe(cursorRef);
    expect(screen.getByTestId("feed-flagged_duplicates-feed_one").getAttribute("data-source-refs")).toBe("bank_statement_line:line_two");
    expect(screen.getByTestId("feed-changed-feed_one").textContent).toContain("provider_changed");
    expect(screen.getByTestId("feed-changed-feed_one").getAttribute("data-source-refs")).toBe(cursorRef);
    expect(within(card).getAllByText(connectionRef).length).toBeGreaterThan(0);
    expect(card.querySelector("input")).toBeNull();
  });

  it("does not replace an absent sync with a zero last-sync count", async () => {
    const row = { ...connection(), lastSyncAt: null, lastSyncSourceRefs: [], skippedKnownIds: null, changedKnownIds: [],
      linesImported: figure(0, [connectionRef]), flaggedDuplicates: figure(0, [connectionRef]) };
    setup(feed([row])); mount();
    const skipped = await screen.findByTestId("feed-skipped_known_ids-feed_one");
    expect(within(skipped).getByText("bank_feed.ui.not_synced")).toBeTruthy();
    expect(within(skipped).queryByText("0")).toBeNull();
    expect(screen.getByTestId("feed-last-sync-feed_one").getAttribute("data-source-refs")).toBe(connectionRef);
    expect(screen.queryByTestId("feed-changed-feed_one")).toBeNull();
  });

  it("has no feed write controls without ledger capability", async () => {
    setup(); mount(false);
    const card = await screen.findByTestId("ledger-feed-feed_one");
    expect(within(card).queryByRole("button")).toBeNull();
    expect(writes()).toEqual([]);
  });

  it.each(["expired", "revoked"])("shows %s state without sync or revoke controls", async (state) => {
    setup(feed([{ ...connection(), status: state === "revoked" ? "revoked" : "active", consentExpired: state === "expired" }])); mount();
    const card = await screen.findByTestId("ledger-feed-feed_one");
    expect(within(card).getByText(`bank_feed.ui.status.${state}`)).toBeTruthy();
    expect(within(card).queryByRole("button")).toBeNull();
    if (state === "expired") expect(within(card).getByText("bank_feed.consent_expired")).toBeTruthy();
  });

  it("keeps revoke available but hides sync when the connection adapter is unavailable", async () => {
    setup(feed([connection()], [])); mount();
    expect(await screen.findByTestId("feed-revoke-feed_one")).toBeTruthy();
    expect(screen.queryByTestId("feed-sync-feed_one")).toBeNull();
    expect(within(screen.getByTestId("ledger-feed")).getByText("bank_feed.no_vendor")).toBeTruthy();
  });

  it("syncs only the scoped connection and refreshes all Ledger reads from the accepted result", async () => {
    setup();
    api.routes[`POST ${base}/bank-feed/connections/feed_one/sync`] = () => {
      api.routes[`GET ${base}/bank-feed`] = feed([{ ...connection(), linesImported: figure(3, ["bank_statement_line:new_line"]) }]);
      return { ok: true };
    };
    mount(); fireEvent.click(await screen.findByTestId("feed-sync-feed_one"));
    await waitFor(() => expect(within(screen.getByTestId("feed-lines_imported-feed_one")).getByText("3")).toBeTruthy());
    expect(writes()).toEqual([{ method: "POST", url: `${base}/bank-feed/connections/feed_one/sync`, body: {} }]);
    for (const name of ["bank-feed", "bank-statements", "funds-receipts", "reconciliation-summary"]) {
      expect(api.calls.filter((call) => call.url === `${base}/${name}`).length).toBe(2);
    }
  });

  it("requires revocation confirmation, supports cancel and then shows the recorded revoked state", async () => {
    setup();
    api.routes[`POST ${base}/bank-feed/connections/feed_one/revoke`] = () => {
      api.routes[`GET ${base}/bank-feed`] = feed([{ ...connection(), status: "revoked" }]);
      return { ok: true };
    };
    mount(); fireEvent.click(await screen.findByTestId("feed-revoke-feed_one"));
    expect(screen.getByTestId("feed-revoke-confirmation-feed_one").textContent).toContain("bank_feed.ui.revoke_confirmation");
    expect(writes()).toEqual([]);
    fireEvent.click(screen.getByText("bank_feed.ui.cancel"));
    expect(screen.queryByTestId("feed-revoke-confirmation-feed_one")).toBeNull();
    fireEvent.click(screen.getByTestId("feed-revoke-feed_one"));
    fireEvent.click(screen.getByTestId("feed-confirm-revoke-feed_one"));
    await screen.findByText("bank_feed.ui.status.revoked");
    expect(writes()).toEqual([{ method: "POST", url: `${base}/bank-feed/connections/feed_one/revoke`, body: {} }]);
    expect(screen.queryByTestId("feed-sync-feed_one")).toBeNull();
    expect(screen.queryByTestId("feed-revoke-feed_one")).toBeNull();
  });

  it("shows the named sync refusal and keeps the previously recorded figures", async () => {
    setup();
    api.routes[`POST ${base}/bank-feed/connections/feed_one/sync`] = new ApiError(409, "Consent expired", "BANK_FEED_CONSENT_EXPIRED",
      { guidanceKey: "bank_feed.consent_expired" });
    mount(); fireEvent.click(await screen.findByTestId("feed-sync-feed_one"));
    expect((await screen.findByTestId("ledger-refusal")).textContent).toBe("bank_feed.consent_expired");
    expect(within(screen.getByTestId("feed-lines_imported-feed_one")).getByText("2")).toBeTruthy();
    expect(api.calls.filter((call) => call.url === `${base}/bank-feed`).length).toBe(1);
  });

  it("shows an unavailable read without invented figures, and retries the read", async () => {
    setup(new Error("Read failed")); mount();
    const unavailable = await screen.findByTestId("ledger-feed-unavailable");
    expect(screen.queryByTestId("ledger-feed-feed_one")).toBeNull();
    api.routes[`GET ${base}/bank-feed`] = feed();
    fireEvent.click(within(unavailable).getByTestId("read-retry"));
    expect(await screen.findByTestId("ledger-feed-feed_one")).toBeTruthy();
    expect(screen.queryByTestId("ledger-feed-unavailable")).toBeNull();
  });

  it("does not leave stale connection figures visible when a refreshed read fails", async () => {
    setup();
    api.routes[`POST ${base}/bank-feed/connections/feed_one/sync`] = () => {
      api.routes[`GET ${base}/bank-feed`] = new Error("Read failed after sync");
      return { ok: true };
    };
    mount(); fireEvent.click(await screen.findByTestId("feed-sync-feed_one"));
    expect(await screen.findByTestId("ledger-feed-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("ledger-feed-feed_one")).toBeNull();
  });

  it.each([
    { linesImported: figure(-1, [connectionRef]) },
    { linesImported: figure(1, []) },
    { lastSyncSourceRefs: [] },
    { skippedKnownIds: null },
  ])("rejects malformed figures or missing sources rather than showing a plausible count", async (patch) => {
    setup(feed([{ ...connection(), ...patch }])); mount();
    expect(await screen.findByTestId("ledger-feed-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("ledger-feed-feed_one")).toBeNull();
  });
});
