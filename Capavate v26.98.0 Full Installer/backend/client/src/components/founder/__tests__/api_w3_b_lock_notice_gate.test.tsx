/**
 * Partner Integration API hub · Wave 3 · Group B · items 2 and 3: the lock block, the navigation mark, the
 * network notice, the route policy wrapper and the wizard entry gate (W3_INTERFACES section 6, AM-API-46).
 *
 * The production components are mounted; only `fetch` is faked. Every sentence shown is read from a guidance
 * record, with the seeded wording as the fallback; nothing is shown unless the answer says network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { Router } from "wouter";
import { AccessLock, AccessLockGlyph, accessWorded } from "@/components/founder/AccessLock";
import { NetworkNotice } from "@/components/founder/NetworkNotice";
import { RequireAccessProfile, RoundWizardEntryGate } from "@/components/founder/RequireAccessProfile";
import { localDayKey } from "@/components/founder/MembershipNoticeBanner";
import { PARTNER_INTAKE_LOCK_ROUNDS, PARTNER_INTAKE_NETWORK_NOTICE, PARTNER_INTAKE_NETWORK_PARTNER_FALLBACK } from "@shared/partnerIntakeGuidance";
import {
  PARTNER_INTAKE_ACCESS_ACTION_PARTNER, PARTNER_INTAKE_ACCESS_ACTION_SUBSCRIBE, PARTNER_INTAKE_ACCESS_ASK_PARTNER,
  PARTNER_INTAKE_ACCESS_COPY_SEEDS, PARTNER_INTAKE_ACCESS_LOCKED_LABEL, PARTNER_INTAKE_ACCESS_UNAVAILABLE,
} from "@shared/partnerIntakeAccessCopy";
import {
  COMPANY, COMPANY_NAME, FULL, FULL_BY_DIRECT_MEMBERSHIP, LEGACY, NETWORK, NETWORK_NO_PARTNER, NOT_A_MEMBER, PARTNER, UNAVAILABLE,
  accessReads, installFetch, json, mount, resetServer, server, sessionOf, settle, writes, type Answer,
} from "@/pages/founder/__tests__/api_w3_b_harness";

const DISMISS_KEY = `capavate.partnerIntakeNetworkNotice.dismissedOn.${COMPANY}`;
const fill = (s: string, facts: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_m, k: string) => facts[k] ?? `{${k}}`);
const FACTS = { partner: PARTNER, company: COMPANY_NAME };
const NOT_NETWORK: Array<[string, Answer]> = [
  ["full", FULL], ["full by a directly bought membership", FULL_BY_DIRECT_MEMBERSHIP], ["legacy", LEGACY],
  ["not this person's company", NOT_A_MEMBER], ["unavailable", UNAVAILABLE], ["still loading", "pending"], ["a malformed answer", json(200, {})],
];

beforeEach(() => { resetServer(); installFetch(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the wording", () => {
  it("every record of the copy file is plain: a key, a title, a body, no exclamation mark and no code word", () => {
    expect(PARTNER_INTAKE_ACCESS_COPY_SEEDS.map((s) => s.key)).toEqual([
      "partner_intake.access.unavailable", "partner_intake.access.ask_partner", "partner_intake.access.action.subscribe",
      "partner_intake.access.action.partner", "partner_intake.access.locked_label",
    ]);
    for (const s of PARTNER_INTAKE_ACCESS_COPY_SEEDS) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(0);
      expect(`${s.title} ${s.body}`).not.toMatch(/[!_*]|\b(network_private|ACCESS_PROFILE|effective|profile row|entitlement)\b/);
    }
    expect(PARTNER_INTAKE_ACCESS_LOCKED_LABEL.title).toBe("Locked on your plan");
  });

  it("approved wording is used when every fact it names is filled; otherwise the seeded wording", () => {
    expect(accessWorded("Ask {partner} today", "Seed {partner}", { partner: "P" })).toBe("Ask P today");
    expect(accessWorded("Ask {sponsor} today", "Seed {partner}", { partner: "P" })).toBe("Seed P");
    expect(accessWorded(null, "Seed {partner}", { partner: "P" })).toBe("Seed P");
    expect(accessWorded("", "Seed {partner}", { partner: "P" })).toBe("Seed P");
  });
});

describe("AccessLock", () => {
  it.each(NOT_NETWORK)("renders nothing when the answer is %s", async (_name, answer) => {
    server.access = answer;
    const { container } = mount(<Router><AccessLock companyId={COMPANY} surface="rounds" /><AccessLock companyId={COMPANY} surface="row" variant="mark" /><AccessLock companyId={COMPANY} surface="group" variant="inline" /><AccessLockGlyph companyId={COMPANY} surface="rounds" /></Router>);
    await settle();
    expect(container.innerHTML).toBe("");
    expect(server.calls.filter((c) => c.includes("/api/guidance"))).toEqual([]);
  });

  it("network: the seeded wording with the partner named, the two actions, and no request that is not a read", async () => {
    server.access = NETWORK;
    mount(<Router><AccessLock companyId={COMPANY} surface="rounds" /></Router>);
    await settle();
    expect(screen.getByTestId("access-lock-title-rounds").textContent).toBe(PARTNER_INTAKE_LOCK_ROUNDS.title);
    expect(screen.getByTestId("access-lock-body-rounds").textContent).toBe(fill(PARTNER_INTAKE_LOCK_ROUNDS.body, FACTS));
    expect(screen.getByTestId("access-lock-body-rounds").textContent).toContain(PARTNER);
    expect(screen.getByTestId("access-lock-body-rounds").textContent).not.toMatch(/\{|\}/);
    const subscribe = screen.getByTestId("link-access-subscribe-rounds");
    expect(subscribe.tagName).toBe("A");
    expect(subscribe.getAttribute("href")).toBe("/founder/subscribe");
    expect(subscribe.textContent).toBe(PARTNER_INTAKE_ACCESS_ACTION_SUBSCRIBE.title);
    expect(screen.getByTestId("button-access-ask-partner-rounds").textContent).toBe(fill(PARTNER_INTAKE_ACCESS_ACTION_PARTNER.title, FACTS));
    expect(writes()).toEqual([]);
  });

  it("approved records replace the seeded wording, with the facts filled in", async () => {
    server.access = NETWORK;
    server.records = {
      [PARTNER_INTAKE_LOCK_ROUNDS.key]: { title: "Approved title", body: "Approved body for {partner}." },
      [PARTNER_INTAKE_ACCESS_ACTION_SUBSCRIBE.key]: { title: "Approved buy", body: "x" },
    };
    mount(<Router><AccessLock companyId={COMPANY} surface="rounds" /></Router>);
    await settle();
    expect(screen.getByTestId("access-lock-title-rounds").textContent).toBe("Approved title");
    expect(screen.getByTestId("access-lock-body-rounds").textContent).toBe(`Approved body for ${PARTNER}.`);
    expect(screen.getByTestId("link-access-subscribe-rounds").textContent).toBe("Approved buy");
  });

  it("keyboard: the block is a labelled region in the tab order, then the link, then the button; Enter on the button opens the explanation", async () => {
    server.access = NETWORK;
    mount(<Router><AccessLock companyId={COMPANY} surface="rounds" /></Router>);
    await settle();
    const block = screen.getByTestId("access-lock-rounds");
    expect(block.getAttribute("role")).toBe("region");
    expect(block.tabIndex).toBe(0);
    expect(document.getElementById(block.getAttribute("aria-labelledby") ?? "")?.textContent).toBe(PARTNER_INTAKE_LOCK_ROUNDS.title);
    expect(block.getAttribute("aria-busy")).toBe("false");
    const order = Array.from(document.querySelectorAll<HTMLElement>('[tabindex="0"], a[href], button:not([disabled])')).map((e) => e.getAttribute("data-testid"));
    expect(order).toEqual(["access-lock-rounds", "link-access-subscribe-rounds", "button-access-ask-partner-rounds"]);
    block.focus();
    expect(document.activeElement).toBe(block);

    const ask = screen.getByTestId("button-access-ask-partner-rounds") as HTMLButtonElement;
    expect(ask.type).toBe("button");
    expect(ask.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(ask.getAttribute("aria-controls") ?? "");
    expect(panel).toBe(screen.getByTestId("access-ask-partner-rounds"));
    expect(panel?.hidden).toBe(true);
    expect(panel?.textContent).toBe("");
    ask.focus();
    fireEvent.click(ask); /* a native button turns Enter and Space into this click */
    expect(ask.getAttribute("aria-expanded")).toBe("true");
    expect(panel?.hidden).toBe(false);
    expect(panel?.getAttribute("role")).toBe("status");
    expect(screen.getByTestId("access-ask-partner-title-rounds").textContent).toBe(fill(PARTNER_INTAKE_ACCESS_ASK_PARTNER.title, FACTS));
    expect(screen.getByTestId("access-ask-partner-body-rounds").textContent).toBe(fill(PARTNER_INTAKE_ACCESS_ASK_PARTNER.body, FACTS));
    expect(document.activeElement).toBe(ask);
    fireEvent.click(ask);
    expect(ask.getAttribute("aria-expanded")).toBe("false");
    expect(panel?.hidden).toBe(true);
    expect(writes()).toEqual([]);
  });

  it("with no partner name: the stand-in phrase in the sentence and no ask-the-partner action", async () => {
    server.access = NETWORK_NO_PARTNER;
    mount(<Router><AccessLock companyId={COMPANY} surface="rounds" /></Router>);
    await settle();
    expect(screen.getByTestId("access-lock-body-rounds").textContent).toBe(fill(PARTNER_INTAKE_LOCK_ROUNDS.body, { partner: PARTNER_INTAKE_NETWORK_PARTNER_FALLBACK }));
    expect(screen.getByTestId("link-access-subscribe-rounds")).toBeTruthy();
    expect(screen.queryByTestId("button-access-ask-partner-rounds")).toBeNull();
    expect(screen.queryByTestId("access-ask-partner-rounds")).toBeNull();
  });

  it("inline: a labelled region with the short record and both actions; mark: the short label only, not in the tab order", async () => {
    server.access = NETWORK;
    mount(<Router><AccessLock companyId={COMPANY} surface="group" variant="inline" /><AccessLock companyId={COMPANY} surface="row" variant="mark" /></Router>);
    await settle();
    const inline = screen.getByTestId("access-lock-group");
    expect(inline.getAttribute("role")).toBe("region");
    expect(inline.tabIndex).toBe(0);
    expect(inline.getAttribute("data-access-lock")).toBe("inline");
    expect(screen.getByTestId("access-lock-title-group").textContent).toBe(PARTNER_INTAKE_ACCESS_LOCKED_LABEL.title);
    expect(screen.getByTestId("access-lock-body-group").textContent).toBe(PARTNER_INTAKE_ACCESS_LOCKED_LABEL.body);
    expect(screen.getByTestId("link-access-subscribe-group")).toBeTruthy();
    expect(screen.getByTestId("button-access-ask-partner-group")).toBeTruthy();
    const mark = screen.getByTestId("access-lock-row");
    expect(mark.getAttribute("data-access-lock")).toBe("mark");
    expect(mark.textContent).toBe(PARTNER_INTAKE_ACCESS_LOCKED_LABEL.title);
    expect(mark.hasAttribute("tabindex")).toBe(false);
    expect(mark.querySelector("a, button")).toBeNull();
  });

  it("the navigation mark is an image named by the record", async () => {
    server.access = NETWORK;
    mount(<AccessLockGlyph companyId={COMPANY} surface="rounds" />);
    await settle();
    const glyph = screen.getByTestId("nav-access-lock-rounds");
    expect(glyph.getAttribute("role")).toBe("img");
    expect(glyph.getAttribute("aria-label")).toBe("Locked on your plan");
    expect(screen.getByRole("img", { name: "Locked on your plan" })).toBe(glyph);
    cleanup();
    server.records = { [PARTNER_INTAKE_ACCESS_LOCKED_LABEL.key]: { title: "Approved label", body: "x" } };
    mount(<AccessLockGlyph companyId={COMPANY} surface="rounds" />);
    await settle();
    expect(screen.getByTestId("nav-access-lock-rounds").getAttribute("aria-label")).toBe("Approved label");
  });
});

