import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mock = vi.hoisted(() => ({
  api: vi.fn(), records: {} as Record<string, any>, keys: [] as readonly string[],
  audience: "partner" as "partner" | "founder",
}));
vi.mock("@/lib/queryClient", async (original) => ({
  ...await original<typeof import("@/lib/queryClient")>(), apiRequest: (...args: unknown[]) => mock.api(...args),
}));
vi.mock("@/lib/guidance", async (original) => ({
  ...await original<typeof import("@/lib/guidance")>(),
  useGuidance: (keys: readonly string[]) => {
    mock.keys = keys;
    return { records: Object.fromEntries(Object.entries(mock.records).filter(([key, record]) =>
      keys.includes(key) && (record.audience === mock.audience || record.audience === "all"))) };
  },
}));
vi.mock("@/components/DisclosureNotice", () => ({
  DisclosureNotice: ({ onAccepted }: { onAccepted: (value: { versionId: string }) => void }) =>
    <button onClick={() => onAccepted({ versionId: "dv_w402" })}>Accept test notice</button>,
}));

import { ApiError } from "@/lib/queryClient";
import { formatMinor } from "@/lib/currency";
import { VerificationProviderCard } from "../VerificationProviderCard";
import { VerificationOptInCard } from "../../founder/VerificationOptInCard";

const base = "/api/partner/me/verification-provider";
const P = "verification.provider.selection";
const records = [
  ...JSON.parse(readFileSync(join(process.cwd(), "scripts/guidance/seed_inputs/wave4/items/W4-02.json"), "utf8")),
  ...JSON.parse(readFileSync(join(process.cwd(), "scripts/guidance/seed_inputs/wave2/items/W2-05.json"), "utf8")),
];
const text = (key: string) => records.find((r: any) => r.key === key).body;
const clients: QueryClient[] = [];

function mount(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

const provider = (key: string, cost: number | null) => ({
  key, displayName: `Provider ${key}`, sandbox: true, sourceRefs: [`verification_provider:${key}`],
  cost: cost === null ? null : { providerKey: key, unitCostMinor: cost, currency: "CAD" },
});

beforeEach(() => {
  mock.records = Object.fromEntries(records.map((r: any) => [r.key, r]));
  mock.audience = "partner";
  mock.keys = []; mock.api.mockReset();
});
afterEach(() => { cleanup(); for (const client of clients.splice(0)) client.clear(); });

it("shows every database-configured provider cost, an honest missing-cost state and sandbox guidance", async () => {
  mock.api.mockResolvedValue({ json: async () => ({ selection: null, providers: [provider("a", 1250), provider("b", null)] }) });
  mount(<VerificationProviderCard />);
  expect(await screen.findByTestId("verification-provider-cost-a")).toHaveProperty("textContent", expect.stringContaining(formatMinor(1250, "CAD")));
  expect(screen.getByTestId("verification-provider-cost-b").textContent).toBe(text(`${P}.cost_missing`));
  expect(screen.getAllByText(text(`${P}.sandbox`))).toHaveLength(2);
  expect(screen.getByText(text("verification.provider.not_selected_by_owner"))).toBeTruthy();
  expect(screen.getByTestId("verification-provider-save")).toHaveProperty("disabled", true);
  expect(mock.keys).toContain("verification.provider.frozen_on_request");
});

it("requires a reason, saves the selected provider and displays the persisted selection", async () => {
  let selection: any = null;
  const writes: any[] = [];
  mock.api.mockImplementation(async (method: string, _url: string, body: any) => {
    if (method === "PUT") {
      writes.push(body); selection = { partnerId: "p_current", providerKey: body.providerKey, version: 1 };
    }
    return { json: async () => ({ selection, providers: [provider("a", 1250), provider("b", null)] }) };
  });
  mount(<VerificationProviderCard />);
  fireEvent.click(await screen.findByTestId("verification-provider-b"));
  expect(screen.getByTestId("verification-provider-save")).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByTestId("verification-provider-reason"), { target: { value: " Sandbox evaluation " } });
  fireEvent.click(screen.getByTestId("verification-provider-save"));
  await screen.findByText(text(`${P}.saved`));
  expect(writes).toEqual([{ providerKey: "b", reason: "Sandbox evaluation" }]);
  expect(screen.getByTestId("verification-provider-b")).toHaveProperty("checked", true);
  expect(screen.getByTestId("verification-provider-reason")).toHaveProperty("value", "");
});

it("shows a save refusal without claiming success or dropping the chosen provider", async () => {
  mock.api.mockImplementation(async (method: string) => {
    if (method === "PUT") throw new ApiError(409, "Unavailable", "PROVIDER_NOT_AVAILABLE_FOR_PARTNER",
      { guidanceKey: "verification.provider.not_available_for_partner" });
    return { json: async () => ({ selection: null, providers: [provider("a", 1250)] }) };
  });
  mount(<VerificationProviderCard />);
  fireEvent.click(await screen.findByTestId("verification-provider-a"));
  fireEvent.change(screen.getByTestId("verification-provider-reason"), { target: { value: "Evaluation" } });
  fireEvent.click(screen.getByTestId("verification-provider-save"));
  expect((await screen.findByRole("alert")).textContent).toBe(text("verification.provider.not_available_for_partner"));
  expect(screen.queryByText(text(`${P}.saved`))).toBeNull();
  expect(screen.getByTestId("verification-provider-a")).toHaveProperty("checked", true);
});

