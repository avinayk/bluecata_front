/**
 * PP2667 — per-partner ongoing ANNUAL arrangement and MONTHLY preservation, on the real components.
 *
 * Written source-only: not executed and not typechecked when written. It counts as passing only
 * once a run receipt says so.
 *
 * WHAT THIS FILE MOUNTS.
 *   1. The real `PartnerAnnualArrangement` card.
 *   2. The real default export of `PartnerDetail` inside a wouter memory router.
 *      - Three unrelated child panels (lifecycle, company referral, MFCRM capability) are replaced
 *        by empty stubs, because they own their own routes and are not under test.
 *      - The real `apiRequest`/`ApiError` are kept. Only the global `fetch` is faked, answering
 *        with real `Response` objects and recording every request.
 *
 * EVIDENCE CLASS. Mocked-network jsdom DOM. Not a browser, not a server or database test. The
 * server merge, the 409 stale check and the currency validation belong to the server contract
 * tests.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";

const { toastMock } = vi.hoisted(() => ({ toastMock: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("@/components/admin/PartnerLifecyclePanel", () => ({ PartnerLifecyclePanel: () => null }));
vi.mock("@/components/admin/MfcrmCapabilityPanel", () => ({ MfcrmCapabilityPanel: () => null }));
vi.mock("@/components/partner/CompanyReferralPanels", () => ({ AdminCompanyReferralPanel: () => null, PartnerCompanyReferralPanel: () => null }));
/* Partner dashboard surroundings (section 3): stubbed so only the plan card is under test. */
vi.mock("@/components/partner/CompanyReferralRequests", () => ({ PartnerReferralRequests: () => null }));
vi.mock("@/components/comms/MessagesWidget", () => ({ MessagesWidget: () => null }));
vi.mock("@/components/comms/PostsFeed", () => ({ PostsFeed: () => null }));
vi.mock("@/components/collective/widgets/VentureMarketsCard", () => ({ VentureMarketsCard: () => null }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>("@/lib/partner/useRequirePartnerRole");
  return {
    ...actual,
    useRequirePartnerRole: () => ({
      ready: true,
      error: null,
      identity: {
        partnerId: "p-dash",
        tier: "catalyst",
        subRole: "managing_partner",
        identity: { userId: "u_pp2667", email: "partner@example.invalid", name: "PP2667 Partner" },
      },
    }),
  };
});

import {
  PartnerAnnualArrangement,
  exactMinorUnits,
  minorToMajorText,
  NO_CHARGE_BOUNDARY,
  type AnnualOverrideValue,
} from "@/components/admin/PartnerAnnualArrangement";
import AdminPartnerDetail from "../PartnerDetail";
import PartnerDashboard from "../../partner/PartnerDashboard";
import { RoleProvider } from "@/lib/role";
import { queryClient as appQueryClient } from "@/lib/queryClient";

type Call = { method: string; url: string; body: unknown };
const calls: Call[] = [];
type Handler = (c: Call) => Response | Promise<Response>;
let handler: Handler;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
  const url = typeof input === "string" ? input : String((input as { url?: string })?.url ?? input);
  const raw = typeof init?.body === "string" ? init.body : undefined;
  const call: Call = { method: String(init?.method ?? "GET").toUpperCase(), url, body: raw === undefined ? undefined : JSON.parse(raw) };
  calls.push(call);
  return handler(call);
});
const puts = () => calls.filter((c) => c.method === "PUT");

/** Synthetic active-currency data, as the server's GET supplies it (no client defaults). */
const CURRENCIES = [
  { code: "USD", minorUnitExponent: 2 },
  { code: "EUR", minorUnitExponent: 2 },
  { code: "JPY", minorUnitExponent: 0 },
];

