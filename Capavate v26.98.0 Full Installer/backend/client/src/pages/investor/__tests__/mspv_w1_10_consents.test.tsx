/**
 * MSPV Wave 1 · W1-10 · the investor consents page: every key it needs is requested through the guidance
 * hook in one batch, consents in force are listed with who and for what, revoke sends one DELETE for that
 * grant, the marketing choice is shown and points to where it is changed, and a refusal shows the record its
 * guidance key names.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  consents: [{ id: "cgr_000000000001", granteeKind: "vehicle", granteeId: "spv_1", purpose: "verification_reuse", grantedAt: "2026-03-01T10:00:00.000Z" }] as Array<Record<string, string>>,
  refuse: false,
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
  const rec = (body: string, title: string | null = null) => ({ body, title, why: null, example: null, version: 1 });
  const guidance: Record<string, ReturnType<typeof rec>> = {
    "consent.page.what": rec("PAGE WHAT"),
    "consent.none": rec("NONE TEXT"),
    "consent.verification_reuse.what": rec("REUSE WHAT", "REUSE TITLE"),
    "consent.marketing.what": rec("MARKETING WHAT", "MARKETING TITLE"),
    "consent.marketing.elsewhere": rec("MARKETING ELSEWHERE"),
    "consent.revoke.effect": rec("REVOKE EFFECT"),
    "consent.not_found": rec("NOT FOUND TEXT"),
    // W2 keeps the existing assertions, but their labels now come from guidance.
    "consent.ui.revoke": rec("Revoke"),
    "consent.ui.off": rec("Off"),
    "consent.ui.on": rec("On"),
    "consent.ui.grantee": rec("{kind}: {reference}, {date}"),
  };
  return {
    ApiError,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) return { json: async () => ({ ok: true, records: guidance, missing: [] }) };
      if (method === "GET" && url === "/api/investor/me/consents") {
        return { json: async () => ({ consents: state.consents, marketing: { granteeKind: "platform", granteeId: "t", allowed: false } }) };
      }
      if (method === "DELETE") {
        if (state.refuse) throw new ApiError(404, "gone", "CONSENT_NOT_FOUND", { error: "CONSENT_NOT_FOUND", guidanceKey: "consent.not_found" });
        state.consents = [];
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

import Consents, { CONSENT_GUIDANCE_KEYS } from "../Consents";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Consents />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.refuse = false;
  state.consents = [{ id: "cgr_000000000001", granteeKind: "vehicle", granteeId: "spv_1", purpose: "verification_reuse", grantedAt: "2026-03-01T10:00:00.000Z" }];
});

it("requests every guidance key in one batch and lists the consent with its wording, grantee and date", async () => {
  mount();
  await waitFor(() => expect(screen.getAllByTestId("consent-card")).toHaveLength(1));
  const batch = state.calls.filter((c) => c.url.startsWith("/api/guidance")).find((c) => CONSENT_GUIDANCE_KEYS.every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(screen.getByText("PAGE WHAT")).toBeTruthy();
  expect(screen.getByText("REUSE TITLE")).toBeTruthy();
  expect(screen.getByText("REUSE WHAT")).toBeTruthy();
  expect(screen.getByText("vehicle: spv_1, 2026-03-01")).toBeTruthy();
  expect(screen.getByTestId("consent-revoke-effect").textContent).toBe("REVOKE EFFECT");
});

it("shows the marketing choice as read through the service, with where to change it", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("consent-marketing")).toBeTruthy());
  expect(screen.getByText("MARKETING TITLE")).toBeTruthy();
  expect(screen.getByTestId("consent-marketing-state").textContent).toBe("Off");
  expect(screen.getByText("MARKETING ELSEWHERE")).toBeTruthy();
});

it("revokes with one DELETE naming the grant and then shows the empty text", async () => {
  mount();
  await waitFor(() => expect(screen.getAllByTestId("consent-card")).toHaveLength(1));
  fireEvent.click(screen.getByText("Revoke"));
  await waitFor(() => expect(state.calls.filter((c) => c.method === "DELETE")).toHaveLength(1));
  expect(state.calls.find((c) => c.method === "DELETE")?.url).toBe("/api/investor/me/consents/cgr_000000000001");
  await waitFor(() => expect(screen.getByTestId("consent-none").textContent).toBe("NONE TEXT"));
});

it("shows the guidance record named by a refusal", async () => {
  state.refuse = true;
  mount();
  await waitFor(() => expect(screen.getAllByTestId("consent-card")).toHaveLength(1));
  fireEvent.click(screen.getByText("Revoke"));
  await waitFor(() => expect(screen.getByTestId("consent-refusal").textContent).toBe("NOT FOUND TEXT"));
});
