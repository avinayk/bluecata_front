/**
 * MSPV Wave 5 (release 26.86.0) · W5-B · the referral queue is mounted twice: where it has always
 * been (Consortium Applications) and, as a clone, on Pricing & Payments → Discount codes & referrals.
 * This file proves the two mounts read the same rows, show the same row content, send the same
 * decision request, and both show a refused decision. It also checks the cross-link line.
 *
 * EVIDENCE CLASS. Mocked-network jsdom DOM. Only `fetch` is faked, with real `Response` objects.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Call = { method: string; url: string; body: string | undefined };
const calls: Call[] = [];
let decision: (c: Call) => Response = () => json(200, { ok: true });

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const REFERRALS = [
  { id: "ref-1", partnerId: "p1", companyId: "c1", targetEmail: null, status: "pending", promotedAt: "2026-10-01T00:00:00Z", notes: "Met at demo day", partnerName: "Harbour Partners", companyName: "Nova Robotics" },
  { id: "ref-2", partnerId: "p2", companyId: null, targetEmail: "ceo@arbor.invalid", status: "pending", promotedAt: "2026-10-02T00:00:00Z", notes: null, partnerName: null, companyName: null, queueState: "enrolment_failed" },
];

const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
  const url = typeof input === "string" ? input : String((input as { url?: string })?.url ?? input);
  const c: Call = { method: String(init?.method ?? "GET").toUpperCase(), url, body: typeof init?.body === "string" ? init.body : undefined };
  calls.push(c);
  if (c.method === "GET" && url.startsWith("/api/admin/partner-referrals")) return json(200, { ok: true, referrals: REFERRALS });
  if (c.method === "POST" && url.startsWith("/api/admin/partner-referrals/")) return decision(c);
  if (c.method === "GET" && url.startsWith("/api/admin/consortium/applications")) return json(200, { rows: [], total: 0 });
  if (c.method === "GET") return json(200, { ok: true, rows: [], requests: [], total: 0 });
  return json(404, { error: "unexpected_route_in_fixture" });
});

import AdminConsortiumApplicationsPage from "../ConsortiumApplicationsPage";
import { ReferralQueueCard } from "@/components/admin/ReferralQueueCard";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function mount(node: JSX.Element) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>{node}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

/** The visible content of each referral row and the count badge, in order. */
async function snapshot(): Promise<{ badge: string; rows: string[] }> {
  await screen.findByTestId("row-referral-ref-1");
  const card = screen.getByTestId("card-capavate-referrals");
  const rows = within(card)
    .getAllByTestId(/^row-referral-/)
    .map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => td.textContent?.trim()).join(" | "));
  return { badge: screen.getByTestId("badge-referrals-count").textContent ?? "", rows };
}

beforeEach(() => {
  calls.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  decision = () => json(200, { ok: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("W5-B referral queue — both mounts", () => {
  it("show the same rows and the same badge", async () => {
    mount(<AdminConsortiumApplicationsPage />);
    const original = await snapshot();
    cleanup();
    mount(<ReferralQueueCard />);
    const clone = await snapshot();
    expect(clone).toEqual(original);
    expect(original.rows).toHaveLength(2);
    expect(original.badge).toBe("2 pending · 1 to retry");
  });

  it("send the same decision request for approve and reject", async () => {
    const decisionsFrom = async (node: JSX.Element) => {
      calls.length = 0;
      mount(node);
      await screen.findByTestId("row-referral-ref-1");
      fireEvent.click(screen.getByTestId("button-referral-approve-ref-1"));
      await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(1));
      await waitFor(() => expect(screen.getByTestId("button-referral-reject-ref-2").hasAttribute("disabled")).toBe(false));
      fireEvent.change(screen.getByTestId("input-referral-reason-ref-2"), { target: { value: "Duplicate company" } });
      fireEvent.click(screen.getByTestId("button-referral-reject-ref-2"));
      await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(2));
      const posts = calls.filter((c) => c.method === "POST").map((c) => ({ url: c.url, body: c.body }));
      cleanup();
      return posts;
    };
    const original = await decisionsFrom(<AdminConsortiumApplicationsPage />);
    const clone = await decisionsFrom(<ReferralQueueCard />);
    expect(clone).toEqual(original);
    expect(original).toEqual([
      { url: "/api/admin/partner-referrals/ref-1/approve", body: "{}" },
      { url: "/api/admin/partner-referrals/ref-2/reject", body: JSON.stringify({ reason: "Duplicate company" }) },
    ]);
  });

  it("both show a refused decision with the server's own sentence, and nothing changes", async () => {
    const refusal = "This referral was already decided by another administrator.";
    decision = () => json(409, { error: "REFERRAL_ALREADY_DECIDED", message: refusal });

    mount(<AdminConsortiumApplicationsPage />);
    await screen.findByTestId("row-referral-ref-1");
    fireEvent.click(screen.getByTestId("button-referral-approve-ref-1"));
    const banner = await screen.findByTestId("error-banner");
    expect(banner.textContent).toContain(refusal);
    expect(screen.getByTestId("row-referral-ref-1")).toBeTruthy();
    cleanup();

    mount(<ReferralQueueCard />);
    await screen.findByTestId("row-referral-ref-1");
    fireEvent.click(screen.getByTestId("button-referral-approve-ref-1"));
    const line = await screen.findByTestId("text-referral-action-error");
    expect(line.textContent).toBe(banner.textContent);
    expect(screen.getByTestId("row-referral-ref-1")).toBeTruthy();
    expect(screen.getByTestId("button-referral-approve-ref-1").hasAttribute("disabled")).toBe(false);
  });

  it("the Applications page links to the new home of discount codes and referral earnings", async () => {
    mount(<AdminConsortiumApplicationsPage />);
    const link = await screen.findByTestId("link-referrals-pricing");
    expect(link.textContent).toBe("Discount codes and referral earnings live in Pricing & Payments → Discount codes & referrals");
    expect(link.getAttribute("href")).toBe("/admin/fees?tab=discounts-referrals");
  });
});
