/**
 * Partner Integration API hub · Wave 3 · Group B · the harness of the founder access tests.
 *
 * The production hook, components and pages are mounted as they are; the only fake is `fetch`, at the HTTP
 * boundary. Each test sets what the access profile read answers (`server.access`), which guidance records are
 * approved (`server.records`), what the session read answers (`server.session`) and, for a page, what its other
 * reads answer (`server.other`).
 */
import type { ReactNode } from "react";
import { vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";

export const COMPANY = "co_w3b_founder";
export const COMPANY_NAME = "Harbour Robotics";
export const PARTNER = "Maple Founders Network";

export type Answer = { status: number; body: unknown } | "pending" | "network";

export function json(status: number, body: unknown): Answer {
  return { status, body };
}

/** The 200 answer of GET /api/companies/:id/access-profile (W3_INTERFACES section 2). */
export function profile(over: Record<string, unknown> = {}): Answer {
  return json(200, {
    ok: true, baseProfile: "network", effectiveProfile: "network", source: "partner_plan", overrideSource: null,
    partnerName: PARTNER, version: 3,
    actions: [{ kind: "subscribe", href: "/founder/subscribe" }, { kind: "partner", partnerName: PARTNER }],
    ...over,
  });
}
export const NETWORK = profile();
export const NETWORK_NO_PARTNER = profile({ source: "admin", partnerName: null, actions: [{ kind: "subscribe", href: "/founder/subscribe" }] });
export const FULL = profile({ baseProfile: "full", effectiveProfile: "full" });
export const FULL_BY_DIRECT_MEMBERSHIP = profile({ effectiveProfile: "full", overrideSource: "canonical_paid" });
export const LEGACY = profile({ baseProfile: "full", effectiveProfile: "full", source: "legacy", partnerName: null, version: null, actions: [] });
export const NOT_A_MEMBER = json(404, { ok: false, error: "NOT_FOUND" });
export const UNAVAILABLE = json(503, { ok: false, error: "ACCESS_PROFILE_UNAVAILABLE", message: "The company's access profile could not be read. Nothing was changed. Try again shortly." });

export interface Server {
  access: Answer;
  /** Approved guidance records by key; a key that is absent is answered as missing. */
  records: Record<string, { title: string | null; body: string }>;
  /** GET /api/auth/me. */
  session: Answer;
  /** A page's other reads: the first entry whose key is part of the address answers. */
  other: Array<[string, (url: string, init?: RequestInit) => Answer]>;
  /** Every request made, as "METHOD address". */
  calls: string[];
}

export function sessionOf(activeCompanyId: string | null): Answer {
  return json(200, {
    userId: "u_w3b_founder", isAuthed: true, isAdmin: false, identity: { name: "Founder Person" },
    founder: { activeCompanyId, companies: activeCompanyId ? [{ companyId: activeCompanyId, companyName: COMPANY_NAME }] : [] },
    investor: { state: "NONE", invitedRounds: [], capTablePositions: [] },
    collective: { status: "none", role: null, expiresAt: null },
  });
}

export const server: Server = { access: NOT_A_MEMBER, records: {}, session: sessionOf(COMPANY), other: [], calls: [] };

export function resetServer(): void {
  server.access = NOT_A_MEMBER;
  server.records = {};
  server.session = sessionOf(COMPANY);
  server.other = [];
  server.calls = [];
}

function respond(a: Answer): Promise<Response> {
  if (a === "pending") return new Promise<Response>(() => {});
  if (a === "network") return Promise.reject(new TypeError("Failed to fetch"));
  return Promise.resolve(new Response(JSON.stringify(a.body), { status: a.status, headers: { "Content-Type": "application/json" } }));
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
    if (url.includes("/access-profile")) return respond(server.access);
    if (url.includes("/api/guidance")) return respond(guidance(url));
    for (const [part, fn] of server.other) if (url.includes(part)) return respond(fn(url, init));
    if (url.includes("/api/auth/me")) return respond(server.session);
    if (url.includes("/api/founder/active-company")) {
      return respond(json(200, { ok: true, activeCompanyId: COMPANY, company: { id: COMPANY, companyName: COMPANY_NAME, defaultCurrency: "USD", kpi: { activeRoundsCount: 0 } } }));
    }
    return respond(json(200, {}));
  }));
}

export function accessReads(): string[] {
  return server.calls.filter((c) => c.includes("/access-profile"));
}
/** Every request that is not a read. A read-only page must make none. */
export function writes(): string[] {
  return server.calls.filter((c) => !c.startsWith("GET "));
}

export function mount(node: ReactNode) {
  /* The application's own default read (client/src/lib/queryClient.ts), so a page's reads without a function of their own go through `fetch` too. */
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>{node}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

/** Lets every answered request and the renders it causes settle. */
export async function settle(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i += 1) await new Promise((r) => setTimeout(r, 0));
}