describe("NetworkNotice", () => {
  it.each(NOT_NETWORK)("renders nothing when the answer is %s", async (_name, answer) => {
    server.access = answer;
    const { container } = mount(<Router><NetworkNotice companyId={COMPANY} /></Router>);
    await settle();
    expect(container.innerHTML).toBe("");
  });

  it("network: the notice with the partner named and both actions", async () => {
    server.access = NETWORK;
    mount(<Router><NetworkNotice companyId={COMPANY} /></Router>);
    await settle();
    expect(screen.getByTestId("network-notice-dashboard").getAttribute("role")).toBe("status");
    expect(screen.getByTestId("network-notice-title-dashboard").textContent).toBe(PARTNER_INTAKE_NETWORK_NOTICE.title);
    expect(screen.getByTestId("network-notice-body-dashboard").textContent).toBe(fill(PARTNER_INTAKE_NETWORK_NOTICE.body, FACTS));
    expect(screen.getByTestId("link-access-subscribe-notice-dashboard").getAttribute("href")).toBe("/founder/subscribe");
    expect(screen.getByTestId("button-access-ask-partner-notice-dashboard")).toBeTruthy();
    expect(screen.getByTestId("button-network-notice-dismiss-dashboard").textContent).toBe("Hide until tomorrow");
  });

  it("dismissal hides it for the day, for this company only, and it returns the next day", async () => {
    server.access = NETWORK;
    mount(<Router><NetworkNotice companyId={COMPANY} /></Router>);
    await settle();
    fireEvent.click(screen.getByTestId("button-network-notice-dismiss-dashboard"));
    expect(screen.queryByTestId("network-notice-dashboard")).toBeNull();
    expect(localStorage.getItem(DISMISS_KEY)).toBe(localDayKey());
    expect(writes()).toEqual([]);

    cleanup();
    mount(<Router><NetworkNotice companyId={COMPANY} /></Router>);
    await settle();
    expect(screen.queryByTestId("network-notice-dashboard")).toBeNull();

    cleanup();
    localStorage.setItem(DISMISS_KEY, "2020-01-01");
    mount(<Router><NetworkNotice companyId={COMPANY} /></Router>);
    await settle();
    expect(screen.getByTestId("network-notice-dashboard")).toBeTruthy();

    cleanup();
    localStorage.setItem(DISMISS_KEY, localDayKey());
    mount(<Router><NetworkNotice companyId="co_w3b_other" /></Router>);
    await settle();
    expect(screen.getByTestId("network-notice-dashboard")).toBeTruthy();
  });

  it("on a locked page it cannot be dismissed, and a dismissal made on the dashboard does not hide it there", async () => {
    server.access = NETWORK;
    localStorage.setItem(DISMISS_KEY, localDayKey());
    mount(<Router><NetworkNotice companyId={COMPANY} surface="apply-to-collective" dismissible={false} /></Router>);
    await settle();
    expect(screen.getByTestId("network-notice-apply-to-collective")).toBeTruthy();
    expect(screen.queryByTestId("button-network-notice-dismiss-apply-to-collective")).toBeNull();
  });
});

