/**
 * MSPV Wave 1 · W1-05 · the admin verification page: providers with their sandbox label and the fact that a
 * webhook secret is set, enable and sandbox switches, the storage move, the manual check sent with the
 * services agreement, and a refusal shown from the record its key names. No secret is entered or shown.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: any }>,
  refuse: null as null | string,
  bodies: {} as Record<string, string>,
}));

const TEMPLATES: Record<string, string> = {
  "verification.admin.label.webhook_secret": "WEBHOOK SET: {answer}",
  "verification.admin.label.yes": "YES-WORD",
  "verification.admin.label.no": "NO-WORD",
  "verification.admin.label.storage_status": "INLINE {inline} STORED {stored}",
  "verification.admin.label.storage_result": "EXAMINED {examined} MOVED {moved} FAILED {failed} REMAINING {remaining}",
};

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
        for (const k of keys) records[k] = { title: `T:${k}`, body: state.bodies[k] ?? TEMPLATES[k] ?? `B:${k}`, why: null, example: null, version: 1 };
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      if (method === "GET" && url === "/api/admin/verification/providers") {
        return { json: async () => ({ providers: [{ key: "stub", displayName: "Stub", capabilities: [], enabled: false, sandbox: true, config: {}, updatedAt: "2026-05-01T00:00:00.000Z", updatedBy: "installer:v26.82.0", webhookSecretPresent: false }] }) };
      }
      if (method === "GET") return { json: async () => ({ status: { inline: 3, stored: 4 } }) };
      if (state.refuse) throw new ApiError(400, "no", "X", { error: "X", guidanceKey: state.refuse });
      if (url.endsWith("/storage-move")) return { json: async () => ({ result: { examined: 3, moved: 2, failed: 1, remaining: 1 } }) };
      return { json: async () => ({}) };
    },
  };
});

import VerificationProviders, { ADMIN_VERIFICATION_GUIDANCE_KEYS } from "../VerificationProviders";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <VerificationProviders />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.refuse = null;
  state.bodies = {};
});

it("lists the provider with the sandbox label and the webhook fact, in one guidance batch", async () => {
  mount();
  await waitFor(() => expect(screen.getAllByTestId("admin-provider")).toHaveLength(1));
  const batch = state.calls.filter((c) => c.url.startsWith("/api/guidance")).find((c) => ADMIN_VERIFICATION_GUIDANCE_KEYS.every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(screen.getByTestId("admin-provider-sandbox").textContent).toBe("B:verification.sandbox.label");
  expect(screen.getByTestId("admin-provider-webhook").textContent).toBe("WEBHOOK SET: NO-WORD");
});

it("takes the headings, labels, counts and button text from guidance: other record text changes them", async () => {
  state.bodies = {
    "verification.admin.label.admin_heading": "SWAPPED PAGE HEADING",
    "verification.admin.label.providers_heading": "SWAPPED PROVIDERS",
    "verification.admin.label.enabled": "SWAPPED ENABLED",
    "verification.admin.label.sandbox": "SWAPPED SANDBOX",
    "verification.admin.label.storage_heading": "SWAPPED STORAGE",
    "verification.admin.label.storage_status": "SWAPPED STATUS {inline}/{stored}",
    "verification.admin.label.storage_result": "SWAPPED RESULT {examined}/{moved}/{failed}/{remaining}",
    "verification.admin.label.move_batch": "SWAPPED MOVE",
    "verification.admin.label.manual_check_heading": "SWAPPED MANUAL",
    "verification.admin.label.investor": "SWAPPED INVESTOR",
    "verification.admin.label.entity_optional": "SWAPPED ENTITY",
    "verification.admin.label.evidence_ref": "SWAPPED EVIDENCE",
    "verification.admin.label.agreement_ref": "SWAPPED AGREEMENT",
    "verification.label.check": "SWAPPED CHECK",
    "verification.label.result": "SWAPPED RESULT LABEL",
    "verification.label.reason": "SWAPPED REASON",
    "verification.label.verifier_name": "SWAPPED VERIFIER",
    "verification.label.record_check": "SWAPPED RECORD",
  };
  mount();
  await screen.findByText("SWAPPED PAGE HEADING");
  for (const text of ["SWAPPED PROVIDERS", "SWAPPED ENABLED", "SWAPPED SANDBOX", "SWAPPED STORAGE", "SWAPPED STATUS 3/4", "SWAPPED MOVE", "SWAPPED MANUAL", "SWAPPED INVESTOR", "SWAPPED ENTITY", "SWAPPED EVIDENCE", "SWAPPED AGREEMENT", "SWAPPED CHECK", "SWAPPED RESULT LABEL", "SWAPPED REASON", "SWAPPED VERIFIER", "SWAPPED RECORD"]) {
    await waitFor(() => expect(screen.getAllByText(text).length).toBeGreaterThan(0));
  }
  fireEvent.click(screen.getByTestId("admin-storage-move"));
  await waitFor(() => expect(screen.getByTestId("admin-storage-result").textContent).toBe("SWAPPED RESULT 3/2/1/1"));
  for (const old of ["Verification", "Providers", "Enabled", "Sandbox", "Document storage", "Move a batch", "Manual check", "Investor", "Entity (optional)", "Record check", "Reason"]) expect(screen.queryByText(old)).toBeNull();
});

it("switches a provider on and records the change as a PUT", async () => {
  mount();
  fireEvent.click(await screen.findByTestId("admin-provider-enabled"));
  await waitFor(() => expect(state.calls.some((c) => c.method === "PUT")).toBe(true));
  const put = state.calls.find((c) => c.method === "PUT")!;
  expect(put.url).toBe("/api/admin/verification/providers/stub");
  expect(put.body).toEqual({ enabled: true });
});

it("shows the storage counts and the result of a batch", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("admin-storage-status").textContent).toBe("INLINE 3 STORED 4"));
  fireEvent.click(screen.getByTestId("admin-storage-move"));
  await waitFor(() => expect(screen.getByTestId("admin-storage-result").textContent).toBe("EXAMINED 3 MOVED 2 FAILED 1 REMAINING 1"));
  expect(state.calls.find((c) => c.method === "POST")?.body).toEqual({ limit: 50 });
});

it("records a manual check with the agreement reference and shows a refusal from its record", async () => {
  mount();
  await screen.findByTestId("admin-manual-investor");
  fireEvent.change(screen.getByTestId("admin-manual-investor"), { target: { value: "inv_1" } });
  fireEvent.change(screen.getByTestId("admin-manual-agreement"), { target: { value: "sa_1" } });
  fireEvent.change(screen.getByTestId("admin-manual-evidence"), { target: { value: "doc_1" } });
  fireEvent.change(screen.getByTestId("admin-manual-reason"), { target: { value: "Reviewed" } });
  fireEvent.click(screen.getByTestId("admin-manual-submit"));
  await waitFor(() => expect(screen.getByTestId("admin-manual-done")).toBeTruthy());
  const post = state.calls.find((c) => c.url === "/api/admin/investors/inv_1/verification/manual")!;
  expect(post.body).toMatchObject({ kind: "manual_identity", result: "verified", evidenceRef: "doc_1", servicesAgreementRef: "sa_1", reason: "Reviewed", verifierName: null, basis: null, screeningCategory: null });
  state.refuse = "verification.evidence.required";
  fireEvent.click(screen.getByTestId("admin-manual-submit"));
  await waitFor(() => expect(screen.getByTestId("admin-verification-refusal").textContent).toBe("B:verification.evidence.required"));
});

it("sends the verifier name and basis for an identity record, and the category and no basis for a screening", async () => {
  mount();
  await screen.findByTestId("admin-manual-investor");
  fireEvent.change(screen.getByTestId("admin-manual-investor"), { target: { value: "inv_2" } });
  fireEvent.change(screen.getByTestId("admin-manual-verifier"), { target: { value: "Example Verification Ltd" } });
  fireEvent.change(screen.getByTestId("admin-manual-basis"), { target: { value: "Passport" } });
  fireEvent.click(screen.getByTestId("admin-manual-submit"));
  await waitFor(() => expect(screen.getByTestId("admin-manual-done")).toBeTruthy());
  expect(state.calls.find((c) => c.url === "/api/admin/investors/inv_2/verification/manual")!.body).toMatchObject({ kind: "manual_identity", verifierName: "Example Verification Ltd", basis: "Passport", screeningCategory: null });
  fireEvent.change(screen.getByTestId("admin-manual-kind"), { target: { value: "manual_screening" } });
  expect((screen.getByTestId("admin-manual-result") as HTMLSelectElement).value).toBe("clear");
  expect(screen.queryByTestId("admin-manual-basis")).toBeNull();
  fireEvent.change(screen.getByTestId("admin-manual-category"), { target: { value: "pep" } });
  fireEvent.change(screen.getByTestId("admin-manual-verifier"), { target: { value: "Example Screening Ltd" } });
  fireEvent.click(screen.getByTestId("admin-manual-submit"));
  await waitFor(() => expect(state.calls.filter((c) => c.url === "/api/admin/investors/inv_2/verification/manual")).toHaveLength(2));
  expect(state.calls.filter((c) => c.url === "/api/admin/investors/inv_2/verification/manual")[1]!.body).toMatchObject({ kind: "manual_screening", result: "clear", verifierName: "Example Screening Ltd", basis: null, screeningCategory: "pep" });
});