it("shows a read failure and no save action", async () => {
  mock.api.mockRejectedValue(new Error("Test read failure"));
  mount(<VerificationProviderCard />);
  expect((await screen.findByRole("alert")).textContent).toBe(text(`${P}.unavailable`));
  expect(screen.queryByTestId("verification-provider-save")).toBeNull();
});

it("treats a payload without a provider list as unavailable and renders nothing from it (LD-W4-B24)", async () => {
  mock.api.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
  mount(<VerificationProviderCard />);
  expect((await screen.findByRole("alert")).textContent).toBe(text(`${P}.unavailable`));
  expect(screen.queryByTestId("verification-provider-save")).toBeNull();
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
});

it("shows an unavailable saved provider and no selectable provider without inventing a replacement", async () => {
  mock.api.mockResolvedValue({ json: async () => ({
    selection: { partnerId: "p", providerKey: "disabled", version: 1 }, providers: [],
  }) });
  mount(<VerificationProviderCard />);
  expect((await screen.findByRole("alert")).textContent).toBe(text("verification.provider.not_available_for_partner"));
  expect(screen.getByText(text(`${P}.no_providers`))).toBeTruthy();
  expect(screen.getByTestId("verification-provider-save")).toHaveProperty("disabled", true);
});

it("re-quotes a newly selected reviewer before saving and explicitly clears the reviewer on returning to the founder team", async () => {
  mock.audience = "founder";
  const gets: string[] = [], writes: any[] = [];
  let release: (() => void) | undefined;
  let hold = true;
  mock.api.mockImplementation(async (method: string, url: string, body: any) => {
    if (url.endsWith("/verification-costs")) return { json: async () => ({ requests: [] }) };
    if (method === "PUT") { writes.push(body); return { json: async () => ({ ok: true }) }; }
    gets.push(url);
    const params = new URL(url, "http://test").searchParams;
    const reviewer = params.get("reviewerPartnerId");
    const checks = (params.get("checks") || "identity").split(",");
    if (reviewer === "p_new" && hold) {
      await new Promise<void>((resolve) => { release = resolve; });
    }
    return { json: async () => ({
      optin: null, checksSupported: ["identity"], disclosureVersionId: "dv_w402",
      reviewers: [{ partnerId: "p_new", partnerName: "New reviewer" }],
      quote: { checks, providerKey: reviewer ? "b" : "a", providerName: reviewer ? "Provider B" : "Provider A",
        costMinor: reviewer ? 1500 : 700, currency: "CAD", quoteHash: `q:${reviewer || "none"}` },
    }) };
  });
  mount(<VerificationOptInCard roundId="w402_round" />);
  fireEvent.click(await screen.findByTestId("checkbox-verification-enabled"));
  fireEvent.click(screen.getByText("Accept test notice"));
  await waitFor(() => expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", false));
  fireEvent.click(screen.getByTestId("radio-reviewer-partner-p_new"));
  await waitFor(() => expect(gets.some((url) => new URL(url, "http://test").searchParams.get("reviewerPartnerId") === "p_new")).toBe(true));
  expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", true);
  expect(writes).toHaveLength(0);
  hold = false; release!();
  await waitFor(() => expect(screen.getByTestId("verification-quote-provider").textContent).toContain("Provider B"));
  await waitFor(() => expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", false));
  fireEvent.click(screen.getByTestId("button-save-verification"));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ reviewerKind: "partner", reviewerPartnerId: "p_new", quoteHash: "q:p_new" });
  fireEvent.click(screen.getByTestId("radio-reviewer-founder_team"));
  await waitFor(() => expect(gets.some((url) => {
    const p = new URL(url, "http://test").searchParams;
    return p.has("reviewerPartnerId") && p.get("reviewerPartnerId") === "";
  })).toBe(true));
  await waitFor(() => expect(screen.getByTestId("verification-quote-provider").textContent).toContain("Provider A"));
});

