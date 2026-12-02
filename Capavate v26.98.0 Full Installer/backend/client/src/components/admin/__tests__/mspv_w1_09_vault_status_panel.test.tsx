/**
 * MSPV Wave 1 · W1-09 · the vault status panel: the key state sentence, the last cutover run with its counts,
 * the malformed investor ids, the empty state, a load failure, and every sentence taken from guidance.
 */
import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  status: null as any,
  fail: false,
  bodies: {} as Record<string, string>,
}));

vi.mock("@/lib/queryClient", () => ({
  ApiError: class extends Error {},
  apiRequest: async (_method: string, url: string) => {
    if (url.startsWith("/api/guidance")) {
      const keys = (new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) records[k] = { title: null, body: state.bodies[k] ?? (k === "vault.run.last" ? "{date} {outcome} moved={moved} pending={pending} numeric={numeric} deleted={deleted} masked={masked}" : k === "vault.run.malformed" ? "ids={ids}" : `B:${k}`), why: null, example: null, version: 1 };
      return { json: async () => ({ ok: true, records, missing: [] }) };
    }
    if (state.fail) throw new Error("down");
    return { json: async () => state.status };
  },
}));

import { VaultStatusPanel } from "../VaultStatusPanel";

const run = (over: Record<string, unknown> = {}) => ({ id: "r1", started_at: "2026-11-01T10:00:00.000Z", outcome: "completed", rows_moved: 7, rows_numeric: 2, rows_masked: 3, rows_soft_deleted: 1, malformed_investor_ids: ["u_a", "u_b"], pending_after: 4, ...over });

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <VaultStatusPanel />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.status = null;
  state.fail = false;
  state.bodies = {};
});

it("shows the key state, the last run with its counts and the malformed investor ids", async () => {
  state.status = { keyState: "mismatch", cutoverRuns: [run(), run({ id: "r0", started_at: "2026-10-01T00:00:00.000Z" })] };
  mount();
  await waitFor(() => expect(screen.getByTestId("vault-key-state").textContent).toBe("B:vault.key_state.mismatch"));
  expect(screen.getByTestId("vault-key-state").getAttribute("data-key-state")).toBe("mismatch");
  expect(screen.getByTestId("vault-last-run").textContent).toBe("2026-11-01 completed moved=7 pending=4 numeric=2 deleted=1 masked=3");
  expect(screen.getByTestId("vault-malformed").textContent).toBe("ids=u_a, u_b");
  expect(screen.getByTestId("vault-key-policy").textContent).toBe("B:vault.key_policy.first_seen");
});

it("shows the empty state when no run was recorded, and omits the malformed line when there is none", async () => {
  state.status = { keyState: "absent", cutoverRuns: [] };
  mount();
  await waitFor(() => expect(screen.getByTestId("vault-no-run").textContent).toBe("B:vault.run.none"));
  expect(screen.getByTestId("vault-key-state").textContent).toBe("B:vault.key_state.absent");
  cleanup();
  state.status = { keyState: "present", cutoverRuns: [run({ malformed_investor_ids: [], pending_after: null })] };
  mount();
  await waitFor(() => expect(screen.getByTestId("vault-last-run").textContent).toContain("pending=0"));
  expect(screen.queryByTestId("vault-malformed")).toBeNull();
});

it("shows the guidance sentence when the status cannot be loaded", async () => {
  state.fail = true;
  mount();
  await waitFor(() => expect(screen.getByTestId("vault-status-error").textContent).toBe("B:vault.panel.error"));
  expect(screen.getByTestId("vault-key-policy").textContent).toBe("B:vault.key_policy.first_seen");
});

it("takes the title and sentences from guidance: other record text changes them", async () => {
  state.bodies = { "vault.panel.title": "SWAPPED VAULT TITLE", "vault.key_state.present": "SWAPPED PRESENT", "vault.run.none": "SWAPPED NONE", "vault.key_policy.first_seen": "SWAPPED POLICY" };
  state.status = { keyState: "present", cutoverRuns: [] };
  mount();
  await screen.findByText("SWAPPED VAULT TITLE");
  expect(screen.getByText("SWAPPED PRESENT")).toBeTruthy();
  expect(screen.getByText("SWAPPED NONE")).toBeTruthy();
  expect(screen.getByText("SWAPPED POLICY")).toBeTruthy();
  expect(screen.queryByText("Tax identifier vault")).toBeNull();
});
