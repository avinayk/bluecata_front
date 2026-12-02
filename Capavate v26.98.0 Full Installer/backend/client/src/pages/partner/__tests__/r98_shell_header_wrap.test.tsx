/**
 * Release 26.98.0, wave 4 part A, item S10: on a phone the header row of every partner page wraps, and a name of
 * one long word that cannot break, as an email address is, is broken inside the word so that it stays in the row.
 * From 640 pixels nothing changes.
 *
 * The shell hands the shared header four classes and gives the element that shows the signed-in person's name
 * one class. A test of this kind reads the classes; the widths themselves are measured on the built pages by the
 * release's pictures.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { PartnerShell } from "@/components/partner/PartnerShell";
import { PageHeader } from "@/components/ui/page-header";

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/** The firm's profile, of a kind for which the shell draws its third badge. */
const CAPABILITY = {
  partnerId: "p_r98_shell",
  partnerType: "law",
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
};

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && String(url).split("?")[0] === "/api/partner/me/mfcrm/capability") return jsonResponse({ capability: CAPABILITY });
    throw new Error(`no stand-in for ${method} ${url}`);
  });
});
afterEach(() => {
  cleanup();
});

function drawAt(ui: React.ReactElement) {
  const { hook } = memoryLocation({ path: "/collective/partner/dashboard", static: false, record: true });
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        queryFn: async ({ queryKey }) => (await apiRequestMock("GET", queryKey.filter((k) => typeof k === "string").join("/").replace(/\/+/g, "/"))).json(),
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <Router hook={hook}>
        <TooltipProvider>{ui}</TooltipProvider>
      </Router>
    </QueryClientProvider>,
  );
}

const LONG_NAME = "a.very.long.address.of.one.word@a-long-firm-name.example";
function drawShell(name = "Pat Manager") {
  return drawAt(
    <PartnerShell title="Dashboard" tier="builder" subRole="managing_partner" partnerName={name}>
      <div data-testid="r98-page-body">the page</div>
    </PartnerShell>,
  );
}

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
/** The four classes the shell hands the shared header, in the order of the wave file. */
const FOUR = ["[&>div]:flex-wrap", "sm:[&>div]:flex-nowrap", "[&>div>div:last-child]:flex-wrap", "sm:[&>div>div:last-child]:flex-nowrap"];
const NAME_CLASSES = ["text-sm", "font-medium", "text-[var(--cv-color-text)]", "max-sm:[overflow-wrap:anywhere]"];
const breaksInsideAWord = (c: string) => c.includes("overflow-wrap") || /(^|:)break-/.test(c);

