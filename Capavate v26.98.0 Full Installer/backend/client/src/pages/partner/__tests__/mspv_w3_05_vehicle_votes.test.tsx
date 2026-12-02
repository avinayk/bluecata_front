/**
 * MSPV Wave 3 · G3 · W3-05 · the sponsor's votes page for one vehicle.
 *
 * A ballot vote waiting to be opened offers the open form and posts category and reason; a proxy vote offers the two
 * materiality buttons; a closed ballot shows the server's tally in the vehicle's currency and offers the cast; the pass-through
 * toggle posts the opposite of the current value; a refusal is stated from the record the server names.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isGuidanceRead } from "@/lib/__tests__/_guidanceSeedFixture";
import { g3GuidanceResponse, g3Text } from "@/lib/__tests__/_g3GuidanceFixture";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";

const api = vi.hoisted(() => ({ answer: null as unknown, posts: [] as Array<{ url: string; body: unknown }>, refuseKey: null as string | null,
  /* fix round 1 (C6): the acting firm's capabilities and the seat's sub-role decide which forms are offered */
  capabilities: ["vehicle_vote_read", "vehicle_vote", "vehicle_vote_policy"] as string[], subRole: "managing_partner" as string }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>("@/lib/partner/useRequirePartnerRole");
  return { ...actual, useRequirePartnerRole: () => ({ ready: true, identity: { partnerId: "p_a", tier: "gold", subRole: api.subRole, identity: { userId: "u_a", email: "a@example.test", name: "A" } }, error: null }) };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  PageBody: ({ children }: { children: unknown }) => <div>{children as never}</div>,
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (isGuidanceRead(url)) return g3GuidanceResponse(url);
      if (method === "GET" && url === "/api/partner/me/spv/spv_a/votes") return { ok: true, status: 200, json: async () => api.answer } as unknown as Response;
      if (method === "GET" && url === "/api/partner/me/spv/spv_a/capabilities") return { ok: true, status: 200, json: async () => ({ role: "sponsor", appointmentId: null, capabilities: api.capabilities, sponsorOnly: [] }) } as unknown as Response;
      if (method === "POST" && url.startsWith("/api/partner/me/spv/spv_a/")) {
        api.posts.push({ url, body });
        if (api.refuseKey) throw new actual.ApiError(403, "refused", "SUB_ROLE_REQUIRED", { guidanceKey: api.refuseKey });
        return { ok: true, status: 201, json: async () => ({ ok: true }) } as unknown as Response;
      }
      throw new Error(`404: ${url}`);
    },
  };
});
import VehicleVotes, { type VehicleVote, type VotesAnswer } from "../VehicleVotes";

afterEach(() => { cleanup(); api.answer = null; api.posts = []; api.refuseKey = null; api.capabilities = ["vehicle_vote_read", "vehicle_vote", "vehicle_vote_policy"]; api.subRole = "managing_partner"; });

const vote = (over: Partial<VehicleVote>): VehicleVote => ({
  id: "vv_1", spvId: "spv_a", category: "ordinary", mode: "lp_ballot", status: "pending_open", question: "Approve the bridge note?",
  electorate: { count: 3, totalWeightMinor: 1000000, currency: "USD" }, ballotsCast: 0, tally: null, result: null, vehicleCast: null,
  closesAt: "2026-03-01T00:00:00.000Z", sourceRefs: ["vehicle_vote:vv_1"], ...over,
});
const answer = (votes: VehicleVote[], lpPassThrough = false): VotesAnswer => ({ ok: true, policy: { managed: true, portfolioVotePolicy: "proxy_lead_investor", lpPassThrough }, votes });
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><VehicleVotes spvId="spv_a" /></QueryClientProvider>);

