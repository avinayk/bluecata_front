/**
 * MSPV Wave 3 · G3 · W3-05 and W3-06 · the founder's consent request card and vehicle disclosure control.
 *
 * The card lists requests with the outcome for each vehicle by name, raises a request with the question, the category and a
 * closing time, withdraws an open one, and states a refusal from its record. The disclosure control shows the wording the
 * founder agrees to, the current permission per vehicle, and gives or withdraws permission without sending any wording version.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isGuidanceRead } from "@/lib/__tests__/_guidanceSeedFixture";
import { g3GuidanceResponse, g3Text, g3Title } from "@/lib/__tests__/_g3GuidanceFixture";

const api = vi.hoisted(() => ({
  requests: [] as unknown[], vehicles: [] as unknown[], posts: [] as Array<{ url: string; body: unknown }>, refuseKey: null as string | null,
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as unknown as Response;
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (isGuidanceRead(url)) return g3GuidanceResponse(url);
      if (method === "GET" && url === "/api/founder/companies/co_1/consent-requests") return json({ ok: true, requests: api.requests });
      if (method === "GET" && url === "/api/founder/companies/co_1/vehicle-disclosure") return json({ ok: true, vehicles: api.vehicles });
      if (method === "POST") {
        api.posts.push({ url, body });
        if (api.refuseKey) throw new actual.ApiError(400, "refused", "CONSENT_REQUEST_QUESTION_INVALID", { guidanceKey: api.refuseKey });
        return json({ ok: true });
      }
      throw new Error(`404: ${url}`);
    },
  };
});
import { ConsentRequestCard } from "../ConsentRequestCard";
import { VehicleDisclosureControl } from "../VehicleDisclosureControl";

afterEach(() => { cleanup(); api.requests = []; api.vehicles = []; api.posts = []; api.refuseKey = null; });
const wrap = (node: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);

describe("founder consent request card", () => {
  it("lists a request with the outcome per vehicle by name and the result once voting has ended, and withdraws an open one", async () => {
    api.vehicles = [{ spvId: "spv_a", spvName: "Harbour Fund I", permission: null }, { spvId: "spv_b", spvName: "Quay Fund II", permission: null }];
    api.requests = [{
      request: { id: "cr_1", companyId: "co_1", roundId: null, category: "special", question: "Amend the articles?", closesAt: "2026-03-01T00:00:00.000Z", status: "open" },
      lines: [
        { spvId: "spv_a", mode: "lp_ballot", outcome: "vote_created", voteId: "vv_1", voteStatus: "closed", result: "for" },
        { spvId: "spv_b", mode: "lp_ballot", outcome: "thresholds_missing", voteId: null },
      ],
    }];
    wrap(<ConsentRequestCard companyId="co_1" />);
    const line = await screen.findByTestId("consent-request-line-spv_a");
    await waitFor(() => expect(line.textContent).toContain(g3Text("consent_request.ui.line", { vehicle: "Harbour Fund I", outcome: g3Text("consent_request.ui.outcome.vote_created") })));
    expect(within(line).getByTestId("consent-request-line-result").textContent).toBe(g3Text("vote.ui.result.for"));
    await waitFor(() => expect(screen.getByTestId("consent-request-line-spv_b").textContent).toContain(
      g3Text("consent_request.ui.line", { vehicle: "Quay Fund II", outcome: g3Text("consent_request.ui.outcome.thresholds_missing") }),
    ));
    // fix round 1 (review C5): the founder sees how each vehicle votes, from the vote.mode record's title
    expect(screen.getByTestId("consent-request-line-mode-spv_b").textContent).toBe(g3Text("vote.ui.founder.mode", { mode: g3Title("vote.mode.lp_ballot") }));
    expect(screen.getByTestId("consent-request-what").textContent).toBe(g3Text("consent_request.what"));
    fireEvent.click(screen.getByTestId("consent-request-withdraw"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/founder/companies/co_1/consent-requests/cr_1/withdraw", body: {} }]));
  });

  it("raises a request with the question, category, round and a closing time, and states a refusal from its record", async () => {
    api.vehicles = [{ spvId: "spv_a", spvName: "Harbour Fund I", permission: null }];
    wrap(<ConsentRequestCard companyId="co_1" roundId="rd_1" />);
    await screen.findByTestId("consent-request-form");
    fireEvent.change(screen.getByTestId("consent-request-question"), { target: { value: "Approve the new option pool?" } });
    fireEvent.change(screen.getByTestId("consent-request-category"), { target: { value: "special" } });
    fireEvent.change(screen.getByTestId("consent-request-closes"), { target: { value: "2030-01-15" } });
    fireEvent.click(screen.getByTestId("consent-request-raise"));
    await waitFor(() => expect(api.posts.length).toBe(1));
    expect(api.posts[0]!.url).toBe("/api/founder/companies/co_1/consent-requests");
    expect(api.posts[0]!.body).toMatchObject({ question: "Approve the new option pool?", category: "special", roundId: "rd_1" });
    expect(new Date(String((api.posts[0]!.body as { closesAt: string }).closesAt)).getFullYear()).toBe(2030);
    cleanup();
    api.posts = []; api.refuseKey = "consent_request.refusal.window_invalid";
    wrap(<ConsentRequestCard companyId="co_1" />);
    await screen.findByTestId("consent-request-form");
    fireEvent.click(screen.getByTestId("consent-request-raise"));
    await waitFor(() => expect(screen.getByTestId("consent-request-refusal").textContent).toBe(g3Text("consent_request.refusal.window_invalid")));
  });

  it("with no vehicle holding the company, says so and offers no form", async () => {
    wrap(<ConsentRequestCard companyId="co_1" />);
    await waitFor(() => expect(screen.getByTestId("consent-request-no-vehicles").textContent).toBe(g3Text("consent_request.ui.no_vehicles")));
    expect(screen.queryByTestId("consent-request-form")).toBeNull();
  });
});

describe("founder vehicle disclosure control", () => {
  it("shows the wording and the current permission, grants at either level and withdraws, never sending a wording version", async () => {
    api.vehicles = [
      { spvId: "spv_a", spvName: "Harbour Fund I", permission: { status: "active", scope: "names_only" } },
      { spvId: "spv_b", spvName: "Quay Fund II", permission: null },
    ];
    wrap(<VehicleDisclosureControl companyId="co_1" />);
    const a = await screen.findByTestId("vehicle-disclosure-spv_a");
    await waitFor(() => expect(screen.getByTestId("vehicle-disclosure-wording").textContent).toBe(g3Text("holding.look_through.founder_wording")));
    await waitFor(() => expect(within(a).getByTestId("vehicle-disclosure-status").textContent).toBe(
      g3Text("holding.look_through.ui.founder_status", { status: g3Text("holding.look_through.ui.status.active"), scope: `, ${g3Text("holding.look_through.ui.scope.names_only")}` }),
    ));
    await waitFor(() => expect(screen.getByTestId("vehicle-disclosure-spv_b").textContent).toContain(g3Text("holding.look_through.ui.status.none")));
    expect(within(screen.getByTestId("vehicle-disclosure-spv_b")).queryByTestId("vehicle-disclosure-revoke")).toBeNull();
    fireEvent.click(within(a).getByTestId("vehicle-disclosure-grant-marks"));
    await waitFor(() => expect(api.posts.length).toBe(1));
    fireEvent.click(within(a).getByTestId("vehicle-disclosure-revoke"));
    await waitFor(() => expect(api.posts.length).toBe(2));
    expect(api.posts).toEqual([
      { url: "/api/founder/companies/co_1/vehicle-disclosure", body: { spvId: "spv_a", status: "active", scope: "names_and_marks" } },
      { url: "/api/founder/companies/co_1/vehicle-disclosure", body: { spvId: "spv_a", status: "revoked", scope: "names_only" } },
    ]);
  });

  it("states a refusal from its record", async () => {
    api.vehicles = [{ spvId: "spv_a", spvName: "Harbour Fund I", permission: null }];
    api.refuseKey = "holding.look_through.refusal.no_holding";
    wrap(<VehicleDisclosureControl companyId="co_1" />);
    fireEvent.click(await screen.findByTestId("vehicle-disclosure-grant-names"));
    await waitFor(() => expect(screen.getByTestId("vehicle-disclosure-refusal").textContent).toBe(g3Text("holding.look_through.refusal.no_holding")));
  });
});
