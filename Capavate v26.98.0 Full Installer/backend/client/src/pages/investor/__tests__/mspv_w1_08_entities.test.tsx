/**
 * MSPV Wave 1 · W1-08 · the investor entities page: every key it needs is requested through the
 * guidance hook in one batch, entities and their owners and signatories are listed, a percentage is
 * sent as basis points, and a refusal shows the record its guidance key names.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  refuseOwner: false,
  labelPrefix: "LBL:",
  labelNames: ["beneficial_owners", "owner_name", "ownership_percent", "control_kind", "add_owner", "remove", "signatories", "signatory_email", "add_signatory", "revoke", "add_entity_heading", "legal_name", "entity_kind", "jurisdiction", "registration_number", "add_entity", "closed"],
}));

vi.mock("@/lib/queryClient", () => {
  class ApiError extends Error {
    status: number;
    code: string | null;
    payload: unknown;
    constructor(status: number, message: string, code: string | null, payload: unknown) {
      super(message);
      this.status = status;
      this.code = code;
      this.payload = payload;
    }
  }
  const guidance: Record<string, { body: string; title: string | null; why: null; example: null; version: number }> = {
    "entity.what": { body: "ENTITY WHAT", title: null, why: null, example: null, version: 1 },
    "entity.beneficial_owner.why": { body: "OWNER WHY", title: null, why: null, example: null, version: 1 },
    "entity.signatory.why": { body: "SIGNATORY WHY", title: null, why: null, example: null, version: 1 },
    "entity.percent.rule": { body: "PERCENT RULE", title: null, why: null, example: null, version: 1 },
    "entity.signatory.not_authorised": { body: "NOT AUTHORISED", title: null, why: null, example: null, version: 1 },
  };
  const labelled = (): typeof guidance => ({
    ...guidance,
    ...Object.fromEntries(state.labelNames.map((n) => [`entity.label.${n}`, { body: `${state.labelPrefix}${n}`, title: null, why: null, example: null, version: 1 }])),
  });
  return {
    ApiError,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) return { json: async () => ({ ok: true, records: labelled(), missing: [] }) };
      if (method === "GET" && url === "/api/investor/me/entities") {
        return { json: async () => ({ entities: [{ id: "ent_1", legalName: "Acme Holdings Ltd", entityKind: "corporation", jurisdictionOfFormation: null, registrationNumber: null, status: "active", role: "controller" }] }) };
      }
      if (method === "GET" && url.endsWith("/owners")) return { json: async () => ({ owners: [{ id: "eno_1", personName: "Ada", ownershipPercentBp: 6000, controlKind: "equity", removedAt: null }] }) };
      if (method === "GET" && url.endsWith("/signatories")) return { json: async () => ({ signatories: [{ id: "ens_1", userId: "u1", email: "ada@example.test", title: null, status: "active" }] }) };
      if (method === "POST" && url.endsWith("/owners") && state.refuseOwner) {
        throw new ApiError(400, "refused", "ENTITY_OWNERSHIP_EXCEEDS_TOTAL", { error: "ENTITY_OWNERSHIP_EXCEEDS_TOTAL", guidanceKey: "entity.percent.rule" });
      }
      return { json: async () => ({}) };
    },
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  ),
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import InvestorEntitiesPage, { ENTITY_GUIDANCE_KEYS, bpToPercentText, percentTextToBp } from "../Entities";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <InvestorEntitiesPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.refuseOwner = false;
  state.labelPrefix = "LBL:";
});

it("asks for every guidance key in one request and shows the entity with its owners and signatories", async () => {
  mount();
  await waitFor(() => expect(screen.getByText("Acme Holdings Ltd")).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId("owner-row").textContent).toContain("60.00%"));
  expect(screen.getByTestId("signatory-row").textContent).toContain("ada@example.test");
  const guidanceCalls = state.calls.filter((c) => c.url.startsWith("/api/guidance"));
  const batch = guidanceCalls.find((c) => ENTITY_GUIDANCE_KEYS.every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(screen.getByText("ENTITY WHAT")).toBeTruthy();
  expect(screen.getByText("OWNER WHY")).toBeTruthy();
  expect(screen.getByText("SIGNATORY WHY")).toBeTruthy();
});

it("sends a typed percentage as basis points and shows the guidance record for a refusal", async () => {
  state.refuseOwner = true;
  mount();
  await waitFor(() => expect(screen.getByLabelText("LBL:owner_name")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("LBL:owner_name"), { target: { value: "Bob" } });
  fireEvent.change(screen.getByLabelText("LBL:ownership_percent"), { target: { value: "41.5" } });
  fireEvent.click(screen.getByText("LBL:add_owner"));
  await waitFor(() => expect(screen.getByTestId("entity-refusal").textContent).toBe("PERCENT RULE"));
  const post = state.calls.find((c) => c.method === "POST" && c.url.endsWith("/owners"));
  expect(post?.body).toEqual({ personName: "Bob", ownershipPercentBp: 4150, controlKind: "equity" });
});

it("takes every owner, signatory and entity label from guidance: other record text changes them", async () => {
  state.labelPrefix = "ALT-";
  mount();
  await waitFor(() => expect(screen.getByLabelText("ALT-owner_name")).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId("owner-row")).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId("signatory-row")).toBeTruthy());
  for (const n of ["ownership_percent", "control_kind", "signatory_email", "legal_name", "entity_kind", "jurisdiction", "registration_number"]) expect(screen.getByLabelText(`ALT-${n}`)).toBeTruthy();
  for (const n of ["add_owner", "add_signatory", "add_entity", "remove", "revoke"]) expect(screen.getAllByText(`ALT-${n}`).length).toBeGreaterThan(0);
  expect(screen.getAllByText("ALT-signatories").length).toBeGreaterThan(0);
  expect(screen.getAllByText("ALT-add_entity_heading").length).toBeGreaterThan(0);
  for (const old of ["Owner name", "Ownership percent", "Add owner", "Signatories", "Signatory email", "Add signatory", "Legal name", "Add entity", "Remove", "Revoke"]) {
    expect(screen.queryByText(old)).toBeNull();
    expect(screen.queryByLabelText(old)).toBeNull();
  }
});

it("converts between percentages and basis points and refuses a value outside 0 to 100", () => {
  expect(percentTextToBp("33.33")).toBe(3333);
  expect(percentTextToBp("100")).toBe(10000);
  expect(percentTextToBp("100.01")).toBeNull();
  expect(percentTextToBp("")).toBeNull();
  expect(percentTextToBp("abc")).toBeNull();
  expect(bpToPercentText(3333)).toBe("33.33");
});
