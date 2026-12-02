/**
 * MSPV Wave 1 · W1-09 (I-W1-19) · the executed tax form card: one batched guidance request, the forms on record
 * with their state and expiry from guidance templates, the form kinds served by the route, a file sent as base64
 * with the form kind and signed date, a refusal shown from the record its key names, no form for a role that
 * cannot write, and every label taken from guidance.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: any }>,
  forms: [] as any[],
  refuse: null as null | string,
  bodies: {} as Record<string, string>,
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
  return {
    ApiError,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
        const records: Record<string, unknown> = {};
        for (const k of keys) {
          const template = k === "tax_form.list.row" ? "{form} on {signed}, {expiry}" : k === "tax_form.list.expires" ? "until {date}" : undefined;
          records[k] = { title: null, body: state.bodies[k] ?? template ?? `B:${k}`, why: null, example: null, version: 1 };
        }
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      if (method === "GET") return { json: async () => ({ taxForms: state.forms, formKinds: ["w9", "w8ben", "crs_self_cert"] }) };
      if (state.refuse) throw new ApiError(400, "no", "TAX_FORM_INVALID", { error: "TAX_FORM_INVALID", guidanceKey: state.refuse });
      return { json: async () => ({ taxForm: { id: "tf_new" } }) };
    },
  };
});

import { TaxFormRecordCard } from "../TaxFormRecordCard";

const URL_INVESTOR = "/api/investor/me/tax-forms?entityId=ent_1";
const form = (over: Record<string, unknown> = {}) => ({ id: "tf_1", formKind: "w8ben", signedAt: "2026-02-10T00:00:00.000Z", expiresAt: "2029-12-31T23:59:59.999Z", fatcaCrsClassification: null, state: "current", ...over });

function mount(props: Partial<React.ComponentProps<typeof TaxFormRecordCard>> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TaxFormRecordCard url={URL_INVESTOR} audience="investor" {...props} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.forms = [];
  state.refuse = null;
  state.bodies = {};
});

it("lists the forms on record with the state and expiry built from guidance templates", async () => {
  state.forms = [form(), form({ id: "tf_2", formKind: "crs_self_cert", signedAt: "2025-01-01T00:00:00.000Z", expiresAt: null, state: "superseded" })];
  mount();
  await waitFor(() => expect(screen.getAllByTestId("tax-form-row")).toHaveLength(2));
  const rows = screen.getAllByTestId("tax-form-row").map((r) => r.textContent);
  expect(rows[0]).toBe("B:tax_form.kind.w8ben on 2026-02-10, until 2029-12-31 B:tax_form.state.current");
  expect(rows[1]).toBe("B:tax_form.kind.crs_self_cert on 2025-01-01, B:tax_form.list.no_expiry B:tax_form.state.superseded");
  const batch = state.calls.filter((c) => c.url.startsWith("/api/guidance")).find((c) => ["tax_form.card.title", "tax_form.kind.w9", "tax_form.state.expired", "tax_form.error.invalid"].every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(state.calls.find((c) => c.method === "GET" && !c.url.startsWith("/api/guidance"))?.url).toBe(URL_INVESTOR);
});

it("shows the empty text and offers the kinds the route serves", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("tax-form-empty").textContent).toBe("B:tax_form.list.empty"));
  const options = Array.from((screen.getByTestId("tax-form-kind") as HTMLSelectElement).options).map((o) => o.value);
  expect(options).toEqual(["w9", "w8ben", "crs_self_cert"]);
});

it("sends the file as base64 with the kind, signed date and classification, then clears the form", async () => {
  mount({ url: "/api/partner/me/spv/spv_1/subscriptions/sub_1/tax-forms", audience: "partner" });
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));
  expect((screen.getByTestId("tax-form-save") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByTestId("tax-form-kind"), { target: { value: "w8ben" } });
  fireEvent.change(screen.getByTestId("tax-form-signed"), { target: { value: "2026-03-01" } });
  fireEvent.change(screen.getByTestId("tax-form-classification"), { target: { value: "Individual" } });
  fireEvent.change(screen.getByTestId("tax-form-file"), { target: { files: [new File(["abc"], "form.pdf", { type: "application/pdf" })] } });
  fireEvent.click(screen.getByTestId("tax-form-save"));
  await waitFor(() => expect(screen.getByTestId("tax-form-saved").textContent).toBe("B:tax_form.saved"));
  const post = state.calls.find((c) => c.method === "POST")!;
  expect(post.url).toBe("/api/partner/me/spv/spv_1/subscriptions/sub_1/tax-forms");
  expect(post.body).toEqual({ formKind: "w8ben", signedAt: "2026-03-01", fatcaCrsClassification: "Individual", fileName: "form.pdf", mimeType: "application/pdf", blobBase64: "YWJj" });
  expect((screen.getByTestId("tax-form-signed") as HTMLInputElement).value).toBe("");
  const guidance = state.calls.find((c) => c.url.startsWith("/api/guidance"))!;
  expect(decodeURIComponent(guidance.url)).toContain("audience=partner");
});

it("shows the guidance record named by a refusal and refuses to send without a file", async () => {
  mount();
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));
  fireEvent.change(screen.getByTestId("tax-form-signed"), { target: { value: "2026-03-01" } });
  fireEvent.click(screen.getByTestId("tax-form-save"));
  await waitFor(() => expect(screen.getByTestId("tax-form-refusal").textContent).toBe("B:tax_form.error.invalid"));
  expect(state.calls.some((c) => c.method === "POST")).toBe(false);
  state.refuse = "tax_form.error.storage_unavailable";
  fireEvent.change(screen.getByTestId("tax-form-file"), { target: { files: [new File(["abc"], "form.pdf", { type: "application/pdf" })] } });
  fireEvent.click(screen.getByTestId("tax-form-save"));
  await waitFor(() => expect(screen.getByTestId("tax-form-refusal").textContent).toBe("B:tax_form.error.storage_unavailable"));
});

it("offers no form to a role that cannot write", async () => {
  state.forms = [form()];
  mount({ canWrite: false });
  await waitFor(() => expect(screen.getAllByTestId("tax-form-row")).toHaveLength(1));
  expect(screen.queryByTestId("tax-form-form")).toBeNull();
});

it("takes every label and sentence from guidance: other record text changes them", async () => {
  state.bodies = {
    "tax_form.card.title": "SWAPPED TITLE",
    "tax_form.card.what": "SWAPPED WHAT",
    "tax_form.field.form_kind": "SWAPPED KIND",
    "tax_form.field.signed_at": "SWAPPED SIGNED",
    "tax_form.field.file": "SWAPPED FILE",
    "tax_form.field.classification": "SWAPPED CLASS",
    "tax_form.action.save": "SWAPPED SAVE",
    "tax_form.kind.w9": "SWAPPED W9",
  };
  mount();
  for (const text of ["SWAPPED TITLE", "SWAPPED WHAT", "SWAPPED KIND", "SWAPPED SIGNED", "SWAPPED FILE", "SWAPPED CLASS", "SWAPPED SAVE", "SWAPPED W9"]) {
    await waitFor(() => expect(screen.getAllByText(text).length).toBeGreaterThan(0));
  }
  for (const old of ["Executed tax form", "Form", "Date signed", "Executed form file", "Record tax form", "Form W-9"]) expect(screen.queryByText(old)).toBeNull();
});