describe("RequireAccessProfile", () => {
  const page = <RequireAccessProfile network={<div data-testid="network-page">read-only page</div>}><div data-testid="today">today's page</div></RequireAccessProfile>;

  it("while the session is being read: the skeleton, and no access profile request yet", async () => {
    server.session = "pending";
    mount(<Router>{page}</Router>);
    await settle();
    expect(screen.getByTestId("access-profile-gate-entitlement-loading")).toBeTruthy();
    expect(screen.queryByTestId("today")).toBeNull();
    expect(accessReads()).toEqual([]);
  });

  it("while the access profile is being read: the skeleton, neither page", async () => {
    server.access = "pending";
    mount(<Router>{page}</Router>);
    await settle();
    expect(screen.getByTestId("access-profile-gate-loading")).toBeTruthy();
    expect(screen.queryByTestId("today")).toBeNull();
    expect(screen.queryByTestId("network-page")).toBeNull();
  });

  it.each([["full", FULL], ["full by a directly bought membership", FULL_BY_DIRECT_MEMBERSHIP], ["legacy", LEGACY], ["not this person's company", NOT_A_MEMBER]] as Array<[string, Answer]>)(
    "%s: today's children and nothing else", async (_name, answer) => {
      server.access = answer;
      const { container } = mount(<Router>{page}</Router>);
      await settle();
      expect(container.innerHTML).toBe('<div data-testid="today">today\'s page</div>');
    });

  it("a session with no active company: today's children, and no access profile request", async () => {
    server.session = sessionOf(null);
    const { container } = mount(<Router>{page}</Router>);
    await settle();
    expect(container.innerHTML).toBe('<div data-testid="today">today\'s page</div>');
    expect(accessReads()).toEqual([]);
  });

  it("network: the page handed in for the network offer, not today's children", async () => {
    server.access = NETWORK;
    mount(<Router>{page}</Router>);
    await settle();
    expect(screen.getByTestId("network-page")).toBeTruthy();
    expect(screen.queryByTestId("today")).toBeNull();
  });

  it("network on a page with no network rendering: today's children (so its membership gate redirects as today)", async () => {
    server.access = NETWORK;
    mount(<Router><RequireAccessProfile><div data-testid="today">today's page</div></RequireAccessProfile></Router>);
    await settle();
    expect(screen.getByTestId("today")).toBeTruthy();
  });

  it.each([["503", UNAVAILABLE], ["a request that never reached the server", "network"], ["a malformed answer", json(200, { ok: true })]] as Array<[string, Answer]>)(
    "unavailable (%s): the explanation, no page, no control and no redirect", async (_name, answer) => {
      server.access = answer;
      const before = window.location.pathname;
      const { container } = mount(<Router>{page}</Router>);
      await settle();
      expect(screen.getByTestId("access-profile-unavailable-title").textContent).toBe(PARTNER_INTAKE_ACCESS_UNAVAILABLE.title);
      expect(screen.getByTestId("access-profile-unavailable-body").textContent).toBe(PARTNER_INTAKE_ACCESS_UNAVAILABLE.body);
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.queryByTestId("today")).toBeNull();
      expect(screen.queryByTestId("network-page")).toBeNull();
      expect(container.querySelectorAll("button, a, input, select, textarea").length).toBe(0);
      expect(window.location.pathname).toBe(before);
    });

  it("unavailable: the approved record replaces the seeded wording", async () => {
    server.access = UNAVAILABLE;
    server.records = { [PARTNER_INTAKE_ACCESS_UNAVAILABLE.key]: { title: "Approved title", body: "Approved body." } };
    mount(<Router>{page}</Router>);
    await settle();
    expect(screen.getByTestId("access-profile-unavailable-title").textContent).toBe("Approved title");
    expect(screen.getByTestId("access-profile-unavailable-body").textContent).toBe("Approved body.");
  });
});

