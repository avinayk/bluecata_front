/**
 * Wave 6 · CAP-25 · CollapseUnavailableRuns keeps the first unavailable sentence of a run visible and hides the
 * later repeats (display none, data-guidance-repeat), without unmounting anything or changing any text; an
 * interactive element or role=alert ends a run; a record arriving later shows its paragraph again. Then each of
 * the four containers with every guidance record missing.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({ search: "spvId=spv_ca" }));

function read(url: string): unknown {
  if (url.startsWith("/api/guidance")) {
    const keys = (new URL(url, "http://fixture").searchParams.get("keys") ?? "").split(",");
    return { ok: true, records: {}, missing: keys };
  }
  if (url.startsWith("/api/investor/me/bank-details")) return { bankDetails: [], pendingForInvestors: [], keyState: "present", pendingExpiryDays: 30 };
  if (url === "/api/investor/me/votes") return { ok: true, votes: [] };
  if (url.startsWith("/api/investor/me/attestations/required")) {
    return { ok: true, residencyState: "declared", residencyCountry: "US", vehicleCountry: "US", dualRegime: false, sets: [
      { jurisdictionCode: "US", reasons: ["residency"], available: true, items: [{
        typeKey: "us_501a_self_certification", version: 1, title: "US self-certification", body: "I certify the US text.", bodySha256: "a".repeat(64),
        categories: [{ key: "us_net_worth", label: "Net worth category." }], offeringBasis: "506b", evidenceRequired: false, conditional: false,
        applies: true, state: "not_signed", record: null,
      }] },
    ] };
  }
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async (original) => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  const { QueryClient: QC } = await import("@tanstack/react-query");
  const queryClient = new QC({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } } });
  return { ...actual, queryClient, apiRequest: async (_method: string, url: string) => ({ ok: true, status: 200, json: async () => read(url) }) };
});
vi.mock("wouter", () => ({
  useSearch: () => state.search,
  useLocation: () => ["/", () => undefined],
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => "co_notice" }));

import { queryClient } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import CollapseUnavailableRuns from "../CollapseUnavailableRuns";
import { MembershipNoticeCard, type MembershipNoticeView } from "@/components/founder/MembershipNoticeBanner";
import Banking from "@/pages/investor/Banking";
import InvestorAttestations from "@/pages/investor/Attestations";
import LpBallot from "@/pages/investor/LpBallot";

const U = GUIDANCE_UNAVAILABLE_TEXT;
const hidden = (el: Element) => (el as HTMLElement).style.display === "none" && el.hasAttribute("data-guidance-repeat");
const shown = (el: Element) => (el as HTMLElement).style.display !== "none" && !el.hasAttribute("data-guidance-repeat");

afterEach(() => { cleanup(); (queryClient as unknown as QueryClient).clear(); });

describe("CollapseUnavailableRuns", () => {
  it("keeps the first of three unavailable paragraphs and hides the other two, text unchanged", () => {
    render(<div><CollapseUnavailableRuns /><p data-testid="a">{U}</p><p data-testid="b">{U}</p><p data-testid="c">{U}</p></div>);
    expect(shown(screen.getByTestId("a"))).toBe(true);
    expect(hidden(screen.getByTestId("b"))).toBe(true);
    expect(hidden(screen.getByTestId("c"))).toBe(true);
    for (const id of ["a", "b", "c"]) expect(screen.getByTestId(id).textContent).toBe(U);
  });
  it("an interactive element or role=alert between them ends the run", () => {
    render(<div>
      <CollapseUnavailableRuns />
      <p data-testid="a">{U}</p><button type="button" data-testid="btn">{U}</button><p data-testid="b">{U}</p>
      <div role="alert" data-testid="alert">{U}</div><p data-testid="c">{U}</p>
      <div data-testid="has-link"><a href="/x">{U}</a></div><p data-testid="d">{U}</p>
    </div>);
    for (const id of ["a", "btn", "b", "alert", "c", "has-link", "d"]) expect(shown(screen.getByTestId(id))).toBe(true);
  });
  it("a paragraph that is not the unavailable sentence ends the run", () => {
    render(<div><CollapseUnavailableRuns /><p data-testid="a">{U}</p><p data-testid="x">Real text</p><p data-testid="b">{U}</p><p data-testid="c">{U}</p></div>);
    expect(shown(screen.getByTestId("a"))).toBe(true);
    expect(shown(screen.getByTestId("b"))).toBe(true);
    expect(hidden(screen.getByTestId("c"))).toBe(true);
  });
  it("a record arriving through a re-render clears the mark", async () => {
    const View = ({ second }: { second: string }) => <div><CollapseUnavailableRuns /><p data-testid="a">{U}</p><p data-testid="b">{second}</p><p data-testid="c">{U}</p></div>;
    const r = render(<View second={U} />);
    expect(hidden(screen.getByTestId("b"))).toBe(true);
    expect(hidden(screen.getByTestId("c"))).toBe(true);
    r.rerender(<View second="The approved sentence." />);
    await waitFor(() => expect(shown(screen.getByTestId("b"))).toBe(true));
    expect(shown(screen.getByTestId("c"))).toBe(true);
    expect(screen.getByTestId("b").textContent).toBe("The approved sentence.");
  });
  it("a text change seen only by the observer recomputes the runs", async () => {
    render(<div><CollapseUnavailableRuns /><p data-testid="a">{U}</p><p data-testid="b">{U}</p></div>);
    expect(hidden(screen.getByTestId("b"))).toBe(true);
    screen.getByTestId("a").textContent = "Arrived later.";
    await waitFor(() => expect(shown(screen.getByTestId("b"))).toBe(true));
  });
});

const mountWith = (node: React.ReactNode) => render(<QueryClientProvider client={queryClient as unknown as QueryClient}>{node}</QueryClientProvider>);
/** The element children after the marker in each container that carries one. */
const runs = () => Array.from(document.querySelectorAll("[data-guidance-collapse]")).map((m) => {
  const out: Element[] = [];
  for (let el = m.nextElementSibling; el; el = el.nextElementSibling) out.push(el);
  return out;
});
function expectOneVisibleSentencePerRun(children: Element[]) {
  let prevUnavailable = false;
  for (const el of children) {
    const unavailable = (el.textContent ?? "").trim() === U && !el.matches("a, button, input, select, textarea, label") && !el.querySelector("a, button, input, select, textarea, label");
    if (unavailable && prevUnavailable) expect(hidden(el)).toBe(true);
    else expect(shown(el)).toBe(true);
    prevUnavailable = unavailable;
  }
}

