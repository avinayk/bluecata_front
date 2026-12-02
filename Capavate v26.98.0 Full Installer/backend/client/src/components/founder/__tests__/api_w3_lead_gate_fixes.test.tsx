/**
 * Partner Integration API hub · Wave 3 · lead fold after the post-build reviews (review B-MF-01 and B-MF-02).
 *
 *   B-MF-01  A page addressed by a round id asks about the round's own company, not the session's active
 *            company. A founder who owns two companies may open one company's round while the other is active:
 *            the mode must follow the round, in both directions.
 *   B-MF-02  A membership bought on this device forgets every cached access-profile answer, so a network
 *            company that has just paid sees its locks open without a reload.
 *
 * The production components and hook are mounted; only `fetch` is faked (the Group B harness).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { RequireAccessProfile, RequireRoundAccessProfile } from "@/components/founder/RequireAccessProfile";
import { accessProfileQueryKey, invalidateAccessProfiles } from "@/lib/accessProfile";
import { COMPANY, FULL, NETWORK, installFetch, json, mount, resetServer, server, sessionOf, settle, type Answer } from "@/pages/founder/__tests__/api_w3_b_harness";

const OTHER = "co_w3_lead_other";
const ROUND_OF_OTHER = "rnd_w3_lead_other";
const ROUND_OF_ACTIVE = "rnd_w3_lead_active";

/** The access answer per company: the harness answers one company for every address; here the address decides. */
function accessByCompany(answers: Record<string, Answer>): void {
  const harnessFetch = globalThis.fetch;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const m = /\/api\/companies\/([^/]+)\/access-profile/.exec(url);
    if (m) {
      server.calls.push(`${init?.method ?? "GET"} ${url}`);
      const a = answers[decodeURIComponent(m[1])] ?? json(404, { ok: false, error: "NOT_FOUND" });
      if (a === "pending" || a === "network") throw new Error("not used here");
      return new Response(JSON.stringify(a.body), { status: a.status, headers: { "Content-Type": "application/json" } });
    }
    return harnessFetch(input, init);
  }));
  server.other.push([`/api/rounds/${ROUND_OF_OTHER}`, () => json(200, { id: ROUND_OF_OTHER, companyId: OTHER, name: "Other company's round" })]);
  server.other.push([`/api/rounds/${ROUND_OF_ACTIVE}`, () => json(200, { id: ROUND_OF_ACTIVE, companyId: COMPANY, name: "Active company's round" })]);
}

function gateAt(path: string, Gate: typeof RequireAccessProfile) {
  const { hook } = memoryLocation({ path, static: true });
  return mount(
    <Router hook={hook}>
      <Route path="/founder/rounds/:id">
        {() => <Gate network={<div data-testid="network-branch" />}><div data-testid="children-branch" /></Gate>}
      </Route>
    </Router>,
  );
}

