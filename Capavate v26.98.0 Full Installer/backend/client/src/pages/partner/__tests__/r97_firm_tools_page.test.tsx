/**
 * Release 26.97.0 · the Firm Tools page.
 *
 * The page is drawn whole, inside the partner shell, with the requests answered by a table in each case. A
 * request the table does not hold is rejected, so the text read fails unless a case routes it, and the page
 * then shows the bundled words of each line. Those bundled words are what most cases compare against.
 *
 * What is proven, in this order: the header and its switches; the firm with no tools; the page name; the
 * founder pick-list and its states; filing; rename; who is offered Remove; removal and each refusal of it
 * (a chapter that could not be looked up is told nothing was changed, by rename and by removal);
 * an approved line replacing the bundled words; no text request before the partner is known; the accounting
 * and law readers; a refused rename; the colour of a switch.
 */
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, within, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { TooltipProvider } from "@/components/ui/tooltip";

const toastMock = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: (...args: unknown[]) => toastMock(...args) }) }));

type Identity = {
  partnerId: string;
  tier: string;
  subRole: string;
  identity: { userId: string; email: string; name: string };
};
const PARTNER_ID = "ac_consortium_partner_9f97a4c1e0b2";
function identity(subRole: string): Identity {
  return {
    partnerId: PARTNER_ID,
    tier: "builder",
    subRole,
    identity: { userId: "u_r97_firm_tools", email: "person@example.com", name: "Northside Angels" },
  };
}
const ROLE: { ready: boolean; error: null; identity: Identity | null } = { ready: true, error: null, identity: identity("managing_partner") };
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return { ...actual, useRequirePartnerRole: () => ROLE };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { ApiError } from "@/lib/queryClient";
import PartnerMfcrmPersonas from "../PartnerMfcrmPersonas";
import type { MfcrmCapability } from "@/lib/partner/mfcrmPersona";

/* --------------------------------------------------------------- utilities */

const REPO = path.resolve(__dirname, "../../../../..");
const readSrc = (rel: string) => fs.readFileSync(path.join(REPO, rel), "utf8");

const CAPABILITY = "/api/partner/me/mfcrm/capability";
const CHAPTERS = "/api/partner/me/mfcrm/angel/chapters";
const REPORT = "/api/partner/me/mfcrm/angel/carry-report";
const FOUNDERS = "/api/partner/me/mfcrm/engagements";
const GUIDANCE = "/api/guidance";

/** Ids of the stored length: a chapter is `mfch_` and 36 characters, an engagement `mfeng_` and 36. */
const TORONTO_ID = "mfch_8252befd-8848-4ec7-aedc-088d77d05516";
const ENERGY_ID = "mfch_0b6f2a1c-3d4e-4f50-8a9b-7c6d5e4f3a2b";
const TORONTO = { id: TORONTO_ID, name: "Toronto", region: "North America", carry_bps: 0, carry_bps_recorded: null, status: "active" };
const ENERGY = { id: ENERGY_ID, name: "Energy", region: null, carry_bps: 0, carry_bps_recorded: null, status: "active" };

const ACME = { id: "mfeng_1c9a7e52-0b3d-4f6a-9e81-2d4c6b8a0f13", companyId: "co_acme_robotics", companyName: "Acme Robotics", status: "ACTIVE", chapterId: null };
const BOREALIS = { id: "mfeng_2d8b6f41-1c4e-4a7b-8f92-3e5d7c9b1a24", companyId: "co_borealis_labs", companyName: "Borealis Labs", status: "LAPSED", chapterId: null };
const CEDAR = { id: "mfeng_3e7c5a30-2d5f-4b8c-9a03-4f6e8d0c2b35", companyId: "co_cedar_health", companyName: "Cedar Health", status: "ACTIVE", chapterId: TORONTO_ID };
const DELTA = { id: "mfeng_4f6d4b29-3e60-4c9d-8b14-5a7f9e1d3c46", companyId: "co_delta_works", companyName: "Delta Works", status: "TERMINATED", chapterId: null };
const UNNAMED = { id: "mfeng_5a5e3c18-4f71-4dae-9c25-6b80af2e4d57", companyId: "co_9f8e7d6c", companyName: null, status: "ACTIVE", chapterId: null };

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/** A capability profile: classified, every switch off unless a case turns it on. */
function capability(over: Partial<MfcrmCapability> = {}): MfcrmCapability {
  return {
    partnerId: PARTNER_ID,
    partnerType: null,
    classified: true,
    sourcesCapital: false,
    delegatedAgency: false,
    spvWriteAuthority: false,
    advisoryCoseat: false,
    documentCustody: false,
    paysOnBehalf: false,
    attributionTracking: false,
    collectiveFronting: false,
    chapterScoping: false,
    fundAdmin: false,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}
const ANGEL = capability({ partnerType: "angel_network", chapterScoping: true });

type Answer = unknown | ((url: string, body: unknown) => unknown);
/**
 * Answers the page's requests from a table keyed by method and address (the address without its query). A
 * value is the reply body; an Error is thrown; a function is called with the full address and the request
 * body and may return a body, an Error to throw, or a promise of either. Anything not in the table is
 * rejected, so a request the case did not expect can never look like a success.
 */
function route(table: Record<string, Answer>) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    const key = `${method} ${String(url).split("?")[0]}`;
    if (!(key in table)) throw new Error(`unrouted ${method} ${url}`);
    const entry = table[key];
    const value = typeof entry === "function" ? await (entry as (u: string, b: unknown) => unknown)(String(url), body) : entry;
    if (value instanceof Error) throw value;
    return jsonResponse(value);
  });
}

/** The table of an angel network's page: its capability, chapters, report and founders. */
function angelTable(over: Record<string, Answer> = {}, cap: MfcrmCapability = ANGEL): Record<string, Answer> {
  return {
    [`GET ${CAPABILITY}`]: { capability: cap },
    [`GET ${CHAPTERS}`]: { chapters: [TORONTO, ENERGY] },
    [`GET ${REPORT}`]: { report: [] },
    [`GET ${FOUNDERS}`]: { engagements: [ACME, BOREALIS, CEDAR, DELTA, UNNAMED] },
    ...over,
  };
}

