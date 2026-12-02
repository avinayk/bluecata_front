/**
 * MSPV Wave 0 · W0-07 · the admin Jurisdictions page: lists every profile,
 * shows its guidance from the guidance reader, saves a profile change with its
 * reason, and shows the incomplete-pack notice with the parts the server
 * reports missing.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ writes: [] as { method: string; url: string; body: unknown }[] }));

const PROFILES = [
  {
    code: "delaware",
    displayName: "United States (Delaware)",
    countryIso2: "US",
    region: "Delaware",
    enabled: false,
    counselReference: null,
    counselSignedAt: null,
    adapterKey: null,
    latestChange: { id: "jph_000000000001", seq: 1, changedAt: "2026-11-06T00:00:00.000Z", changedBy: "migration:0257", changeReason: "seed", image: { enabled: 0 } },
  },
  {
    code: "canadian_lp",
    displayName: "Canada",
    countryIso2: "CA",
    region: null,
    enabled: true,
    counselReference: "ON-2026-07",
    counselSignedAt: null,
    adapterKey: null,
    latestChange: { id: "jph_000000000017", seq: 17, changedAt: "2026-11-06T10:00:00.000Z", changedBy: "usr_admin", changeReason: "walkthrough", image: { enabled: 1 } },
  },
];
const DRAFT = {
  id: "jpk_0123456789abcdef01234567",
  legalForm: "Ontario LP",
  version: 1,
  status: "draft",
  counselReference: null,
  counselSignedAt: null,
  components: { rule_set: null, attestation_types: [], document_templates: [], filing_rules: null, tax_package: null, distribution_sequence: null, adapter_key: null },
  completeness: { required: ["rule_set", "tax_package"], missing: ["rule_set", "tax_package"], complete: false },
  approvedBy: null,
  approvedAt: null,
  retiredAt: null,
  retireReason: null,
  updatedAt: "2026-11-06T10:00:00.000Z",
  updatedBy: "usr_admin",
};
const GUIDANCE: Record<string, string> = {
  "jurisdiction.admin.enable_rule": "Enable rule text.",
  "jurisdiction.refusal.not_enabled": "Not enabled text.",
  "jurisdiction.refusal.pack_not_approved": "Pack not approved text.",
  "jurisdiction.pack.what": "Pack text.",
  "jurisdiction.pack.incomplete": "Missing: {missing}.",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    const records: Record<string, unknown> = {};
    for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) };
  }
  if (url === "/api/admin/jurisdictions") return { ok: true, profiles: PROFILES };
  if (url.endsWith("/packs"))
    return { ok: true, packs: [DRAFT], legalForms: ["Limited Partnership", "Ontario LP"], requiredByForm: { "Ontario LP": ["rule_set", "tax_package"] }, defaultRequired: ["rule_set"] };
  if (url.endsWith("/history")) return { ok: true, history: [PROFILES[1].latestChange] };
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  class ApiError extends Error {
    constructor(public status: number, message: string, public code: string | null, public payload: unknown) {
      super(message);
    }
  }
  const queryClient = new QC({
    defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } },
  });
  return {
    ApiError,
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET") return { json: async () => read(url) };
      state.writes.push({ method, url, body });
      if (url.endsWith("/approve")) {
        throw new ApiError(409, "This pack cannot be approved yet.", "JURISDICTION_PACK_INCOMPLETE", {
          error: "JURISDICTION_PACK_INCOMPLETE",
          missing: ["counsel_reference", "rule_set"],
        });
      }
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

function mount() {
  return render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <AdminJurisdictions />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
});

it("lists every profile with its state and shows the enable rule from guidance", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("row-jurisdiction-delaware")).toBeTruthy());
  expect(screen.getByTestId("badge-jurisdiction-delaware").textContent).toBe("Not enabled");
  expect(screen.getByTestId("badge-jurisdiction-canadian_lp").textContent).toBe("Enabled");
  expect(screen.getByTestId("row-jurisdiction-delaware").textContent).toContain("US, Delaware");
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-enable-rule").textContent).toBe("Enable rule text."));
});

it("saves a profile change with its reason; Save stays off until a reason is given", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("button-jurisdiction-open-delaware")).toBeTruthy());
  fireEvent.click(screen.getByTestId("button-jurisdiction-open-delaware"));
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-refusal-preview").textContent).toContain("Not enabled text."));
  const save = screen.getByTestId("button-jurisdiction-save") as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(screen.getByTestId("input-jurisdiction-counsel"), { target: { value: "DE-2026-01" } });
  fireEvent.change(screen.getByTestId("input-jurisdiction-reason"), { target: { value: "record counsel" } });
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({
    method: "PUT",
    url: "/api/admin/jurisdictions/delaware",
    body: { enabled: false, counselReference: "DE-2026-01", counselSignedAt: null, reason: "record counsel" },
  });
});

it("shows the parts still needed, and the incomplete notice when approval is refused", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("button-jurisdiction-open-canadian_lp")).toBeTruthy());
  fireEvent.click(screen.getByTestId("button-jurisdiction-open-canadian_lp"));
  const row = await screen.findByTestId(`row-jurisdiction-pack-${DRAFT.id}`);
  expect(row.textContent).toContain("rule set, tax package");
  fireEvent.change(screen.getByTestId(`input-jurisdiction-pack-reason-${DRAFT.id}`), { target: { value: "approve" } });
  fireEvent.click(screen.getByTestId(`button-jurisdiction-pack-approve-${DRAFT.id}`));
  await waitFor(() =>
    expect(screen.getByTestId(`text-jurisdiction-pack-incomplete-${DRAFT.id}`).textContent).toBe("Missing: counsel reference, rule set."),
  );
  expect(state.writes[0]).toEqual({ method: "POST", url: `/api/admin/jurisdiction-packs/${DRAFT.id}/approve`, body: { reason: "approve" } });
  await waitFor(() => expect(screen.getByTestId("card-jurisdiction-history").textContent).toContain("walkthrough"));
});