beforeEach(() => { resetServer(); installFetch(); server.session = sessionOf(COMPANY); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("B-MF-01: the round page asks about the round's company", () => {
  it("active company full, the round belongs to a network company: the network branch renders", async () => {
    accessByCompany({ [COMPANY]: FULL, [OTHER]: NETWORK });
    gateAt(`/founder/rounds/${ROUND_OF_OTHER}`, RequireRoundAccessProfile);
    await settle();
    expect(screen.getByTestId("network-branch")).toBeTruthy();
    expect(screen.queryByTestId("children-branch")).toBeNull();
    /* the company asked about is the round's, and the active company's profile is not read at all */
    const reads = server.calls.filter((c) => c.includes("/access-profile"));
    expect(reads).toEqual([`GET /api/companies/${OTHER}/access-profile`]);
  });

  it("active company network, the round belongs to a full company: the children render", async () => {
    accessByCompany({ [COMPANY]: NETWORK, [OTHER]: FULL });
    gateAt(`/founder/rounds/${ROUND_OF_OTHER}`, RequireRoundAccessProfile);
    await settle();
    expect(screen.getByTestId("children-branch")).toBeTruthy();
    expect(screen.queryByTestId("network-branch")).toBeNull();
    expect(server.calls.filter((c) => c.includes("/access-profile"))).toEqual([`GET /api/companies/${OTHER}/access-profile`]);
  });

  it("the round belongs to the active company: the same answer as the session gate", async () => {
    accessByCompany({ [COMPANY]: NETWORK, [OTHER]: FULL });
    gateAt(`/founder/rounds/${ROUND_OF_ACTIVE}`, RequireRoundAccessProfile);
    await settle();
    expect(screen.getByTestId("network-branch")).toBeTruthy();
  });

  it("a round that cannot be read leaves the page to show its own state: the children render, no profile is read", async () => {
    accessByCompany({ [COMPANY]: NETWORK, [OTHER]: NETWORK });
    server.other.unshift(["/api/rounds/rnd_unknown", () => json(404, { message: "Not found" })]);
    gateAt("/founder/rounds/rnd_unknown", RequireRoundAccessProfile);
    await settle();
    expect(screen.getByTestId("children-branch")).toBeTruthy();
    expect(server.calls.filter((c) => c.includes("/access-profile"))).toEqual([]);
  });

  it("the session gate, for comparison, still asks about the active company", async () => {
    accessByCompany({ [COMPANY]: NETWORK, [OTHER]: FULL });
    gateAt(`/founder/rounds/${ROUND_OF_OTHER}`, RequireAccessProfile);
    await settle();
    expect(server.calls.filter((c) => c.includes("/access-profile"))).toEqual([`GET /api/companies/${COMPANY}/access-profile`]);
  });
});

describe("B-MF-02: a membership bought on this device forgets the cached access answers", () => {
  it("a cached network answer is marked stale and the next read brings the full answer", async () => {
    const answers: unknown[] = [
      { ok: true, baseProfile: "network", effectiveProfile: "network", source: "partner_plan", overrideSource: null, partnerName: "P", version: 1, actions: [] },
      { ok: true, baseProfile: "network", effectiveProfile: "full", source: "partner_plan", overrideSource: "canonical_paid", partnerName: "P", version: 1, actions: [] },
    ];
    let reads = 0;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000, queryFn: async () => answers[reads++] } } });
    const unrelated = new QueryObserver(qc, { queryKey: ["/api/companies", COMPANY, "profile"], queryFn: async () => ({ ok: true }) });
    const unsubUnrelated = unrelated.subscribe(() => {});
    const observer = new QueryObserver(qc, { queryKey: accessProfileQueryKey(COMPANY) });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() => expect((observer.getCurrentResult().data as any)?.effectiveProfile).toBe("network"));
    expect(reads).toBe(1);

    await invalidateAccessProfiles(qc);
    await vi.waitFor(() => expect((observer.getCurrentResult().data as any)?.effectiveProfile).toBe("full"));
    expect(reads).toBe(2);
    /* only the access-profile answers are forgotten; a company's other reads under the same prefix are not */
    expect(qc.getQueryState(["/api/companies", COMPANY, "profile"])?.isInvalidated).toBe(false);
    unsubscribe();
    unsubUnrelated();
    qc.clear();
  });

  it("the two purchase paths call it", () => {
    const fs = require("node:fs") as typeof import("node:fs");
    for (const f of ["client/src/pages/founder/Subscribe.tsx", "client/src/pages/founder/BillingReturn.tsx"]) {
      const src = fs.readFileSync(f, "utf8");
      expect(src, f).toContain('import { invalidateAccessProfiles } from "@/lib/accessProfile"');
      expect(src, f).toMatch(/queryClient\.invalidateQueries\(\{ queryKey: \["\/api\/auth\/me"\] \}\);\s*\n\s*\/\*[^]*?\*\/\s*\n\s*invalidateAccessProfiles\(queryClient\);/);
    }
  });
});

describe("D-SF-04: the round page hands the round's own company to every writer on it", () => {
  it("the close panel and the backfill body take the round's company; the active company is left to the event emitter only", () => {
    const source = readFileSync(resolve(__dirname, "../../../pages/founder/RoundDetail.tsx"), "utf8");
    expect(source).toContain("<CloseRoundPanel roundId={id} companyId={r.companyId}");
    expect(source).toContain("companyId: round.data?.companyId ?? activeCompanyId,");
    const uses = source.split("\n").map((line, i) => [i + 1, line] as const).filter(([, line]) => /\bactiveCompanyId\b/.test(line) && !/useActiveCompanyId\(\)/.test(line));
    expect(uses.map(([, line]) => line.trim())).toEqual([
      "companyId: round.data?.companyId ?? activeCompanyId,",
      "{ companyId: activeCompanyId, roundId: id, actorId: me.data?.id ?? \"founder\", actorRole: \"founder\" });",
    ]);
  });
});