describe("the four containers with every guidance record missing", () => {
  it("membership notice: the title shows the sentence once, the body and new-period repeats are hidden, the controls keep their names", async () => {
    const notice: MembershipNoticeView = { companyId: "co_notice", state: "ending", periodEnd: "2026-12-31", daysLeft: 20, threshold: 30, thresholds: [30, 7],
      services: [], renewPath: "/founder/billing", dismissible: true };
    mountWith(<MembershipNoticeCard notice={notice} onDismiss={() => undefined} />);
    const title = await screen.findByTestId("membership-notice-title");
    expect(title.textContent).toBe(U);
    expect(shown(title)).toBe(true);
    expect(hidden(screen.getByTestId("membership-notice-body"))).toBe(true);
    expect(hidden(screen.getByTestId("membership-notice-new-period"))).toBe(true);
    expect(screen.getByTestId("membership-notice-body").textContent).toBe(U);
    expect(screen.getByTestId("link-membership-renew").textContent).toBe("Renew now");
    expect(screen.getByTestId("button-membership-notice-dismiss").textContent).toBe("Hide until tomorrow");
    expect(shown(screen.getByTestId("link-membership-renew"))).toBe(true);
  });
  it("investor banking: the three help paragraphs show the sentence once", async () => {
    mountWith(<Banking />);
    await waitFor(() => expect(screen.getAllByText(U).length).toBeGreaterThanOrEqual(3));
    const [children] = runs();
    expect(children.slice(0, 3).map((el) => el.textContent)).toEqual([U, U, U]);
    expect(shown(children[0])).toBe(true);
    expect(hidden(children[1])).toBe(true);
    expect(hidden(children[2])).toBe(true);
    expectOneVisibleSentencePerRun(children);
  });
  it("investor attestations: the why and example paragraphs show the sentence once", async () => {
    mountWith(<InvestorAttestations />);
    const why = await screen.findByTestId("text-attestation-why-us_501a_self_certification");
    await waitFor(() => expect(why.textContent).toBe(U));
    expect(shown(why)).toBe(true);
    expect(hidden(screen.getByTestId("text-attestation-example-us_501a_self_certification"))).toBe(true);
    for (const children of runs()) expectOneVisibleSentencePerRun(children);
  });
  it("investor votes: the what and electorate paragraphs show the sentence once", async () => {
    mountWith(<LpBallot />);
    const what = await screen.findByTestId("investor-votes-what");
    await waitFor(() => expect(what.textContent).toBe(U));
    expect(shown(what)).toBe(true);
    const next = what.nextElementSibling!;
    expect(next.textContent).toBe(U);
    expect(hidden(next)).toBe(true);
  });
});
