/**
 * Release 26.97.0 · the client's page says when the firm has an engagement with the company, and links to it.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing is
 * asked of a live server. The text read is answered 503, so the page shows the bundled words.
 *
 *   • with an engagement for the company: one line with the status as a plain word, and the link after it
 *   • with none, while the list loads and when the list fails: no line, and the rest of the page as before
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerClientDetail from "../PartnerClientDetail";

/* ── What is set by hand ───────────────────────────────────────────────────── */

/* Ids of the stored length: a company is `co_` and 36 characters, an engagement `mfeng_` and 36. */
const COMPANY = "co_4d6f8b02-3c5e-4a7b-9d1f-2e4a6c8b0d3f";
const OTHER_COMPANY = "co_5e7a9c13-4d6f-4b8c-8e2a-3f5b7d9c1e4a";
const ENGAGEMENT = "mfeng_7a9c1e35-6f8b-4d0c-a2e4-5b7d9f1c3e6a";

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "ac_consortium_partner_7e4a12b8c0d6",
      tier: "builder",
      subRole: "managing_partner",
      identity: { userId: "u_r97_client", email: "person@example.com", name: "Northside Partners" },
    },
  }),
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useRoute: () => [true, { id: COMPANY }],
    useLocation: () => ["/collective/partner", vi.fn()],
    useSearch: () => "",
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: ReactNode }) =>
      react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});

/* ── The transport ─────────────────────────────────────────────────────────── */

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
type Reply = () => Response | Promise<Response>;
const LIST = "/api/partner/me/mfcrm/engagements";
let engagements: Reply = () => json(200, { engagements: [] });
let guidanceUrls: string[] = [];

const engagementOf = (companyId: string, status: string, id = ENGAGEMENT) => ({
  id, companyId, companyName: "Acme Robotics", mode: "B", status,
  authorityArtifactRef: null, authorityExpiresAt: null, trialExpiresAt: null, chapterId: null, matterId: null,
  createdAt: "2026-08-01T00:00:00.000Z",
});

beforeEach(() => {
  engagements = () => json(200, { engagements: [] });
  guidanceUrls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    const address = u.split("?")[0];
    if (address === "/api/guidance") { guidanceUrls.push(u); return json(503, { ok: false }); }
    if (address === LIST) return engagements();
    if (address === `/api/partner/me/clients/${COMPANY}`) {
      return json(200, { ok: true, companyId: COMPANY, attribution: { attributionSource: "referral" }, snapshot: { sector: "Fintech", stage: "seed" } });
    }
    if (address === `/api/partner/me/client-crm/${COMPANY}`) {
      return json(200, { ok: true, companyId: COMPANY, stage: "engaged", leadUserId: null, activity: [], stagesAvailable: true });
    }
    if (address === `/api/partner/me/crm-client-scope/by-company/${COMPANY}`) return json(200, { ok: true, companyId: COMPANY, scopes: [], availableContacts: [] });
    if (address === "/api/partner/me/team") return json(200, { members: [] });
    return json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><PartnerClientDetail /></QueryClientProvider>);
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
const paragraphs = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
const lineKeysAsked = () =>
  guidanceUrls.flatMap((u) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",")).filter((k) => k.includes("client.engagement_"));

/** The parts of the page that were there before this release, as they are drawn once the client has loaded. */
async function restOfPageAsBefore() {
  expect((await screen.findByTestId("client-overview")).textContent).toContain("Fintech");
  expect(screen.getByTestId("client-id").textContent).toBe(COMPANY);
  expect(screen.getByTestId("client-crm-stage")).toBeTruthy();
  expect(screen.getByTestId("client-crm-lead")).toBeTruthy();
  expect(screen.getByTestId("client-captable")).toBeTruthy();
  expect(screen.getByTestId("client-spvs")).toBeTruthy();
}

describe("r97 the engagement line on a client's page", () => {
  it("with an active engagement for the company the line reads as written and its link follows; with none, while the list loads and when the list fails there is no line, and the rest of the page is as before", async () => {
    engagements = () => json(200, { engagements: [engagementOf(OTHER_COMPANY, "ACTIVE", "mfeng_8b0d2f46-7a9c-4e1d-b3f5-6c8e0a2d4f7b"), engagementOf(COMPANY, "ACTIVE")] });
    draw();
    const line = await screen.findByTestId("client-engagement-line");
    expect(paragraphs("client-engagement-line")).toEqual([
      "Managed Founders",
      "This company has an engagement on your Managed Founders page. Status: Active.",
    ]);
    /* The line comes directly after the company's id; the link is the next element after the line. */
    expect(screen.getByTestId("client-id").nextElementSibling).toBe(line);
    const link = screen.getByTestId("client-engagement-link");
    expect(line.nextElementSibling?.contains(link)).toBe(true);
    expect(link.textContent).toBe("Open the engagement");
    expect(link.getAttribute("href")).toBe(`/collective/partner/managed-founders/${ENGAGEMENT}`);
    await restOfPageAsBefore();
    await settled();
    expect(Array.from(new Set(lineKeysAsked())).sort()).toEqual(["partner.workspace.client.engagement_line", "partner.workspace.client.engagement_link"]);

    /* None for this company. */
    cleanup();
    guidanceUrls = [];
    engagements = () => json(200, { engagements: [engagementOf(OTHER_COMPANY, "ACTIVE")] });
    draw();
    await restOfPageAsBefore();
    await settled();
    expect(screen.queryByTestId("client-engagement-line")).toBeNull();
    expect(screen.queryByTestId("client-engagement-link")).toBeNull();
    expect(lineKeysAsked()).toEqual([]);
    expect(screen.getByTestId("client-id").nextElementSibling?.getAttribute("data-testid")).not.toBe("client-engagement-line");

    /* The list has not answered. */
    cleanup();
    engagements = () => new Promise<Response>(() => undefined);
    draw();
    await restOfPageAsBefore();
    await settled();
    expect(screen.queryByTestId("client-engagement-line")).toBeNull();
    expect(screen.queryByTestId("client-engagement-link")).toBeNull();
    expect(lineKeysAsked()).toEqual([]);

    /* The list fails. */
    cleanup();
    engagements = () => json(500, { error: "READ_FAILED" });
    draw();
    await restOfPageAsBefore();
    await settled();
    expect(screen.queryByTestId("client-engagement-line")).toBeNull();
    expect(screen.queryByTestId("client-engagement-link")).toBeNull();
    expect(lineKeysAsked()).toEqual([]);
    expect(document.body.textContent).not.toContain("Managed Founders page");
  });

  it("an ended engagement reads Status: Ended, a lapsed one Status: Lapsed, a handed-over one Status: Handed over; the drawn line never holds the placeholder", async () => {
    const words: Array<[string, string]> = [
      ["TERMINATED", "Ended"],
      ["LAPSED", "Lapsed"],
      ["HANDED_OVER", "Handed over"],
      ["ACTIVE", "Active"],
    ];
    for (const [status, word] of words) {
      cleanup();
      engagements = () => json(200, { engagements: [engagementOf(COMPANY, status)] });
      draw();
      const line = await screen.findByTestId("client-engagement-line");
      expect(paragraphs("client-engagement-line")[1]).toBe(`This company has an engagement on your Managed Founders page. Status: ${word}.`);
      expect(line.textContent).not.toContain("{status}");
      expect(line.textContent).not.toContain(status);
      expect(screen.getByTestId("client-engagement-link").getAttribute("href")).toBe(`/collective/partner/managed-founders/${ENGAGEMENT}`);
    }
  });
});
