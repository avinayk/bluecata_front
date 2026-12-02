/**
 * Partner Integration API hub · Wave 2 · Group C · the harness of the founder surface tests.
 *
 * The production components and pages are mounted as they are; the only fake is `fetch`, at the HTTP
 * boundary. Each test sets what the sponsorship read answers (`server.sponsorship`), which guidance records
 * are approved (`server.records`) and, for a page, what its other reads answer (`server.other`).
 */
import type { ReactNode } from "react";
import { vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getQueryFn } from "@/lib/queryClient";

export const COMPANY = "co_w2c_founder";
export const PARTNER = "Maple Founders Network";
/** An end instant well ahead of any run of this file, and the date the pages print for it (UTC). */
export const ENDS_AT = "2031-05-01T03:30:00.000Z";
export const ENDS_ON = "1 May 2031";
export const STARTS_AT = "2030-05-01T03:30:00.000Z";

export const END_DATE_TITLE = `Membership included by ${PARTNER}`;
export const END_DATE_BODY = `Your Capavate membership is included by ${PARTNER} until ${ENDS_ON}. You can renew it directly with Capavate from that date.`;
export const HELD_TITLE = "Your included membership is being set up";
export const HELD_BODY = `Your included membership from ${PARTNER} is being set up. Capavate is checking one detail before it starts. Nothing is needed from you.`;

export type Answer = { status: number; body: unknown; text?: string } | "pending" | "network";

export function json(status: number, body: unknown): Answer {
  return { status, body };
}

/** The 200 answer of GET /api/companies/:id/sponsorship-notice for a state. */
export function notice(state: string, over: Record<string, unknown> = {}): Answer {
  return json(200, { ok: true, partnerName: PARTNER, state, startsAt: state === "held" ? null : STARTS_AT, endsAt: state === "held" ? null : ENDS_AT, ...over });
}
export const NOT_FOUND = json(404, { ok: false, error: "NOT_FOUND" });
export const UNAVAILABLE = json(503, { ok: false, error: "PARTNER_API_UNAVAILABLE" });
/** An answer whose body is this text as it is, for a body that is not JSON. */
export function raw(status: number, text: string): Answer {
  return { status, body: null, text };
}

export const ENDED_TITLE = `Membership included by ${PARTNER} has ended`;
export const ENDED_BODY = `The Capavate membership included by ${PARTNER} ended on ${ENDS_ON}. You can buy a membership directly with Capavate.`;

export const UNAVAILABLE_TITLE = "Your membership could not be checked";
export const UNAVAILABLE_BODY = "Capavate could not read whether a partner includes your membership just now. Nothing has changed. Reload the page in a moment; if this keeps happening, contact support.";
/**
 * Every answer of the sponsorship read that is neither a notice nor the 404 of a company without a
 * sponsorship: a refusal, a server failure, a failed request, and a 200 body that is not a notice.
 */
export const NO_ANSWER: ReadonlyArray<[string, Answer]> = [
  ["503", UNAVAILABLE],
  ["401", json(401, { ok: false, error: "UNAUTHENTICATED" })],
  ["403", json(403, { ok: false, error: "FORBIDDEN" })],
  ["500", json(500, {})],
  ["a failed request", "network"],
  ["200 with an empty object", json(200, {})],
  ["200 with null", json(200, null)],
  ["200 that is not ok", json(200, { ok: false, error: "NOT_FOUND" })],
  ["200 without a partner name", json(200, { ok: true, state: "ended", startsAt: STARTS_AT, endsAt: ENDS_AT })],
  ["200 with a state that is none of the four", json(200, { ok: true, partnerName: PARTNER, state: "pending_acceptance", startsAt: null, endsAt: null })],
  ["200 active without an end instant", json(200, { ok: true, partnerName: PARTNER, state: "active", startsAt: STARTS_AT, endsAt: null })],
  ["200 active with an end instant that is not a date", json(200, { ok: true, partnerName: PARTNER, state: "active", startsAt: STARTS_AT, endsAt: "soon" })],
  ["200 with a body that is not JSON", raw(200, "<html>Bad gateway</html>")],
];

export interface Server {
  sponsorship: Answer;
  /** Approved guidance records by key; a key that is absent is answered as missing. */
  records: Record<string, { title: string | null; body: string }>;
  /** A page's other reads: the first entry whose key is part of the address answers. */
  other: Array<[string, (url: string, init?: RequestInit) => Answer]>;
  /** Every request made, as "METHOD address". */
  calls: string[];
}

export const server: Server = { sponsorship: NOT_FOUND, records: {}, other: [], calls: [] };

export function resetServer(): void {
  server.sponsorship = NOT_FOUND;
  server.records = {};
  server.other = [];
  server.calls = [];
}

function respond(a: Answer): Promise<Response> {
  if (a === "pending") return new Promise<Response>(() => {});
  if (a === "network") return Promise.reject(new TypeError("Failed to fetch"));
  return Promise.resolve(new Response(a.text ?? JSON.stringify(a.body), { status: a.status, headers: { "Content-Type": "application/json" } }));
}

function guidance(url: string): Answer {
  const keys = (new URL(url, "http://x").searchParams.get("keys") ?? "").split(",").filter(Boolean);
  const records: Record<string, unknown> = {};
  for (const k of keys) {
    const r = server.records[k];
    if (r) records[k] = { ...r, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
  }
  return json(200, { ok: true, records, missing: keys.filter((k) => !server.records[k]) });
}

export function installFetch(): void {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    server.calls.push(`${init?.method ?? "GET"} ${url}`);
    if (url.includes("/sponsorship-notice")) return respond(server.sponsorship);
    if (url.includes("/api/guidance")) return respond(guidance(url));
    for (const [part, fn] of server.other) if (url.includes(part)) return respond(fn(url, init));
    return respond(json(200, {}));
  }));
}

export function sponsorshipReads(): string[] {
  return server.calls.filter((c) => c.includes("/sponsorship-notice"));
}

export function mount(node: ReactNode) {
  /* The application's own default read (client/src/lib/queryClient.ts), so a page's reads without a function of their own go through `fetch` too. */
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>{node}</TooltipProvider>
    </QueryClientProvider>,
  );
}

/** Lets every answered request and the renders it causes settle. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
}
