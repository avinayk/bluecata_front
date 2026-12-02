/**
 * Group A (R-C-22, A-WC-23, G7) — the investor Collective card states one of four guidance sentences from the
 * server's reads (gate-state, applicant row, own application, eligibility), in precedence member > approved >
 * applied > eligible, and nothing when the visitor is not eligible or the gate-state read failed.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

const h = vi.hoisted(() => ({ routes: new Map<string, unknown>() }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      const path = url.split("?")[0];
      if (!h.routes.has(path)) throw new Error(`no fixture for ${url}`);
      const body = h.routes.get(path);
      if (body instanceof Error) throw body;
      return { json: async () => body } as unknown as Response;
    },
  };
});
vi.mock("wouter", () => ({
  Link: ({ children, href, ...rest }: { children?: unknown; href: string }) => (
    <a href={href} {...rest}>
      {children as never}
    </a>
  ),
}));

import Collective, { investorCardState } from "@/pages/investor/Collective";

function mount(r: { gate: unknown; eligibility?: unknown; mine?: unknown; applicant?: unknown }): void {
  h.routes.clear();
  h.routes.set("/api/collective/gate-state", r.gate);
  h.routes.set("/api/collective/eligibility", r.eligibility ?? { eligible: false });
  h.routes.set("/api/collective/applications/mine", r.mine ?? { application: null });
  h.routes.set("/api/collective/applicant/me", r.applicant ?? { membershipStatus: "none" });
  h.routes.set("/api/guidance", { ok: false });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <Collective />
    </QueryClientProvider>,
  );
}
const NON_MEMBER = { ok: true, isMember: false, accessAllowed: false, denialReason: null };
afterEach(() => cleanup());

async function expectState(state: string) {
  const el = await waitFor(() => {
    const e = screen.getByTestId("collective-landing-state");
    expect(e.getAttribute("data-state")).toBe(state);
    return e;
  });
  const seed = COLLECTIVE_WAVE_C_SEED[`collective.investor_card.${state}`];
  await waitFor(() => expect(screen.getByTestId("collective-landing-state-body").textContent).toBe(seed.body));
  expect(screen.getByTestId("collective-landing-state-title").textContent).toBe(seed.title);
  return el;
}

describe("G7 — the state-aware investor Collective card", () => {
  it("eligible (the server's eligibility answer, whatever its ground)", async () => {
    mount({ gate: NON_MEMBER, eligibility: { eligible: true, ground: { kind: "partner_seat" } } });
    await expectState("eligible");
    expect(screen.getByTestId("link-collective-landing-apply")).toBeTruthy();
  });

  it("applied, over eligible", async () => {
    mount({ gate: NON_MEMBER, eligibility: { eligible: true }, mine: { application: { status: "reviewing" } } });
    await expectState("applied");
  });

  it("approved and awaiting payment, from the gate's membership_payment_due or the applicant row", async () => {
    mount({ gate: { ...NON_MEMBER, denialReason: "membership_payment_due" }, eligibility: { eligible: true }, mine: { application: { status: "accepted" } } });
    await expectState("approved");
    cleanup();
    mount({ gate: NON_MEMBER, applicant: { membershipStatus: "pending_payment", pending: { kind: "membership_payment_due" } } });
    await expectState("approved");
  });

  /* Wave C fold (review 11) */
  it("a pending row of another kind is not called approved, and does not fall through to a lower state", async () => {
    for (const kind of ["activation_pending", "membership_state_unknown", "application_fee_outstanding"]) {
      mount({ gate: NON_MEMBER, eligibility: { eligible: true }, mine: { application: { status: "reviewing" } }, applicant: { membershipStatus: "pending_payment", pending: { kind } } });
      await waitFor(() => expect(screen.getByTestId("link-collective-landing-apply")).toBeTruthy());
      await new Promise((r) => setTimeout(r, 30));
      expect(screen.queryByTestId("collective-landing-state")).toBeNull();
      cleanup();
    }
  });

  it("eligible is not stated while the applicant or application read has failed", async () => {
    mount({ gate: NON_MEMBER, eligibility: { eligible: true }, applicant: new Error("503") });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-landing-state")).toBeNull();
    cleanup();
    mount({ gate: NON_MEMBER, eligibility: { eligible: true }, mine: new Error("503") });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-landing-state")).toBeNull();
  });

  it("out of order: eligibility answers first, and eligible waits for the higher-ranked reads", () => {
    const base = { isMember: false, deniedMember: false, approvedPayer: false, eligible: true } as const;
    expect(investorCardState({ ...base, membershipStatus: undefined, applicationStatus: undefined })).toBeNull();
    expect(investorCardState({ ...base, membershipStatus: "none", applicationStatus: undefined })).toBeNull();
    expect(investorCardState({ ...base, membershipStatus: undefined, applicationStatus: "reviewing" })).toBeNull();
    expect(investorCardState({ ...base, membershipStatus: "none", applicationStatus: null })).toBe("eligible");
    expect(investorCardState({ ...base, membershipStatus: "none", applicationStatus: "submitted" })).toBe("applied");
  });

  it("member, over everything else", async () => {
    mount({ gate: { ok: true, isMember: true, accessAllowed: true }, eligibility: { eligible: true }, applicant: { membershipStatus: "active" } });
    await expectState("member");
    expect(screen.getByTestId("link-collective-landing-membership")).toBeTruthy();
  });

  it("no sentence when not eligible, or when the gate-state read failed", async () => {
    mount({ gate: NON_MEMBER, eligibility: { eligible: false } });
    await waitFor(() => expect(screen.getByTestId("link-collective-landing-apply")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-landing-state")).toBeNull();
    cleanup();
    mount({ gate: new Error("503"), eligibility: { eligible: true } });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-landing-state")).toBeNull();
  });

  it("a member whose access the server denies is not told the membership is active", () => {
    expect(investorCardState({ isMember: false, deniedMember: true, approvedPayer: false, membershipStatus: "active", applicationStatus: null, eligible: true })).toBeNull();
    expect(investorCardState({ isMember: false, deniedMember: false, approvedPayer: false, membershipStatus: null, applicationStatus: "rejected", eligible: false })).toBeNull();
  });
});
