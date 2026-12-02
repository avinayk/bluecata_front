/**
 * Partner Integration API hub · Wave 2 · Group C · item 2 · the plan page while a partner's sponsorship is
 * running: the checkout action (the free plan button, and the hosted payment note, the legal consent box and
 * the payment button) is not on the page, and the end date block stands in its place. When the sponsorship
 * read gave no usable answer the checkout action is not on the page either, and the unavailable notice stands
 * in its place (AM-API-57). Only a confirmed answer (no sponsorship, or one that is not running) gives the
 * ordinary plan page. Once the period a partner funded has ended and the company has no other membership, the
 * ordinary plan page says so above its checkout action (AM-API-58).
 *
 * The production page is mounted; `fetch` is the only fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/entitlement");
  return {
    ...actual,
    useEntitlement: () => ({
      data: { userId: "u_w2c_sub", founder: { activeCompanyId: "co_w2c_founder", companies: [{ companyId: "co_w2c_founder", companyName: "Acme Robotics" }] } },
      isLoading: false,
    }),
  };
});
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompany: () => ({
    isSuccess: true,
    isLoading: false,
    data: { activeCompanyId: "co_w2c_founder", company: { companyId: "co_w2c_founder", billing: { plan: "Founder Pro" } } },
  }),
  useActiveCompanyId: () => "co_w2c_founder",
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/founder/subscribe", vi.fn()],
    Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a>,
    Redirect: () => null,
  };
});

import FounderSubscribe from "../Subscribe";
import {
  COMPANY, END_DATE_BODY, END_DATE_TITLE, ENDED_BODY, ENDED_TITLE, ENDS_AT, ENDS_ON, NO_ANSWER, NOT_FOUND, PARTNER, UNAVAILABLE, UNAVAILABLE_BODY, UNAVAILABLE_TITLE,
  installFetch, json, mount, notice, resetServer, server, settle, sponsorshipReads, type Answer,
} from "./api_w2_c_founder_harness";

const PAID = { id: "tier_pro", slug: "founder_pro", name: "Founder Pro", annualPriceCents: 74000, offeredCadences: ["annual"], currency: "USD", status: "live", billingCycle: "annual", features: [], description: "" };
const FREE = { id: "tier_free", slug: "founder_free", name: "Founder Free", annualPriceCents: 0, offeredCadences: ["annual"], currency: "USD", status: "live", billingCycle: "annual", features: [], description: "" };

function page(sponsorship: Answer, tiers: unknown[] = [PAID]) {
  server.sponsorship = sponsorship;
  server.other = [
    ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
    ["/api/billing/tiers", () => json(200, { ok: true, tiers })],
  ];
  return mount(<FounderSubscribe />);
}

const CHECKOUT = ["button-subscribe", "button-activate-free", "banner-hosted-checkout", "legal-consent-wrapper"];
/* PIN MOVE (Group C, post-build fold, R-N-10, R-N-17) */
const writes = () => server.calls.filter((c) => !c.startsWith("GET ") && c !== "POST /api/billing/plan/quote");

