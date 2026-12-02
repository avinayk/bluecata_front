/**
 * Partner Integration API hub · Wave 3 · Group B · items 3 and 5: the read-only modes of the founder pages
 * (W3_INTERFACES section 6, AM-API-46).
 *
 * The production pages are mounted as they are, with the real router and the real session and company hooks;
 * the only fake is `fetch`. For each page:
 *   - with `readOnly`, every control of the ordinary page is still on the page (none removed), each control
 *     that writes is disabled, no other control is disabled by the mode, the lock explains why, and no request
 *     that is not a read is made;
 *   - without the prop, and with `readOnly={false}`, the page is byte for byte the same, shows no lock and never
 *     asks for the access profile.
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { Route, Router } from "wouter";
import Rounds from "../Rounds";
import RoundDetail from "../RoundDetail";
import CapTable from "../CapTable";
import ExitWaterfall from "../ExitWaterfall";
import ApplyToCollective from "../ApplyToCollective";
import { PARTNER_INTAKE_LOCK_ROUNDS, PARTNER_INTAKE_NETWORK_NOTICE } from "@shared/partnerIntakeGuidance";
import {
  COMPANY, COMPANY_NAME, NETWORK, accessReads, installFetch, json, mount, resetServer, server, settle, writes,
} from "./api_w3_b_harness";

class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

const ROUND = "rnd_w3b_open";
const ARCHIVED = "rnd_w3b_archived";
const INV = "inv_w3b_1";
const SOFT = "sc_w3b_1";
const BOOK_UNAVAILABLE = { determined: false, refusal: "no_rows_on_record", statement: "No money is recorded in this round's subscription book." };

function round(id: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id, companyId: COMPANY, company: COMPANY_NAME, name: `Round ${id}`, type: "seed", instrument: "preferred",
    state: "active", archivedAt: null, currency: "USD", targetAmount: 600_000, raisedAmount: 0,
    preMoney: 2_000_000, postMoney: 2_600_000, pricePerShare: 1, minTicket: 10_000, closeDate: "2027-12-31",
    termsSummary: "", createdAt: "2026-09-01T00:00:00.000Z", moneyOnRecord: BOOK_UNAVAILABLE,
    softCommits: [], invitations: [], tranches: [], pipeline: [], ...over,
  };
}
const INVITATION = { id: INV, roundId: ROUND, investorEmail: "ada@example.com", investorName: "Ada Holder", state: "pending", sentAt: "2026-09-02T00:00:00.000Z", viewedAt: null, expiresAt: "2030-01-01T00:00:00.000Z" };
const SOFT_CIRCLE = { id: SOFT, roundId: ROUND, invitationId: INV, investorName: "Ada Holder", amount: 25_000, amountMinor: 2_500_000, currency: "USD", status: "intent", createdAt: "2026-09-03T00:00:00.000Z", active: true };

function pageReads(): void {
  server.other = [
    [`/api/rounds/${ROUND}/invitations`, () => json(200, [INVITATION])],
    [`/api/rounds/${ROUND}/soft-circles`, () => json(200, [SOFT_CIRCLE])],
    [`/api/rounds/${ROUND}`, () => json(200, round(ROUND))],
    ["/api/rounds", () => json(200, [round(ROUND), round(ARCHIVED, { archivedAt: "2026-10-01T00:00:00.000Z" })])],
    ["/securities", () => json(200, [])],
    ["/api/collective/application-fee", () => json(200, { amountMinor: 50_000, currency: "USD", source: "db" })],
    ["/api/founder/crm/contacts", () => json(200, [])],
    ["/api/founder/investor-crm", () => json(200, [])],
    ["/api/founder/collective/", () => json(200, [])],
    ["/api/comms/channels", () => json(200, [])],
    ["/api/activity", () => json(200, [])],
  ];
}

/** Two things in the markup are not the page: the generated element ids of the dialog library, which count up
 *  across renders, and the transient style the tab library holds on a newly opened panel for a frame or two. */
function stable(html: string): string {
  return html.replace(/:r[0-9a-z]+:/g, ":r:").replace(/ style="animation-duration: 0s;"/g, ' style=""');
}

