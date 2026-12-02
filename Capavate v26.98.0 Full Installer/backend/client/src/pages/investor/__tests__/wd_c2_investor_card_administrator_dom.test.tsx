/**
 * Group C, row C2: the investor Collective card states "Viewing as an administrator" for an administrator with no
 * active membership, and never the member sentence. A member still sees the member sentence.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";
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
const ADMIN = { ok: true, isMember: true, adminWithoutMembership: true, accessAllowed: true, denialReason: null };
const ADMIN_MEMBER = { ok: true, isMember: true, adminWithoutMembership: false, accessAllowed: true, denialReason: null };
afterEach(() => cleanup());

describe("the investor Collective card for an administrator", () => {
  it("states the administrator sentence from the seeded words, never the member sentence, and keeps the membership link", async () => {
    mount({ gate: ADMIN, eligibility: { eligible: true }, applicant: { membershipStatus: "none" } });
    const seed = COLLECTIVE_WAVE_D_SEED["collective.investor_card.administrator"];
    await waitFor(() => expect(screen.getByTestId("collective-landing-state").getAttribute("data-state")).toBe("administrator"));
    expect(screen.getByTestId("collective-landing-state-title").textContent).toBe(seed.title);
    expect(screen.getByTestId("collective-landing-state-body").textContent).toBe(seed.body);
    expect(document.body.textContent).not.toContain(COLLECTIVE_WAVE_C_SEED["collective.investor_card.member"].body);
    expect(screen.getByTestId("link-collective-landing-membership")).toBeTruthy();
    expect(screen.getByTestId("link-collective-landing-apply")).toBeTruthy();
  });

  it("an administrator with an active membership gets the member sentence", async () => {
    mount({ gate: ADMIN_MEMBER, eligibility: { eligible: true }, applicant: { membershipStatus: "active" } });
    await waitFor(() => expect(screen.getByTestId("collective-landing-state").getAttribute("data-state")).toBe("member"));
  });

  it("investorCardState puts the administrator state first", () => {
    const base = { isMember: true, deniedMember: false, approvedPayer: false, membershipStatus: "none", applicationStatus: null, eligible: true } as const;
    expect(investorCardState({ ...base, adminWithoutMembership: true })).toBe("administrator");
    expect(investorCardState({ ...base, adminWithoutMembership: false })).toBe("member");
    expect(investorCardState({ ...base })).toBe("member");
  });
});