const callsOf = (method: string, address: string) =>
  apiRequestMock.mock.calls.filter((c) => c[0] === method && String(c[1]).split("?")[0] === address);
const guidanceCalls = () => apiRequestMock.mock.calls.filter((c) => String(c[1]).split("?")[0] === GUIDANCE);

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        queryFn: async ({ queryKey }) => {
          const url = queryKey.filter((k) => typeof k === "string").join("/").replace(/\/+/g, "/");
          return (await apiRequestMock("GET", url)).json();
        },
      },
      mutations: { retry: false },
    },
  });
}

function page(client: QueryClient) {
  const { hook } = memoryLocation({ path: "/collective/partner/persona-tools", static: false, record: true });
  return (
    <QueryClientProvider client={client}>
      <Router hook={hook}>
        <TooltipProvider><PartnerMfcrmPersonas /></TooltipProvider>
      </Router>
    </QueryClientProvider>
  );
}

/** Draws the page and returns the spy on the cache's refresh call, so a case can name the keys refreshed. */
function renderPage() {
  const client = makeClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const view = render(page(client));
  return { client, invalidate, view };
}
const invalidatedKeys = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey?: unknown } | undefined)?.queryKey));

/** A reply the case holds back until it has looked at the page. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const lastToast = () => toastMock.mock.calls[toastMock.mock.calls.length - 1]?.[0] as
  | { title?: unknown; description?: unknown; variant?: unknown }
  | undefined;

beforeEach(() => {
  apiRequestMock.mockReset();
  toastMock.mockReset();
  ROLE.ready = true;
  ROLE.identity = identity("managing_partner");
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
});

/* ------------------------------------------------------- header and switches */

describe("the header names the firm type in words and shows only the switches that gate its tools", () => {
  it("angel network with every switch on: the firm type in words, one chip for chapters, and the help line", async () => {
    route(angelTable({}, capability({
      partnerType: "angel_network", chapterScoping: true, sourcesCapital: true, paysOnBehalf: true,
      documentCustody: true, fundAdmin: true, delegatedAgency: true, spvWriteAuthority: true,
      advisoryCoseat: true, attributionTracking: true, collectiveFronting: true,
    })));
    renderPage();
    const header = await screen.findByTestId("mfcrm-persona-header");
    expect(text(header)).toContain("Your firm type: Angel network");
    expect(text(screen.getByTestId("mfcrm-persona-label"))).toBe("Angel network");
    expect(text(header)).toContain("Group the founders you support by chapter. Note a carry rate for a chapter if you have agreed one.");

    const chips = screen.getByTestId("mfcrm-persona-capabilities");
    expect(chips.children).toHaveLength(1);
    expect(text(screen.getByTestId("mfcrm-persona-cap-chapterScoping"))).toBe("Chapters: included");
    for (const other of ["paysOnBehalf", "documentCustody", "fundAdmin", "sourcesCapital"]) {
      expect(screen.queryByTestId(`mfcrm-persona-cap-${other}`)).toBeNull();
    }
    expect(text(screen.getByTestId("mfcrm-persona-capabilities-help"))).toBe(
      "Each tool below is either included for your firm or not included. A tool that is not included says so. Ask Capavate support about a tool you need.",
    );
    expect(text(header)).not.toMatch(/angel_network|chapterScoping|chapter_scoping/);
  });

  it("accounting firm: exactly three chips; law firm: exactly one, switched off, neither green nor amber", async () => {
    route({
      [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "accounting" }) },
    });
    renderPage();
    const chips = await screen.findByTestId("mfcrm-persona-capabilities");
    expect(chips.children).toHaveLength(3);
    expect(text(screen.getByTestId("mfcrm-persona-cap-paysOnBehalf"))).toBe("Expenses paid for founders: not included");
    expect(text(screen.getByTestId("mfcrm-persona-cap-documentCustody"))).toBe("Documents held for founders: not included");
    expect(text(screen.getByTestId("mfcrm-persona-cap-fundAdmin"))).toBe("Fund administration summary: not included");
    expect(text(screen.getByTestId("mfcrm-persona-header"))).toContain("Your firm type: Accounting firm");
    cleanup();

    route({
      [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "law" }) },
      "GET /api/partner/me/mfcrm/law/matters": { matters: [] },
      "GET /api/partner/me/mfcrm/law/conflicts": { conflicts: [] },
    });
    renderPage();
    const lawChips = await screen.findByTestId("mfcrm-persona-capabilities");
    expect(lawChips.children).toHaveLength(1);
    const chip = screen.getByTestId("mfcrm-persona-cap-sourcesCapital");
    expect(text(chip)).toBe("Introduces investors: not included");
    expect(chip.className).not.toContain("emerald");
    expect(chip.className).not.toContain("amber");
    expect(text(screen.getByTestId("mfcrm-persona-header"))).toContain("Your firm type: Law firm");
  });

  it("the colour of a chip follows its meaning: amber where on is the problem, green where on is the tool, plain when off", async () => {
    route({
      [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "law", sourcesCapital: true }) },
      "GET /api/partner/me/mfcrm/law/matters": { matters: [] },
      "GET /api/partner/me/mfcrm/law/conflicts": { conflicts: [] },
    });
    renderPage();
    const law = await screen.findByTestId("mfcrm-persona-cap-sourcesCapital");
    expect(text(law)).toBe("Introduces investors: included");
    expect(law.className).toContain("bg-amber-50");
    expect(law.className).not.toContain("bg-emerald-50");
    cleanup();

    route(angelTable());
    renderPage();
    const angel = await screen.findByTestId("mfcrm-persona-cap-chapterScoping");
    expect(text(angel)).toBe("Chapters: included");
    expect(angel.className).toContain("bg-emerald-50");
    expect(angel.className).not.toContain("bg-amber-50");
    cleanup();

    route({ [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "accounting", fundAdmin: false }) } });
    renderPage();
    const acct = await screen.findByTestId("mfcrm-persona-cap-fundAdmin");
    expect(text(acct)).toBe("Fund administration summary: not included");
    expect(acct.className).not.toContain("bg-emerald-50");
    expect(acct.className).not.toContain("bg-amber-50");
  });
});

/* ---------------------------------------------------------- no tools, title */

