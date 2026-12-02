/**
 * Release 26.98.0 · the note shown where money is recorded on a wound-down vehicle.
 *
 * A wound-down vehicle still accepts a commitment, a capital call and a distribution. The note says so, with an
 * example, above each control that records such money: on the LPs tab and the Distributions tab of the tabbed
 * vehicle page, and in the managed distribution form of the Administration tab. On a vehicle that is not wound
 * down it is drawn nowhere. It always stands outside the money confirmation statement.
 *
 * The real components are rendered. Only the transport is replaced. The three blocks of the older vehicle page are
 * held by `client/src/pages/partner/__tests__/r98_older_page_money_note.test.tsx`.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join, relative } from "node:path";
import { SpvDetailTabs, type SpvDetail } from "../SpvDetailTabs";
import { WoundDownMoneyNote } from "../WoundDownMoneyNote";
import DistributionPanel from "../managed/DistributionPanel";
import AdministrationTabShell from "../managed/AdministrationTabShell";
import type { AdminPanelProps } from "../managed/adminPanelSlots";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const calls = vi.hoisted(() => [] as Array<{ method: string; url: string }>);
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) => ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body });
  return {
    ...actual,
    apiRequest: async (method: string, url: string) => {
      calls.push({ method, url });
      /* No approved record is served, so every reader shows the wording the release stores. */
      if (url.startsWith("/api/guidance")) {
        const keys = (new URL(url, "http://fixture").searchParams.get("keys") ?? "").split(",").filter(Boolean);
        return json({ ok: true, records: {}, missing: keys });
      }
      if (method === "GET" && url.endsWith("/waterfall")) {
        return json({
          waterfallVersion: "v2", basis: "whole_spv", vehicleName: "Recorded vehicle", currency: "USD",
          legalForm: "delaware_llc", terms: {}, sequence: { steps: [] }, readiness: null, elections: [], distributions: [],
        });
      }
      if (url.includes("/capabilities")) return json({ role: "sponsor", appointmentId: null, capabilities: [], sponsorOnly: [] });
      return json({});
    },
  };
});

const KEY = "partner.workspace.vehicle.wound_down.money_note";
const TITLE = PARTNER_WAVE_H_SEED[KEY].title;
const BODY = PARTNER_WAVE_H_SEED[KEY].body;
const SPV = "spv_98000000000000a4";
const guidanceCalls = () => calls.filter((c) => c.url.startsWith("/api/guidance") && c.url.includes("vehicle.wound_down.money_note"));

function withClient(node: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
}

function vehicle(status: string, archivedAt: string | null): SpvDetail {
  return {
    spv: {
      status, archivedAt, jurisdiction: "delaware", lpVisibility: "own_only", closeDate: null,
      targetRaiseMinor: 100_000_00, terms: { vintage: 2026 }, revisionHash: null, updatedAt: null,
    },
    mandate: { mode: "deal_specific", sector: ["Fintech"], geography: ["United States"], stage: ["seed"] },
    fees: [], subscriptions: [], register: [],
    deployments: [], distributions: [], documents: [], transfers: [], capitalAccounts: [],
    closeSummary: { confirmedCount: 0, confirmedMinor: 0, targetMinor: 100_000_00, underTarget: true, shortfallMinor: 100_000_00, suggestedTargetMinor: 0, note: "" },
  } as unknown as SpvDetail;
}
const WOUND_DOWN = () => vehicle("wound_down", "2026-06-30T00:00:00.000Z");
const OPEN = () => vehicle("open", null);

function mountTabs(detail: SpvDetail, canWrite: boolean) {
  const utils = withClient(<SpvDetailTabs spvId={SPV} detail={detail} currency="USD" canWrite={canWrite} onChanged={vi.fn()} />);
  /* An inactive tab's panel is not mounted, so each tab is really opened. */
  const open = (tab: "lps" | "distributions") => {
    const trigger = utils.container.querySelector<HTMLElement>(`[data-testid="spv-tab-${tab}"]`)!;
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
  };
  return { ...utils, open };
}

const notesOnPage = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid*="wound-down-money-note"]'));
const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const widthClasses = (el: Element) => Array.from(el.classList).filter((c) => /^(?:w|min-w|max-w)-/.test(c) || c === "whitespace-nowrap");