describe("vehicle votes page", () => {
  it("shows the policy and the pass-through toggle, which posts the opposite of the current value", async () => {
    api.answer = answer([], false);
    mount();
    await waitFor(() => expect(screen.getByTestId("vehicle-votes-policy-summary").textContent).toBe(
      `${g3Text("vote.ui.partner.policy_summary", { policy: g3Text("wizard.portfolio_vote.option.proxy_lead_investor.label") })} ${g3Text("vote.ui.partner.pass_through_state", { answer: g3Text("vote.ui.partner.no") })}`,
    ));
    expect(screen.getByTestId("vehicle-votes-empty").textContent).toBe(g3Text("vote.ui.partner.empty"));
    await waitFor(() => expect(screen.getByTestId("vehicle-votes-pass-through-toggle").textContent).toBe(g3Text("vote.ui.partner.pass_through_enable")));
    fireEvent.click(screen.getByTestId("vehicle-votes-pass-through-toggle"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/partner/me/spv/spv_a/vote-policy", body: { lpPassThrough: true } }]));
  });

  it("a ballot waiting to open posts the category and reason; its mode sentence is shown", async () => {
    api.answer = answer([vote({})], true);
    mount();
    const card = await screen.findByTestId("vehicle-vote-vv_1");
    await waitFor(() => expect(within(card).getByTestId("vehicle-vote-mode").textContent).toBe(g3Text("vote.mode.lp_ballot")));
    fireEvent.change(within(card).getByTestId("vehicle-vote-category"), { target: { value: "special" } });
    fireEvent.change(within(card).getByTestId("vehicle-vote-reason"), { target: { value: "Changes the share terms" } });
    fireEvent.click(within(card).getByTestId("vehicle-vote-open"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/partner/me/spv/spv_a/votes/vv_1/open", body: { category: "special", reason: "Changes the share terms" } }]));
  });

  it("a proxy vote offers the two materiality decisions", async () => {
    api.answer = answer([vote({ id: "vv_2", mode: "company_proxy_pending", status: "open" })]);
    mount();
    const card = await screen.findByTestId("vehicle-vote-vv_2");
    fireEvent.change(within(card).getByTestId("vehicle-vote-reason"), { target: { value: "Routine renewal" } });
    fireEvent.click(within(card).getByTestId("vehicle-vote-non-material"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/partner/me/spv/spv_a/votes/vv_2/materiality", body: { materiality: "non_material", reason: "Routine renewal" } }]));
  });

  it("a closed ballot shows the server's tally and casts without naming a choice; a refusal is stated from its record", async () => {
    api.answer = answer([vote({
      id: "vv_3", status: "closed", ballotsCast: 2, result: "for",
      tally: { forMinor: 700000, againstMinor: 100000, abstainMinor: 0, totalMinor: 1000000, thresholdPct: 50, quorumPct: 25, sourceRefs: [] },
    })]);
    api.refuseKey = "vote.refusal.not_open";
    mount();
    const card = await screen.findByTestId("vehicle-vote-vv_3");
    const m = (n: number) => formatMinorOrUnavailable(n, "USD");
    await waitFor(() => expect(within(card).getByTestId("vehicle-vote-tally").textContent).toBe(
      g3Text("vote.ui.partner.tally", { for: m(700000), against: m(100000), abstain: m(0), total: m(1000000), threshold: 50, quorum: 25 }),
    ));
    expect(within(card).queryByTestId("vehicle-vote-choice")).toBeNull();
    fireEvent.click(within(card).getByTestId("vehicle-vote-cast-action"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/partner/me/spv/spv_a/votes/vv_3/cast", body: {} }]));
    await waitFor(() => expect(within(card).getByTestId("vehicle-vote-refusal").textContent).toBe(g3Text("vote.refusal.not_open")));
  });

  it("a sponsor discretion vote asks for the choice, evidence and authority, and sends them", async () => {
    api.answer = answer([vote({ id: "vv_4", mode: "sponsor_discretion", status: "open" })]);
    mount();
    const card = await screen.findByTestId("vehicle-vote-vv_4");
    fireEvent.change(within(card).getByTestId("vehicle-vote-choice"), { target: { value: "against" } });
    fireEvent.change(within(card).getByTestId("vehicle-vote-evidence"), { target: { value: "Board minute 12" } });
    fireEvent.change(within(card).getByTestId("vehicle-vote-authority"), { target: { value: "Clause 9.2" } });
    fireEvent.change(within(card).getByTestId("vehicle-vote-reason"), { target: { value: "Dilutive" } });
    fireEvent.click(within(card).getByTestId("vehicle-vote-cast-action"));
    await waitFor(() => expect(api.posts).toEqual([{
      url: "/api/partner/me/spv/spv_a/votes/vv_4/cast",
      body: { choice: "against", evidenceRef: "Board minute 12", reason: "Dilutive", authorityRef: "Clause 9.2" },
    }]));
  });

  it("offers no open, materiality, cast or policy form to a reader without the write capability or the managing seat (C6)", async () => {
    api.capabilities = ["vehicle_vote_read"];
    api.answer = answer([vote({ id: "vv_1" }), vote({ id: "vv_2", mode: "company_proxy_pending", status: "open" }), vote({ id: "vv_3", mode: "lp_ballot", status: "closed", tally: { forMinor: 600000, againstMinor: 400000, abstainMinor: 0, totalMinor: 1000000, thresholdPct: 51, quorumPct: 50, sourceRefs: [] } })], false);
    mount();
    await screen.findByTestId("vehicle-vote-vv_1");
    expect(screen.queryByTestId("vehicle-vote-open-form")).toBeNull();
    expect(screen.queryByTestId("vehicle-vote-materiality-form")).toBeNull();
    expect(screen.queryByTestId("vehicle-vote-cast-form")).toBeNull();
    expect(screen.queryByTestId("vehicle-votes-pass-through-toggle")).toBeNull();
    expect(screen.getByTestId("vehicle-vote-tally")).toBeTruthy();
    cleanup();
    api.capabilities = ["vehicle_vote_read", "vehicle_vote", "vehicle_vote_policy"]; api.subRole = "associate";
    mount();
    await screen.findByTestId("vehicle-vote-vv_1");
    expect(screen.queryByTestId("vehicle-vote-open-form")).toBeNull();
    expect(screen.queryByTestId("vehicle-votes-pass-through-toggle")).toBeNull();
  });
});