beforeEach(() => {
  calls.length = 0;
  fetchMock.mockClear();
  toastMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  handler = () => json(200, { ok: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  appQueryClient.clear();
});

// ── helpers ───────────────────────────────────────────────────────────────────────────────

function mountCard(props: { current?: AnnualOverrideValue | null; currencies?: typeof CURRENCIES; onReload?: () => Promise<AnnualOverrideValue | null> }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PartnerAnnualArrangement
        partnerId="p-card"
        current={props.current ?? null}
        currencies={props.currencies ?? CURRENCIES}
        onReload={props.onReload}
      />
    </QueryClientProvider>,
  );
}
const choose = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const setText = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const review = () => fireEvent.click(screen.getByTestId("button-annual-review"));
async function confirmAndWaitForPut(n: number) {
  fireEvent.click(screen.getByTestId("button-annual-confirm"));
  await waitFor(() => expect(puts()).toHaveLength(n));
}

// ── 1. the annual card on its own ─────────────────────────────────────────────────────────────

describe("PP2667 annual arrangement card", () => {
  it("exact minor-unit parsing and string-only major rendering", () => {
    expect(exactMinorUnits("120000", 1)).toBe(120000);
    expect(exactMinorUnits("0", 0)).toBe(0);
    for (const bad of ["0", "-1", "12.5", "1e3", "007", "1,000", "", " ", "9007199254740993", "+5"]) {
      expect(exactMinorUnits(bad, 1)).toBeNull();
    }
    expect(exactMinorUnits("0", 1)).toBeNull();
    expect(minorToMajorText(120000, 2)).toBe("1200.00");
    expect(minorToMajorText(5, 2)).toBe("0.05");
    expect(minorToMajorText(5000, 0)).toBe("5000");
  });

  it("starts with no mode, no currency and no amount; refuses to review without a choice", () => {
    mountCard({});
    expect((screen.getByTestId("select-annual-mode") as HTMLSelectElement).value).toBe("");
    expect((screen.getByTestId("select-annual-currency") as HTMLSelectElement).value).toBe("");
    expect((screen.getByTestId("select-annual-currency") as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByTestId("input-annual-minor") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId("text-annual-current").textContent).toContain("tier annual price applies");
    review();
    expect(screen.getByTestId("text-annual-error").textContent).toContain("Choose how");
    expect(screen.queryByTestId("annual-confirmation")).toBeNull();
    expect(puts()).toHaveLength(0);
  });

  it("custom: exact integer minor units, active currency, exponent label, summary, boundary and exact PUT", async () => {
    mountCard({});
    choose("select-annual-mode", "custom");
    setText("input-annual-reason", "Founding member arrangement");
    setText("input-annual-minor", "120000");
    review();
    expect(screen.getByTestId("text-annual-error").textContent).toContain("active currency");
    choose("select-annual-currency", "USD");
    expect(screen.getByTestId("text-annual-exponent").textContent).toBe("USD has exponent 2: 1 USD = 100 minor units");
    for (const bad of ["12.5", "-1", "0", "1e3", "1,000"]) {
      setText("input-annual-minor", bad);
      review();
      expect(screen.getByTestId("text-annual-error").textContent).toContain("whole number of minor units");
    }
    setText("input-annual-minor", "120000");
    review();
    expect(screen.getByTestId("text-annual-summary").textContent).toBe(
      "Custom annual price: 120000 minor units of USD (1200.00 USD) per year.",
    );
    expect(screen.getByTestId("text-annual-summary-reason").textContent).toBe("Reason: Founding member arrangement");
    expect(screen.getByTestId("text-annual-boundary").textContent).toBe(NO_CHARGE_BOUNDARY);
    expect(NO_CHARGE_BOUNDARY).toContain("does not charge");
    expect(NO_CHARGE_BOUNDARY).toContain("retroactive invoice");
    expect(puts()).toHaveLength(0);
    await confirmAndWaitForPut(1);
    expect(puts()[0].url).toBe("/api/admin/partners/p-card/fee-override");
    expect(puts()[0].body).toEqual({
      feeOverridePatch: { subscription_annual: { amountMinor: 120000, currency: "USD" } },
      expectedFeeOverrides: { subscription_annual: null },
      reason: "Founding member arrangement",
    });
    await screen.findByTestId("text-annual-saved");
    expect(screen.getByTestId("text-annual-current").textContent).toContain("Custom annual price: 120000 minor units, USD (1200.00 USD)");
    expect((screen.getByTestId("select-annual-mode") as HTMLSelectElement).value).toBe("");
  });

  it("exponent 0 currency is labelled from currency data", () => {
    mountCard({});
    choose("select-annual-mode", "custom");
    choose("select-annual-currency", "JPY");
    expect(screen.getByTestId("text-annual-exponent").textContent).toBe("JPY has exponent 0: minor units are whole JPY");
  });

  it("free: exactly 0 in the chosen currency, never a default currency", async () => {
    mountCard({});
    choose("select-annual-mode", "free");
    setText("input-annual-reason", "Exempt by board decision");
    review();
    expect(screen.getByTestId("text-annual-error").textContent).toContain("active currency");
    choose("select-annual-currency", "EUR");
    review();
    expect(screen.getByTestId("text-annual-summary").textContent).toContain("exactly 0 minor units in EUR");
    await confirmAndWaitForPut(1);
    expect(puts()[0].body).toEqual({
      feeOverridePatch: { subscription_annual: { amountMinor: 0, currency: "EUR" } },
      expectedFeeOverrides: { subscription_annual: null },
      reason: "Exempt by board decision",
    });
  });

  it("tier: clears an existing annual entry with the exact previous value expected", async () => {
    mountCard({ current: { amountMinor: 0, currency: "USD" } });
    expect(screen.getByTestId("text-annual-current").textContent).toContain("Free: an individual annual exemption of 0 minor units, USD");
    choose("select-annual-mode", "tier");
    setText("input-annual-reason", "Exemption ended");
    review();
    expect(screen.getByTestId("text-annual-summary").textContent).toContain("tier annual price will apply");
    await confirmAndWaitForPut(1);
    expect(puts()[0].body).toEqual({
      feeOverridePatch: { subscription_annual: null },
      expectedFeeOverrides: { subscription_annual: { amountMinor: 0, currency: "USD" } },
      reason: "Exemption ended",
    });
  });

  it("tier with nothing stored, or a blank reason, never writes", () => {
    mountCard({});
    choose("select-annual-mode", "tier");
    setText("input-annual-reason", "x");
    review();
    expect(screen.getByTestId("text-annual-error").textContent).toContain("already uses the tier annual price");
    choose("select-annual-mode", "free");
    choose("select-annual-currency", "USD");
    setText("input-annual-reason", "   ");
    review();
    expect(screen.getByTestId("text-annual-error").textContent).toContain("reason");
    expect(puts()).toHaveLength(0);
  });

  it("no active currencies: free and custom cannot be chosen", () => {
    mountCard({ currencies: [] });
    const options = Array.from((screen.getByTestId("select-annual-mode") as HTMLSelectElement).options);
    expect(options.find((o) => o.value === "free")?.disabled).toBe(true);
    expect(options.find((o) => o.value === "custom")?.disabled).toBe(true);
    expect(screen.getByTestId("text-annual-no-currencies")).toBeTruthy();
  });

  it("409 stale: nothing claimed saved, reload re-bases, next save expects the reloaded value", async () => {
    handler = (c) =>
      c.method === "PUT" && puts().length === 1
        ? json(409, { ok: false, error: "PARTNER_SETUP_PRICE_CHANGED", message: "This price was edited elsewhere. Reload it before saving." })
        : json(200, { ok: true });
    const onReload = vi.fn(async () => ({ amountMinor: 50000, currency: "USD" }));
    mountCard({ onReload });
    choose("select-annual-mode", "free");
    choose("select-annual-currency", "USD");
    setText("input-annual-reason", "Exempt");
    review();
    await confirmAndWaitForPut(1);
    await waitFor(() => expect(screen.getByTestId("text-annual-error").textContent).toContain("Nothing was saved"));
    expect(screen.queryByTestId("text-annual-saved")).toBeNull();
    fireEvent.click(screen.getByTestId("button-annual-reload"));
    await waitFor(() => expect(screen.getByTestId("text-annual-current").textContent).toContain("50000 minor units, USD"));
    expect(onReload).toHaveBeenCalledTimes(1);
    choose("select-annual-mode", "free");
    choose("select-annual-currency", "USD");
    setText("input-annual-reason", "Exempt");
    review();
    await confirmAndWaitForPut(2);
    expect((puts()[1].body as { expectedFeeOverrides: unknown }).expectedFeeOverrides).toEqual({
      subscription_annual: { amountMinor: 50000, currency: "USD" },
    });
  });

  it("a failed reload keeps the old base and the stale state, and says so", async () => {
    handler = (c) =>
      c.method === "PUT"
        ? json(409, { ok: false, error: "PARTNER_SETUP_PRICE_CHANGED", message: "This price was edited elsewhere. Reload it before saving." })
        : json(200, { ok: true });
    const onReload = vi.fn(async (): Promise<AnnualOverrideValue | null> => { throw new Error("read failed"); });
    mountCard({ current: { amountMinor: 100, currency: "USD" }, onReload });
    choose("select-annual-mode", "free");
    choose("select-annual-currency", "USD");
    setText("input-annual-reason", "Exempt");
    review();
    await confirmAndWaitForPut(1);
    await screen.findByTestId("button-annual-reload");
    fireEvent.click(screen.getByTestId("button-annual-reload"));
    await waitFor(() => expect(screen.getByTestId("text-annual-error").textContent).toContain("could not be reloaded"));
    expect(screen.getByTestId("text-annual-current").textContent).toContain("Custom annual price: 100 minor units, USD");
    expect(screen.getByTestId("button-annual-reload")).toBeTruthy();
    expect(screen.queryByTestId("text-annual-saved")).toBeNull();
    // The form was kept, so a retry still expects the value the card last knew.
    review();
    await confirmAndWaitForPut(2);
    expect((puts()[1].body as { expectedFeeOverrides: unknown }).expectedFeeOverrides).toEqual({
      subscription_annual: { amountMinor: 100, currency: "USD" },
    });
  });

  it("after a successful save the next save expects the saved value", async () => {
    mountCard({});
    choose("select-annual-mode", "custom");
    choose("select-annual-currency", "USD");
    setText("input-annual-minor", "100");
    setText("input-annual-reason", "first");
    review();
    await confirmAndWaitForPut(1);
    await screen.findByTestId("text-annual-saved");
    choose("select-annual-mode", "tier");
    setText("input-annual-reason", "second");
    review();
    await confirmAndWaitForPut(2);
    expect(puts()[1].body).toEqual({
      feeOverridePatch: { subscription_annual: null },
      expectedFeeOverrides: { subscription_annual: { amountMinor: 100, currency: "USD" } },
      reason: "second",
    });
  });
});

// ── 2. the real PartnerDetail page: monthly save preserves annual/unrelated keys ─────────────

const MONTHLY_A = { amountMinor: 49900, currency: "EUR" };
const ANNUAL_A = { amountMinor: 0, currency: "USD" };
const FEE: Record<string, unknown> = {
  "p-a": {
    ok: true,
    feeOverride: { subscription_monthly: MONTHLY_A, subscription_annual: ANNUAL_A, spv_closing_bonus: { amountMinor: 7, currency: "USD" } },
    commissionOverridePct: null,
    arrangement: { revShare: { enabled: false, fixedAmountMinor: 0, currency: "USD" } },
    seats: { tier: "catalyst", tierDefault: 3, effective: 3, source: "tier" },
    currencies: CURRENCIES,
  },
  "p-b": {
    ok: true,
    feeOverride: null,
    commissionOverridePct: null,
    arrangement: null,
    seats: { tier: "catalyst", tierDefault: 3, effective: 3, source: "tier" },
    currencies: CURRENCIES,
  },
};

function pageHandler(c: Call): Response {
  const m = /^\/api\/admin\/partners\/([^/?]+)(\/fee-override)?$/.exec(c.url);
  if (c.method === "GET" && m && !m[2]) {
    return json(200, { partner: { id: m[1], kind: "consortium_partner", legalName: `Partner ${m[1]}`, displayName: `Partner ${m[1]}`, tier: "catalyst" } });
  }
  if (c.method === "GET" && m && m[2]) return json(200, FEE[m[1]] ?? { ok: false });
  if (c.method === "PUT" && m && m[2]) return json(200, { ok: true });
  return json(404, { ok: false, error: "unexpected_route_in_fixture" });
}

function mountPage(path: string) {
  const loc = memoryLocation({ path });
  appQueryClient.setDefaultOptions({ queries: { retry: false }, mutations: { retry: false } });
  const view = render(
    <QueryClientProvider client={appQueryClient}>
      <RoleProvider>
        <Router hook={loc.hook}>
          <Route path="/admin/partners/:id" component={AdminPartnerDetail} />
        </Router>
      </RoleProvider>
    </QueryClientProvider>,
  );
  return { ...view, navigate: loc.navigate };
}
const val = (testId: string) => (screen.getByTestId(testId) as HTMLInputElement | HTMLSelectElement).value;
const saveArrangement = () => fireEvent.click(screen.getByTestId("button-save-arrangement"));

describe("PP2667 PartnerDetail monthly Arrangement save", () => {
  beforeEach(() => { handler = pageHandler; });

  it("seeds the monthly currency from the monthly override, not from the rev-share currency", async () => {
    mountPage("/admin/partners/p-a");
    await waitFor(() => expect(val("input-price-minor")).toBe("49900"));
    expect(val("select-monthly-currency")).toBe("EUR");
    expect(val("input-revshare-currency")).toBe("USD");
    expect(screen.getByTestId("text-annual-current").textContent).toContain("Free: an individual annual exemption of 0 minor units, USD");
  });

  it("a monthly change patches ONLY subscription_monthly with the exact previous value expected", async () => {
    mountPage("/admin/partners/p-a");
    await waitFor(() => expect(val("input-price-minor")).toBe("49900"));
    fireEvent.change(screen.getByTestId("input-price-minor"), { target: { value: "39900" } });
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = puts()[0].body as Record<string, unknown>;
    expect(body.feeOverridePatch).toEqual({ subscription_monthly: { amountMinor: 39900, currency: "EUR" } });
    expect(body.expectedFeeOverrides).toEqual({ subscription_monthly: MONTHLY_A });
    expect("feeOverrideJson" in body).toBe(false);
    expect(JSON.stringify(body)).not.toContain("subscription_annual");
    expect(JSON.stringify(body)).not.toContain("spv_closing_bonus");
    // Other Arrangement semantics unchanged.
    expect(body.commissionOverridePct).toBeNull();
    expect((body.arrangementJson as { revShare: { currency: string } }).revShare.currency).toBe("USD");
    expect("reason" in body).toBe(false);
  });

  it("an unchanged monthly price sends no fee-override change at all", async () => {
    mountPage("/admin/partners/p-a");
    await waitFor(() => expect(val("input-price-minor")).toBe("49900"));
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = puts()[0].body as Record<string, unknown>;
    expect("feeOverridePatch" in body).toBe(false);
    expect("feeOverrideJson" in body).toBe(false);
    expect("expectedFeeOverrides" in body).toBe(false);
    expect("arrangementJson" in body).toBe(true);
  });

  it("unticking clears only the monthly entry", async () => {
    mountPage("/admin/partners/p-a");
    await waitFor(() => expect(val("input-price-minor")).toBe("49900"));
    fireEvent.click(screen.getByTestId("checkbox-price-override"));
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = puts()[0].body as Record<string, unknown>;
    expect(body.feeOverridePatch).toEqual({ subscription_monthly: null });
    expect(body.expectedFeeOverrides).toEqual({ subscription_monthly: MONTHLY_A });
  });

  it("monthly amounts are exact non-negative integers and need an explicit currency", async () => {
    mountPage("/admin/partners/p-b");
    await waitFor(() => expect(screen.getByTestId("text-annual-current")).toBeTruthy());
    fireEvent.click(screen.getByTestId("checkbox-price-override"));
    expect(val("select-monthly-currency")).toBe("");
    for (const bad of ["12.5", "1,000", "-1", "1e3", "12abc"]) {
      fireEvent.change(screen.getByTestId("input-price-minor"), { target: { value: bad } });
      saveArrangement();
      await waitFor(() => expect(toastMock).toHaveBeenCalled());
      toastMock.mockClear();
    }
    fireEvent.change(screen.getByTestId("input-price-minor"), { target: { value: "0" } });
    saveArrangement();
    await waitFor(() => expect(toastMock).toHaveBeenCalled());
    expect(puts()).toHaveLength(0);
    fireEvent.change(screen.getByTestId("select-monthly-currency"), { target: { value: "JPY" } });
    expect(screen.getByTestId("text-monthly-exponent").textContent).toBe("JPY has exponent 0: minor units are whole JPY");
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = puts()[0].body as Record<string, unknown>;
    expect(body.feeOverridePatch).toEqual({ subscription_monthly: { amountMinor: 0, currency: "JPY" } });
    expect(body.expectedFeeOverrides).toEqual({ subscription_monthly: null });
  });

  it("navigating to another partner re-seeds both forms (no cross-partner state)", async () => {
    const { navigate } = mountPage("/admin/partners/p-a");
    await waitFor(() => expect(val("input-price-minor")).toBe("49900"));
    fireEvent.change(screen.getByTestId("select-annual-mode"), { target: { value: "custom" } });
    fireEvent.change(screen.getByTestId("input-annual-reason"), { target: { value: "typed for A" } });
    act(() => navigate("/admin/partners/p-b"));
    await waitFor(() => expect(screen.getByTestId("text-annual-current").textContent).toContain("tier annual price applies"));
    await waitFor(() => expect(val("input-price-minor")).toBe(""));
    expect(val("select-monthly-currency")).toBe("");
    expect(val("select-annual-mode")).toBe("");
    expect(val("input-annual-reason")).toBe("");
    fireEvent.click(screen.getByTestId("checkbox-price-override"));
    fireEvent.change(screen.getByTestId("input-price-minor"), { target: { value: "100" } });
    fireEvent.change(screen.getByTestId("select-monthly-currency"), { target: { value: "USD" } });
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0].url).toBe("/api/admin/partners/p-b/fee-override");
    expect((puts()[0].body as Record<string, unknown>).expectedFeeOverrides).toEqual({ subscription_monthly: null });
  });
});