describe("the header of a partner page", () => {
  it("the header drawn by the shell carries the four classes, exactly", async () => {
    drawShell();
    await screen.findByTestId("partner-persona-badge");
    const header = screen.getByTestId("page-header");
    expect(screen.getByTestId("partner-page-header").firstElementChild).toBe(header);
    expect(classes(header)).toEqual(["cv-page-header", ...FOUR]);
    /* The classes reach the row as the header's direct child, and the group on the right as the row's last child. */
    expect(header.children.length).toBe(1);
    const rowEl = header.children[0];
    expect(rowEl.tagName).toBe("DIV");
    expect(classes(rowEl)).toEqual(["flex", "items-start", "justify-between", "gap-4"]);
    expect(rowEl.children.length).toBe(2);
    const group = rowEl.lastElementChild as Element;
    expect(group.tagName).toBe("DIV");
    expect(classes(group)).toEqual(["flex", "items-center", "gap-2"]);
    expect(group.contains(screen.getByTestId("partner-name"))).toBe(true);
  });

  it("the title, the person's name and the three badges are all drawn, in today's order, with their test ids", async () => {
    drawShell();
    await screen.findByTestId("partner-persona-badge");
    const header = screen.getByTestId("page-header");
    const ids = Array.from(header.querySelectorAll("[data-testid]")).map((el) => el.getAttribute("data-testid"));
    expect(ids).toEqual(["page-title", "partner-name", "partner-tier-badge", "partner-subrole-badge", "partner-persona-badge"]);
    expect(screen.getByTestId("page-title").textContent).toBe("Dashboard");
    expect(header.querySelector("h1")?.textContent).toBe("Dashboard");
    expect(header.querySelector("p")?.textContent).toBe("Partner workspace");
    expect(screen.getByTestId("partner-name").textContent).toBe("Pat Manager");
    const group = header.children[0].lastElementChild as Element;
    expect(Array.from(group.children).map((el) => el.getAttribute("data-testid"))).toEqual([
      "partner-name",
      "partner-tier-badge",
      "partner-subrole-badge",
      "partner-persona-badge",
    ]);
    for (const id of ["partner-tier-badge", "partner-subrole-badge", "partner-persona-badge"]) {
      expect((screen.getByTestId(id).textContent ?? "").trim().length, id).toBeGreaterThan(0);
    }
    expect(screen.getByTestId("r98-page-body").textContent).toBe("the page");
  });

  it("a shared header drawn without the property carries none of the four classes", () => {
    drawAt(<PageHeader title="Another page" subtitle="Drawn by another file" actions={<span data-testid="r98-other-actions">an action</span>} />);
    const header = screen.getByTestId("page-header");
    expect(classes(header)).toEqual(["cv-page-header"]);
    for (const c of FOUR) expect(header.outerHTML).not.toContain(c);
    expect(classes(header.children[0])).toEqual(["flex", "items-start", "justify-between", "gap-4"]);
    expect(classes(screen.getByTestId("r98-other-actions").parentElement as Element)).toEqual(["flex", "items-center", "gap-2"]);
  });

  it("the element that shows the name carries today's three classes and the one phone-only class, exactly and in that order, and holds the name as its only text", async () => {
    drawShell(LONG_NAME);
    await screen.findByTestId("partner-persona-badge");
    const name = screen.getByTestId("partner-name");
    expect(name.tagName).toBe("SPAN");
    expect(classes(name)).toEqual(NAME_CLASSES);
    expect(name.getAttribute("class")).toBe(NAME_CLASSES.join(" "));
    expect(name.textContent).toBe(LONG_NAME);
    expect(name.childNodes.length).toBe(1);
    expect(name.childNodes[0].nodeType).toBe(Node.TEXT_NODE);
    expect(name.children.length).toBe(0);
  });

  it("no other element inside the shell's header carries a class that breaks inside a word", async () => {
    drawShell(LONG_NAME);
    await screen.findByTestId("partner-persona-badge");
    const header = screen.getByTestId("page-header");
    const name = screen.getByTestId("partner-name");
    const title = screen.getByTestId("page-title");
    const heading = title.parentElement as Element;
    expect(heading.tagName).toBe("H1");
    const subtitle = header.querySelector("p") as Element;
    expect(subtitle.textContent).toBe("Partner workspace");
    const named: Array<[string, Element]> = [
      ["the title", title],
      ["the heading around it", heading],
      ["the subtitle", subtitle],
      ["the tier badge", screen.getByTestId("partner-tier-badge")],
      ["the role badge", screen.getByTestId("partner-subrole-badge")],
      ["the third badge", screen.getByTestId("partner-persona-badge")],
    ];
    for (const [label, el] of named) expect(classes(el).filter(breaksInsideAWord), label).toEqual([]);
    /* And nothing else in the header, the header itself included. */
    for (const el of [header, ...Array.from(header.querySelectorAll("*"))]) {
      if (el === name) continue;
      expect(classes(el).filter(breaksInsideAWord), el.outerHTML.slice(0, 80)).toEqual([]);
    }
    expect(classes(name).filter(breaksInsideAWord)).toEqual(["max-sm:[overflow-wrap:anywhere]"]);
  });

  it("the name's class list holds no sm: class and no second max- class, so the phone-only rule is one class", async () => {
    drawShell(LONG_NAME);
    await screen.findByTestId("partner-persona-badge");
    const list = classes(screen.getByTestId("partner-name"));
    expect(list.filter((c) => c.startsWith("sm:"))).toEqual([]);
    expect(list.filter((c) => c.startsWith("max-"))).toEqual(["max-sm:[overflow-wrap:anywhere]"]);
    expect(list.filter((c) => /^(md|lg|xl|2xl):/.test(c))).toEqual([]);
  });
});
