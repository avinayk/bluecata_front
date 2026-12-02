/**
 * Release 26.98.0 · the words of the founder's card for a request from a Consortium Partner.
 *
 * The founder's dashboard is drawn whole, since the card is one of its parts. Every request goes through the
 * real `apiRequest`, with `fetch` answering; nothing is asked of a live server.
 *
 *   1. a request to Mode A shows its line and the line on the signed letter, held or not supplied
 *   2. a request to Mode B shows its line and no line on a letter
 *   3. the reference of the letter is never drawn
 *   4. the generated copy shows when the read fails
 *   5. the end date of the letter still follows the line, when one is stored
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import Dashboard from "../Dashboard";
import { RoleProvider } from "@/lib/role";
import { queryClient } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

/* Ids of the stored length: a company is `co_` and 36 characters, a request `mfho_` and 36. */
const COMPANY_ID = "co_6f8b0d24-5e7a-4c9d-b1f3-4a6c8e0b2d5f";
const TO_A = "mfho_3b5d7f91-2a4c-4e6b-8d0f-1c3e5a7b9d2f";
const TO_A_NO_LETTER = "mfho_5d7f9b13-4c6e-4a8d-8f2b-3e5a7c9d1f4b";
const TO_B = "mfho_4c6e8a02-3b5d-4f7c-9e1a-2d4f6b8c0e3a";
/* The name a partner gave the letter. It is a reference for the partner's own records and is never shown. */
const LETTER_NAME = "Engagement letter, Acme Robotics, 3 March 2026";
const LETTER_ENDS = "2027-03-03T12:00:00.000Z";

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY_ID,
  useActiveCompany: () => ({
    isLoading: false,
    data: { activeCompanyId: COMPANY_ID, company: { id: COMPANY_ID, companyName: "Acme Robotics", billing: { plan: "founder_pro" } } },
  }),
}));

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/founder/dashboard", () => {}],
    Link: ({ children }: { children?: unknown }) => <span>{children as never}</span>,
  };
});

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });

const P = "founder.partner_request.";
/* The four lines of this release, in the words of the wave file. */
const WORDS = {
  move_to_mode_a: "Move to Mode A: the partner acts for your company",
  move_to_mode_b: "Move to Mode B: the partner advises; you act",
  letter_held: "Signed letter: held by your partner",
  letter_not_supplied: "Signed letter: not supplied",
} as const;
type Line = keyof typeof WORDS;
const LINES = Object.keys(WORDS) as Line[];
const copyBody = (line: Line) => FOUNDER_WAVE_H_SEED[P + line].body;
const recordBody = (line: Line) => `Record body of ${line};`;

const request = (id: string, over: Record<string, unknown> = {}) => ({
  id, partnerId: "ac_consortium_partner_3b7e91c20d4f", partnerName: "Northside Partners", direction: "B_TO_A",
  initiatedAt: "2026-09-02T12:00:00.000Z", authorityArtifactRef: LETTER_NAME, authorityExpiresAt: null,
  ...over,
});
const THREE = [
  request(TO_A),
  request(TO_A_NO_LETTER, { authorityArtifactRef: null }),
  request(TO_B, { direction: "A_TO_B", authorityArtifactRef: null }),
];

let guidanceMode: "unavailable" | "approved" = "unavailable";
let guidanceUrls: string[] = [];
let handovers: unknown[] = [];

beforeEach(() => {
  toastMock.mockReset();
  queryClient.clear();
  guidanceMode = "unavailable";
  guidanceUrls = [];
  handovers = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    const address = u.split("?")[0];
    if (address === "/api/guidance") {
      guidanceUrls.push(u);
      const keys = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").filter((k) => k.startsWith(P));
      if (guidanceMode === "unavailable" || keys.length === 0) return respond({ status: 503, body: { ok: false } });
      const records: Record<string, unknown> = {};
      for (const k of keys) {
        records[k] = { title: `Record title of ${k.slice(P.length)};`, body: `Record body of ${k.slice(P.length)};`, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      }
      return respond(ok({ ok: true, records, missing: [] }));
    }
    if (address === "/api/founder/mf/handovers") return respond(ok({ companyId: COMPANY_ID, handovers }));
    if (u.includes("/api/auth/me")) return respond(ok({ id: "u_founder", displayName: "Founder", role: "founder" }));
    if (u.includes("/api/founder/profile/completion")) return respond(ok({ percent: 50, missing: [] }));
    if (u.includes("/api/founder/dataroom/engagement")) return respond(ok({ topDocs: [], investors: [] }));
    if (u.includes("attribution")) return respond(ok({ attributedPartner: null }));
    return respond(ok([]));
  }));
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

