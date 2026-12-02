/**
 * Partner Integration API hub · Wave 3 · Group B · item 1: the access profile reader (W3_INTERFACES sections 2 and 6).
 *
 * The production hook is mounted; only `fetch` is faked. Each of its six readings is distinct, and an answer
 * that cannot be read in full is `unavailable`, never `full`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { accessProfileFacts, accessProfilePath, accessProfileQueryKey, accessProfileReading, isNetworkReading, useAccessProfile } from "@/lib/accessProfile";
import {
  COMPANY, FULL, FULL_BY_DIRECT_MEMBERSHIP, LEGACY, NETWORK, NETWORK_NO_PARTNER, NOT_A_MEMBER, PARTNER, UNAVAILABLE,
  accessReads, installFetch, json, mount, profile, resetServer, server, settle, type Answer,
} from "@/pages/founder/__tests__/api_w3_b_harness";

function Probe({ companyId }: { companyId: string | null }) {
  const reading = useAccessProfile(companyId);
  return <pre data-testid="reading">{JSON.stringify(reading)}</pre>;
}
async function readingOf(answer: Answer, companyId: string | null = COMPANY): Promise<Record<string, unknown>> {
  server.access = answer;
  mount(<Probe companyId={companyId} />);
  await settle();
  return JSON.parse(screen.getByTestId("reading").textContent ?? "{}");
}

beforeEach(() => { resetServer(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("useAccessProfile: the six readings", () => {
  it("asks the one address of the company and nothing else", async () => {
    await readingOf(NETWORK);
    expect(accessReads()).toEqual([`GET /api/companies/${COMPANY}/access-profile`]);
    expect(accessProfilePath("co a/b")).toBe("/api/companies/co%20a%2Fb/access-profile");
    expect(accessProfileQueryKey(COMPANY)).toEqual(["/api/companies", COMPANY, "access-profile"]);
  });

  it("loading: the first answer is on its way", async () => {
    expect(await readingOf("pending")).toEqual({ status: "loading" });
  });

  it("none: no company, and no request is made", async () => {
    expect(await readingOf(NETWORK, "")).toEqual({ status: "none" });
    expect(accessReads()).toEqual([]);
    cleanup();
    expect(await readingOf(NETWORK, null)).toEqual({ status: "none" });
    expect(accessReads()).toEqual([]);
  });

  it("none: 404, this person is not a member of the company", async () => {
    expect(await readingOf(NOT_A_MEMBER)).toEqual({ status: "none" });
  });

  it("legacy: a company with no profile row, by its source", async () => {
    const r = await readingOf(LEGACY);
    expect(r).toMatchObject({ status: "legacy", baseProfile: "full", effectiveProfile: "full", source: "legacy", partnerName: null, version: null, subscribeHref: "/founder/subscribe" });
  });

  it("full: a full base profile", async () => {
    expect(await readingOf(FULL)).toMatchObject({ status: "full", baseProfile: "full", effectiveProfile: "full", source: "partner_plan", overrideSource: null, partnerName: PARTNER, version: 3 });
  });

  it("full: a network base opened by a directly bought membership keeps its base and names the override", async () => {
    expect(await readingOf(FULL_BY_DIRECT_MEMBERSHIP)).toMatchObject({ status: "full", baseProfile: "network", effectiveProfile: "full", overrideSource: "canonical_paid" });
  });

  it("network: the effective profile is network", async () => {
    const r = await readingOf(NETWORK);
    expect(r).toMatchObject({ status: "network", baseProfile: "network", effectiveProfile: "network", partnerName: PARTNER, subscribeHref: "/founder/subscribe" });
    expect(isNetworkReading(r as never)).toBe(true);
  });

  it("network without a partner name: the name is null, never an empty string", async () => {
    expect(await readingOf(NETWORK_NO_PARTNER)).toMatchObject({ status: "network", partnerName: null });
    cleanup();
    expect(await readingOf(profile({ partnerName: "   " }))).toMatchObject({ status: "network", partnerName: null });
  });

  it("unavailable: 503", async () => {
    expect(await readingOf(UNAVAILABLE)).toEqual({ status: "unavailable" });
  });

  it("unavailable: the request never reached the server", async () => {
    expect(await readingOf("network")).toEqual({ status: "unavailable" });
  });

  it("unavailable: 500, 401 and 403 are not 'no company'", async () => {
    for (const status of [500, 401, 403]) {
      expect(await readingOf(json(status, { ok: false }))).toEqual({ status: "unavailable" });
      cleanup();
    }
  });
});

describe("an answer that cannot be read in full is unavailable, never full", () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ["ok is not true", { ok: false }],
    ["an unknown base profile", { baseProfile: "trial" }],
    ["an unknown effective profile", { effectiveProfile: "open" }],
    ["a missing effective profile", { effectiveProfile: undefined }],
    ["an unknown source", { source: "import" }],
    ["an unknown override", { overrideSource: "coupon" }],
    ["a partner name that is not text", { partnerName: 7 }],
    ["a version that is not a whole number", { version: 1.5 }],
    ["actions that are not a list", { actions: null }],
    ["a full base that is effectively network", { baseProfile: "full", effectiveProfile: "network" }],
    ["a legacy company that is effectively network", { source: "legacy", baseProfile: "network", effectiveProfile: "network" }],
  ];
  it.each(cases)("%s", (_name, over) => {
    const answer = (profile(over) as { body: unknown }).body;
    expect(accessProfileFacts(answer)).toBeNull();
    expect(accessProfileReading(answer)).toEqual({ status: "unavailable" });
  });

  it("an empty body, a list and a word are unavailable", () => {
    for (const answer of [{}, [], "full", null, undefined, 1]) expect(accessProfileReading(answer)).toEqual({ status: "unavailable" });
  });

  it("the hook reads a malformed 200 as unavailable", async () => {
    expect(await readingOf(json(200, {}))).toEqual({ status: "unavailable" });
  });

  it("the first action leads only to a founder page of this site", () => {
    const body = (over: unknown) => (profile({ actions: [{ kind: "subscribe", href: over }] }) as { body: unknown }).body;
    expect(accessProfileFacts(body("/founder/billing"))?.subscribeHref).toBe("/founder/billing");
    for (const elsewhere of ["https://example.com/pay", "//example.com", "/admin", "/founder/x?next=//evil", "javascript:alert(1)", 5, null]) {
      expect(accessProfileFacts(body(elsewhere))?.subscribeHref).toBe("/founder/subscribe");
    }
  });
});