describe("a firm with no extra tools, and the name of the page", () => {
  it("a venture capital firm is told its type in words, never the stored value; a firm with no type is told it is not set yet", async () => {
    route({ [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "vc" }) } });
    renderPage();
    expect(await screen.findByText("No extra tools for your firm type")).toBeTruthy();
    expect(
      screen.getByText(
        "Extra tools exist for angel networks, accounting firms and law firms. Your firm is set up as Venture capital firm. Use the Managed Founders page instead.",
      ),
    ).toBeTruthy();
    expect(document.body.textContent ?? "").not.toMatch(/\bvc\b/);
    expect(screen.queryByTestId("mfcrm-persona-header")).toBeNull();
    cleanup();

    route({ [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: null }) } });
    renderPage();
    expect(await screen.findByText("Firm type not recorded")).toBeTruthy();
    expect(
      screen.getByText(
        "Your firm type is not recorded, so this page has no tools to show. Ask Capavate support to record it.",
      ),
    ).toBeTruthy();
    expect(document.body.textContent ?? "").not.toContain("Your firm is set up as");
  });

  it("the page is called Firm Tools, on the page and in the menu, at the unchanged address and test id", async () => {
    route(angelTable());
    renderPage();
    expect(text(await screen.findByTestId("page-title"))).toBe("Firm Tools");
    expect(text(screen.getByTestId("mfcrm-persona-intro-heading"))).toBe("Extra tools for your kind of firm");
    expect(text(screen.getByTestId("mfcrm-persona-intro-example"))).toContain("an angel network adds a chapter called Toronto");

    const shell = readSrc("client/src/components/CollectiveShell.tsx");
    const line = shell.split("\n").find((l) => l.includes('"/collective/partner/persona-tools"') && l.includes("label:"));
    expect(line, "the menu line of the page").toBeTruthy();
    expect(line).toContain('label: "Firm Tools"');
    expect(line).toContain('href: "/collective/partner/persona-tools"');
    expect(line).toContain('"data-testid": "nav-partner-persona-tools"');
    expect(shell).not.toContain('"Persona Tools"');
  });
});

/* ------------------------------------------------------ the founder pick-list */