describe("PP2667 PartnerDetail review fixes", () => {
  it.each(["500", "not-ok"] as const)("annual reload on the page rejects a %s read and keeps the card, base and stale state", async (feeGetMode) => {
    let feeGetFails = false;
    handler = (c) => {
      if (c.method === "PUT") {
        return json(409, { ok: false, error: "PARTNER_SETUP_PRICE_CHANGED", message: "This price was edited elsewhere. Reload it before saving." });
      }
      if (feeGetFails && c.method === "GET" && c.url === "/api/admin/partners/p-a/fee-override") {
        return feeGetMode === "500" ? json(500, { ok: false, error: "fee_override_read_failed" }) : json(200, { ok: false });
      }
      return pageHandler(c);
    };
    mountPage("/admin/partners/p-a");
    await waitFor(() => expect(screen.getByTestId("text-annual-current").textContent).toContain("Free: an individual annual exemption"));
    fireEvent.change(screen.getByTestId("select-annual-mode"), { target: { value: "custom" } });
    fireEvent.change(screen.getByTestId("select-annual-currency"), { target: { value: "USD" } });
    fireEvent.change(screen.getByTestId("input-annual-minor"), { target: { value: "500" } });
    fireEvent.change(screen.getByTestId("input-annual-reason"), { target: { value: "r" } });
    fireEvent.click(screen.getByTestId("button-annual-review"));
    fireEvent.click(screen.getByTestId("button-annual-confirm"));
    await screen.findByTestId("button-annual-reload");
    feeGetFails = true;
    fireEvent.click(screen.getByTestId("button-annual-reload"));
    await waitFor(() => expect(screen.getByTestId("text-annual-error").textContent).toContain("could not be reloaded"));
    expect(screen.getByTestId("text-annual-current").textContent).toContain("Free: an individual annual exemption of 0 minor units, USD");
    expect(screen.getByTestId("button-annual-reload")).toBeTruthy();
  });

  it("a monthly save that completes after navigating away does not re-base the new partner", async () => {
    let release: (() => void) | null = null;
    handler = (c) => {
      if (c.method === "PUT" && c.url === "/api/admin/partners/p-a/fee-override") {
        return new Promise<Response>((resolve) => { release = () => resolve(json(200, { ok: true })); });
      }
      return pageHandler(c);
    };
    const { navigate } = mountPage("/admin/partners/p-a");
    await waitFor(() => expect(val("input-price-minor")).toBe("49900"));
    fireEvent.change(screen.getByTestId("input-price-minor"), { target: { value: "39900" } });
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(1));
    act(() => navigate("/admin/partners/p-b"));
    await waitFor(() => expect(screen.getByTestId("text-annual-current").textContent).toContain("tier annual price applies"));
    await waitFor(() => expect(val("input-price-minor")).toBe(""));
    await act(async () => { release?.(); });
    await waitFor(() => expect((screen.getByTestId("button-save-arrangement") as HTMLButtonElement).disabled).toBe(false));
    // B's form is still B's: nothing stored, so a fresh monthly price expects null, not A's saved value.
    expect(val("input-price-minor")).toBe("");
    fireEvent.click(screen.getByTestId("checkbox-price-override"));
    fireEvent.change(screen.getByTestId("input-price-minor"), { target: { value: "100" } });
    fireEvent.change(screen.getByTestId("select-monthly-currency"), { target: { value: "USD" } });
    saveArrangement();
    await waitFor(() => expect(puts()).toHaveLength(2));
    expect(puts()[1].url).toBe("/api/admin/partners/p-b/fee-override");
    expect((puts()[1].body as Record<string, unknown>).expectedFeeOverrides).toEqual({ subscription_monthly: null });
  });
});

