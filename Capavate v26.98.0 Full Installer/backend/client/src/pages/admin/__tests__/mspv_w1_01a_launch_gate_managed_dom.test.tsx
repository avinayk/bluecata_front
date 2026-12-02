/**
 * MSPV Wave 1 · G1 · W1-01a · DOM: the launch-gate screen marks managed
 * vehicles, in the dry-run result (managed true, false or not read) and on
 * SPV-scoped override rows. Words come from the stored W1-01 records.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "fs";
import { join } from "path";
import { RoleProvider } from "@/lib/role";
import SpvLaunchGate from "../SpvLaunchGate";

const W1_01 = JSON.parse(readFileSync(join(process.cwd(), "scripts/guidance/seed_inputs/wave1/items/W1-01.json"), "utf8")) as Array<{ key: string; title: string | null; body: string }>;
const rec = (k: string) => W1_01.find((r) => r.key === k)!;

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: unknown[]) => apiRequestMock(...a) };
});
const json = (body: unknown) => ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;

const OVERRIDE = { scopeKind: "spv", scopeLabel: "Vehicle", reason: "Test", createdAt: "2026-10-01T00:00:00.000Z", createdBy: "admin", revokedAt: null, revokedBy: null, live: true };
const EVAL = { ok: true, spvId: "spv_m", mode: "enforced", launchAllowed: false, warned: false, frozenForNewMoney: false, distributionsFrozen: false, transfersFrozen: false, override: null, companies: [], message: "" };

function setup(managed: boolean | null) {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url.startsWith("/api/guidance")) {
      const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) { const r = W1_01.find((x) => x.key === k); if (r) records[k] = { title: r.title, body: r.body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }; }
      return json({ ok: true, records, missing: keys.filter((k) => !records[k]) });
    }
    if (url.includes("/evaluate/")) return json({ ...EVAL, managed });
    return json({});
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => {
    const url = String(queryKey[0] ?? "");
    if (url.includes("/settings")) return { ok: true, mode: "enforced", noCompanyPolicy: "require_company", freezeEnabled: false };
    return { ok: true, total: 3, overrides: [
      { ...OVERRIDE, id: "ov_managed", scopeId: "spv_m", managed: true },
      { ...OVERRIDE, id: "ov_plain", scopeId: "spv_p", managed: false },
      { ...OVERRIDE, id: "ov_company", scopeKind: "company", scopeId: "co_1", managed: null },
    ] };
  } } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><SpvLaunchGate /></RoleProvider></QueryClientProvider>);
}

async function runDryRun() {
  const input = await screen.findByTestId("input-launch-gate-dry-run-id");
  fireEvent.change(input, { target: { value: "spv_m" } });
  fireEvent.click(screen.getByTestId("button-launch-gate-dry-run"));
  return waitFor(() => screen.getByTestId("text-launch-gate-dry-run-managed"));
}

afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("W1-01a launch-gate managed marker", () => {
  it("marks only the SPV-scoped override for a managed vehicle", async () => {
    setup(true);
    const badge = await waitFor(() => screen.getByTestId("badge-launch-gate-override-managed-ov_managed"));
    await waitFor(() => expect(badge.textContent).toBe(rec("admin.launch_gate.managed.badge").title));
    expect(screen.queryByTestId("badge-launch-gate-override-managed-ov_plain")).toBeNull();
    expect(screen.queryByTestId("badge-launch-gate-override-managed-ov_company")).toBeNull();
  });

  it("the dry run of a managed vehicle says the check is enforced for it", async () => {
    setup(true);
    const line = await runDryRun();
    expect(line.getAttribute("data-managed")).toBe("true");
    expect(line.textContent).toBe(rec("admin.launch_gate.managed.yes").body);
  });

  it("the dry run of an unmanaged vehicle says the check is a setting only", async () => {
    setup(false);
    const line = await runDryRun();
    expect(line.getAttribute("data-managed")).toBe("false");
    expect(line.textContent).toBe(rec("admin.launch_gate.managed.no").body);
  });

  it("when the tier could not be read the screen says so instead of guessing", async () => {
    setup(null);
    const line = await runDryRun();
    expect(line.getAttribute("data-managed")).toBe("null");
    expect(line.textContent).toBe(rec("admin.launch_gate.managed.unknown").body);
  });
});