beforeEach(() => { localStorage.clear(); resetServer(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the plan page while a sponsorship is running", () => {
  it("the end date block stands where the checkout action was, and no part of the checkout action is on the page", async () => {
    page(notice("active"));
    expect((await screen.findByTestId("sponsorship-end-date-subscribe-title")).textContent).toBe(END_DATE_TITLE);
    expect(screen.getByTestId("sponsorship-end-date-subscribe-body").textContent).toBe(END_DATE_BODY);
    for (const id of CHECKOUT) expect(screen.queryByTestId(id)).toBeNull();
    expect(document.body.textContent).not.toContain("Continue to Airwallex");
    expect(sponsorshipReads()).toEqual([`GET /api/companies/${COMPANY}/sponsorship-notice`]);
    expect(writes()).toEqual([]);
  });

  it("the rest of the page is unchanged: the header, the plans, the order summary and the trust lines", async () => {
    page(notice("active"));
    await screen.findByTestId("sponsorship-end-date-subscribe");
    expect(screen.getByTestId("subscribe-header").textContent).toBe("Choose your plan");
    expect(screen.getByTestId("button-subscribe-signout")).toBeTruthy();
    expect(document.body.textContent).toContain("Select a plan");
    expect(document.body.textContent).toContain("Founder Pro");
    expect(document.body.textContent).toContain("Billed annually");
    expect(document.body.textContent).toContain("Encrypted payment processing");
    /* The block sits inside the payment card, before the trust lines. */
    const block = screen.getByTestId("sponsorship-end-date-subscribe");
    const next = block.nextElementSibling;
    expect(next?.textContent).toContain("Encrypted payment processing");
  });

  it("a free plan offers no activation either while the sponsorship is running", async () => {
    page(notice("active"), [FREE]);
    expect((await screen.findByTestId("sponsorship-end-date-subscribe-body")).textContent).toBe(END_DATE_BODY);
    for (const id of CHECKOUT) expect(screen.queryByTestId(id)).toBeNull();
  });

  it("an approved record is what the block shows", async () => {
    server.records["partner_intake.sponsorship.end_date"] = { title: "Included by {partner}", body: "{partner} covers this membership until {endDate}." };
    page(notice("active"));
    expect((await screen.findByTestId("sponsorship-end-date-subscribe-body")).textContent).toBe(`${PARTNER} covers this membership until ${ENDS_ON}.`);
    expect(screen.queryByTestId("button-subscribe")).toBeNull();
  });
});

describe("the ordinary plan page", () => {
  it("no sponsorship (404), or a sponsorship that is held, ended, revoked or past its end: the checkout action and no block", async () => {
    for (const answer of [NOT_FOUND, notice("held"), notice("ended"), notice("revoked"), notice("active", { endsAt: "2020-01-01T00:00:00.000Z" })]) {
      page(answer);
      const button = await screen.findByTestId("button-subscribe");
      expect(button.textContent).toContain("Continue to Airwallex");
      expect(screen.getByTestId("banner-hosted-checkout")).toBeTruthy();
      expect(screen.getByTestId("legal-consent-wrapper")).toBeTruthy();
      expect(screen.queryByTestId("sponsorship-end-date-subscribe")).toBeNull();
      expect(screen.queryByTestId("sponsorship-unavailable-subscribe")).toBeNull();
      expect(screen.queryByTestId("sponsorship-ended-subscribe")).toBeNull();
      cleanup();
    }
  });

  it("a free plan keeps its activation button, and pressing it sends the activation as before", async () => {
    page(NOT_FOUND, [FREE]);
    const button = await screen.findByTestId("button-activate-free");
    expect(button.textContent).toBe("Activate free plan");
    fireEvent.click(button);
    await waitFor(() => expect(writes()).toEqual(["POST /api/founder/subscription/activate-free"]));
  });

  it("while the sponsorship read is under way neither the checkout action nor the block is on the page", async () => {
    page("pending");
    await waitFor(() => expect(document.body.textContent).toContain("Select a plan"));
    await settle();
    for (const id of CHECKOUT) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByTestId("sponsorship-end-date-subscribe")).toBeNull();
    expect(document.body.textContent).toContain("Encrypted payment processing");
  });
});