// ── 3. the partner dashboard plan card: configured price versus current subscription ─────────

const DASH_SNAPSHOT = {
  portfolio: { attributedCompanies: 0, totalSpvCommittedMinor: 0, totalFundCommittedMinor: 0 },
  pipeline: { byStage: {}, topDeals: [] },
  recentActivity: [],
  team: { activeSeats: 1, pendingInvitations: 0, seatLimit: 3 },
  empty: false,
};
const CONFIGURED_PLAN = {
  effectivePrice: { amountMinor: 240000, currency: "USD", source: "partner_override", billingPeriod: "annual" },
  advertisedPrice: null,
  commission: { rate: 0.1, via: "tier" },
  arrangement: {},
  quotaProgress: { metric: "registered_companies", registeredThisPeriod: 0, threshold: null, period: "month", enforcement: "report", met: false },
};
let meBody: unknown;
function dashHandler(c: Call): Response {
  if (c.url === "/api/feature-flags") return json(200, { PARTNER_WORKSPACE_ENABLED: true });
  if (c.url === "/api/partner/me/dashboard") return json(200, DASH_SNAPSHOT);
  if (c.url === "/api/partner/me") return json(200, meBody);
  return json(200, {});
}
function mountDashboard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PartnerDashboard />
    </QueryClientProvider>,
  );
}

