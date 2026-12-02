/**
 * LD2776 · Wave 0 — client half of LD-9 and LD-10a.
 *
 *   LD-9   `NetworkPostsPage` — an audience-filtered page can be EMPTY for this
 *          viewer while more rows remain; the empty state must still offer
 *          "Load more" when `nextCursor` is present, and must not when it is null.
 *   LD-10a `CollectiveDealRoomDetail` — the Activity tab renders the projected
 *          `{ id, eventType, occurredAt }` rows with a label and a real date
 *          (no "Invalid Date", no actor id), and the page mounts under the
 *          `/collective/companies/:companyId` route (App.tsx param rename).
 *
 * The REAL pages are mounted; only the network boundary (`apiRequest`) is stubbed.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { TooltipProvider } from "@/components/ui/tooltip";
import fs from "node:fs";
import path from "node:path";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));

import NetworkPostsPage from "../NetworkPostsPage";
import CollectiveCompanyDetail from "../CollectiveCompanyDetail";
import { NetworkPostsCard } from "@/components/collective/widgets/NetworkPostsCard";

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
function mount(node: React.ReactNode, at = "/", routePath = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const { hook } = memoryLocation({ path: at, static: true });
  return render(
    <QueryClientProvider client={qc}>
      <Router hook={hook}>
        <TooltipProvider>
          <Route path={routePath}>{node}</Route>
        </TooltipProvider>
      </Router>
    </QueryClientProvider>,
  );
}

beforeEach(() => { apiRequestMock.mockReset(); });
afterEach(() => { cleanup(); });

describe("LD-9 — NetworkPostsPage empty state under audience filtering", () => {
  it("offers Load more when the page is empty for this viewer but a cursor remains, and pages with it", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.includes("cursor=")) {
        return jsonResponse({ posts: [{ id: "p2", authorName: "Private Investor", body: "second page", createdAt: "2026-01-02T00:00:00.000Z", sectorTags: [], likeCount: 0, commentCount: 0 }], nextCursor: null });
      }
      return jsonResponse({ posts: [], nextCursor: "eyJjcmVhdGVkQXQiOiIyMDI2LTAxLTAxVDAwOjAwOjAwLjAwMFoiLCJpZCI6InAxIn0" });
    });
    mount(<NetworkPostsPage />);
    const empty = await screen.findByTestId("page-posts-empty");
    expect(empty.textContent).toContain("No posts visible to you yet.");
    expect(empty.textContent).not.toContain("No network posts yet");
    const more = await screen.findByTestId("page-posts-more");
    fireEvent.click(more);
    await waitFor(() => expect(screen.getByTestId("page-posts-list")).toBeTruthy());
    expect(screen.getByText("second page")).toBeTruthy();
    const calls = apiRequestMock.mock.calls.map((c) => String(c[1]));
    expect(calls.some((u) => u.includes("cursor=eyJjcmVhdGVkQXQi"))).toBe(true);
  });
  it("the dashboard widget's filtered-empty state keeps a way forward (View all posts) only when a cursor remains", async () => {
    apiRequestMock.mockResolvedValue(jsonResponse({ posts: [], nextCursor: "abc" }));
    mount(<NetworkPostsCard />);
    const empty = await screen.findByTestId("widget-posts-empty");
    expect(empty.textContent).toContain("No posts visible to you yet.");
    expect(screen.getByTestId("widget-posts-viewall")).toBeTruthy();
    cleanup();
    apiRequestMock.mockResolvedValue(jsonResponse({ posts: [], nextCursor: null }));
    mount(<NetworkPostsCard />);
    await screen.findByTestId("widget-posts-empty");
    expect(screen.queryByTestId("widget-posts-viewall")).toBeNull();
  });
  it("does not offer Load more when the feed is truly exhausted", async () => {
    apiRequestMock.mockResolvedValue(jsonResponse({ posts: [], nextCursor: null }));
    mount(<NetworkPostsPage />);
    await screen.findByTestId("page-posts-empty");
    expect(screen.queryByTestId("page-posts-more")).toBeNull();
  });
});

describe("LD-10a — company detail activity rows and route param", () => {
  const detail = {
    profile: { companyName: "Sandbox Co", tagline: "t", stage: "seed", sector: "fintech", composite: null, dscFeedback: null },
    mnaReadiness: {},
    capTableSummary: { totalRaised: null, roundsCount: 0, lastRaiseDate: null, currency: "USD" },
    transactionPrepChannel: null,
    recentActivity: [
      { id: "act_0", eventType: "round.created", occurredAt: "2026-03-04T10:00:00.000Z" },
      { id: "act_1", eventType: "round.closed", occurredAt: "2026-05-06T10:00:00.000Z" },
    ],
  };
  it("mounts under /collective/companies/:companyId and requests that id", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.startsWith("/api/collective/companies/co_ld2776")) return jsonResponse(detail);
      return { ok: false, status: 404, json: async () => ({ error: "not_found" }), text: async () => "" } as unknown as Response;
    });
    mount(<CollectiveCompanyDetail />, "/collective/companies/co_ld2776", "/collective/companies/:companyId");
    await screen.findByText("Sandbox Co");
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]) === "/api/collective/companies/co_ld2776")).toBe(true);
  });
  it("renders a labelled row with a real date and no actor id", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) =>
      url.startsWith("/api/collective/companies/") ? jsonResponse(detail)
        : ({ ok: false, status: 404, json: async () => ({ error: "x" }), text: async () => "" } as unknown as Response));
    mount(<CollectiveCompanyDetail />, "/collective/companies/co_ld2776", "/collective/companies/:companyId");
    await screen.findByText("Sandbox Co");
    fireEvent.mouseDown(screen.getByTestId("tab-activity"));
    fireEvent.click(screen.getByTestId("tab-activity"));
    const row = await screen.findByTestId("row-activity-act_0");
    expect(row.textContent).toContain("Round opened");
    expect(row.textContent).not.toContain("Invalid Date");
    expect(row.textContent).not.toMatch(/\bu_/);
    const row1 = screen.getByTestId("row-activity-act_1");
    expect(row1.textContent).toContain("Round closed");
  });
  it("App.tsx routes /collective/companies/:companyId (the page reads `companyId`)", () => {
    const app = fs.readFileSync(path.resolve(__dirname, "../../../App.tsx"), "utf8");
    expect(app).toContain('<Route path="/collective/companies/:companyId">');
    expect(app).not.toContain('<Route path="/collective/companies/:id">');
  });
});
