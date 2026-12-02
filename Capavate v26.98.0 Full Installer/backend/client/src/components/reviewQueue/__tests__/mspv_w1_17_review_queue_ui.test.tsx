/**
 * MSPV Wave 1 · W1-17 · the review queue screens: the shared list closes a
 * partner-owned item with a reason and shows a platform-owned item without a
 * close form; the investor notice is neutral (never "failed", no screening
 * detail) and renders nothing with no open items; the investor review page
 * links to the renewal place and asks the server to check the renewal, and
 * both keep ?entityId= on every read, write and link. Every
 * guidance key the screens ask for exists in W1-17.json.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  writes: [] as { method: string; url: string; body: unknown }[],
  guidanceKeys: [] as string[],
  reviewState: null as unknown,
  search: "spvId=spv_1",
  reads: [] as string[],
}));

const PARTNER_ITEM = {
  id: "rqi_partner",
  ownerParty: "partner",
  dueAt: "2027-01-10T00:00:00.000Z",
  spvId: "spv_1",
  spvName: "Fund One",
  investorId: "usr_inv",
  investorEntityId: null,
  kind: "requirement_expiring",
  status: "open",
  resolutionReason: null,
  resolvedBy: null,
  resolvedAt: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  requirement: { kind: "accreditation_declared", key: "acc", action: "subscribe" },
  reminders: [{ offsetDays: 30, channel: "notice", sentAt: "2026-12-11T00:00:00.000Z" }],
};
const PLATFORM_ITEM = { ...PARTNER_ITEM, id: "rqi_platform", ownerParty: "platform", kind: "screening_match", requirement: null, dueAt: null, reminders: [] };

const GUIDANCE: Record<string, string> = {
  "review.queue.intro": "Queue intro.",
  "review.queue.closed": "Closed text.",
  "review.queue.platform_owned": "Platform owned text.",
  "review.queue.reminder_queued": "Reminder {days} on {date}.",
  "review.queue.reason_instruction": "Reason instruction.",
  "review.requirement_expiring.what": "Expiring text.",
  "review.screening_match.what": "Match text.",
  "review.in_progress.neutral": "Check in progress text.",
  "review.investor.renew.accreditation_declared": "Renew accreditation text.",
  "review.investor.review_link": "Review link text.",
  "review.investor.page_intro": "Page intro text.",
  "review.investor.renewed": "Renewed text.",
  "review.label.resolve": "Resolve",
  "review.investor.label.renewed_button": "I have renewed it",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    state.guidanceKeys.push(...keys);
    const records: Record<string, unknown> = {};
    for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) };
  }
  if (url.startsWith("/api/partner/me/review-queue")) return { ok: true, items: [PARTNER_ITEM, PLATFORM_ITEM] };
  if (url.startsWith("/api/investor/me/requirements/review-state")) {
    state.reads.push(url);
    return state.reviewState;
  }
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  class ApiError extends Error {
    constructor(public status: number, message: string, public code: string | null, public payload: unknown) {
      super(message);
    }
  }
  const queryClient = new QC({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } } });
  return {
    ApiError,
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET") return { json: async () => read(url) };
      state.writes.push({ method, url, body });
      return { json: async () => ({ ok: true }) };
    },
  };
});
vi.mock("wouter", () => ({
  useSearch: () => state.search,
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => (
    <header>
      <h1>{title}</h1>
      <p data-testid="text-page-description">{description}</p>
    </header>
  ),
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));

import { queryClient } from "@/lib/queryClient";
import { ReviewQueueList } from "../ReviewQueueList";
import ReviewStateNotice from "../ReviewStateNotice";
import InvestorRequirementReview from "@/pages/investor/RequirementReview";

function mount(node: React.ReactNode) {
  return render(<QueryClientProvider client={queryClient as unknown as QueryClient}>{node}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
  state.guidanceKeys = [];
  state.reviewState = null;
  state.search = "spvId=spv_1";
  state.reads = [];
});

it("closes a partner-owned item with a reason and shows a platform-owned item without a close form", async () => {
  mount(<ReviewQueueList listUrl="/api/partner/me/review-queue" resolveBase="/api/partner/me/review-queue" canResolve={(i) => i.ownerParty === "partner"} testIdPrefix="pq" />);
  await waitFor(() => expect(screen.getByTestId("pq-item-rqi_partner")).toBeTruthy());
  expect(screen.getByTestId("pq-item-rqi_partner-vehicle").textContent).toBe("Fund One");
  await waitFor(() => expect(screen.getByTestId("pq-item-rqi_platform-platform-owned").textContent).toBe("Platform owned text."));
  expect(screen.queryByTestId("pq-item-rqi_platform-resolve")).toBeNull();
  expect(screen.getByTestId("pq-item-rqi_partner-reminder").textContent).toContain("Reminder 30 on");
  const resolveBtn = screen.getByTestId("pq-item-rqi_partner-resolve") as HTMLButtonElement;
  expect(resolveBtn.disabled).toBe(true);
  fireEvent.change(screen.getByTestId("pq-item-rqi_partner-reason"), { target: { value: "Investor renewed by email" } });
  fireEvent.click(resolveBtn);
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({ method: "POST", url: "/api/partner/me/review-queue/rqi_partner/resolve", body: { status: "resolved", reason: "Investor renewed by email" } });
});

it("the investor notice is neutral and renders nothing without open items", async () => {
  state.reviewState = { ok: true, checkInProgress: true, items: [{ id: "rqi_x", state: "check_in_progress", spvId: "spv_1", dueAt: null, requirementKind: null }, { id: "rqi_y", state: "renewal_due", spvId: "spv_1", dueAt: "2027-01-10T00:00:00.000Z", requirementKind: "accreditation_declared" }] };
  mount(<ReviewStateNotice spvId="spv_1" />);
  await waitFor(() => expect(screen.getByTestId("review-state-check-in-progress").textContent).toBe("Check in progress text."));
  expect(screen.getByTestId("review-state-renewal-accreditation_declared").textContent).toBe("Renew accreditation text.");
  expect(screen.getByTestId("link-review-state-review").getAttribute("href")).toBe("/investor/requirements/review?spvId=spv_1");
  const text = screen.getByTestId("review-state-notice").textContent ?? "";
  expect(text).not.toMatch(/fail|match|screening|sanction/i);
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.reviewState = { ok: true, checkInProgress: false, items: [] };
  const { container } = mount(<ReviewStateNotice spvId="spv_1" />);
  await waitFor(() => expect(state.guidanceKeys.length).toBeGreaterThan(0));
  expect(container.querySelector("[data-testid=review-state-notice]")).toBeNull();
});

it("the review page links to the renewal place and asks the server to check the renewal", async () => {
  state.reviewState = { ok: true, checkInProgress: false, items: [{ id: "rqi_y", state: "renewal_due", spvId: "spv_1", dueAt: null, requirementKind: "relationship_eligibility" }] };
  mount(<InvestorRequirementReview />);
  await waitFor(() => expect(screen.getByTestId("card-requirement-review-rqi_y")).toBeTruthy());
  expect(screen.getByTestId("card-requirement-review-rqi_y-renew-link").getAttribute("href")).toBe("/investor/attestations?spvId=spv_1");
  expect(state.guidanceKeys).toContain("review.investor.renew.relationship_eligibility");
  fireEvent.click(screen.getByTestId("card-requirement-review-rqi_y-reaffirm"));
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({ method: "POST", url: "/api/investor/me/requirements/reaffirm", body: { itemId: "rqi_y" } });
});

it("keeps ?entityId= on the notice read and link, and on the review page read, write and renewal link", async () => {
  state.search = "spvId=spv_1&entityId=ent_1";
  state.reviewState = { ok: true, checkInProgress: false, items: [{ id: "rqi_e", state: "renewal_due", spvId: "spv_1", dueAt: null, requirementKind: "accreditation_declared" }] };
  mount(<ReviewStateNotice spvId="spv_1" />);
  await waitFor(() => expect(screen.getByTestId("link-review-state-review").getAttribute("href")).toBe("/investor/requirements/review?spvId=spv_1&entityId=ent_1"));
  expect(state.reads).toContain("/api/investor/me/requirements/review-state?spvId=spv_1&entityId=ent_1");
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  mount(<InvestorRequirementReview />);
  await waitFor(() => expect(screen.getByTestId("card-requirement-review-rqi_e")).toBeTruthy());
  expect(screen.getByTestId("card-requirement-review-rqi_e-renew-link").getAttribute("href")).toBe("/investor/accreditation?entityId=ent_1");
  await waitFor(() => expect(screen.getByTestId("card-requirement-review-rqi_e-reaffirm").textContent).toBe("I have renewed it"));
  fireEvent.click(screen.getByTestId("card-requirement-review-rqi_e-reaffirm"));
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0]).toEqual({ method: "POST", url: "/api/investor/me/requirements/reaffirm?entityId=ent_1", body: { itemId: "rqi_e" } });
});

it("every key the screens request exists in W1-17.json", () => {
  const file = JSON.parse(readFileSync(resolve(__dirname, "../../../../../scripts/guidance/seed_inputs/wave1/items/W1-17.json"), "utf8")) as { key: string }[];
  const keys = new Set(file.map((r) => r.key));
  const sources = ["ReviewQueueList.tsx", "ReviewStateNotice.tsx", "../../pages/investor/RequirementReview.tsx", "../../pages/admin/ReviewQueue.tsx", "../../pages/partner/ReviewQueue.tsx"].map((f) => readFileSync(resolve(__dirname, "..", f), "utf8"));
  const used = new Set(sources.flatMap((s) => Array.from(s.matchAll(/"(review\.[a-z_.]+[a-z_])"/g), (m) => m[1])));
  for (const kind of ["screening_match", "verification_inconclusive", "requirement_expiring", "requirement_expired"]) used.add(`review.${kind}.what`);
  for (const kind of ["accreditation_declared", "relationship_eligibility", "other"]) used.add(`review.investor.renew.${kind}`);
  for (const status of ["open", "resolved", "dismissed"]) used.add(`review.label.status.${status}`);
  expect([...used].filter((k) => !keys.has(k))).toEqual([]);
  expect(used.size).toBeGreaterThan(40);
});