function renderDashboard() {
  return render(
    <QueryClientProvider client={queryClient}>
      <RoleProvider>
        <TooltipProvider>
          <Dashboard />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
const card = () => screen.findByTestId("founder-handovers-card");
const row = (id: string) => screen.getByTestId(`founder-handover-${id}`);
const letterLine = (id: string) => screen.queryByTestId(`founder-handover-authority-${id}`);
/* The words of a row before the small print that follows them (the day it was asked and by whom). */
const rowWords = (id: string) => (row(id).textContent ?? "").split(" · requested ")[0];
const requestKeysAsked = () =>
  Array.from(new Set(guidanceUrls.flatMap((u) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",")).filter((k) => k.startsWith(P)))).sort();
/* Words the card showed before this release. */
const EARLIER = ["Authority reference", "on file with your partner", "under a delegated authority", "Move to Mode A —", "Move to Mode B —"];

describe("r98 the wording of the founder's card for a partner's request", () => {
  it("1. a request to Mode A shows its line and the line that says the partner holds a signed letter, or the line that says none was supplied when no letter was named", async () => {
    guidanceMode = "approved";
    handovers = THREE;
    renderDashboard();
    await card();
    await waitFor(() => expect(rowWords(TO_A)).toBe(recordBody("move_to_mode_a")));
    expect(letterLine(TO_A)?.textContent).toBe(recordBody("letter_held"));
    expect(rowWords(TO_A_NO_LETTER)).toBe(recordBody("move_to_mode_a"));
    expect(letterLine(TO_A_NO_LETTER)?.textContent).toBe(recordBody("letter_not_supplied"));
    /* The letter line is inside its row, after the small print, as before. */
    expect(row(TO_A).contains(letterLine(TO_A))).toBe(true);
    expect(row(TO_A).textContent).toContain(" · requested ");
    expect(row(TO_A).textContent).toContain("by Northside Partners");
    /* The four lines are asked for with the card's other lines, for the founder audience. */
    await settled();
    for (const line of LINES) expect(requestKeysAsked(), line).toContain(P + line);
    for (const u of guidanceUrls.filter((g) => g.includes(P))) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("founder");
    const el = await card();
    for (const words of EARLIER) expect(el.textContent, words).not.toContain(words);
  });

  it("2. a request to Mode B shows its line and no line on a letter", async () => {
    guidanceMode = "approved";
    handovers = THREE;
    renderDashboard();
    await card();
    await waitFor(() => expect(rowWords(TO_B)).toBe(recordBody("move_to_mode_b")));
    expect(letterLine(TO_B)).toBeNull();
    expect(row(TO_B).textContent).not.toContain(recordBody("letter_held"));
    expect(row(TO_B).textContent).not.toContain(recordBody("letter_not_supplied"));
    /* The same request with a letter named and an end date stored still shows no line on a letter. */
    cleanup();
    queryClient.clear();
    handovers = [request(TO_B, { direction: "A_TO_B", authorityArtifactRef: LETTER_NAME, authorityExpiresAt: LETTER_ENDS })];
    renderDashboard();
    await card();
    await waitFor(() => expect(rowWords(TO_B)).toBe(recordBody("move_to_mode_b")));
    expect(letterLine(TO_B)).toBeNull();
    expect(row(TO_B).textContent).not.toContain("valid until");
  });

  it("3. the reference of the letter itself is never drawn, in words or in an attribute, from a record or from the copy", async () => {
    for (const mode of ["approved", "unavailable"] as const) {
      cleanup();
      queryClient.clear();
      guidanceMode = mode;
      handovers = [request(TO_A, { authorityExpiresAt: LETTER_ENDS }), request(TO_B, { direction: "A_TO_B", authorityArtifactRef: LETTER_NAME })];
      renderDashboard();
      const el = await card();
      await waitFor(() => expect(letterLine(TO_A)?.textContent ?? "").toContain(mode === "approved" ? recordBody("letter_held") : WORDS.letter_held));
      await settled();
      expect(el.textContent, mode).not.toContain(LETTER_NAME);
      expect(el.outerHTML, mode).not.toContain(LETTER_NAME);
      expect(el.outerHTML, mode).not.toContain("Engagement letter");
    }
  });

  it("4. when the read fails the card shows the generated copy, and the copy holds the words of the four lines", async () => {
    handovers = THREE;
    renderDashboard();
    const el = await card();
    await settled();
    expect(rowWords(TO_A)).toBe(WORDS.move_to_mode_a);
    expect(letterLine(TO_A)?.textContent).toBe(WORDS.letter_held);
    expect(rowWords(TO_A_NO_LETTER)).toBe(WORDS.move_to_mode_a);
    expect(letterLine(TO_A_NO_LETTER)?.textContent).toBe(WORDS.letter_not_supplied);
    expect(rowWords(TO_B)).toBe(WORDS.move_to_mode_b);
    expect(letterLine(TO_B)).toBeNull();
    for (const line of LINES) expect(copyBody(line), line).toBe(WORDS[line]);
    for (const words of EARLIER) expect(el.textContent, words).not.toContain(words);
    /* The lines were asked for, and the answer was a failure: what shows is not an approved record. */
    for (const line of LINES) expect(requestKeysAsked(), line).toContain(P + line);
  });

  it("5. a request to Mode A with an end date stored shows the date after the line on the letter, held or not supplied; without an end date neither shows it", async () => {
    const date = new Date(LETTER_ENDS).toLocaleDateString();
    for (const mode of ["approved", "unavailable"] as const) {
      cleanup();
      queryClient.clear();
      guidanceMode = mode;
      const held = mode === "approved" ? recordBody("letter_held") : WORDS.letter_held;
      const notSupplied = mode === "approved" ? recordBody("letter_not_supplied") : WORDS.letter_not_supplied;
      handovers = [request(TO_A, { authorityExpiresAt: LETTER_ENDS }), request(TO_A_NO_LETTER, { authorityArtifactRef: null, authorityExpiresAt: LETTER_ENDS })];
      renderDashboard();
      await card();
      await waitFor(() => expect(letterLine(TO_A)?.textContent, mode).toBe(`${held} · valid until ${date}`));
      expect(letterLine(TO_A_NO_LETTER)?.textContent, mode).toBe(`${notSupplied} · valid until ${date}`);

      cleanup();
      queryClient.clear();
      handovers = [request(TO_A), request(TO_A_NO_LETTER, { authorityArtifactRef: null })];
      renderDashboard();
      await card();
      await waitFor(() => expect(letterLine(TO_A)?.textContent, mode).toBe(held));
      expect(letterLine(TO_A_NO_LETTER)?.textContent, mode).toBe(notSupplied);
      expect((await card()).textContent, mode).not.toContain("valid until");
    }
  });
});