describe("filing a founder: the founder is chosen from a list of the firm's own founders", () => {
  it("the control is a select of company names; each value is the engagement id and no option shows an id", async () => {
    route(angelTable());
    renderPage();
    const control = (await screen.findByTestId("mfcrm-angel-assign-engagement")) as HTMLSelectElement;
    await waitFor(() => expect(control.options.length).toBe(6));
    expect(control.tagName).toBe("SELECT");
    const options = Array.from(control.options);
    expect(options.map((o) => o.value)).toEqual(["", ACME.id, BOREALIS.id, CEDAR.id, DELTA.id, UNNAMED.id]);
    expect(options.map((o) => text(o))).toEqual([
      "Select…",
      "Acme Robotics",
      "Borealis Labs (Lapsed)",
      "Cedar Health, filed under Toronto",
      "Delta Works (Ended)",
      "Reference 9F8E7D6C",
    ]);
    for (const o of options) {
      expect(text(o)).not.toMatch(/mfeng_|mfch_|co_/);
      for (const e of [ACME, BOREALIS, CEDAR, DELTA, UNNAMED]) {
        expect(text(o)).not.toContain(e.id);
        expect(text(o)).not.toContain(e.companyId);
      }
      expect(text(o)).not.toContain(TORONTO_ID);
    }

    const chapterControl = screen.getByTestId("mfcrm-angel-assign-chapter") as HTMLSelectElement;
    expect(Array.from(chapterControl.options).map((o) => [o.value, text(o)])).toEqual([
      ["", "Select…"], [TORONTO_ID, "Toronto"], [ENERGY_ID, "Energy"],
    ]);
    expect(text(screen.getByTestId("mfcrm-angel-assign"))).toContain("File a founder under a chapter");
    expect(text(screen.getByTestId("mfcrm-angel-assign"))).toContain("Founder company");
  });

  it("while the founders are being read the control is off and reads Loading…", async () => {
    const held = deferred<unknown>();
    route(angelTable({ [`GET ${FOUNDERS}`]: () => held.promise }));
    renderPage();
    const control = (await screen.findByTestId("mfcrm-angel-assign-engagement")) as HTMLSelectElement;
    expect(control.disabled).toBe(true);
    expect(Array.from(control.options).map((o) => text(o))).toEqual(["Loading…"]);
    expect(screen.queryByTestId("mfcrm-angel-assign-founders-empty")).toBeNull();

    held.resolve({ engagements: [ACME] });
    await waitFor(() => expect(control.disabled).toBe(false));
    expect(Array.from(control.options).map((o) => text(o))).toEqual(["Select…", "Acme Robotics"]);
  });

  it("when the founders cannot be read a red box says so and no control is drawn", async () => {
    route(angelTable({ [`GET ${FOUNDERS}`]: new ApiError(500, "Something went wrong on our side. Please try again.", null, null) }));
    renderPage();
    const box = await screen.findByTestId("mfcrm-angel-assign-founders-error");
    expect(box.className).toContain("bg-rose-50");
    expect(box.className).toContain("border-rose-200");
    expect(text(screen.getByTestId("mfcrm-angel-assign-founders-error-message"))).toBe("Something went wrong on our side. Please try again.");
    expect(screen.queryByTestId("mfcrm-angel-assign-engagement")).toBeNull();
    expect(screen.queryByTestId("mfcrm-angel-assign-chapter")).toBeNull();
    expect(screen.queryByTestId("mfcrm-angel-assign-submit")).toBeNull();
    expect(screen.queryByTestId("mfcrm-angel-assign-founders-empty")).toBeNull();
  });

  it("a firm with no managed founders is told to add one first, and no control is drawn", async () => {
    route(angelTable({ [`GET ${FOUNDERS}`]: { engagements: [] } }));
    renderPage();
    expect(text(await screen.findByTestId("mfcrm-angel-assign-founders-empty"))).toBe(
      "You have no managed founders yet. Add one on the Managed Founders page first.",
    );
    expect(screen.queryByTestId("mfcrm-angel-assign-engagement")).toBeNull();
    expect(screen.queryByTestId("mfcrm-angel-assign-submit")).toBeNull();
  });

  it("an analyst is shown no control, and the founders are not requested", async () => {
    ROLE.identity = identity("analyst");
    route(angelTable());
    renderPage();
    expect(await screen.findByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`)).toBeTruthy();
    expect(text(screen.getByTestId("mfcrm-angel-create-role"))).toContain("Your role can read this page but not change it.");
    expect(screen.queryByTestId("mfcrm-angel-assign-engagement")).toBeNull();
    expect(screen.queryByTestId("mfcrm-angel-assign-submit")).toBeNull();
    expect(screen.queryByTestId("mfcrm-angel-assign-founders-empty")).toBeNull();
    expect(screen.queryByTestId(`mfcrm-angel-rename-${TORONTO_ID}`)).toBeNull();
    expect(screen.queryByTestId(`mfcrm-angel-remove-${TORONTO_ID}`)).toBeNull();
    expect(callsOf("GET", FOUNDERS)).toHaveLength(0);
    expect(callsOf("GET", CHAPTERS).length).toBeGreaterThan(0);
  });

  it("filing sends the chosen founder and chapter, says where it was filed, and refreshes the three lists", async () => {
    const address = `/api/partner/me/mfcrm/angel/engagements/${ACME.id}/chapter`;
    route(angelTable({ [`POST ${address}`]: { engagement: { ...ACME, chapterId: TORONTO_ID } } }));
    const { invalidate } = renderPage();
    const founder = (await screen.findByTestId("mfcrm-angel-assign-engagement")) as HTMLSelectElement;
    await waitFor(() => expect(founder.options.length).toBe(6));
    const submit = screen.getByTestId("mfcrm-angel-assign-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.change(founder, { target: { value: ACME.id } });
    fireEvent.change(screen.getByTestId("mfcrm-angel-assign-chapter"), { target: { value: TORONTO_ID } });
    expect(submit.disabled).toBe(false);
    const before = { chapters: callsOf("GET", CHAPTERS).length, report: callsOf("GET", REPORT).length, founders: callsOf("GET", FOUNDERS).length };
    fireEvent.click(submit);

    await waitFor(() => expect(callsOf("POST", address)).toHaveLength(1));
    expect(callsOf("POST", address)[0][2]).toEqual({ chapterId: TORONTO_ID });
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith({ title: "Filed under Toronto" }));
    expect(invalidatedKeys(invalidate)).toEqual(expect.arrayContaining([
      JSON.stringify([CHAPTERS]), JSON.stringify([REPORT]), JSON.stringify([FOUNDERS]),
    ]));
    await waitFor(() => {
      expect(callsOf("GET", CHAPTERS).length).toBeGreaterThan(before.chapters);
      expect(callsOf("GET", REPORT).length).toBeGreaterThan(before.report);
      expect(callsOf("GET", FOUNDERS).length).toBeGreaterThan(before.founders);
    });
    await waitFor(() => expect(founder.value).toBe(""));
    expect(apiRequestMock.mock.calls.filter((c) => c[0] === "POST")).toHaveLength(1);
  });
});

/* -------------------------------------------------------------------- rename */

describe("renaming a chapter", () => {
  it("opens with the row's name and region, sends both, and closes only after the reply", async () => {
    const address = `${CHAPTERS}/${TORONTO_ID}`;
    const held = deferred<unknown>();
    let saved = false;
    route(angelTable({
      [`GET ${CHAPTERS}`]: () => ({ chapters: [saved ? { ...TORONTO, name: "Toronto East", region: "Canada" } : TORONTO, ENERGY] }),
      [`PATCH ${address}`]: () => held.promise,
    }));
    const { invalidate } = renderPage();
    fireEvent.click(await screen.findByTestId(`mfcrm-angel-rename-${TORONTO_ID}`));
    const nameBox = screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`) as HTMLInputElement;
    const regionBox = screen.getByTestId(`mfcrm-angel-rename-region-${TORONTO_ID}`) as HTMLInputElement;
    expect(nameBox.value).toBe("Toronto");
    expect(regionBox.value).toBe("North America");
    expect(nameBox.getAttribute("aria-label")).toBe("Chapter name");
    expect(regionBox.getAttribute("aria-label")).toBe("Region (optional)");

    fireEvent.change(nameBox, { target: { value: "Toronto East" } });
    fireEvent.change(regionBox, { target: { value: "Canada" } });
    fireEvent.click(screen.getByTestId(`mfcrm-angel-rename-save-${TORONTO_ID}`));

    await waitFor(() => expect(callsOf("PATCH", address)).toHaveLength(1));
    expect(callsOf("PATCH", address)[0][2]).toEqual({ name: "Toronto East", region: "Canada" });
    /* The reply is still held: the boxes are open with the typed words, and Save is off. */
    await waitFor(() => expect((screen.getByTestId(`mfcrm-angel-rename-save-${TORONTO_ID}`) as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`) as HTMLInputElement).value).toBe("Toronto East");
    expect((screen.getByTestId(`mfcrm-angel-rename-region-${TORONTO_ID}`) as HTMLInputElement).value).toBe("Canada");
    expect(toastMock).not.toHaveBeenCalled();

    saved = true;
    held.resolve({ chapter: { ...TORONTO, name: "Toronto East", region: "Canada" } });
    await waitFor(() => expect(screen.queryByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`)).toBeNull());
    expect(screen.queryByTestId(`mfcrm-angel-rename-region-${TORONTO_ID}`)).toBeNull();
    expect(toastMock).toHaveBeenCalledWith({ title: "Chapter updated" });
    expect(invalidatedKeys(invalidate)).toContain(JSON.stringify([CHAPTERS]));
    await waitFor(() => expect(text(screen.getByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`).querySelector("td"))).toBe("Toronto East"));
    expect(screen.getByTestId(`mfcrm-angel-rename-${TORONTO_ID}`)).toBeTruthy();
  });

  it("a blank region is sent as no region, and Cancel sends nothing", async () => {
    const address = `${CHAPTERS}/${TORONTO_ID}`;
    route(angelTable({ [`PATCH ${address}`]: { chapter: { ...TORONTO, region: null } } }));
    renderPage();
    fireEvent.click(await screen.findByTestId(`mfcrm-angel-rename-${TORONTO_ID}`));
    fireEvent.change(screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`), { target: { value: "Somewhere else" } });
    fireEvent.click(screen.getByTestId(`mfcrm-angel-rename-cancel-${TORONTO_ID}`));
    expect(screen.queryByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`)).toBeNull();
    expect(callsOf("PATCH", address)).toHaveLength(0);
    expect(toastMock).not.toHaveBeenCalled();
    expect(text(screen.getByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`).querySelector("td"))).toBe("Toronto");

    /* Opened again, the boxes hold the row's own words, not what was typed before Cancel. */
    fireEvent.click(screen.getByTestId(`mfcrm-angel-rename-${TORONTO_ID}`));
    expect((screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`) as HTMLInputElement).value).toBe("Toronto");
    fireEvent.change(screen.getByTestId(`mfcrm-angel-rename-region-${TORONTO_ID}`), { target: { value: "   " } });
    fireEvent.click(screen.getByTestId(`mfcrm-angel-rename-save-${TORONTO_ID}`));
    await waitFor(() => expect(callsOf("PATCH", address)).toHaveLength(1));
    expect(callsOf("PATCH", address)[0][2]).toEqual({ name: "Toronto", region: null });
  });

  const REFUSALS = [
    { name: "a name the server refuses", error: new ApiError(400, "Some of the information was invalid. Please review and try again.", "CHAPTER_NAME_REQUIRED", { error: "CHAPTER_NAME_REQUIRED", message: "CHAPTER_NAME_REQUIRED" }), sentence: "Type a name for the chapter." },
    { name: "a write that was not stored", error: new ApiError(503, "Something went wrong on our side. Please try again.", "WRITE_NOT_DURABLE", { error: "WRITE_NOT_DURABLE" }), sentence: "Nothing was changed. Please try again. If it keeps happening, ask Capavate support." },
    /* The reply holds a code and no sentence. The page says its own not-saved line, not the code. */
    { name: "a chapter that could not be looked up", error: new ApiError(503, "Something went wrong on our side. Please try again.", "LOOKUP_UNAVAILABLE", { error: "LOOKUP_UNAVAILABLE" }), sentence: "Nothing was changed. Please try again. If it keeps happening, ask Capavate support." },
  ] as const;
  for (const refusal of REFUSALS) {
    it(`a refused rename (${refusal.name}) keeps the boxes open with what was typed`, async () => {
      const address = `${CHAPTERS}/${TORONTO_ID}`;
      route(angelTable({ [`PATCH ${address}`]: refusal.error }));
      renderPage();
      fireEvent.click(await screen.findByTestId(`mfcrm-angel-rename-${TORONTO_ID}`));
      fireEvent.change(screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`), { target: { value: "Toronto East" } });
      fireEvent.change(screen.getByTestId(`mfcrm-angel-rename-region-${TORONTO_ID}`), { target: { value: "Canada" } });
      const before = callsOf("GET", CHAPTERS).length;
      fireEvent.click(screen.getByTestId(`mfcrm-angel-rename-save-${TORONTO_ID}`));

      await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
      expect(lastToast()).toEqual({ title: "Not done", description: refusal.sentence, variant: "destructive" });
      /* The code is compared, never shown. */
      expect(refusal.sentence).not.toContain(String(refusal.error.code));
      expect(document.body.textContent ?? "").not.toContain(String(refusal.error.code));
      expect(callsOf("PATCH", address)).toHaveLength(1);
      expect(callsOf("PATCH", address)[0][2]).toEqual({ name: "Toronto East", region: "Canada" });
      await waitFor(() => expect(callsOf("GET", CHAPTERS).length).toBeGreaterThan(before));

      await waitFor(() => expect((screen.getByTestId(`mfcrm-angel-rename-save-${TORONTO_ID}`) as HTMLButtonElement).disabled).toBe(false));
      expect((screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`) as HTMLInputElement).value).toBe("Toronto East");
      expect((screen.getByTestId(`mfcrm-angel-rename-region-${TORONTO_ID}`) as HTMLInputElement).value).toBe("Canada");
      expect(text(screen.getByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`).querySelector("td"))).toBe("Toronto");
    });
  }

  it("a rename of a chapter that was removed elsewhere says so, and the row leaves the page", async () => {
    const address = `${CHAPTERS}/${TORONTO_ID}`;
    let gone = false;
    route(angelTable({
      [`GET ${CHAPTERS}`]: () => ({ chapters: gone ? [ENERGY] : [TORONTO, ENERGY] }),
      [`PATCH ${address}`]: () => {
        gone = true;
        return new ApiError(404, "We couldn’t find what you were looking for.", "CHAPTER_NOT_FOUND", { error: "CHAPTER_NOT_FOUND" });
      },
    }));
    renderPage();
    fireEvent.click(await screen.findByTestId(`mfcrm-angel-rename-${TORONTO_ID}`));
    fireEvent.change(screen.getByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`), { target: { value: "Toronto East" } });
    fireEvent.click(screen.getByTestId(`mfcrm-angel-rename-save-${TORONTO_ID}`));

    await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
    expect(lastToast()).toEqual({
      title: "Not done",
      description: "This chapter has been removed. Refresh the page to see your current chapters.",
      variant: "destructive",
    });
    await waitFor(() => expect(screen.queryByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`)).toBeNull());
    expect(screen.queryByTestId(`mfcrm-angel-rename-name-${TORONTO_ID}`)).toBeNull();
    expect(screen.getByTestId(`mfcrm-angel-chapter-${ENERGY_ID}`)).toBeTruthy();
  });
});

