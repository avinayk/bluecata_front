/**
 * MSPV Wave 1 · W1-07 · the investor attestation screen: both sets with the
 * dual-regime explanation, every sentence read from guidance (the why and
 * example keys of each type requested through the guidance hook), the F9
 * acknowledgement shown as conditional, signing with version and fingerprint,
 * and a stale-version refusal that reloads the text.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  writes: [] as { method: string; url: string; body: unknown }[],
  guidanceKeys: [] as string[],
  requiredReads: 0,
  refuse: null as null | { status: number; body: Record<string, unknown> },
  search: "spvId=spv_ca",
  entityResponse: null as unknown,
}));

const US_ITEM = {
  typeKey: "us_501a_self_certification",
  version: 1,
  title: "US self-certification",
  body: "I certify the US text.",
  bodySha256: "a".repeat(64),
  categories: [{ key: "us_net_worth", label: "Net worth category." }],
  offeringBasis: "506b",
  evidenceRequired: false,
  conditional: false,
  applies: true,
  state: "not_signed",
  record: null,
};
const CA_ITEM = { ...US_ITEM, typeKey: "ca_accredited_investor", title: "Canadian accredited investor", body: "I confirm the Canadian text.", bodySha256: "b".repeat(64), categories: [{ key: "individual_net_assets", label: "Net assets category.", f9_required: true }], offeringBasis: null };
const F9_ITEM = { ...US_ITEM, typeKey: "ca_f9_risk_acknowledgement", title: "Risk acknowledgement", body: "I acknowledge the risk.", bodySha256: "c".repeat(64), categories: [], offeringBasis: null, conditional: true, applies: false };
const REQUIRED = {
  ok: true,
  residencyState: "declared",
  residencyCountry: "US",
  vehicleCountry: "CA",
  dualRegime: true,
  sets: [
    { jurisdictionCode: "US", reasons: ["residency"], available: true, items: [US_ITEM] },
    { jurisdictionCode: "CA", reasons: ["vehicle"], available: true, items: [CA_ITEM, F9_ITEM] },
  ],
};
const GUIDANCE: Record<string, string> = {
  "attestation.screen.intro": "Intro text.",
  "attestation.dual_regime.explanation": "Dual regime text.",
  "attestation.state.not_signed": "Not signed text.",
  "attestation.entity.formation_basis": "Formation basis text.",
  "attestation.entity.formation_missing": "Formation missing text.",
  "attestation.f9.not_applies": "F9 only if needed text.",
  "attestation.sign.instruction": "Sign instruction text.",
  "attestation.us_501a_self_certification.why": "US why text.",
  "attestation.us_501a_self_certification.example": "US example text.",
  "attestation.recorded": "Recorded text.",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    state.guidanceKeys.push(...keys);
    const records: Record<string, unknown> = {};
    for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) };
  }
  if (url === "/api/investor/me/attestations/required?spvId=spv_ca&entityId=ent_bare") return state.entityResponse;
  if (url === "/api/investor/me/attestations/required?spvId=spv_ca" || url === "/api/investor/me/attestations/required?spvId=spv_ca&entityId=ent_1") {
    state.requiredReads += 1;
    return REQUIRED;
  }
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  class ApiError extends Error {
    constructor(public status: number, message: string, public code: string | null, public payload: unknown) {
      super(message);
    }
  }
  const queryClient = new QC({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } } });
  return {
    ApiError,
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET") return { json: async () => read(url) };
      state.writes.push({ method, url, body });
      if (state.refuse) throw new ApiError(state.refuse.status, String(state.refuse.body.message), String(state.refuse.body.error), state.refuse.body);
      return { json: async () => ({ ok: true }) };
    },
  };
});
vi.mock("wouter", () => ({
  useSearch: () => state.search,
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => (
    <header>
      <h1>{title}</h1>
      <p data-testid="text-page-description">{description}</p>
    </header>
  ),
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));

import { queryClient } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import InvestorAttestations from "../Attestations";

function mount() {
  return render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <InvestorAttestations />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
  state.guidanceKeys = [];
  state.requiredReads = 0;
  state.refuse = null;
  state.search = "spvId=spv_ca";
  state.entityResponse = null;
});

it("shows both sets with the dual-regime explanation and reads every sentence from guidance", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("text-attestations-dual-regime").textContent).toBe("Dual regime text."));
  expect(screen.getByTestId("section-attestation-set-US")).toBeTruthy();
  expect(screen.getByTestId("section-attestation-set-CA")).toBeTruthy();
  await waitFor(() => expect(screen.getByTestId("text-attestation-why-us_501a_self_certification").textContent).toBe("US why text."));
  expect(screen.getByTestId("text-attestation-example-us_501a_self_certification").textContent).toBe("US example text.");
  expect(screen.getByTestId("text-page-description").textContent).toBe("Intro text.");
  for (const k of ["attestation.ca_accredited_investor.why", "attestation.ca_accredited_investor.example", "attestation.ca_f9_risk_acknowledgement.why", "attestation.dual_regime.explanation"]) {
    expect(state.guidanceKeys).toContain(k);
  }
  expect(screen.getByTestId("text-attestation-why-ca_accredited_investor").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  expect(screen.getByTestId("text-attestation-conditional-ca_f9_risk_acknowledgement").textContent).toBe("F9 only if needed text.");
  expect(screen.getByTestId("text-attestation-state-us_501a_self_certification").textContent).toBe("Not signed text.");
});

it("signs with the version, the fingerprint and the selected category", async () => {
  mount();
  const sign = (await screen.findByTestId("button-attestation-sign-us_501a_self_certification")) as HTMLButtonElement;
  fireEvent.change(screen.getByTestId("input-attestation-name-us_501a_self_certification"), { target: { value: "Ada Investor" } });
  expect(sign.disabled).toBe(true);
  fireEvent.click(screen.getByTestId("checkbox-attestation-us_501a_self_certification-us_net_worth"));
  expect(sign.disabled).toBe(false);
  fireEvent.click(sign);
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({
    method: "POST",
    url: "/api/investor/me/attestations",
    body: { typeKey: "us_501a_self_certification", version: 1, bodySha256: "a".repeat(64), selected: ["us_net_worth"], signedName: "Ada Investor", spvId: "spv_ca" },
  });
});

it("keeps ?entityId= on the read and on the signature", async () => {
  state.search = "spvId=spv_ca&entityId=ent_1";
  mount();
  fireEvent.change(await screen.findByTestId("input-attestation-name-us_501a_self_certification"), { target: { value: "Sam Signatory" } });
  fireEvent.click(screen.getByTestId("checkbox-attestation-us_501a_self_certification-us_net_worth"));
  fireEvent.click(screen.getByTestId("button-attestation-sign-us_501a_self_certification"));
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0].url).toBe("/api/investor/me/attestations?entityId=ent_1");
  expect(state.requiredReads).toBeGreaterThan(0);
});

it("says an entity's sets are based on where it is formed, never tax residency, and points to the entity record when that is missing", async () => {
  state.search = "spvId=spv_ca&entityId=ent_bare";
  state.entityResponse = { ok: true, investorEntityId: "ent_bare", residencyBasis: "formation_jurisdiction", residencyState: "not_declared", residencyCountry: null, vehicleCountry: "CA", dualRegime: false, sets: [] };
  mount();
  await waitFor(() => expect(screen.getByTestId("text-attestations-formation-basis").textContent).toBe("Formation basis text."));
  expect(screen.getByTestId("text-attestations-formation-missing").textContent).toContain("Formation missing text.");
  expect(screen.getByTestId("link-attestations-entity-record").getAttribute("href")).toBe("/investor/entities");
  expect(screen.queryByTestId("text-attestations-residency-unknown")).toBeNull();
  expect(state.guidanceKeys).toContain("attestation.entity.open_record");
});

it("reloads the text after a stale-version refusal", async () => {
  state.refuse = { status: 409, body: { ok: false, error: "ATTESTATION_VERSION_STALE", guidanceKey: "attestation.version_stale", message: "The wording has changed", guidance: "Read again." } };
  mount();
  fireEvent.click(await screen.findByTestId("checkbox-attestation-us_501a_self_certification-us_net_worth"));
  fireEvent.change(screen.getByTestId("input-attestation-name-us_501a_self_certification"), { target: { value: "Ada Investor" } });
  const before = state.requiredReads;
  fireEvent.click(screen.getByTestId("button-attestation-sign-us_501a_self_certification"));
  await waitFor(() => expect(state.requiredReads).toBeGreaterThan(before));
});