beforeEach(() => { calls.length = 0; });
afterEach(() => cleanup());

describe("the note itself", () => {
  it("1. with `show` false it draws nothing and asks for no text", async () => {
    const { container } = withClient(<WoundDownMoneyNote show={false} look="tab" testId="note-under-test" />);
    await act(async () => { await Promise.resolve(); });
    expect(container.innerHTML).toBe("");
    expect(guidanceCalls()).toEqual([]);
  });

  it("2. with `show` true it draws the title and the whole body, for each of the three looks", () => {
    expect(TITLE).toBe("Recording money after a wind-down");
    expect(BODY).toBe(
      "This vehicle is wound down. You can still record money that comes in or goes out afterwards, so its records stay complete. Example: the vehicle was wound down in June. In September, USD 20,000 held in escrow from the sale of its shares is released, and you record it as a distribution. A late tax refund is recorded the same way. A final bill that investors must cover is recorded as a capital call. The usual checks still apply.",
    );
    for (const look of ["tab", "page", "panel"] as const) {
      withClient(<WoundDownMoneyNote show look={look} testId="note-under-test" />);
      const note = screen.getByTestId("note-under-test");
      expect(note.getAttribute("role")).toBe("note");
      expect(note.children).toHaveLength(2);
      expect(note.children[0].textContent).toBe(TITLE);
      expect(note.children[1].textContent).toBe(BODY);
      /* Nothing is folded away: no summary element and no control stands in the note. */
      expect(note.querySelector("details, summary, button")).toBeNull();
      cleanup();
    }
  });
});

describe("the tabbed vehicle page", () => {
  it("3. wound down, a seat that may write: one note on the LPs tab and one on the Distributions tab, each before its control, and the controls are still there", () => {
    const view = mountTabs(WOUND_DOWN(), true);
    view.open("lps");
    expect(notesOnPage().map((n) => n.getAttribute("data-testid"))).toEqual(["spv-wound-down-money-note-lps"]);
    const lpsNote = screen.getByTestId("spv-wound-down-money-note-lps");
    expect(lpsNote.children[0].textContent).toBe(TITLE);
    expect(lpsNote.children[1].textContent).toBe(BODY);
    const subscribe = screen.getByTestId("spv-subscription-add");
    expect(lpsNote.nextElementSibling).toBe(subscribe);
    expect(screen.getByTestId("spv-subscription-add-open").textContent).toBe("Add LP subscription");

    view.open("distributions");
    expect(notesOnPage().map((n) => n.getAttribute("data-testid"))).toEqual(["spv-wound-down-money-note-distributions"]);
    const distNote = screen.getByTestId("spv-wound-down-money-note-distributions");
    expect(distNote.children[1].textContent).toBe(BODY);
    const record = screen.getByTestId("spv-distribution-record");
    expect(isBefore(distNote, record)).toBe(true);
    expect(distNote.parentElement).toBe(record.parentElement);
    expect(screen.getByTestId("spv-distribution-record-open").textContent).toBe("Record distribution");
    /* The note is outside the control it stands above. */
    expect(record.contains(distNote)).toBe(false);
    expect(subscribe.contains(lpsNote)).toBe(false);
  });

  it("4. wound down, a read-only seat: no note and no control", () => {
    const view = mountTabs(WOUND_DOWN(), false);
    view.open("lps");
    expect(notesOnPage()).toEqual([]);
    expect(screen.queryByTestId("spv-subscription-add")).toBeNull();
    view.open("distributions");
    expect(notesOnPage()).toEqual([]);
    expect(screen.queryByTestId("spv-distribution-record")).toBeNull();
    expect(guidanceCalls()).toEqual([]);
  });

  it("5. an open vehicle: no note, the controls as before, and the text is not asked for", async () => {
    const view = mountTabs(OPEN(), true);
    view.open("lps");
    expect(notesOnPage()).toEqual([]);
    expect(screen.getByTestId("spv-subscription-add")).toBeTruthy();
    view.open("distributions");
    expect(notesOnPage()).toEqual([]);
    expect(screen.getByTestId("spv-distribution-record")).toBeTruthy();
    await act(async () => { await Promise.resolve(); });
    expect(guidanceCalls()).toEqual([]);
  });
});

