/**
 * MSPV Wave 1 · W1-09 · the masked tax identifier control: guidance is requested through the hook in one
 * batch, the stored identifier is shown as type, country and last four only, a typed value is sent once and
 * cleared, nothing is sent until the user types, and a refusal shows the record its guidance key names.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  refuse: false,
  labels: { type: "TYPE LABEL ONE", identifier: "IDENTIFIER LABEL ONE", save: "SAVE LABEL ONE" },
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
  const rec = (body: string) => ({ body, title: null, why: null, example: null, version: 1 });
  const guidanceNow = (): Record<string, ReturnType<typeof rec>> => ({
    "tax_identity.why": rec("WHY WE ASK"),
    "tax_identity.how_stored": rec("HOW STORED"),
    "tax_identity.sin.what": rec("SIN WHAT"),
    "tax_identity.ssn.what": rec("SSN WHAT"),
    "tax_identity.key_missing": rec("KEY MISSING TEXT"),
    "tax_identity.invalid": rec("INVALID TEXT"),
    "tax_identity.key_mismatch": rec("KEY MISMATCH TEXT"),
    "tax_identity.field.type": rec(state.labels.type),
    "tax_identity.field.identifier": rec(state.labels.identifier),
    "tax_identity.action.save": rec(state.labels.save),
  });
  return {
    ApiError,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) return { json: async () => ({ ok: true, records: guidanceNow(), missing: [] }) };
      if (method === "GET" && url.startsWith("/api/investor/me/tax-identity")) {
        return { json: async () => ({ taxIdentities: [{ id: "tid_1", country: "CA", idType: "sin", last4: "6789" }] }) };
      }
      if (method === "PUT" && state.refuse) {
        throw new ApiError(503, "refused", "VAULT_KEY_MISSING", { error: "VAULT_KEY_MISSING", guidanceKey: "tax_identity.key_missing" });
      }
      return { json: async () => ({}) };
    },
  };
});

import { TAX_IDENTITY_GUIDANCE_KEYS, TaxIdentityField, taxCountryFromProfile } from "../TaxIdentityField";

function mount(country = "CA") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TaxIdentityField countryCode={country} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.refuse = false;
  state.labels = { type: "TYPE LABEL ONE", identifier: "IDENTIFIER LABEL ONE", save: "SAVE LABEL ONE" };
});

it("requests every guidance key in one batch and shows only the type, country and last four", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("tax-identity-row").textContent).toContain("6789"));
  expect(screen.getByTestId("tax-identity-row").textContent).toMatch(/SIN CA/);
  const batch = state.calls.filter((c) => c.url.startsWith("/api/guidance")).find((c) => TAX_IDENTITY_GUIDANCE_KEYS.every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(screen.getByText("SIN WHAT")).toBeTruthy();
  expect(screen.getByText("HOW STORED")).toBeTruthy();
  expect(screen.getByText("WHY WE ASK")).toBeTruthy();
});

it("sends nothing until the user types, then sends the value once and clears the input", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("tax-identity-row")).toBeTruthy());
  expect((screen.getByText("SAVE LABEL ONE") as HTMLButtonElement).disabled).toBe(true);
  expect(state.calls.some((c) => c.method === "PUT")).toBe(false);
  const input = screen.getByLabelText("IDENTIFIER LABEL ONE") as HTMLInputElement;
  expect(input.type).toBe("password");
  fireEvent.change(input, { target: { value: "123-456-789" } });
  fireEvent.click(screen.getByText("SAVE LABEL ONE"));
  await waitFor(() => expect(state.calls.filter((c) => c.method === "PUT")).toHaveLength(1));
  expect(state.calls.find((c) => c.method === "PUT")?.body).toEqual({ country: "CA", idType: "sin", value: "123-456-789" });
  await waitFor(() => expect(input.value).toBe(""));
});

it("shows the guidance record named by a refusal and clears the typed value", async () => {
  state.refuse = true;
  mount();
  const input = (await screen.findByLabelText("IDENTIFIER LABEL ONE")) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "123456789" } });
  fireEvent.click(screen.getByText("SAVE LABEL ONE"));
  await waitFor(() => expect(screen.getByTestId("tax-identity-refusal").textContent).toBe("KEY MISSING TEXT"));
  expect(input.value).toBe("");
});

it("takes the field and button labels from guidance: other record text changes them", async () => {
  state.labels = { type: "KIND OF NUMBER", identifier: "NUMBER ENTRY", save: "KEEP THIS NUMBER" };
  mount();
  await waitFor(() => expect(screen.getByText("KEEP THIS NUMBER")).toBeTruthy());
  expect(screen.getByLabelText("NUMBER ENTRY")).toBeTruthy();
  expect(screen.getByText("KIND OF NUMBER")).toBeTruthy();
  expect(screen.queryByText("Save identifier")).toBeNull();
  expect(screen.queryByLabelText("Tax identifier")).toBeNull();
  expect(screen.queryByText("Type")).toBeNull();
});

it("files the identifier under ZZ when the profile country is not two letters", () => {
  expect(taxCountryFromProfile("ca")).toBe("CA");
  expect(taxCountryFromProfile("Canada")).toBe("ZZ");
  expect(taxCountryFromProfile("")).toBe("ZZ");
});
