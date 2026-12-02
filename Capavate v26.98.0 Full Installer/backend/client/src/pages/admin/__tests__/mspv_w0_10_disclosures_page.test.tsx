/**
 * MSPV Wave 0 · W0-10 · the admin Disclosures page: lists every version with
 * its jurisdiction name from the jurisdiction profiles, shows the activation
 * rule from guidance, keeps Make active off until a counsel reference and a
 * reason are given, and writes a new draft.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ writes: [] as { method: string; url: string; body: unknown }[], guidanceFails: false }));

const DRAFT = {
  id: "dv_managed_vehicle_responsibilities_v1",
  disclosureKey: "managed_vehicle.responsibilities",
  version: "1",
  language: "en",
  jurisdictionCode: null,
  body: "First paragraph.\n\nSecond paragraph.",
  bodySha256: "a".repeat(64),
  status: "draft",
  counselReference: null,
  counselSignedAt: null,
  activatedAt: null,
  activatedBy: null,
  activationReason: null,
  retiredAt: null,
  retiredBy: null,
  retireReason: null,
  createdAt: "2026-11-06T00:00:00.000Z",
  createdBy: "migration:0260",
};
const ACTIVE = { ...DRAFT, id: "dv_cayman", jurisdictionCode: "cayman", status: "active", counselReference: "KY-2026-02", activatedAt: "2026-11-06T09:00:00.000Z", activatedBy: "usr_admin", activationReason: "signed" };
const GUIDANCE: Record<string, string> = {
  "disclosure.admin.activate_rule": "Activation rule text.",
  "admin.disclosures.page.description": "Page description text.",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    if (state.guidanceFails) throw new Error("guidance cannot be read");
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    const records: Record<string, unknown> = {};
    for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) };
  }
  if (url === "/api/admin/disclosures") return { ok: true, versions: [DRAFT, ACTIVE] };
  if (url === "/api/admin/jurisdictions") return { ok: true, profiles: [{ code: "cayman", displayName: "Cayman Islands" }] };
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  const queryClient = new QC({
    defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } },
  });
  return {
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
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import AdminDisclosures from "../Disclosures";

function mount() {
  return render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <AdminDisclosures />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
  state.guidanceFails = false;
});

it("reads the page description and the activation rule from admin guidance, and shows the unavailable literal when the reader fails", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("text-page-description").textContent).toBe("Page description text."));
  expect(screen.getByTestId("text-disclosure-activate-rule").textContent).toBe("Activation rule text.");
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.guidanceFails = true;
  mount();
  await waitFor(() => expect(screen.getByTestId("text-page-description").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
  expect(screen.getByTestId("text-disclosure-activate-rule").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
});

it("lists every version with its scope and status, and shows the activation rule from guidance", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId(`row-disclosure-${DRAFT.id}`)).toBeTruthy());
  expect(screen.getByTestId(`row-disclosure-${DRAFT.id}`).textContent).toContain("Every jurisdiction");
  await waitFor(() => expect(screen.getByTestId("row-disclosure-dv_cayman").textContent).toContain("Cayman Islands"));
  expect(screen.getByTestId(`badge-disclosure-${DRAFT.id}`).textContent).toBe("Draft");
  expect(screen.getByTestId("badge-disclosure-dv_cayman").textContent).toBe("Active");
  await waitFor(() => expect(screen.getByTestId("text-disclosure-activate-rule").textContent).toBe("Activation rule text."));
});

it("shows the text of a draft and keeps Make active off until counsel reference and reason are given", async () => {
  mount();
  fireEvent.click(await screen.findByTestId(`button-disclosure-open-${DRAFT.id}`));
  expect(screen.getByTestId("text-disclosure-body").textContent).toBe(DRAFT.body);
  const activate = screen.getByTestId("button-disclosure-activate") as HTMLButtonElement;
  fireEvent.change(screen.getByTestId("input-disclosure-reason"), { target: { value: "counsel signed" } });
  expect(activate.disabled).toBe(true);
  fireEvent.change(screen.getByTestId("input-disclosure-counsel"), { target: { value: "CR-2026-11" } });
  expect(activate.disabled).toBe(false);
  fireEvent.click(activate);
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({
    method: "POST",
    url: `/api/admin/disclosures/${DRAFT.id}/activate`,
    body: { reason: "counsel signed", counselReference: "CR-2026-11", counselSignedAt: null },
  });
});

it("an active version can only be retired, and a new draft is written as entered", async () => {
  mount();
  fireEvent.click(await screen.findByTestId("button-disclosure-open-dv_cayman"));
  expect(screen.queryByTestId("button-disclosure-activate")).toBeNull();
  fireEvent.change(screen.getByTestId("input-disclosure-key"), { target: { value: "managed_vehicle.responsibilities" } });
  fireEvent.change(screen.getByTestId("input-disclosure-version"), { target: { value: "2" } });
  fireEvent.change(screen.getByTestId("input-disclosure-body"), { target: { value: "New text." } });
  fireEvent.click(screen.getByTestId("button-disclosure-create"));
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({
    method: "POST",
    url: "/api/admin/disclosures",
    body: { disclosureKey: "managed_vehicle.responsibilities", version: "2", language: "en", jurisdictionCode: null, body: "New text." },
  });
});
