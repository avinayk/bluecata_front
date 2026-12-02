/**
 * MSPV Wave 1 · W1-07 · the admin attestation catalogue page: lists every
 * version with its status, reads its rules from admin guidance, keeps Approve
 * off until a counsel reference is given, and writes the next version from an
 * existing one.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ writes: [] as { method: string; url: string; body: unknown }[] }));

const DRAFT = {
  key: "ca_f9_risk_acknowledgement",
  version: 1,
  jurisdictionCode: "CA",
  regimeCode: "ni45106_f9_risk_acknowledgement",
  investorKind: "individual",
  title: "Risk acknowledgement",
  body: "I acknowledge the risk.",
  bodySha256: "a".repeat(64),
  criteria: { channel: "investor", categories: [], required_when: "selected_category_f9_required" },
  validityDays: null,
  status: "draft",
  counselReference: null,
  approvedAt: null,
  approvedBy: null,
  retiredAt: null,
  retiredBy: null,
  createdAt: "2026-11-06T00:00:00.000Z",
  createdBy: "migration:0265",
};
const APPROVED = { ...DRAFT, key: "accred_declaration", version: 4, status: "approved", counselReference: "pre-existing", approvedAt: "2026-11-06T00:00:00.000Z", approvedBy: "migration:0265", criteria: { channel: "accreditation_declaration", categories: [] } };
const GUIDANCE: Record<string, string> = {
  "attestation.admin.page.description": "Catalogue description text.",
  "attestation.admin.approve_rule": "Approve rule text.",
  "attestation.admin.new_version_rule": "New version rule text.",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    const records: Record<string, unknown> = {};
    for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) };
  }
  if (url === "/api/admin/attestation-types") return { ok: true, types: [APPROVED, DRAFT] };
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  class ApiError extends Error {}
  const queryClient = new QC({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } } });
  return {
    ApiError,
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET") return { json: async () => read(url) };
      state.writes.push({ method, url, body });
      return { json: async () => ({ ok: true }) };
    },
  };
});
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
import AdminAttestationCatalogue from "../AttestationCatalogue";

function mount() {
  return render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <AdminAttestationCatalogue />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
});

it("lists every version with its status and reads the rules from guidance", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("text-page-description").textContent).toBe("Catalogue description text."));
  expect(screen.getByTestId("text-attestation-approve-rule").textContent).toBe("Approve rule text.");
  expect(screen.getByTestId("text-attestation-new-rule").textContent).toBe("New version rule text.");
  expect(screen.getByTestId("badge-attestation-ca_f9_risk_acknowledgement-1").textContent).toBe("Draft");
  expect(screen.getByTestId("badge-attestation-accred_declaration-4").textContent).toBe("Approved");
});

it("keeps Approve off until a counsel reference is given, then approves", async () => {
  mount();
  fireEvent.click(await screen.findByTestId("button-attestation-open-ca_f9_risk_acknowledgement-1"));
  const approve = screen.getByTestId("button-attestation-approve") as HTMLButtonElement;
  expect(approve.disabled).toBe(true);
  fireEvent.change(screen.getByTestId("input-attestation-counsel"), { target: { value: "CA counsel 7" } });
  expect(approve.disabled).toBe(false);
  fireEvent.click(approve);
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({ method: "POST", url: "/api/admin/attestation-types/ca_f9_risk_acknowledgement/1/approve", body: { counselReference: "CA counsel 7" } });
});

it("offers no approval or next version for the accreditation clause, and writes the next version of a draft key", async () => {
  mount();
  fireEvent.click(await screen.findByTestId("button-attestation-open-accred_declaration-4"));
  expect(screen.queryByTestId("button-attestation-approve")).toBeNull();
  expect(screen.queryByTestId("button-attestation-new-version")).toBeNull();
  fireEvent.click(screen.getByTestId("button-attestation-open-ca_f9_risk_acknowledgement-1"));
  fireEvent.click(screen.getByTestId("button-attestation-new-version"));
  fireEvent.change(screen.getByTestId("input-attestation-body"), { target: { value: "Counsel's text." } });
  fireEvent.click(screen.getByTestId("button-attestation-create"));
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({
    method: "POST",
    url: "/api/admin/attestation-types",
    body: {
      key: "ca_f9_risk_acknowledgement",
      jurisdictionCode: "CA",
      regimeCode: "ni45106_f9_risk_acknowledgement",
      investorKind: "individual",
      title: "Risk acknowledgement",
      body: "Counsel's text.",
      criteria: { required_when: "selected_category_f9_required", channel: "investor", categories: [] },
      validityDays: null,
    },
  });
});
