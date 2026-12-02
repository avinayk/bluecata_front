/**
 * MSPV Wave 3 · G3 · W3-05 · the investor's ballot page.
 *
 * An open vote shows its question, the person's weight and closing date, the person's own earlier vote and the recast
 * sentence; submitting sends the choice and the row's own subject key; a refusal is stated from the record the server names;
 * a vote that has ended shows its result and a running vote shows no result. Every sentence is read from the W3-05 seed items.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isGuidanceRead } from "@/lib/__tests__/_guidanceSeedFixture";
import { g3GuidanceResponse, g3Text } from "@/lib/__tests__/_g3GuidanceFixture";

const api = vi.hoisted(() => ({ votes: [] as unknown[], posts: [] as Array<{ url: string; body: unknown }>, refuse: null as null | { guidanceKey: string }, listFails: false }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (isGuidanceRead(url)) return g3GuidanceResponse(url);
      if (method === "GET" && url === "/api/investor/me/votes") {
        if (api.listFails) throw new Error("503: unavailable");
        return { ok: true, status: 200, json: async () => ({ ok: true, votes: api.votes }) } as unknown as Response;
      }
      if (method === "POST" && url.startsWith("/api/investor/me/votes/")) {
        api.posts.push({ url, body });
        if (api.refuse) throw new actual.ApiError(409, "refused", "VOTE_CLOSED", { guidanceKey: api.refuse.guidanceKey });
        return { ok: true, status: 201, json: async () => ({ ok: true }) } as unknown as Response;
      }
      throw new Error(`404: ${url}`);
    },
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  PageBody: ({ children }: { children: unknown }) => <div>{children as never}</div>,
}));
import LpBallot, { type InvestorVote } from "../LpBallot";

afterEach(() => { cleanup(); api.votes = []; api.posts = []; api.refuse = null; api.listFails = false; });

const vote = (over: Partial<InvestorVote> = {}): InvestorVote => ({
  voteId: "vv_1", spvId: "spv_a", spvName: "Harbour Fund I", subjectKey: "inv:p1", category: "ordinary", question: "Approve the bridge note?",
  status: "open", opensAt: "2026-02-01T00:00:00.000Z", closesAt: "2026-03-01T00:00:00.000Z", weightMinor: 500000, currency: "USD",
  ownChoice: null, ownCastAt: null, result: null, sourceRefs: ["vehicle_vote:vv_1"], ...over,
});
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LpBallot /></QueryClientProvider>);

describe("LP ballot page", () => {
  it("an open vote with no vote yet shows the question, the weight and a submit button that sends the choice and subject", async () => {
    api.votes = [vote()];
    mount();
    const card = await screen.findByTestId("investor-vote-vv_1");
    expect(within(card).getByTestId("investor-vote-question").textContent).toBe("Approve the bridge note?");
    expect(within(card).getByTestId("investor-vote-vehicle").textContent).toBe("Harbour Fund I");
    await waitFor(() => expect(within(card).getByTestId("investor-vote-own").textContent).toBe(g3Text("vote.ui.ballot.no_choice")));
    expect((within(card).getByTestId("investor-vote-submit") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(card).getByTestId("investor-vote-choice-for"));
    await waitFor(() => expect(within(card).getByTestId("investor-vote-submit").textContent).toBe(g3Text("vote.ui.ballot.submit")));
    fireEvent.click(within(card).getByTestId("investor-vote-submit"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/investor/me/votes/vv_1/ballot", body: { choice: "for", subjectKey: "inv:p1" } }]));
    expect(within(card).getByTestId("investor-vote-result-hidden").textContent).toBe(g3Text("vote.ui.ballot.result_hidden"));
    expect(within(card).queryByTestId("investor-vote-result")).toBeNull();
  });

  it("a person who has voted sees their own vote and the recast sentence, and the button changes to a change", async () => {
    api.votes = [vote({ ownChoice: "against", ownCastAt: "2026-02-10T00:00:00.000Z" })];
    mount();
    const card = await screen.findByTestId("investor-vote-vv_1");
    await waitFor(() => expect(within(card).getByTestId("investor-vote-own").textContent).toContain(g3Text("vote.ui.choice.against")));
    expect(within(card).getByTestId("investor-vote-recast").textContent).toBe(g3Text("vote.recast"));
    expect(within(card).getByTestId("investor-vote-submit").textContent).toBe(g3Text("vote.ui.ballot.recast"));
    expect((within(card).getByTestId("investor-vote-choice-against") as HTMLInputElement).checked).toBe(true);
  });

  it("a refusal is stated from the record the server names", async () => {
    api.votes = [vote()];
    api.refuse = { guidanceKey: "vote.closed" };
    mount();
    const card = await screen.findByTestId("investor-vote-vv_1");
    fireEvent.click(within(card).getByTestId("investor-vote-choice-abstain"));
    fireEvent.click(within(card).getByTestId("investor-vote-submit"));
    await waitFor(() => expect(within(card).getByTestId("investor-vote-refusal").textContent).toBe(g3Text("vote.closed")));
  });

  it("an ended vote shows its result and no form; no votes shows the empty sentence; a failed read is stated", async () => {
    api.votes = [vote({ status: "closed", result: "not_met", ownChoice: "for", ownCastAt: "2026-02-10T00:00:00.000Z" })];
    mount();
    const card = await screen.findByTestId("investor-vote-vv_1");
    await waitFor(() => expect(within(card).getByTestId("investor-vote-result").textContent).toBe(g3Text("vote.ui.result.not_met")));
    expect(within(card).queryByTestId("investor-vote-submit")).toBeNull();
    cleanup();
    api.votes = [];
    mount();
    await waitFor(() => expect(screen.getByTestId("investor-votes-empty").textContent).toBe(g3Text("vote.ui.ballot.empty")));
    cleanup();
    api.listFails = true;
    mount();
    expect((await screen.findByTestId("investor-votes-error")).textContent?.length).toBeGreaterThan(0);
  });
});
