/**
 * WAVE 159 · R126.2, rewritten by MSPV Wave 1 · G1 · W1-01a (A divergence 3).
 *
 * Wave 159 made `SpvLaunchGate.tsx` say the membership check was built but not
 * connected, because no create path called it. Wave 1 connected the check for
 * managed vehicles: `validateManagedActivation` (through
 * `assertManagedMembership`) refuses a managed creation, deployment
 * preparation and wiring when the company is not a current member. For every
 * other vehicle the check is still a setting only. This file now maps the
 * screen to that truth:
 *
 *   B1  the scope notice renders from its guidance record and names both halves
 *   B2  the notice still comes before any mode language
 *   B3  no unconditional refusal claim for other vehicles; the mode stays conditional
 *   B4  warn still reads differently, and the notice is mode-independent
 *   B5  the notice is true: the managed path calls the membership check, the
 *       unmanaged create handlers still do not import the legacy guard
 *   B6  the default mode value is unchanged
 *
 * Assertions are on rendered DOM except the comment-free source checks in B5 and B6.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "fs";
import { join } from "path";
import { RoleProvider } from "@/lib/role";
import SpvLaunchGate from "../SpvLaunchGate";

/* The stored copy: the records the guidance seed carries for this screen. */
const W1_01 = JSON.parse(readFileSync(join(process.cwd(), "scripts/guidance/seed_inputs/wave1/items/W1-01.json"), "utf8")) as Array<{ key: string; title: string | null; body: string }>;
function guidanceJson(url: string) {
  const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
  const records: Record<string, unknown> = {};
  for (const k of keys) {
    const r = W1_01.find((x) => x.key === k);
    if (r) records[k] = { title: r.title, body: r.body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
  }
  return { ok: true, records, missing: keys.filter((k) => !records[k]) };
}

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: unknown[]) => apiRequestMock(...a) };
});

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: "200",
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response;
}

/** The page reads its two GETs through react-query's DEFAULT queryFn (the keys
 *  are the URLs). The test supplies that queryFn so the render exercises the real
 *  component against a real payload shape rather than a stub of the component. */
function wrap(ui: React.ReactElement, mode: "enforced" | "warn" = "enforced") {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => {
          const url = String(queryKey[0] ?? "");
          if (url.includes("/settings")) {
            return {
              ok: true,
              mode,
              noCompanyPolicy: "require_company",
              freezeEnabled: mode === "enforced",
            };
          }
          return { ok: true, overrides: [], total: 0 };
        },
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>{ui}</RoleProvider>
    </QueryClientProvider>,
  );
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}
const ROOT = process.cwd();
const SERVER = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

beforeEach(() => {
  apiRequestMock.mockReset();
  /* The shipping default: mode `enforced`, which is precisely the state the
     reviewer found overstated. */
  apiRequestMock.mockImplementation((_m: string, url: string) => {
    if (String(url).startsWith("/api/guidance")) return Promise.resolve(jsonResponse(guidanceJson(String(url))));
    if (String(url).includes("/settings")) {
      return Promise.resolve(
        jsonResponse({ ok: true, mode: "enforced", noCompanyPolicy: "require_company", freezeEnabled: true }),
      );
    }
    return Promise.resolve(jsonResponse({ ok: true, overrides: [] }));
  });
});
afterEach(() => cleanup());

describe("W159 · B (W1-01a) — the launch-gate screen states where the check applies", () => {
  it("B1 — the scope notice renders from its record: enforced for managed vehicles, a setting only for others", async () => {
    wrap(<SpvLaunchGate />);
    const notice = await waitFor(() => {
      const n = screen.getByTestId("text-launch-gate-not-connected");
      expect(n.textContent ?? "").not.toBe("");
      return n;
    });
    const text = notice.textContent ?? "";
    expect(text).toBe(W1_01.find((r) => r.key === "admin.launch_gate.scope")!.body);
    expect(text).toMatch(/managed vehicles the membership check is enforced/i);
    expect(text).toMatch(/creation, deployment preparation and wiring/);
    expect(text).toMatch(/other vehicles it is a setting only/i);
    /* Fix round (review A re-check): the page description is a guidance record too, not a literal sentence. */
    const description = W1_01.find((r) => r.key === "admin.launch_gate.page.description")!.body;
    await waitFor(() => expect(screen.getByText(description)).toBeTruthy());
    /* R77 — plain language, no raw codes on screen. */
    expect(text).not.toMatch(/enforceLaunchGate|spvLaunchGateGuard|SPV_COMPANY_MEMBERSHIP_REQUIRED/);
  });

  it("B2 — the notice comes BEFORE any mode language in the document", async () => {
    wrap(<SpvLaunchGate />);
    await waitFor(() => screen.getByTestId("text-launch-gate-not-connected"));
    const notice = screen.getByTestId("text-launch-gate-not-connected");
    const mode = screen.getByTestId("text-launch-gate-mode");
    expect(notice.compareDocumentPosition(mode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("B3 — no unconditional refusal claim for other vehicles; the mode stays conditional", async () => {
    wrap(<SpvLaunchGate />);
    await waitFor(() => {
      const mode = screen.getByTestId("text-launch-gate-mode").textContent ?? "";
      expect(mode).not.toMatch(/Reading the setting/);
      expect(mode).not.toBe("");
    });
    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/Right now the launch is REFUSED/);
    expect(body).not.toMatch(/Strict refuses every SPV/);
    const mode = screen.getByTestId("text-launch-gate-mode").textContent ?? "";
    expect(mode).toMatch(/would/i);
    expect(mode).toMatch(/strict/i);
    expect(mode).toMatch(/Managed vehicles are always checked/);
  });

  it("B4 — UPPER POLE: the mode is still read and reported, and `warn` still reads differently", async () => {
    wrap(<SpvLaunchGate />, "warn");
    await waitFor(() => {
      const mode = screen.getByTestId("text-launch-gate-mode").textContent ?? "";
      expect(mode).toMatch(/warning/i);
    });
    expect(screen.getByTestId("text-launch-gate-not-connected")).toBeTruthy();
  });

  it("B5 — the notice is TRUE: the managed path calls the membership check; unmanaged create handlers do not import the legacy guard", () => {
    const launch = stripComments(SERVER("server/spvLaunchCore.ts"));
    const activation = stripComments(SERVER("server/lib/managedTier/validateManagedActivation.ts"));
    expect(launch).toMatch(/validateManagedActivation\(/);
    expect(activation).toMatch(/assertManagedMembership\(/);
    const spv = stripComments(SERVER("server/spvEngineRoutes.ts"));
    const partner = stripComments(SERVER("server/partnerRoutes.ts"));
    expect(spv).not.toMatch(/spvLaunchGateGuard|enforceLaunchGate/);
    expect(partner).not.toMatch(/spvLaunchGateGuard|enforceLaunchGate/);
  });

  it("B6 — the default mode value was NOT changed by this wave", () => {
    const gate = stripComments(SERVER("server/lib/spvEligibilityGate.ts"));
    expect(gate).toMatch(/enforced/);
  });
});
