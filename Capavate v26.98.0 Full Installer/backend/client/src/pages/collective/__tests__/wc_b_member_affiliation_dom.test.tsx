// @vitest-environment jsdom
/**
 * Group B (R-C-8) — the partner affiliation label on the member directory and the public profile, the
 * directory-unavailable sentence, and the self-with-no-directory-row sentence. The wire carries
 * partnerAffiliation { sentence, partnerLabel }: the server completes the approved sentence once and the
 * client shows it as it is (no second interpolation). Rows are production-shaped: keyed by the contact id
 * ("ac_...") with the viewer's own row marked `self`; the profile route is keyed by that contact id.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

vi.mock("@/lib/queryClient", async (load) => ({ ...(await load<typeof import("@/lib/queryClient")>()), apiRequest: vi.fn() }));

import { apiRequest, ApiError } from "@/lib/queryClient";
import CollectiveMembers, { affiliationSentence } from "../CollectiveMembers";
import PublicProfile from "../PublicProfile";

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const label = (partner: string) => COLLECTIVE_WAVE_C_SEED["collective.member.partner_affiliation"].body.replace("{partner}", partner);
const row = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, kind: "investor", type: "individual", status: "active", region: "US", industries: [], stages: [], tags: [],
  displayName: name, initials: name.slice(0, 2).toUpperCase(), coMember: false, sectorsHeld: [], ...extra,
});
let members: unknown[] = [];
let me: Record<string, unknown> = { userId: "u_other" };
let directoryFailure: ApiError | null = null;

beforeEach(() => {
  vi.mocked(apiRequest).mockReset();
  directoryFailure = null;
  members = [];
  me = { userId: "u_other" };
  vi.mocked(apiRequest).mockImplementation((async (_m: string, url: string) => {
    if (url.startsWith("/api/guidance?")) return json({ ok: true, records: {} });
    if (url.startsWith("/api/collective/members")) {
      if (directoryFailure) throw directoryFailure;
      return json({ total: members.length, maskedUnreadable: 0, members });
    }
    if (url === "/api/auth/me") return json(me);
    return json({});
  }) as never);
});
afterEach(cleanup);

function mountDirectory() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const { hook } = memoryLocation({ path: "/", static: true });
  return render(<QueryClientProvider client={qc}><Router hook={hook}><CollectiveMembers /></Router></QueryClientProvider>);
}
function mountProfile(userId: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const { hook } = memoryLocation({ path: `/collective/members/${userId}`, static: true });
  return render(<QueryClientProvider client={qc}><Router hook={hook}><Route path="/collective/members/:userId" component={PublicProfile} /></Router></QueryClientProvider>);
}

const aff = (partner: string) => ({ sentence: label(partner), partnerLabel: partner });

describe("affiliationSentence", () => {
  it.each([
    [undefined, null], [null, null], ["Northwind Partners", null], [label("Northwind Partners"), null], [{}, null],
    [{ sentence: "  ", partnerLabel: "  " }, null],
    /* malformed wire: a name-only object is a second shape and is suppressed, never completed by the client */
    [{ partnerLabel: "Northwind Partners" }, null],
    [{ partnerLabel: " Harbour Capital " }, null],
    [{ sentence: label("Northwind Partners") }, null],
    [{ sentence: label("Northwind Partners"), partnerLabel: "" }, null],
    [{ sentence: "", partnerLabel: "Northwind Partners" }, null],
    [{ sentence: 7, partnerLabel: "Northwind Partners" }, null],
    [{ partnerLabel: "Private Investor" }, null],
    [{ sentence: "Private Investor", partnerLabel: "Private Investor" }, null],
    [{ sentence: label("Northwind Partners"), partnerLabel: "Northwind Partners" }, label("Northwind Partners")],
  ])("%j -> %j", (input, expected) => {
    expect(affiliationSentence(input)).toBe(expected);
  });
  it("shows the server's completed sentence once, never completing it a second time", () => {
    const out = affiliationSentence(aff("Northwind Partners"))!;
    expect(out).toBe(label("Northwind Partners"));
    expect(out.split(label("Northwind Partners")).length).toBe(2);
  });
});