/** Every button, link and field of the page by a stable name, with whether it is disabled. The lock block and
 *  the network notice are the explanation the mode adds, so their own two actions are not counted here. */
function controls(container: HTMLElement, out = new Map<string, boolean>()): Map<string, boolean> {
  container.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea").forEach((el) => {
    if (el.closest("[data-access-lock], [data-testid^='network-notice-']")) return;
    const name = el.getAttribute("data-testid") ?? el.getAttribute("aria-label") ?? `${el.tagName}:${(el.textContent ?? "").trim().slice(0, 60)}`;
    const disabled = (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true";
    out.set(name, (out.get(name) ?? true) && disabled);
  });
  return out;
}

async function rendered(node: ReactNode, path: string, tabs: string[] = []): Promise<{ html: string; controls: Map<string, boolean>; locks: string[]; accessReads: number; writes: string[] }> {
  resetServer(); installFetch(); pageReads();
  server.access = NETWORK;
  window.history.pushState({}, "", path);
  const { container } = mount(<Router>{node}</Router>);
  await settle(40);
  let html = stable(container.innerHTML);
  const found = controls(container);
  const locks = new Set<string>();
  const noteLocks = (): void => container.querySelectorAll("[data-access-lock]").forEach((e) => locks.add(`${e.getAttribute("data-access-lock")}:${e.getAttribute("data-testid")}`));
  noteLocks();
  /* the other tabs of the page, opened one after another the way a founder opens them */
  for (const tab of tabs) {
    fireEvent.mouseDown(screen.getByTestId(tab), { button: 0, ctrlKey: false });
    await settle(20);
    html += `\n<!-- ${tab} -->\n${stable(container.innerHTML)}`;
    controls(container, found);
    noteLocks();
  }
  const out = {
    html,
    controls: found,
    locks: Array.from(locks),
    accessReads: accessReads().length,
    writes: writes(),
  };
  cleanup();
  return out;
}

interface PageCase {
  name: string;
  path: string;
  page: (readOnly: boolean | undefined) => ReactNode;
  /** The controls that write: enabled today, disabled in the read-only mode. */
  writeControls: string[];
  /** The lock or notice the read-only page shows, by test id. */
  explained: string;
  /** Tabs of the page to open as well. */
  tabs?: string[];
}

const CASES: PageCase[] = [
  { name: "Rounds", path: "/founder/rounds", page: (r) => (r === undefined ? <Rounds /> : <Rounds readOnly={r} />),
    writeControls: [`button-edit-${ROUND}`, `button-archive-${ROUND}`, `button-unarchive-${ARCHIVED}`], explained: "access-lock-rounds" },
  { name: "Round detail", path: `/founder/rounds/${ROUND}`,
    page: (r) => <Route path="/founder/rounds/:id">{r === undefined ? <RoundDetail /> : <RoundDetail readOnly={r} />}</Route>,
    writeControls: [
      "button-bulk-invite", "button-backfill-investor", "button-invite",
      `button-resend-${INV}`, `button-expiry-${INV}`, `button-revoke-${INV}`,
      "button-add-soft", `button-confirm-${SOFT}`, `button-reject-sc-${SOFT}`,
    ],
    explained: "access-lock-round", tabs: ["tab-soft", "tab-terms", "tab-conversion", "tab-close"] },
  { name: "Cap Table", path: "/founder/captable", page: (r) => (r === undefined ? <CapTable /> : <CapTable readOnly={r} />),
    writeControls: ["button-record-shareholder"], explained: "access-lock-captable" },
  { name: "Exit Waterfall", path: "/founder/captable/waterfall", page: (r) => (r === undefined ? <ExitWaterfall /> : <ExitWaterfall readOnly={r} />),
    writeControls: [], explained: "access-lock-exit-waterfall" },
  { name: "Apply to Collective", path: "/founder/apply-to-collective", page: (r) => (r === undefined ? <ApplyToCollective /> : <ApplyToCollective readOnly={r} />),
    writeControls: ["button-submit-application"], explained: "network-notice-apply-to-collective", tabs: ["tab-direct"] },
];

/* The cap table prints the moment it was generated, to the second; the clock is held (and only the clock, so
   timers and reads run as usual) so that two renderings can be compared byte for byte. */
beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-14T15:00:00.000Z")); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe.each(CASES)("$name", (c) => {
  it("without the prop and with readOnly={false}: the same page byte for byte, no lock, no access profile request", async () => {
    const today = await rendered(c.page(undefined), c.path, c.tabs);
    const off = await rendered(c.page(false), c.path, c.tabs);
    expect(off.html).toBe(today.html);
    expect(today.html.length).toBeGreaterThan(200);
    expect(today.locks).toEqual([]);
    expect(today.html).not.toContain("data-access-lock");
    expect(today.html).not.toContain("network-notice-");
    expect(today.accessReads).toBe(0);
    expect(off.accessReads).toBe(0);
  });

  it("read-only: every control is still there, the ones that write are disabled, nothing else is, and the reason is shown", async () => {
    const today = await rendered(c.page(undefined), c.path, c.tabs);
    const locked = await rendered(c.page(true), c.path, c.tabs);
    if (process.env.API_W3B_DUMP) console.log(c.name, JSON.stringify({ today: Array.from(today.controls), locked: Array.from(locked.controls), locks: locked.locks }));

    /* none removed */
    expect(Array.from(today.controls.keys()).filter((k) => !locked.controls.has(k))).toEqual([]);
    /* exactly the write controls change, and only from enabled to disabled */
    const changed = Array.from(today.controls.keys()).filter((k) => today.controls.get(k) !== locked.controls.get(k)).sort();
    expect(changed).toEqual([...c.writeControls].sort());
    for (const k of c.writeControls) {
      expect(today.controls.get(k), `${k} is usable today`).toBe(false);
      expect(locked.controls.get(k), `${k} is disabled in the read-only mode`).toBe(true);
    }
    /* the mode adds no control of its own outside the lock */
    expect(Array.from(locked.controls.keys()).filter((k) => !today.controls.has(k))).toEqual([]);
    /* the reason is on the page */
    expect(locked.html).toContain(`data-testid="${c.explained}"`);
    expect(locked.accessReads).toBeGreaterThan(0);
    expect(locked.writes).toEqual([]);
  });
});

describe("Apply to Collective: both ways of applying", () => {
  it("the nomination and the application are both held by the same prop, in the page source", async () => {
    /* The nomination button needs a chosen investor from the founder's own list before it is usable, so the
       mounted test above proves the application button; this reads the two controls where they are written. */
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(__dirname, "../ApplyToCollective.tsx"), "utf8");
    for (const id of ["button-submit-nomination", "button-submit-application"]) {
      const at = src.indexOf(`data-testid="${id}"`);
      expect(at, id).toBeGreaterThan(0);
      expect(src.slice(at - 400, at + 400), id).toContain("disabled={!canSubmit || readOnly}");
    }
  });
});

describe("the words on the locked pages", () => {
  it("Rounds: the lock block names the partner and offers the two actions", async () => {
    resetServer(); installFetch(); pageReads();
    server.access = NETWORK;
    window.history.pushState({}, "", "/founder/rounds");
    mount(<Router><Rounds readOnly /></Router>);
    await settle(40);
    expect(screen.getByTestId("access-lock-title-rounds").textContent).toBe(PARTNER_INTAKE_LOCK_ROUNDS.title);
    expect(screen.getByTestId("access-lock-body-rounds").textContent).not.toMatch(/\{|\}/);
    expect(screen.getByTestId("link-access-subscribe-rounds").getAttribute("href")).toBe("/founder/subscribe");
    expect(screen.getByTestId("button-access-ask-partner-rounds")).toBeTruthy();
  });

  it("Apply to Collective: the network notice, which cannot be dismissed there", async () => {
    resetServer(); installFetch(); pageReads();
    server.access = NETWORK;
    window.history.pushState({}, "", "/founder/apply-to-collective");
    mount(<Router><ApplyToCollective readOnly /></Router>);
    await settle(40);
    expect(screen.getByTestId("network-notice-title-apply-to-collective").textContent).toBe(PARTNER_INTAKE_NETWORK_NOTICE.title);
    expect(screen.queryByTestId("button-network-notice-dismiss-apply-to-collective")).toBeNull();
  });
});