describe("the plan page once the period a partner funded has ended (AM-API-58)", () => {
  const END = Date.parse(ENDS_AT);
  const DAY = 24 * 60 * 60 * 1000;
  const at = (now: number) => { vi.spyOn(Date, "now").mockReturnValue(now); };
  /** The plan page with the company's membership notice answering `membershipNotice`. */
  function pageWith(sponsorship: Answer, membershipNotice: Answer, tiers: unknown[] = [PAID]) {
    const view = page(sponsorship, tiers);
    server.other.push(["/membership-notice", () => membershipNotice]);
    return view;
  }
  const membershipNotice = (over: Record<string, unknown> = {}) => json(200, {
    companyId: COMPANY, state: "ended", periodEnd: ENDS_AT, daysLeft: 0, threshold: null, thresholds: [60, 30, 14, 7], services: [],
    renewPath: "/founder/billing", dismissible: false, sponsoredPeriodEnd: ENDS_AT, ...over,
  });
  const membershipReads = () => server.calls.filter((c) => c.includes("/membership-notice"));

  it("before the end instant: the end date block, no checkout action, and the membership notice is not read", async () => {
    at(END - 1);
    pageWith(notice("active"), membershipNotice({ state: "ending", sponsoredPeriodEnd: null }));
    expect((await screen.findByTestId("sponsorship-end-date-subscribe-body")).textContent).toBe(END_DATE_BODY);
    for (const id of CHECKOUT) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByTestId("sponsorship-ended-subscribe")).toBeNull();
    expect(membershipReads()).toEqual([]);
  });

  it("at the end instant and after it, sweep delayed or done: the ended block with the partner and the date, directly above the unchanged checkout action", async () => {
    const cases: Array<[string, number, Answer]> = [
      ["at the end instant, sweep delayed", END, notice("active")],
      ["at the end instant, swept", END, notice("ended")],
      ["a day after, sweep delayed", END + DAY, notice("active")],
      ["a day after, swept", END + DAY, notice("ended")],
    ];
    for (const [name, now, sponsorship] of cases) {
      at(now);
      pageWith(sponsorship, membershipNotice());
      const block = await screen.findByTestId("sponsorship-ended-subscribe");
      expect(screen.getByTestId("sponsorship-ended-subscribe-title").textContent, name).toBe(ENDED_TITLE);
      expect(screen.getByTestId("sponsorship-ended-subscribe-body").textContent, name).toBe(ENDED_BODY);
      expect(block.textContent, name).toBe(ENDED_TITLE + ENDED_BODY);
      expect(block.getAttribute("role"), name).toBe("status");
      /* the ordinary purchase action, whole */
      expect(screen.getByTestId("button-subscribe").textContent, name).toContain("Continue to Airwallex");
      expect(screen.getByTestId("banner-hosted-checkout"), name).toBeTruthy();
      expect(screen.getByTestId("legal-consent-wrapper"), name).toBeTruthy();
      expect(block.compareDocumentPosition(screen.getByTestId("banner-hosted-checkout")) & Node.DOCUMENT_POSITION_FOLLOWING, name).toBeTruthy();
      expect(block.compareDocumentPosition(screen.getByTestId("button-subscribe")) & Node.DOCUMENT_POSITION_FOLLOWING, name).toBeTruthy();
      expect(screen.queryByTestId("sponsorship-end-date-subscribe"), name).toBeNull();
      expect(screen.queryByTestId("sponsorship-unavailable-subscribe"), name).toBeNull();
      expect(membershipReads(), name).toEqual([`GET /api/founder/companies/${COMPANY}/membership-notice`]);
      expect(writes(), name).toEqual([]);
      cleanup();
      vi.restoreAllMocks();
      server.calls = [];
    }
  });

  it("a free plan keeps its activation button under the ended block", async () => {
    at(END + DAY);
    pageWith(notice("ended"), membershipNotice(), [FREE]);
    const block = await screen.findByTestId("sponsorship-ended-subscribe");
    const button = screen.getByTestId("button-activate-free");
    expect(block.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(button);
    await waitFor(() => expect(writes()).toEqual(["POST /api/founder/subscription/activate-free"]));
  });

  it("a company with its own membership, a notice that could not be read, or two reads that speak of different periods: the ordinary plan page and no ended block", async () => {
    at(END + DAY);
    const cases: Array<[string, Answer]> = [
      ["its own period is running", membershipNotice({ state: "ending", periodEnd: "2032-05-01T03:30:00.000Z", daysLeft: 10, sponsoredPeriodEnd: null })],
      ["its own membership has no end", membershipNotice({ state: "no_end", periodEnd: null, daysLeft: null, sponsoredPeriodEnd: null })],
      ["its own later period has ended", membershipNotice({ periodEnd: "2032-05-01T03:30:00.000Z", sponsoredPeriodEnd: null })],
      ["the field is absent", json(200, { companyId: COMPANY, state: "ended", periodEnd: ENDS_AT, services: [] })],
      ["another instant", membershipNotice({ sponsoredPeriodEnd: "2031-04-01T00:00:00.000Z" })],
      ["the notice read failed", json(503, { ok: false })],
      ["the notice read did not arrive", "network"],
      ["the notice is an empty object", json(200, {})],
      ["the notice is null", json(200, null)],
    ];
    for (const [name, answer] of cases) {
      for (const sponsorship of [notice("active"), notice("ended")]) {
        pageWith(sponsorship, answer);
        expect((await screen.findByTestId("button-subscribe")).textContent, name).toContain("Continue to Airwallex");
        await settle();
        expect(screen.queryByTestId("sponsorship-ended-subscribe"), name).toBeNull();
        expect(screen.getByTestId("legal-consent-wrapper"), name).toBeTruthy();
        expect(document.body.textContent, name).not.toContain(PARTNER);
        cleanup();
      }
    }
  });

  it("no sponsorship, or one that is held or revoked: the membership notice is not read and nothing says a period ended", async () => {
    at(END + DAY);
    for (const sponsorship of [NOT_FOUND, notice("held"), notice("revoked")]) {
      pageWith(sponsorship, membershipNotice());
      await screen.findByTestId("button-subscribe");
      await settle();
      expect(screen.queryByTestId("sponsorship-ended-subscribe")).toBeNull();
      expect(membershipReads()).toEqual([]);
      cleanup();
      server.calls = [];
    }
  });

  it("an approved record is what the block shows", async () => {
    at(END + DAY);
    server.records["partner_intake.sponsorship.ended"] = { title: "{partner}: ended", body: "{partner} included this membership until {endDate}." };
    pageWith(notice("ended"), membershipNotice());
    expect((await screen.findByTestId("sponsorship-ended-subscribe-title")).textContent).toBe(`${PARTNER}: ended`);
    expect(screen.getByTestId("sponsorship-ended-subscribe-body").textContent).toBe(`${PARTNER} included this membership until ${ENDS_ON}.`);
    expect(screen.getByTestId("button-subscribe")).toBeTruthy();
  });
});