describe("member directory", () => {
  it("labels an affiliated member on the card and in the detail, and leaves others unlabelled", async () => {
    members = [row("ac_aff", "Priya Nair", { partnerAffiliation: aff("Northwind Partners") }), row("ac_plain", "Sam Ortiz")];
    mountDirectory();
    expect((await screen.findByTestId("partner-affiliation-ac_aff")).textContent).toBe(label("Northwind Partners"));
    expect(screen.queryByTestId("partner-affiliation-ac_plain")).toBeNull();
    fireEvent.click(screen.getByTestId("card-member-ac_aff"));
    expect((await screen.findByTestId("text-detail-partner-affiliation")).textContent).toBe(label("Northwind Partners"));
  });
  it("labels a masked row too and never prints a partner id", async () => {
    members = [row("ac_masked", "Private Investor", { partnerAffiliation: aff("Northwind Partners") })];
    mountDirectory();
    expect((await screen.findByTestId("partner-affiliation-ac_masked")).textContent).toBe(label("Northwind Partners"));
    expect(document.body.textContent).not.toMatch(/ptn_|partnerId|partner_id/);
    expect(screen.getByTestId("partner-affiliation-ac_masked").textContent).not.toBe(label(label("Northwind Partners")));
  });
  it("suppresses a malformed affiliation (a bare string or a name-only object) rather than completing it", async () => {
    members = [
      row("ac_str", "Priya Nair", { partnerAffiliation: "Northwind Partners" }),
      row("ac_name", "Sam Ortiz", { partnerAffiliation: { partnerLabel: "Northwind Partners" } }),
    ];
    mountDirectory();
    await screen.findByTestId("card-member-ac_str");
    expect(screen.queryByTestId("partner-affiliation-ac_str")).toBeNull();
    expect(screen.queryByTestId("partner-affiliation-ac_name")).toBeNull();
  });
  it("shows no affiliation for the organisation placeholder or an unnamed partner", async () => {
    members = [
      row("ac_ph", "Private Investor", { partnerAffiliation: { sentence: label("Private Investor"), partnerLabel: "Private Investor" } }),
      row("ac_empty", "Quinn Park", { partnerAffiliation: { sentence: "", partnerLabel: "" } }),
    ];
    mountDirectory();
    await screen.findByTestId("card-member-ac_ph");
    expect(screen.queryByTestId("partner-affiliation-ac_ph")).toBeNull();
    expect(screen.queryByTestId("partner-affiliation-ac_empty")).toBeNull();
  });
  it("shows the directory-unavailable sentence on DIRECTORY_UNAVAILABLE, and the earlier one otherwise", async () => {
    directoryFailure = new ApiError(503, "raw", "DIRECTORY_UNAVAILABLE", null);
    mountDirectory();
    expect((await screen.findByTestId("error-members")).textContent).toContain(COLLECTIVE_WAVE_C_SEED["collective.directory.unavailable"].body);
    cleanup();
    directoryFailure = new ApiError(500, "", "OTHER", null);
    mountDirectory();
    expect((await screen.findByTestId("error-members")).textContent).not.toContain(COLLECTIVE_WAVE_C_SEED["collective.directory.unavailable"].body);
    expect(screen.getByTestId("error-members").textContent).toMatch(/could not be loaded right now/);
  });
});

describe("public profile", () => {
  it("shows the affiliation sentence once for an affiliated member, through the contact-keyed profile route", async () => {
    members = [row("ac_aff", "Priya Nair", { partnerAffiliation: aff("Northwind Partners") })];
    mountProfile("ac_aff");
    expect((await screen.findByTestId("public-profile-partner-affiliation")).textContent).toBe(label("Northwind Partners"));
  });
  it("shows the label on a masked row's profile, with no person id", async () => {
    members = [row("ac_masked", "Private Investor", { partnerAffiliation: aff("Northwind Partners") })];
    mountProfile("ac_masked");
    expect((await screen.findByTestId("public-profile-partner-affiliation")).textContent).toBe(label("Northwind Partners"));
    expect(document.body.textContent).not.toMatch(/\bu_[a-z0-9_]+/);
  });
  it("shows no label for a member without one, and none for the placeholder", async () => {
    members = [row("ac_plain", "Sam Ortiz"), row("ac_ph", "Private Investor", { partnerAffiliation: { sentence: label("Private Investor"), partnerLabel: "Private Investor" } })];
    mountProfile("ac_plain");
    await screen.findByTestId("public-profile-card");
    expect(screen.queryByTestId("public-profile-partner-affiliation")).toBeNull();
    expect(screen.queryByTestId("public-profile-no-directory-row")).toBeNull();
    cleanup();
    mountProfile("ac_ph");
    await screen.findByTestId("public-profile-card");
    expect(screen.queryByTestId("public-profile-partner-affiliation")).toBeNull();
  });
  it("resolves the viewer's own profile, opened with their user id, through the row marked self", async () => {
    me = { userId: "u_self", identity: { name: "Alex Self" } };
    members = [row("ac_self", "Alex Self", { self: true, partnerAffiliation: aff("Northwind Partners") }), row("ac_other", "Sam Ortiz")];
    mountProfile("u_self");
    expect((await screen.findByTestId("public-profile-name")).textContent).toBe("Alex Self");
    expect(screen.getByTestId("public-profile-partner-affiliation").textContent).toBe(label("Northwind Partners"));
    expect(screen.queryByTestId("public-profile-no-directory-row")).toBeNull();
  });
  it("does not resolve another person's row through the self marker", async () => {
    me = { userId: "u_other", identity: { name: "Other" } };
    members = [row("ac_self", "Alex Self", { self: true })];
    mountProfile("u_nobody");
    await screen.findByTestId("public-profile-empty");
  });
  it("tells the person viewing their own profile that no directory row exists yet", async () => {
    me = { userId: "u_self", identity: { name: "Alex Self" } };
    members = [];
    mountProfile("u_self");
    expect((await screen.findByTestId("public-profile-no-directory-row")).textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.member.directory_no_row"].body);
  });
  it("does not show that sentence to someone else looking at a person who is not listed", async () => {
    members = [];
    mountProfile("ac_missing");
    await screen.findByTestId("public-profile-empty");
    expect(screen.queryByTestId("public-profile-no-directory-row")).toBeNull();
  });
});
