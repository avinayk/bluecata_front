/**
 * Release 26.94.0, row C4: the founder apply page wording.
 *   - the introduction says what the chapter does and what the founder pays, without "faster" or "more diligence";
 *   - the nomination form says the nominator must confirm the nomination and that a nomination does not present the company;
 *   - the two superseded sentences stay in the source and are not shown (retired in place);
 *   - the two review sentences fall back to version 2 of their records (migration 0322) while no record is read.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PRESENTATION_FOUNDER_SENTENCES } from "@/lib/presentationFees";

const toastMock = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("@/lib/useActiveCompany", async () => {
  const actual = await vi.importActual<typeof import("@/lib/useActiveCompany")>("@/lib/useActiveCompany");
  return {
    ...actual,
    useActiveCompanyId: () => "co_ppa",
    useActiveCompany: () => ({ data: { company: { companyName: "PPA Co" }, activeCompanyId: "co_ppa" }, isLoading: false, isSuccess: true }),
  };
});
const redirectMock = vi.fn();
vi.mock("@/lib/companyReferralCheckout", async () => {
  const actual = await vi.importActual<typeof import("@/lib/companyReferralCheckout")>("@/lib/companyReferralCheckout");
  return { ...actual, redirectToPresentationCheckout: (...a: unknown[]) => redirectMock(...a) };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";
import ApplyToCollective from "../ApplyToCollective";
import { ApiError } from "@/lib/queryClient";

type Row = Record<string, unknown>;
const S = PRESENTATION_FOUNDER_SENTENCES as Record<string, string>;

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

function fee(state: string, extra: Row = {}): Row {
  return { chargeId: `ch_${state}`, amountMinor: 1234, currency: "USD", status: state === "paid" ? "succeeded" : "pending", intentId: null, receivedAfter: null, state, ...extra };
}

function app(extra: Row = {}): Row {
  return {
    id: "fca_1", companyId: "co_ppa", pitchDeckFilename: "deck.pdf", status: "payment_pending",
    submittedAt: "2026-11-01T10:00:00.000Z", paymentExpiresAt: null, feeRegime: "two_fees",
    fees: { application: fee("due"), administrative: null }, publication: null, reopenedAfterClose: false, ...extra,
  };
}

let rows: Row[] = [];
let ownRows: Row[] = [];
let companies: Row[] = [];
let mutationAnswer: (method: string, url: string, body: unknown) => unknown = () => ({ ok: true });

beforeEach(() => {
  toastMock.mockReset();
  redirectMock.mockReset();
  ownRows = [];
  companies = [];
  mutationAnswer = () => ({ ok: true });
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.startsWith("/api/guidance")) return jsonResponse({ ok: true, records: {}, missing: [] });
    if (url.startsWith("/api/founder/collective/applications?companyId=")) return jsonResponse(rows);
    if (method === "GET" && url === "/api/founder/collective/applications") return jsonResponse(ownRows);
    if (method === "GET" && url === "/api/founder/companies") return jsonResponse(companies);
    if (method === "POST") return jsonResponse(mutationAnswer(method, url, body));
    if (url.startsWith("/api/rounds")) return jsonResponse([{ id: "r_1", state: "open" }]);
    return jsonResponse([]);
  });
  window.history.pushState({}, "", "/founder/apply-to-collective");
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => {
          const head = String(queryKey[0] ?? "");
          if (head.includes("/api/auth/me")) return { id: "u_founder" };
          if (head.includes("/collective/application-fee")) return { ok: true, amountMinor: 1234, currency: "USD", source: "db", purpose: "application" };
          return [];
        },
      },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <ApplyToCollective />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

async function panel() {
  return waitFor(() => screen.getByTestId("banner-application-status"));
}


describe("founder apply page wording (C4)", () => {
  it("the introduction and the nomination form carry the corrected sentences, and the old ones are not shown", async () => {
    rows = [];
    mount();
    const intro = await waitFor(() => screen.getByTestId("banner-presentation-eligibility"));
    const text = (intro.textContent ?? "").replace(/\s+/g, " ");
    expect(text).toContain("via an investor on your cap table who nominates you, or by applying directly. Either way you apply and pay the presentation fees, and the chapter reviews the application.");
    expect(text).not.toContain("(faster)");
    expect(text).not.toContain("more diligence required");
    expect(screen.queryByTestId("text-presentation-intro-superseded")).toBeNull();
    expect(screen.getByTestId("text-nominator-confirm").textContent).toBe("Your nominator must confirm the nomination. A nomination does not present your company on its own.");
    expect(document.body.textContent).not.toContain("Your nominator must approve before this enters the diligence queue.");
    expect(screen.queryByTestId("text-nominator-approve-superseded")).toBeNull();
  });

  it("the two superseded sentences are still in the source, not shown", () => {
    const src = readFileSync(resolve(__dirname, "../ApplyToCollective.tsx"), "utf8");
    expect(src).toContain("via an investor on your cap table who nominates you (faster), or by applying directly (more diligence required; a non-refundable application fee when you apply and an administrative fee if your application is approved).");
    expect(src).toContain("Your nominator must approve before this enters the diligence queue.");
  });

  it("the two review sentences fall back to version 2 of their records", async () => {
    expect(S["collective.presentation.fee.path_a_review"]).toBe("A nomination does not present your company on its own. To present, apply and pay the presentation fees. The chapter reviews every application.");
    expect(S["collective.presentation.fee.path_b_review"]).toBe("The chapter reviews every application before a company is presented.");
    expect(COLLECTIVE_WAVE_D_SEED["collective.presentation.fee.path_a_review"].body).toBe(S["collective.presentation.fee.path_a_review"]);
    expect(COLLECTIVE_WAVE_D_SEED["collective.presentation.fee.path_b_review"].body).toBe(S["collective.presentation.fee.path_b_review"]);
    mount();
    const a = await waitFor(() => screen.getByTestId("text-path-a-review"));
    expect(a.textContent).toBe(`3. ${S["collective.presentation.fee.path_a_review"]}`);
  });
});