describe("PP2667 partner dashboard plan display", () => {
  beforeEach(() => { handler = dashHandler; });

  it("no active subscription: configured future price, clearly not billed, no automatic charge", async () => {
    meBody = {
      partnerId: "p-dash", tier: "catalyst", effectivePlan: CONFIGURED_PLAN, effectivePlanError: null, subscriptionState: "unsubscribed",
      planDisplay: { state: "unsubscribed", configuredCycle: "annual", currentSubscription: null, error: null },
    };
    mountDashboard();
    const label = await screen.findByTestId("plan-price-label-advertised");
    expect(label.textContent?.trim()).toBe("Configured future price (no active subscription)");
    expect(screen.getByTestId("kpi-plan-price").textContent).toContain("2,400.00");
    expect(screen.getByTestId("plan-price-not-billed").textContent).toContain("You are not currently billed a subscription.");
    expect(screen.getByTestId("plan-price-not-billed").textContent).toContain("future annual subscription; nothing is charged automatically");
    expect(screen.queryByTestId("plan-current-subscription")).toBeNull();
    expect(screen.queryByTestId("plan-price-not-current-charge")).toBeNull();
    expect(screen.getByTestId("card-plan").textContent).not.toContain("Your subscription");
  });

  it("active subscription: configured price is labelled as not the billed amount; the persisted amount is shown separately", async () => {
    meBody = {
      partnerId: "p-dash", tier: "catalyst", effectivePlan: CONFIGURED_PLAN, effectivePlanError: null, subscriptionState: "subscribed",
      planDisplay: {
        state: "subscribed", configuredCycle: "annual",
        currentSubscription: { amountMinor: 19900, currency: "USD", billingPeriod: "monthly", source: "legacy" },
        error: null,
      },
    };
    mountDashboard();
    const label = await screen.findByTestId("plan-price-label-configured");
    expect(label.textContent?.trim()).toBe("Configured future price");
    expect(screen.getByTestId("kpi-plan-price").textContent).toContain("2,400.00");
    expect(screen.getByTestId("plan-price-not-current-charge").textContent).toContain("This configured price is not your current billed amount.");
    expect(screen.getByTestId("link-plan-subscription-tab").getAttribute("href")).toBe("/collective/partner/billing?tab=subscription");
    expect(screen.getByTestId("kpi-current-subscription").textContent).toContain("199.00");
    expect(screen.getByTestId("kpi-current-subscription-period").textContent).toBe("USD per month");
    expect(screen.queryByTestId("plan-price-not-billed")).toBeNull();
    expect(screen.getByTestId("price-custom-badge")).toBeTruthy();
  });

  it("unknown state: no figure; the server's error is shown through the existing plan-error card", async () => {
    const MSG = "Current subscription details could not be verified. Review the Subscription tab before relying on a displayed price.";
    meBody = {
      partnerId: "p-dash", tier: "catalyst", effectivePlan: null, subscriptionState: "unknown",
      effectivePlanError: { code: "PARTNER_SUBSCRIPTION_DISPLAY_UNAVAILABLE", tier: "catalyst", message: MSG },
      planDisplay: { state: "unknown", configuredCycle: null, currentSubscription: null, error: MSG },
    };
    mountDashboard();
    const reason = await screen.findByTestId("plan-unavailable-reason");
    expect(reason.getAttribute("role")).toBe("alert");
    expect(reason.textContent).toBe(MSG);
    expect(screen.queryByTestId("card-plan")).toBeNull();
    expect(screen.queryByTestId("kpi-plan-price")).toBeNull();
    expect(screen.queryByTestId("plan-current-subscription")).toBeNull();
  });

  it("an older server without planDisplay keeps the subscriptionState branch and adds no new notes", async () => {
    meBody = { partnerId: "p-dash", tier: "catalyst", effectivePlan: CONFIGURED_PLAN, effectivePlanError: null, subscriptionState: "unsubscribed" };
    mountDashboard();
    await screen.findByTestId("plan-price-label-advertised");
    expect(screen.getByTestId("plan-price-not-billed")).toBeTruthy();
    expect(screen.queryByTestId("plan-price-not-current-charge")).toBeNull();
    expect(screen.queryByTestId("plan-current-subscription")).toBeNull();
  });
});
