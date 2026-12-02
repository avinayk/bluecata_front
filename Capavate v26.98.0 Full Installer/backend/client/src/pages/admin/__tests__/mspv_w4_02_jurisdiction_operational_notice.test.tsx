/**
 * MSPV Wave 4 · W4-02 (G5) · the Jurisdictions page marks an enabled profile with no managed legal form as operationally
 * blocked. The state comes from the server read model and the sentences from the guidance record it names. Nothing is
 * shown for a profile that is not enabled, for one the server reports as not blocked, or when the state cannot be read.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ stateReads: [] as string[], unreadable: new Set<string>() }));

const profile = (code: string, displayName: string, enabled: boolean) => ({
  code, displayName, countryIso2: "XX", region: null, enabled, counselReference: enabled ? "ZQ-REF" : null,
  counselSignedAt: null, adapterKey: null, latestChange: null,
});
const PROFILES = [
  profile("canadian_lp", "Canada", true),
  profile("united_kingdom", "United Kingdom", true),
  profile("cayman", "Cayman Islands", false),
  profile("singapore", "Singapore", true),
];
const RECORDS: Record<string, { title: string | null; body: string }> = {
  "jurisdiction.operationally_blocked.headline": { title: "ZQ headline title", body: "ZQ headline sentence" },
  "jurisdiction.operationally_blocked.reason.no_managed_legal_form": { title: null, body: "ZQ no form sentence" },
  "jurisdiction.operationally_blocked.reason.package_import_code_not_accepted": { title: null, body: "ZQ importer sentence" },
  "jurisdiction.operationally_blocked": { title: "ZQ help title", body: "ZQ help explanation" },
};
const BLOCKED = {
  ok: true,
  state: "operationally_blocked",
  headlineGuidanceKey: "jurisdiction.operationally_blocked.headline",
  guidanceKey: "jurisdiction.operationally_blocked",
  reasons: [
    { code: "NO_MANAGED_LEGAL_FORM", guidanceKey: "jurisdiction.operationally_blocked.reason.no_managed_legal_form" },
    { code: "PACKAGE_IMPORT_CODE_NOT_ACCEPTED", guidanceKey: "jurisdiction.operationally_blocked.reason.package_import_code_not_accepted" },
  ],
};
const UNAVAILABLE = "This guidance is not available right now.";

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    const records: Record<string, unknown> = {};
    for (const k of keys) {
      if (state.unreadable.has(k)) continue;
      records[k] = { ...(RECORDS[k] ?? { title: null, body: `[${k}]` }), why: null, example: null, version: 1 };
    }
    return { ok: true, records, missing: keys.filter((k) => !(k in records)) };
  }
  if (url === "/api/admin/jurisdictions") return { ok: true, profiles: PROFILES };
  if (url.endsWith("/operational-state")) {
    state.stateReads.push(url);
    if (url.includes("/united_kingdom/")) return BLOCKED;
    if (url.includes("/canadian_lp/")) return { ok: true, state: "no_blocker_found", headlineGuidanceKey: null, guidanceKey: null, reasons: [] };
    throw new Error("state not readable");
  }
  if (url.endsWith("/packs")) return { ok: true, packs: [], legalForms: [], requiredByForm: {}, defaultRequired: [] };
  if (url.startsWith("/api/admin/jurisdictions/pack-options")) return { ok: true, jurisdiction: "x", filingRuleSets: [], ruleSets: [], attestationTypes: [], documentTemplates: [] };
  if (url.endsWith("/history")) return { ok: true, history: [] };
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
    apiRequest: async (method: string, url: string) => {
      if (method === "GET") return { json: async () => read(url) };
      return { json: async () => ({ ok: true }) };
    },
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));

import { queryClient } from "@/lib/queryClient";
import AdminJurisdictions from "../Jurisdictions";

function renderPage() {
  render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <AdminJurisdictions />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.stateReads = [];
  state.unreadable.clear();
});

it("marks an enabled profile with no managed legal form as operationally blocked, using the approved records only", async () => {
  renderPage();
  const title = await screen.findByTestId("text-jurisdiction-blocked-title-row-united_kingdom");
  await waitFor(() => expect(title.textContent).toBe("ZQ headline sentence"));
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-blocked-reason-row-united_kingdom-NO_MANAGED_LEGAL_FORM").textContent).toBe("ZQ no form sentence"));
  expect(screen.getByTestId("text-jurisdiction-blocked-reason-row-united_kingdom-PACKAGE_IMPORT_CODE_NOT_ACCEPTED").textContent).toBe("ZQ importer sentence");
  /* The row carries the short sentences only; the longer help record belongs to the card. */
  expect(screen.queryByTestId("text-jurisdiction-blocked-body-united_kingdom")).toBeNull();
});