it("keeps recovery controls available when a saved reviewer's provider is unusable", async () => {
  mock.audience = "founder";
  const writes: any[] = [];
  let current = { version: 1, enabled: true, reviewerKind: "partner", reviewerPartnerId: "p_unusable", checks: ["identity"] };
  mock.api.mockImplementation(async (method: string, url: string, body: any) => {
    if (url.endsWith("/verification-costs")) return { json: async () => ({ requests: [] }) };
    if (method === "PUT") {
      writes.push(body); current = { ...current, enabled: body.enabled, version: 2 };
      return { json: async () => ({ ok: true }) };
    }
    const params = new URL(url, "http://test").searchParams;
    const founderTeam = params.has("reviewerPartnerId") && params.get("reviewerPartnerId") === "";
    return { json: async () => ({
      optin: current, checksSupported: ["identity"], disclosureVersionId: "dv_w402",
      reviewers: [{ partnerId: "p_unusable", partnerName: "Saved reviewer" }],
      quote: founderTeam
        ? { checks: ["identity"], providerKey: "a", providerName: "Provider A", costMinor: 700, currency: "CAD", quoteHash: "q:founder" }
        : { state: "provider_unavailable", code: "PROVIDER_NOT_AVAILABLE_FOR_PARTNER",
          guidanceKey: "verification.provider.not_available_for_founder" },
    }) };
  });
  mount(<VerificationOptInCard roundId="w402_unavailable" />);
  expect((await screen.findByTestId("verification-quote-unavailable")).textContent)
    .toBe(text("verification.provider.not_available_for_founder"));
  expect(mock.keys).toContain("verification.provider.not_available_for_founder");
  expect(mock.keys).not.toContain("verification.provider.not_available_for_partner");
  await waitFor(() => expect(screen.getByTestId("radio-reviewer-partner-p_unusable")).toHaveProperty("checked", true));
  fireEvent.click(screen.getByText("Accept test notice"));
  expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByTestId("radio-reviewer-founder_team"));
  await screen.findByTestId("verification-quote-provider");
  await waitFor(() => expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", false));
  fireEvent.click(screen.getByTestId("radio-reviewer-partner-p_unusable"));
  await screen.findByTestId("verification-quote-unavailable");
  expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByTestId("checkbox-verification-enabled"));
  await waitFor(() => expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", false));
  fireEvent.click(screen.getByTestId("button-save-verification"));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ enabled: false, reviewerPartnerId: "p_unusable", quoteHash: "" });
});

it.each([true, false])("keeps an unlinked saved reviewer's recovery controls with enabled=%s", async (initiallyEnabled) => {
  mock.audience = "founder";
  const writes: any[] = [], gets: string[] = [];
  let current = { version: 1, enabled: initiallyEnabled, reviewerKind: "partner", reviewerPartnerId: "p_unlinked", checks: ["identity"] };
  mock.api.mockImplementation(async (method: string, url: string, body: any) => {
    if (url.endsWith("/verification-costs")) return { json: async () => ({ requests: [] }) };
    if (method === "PUT") {
      writes.push(body); current = { ...current, enabled: body.enabled, version: current.version + 1 };
      return { json: async () => ({ ok: true }) };
    }
    gets.push(url);
    const params = new URL(url, "http://test").searchParams;
    const founderTeam = params.has("reviewerPartnerId") && params.get("reviewerPartnerId") === "";
    return { json: async () => ({
      optin: current, checksSupported: ["identity"], disclosureVersionId: "dv_w402", reviewers: [],
      quote: founderTeam
        ? { checks: ["identity"], providerKey: "a", providerName: "Provider A", costMinor: 700, currency: "CAD", quoteHash: "q:founder" }
        : { state: "reviewer_unlinked", code: "VERIFICATION_REVIEWER_NOT_ELIGIBLE",
          guidanceKey: "founder.verification_optin.reviewer_unlinked" },
    }) };
  });
  mount(<VerificationOptInCard roundId={`w402_unlinked_${initiallyEnabled}`} />);
  expect((await screen.findByTestId("verification-quote-unavailable")).textContent)
    .toBe(text("founder.verification_optin.reviewer_unlinked"));
  expect(screen.getByTestId("radio-reviewer-founder_team")).toBeTruthy();
  expect(screen.queryByTestId("radio-reviewer-partner-p_unlinked")).toBeNull();
  await waitFor(() => expect(screen.getByTestId("checkbox-verification-enabled")).toHaveProperty("checked", initiallyEnabled));
  await waitFor(() => expect(gets.some((url) =>
    new URL(url, "http://test").searchParams.get("reviewerPartnerId") === "p_unlinked")).toBe(true));
  if (!initiallyEnabled) fireEvent.click(screen.getByTestId("checkbox-verification-enabled"));
  fireEvent.click(screen.getByText("Accept test notice"));
  expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByTestId("checkbox-verification-enabled"));
  await waitFor(() => expect(screen.getByTestId("button-save-verification")).toHaveProperty("disabled", false));
  fireEvent.click(screen.getByTestId("button-save-verification"));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ enabled: false, reviewerPartnerId: "p_unlinked", quoteHash: "" });
  await screen.findByText(text("founder.verification_optin.settings_saved"));
  await waitFor(() => expect(screen.getByTestId("checkbox-verification-enabled")).toHaveProperty("checked", false));
  fireEvent.click(screen.getByTestId("radio-reviewer-founder_team"));
  await screen.findByTestId("verification-quote-provider");
});