describe("the managed distribution form", () => {
  it("6. with `vehicleWoundDown` true the note is the first element of the form and outside the confirmation statement; absent or false, there is no note", async () => {
    withClient(<DistributionPanel spvId={SPV} canWrite vehicleWoundDown />);
    const form = await screen.findByTestId("distribution-record-form");
    const note = screen.getByTestId("distribution-wound-down-money-note");
    expect(form.firstElementChild).toBe(note);
    expect(note.children[0].textContent).toBe(TITLE);
    expect(note.children[1].textContent).toBe(BODY);
    expect(note.nextElementSibling?.tagName).toBe("FIELDSET");
    const statement = screen.getByTestId("w211-panel-waterfall-v2");
    expect(statement.contains(note)).toBe(false);
    expect(statement.textContent).not.toContain(BODY);
    expect(isBefore(note, statement)).toBe(true);
    cleanup();

    for (const node of [<DistributionPanel spvId={SPV} canWrite />, <DistributionPanel spvId={SPV} canWrite vehicleWoundDown={false} />]) {
      withClient(node);
      const plain = await screen.findByTestId("distribution-record-form");
      expect(screen.queryByTestId("distribution-wound-down-money-note")).toBeNull();
      expect(plain.firstElementChild?.tagName).toBe("FIELDSET");
      cleanup();
    }
  });

  it("7. the shell passes the property to the panel", () => {
    const Probe = (props: AdminPanelProps) => <div data-testid="probe">{String(props.vehicleWoundDown)}</div>;
    withClient(<AdministrationTabShell spvId={SPV} canWrite vehicleWoundDown slots={{ distributions: Probe }} />);
    expect(screen.getByTestId("probe").textContent).toBe("true");
    cleanup();
    withClient(<AdministrationTabShell spvId={SPV} canWrite vehicleWoundDown={false} slots={{ distributions: Probe }} />);
    expect(screen.getByTestId("probe").textContent).toBe("false");
    cleanup();
    withClient(<AdministrationTabShell spvId={SPV} canWrite slots={{ distributions: Probe }} />);
    expect(screen.getByTestId("probe").textContent).toBe("undefined");
  });
});

describe("layout and source", () => {
  it("8. at 1280 and at 360 pixels the note is in the document and holds no fixed width", () => {
    const widthBefore = window.innerWidth;
    try {
      for (const width of [1280, 360]) {
        act(() => {
          Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
          window.dispatchEvent(new Event("resize"));
        });
        for (const look of ["tab", "page", "panel"] as const) {
          withClient(<WoundDownMoneyNote show look={look} testId="note-under-test" />);
          const note = screen.getByTestId("note-under-test");
          expect(document.body.contains(note)).toBe(true);
          expect(widthClasses(note)).toEqual([]);
          for (const child of Array.from(note.children)) expect(widthClasses(child)).toEqual([]);
          expect(note.style.width).toBe("");
          expect(note.style.minWidth).toBe("");
          cleanup();
        }
        const view = mountTabs(WOUND_DOWN(), true);
        view.open("lps");
        expect(document.body.contains(screen.getByTestId("spv-wound-down-money-note-lps"))).toBe(true);
        cleanup();
      }
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: widthBefore });
    }
  });

  it("9. source: the note is the only reader of its line, and the money confirmation statement does not hold it", () => {
    const root = resolve(__dirname, "../../../../..");
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return name === "__tests__" || name === "node_modules" ? [] : walk(path);
      return /\.(?:ts|tsx)$/.test(name) ? [path] : [];
    });
    const holders = [...walk(join(root, "client/src")), ...walk(join(root, "shared"))]
      .filter((path) => readFileSync(path, "utf8").includes("vehicle.wound_down.money_note"))
      .map((path) => relative(root, path).split("\\").join("/"))
      .sort();
    /* The generated copy of the stored lines holds the key; the note is the one file that reads it. */
    expect(holders).toEqual(["client/src/components/partner/WoundDownMoneyNote.tsx", "client/src/lib/partnerCopy.waveH.generated.ts"]);
    const statementSource = readFileSync(join(root, "shared/wave211MoneyEventAttestation.ts"), "utf8");
    expect(statementSource).not.toContain("wound down");
    expect(statementSource).not.toContain("wound-down");
    expect(statementSource).not.toContain("wind-down");
    expect(statementSource).not.toContain(BODY.slice(0, 40));
  });
});
