/**
 * MSPV Wave 1 · W1-05 · the verification panel and the compliance evidence fields: one batched guidance
 * request, attempts listed with the sandbox label and the performed-by line from its template, provider
 * check and refresh calls, manual record with the uploaded evidence reference and reason, a refusal shown
 * from the record its key names, and read-only for a role that cannot write.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: any }>,
  attempts: [] as any[],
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
          records[k] = { title: `T:${k}`, body: state.bodies[k] ?? (k === "verification.performed_by" ? "By {party}, {user}, {date}" : k === "verification.performed_by_manual" ? "{party} used the {verifier} report on {date}" : k === "verification.basis.line" ? "Relied on {basis}" : `B:${k}`), why: null, example: null, version: 1 };
        }
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      if (method === "GET") return { json: async () => ({ attempts: state.attempts }) };
      if (state.refuse) throw new ApiError(409, "no", "X", { error: "X", guidanceKey: state.refuse });
      if (url.endsWith("/evidence")) return { json: async () => ({ evidenceRef: "kyc_doc_1" }) };
      return { json: async () => ({}) };
    },
  };
});

import { VerificationPanel, VERIFICATION_GUIDANCE_KEYS } from "../VerificationPanel";
import { ComplianceEvidenceFields } from "../ComplianceEvidenceFields";

const attempt = (over: Record<string, unknown> = {}) => ({
  id: "va_1", kind: "identity", result: "verified", method: "provider", performedByParty: "partner_a", performedByUser: "u_1",
  performedAt: "2026-05-02T10:00:00.000Z", evidenceRef: null, reason: null, sandbox: false, verifierName: null, basis: null, screeningCategory: null, ...over,
});

function mount(props: Partial<React.ComponentProps<typeof VerificationPanel>> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <VerificationPanel investorId="inv_1" spvId="spv_1" canWrite {...props} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.attempts = [];
  state.refuse = null;
  state.bodies = {};
});

it("requests every guidance key in one batch and lists each attempt with its performed-by line", async () => {
  state.attempts = [attempt()];
  mount();
  await waitFor(() => expect(screen.getAllByTestId("verification-attempt")).toHaveLength(1));
  const batch = state.calls.filter((c) => c.url.startsWith("/api/guidance")).find((c) => VERIFICATION_GUIDANCE_KEYS.every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(screen.getByTestId("verification-performed-by").textContent).toBe("By partner_a, u_1, 2026-05-02");
  expect(screen.getByTestId("verification-attribution").textContent).toBe("B:verification.attribution.notice");
  expect(screen.getByTestId("verification-result").textContent).toBe("T:verification.result.verified");
  expect(screen.queryByTestId("verification-sandbox")).toBeNull();
  const list = state.calls.find((c) => c.method === "GET" && c.url.includes("/verification?"));
  expect(list?.url).toBe("/api/partner/me/spv/spv_1/verification?investorId=inv_1");
});

it("labels a sandbox attempt and shows the empty text when there is none", async () => {
  state.attempts = [attempt({ sandbox: true })];
  mount();
  await waitFor(() => expect(screen.getByTestId("verification-sandbox").textContent).toBe("B:verification.sandbox.label"));
  cleanup();
  state.attempts = [];
  mount();
  await waitFor(() => expect(screen.getByTestId("verification-empty").textContent).toBe("B:verification.history.empty"));
});

it("uses the investor routes without a vehicle and passes the entity", async () => {
  mount({ spvId: null, entityId: "ent_1" });
  await waitFor(() => expect(state.calls.some((c) => c.method === "GET" && c.url.includes("/verification?"))).toBe(true));
  expect(state.calls.find((c) => c.method === "GET" && c.url.includes("/verification?"))?.url).toBe("/api/partner/me/investors/inv_1/verification?investorId=inv_1&entityId=ent_1");
});

it("runs a provider check and refreshes a pending attempt", async () => {
  state.attempts = [attempt({ id: "va_2", result: "pending" })];
  mount();
  await waitFor(() => expect(screen.getByTestId("verification-start")).toBeTruthy());
  fireEvent.change(screen.getByTestId("verification-subject-name"), { target: { value: "Ada Lovelace" } });
  fireEvent.click(screen.getByTestId("verification-start"));
  await waitFor(() => expect(state.calls.some((c) => c.method === "POST" && c.url.endsWith("/verification/start"))).toBe(true));
  expect(state.calls.find((c) => c.url.endsWith("/verification/start"))?.body).toMatchObject({ investorId: "inv_1", kind: "identity", subjectName: "Ada Lovelace" });
  fireEvent.click(await screen.findByTestId("verification-refresh"));
  await waitFor(() => expect(state.calls.some((c) => c.url.endsWith("/attempts/va_2/refresh"))).toBe(true));
});

it("uploads the evidence and records a manual check with its reference and reason", async () => {
  mount();
  const file = new File(["abc"], "passport.pdf", { type: "application/pdf" });
  fireEvent.change(await screen.findByTestId("verification-evidence-file"), { target: { files: [file] } });
  await waitFor(() => expect(screen.getByTestId("verification-evidence-name").textContent).toBe("passport.pdf"));
  const up = state.calls.find((c) => c.url.endsWith("/verification/evidence"));
  expect(up?.body).toMatchObject({ investorId: "inv_1", fileName: "passport.pdf", mimeType: "application/pdf", blobBase64: "YWJj" });
  fireEvent.change(screen.getByTestId("verification-manual-reason"), { target: { value: "Seen in person" } });
  fireEvent.change(screen.getByTestId("verification-manual-verifier"), { target: { value: "Example Verification Ltd" } });
  fireEvent.change(screen.getByTestId("verification-manual-basis"), { target: { value: "Passport" } });
  fireEvent.click(screen.getByTestId("verification-manual-submit"));
  await waitFor(() => expect(state.calls.some((c) => c.url.endsWith("/verification/manual"))).toBe(true));
  expect(state.calls.find((c) => c.url.endsWith("/verification/manual"))?.body).toMatchObject({ kind: "manual_identity", result: "verified", evidenceRef: "kyc_doc_1", reason: "Seen in person", verifierName: "Example Verification Ltd", basis: "Passport", screeningCategory: null });
});

it("records a manual screening with the category and verifier name and no basis", async () => {
  mount();
  fireEvent.change(await screen.findByTestId("verification-manual-kind"), { target: { value: "manual_screening" } });
  expect((screen.getByTestId("verification-manual-result") as HTMLSelectElement).value).toBe("clear");
  expect(Array.from((screen.getByTestId("verification-manual-result") as HTMLSelectElement).options).map((o) => o.value)).toEqual(["clear", "match", "inconclusive"]);
  expect(screen.queryByTestId("verification-manual-basis")).toBeNull();
  fireEvent.change(screen.getByTestId("verification-evidence-file"), { target: { files: [new File(["abc"], "report.pdf", { type: "application/pdf" })] } });
  await waitFor(() => expect(screen.getByTestId("verification-evidence-name").textContent).toBe("report.pdf"));
  fireEvent.change(screen.getByTestId("verification-manual-category"), { target: { value: "pep" } });
  fireEvent.change(screen.getByTestId("verification-manual-verifier"), { target: { value: "Example Screening Ltd" } });
  fireEvent.change(screen.getByTestId("verification-manual-reason"), { target: { value: "Report reviewed" } });
  fireEvent.click(screen.getByTestId("verification-manual-submit"));
  await waitFor(() => expect(state.calls.some((c) => c.url.endsWith("/verification/manual"))).toBe(true));
  expect(state.calls.find((c) => c.url.endsWith("/verification/manual"))?.body).toMatchObject({ kind: "manual_screening", result: "clear", evidenceRef: "kyc_doc_1", verifierName: "Example Screening Ltd", basis: null, screeningCategory: "pep" });
});

it("names the verifier in the attribution sentence of a manual record and shows the basis, from guidance records", async () => {
  state.attempts = [attempt({ kind: "manual_identity", method: "manual", verifierName: "Example Verification Ltd", basis: "Passport" }), attempt({ id: "va_9", kind: "manual_screening", result: "clear", method: "manual", verifierName: "Example Screening Ltd", screeningCategory: "sanctions" })];
  mount();
  await waitFor(() => expect(screen.getAllByTestId("verification-performed-by")).toHaveLength(2));
  expect(screen.getAllByTestId("verification-performed-by").map((n) => n.textContent)).toEqual(["partner_a used the Example Verification Ltd report on 2026-05-02", "partner_a used the Example Screening Ltd report on 2026-05-02"]);
  expect(screen.getByTestId("verification-basis").textContent).toBe("Relied on Passport");
  expect(screen.getByTestId("verification-category").textContent).toBe("T:verification.screening_category.sanctions");
  cleanup();
  state.bodies = { "verification.performed_by_manual": "SWAPPED {verifier} AND {party}" };
  mount();
  await waitFor(() => expect(screen.getAllByTestId("verification-performed-by")[0]!.textContent).toBe("SWAPPED Example Verification Ltd AND partner_a"));
});

it("takes the field and button labels from guidance: other record text changes them", async () => {
  state.bodies = {
    "verification.label.panel_heading": "SWAPPED CHECKS",
    "verification.label.history_heading": "SWAPPED HISTORY",
    "verification.label.provider_heading": "SWAPPED PROVIDER",
    "verification.label.manual_heading": "SWAPPED MANUAL",
    "verification.label.check": "SWAPPED CHECK LABEL",
    "verification.label.name_to_check": "SWAPPED NAME",
    "verification.label.run_check": "SWAPPED RUN",
    "verification.label.result": "SWAPPED RESULT",
    "verification.label.evidence_document": "SWAPPED EVIDENCE",
    "verification.label.verifier_name": "SWAPPED VERIFIER",
    "verification.label.basis": "SWAPPED BASIS",
    "verification.label.reason": "SWAPPED REASON",
    "verification.label.record_check": "SWAPPED RECORD",
    "verification.label.refresh": "SWAPPED REFRESH",
  };
  state.attempts = [attempt({ result: "pending" })];
  mount();
  for (const text of ["SWAPPED CHECKS", "SWAPPED HISTORY", "SWAPPED PROVIDER", "SWAPPED MANUAL", "SWAPPED NAME", "SWAPPED RUN", "SWAPPED RESULT", "SWAPPED EVIDENCE", "SWAPPED VERIFIER", "SWAPPED BASIS", "SWAPPED REASON", "SWAPPED RECORD", "SWAPPED REFRESH"]) {
    await waitFor(() => expect(screen.getAllByText(text).length).toBeGreaterThan(0));
  }
  expect(screen.getAllByText("SWAPPED CHECK LABEL")).toHaveLength(2);
  for (const old of ["Checks", "History", "Provider check", "Manual record", "Name to check", "Run check", "Result", "Evidence document", "Reason", "Record check", "Refresh", "Check"]) expect(screen.queryByText(old)).toBeNull();
});

it("shows the guidance record named by a refusal", async () => {
  state.refuse = "verification.evidence.required";
  mount();
  fireEvent.click(await screen.findByTestId("verification-manual-submit"));
  await waitFor(() => expect(screen.getByTestId("verification-refusal").textContent).toBe("B:verification.evidence.required"));
});

it("offers no action to a role that cannot write", async () => {
  state.attempts = [attempt({ result: "pending" })];
  mount({ canWrite: false });
  await waitFor(() => expect(screen.getAllByTestId("verification-attempt")).toHaveLength(1));
  expect(screen.queryByTestId("verification-start")).toBeNull();
  expect(screen.queryByTestId("verification-manual-submit")).toBeNull();
  expect(screen.queryByTestId("verification-refresh")).toBeNull();
});

it("compliance evidence fields report each change and honour disabled", async () => {
  const onChange = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ComplianceEvidenceFields value={{ evidenceRef: "", reason: "" }} onChange={onChange} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByTestId("compliance-evidence-ref"), { target: { value: "doc_9" } });
  expect(onChange).toHaveBeenCalledWith({ evidenceRef: "doc_9", reason: "" });
  await waitFor(() => expect(screen.getByTestId("compliance-evidence-hint").textContent).toBe("B:verification.evidence_fields.what"));
  cleanup();
  render(
    <QueryClientProvider client={qc}>
      <ComplianceEvidenceFields value={{ evidenceRef: "", reason: "" }} onChange={onChange} disabled />
    </QueryClientProvider>,
  );
  expect((screen.getByTestId("compliance-evidence-reason") as HTMLInputElement).disabled).toBe(true);
});