it("shows nothing for Canada, for a profile that is not enabled, or for a profile whose state cannot be read", async () => {
  renderPage();
  await screen.findByTestId("text-jurisdiction-blocked-title-row-united_kingdom");
  expect(screen.queryByTestId("row-jurisdiction-blocked-canadian_lp")).toBeNull();
  expect(screen.queryByTestId("row-jurisdiction-blocked-cayman")).toBeNull();
  expect(screen.queryByTestId("row-jurisdiction-blocked-singapore")).toBeNull();
  /* The state of a profile that is not enabled is never requested. */
  expect(state.stateReads.some((u) => u.includes("/cayman/"))).toBe(false);
  expect(state.stateReads.some((u) => u.includes("/canadian_lp/"))).toBe(true);
});

it("shows the sentences and the longer explanation on the profile card, and none on a profile that is not blocked", async () => {
  renderPage();
  fireEvent.click(await screen.findByTestId("button-jurisdiction-open-united_kingdom"));
  const body = await screen.findByTestId("text-jurisdiction-blocked-body-united_kingdom");
  await waitFor(() => expect(body.textContent).toBe("ZQ help explanation"));
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-blocked-title-card-united_kingdom").textContent).toBe("ZQ headline sentence"));
  expect(screen.getByTestId("text-jurisdiction-blocked-reason-card-united_kingdom-NO_MANAGED_LEGAL_FORM").textContent).toBe("ZQ no form sentence");
  fireEvent.click(screen.getByTestId("button-jurisdiction-open-canadian_lp"));
  await waitFor(() => expect(screen.queryByTestId("card-jurisdiction-blocked-united_kingdom")).toBeNull());
  expect(screen.queryByTestId("text-jurisdiction-blocked-body-canadian_lp")).toBeNull();
});

it("keeps the block visible when the longer help record is still a draft, without any sentence built in the page", async () => {
  state.unreadable.add("jurisdiction.operationally_blocked");
  renderPage();
  fireEvent.click(await screen.findByTestId("button-jurisdiction-open-united_kingdom"));
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-blocked-title-card-united_kingdom").textContent).toBe("ZQ headline sentence"));
  expect(screen.getByTestId("text-jurisdiction-blocked-reason-card-united_kingdom-NO_MANAGED_LEGAL_FORM").textContent).toBe("ZQ no form sentence");
  expect(screen.queryByTestId("text-jurisdiction-blocked-body-united_kingdom")).toBeNull();
});

it("shows the shared unavailable text, never invented prose, when a headline or reason record is missing", async () => {
  state.unreadable.add("jurisdiction.operationally_blocked.headline");
  state.unreadable.add("jurisdiction.operationally_blocked.reason.no_managed_legal_form");
  renderPage();
  const title = await screen.findByTestId("text-jurisdiction-blocked-title-row-united_kingdom");
  await waitFor(() => expect(title.textContent).toBe(UNAVAILABLE));
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-blocked-reason-row-united_kingdom-NO_MANAGED_LEGAL_FORM").textContent).toBe(UNAVAILABLE));
  expect(screen.getByTestId("text-jurisdiction-blocked-reason-row-united_kingdom-PACKAGE_IMPORT_CODE_NOT_ACCEPTED").textContent).toBe("ZQ importer sentence");
  expect(document.body.textContent).not.toMatch(/Operationally blocked/);
});
