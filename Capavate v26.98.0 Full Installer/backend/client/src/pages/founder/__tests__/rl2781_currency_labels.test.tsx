/**
 * S20: real page rendering with HTTP response fixtures, not replacement forms.
 * Monetary parser, currency selector and save handlers are the production ones.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import RoundNew from "../RoundNew";
import Rounds from "../Rounds";
import ApplyToCollective from "../ApplyToCollective";
import CollectiveApplications from "@/pages/admin/CollectiveApplications";
import AdminPlatformFees from "@/pages/admin/AdminPlatformFees";
import InvestorDetail from "@/pages/admin/InvestorDetail";

const company = vi.hoisted(() => ({ id: "co_label", defaultCurrency: "CAD" as string | null }));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => company.id,
  useActiveCompany: () => ({
    isLoading: false,
    data: { company: { ...company, companyName: "Label test company", billing: { plan: "founder_pro" } } },
  }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", async () => ({
  ...await vi.importActual<Record<string, unknown>>("wouter"),
  useLocation: () => ["/founder/rounds", vi.fn()],
  useRoute: () => [true, { id: "contact_label" }],
}));

let currency: string | null;
let patches: Record<string, unknown>[];
let roundExtra: Record<string, unknown>;
let mrr: number | undefined;
function response(body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: true, status: 200, text: async () => text, json: async () => JSON.parse(text),
    clone: () => response(body) } as Response;
}
function mount(Page: typeof RoundNew) {
  const qc = new QueryClient({ defaultOptions: {
    queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, gcTime: 0 },
    mutations: { retry: false },
  } });
  const tree = () => <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
    <Page />
  </TooltipProvider></RoleProvider></QueryClientProvider>;
  const view = render(tree());
  return { ...view, refresh: () => view.rerender(tree()) };
}
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  company.id = "co_label";
  company.defaultCurrency = "CAD";
  currency = "HKD";
  patches = [];
  roundExtra = {};
  mrr = 12500.5;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const path = String(url);
    if (init?.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      patches.push(body);
      return response({ ok: true, round: { id: "rnd_label", ...body },
        savedFields: Object.keys(body), removedFields: [], notStoredFields: [] });
    }
    if (path.includes("/api/admin/collective/applications")) return response({ items: [
      { id: "app_label", companyName: "MRR test company", status: "submitted",
        submittedAt: "2026-11-01T12:00:00Z", tractionMrr: mrr },
    ], count: 1 });
    if (path.includes("/api/rounds")) return response([{
      id: "rnd_label", companyId: company.id, company: "Label test company",
      name: "Label round", type: "seed", instrument: "preferred", state: "active",
      targetAmount: 600000, raisedAmount: 0, preMoney: 2000000, postMoney: 2600000,
      pricePerShare: 1, minTicket: 100, currency, closeDate: "2027-12-31",
      ...roundExtra,
    }]);
    if (path.includes("/api/auth/me")) return response({ id: "u_label", role: "founder" });
    if (path.endsWith("/api/admin/contacts/contact_label")) return response({ ok: true, contact: {
      id: "contact_label", kind: "investor", legalName: "Label Investor", displayName: "Label Investor",
      email: "label@example.test", type: "institutional", status: "active", verification: "unverified",
      region: "CA", version: 1, tags: [], roles: [], capabilities: [], industries: [], stages: [],
      companyIds: [], notes: "", hqCity: "", hqCountry: "CA",
      aumCurrency: "CAD", aumMinor: 1234500, checkSizeMinMinor: 10000, checkSizeMaxMinor: 50000,
    } });
    if (path.endsWith("/history")) return response({ ok: true, history: [], chain: { ok: true } });
    if (path.endsWith("/profile")) return response({ legal: { region: "CA" } });
    if (path.includes("/api/admin/platform-fees")) return response({ fees: [] });
    if (path.includes("/api/admin/collective/application-fee")) return response({ amountMinor: 30000, currency: "CAD" });
    if (path.includes("subscription-tiers")) return response({ tiers: [{
      id: "annual", key: "annual", slug: "annual", name: "Annual", amountMinor: 40000, currency: "HKD", billingPeriod: "year",
    }] });
    if (path.includes("application-fee")) return response({ amountMinor: 30000, currency: "CAD" });
    if (path.includes("/mine")) return response(null);
    if (path.includes("name-availability")) return response({ available: true });
    return response([]);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function wizardTerms(category = "priced", instrument = "preferred") {
  fireEvent.change(await screen.findByTestId("input-round-name"), { target: { value: "Label round" } });
  fireEvent.click(screen.getByTestId(`round-category-${category}`));
  fireEvent.click(await screen.findByTestId(`instrument-${instrument}`));
  fireEvent.click(screen.getByTestId("button-next"));
}
async function editRound() {
  fireEvent.click(await screen.findByTestId("button-edit-rnd_label"));
  return screen.findByTestId("dialog-edit-terms");
}

describe("S20 currency labels rendered in production pages", () => {
  it("wizard uses the company record and keeps entered money unchanged", async () => {
    mount(RoundNew);
    await wizardTerms();
    expect(await screen.findByText("Target raise (CAD)")).toBeTruthy();
    expect(screen.getByText("Pre-money valuation (CAD)")).toBeTruthy();
    expect(screen.getByText(/Price per share \(CAD\)/)).toBeTruthy();
    expect(screen.getByText("Minimum ticket (CAD)")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-target"), { target: { value: "12345" } });
    const before = (screen.getByTestId("input-target") as HTMLInputElement).value;
    fireEvent.click(screen.getByTestId("button-prev"));
    fireEvent.click(screen.getByTestId("select-round-currency"));
    fireEvent.click(await screen.findByRole("option", { name: /HKD/ }));
    fireEvent.click(screen.getByTestId("button-next"));
    expect(await screen.findByText("Target raise (HKD)")).toBeTruthy();
    expect((screen.getByTestId("input-target") as HTMLInputElement).value).toBe(before);
  });
  it("round HKD beats company CAD in the mounted edit form", async () => {
    mount(Rounds);
    expect((await editRound()).textContent).toContain("Target amount (HKD)");
  });
  it.each([["unpriced", "safe_post", "Valuation cap"], ["warrants", "warrant", "Strike price"]])(
    "wizard %s labels follow JPY without changing instrument controls", async (category, instrument, label) => {
      company.defaultCurrency = "JPY";
      mount(RoundNew);
      await wizardTerms(category, instrument);
      expect(await screen.findByText(`${label} (JPY)`)).toBeTruthy();
      if (category === "unpriced") expect(screen.getByText("Target raise (JPY)")).toBeTruthy();
    },
  );
  it("missing round currency falls back only in the label, not the save payload", async () => {
    currency = null;
    mount(Rounds);
    expect((await editRound()).textContent).toContain("Min ticket (CAD)");
    fireEvent.change(screen.getByTestId("input-target"), { target: { value: "700000" } });
    fireEvent.click(screen.getByTestId("button-save-terms"));
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0].currency).not.toBe("CAD");
    expect(patches[0].targetAmount).toBe(700000);
  });
  it("unsupported recorded round code never falls back to company CAD", async () => {
    currency = "ZZZ";
    mount(Rounds);
    expect((await editRound()).textContent).toContain("Min ticket (ZZZ — unsupported recorded code)");
  });
  it("neither currency on record keeps the refusal", async () => {
    currency = null;
    company.defaultCurrency = null;
    mount(Rounds);
    expect((await editRound()).textContent).toContain("Min ticket (currency not on record)");
  });
  it.each([
    [null, "CAD", "CAD"],
    [null, null, "currency not on record"],
    ["ZZZ", "CAD", "ZZZ — unsupported recorded code"],
  ])("pool-derived figures and input labels share recorded precedence for round %s / company %s", async (roundCode, companyCode, expected) => {
    currency = roundCode;
    company.defaultCurrency = companyCode;
    roundExtra = {
      preMoney: 4000000, targetAmount: 1000000, pricePerShare: null,
      fdPreMoneyShares: 4000000, optionPoolPostPercent: "10", optionPoolMode: "pre_money",
    };
    mount(Rounds);
    expect((await editRound()).textContent).toContain(`Min ticket (${expected})`);
    expect((await screen.findByTestId("edit-pool-derived-pps")).textContent).toContain(`(${expected})`);
  });
  it("company switch updates the open direct-application MRR label without converting its input", async () => {
    const view = mount(ApplyToCollective);
    const tab = await screen.findByTestId("tab-direct");
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    expect(await screen.findByText("MRR (CAD)")).toBeTruthy();
    const label = screen.getByText("MRR (CAD)");
    const input = label.parentElement!.querySelector("input")!;
    fireEvent.change(input, { target: { value: "12345" } });
    company.id = "co_label_hkd";
    company.defaultCurrency = "HKD";
    view.refresh();
    expect(await screen.findByText("MRR (HKD)")).toBeTruthy();
    expect((screen.getByText("MRR (HKD)").parentElement!.querySelector("input")!).value).toBe("12345");
  });
  it("admin MRR list and detail show the entered number without inventing dollars", async () => {
    mount(CollectiveApplications);
    const value = await screen.findByText("12,500.5");
    expect(value.parentElement!.textContent).toContain("as entered; currency not recorded");
    expect(value.parentElement!.textContent).not.toContain("$");
    fireEvent.click(screen.getByText("MRR test company"));
    expect(await screen.findAllByText("12,500.5")).toHaveLength(2);
    expect(screen.getAllByText("as entered; currency not recorded")).toHaveLength(2);
  });
  it.each([0, undefined])("admin MRR keeps the base zero/absent display for %s", async value => {
    mrr = value;
    mount(CollectiveApplications);
    const row = (await screen.findByText("MRR test company")).closest("tr")!;
    expect(row.cells[1].textContent).toBe("—as entered; currency not recorded");
    fireEvent.click(screen.getByText("MRR test company"));
    const hints = await screen.findAllByText("as entered; currency not recorded");
    expect(hints).toHaveLength(value === undefined ? 1 : 2);
    if (value !== undefined) expect(hints[1].parentElement!.textContent).toContain("—as entered; currency not recorded");
  });
  it("admin flat and tier labels track their adjacent controls, keeping raw amounts intact", async () => {
    mount(AdminPlatformFees);
    fireEvent.click(await screen.findByTestId("tab-collective"));
    expect(await screen.findByText("Amount (CAD)")).toBeTruthy();
    const amount = screen.getByTestId("input-collective-application-fee-amount") as HTMLInputElement;
    const before = amount.value;
    fireEvent.change(screen.getByTestId("input-collective-application-fee-currency"), { target: { value: "JPY" } });
    expect(screen.getByText("Amount (JPY)")).toBeTruthy();
    expect(amount.value).toBe(before);
    expect(await screen.findByText("Amount (HKD)")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-collective-member-subscription-tiers-new-currency"), { target: { value: "KWD" } });
    expect(screen.getByText("Amount (KWD)")).toBeTruthy();
  });
  it("admin empty currency labels match the unchanged USD save defaults for flat, new and existing tiers", async () => {
    mount(AdminPlatformFees);
    fireEvent.click(await screen.findByTestId("tab-collective"));
    await screen.findByText("Amount (CAD)");
    for (const testid of [
      "input-collective-application-fee-currency",
      "input-collective-member-subscription-tiers-new-currency",
      "input-collective-member-subscription-tiers-annual-currency",
    ]) {
      fireEvent.change(screen.getByTestId(testid), { target: { value: "" } });
    }
    expect(screen.getAllByText("Amount (USD)")).toHaveLength(3);
    expect(screen.queryByText(/Amount \(currency not on record\)/)).toBeNull();
  });
  it("admin AUM and both check labels use the same recorded currency and neutral units", async () => {
    mount(InvestorDetail);
    const tab = await screen.findByTestId("tab-investor-profile");
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    expect(await screen.findByText("AUM (CAD)")).toBeTruthy();
    expect(screen.getByText("Check Size Min (CAD)")).toBeTruthy();
    expect(screen.getByText("Check Size Max (CAD)")).toBeTruthy();
    expect(screen.getByText("Stored as integer minor units. Enter an amount in the currency shown.")).toBeTruthy();
    const before = (screen.getByTestId("input-aum") as HTMLInputElement).value;
    fireEvent.change(screen.getByTestId("input-aum-currency"), { target: { value: "HKD" } });
    expect(screen.getByText("AUM (HKD)")).toBeTruthy();
    expect(screen.getByText("Check Size Min (HKD)")).toBeTruthy();
    expect(screen.getByText("Check Size Max (HKD)")).toBeTruthy();
    expect((screen.getByTestId("input-aum") as HTMLInputElement).value).toBe(before);
    fireEvent.change(screen.getByTestId("input-aum-currency"), { target: { value: "" } });
    expect(screen.getByText("AUM (USD)")).toBeTruthy();
    expect(screen.getByText("Check Size Min (USD)")).toBeTruthy();
    expect(screen.getByText("Check Size Max (USD)")).toBeTruthy();
  });
});