describe("the plan page when the sponsorship read gave no usable answer (AM-API-57)", () => {
  it("no part of the checkout action is on the page, and the unavailable notice stands in its place", async () => {
    for (const [name, answer] of NO_ANSWER) {
      page(answer);
      expect((await screen.findByTestId("sponsorship-unavailable-subscribe-title")).textContent, name).toBe(UNAVAILABLE_TITLE);
      expect(screen.getByTestId("sponsorship-unavailable-subscribe-body").textContent, name).toBe(UNAVAILABLE_BODY);
      expect(screen.getByTestId("sponsorship-unavailable-subscribe").getAttribute("role"), name).toBe("status");
      for (const id of CHECKOUT) expect(screen.queryByTestId(id), `${name} ${id}`).toBeNull();
      expect(document.body.textContent, name).not.toContain("Continue to Airwallex");
      expect(screen.queryByTestId("sponsorship-end-date-subscribe"), name).toBeNull();
      expect(writes(), name).toEqual([]);
      cleanup();
    }
  });

  it("a free plan offers no activation either", async () => {
    page(UNAVAILABLE, [FREE]);
    expect((await screen.findByTestId("sponsorship-unavailable-subscribe-body")).textContent).toBe(UNAVAILABLE_BODY);
    for (const id of CHECKOUT) expect(screen.queryByTestId(id)).toBeNull();
  });

  it("the notice names no partner and no date, and the rest of the page is unchanged", async () => {
    page(json(200, { ok: true, partnerName: PARTNER, state: "active", startsAt: null, endsAt: null }));
    const block = await screen.findByTestId("sponsorship-unavailable-subscribe");
    expect(block.textContent).toBe(UNAVAILABLE_TITLE + UNAVAILABLE_BODY);
    expect(document.body.textContent).not.toContain(PARTNER);
    expect(document.body.textContent).not.toContain(ENDS_ON);
    expect(screen.getByTestId("subscribe-header").textContent).toBe("Choose your plan");
    expect(document.body.textContent).toContain("Select a plan");
    expect(document.body.textContent).toContain("Founder Pro");
    /* The notice sits inside the payment card, where the checkout action was, before the trust lines. */
    expect(block.nextElementSibling?.textContent).toContain("Encrypted payment processing");
    expect(sponsorshipReads()).toEqual([`GET /api/companies/${COMPANY}/sponsorship-notice`]);
  });

  it("an approved record is what the notice shows", async () => {
    server.records["partner_intake.sponsorship.unavailable"] = { title: "We could not check your membership", body: "Please reload this page shortly." };
    page(UNAVAILABLE);
    expect((await screen.findByTestId("sponsorship-unavailable-subscribe-title")).textContent).toBe("We could not check your membership");
    expect(screen.getByTestId("sponsorship-unavailable-subscribe-body").textContent).toBe("Please reload this page shortly.");
    expect(screen.queryByTestId("button-subscribe")).toBeNull();
  });
});