/* -------------------------------------------------------------------- remove */

describe("removing a chapter", () => {
  it("Remove is offered to a managing partner; not to an associate, who still has Rename; not with chapters switched off", async () => {
    route(angelTable());
    renderPage();
    const button = await screen.findByTestId(`mfcrm-angel-remove-${TORONTO_ID}`);
    expect(text(button)).toBe("Remove");
    expect(button.className).toContain("text-rose-700");
    expect(screen.getByTestId(`mfcrm-angel-remove-${ENERGY_ID}`)).toBeTruthy();
    expect(screen.getByTestId(`mfcrm-angel-rename-${TORONTO_ID}`)).toBeTruthy();
    cleanup();

    ROLE.identity = identity("associate");
    route(angelTable());
    renderPage();
    expect(text(await screen.findByTestId(`mfcrm-angel-rename-${TORONTO_ID}`))).toBe("Rename");
    expect(screen.queryByTestId(`mfcrm-angel-remove-${TORONTO_ID}`)).toBeNull();
    expect(screen.queryByTestId(`mfcrm-angel-remove-${ENERGY_ID}`)).toBeNull();
    cleanup();

    ROLE.identity = identity("managing_partner");
    route(angelTable({}, capability({ partnerType: "angel_network", chapterScoping: false })));
    renderPage();
    expect(await screen.findByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`)).toBeTruthy();
    expect(screen.queryByTestId(`mfcrm-angel-remove-${TORONTO_ID}`)).toBeNull();
    expect(screen.queryByTestId(`mfcrm-angel-rename-${TORONTO_ID}`)).toBeNull();
    expect(text(screen.getByTestId("mfcrm-angel-create-gate-reason"))).toBe(
      "Chapters are not included for your firm, so you cannot add or change chapters. Ask Capavate support.",
    );
  });

  it("the window names the chapter and says what happens; a confirmed removal says Chapter removed and refreshes the list", async () => {
    const address = `${CHAPTERS}/${TORONTO_ID}`;
    let removed = false;
    route(angelTable({
      [`GET ${CHAPTERS}`]: () => ({ chapters: removed ? [ENERGY] : [TORONTO, ENERGY] }),
      [`DELETE ${address}`]: () => { removed = true; return { chapter: { ...TORONTO, status: "removed" } }; },
    }));
    const { invalidate } = renderPage();
    fireEvent.click(await screen.findByTestId(`mfcrm-angel-remove-${TORONTO_ID}`));

    const dialog = await screen.findByTestId("mfcrm-angel-remove-dialog");
    expect(within(dialog).getByText("Remove this chapter?")).toBeTruthy();
    expect(text(screen.getByTestId("mfcrm-angel-remove-which"))).toBe("Toronto");
    expect(within(dialog).getByText("What this does")).toBeTruthy();
    expect(text(screen.getByTestId("mfcrm-angel-remove-does"))).toBe("Takes this chapter off your list and off the report.");
    expect(within(dialog).getByText("What stays on record")).toBeTruthy();
    expect(text(screen.getByTestId("mfcrm-angel-remove-stays"))).toBe(
      "Capavate keeps a record that the chapter existed, who removed it, and when. Your founders and their records are not changed.",
    );
    expect(within(dialog).getByText("Can it be undone")).toBeTruthy();
    expect(text(screen.getByTestId("mfcrm-angel-remove-undo"))).toBe(
      "Not from this screen. You can add a new chapter with the same name and enter its carry rate again.",
    );
    expect(text(screen.getByTestId("mfcrm-angel-remove-confirm"))).toBe("Remove chapter");
    expect(text(screen.getByTestId("mfcrm-angel-remove-cancel"))).toBe("Keep it");
    expect(text(dialog)).not.toContain(TORONTO_ID);
    expect(callsOf("DELETE", address)).toHaveLength(0);

    invalidate.mockClear();
    fireEvent.click(screen.getByTestId("mfcrm-angel-remove-confirm"));
    await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
    expect(callsOf("DELETE", address)).toHaveLength(1);
    expect(lastToast()).toEqual({ title: "Chapter removed", description: "The chapter was taken off your list." });
    expect(invalidatedKeys(invalidate)).toContain(JSON.stringify([CHAPTERS]));
    await waitFor(() => expect(screen.queryByTestId("mfcrm-angel-remove-dialog")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`)).toBeNull());
    expect(screen.getByTestId(`mfcrm-angel-chapter-${ENERGY_ID}`)).toBeTruthy();
  });

  it("Keep it closes the window and sends nothing", async () => {
    const address = `${CHAPTERS}/${TORONTO_ID}`;
    route(angelTable());
    renderPage();
    fireEvent.click(await screen.findByTestId(`mfcrm-angel-remove-${TORONTO_ID}`));
    fireEvent.click(await screen.findByTestId("mfcrm-angel-remove-cancel"));
    await waitFor(() => expect(screen.queryByTestId("mfcrm-angel-remove-dialog")).toBeNull());
    expect(callsOf("DELETE", address)).toHaveLength(0);
    expect(toastMock).not.toHaveBeenCalled();
    expect(screen.getByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`)).toBeTruthy();
  });

  const IN_USE_SENTENCE = (count: number) =>
    `This chapter is still in use. Founders filed under it: ${count}. File them under another chapter first (add one if you have only this chapter), then remove this one. Nothing was changed.`;
  const OUTCOMES: ReadonlyArray<{
    name: string; reply: unknown; title: string; description: string; staysOpen: boolean;
  }> = [
    {
      name: "409 with a count of two: the sentence with the number",
      reply: new ApiError(409, "That action conflicts with the current state. Refresh and try again.", "CHAPTER_IN_USE", { error: "CHAPTER_IN_USE", inUseCount: 2 }),
      title: "Not done", description: IN_USE_SENTENCE(2), staysOpen: false,
    },
    {
      name: "409 with no count: the shared line and no number",
      reply: new ApiError(409, "That action conflicts with the current state. Refresh and try again.", "CHAPTER_IN_USE", { error: "CHAPTER_IN_USE" }),
      title: "Not done", description: "This was not done. Nothing was changed.", staysOpen: true,
    },
    {
      name: "403 chapters switched off: the switched-off sentence",
      reply: new ApiError(403, "You don’t have permission to do that.", "CHAPTER_SCOPING_REQUIRED", { error: "CHAPTER_SCOPING_REQUIRED", message: "Capability chapterScoping required (fail-closed)." }),
      title: "Not done",
      description: "Chapters are not included for your firm, so you cannot add or change chapters. Ask Capavate support.",
      staysOpen: false,
    },
    {
      name: "404: not available",
      reply: new ApiError(404, "We couldn’t find what you were looking for.", "CHAPTER_NOT_FOUND", { error: "CHAPTER_NOT_FOUND" }),
      title: "Not available", description: "This record isn't available here. Refresh the page to see the current list.", staysOpen: false,
    },
    {
      name: "503 not stored: not saved, and the window stays open",
      reply: new ApiError(503, "Something went wrong on our side. Please try again.", "WRITE_NOT_DURABLE", { error: "WRITE_NOT_DURABLE" }),
      title: "Not saved", description: "Nothing was changed. Please try again. If it keeps happening, contact Capavate support.", staysOpen: true,
    },
    {
      name: "503 the chapter could not be looked up: nothing was changed, in the page's own not-saved line",
      reply: new ApiError(503, "Something went wrong on our side. Please try again.", "LOOKUP_UNAVAILABLE", { error: "LOOKUP_UNAVAILABLE" }),
      title: "Not done", description: "Nothing was changed. Please try again. If it keeps happening, ask Capavate support.", staysOpen: false,
    },
    {
      name: "the lookup code on a status other than 503: could not confirm",
      reply: new ApiError(500, "Something went wrong on our side. Please try again.", "LOOKUP_UNAVAILABLE", { error: "LOOKUP_UNAVAILABLE" }),
      title: "We couldn't confirm the change", description: "Refresh and check before trying again.", staysOpen: false,
    },
    {
      name: "a reply that names another chapter: could not confirm",
      reply: { chapter: { ...ENERGY, status: "removed" } },
      title: "We couldn't confirm the change", description: "Refresh and check before trying again.", staysOpen: false,
    },
    {
      name: "a reply for the same chapter that does not say removed: could not confirm",
      reply: { chapter: { ...TORONTO, status: "active" } },
      title: "We couldn't confirm the change", description: "Refresh and check before trying again.", staysOpen: false,
    },
  ];
  for (const outcome of OUTCOMES) {
    it(`a removal answered with ${outcome.name}; the list is refreshed`, async () => {
      const address = `${CHAPTERS}/${TORONTO_ID}`;
      route(angelTable({ [`DELETE ${address}`]: outcome.reply }));
      const { invalidate } = renderPage();
      fireEvent.click(await screen.findByTestId(`mfcrm-angel-remove-${TORONTO_ID}`));
      const confirm = await screen.findByTestId("mfcrm-angel-remove-confirm");
      const before = callsOf("GET", CHAPTERS).length;
      invalidate.mockClear();
      fireEvent.click(confirm);

      await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
      expect(callsOf("DELETE", address)).toHaveLength(1);
      const shown = lastToast()!;
      expect(shown.title).toBe(outcome.title);
      expect(shown.description).toBe(outcome.description);
      expect(shown.variant).toBe(outcome.staysOpen ? "destructive" : undefined);
      expect(String(shown.description)).not.toContain(TORONTO_ID);
      expect(String(shown.description)).not.toContain("fail-closed");

      expect(invalidatedKeys(invalidate)).toContain(JSON.stringify([CHAPTERS]));
      await waitFor(() => expect(callsOf("GET", CHAPTERS).length).toBeGreaterThan(before));
      if (outcome.staysOpen) {
        expect(screen.getByTestId("mfcrm-angel-remove-dialog")).toBeTruthy();
        expect((screen.getByTestId("mfcrm-angel-remove-confirm") as HTMLButtonElement).disabled).toBe(false);
      } else {
        await waitFor(() => expect(screen.queryByTestId("mfcrm-angel-remove-dialog")).toBeNull());
      }
      expect(screen.getByTestId(`mfcrm-angel-chapter-${TORONTO_ID}`)).toBeTruthy();

      /* The code the server answered with is compared, never shown: not in the message, not on the page. */
      const said = `${String(shown.title)} ${String(shown.description)}`;
      const onScreen = document.body.textContent ?? "";
      for (const code of ["CHAPTER_IN_USE", "CHAPTER_SCOPING_REQUIRED", "CHAPTER_NOT_FOUND", "WRITE_NOT_DURABLE", "LOOKUP_UNAVAILABLE"]) {
        expect(said, `the message does not hold ${code}`).not.toContain(code);
        expect(onScreen, `the page does not hold ${code}`).not.toContain(code);
      }
    });
  }

  it("the sentence for a chapter in use holds the count, the advice and the assurance, and the shared line holds no number", () => {
    expect(IN_USE_SENTENCE(2)).toContain("Founders filed under it: 2.");
    expect(IN_USE_SENTENCE(2)).toContain("(add one if you have only this chapter)");
    expect(IN_USE_SENTENCE(2)).toContain("Nothing was changed.");
    expect("This was not done. Nothing was changed.").not.toMatch(/\d/);
    const seed = readSrc("client/src/lib/partnerCopy.waveG.generated.ts");
    expect(seed).toContain(IN_USE_SENTENCE(0).replace("0", "{count}"));
  });
});

/* ------------------------------------------------------------ the page's words */

describe("the page's words are approved lines, with the bundled words behind them", () => {
  const KEY = "partner.workspace.firm_tools.angel.chapters";
  const record = (title: string, body: string) => ({
    body, title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2,
  });

  it("an approved line replaces the bundled words of the same line, and only of that line", async () => {
    route(angelTable({
      [`GET ${GUIDANCE}`]: (url: string) => {
        const keys = decodeURIComponent(new URL(url, "http://local.test").searchParams.get("keys") ?? "").split(",");
        const records: Record<string, unknown> = {};
        if (keys.includes(KEY)) records[KEY] = record("The groups of your network", "A group is whatever your network calls one.");
        return { ok: true, records, missing: keys.filter((k) => !(k in records)) };
      },
    }));
    renderPage();
    const card = await screen.findByTestId("mfcrm-angel-chapters");
    await waitFor(() => expect(text(card)).toContain("The groups of your network"));
    expect(text(card)).toContain("A group is whatever your network calls one.");
    expect(text(card)).not.toContain("Your chapters");
    expect(text(card)).not.toContain("A chapter is a group inside your network");
    /* Every other line still shows its bundled words. */
    expect(text(screen.getByTestId("mfcrm-angel-create"))).toContain("Add a chapter");
    expect(text(screen.getByTestId("page-title"))).toBe("Firm Tools");

    const asked = guidanceCalls();
    expect(asked.length).toBeGreaterThan(0);
    for (const c of asked) {
      const params = new URL(String(c[1]), "http://local.test").searchParams;
      expect(params.get("audience")).toBe("partner");
      for (const k of (params.get("keys") ?? "").split(",")) expect(k.startsWith("partner.workspace.")).toBe(true);
    }
    expect(asked.some((c) => (new URL(String(c[1]), "http://local.test").searchParams.get("keys") ?? "").split(",").includes(KEY))).toBe(true);
  });

  it("when the lines cannot be read the bundled words are shown", async () => {
    route(angelTable({ [`GET ${GUIDANCE}`]: new ApiError(500, "Something went wrong on our side. Please try again.", null, null) }));
    renderPage();
    const card = await screen.findByTestId("mfcrm-angel-chapters");
    await waitFor(() => expect(guidanceCalls().length).toBeGreaterThan(0));
    expect(text(card)).toContain("Your chapters");
    expect(text(card)).toContain(
      "A chapter is a group inside your network, usually a city or a sector. Example: Toronto, or Energy. It is your own label. It is not a Capavate Collective chapter and it is not a fund. Only a managing partner can remove a chapter.",
    );
    expect(text(screen.getByTestId("mfcrm-angel-create-name-hint"))).toBe("The name your team uses. Example: Toronto.");
    expect(text(screen.getByTestId("mfcrm-angel-create-region-hint"))).toBe("Where the chapter is based. Example: North America.");
    expect(document.body.textContent ?? "").not.toContain("partner.workspace.");
  });

  it("no line is requested while the partner is not yet known; the request is made once the partner is known", async () => {
    ROLE.ready = false;
    ROLE.identity = null;
    route(angelTable({ [`GET ${GUIDANCE}`]: { ok: true, records: {}, missing: [] } }));
    const client = makeClient();
    const view = render(page(client));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceCalls()).toHaveLength(0);
    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("page-title")).toBeNull();

    ROLE.ready = true;
    ROLE.identity = identity("managing_partner");
    view.rerender(page(client));
    expect(text(await screen.findByTestId("page-title"))).toBe("Firm Tools");
    await waitFor(() => expect(guidanceCalls().length).toBeGreaterThan(0));
  });
});

/* ------------------------------------------------- accounting and law readers */

describe("the accounting and law tools read as before, with the bundled words", () => {
  it("accounting: the pending totals are shown by currency under their approved heading", async () => {
    route({
      [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "accounting", paysOnBehalf: true }) },
      "GET /api/partner/me/mfcrm/acct/rebill": {
        rebills: [
          { id: "r_jpy", company_id: "co_1", description: "Filing fee", amount_minor: 5000, currency: "JPY", status: "pending", incurred_at: null },
          { id: "r_usd", company_id: "co_1", description: "Courier", amount_minor: 5000, currency: "USD", status: "pending", incurred_at: null },
          { id: "r_paid", company_id: "co_1", description: "Notary", amount_minor: 900, currency: "USD", status: "billed", incurred_at: null },
        ],
      },
      "GET /api/partner/me/mfcrm/acct/custody": { custody: [] },
    });
    renderPage();
    const totals = await screen.findByTestId("mfcrm-acct-rebill-pending-totals");
    expect(text(totals)).toContain("Pending, by currency:");
    expect(text(screen.getByTestId("mfcrm-acct-rebill-pending-JPY"))).toBe("¥5,000");
    expect(text(screen.getByTestId("mfcrm-acct-rebill-pending-USD"))).toBe("$50.00");
    expect(screen.queryByTestId("mfcrm-acct-rebill-pending-none")).toBeNull();
    expect(text(screen.getByTestId("mfcrm-acct-custody-empty"))).not.toBe("");
    cleanup();

    route({
      [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "accounting", paysOnBehalf: true }) },
      "GET /api/partner/me/mfcrm/acct/rebill": {
        rebills: [{ id: "r_paid", company_id: "co_1", description: "Notary", amount_minor: 900, currency: "USD", status: "billed", incurred_at: null }],
      },
      "GET /api/partner/me/mfcrm/acct/custody": { custody: [] },
    });
    renderPage();
    expect(text(await screen.findByTestId("mfcrm-acct-rebill-pending-none"))).toBe("none pending");
    expect(text(screen.getByTestId("mfcrm-acct-rebill-pending-totals"))).toContain("Pending, by currency:");
  });

  it("law: the conflict list shows each conflict with its status in words and the Resolve button for an open one", async () => {
    route({
      [`GET ${CAPABILITY}`]: { capability: capability({ partnerType: "law" }) },
      "GET /api/partner/me/mfcrm/law/matters": { matters: [] },
      "GET /api/partner/me/mfcrm/law/conflicts": {
        conflicts: [
          { id: "cf_open", company_id: "co_acme_robotics", matter_id: null, conflict_code: "ADVERSE_PARTY", counterparty: "Globex", status: "open" },
          { id: "cf_done", company_id: "co_cedar_health", matter_id: null, conflict_code: "FORMER_CLIENT", counterparty: null, status: "resolved" },
        ],
      },
    });
    renderPage();
    const table = await screen.findByTestId("mfcrm-law-conflicts-table");
    expect(Array.from(table.querySelectorAll("th")).map((th) => text(th))).toEqual(["Company", "Code", "Counterparty", "Status", ""]);
    expect(text(screen.getByTestId("mfcrm-law-conflict-status-cf_open"))).toBe("Open");
    expect(text(screen.getByTestId("mfcrm-law-conflict-status-cf_done"))).toBe("Resolved");
    expect(text(screen.getByTestId("mfcrm-law-conflict-resolve-cf_open"))).toBe("Resolve");
    expect(screen.queryByTestId("mfcrm-law-conflict-resolve-cf_done")).toBeNull();
    const card = screen.getByTestId("mfcrm-law-conflicts");
    expect(text(card)).toContain("Conflict list");
    expect(text(card)).toContain("Your firm notes a conflict here, and a person at your firm resolves it. Noting a conflict never blocks a matter.");
    expect(text(screen.getByTestId("mfcrm-law-conflict-cf_open"))).toContain("Globex");
    expect(text(table)).not.toContain("co_acme_robotics");
  });
});