describe("RoundWizardEntryGate", () => {
  const wizard = <RoundWizardEntryGate><div data-testid="wizard">the wizard</div></RoundWizardEntryGate>;

  it("network: the lock block in place of the wizard", async () => {
    server.access = NETWORK;
    mount(<Router>{wizard}</Router>);
    await settle();
    expect(screen.queryByTestId("wizard")).toBeNull();
    expect(screen.getByTestId("round-wizard-locked")).toBeTruthy();
    expect(screen.getByTestId("access-lock-title-round-wizard").textContent).toBe(PARTNER_INTAKE_LOCK_ROUNDS.title);
    expect(screen.getByTestId("link-access-subscribe-round-wizard").getAttribute("href")).toBe("/founder/subscribe");
    expect(writes()).toEqual([]);
  });

  it.each([["full", FULL], ["legacy", LEGACY], ["not this person's company", NOT_A_MEMBER]] as Array<[string, Answer]>)("%s: the wizard", async (_name, answer) => {
    server.access = answer;
    mount(<Router>{wizard}</Router>);
    await settle();
    expect(screen.getByTestId("wizard")).toBeTruthy();
    expect(screen.queryByTestId("round-wizard-locked")).toBeNull();
  });

  it("unavailable: the explanation, not the wizard", async () => {
    server.access = UNAVAILABLE;
    mount(<Router>{wizard}</Router>);
    await settle();
    expect(screen.queryByTestId("wizard")).toBeNull();
    expect(screen.getByTestId("access-profile-unavailable")).toBeTruthy();
  });
});
