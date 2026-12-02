/**
 * Partner Integration API hub · Wave 2 · Group C · item 2 · what a founder is told about a membership a
 * partner includes: the facts read from GET /api/companies/:id/sponsorship-notice, the three outcomes of
 * that read (present, confirmed absent, unavailable; AM-API-57), the end date block, the membership notice
 * banner (the end date sentence and no renew link while a sponsorship is running; the unavailable notice and
 * no renew link when the read gave no usable answer; the ended sentence beside the renew link once the
 * period a partner funded has ended and the company has no other membership, AM-API-58) and the dashboard
 * notice for a held sponsorship.
 *
 * The production components are mounted; `fetch` is the only fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { onlineManager } from "@tanstack/react-query";

vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => "co_w2c_founder" }));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return { ...actual, Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a> };
});

import {
  SponsorshipEndDateBlock, SponsorshipUnavailableNotice, sponsorshipEndedFor, sponsorshipNoticeFacts, sponsorshipNoticePath, sponsorshipNoticeReadable,
  sponsorshipRunning, useSponsorshipNotice,
} from "@/components/founder/PartnerSponsorshipNotice";
import { SponsorshipHeldNotice } from "@/components/founder/SponsorshipHeldNotice";
import { MembershipNoticeBanner, MembershipNoticeCard, localDayKey, type MembershipNoticeView } from "@/components/founder/MembershipNoticeBanner";
import {
  COMPANY, END_DATE_BODY, END_DATE_TITLE, ENDED_BODY, ENDS_AT, ENDS_ON, HELD_BODY, HELD_TITLE, NO_ANSWER, NOT_FOUND, PARTNER, UNAVAILABLE,
  UNAVAILABLE_BODY, UNAVAILABLE_TITLE, installFetch, json, mount, notice, resetServer, server, settle, sponsorshipReads,
} from "./api_w2_c_founder_harness";

const MEMBERSHIP: MembershipNoticeView = {
  companyId: COMPANY, state: "ending", periodEnd: ENDS_AT, daysLeft: 10, threshold: 14, thresholds: [60, 30, 14, 7],
  services: [{ key: "reports", label: "Investor reports" }], renewPath: "/founder/billing", dismissible: true,
};
const MEMBERSHIP_RECORDS = {
  "membership.notice.heading": { title: "Your membership ends in {daysLeft} days", body: "Your Capavate membership ends on {periodEnd}. It does not renew automatically." },
  "membership.notice.ended": { title: "Your membership has ended", body: "Your Capavate membership ended on {periodEnd}." },
  "membership.notice.services_intro": { title: "What stops when it ends", body: "These services need an active membership:" },
  "membership.notice.new_period": { title: "Renewing", body: "Renewing starts a new membership period." },
  "membership.notice.renew_now": { title: "Renew now", body: "Open the billing page." },
  "membership.notice.dismiss": { title: "Hide until tomorrow", body: "Hide this notice for today." },
};
const membership = (over: Partial<MembershipNoticeView> = {}): [string, () => ReturnType<typeof json>] =>
  ["/membership-notice", () => json(200, { ...MEMBERSHIP, ...over })];

beforeEach(() => { localStorage.clear(); resetServer(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); onlineManager.setOnline(true); });

describe("the facts read from the sponsorship answer", () => {
  const NOW = Date.parse("2030-06-01T00:00:00.000Z");
  const answer = (over: Record<string, unknown>) => ({ ok: true, partnerName: PARTNER, state: "active", startsAt: "2030-05-01T03:30:00.000Z", endsAt: ENDS_AT, ...over });

  it("the address is the company's sponsorship notice, with the id escaped", () => {
    expect(sponsorshipNoticePath("co 1/x")).toBe("/api/companies/co%201%2Fx/sponsorship-notice");
  });

  it("a running sponsorship gives the partner and the end date as a calendar date in UTC", () => {
    expect(sponsorshipNoticeFacts(answer({}), NOW)).toEqual({ state: "active", partner: PARTNER, endDate: ENDS_ON });
    expect(sponsorshipNoticeFacts(answer({ partnerName: `  ${PARTNER} ` }), NOW)).toEqual({ state: "active", partner: PARTNER, endDate: ENDS_ON });
    expect(sponsorshipRunning(sponsorshipNoticeFacts(answer({}), NOW))).toBe(true);
  });

  it("a held sponsorship gives the partner only and is not running", () => {
    const facts = sponsorshipNoticeFacts(answer({ state: "held", startsAt: null, endsAt: null }), NOW);
    expect(facts).toEqual({ state: "held", partner: PARTNER });
    expect(sponsorshipRunning(facts)).toBe(false);
  });

  it("from the end instant on the end is a fact that is kept, whether or not the state already reads ended (AM-API-58)", () => {
    const end = Date.parse(ENDS_AT);
    const ended = { state: "ended", partner: PARTNER, endDate: ENDS_ON, endsAt: ENDS_AT };
    expect(sponsorshipNoticeFacts(answer({}), end - 1)).toEqual({ state: "active", partner: PARTNER, endDate: ENDS_ON });
    expect(sponsorshipNoticeFacts(answer({}), end)).toEqual(ended);
    expect(sponsorshipNoticeFacts(answer({}), end + 1)).toEqual(ended);
    expect(sponsorshipNoticeFacts(answer({ state: "ended" }), end + 1)).toEqual(ended);
    expect(sponsorshipNoticeFacts(answer({ state: "ended" }), NOW)).toEqual(ended);
    for (const facts of [sponsorshipNoticeFacts(answer({}), end), sponsorshipNoticeFacts(answer({ state: "ended" }), NOW)]) {
      expect(sponsorshipRunning(facts)).toBe(false);
    }
  });

  it("a revoked sponsorship, and an ended one without a readable end instant, say nothing", () => {
    expect(sponsorshipNoticeFacts(answer({ state: "revoked" }), NOW)).toBeNull();
    expect(sponsorshipNoticeFacts(answer({ state: "revoked", endsAt: "2020-01-01T00:00:00.000Z" }), NOW)).toBeNull();
    for (const endsAt of [null, undefined, "soon", 1935459000000]) {
      expect(sponsorshipNoticeFacts(answer({ state: "ended", endsAt }), NOW)).toBeNull();
    }
  });

  it("the ended fact is spoken of only where the membership notice states the same instant as the end of a funded period", () => {
    const ended = sponsorshipNoticeFacts(answer({ state: "ended" }), NOW);
    expect(sponsorshipEndedFor(ended, ENDS_AT)).toEqual({ state: "ended", partner: PARTNER, endDate: ENDS_ON, endsAt: ENDS_AT });
    /* the same instant written another way */
    expect(sponsorshipEndedFor(ended, "2031-05-01T03:30:00Z")).toBe(ended);
    expect(sponsorshipEndedFor(ended, "2031-04-30T23:30:00.000-04:00")).toBe(ended);
    for (const stated of [null, undefined, "", "soon", "2031-05-01T03:30:00.001Z", "2031-05-02T03:30:00.000Z", Date.parse(ENDS_AT), true]) {
      expect(sponsorshipEndedFor(ended, stated)).toBeNull();
    }
    for (const facts of [null, undefined, sponsorshipNoticeFacts(answer({}), NOW), sponsorshipNoticeFacts(answer({ state: "held", endsAt: null }), NOW)]) {
      expect(sponsorshipEndedFor(facts, ENDS_AT)).toBeNull();
    }
  });

  it("an answer that is not a sponsorship answer gives nothing", () => {
    for (const bad of [
      null, undefined, "active", [], {}, { ok: false, error: "NOT_FOUND" }, answer({ ok: "true" }), answer({ partnerName: "   " }),
      answer({ partnerName: 7 }), answer({ state: "pending" }), answer({ state: "ACTIVE" }), answer({ endsAt: null }),
      answer({ endsAt: "soon" }), answer({ endsAt: 1935459000000 }), { ok: true, state: "held" },
    ]) {
      expect(sponsorshipNoticeFacts(bad, NOW)).toBeNull();
    }
    expect(sponsorshipRunning(null)).toBe(false);
    expect(sponsorshipRunning(undefined)).toBe(false);
  });
});

describe("the three outcomes of the sponsorship read (AM-API-57)", () => {
  /** Prints what the hook returns, and the unavailable notice when the read gave no usable answer. */
  function Probe({ companyId = COMPANY }: { companyId?: string }) {
    const read = useSponsorshipNotice(companyId);
    return (
      <div>
        <output data-testid="probe">{JSON.stringify(read)}</output>
        {read.unavailable && <SponsorshipUnavailableNotice surface="subscribe" />}
      </div>
    );
  }
  const outcome = async (answer: Parameters<typeof json>[1] | typeof NOT_FOUND | "network" | "pending") => {
    server.sponsorship = answer as typeof NOT_FOUND;
    mount(<Probe />);
    await settle();
    const read = JSON.parse(screen.getByTestId("probe").textContent ?? "null") as { facts: unknown; loading: boolean; unavailable: boolean };
    cleanup();
    return read;
  };

  it("present: a notice in one of the four states, with the facts a page acts on", async () => {
    expect(await outcome(notice("active"))).toEqual({ facts: { state: "active", partner: PARTNER, endDate: ENDS_ON }, loading: false, unavailable: false });
    expect(await outcome(notice("held"))).toEqual({ facts: { state: "held", partner: PARTNER }, loading: false, unavailable: false });
    for (const answer of [notice("ended"), notice("revoked"), notice("revoked", { startsAt: null, endsAt: null }), notice("active", { endsAt: "2020-01-01T00:00:00.000Z" })]) {
      const read = await outcome(answer);
      expect(read.loading).toBe(false);
      expect(read.unavailable).toBe(false);
    }
    /* AM-API-58: an ended sponsorship, and a running one past its end, keep the end as a fact; a revoked one says nothing. */
    expect((await outcome(notice("ended"))).facts).toEqual({ state: "ended", partner: PARTNER, endDate: ENDS_ON, endsAt: ENDS_AT });
    expect((await outcome(notice("active", { endsAt: "2020-01-01T00:00:00.000Z" }))).facts).toEqual({ state: "ended", partner: PARTNER, endDate: "1 January 2020", endsAt: "2020-01-01T00:00:00.000Z" });
    expect((await outcome(notice("revoked"))).facts).toBeNull();
    expect((await outcome(notice("ended", { endsAt: null }))).facts).toBeNull();
  });

  it("confirmed absent: only the 404 of a company without a sponsorship", async () => {
    expect(await outcome(NOT_FOUND)).toEqual({ facts: null, loading: false, unavailable: false });
    expect(await outcome(json(404, {}))).toEqual({ facts: null, loading: false, unavailable: false });
  });

  it("unavailable: every other answer, a 200 with an empty object included", async () => {
    for (const [name, answer] of NO_ANSWER) {
      expect(await outcome(answer), name).toEqual({ facts: null, loading: false, unavailable: true });
    }
  });

  it("a read under way is loading, and no request and no outcome without a company", async () => {
    expect(await outcome("pending")).toEqual({ facts: null, loading: true, unavailable: false });
    server.calls = [];
    mount(<Probe companyId="" />);
    await settle();
    expect(JSON.parse(screen.getByTestId("probe").textContent ?? "null")).toEqual({ facts: null, loading: false, unavailable: false });
    expect(sponsorshipReads()).toEqual([]);
  });

  it("offline, the request is paused: the read is unavailable and the notice shows its seeded wording", async () => {
    onlineManager.setOnline(false);
    server.sponsorship = notice("active");
    mount(<Probe />);
    await settle();
    expect(JSON.parse(screen.getByTestId("probe").textContent ?? "null")).toEqual({ facts: null, loading: false, unavailable: true });
    expect(server.calls).toEqual([]);
    expect(screen.getByTestId("sponsorship-unavailable-subscribe-title").textContent).toBe(UNAVAILABLE_TITLE);
    expect(screen.getByTestId("sponsorship-unavailable-subscribe-body").textContent).toBe(UNAVAILABLE_BODY);
  });

  it("an answer is readable only as ok, a partner name, one of the four states and, when active, an end instant", () => {
    const good = { ok: true, partnerName: PARTNER, state: "active", startsAt: null, endsAt: ENDS_AT };
    for (const answer of [good, { ...good, state: "held", endsAt: null }, { ...good, state: "ended" }, { ...good, state: "revoked", endsAt: null }, { ...good, endsAt: "2020-01-01T00:00:00.000Z" }]) {
      expect(sponsorshipNoticeReadable(answer)).toBe(true);
    }
    for (const answer of [null, undefined, "active", [], {}, { ok: false, error: "NOT_FOUND" }, { ...good, ok: "true" }, { ...good, partnerName: "  " }, { ...good, partnerName: 7 },
      { ...good, state: "pending_acceptance" }, { ...good, state: "ACTIVE" }, { ...good, state: 1 }, { ...good, endsAt: null }, { ...good, endsAt: "soon" }, { ...good, endsAt: 1935459000000 }]) {
      expect(sponsorshipNoticeReadable(answer)).toBe(false);
    }
  });

  it("the unavailable notice waits for its record while online, then shows the approved record", async () => {
    server.sponsorship = UNAVAILABLE;
    server.records["partner_intake.sponsorship.unavailable"] = { title: "We could not check your membership", body: "Please reload this page shortly." };
    mount(<Probe />);
    expect((await screen.findByTestId("sponsorship-unavailable-subscribe-title")).textContent).toBe("We could not check your membership");
    expect(screen.getByTestId("sponsorship-unavailable-subscribe-body").textContent).toBe("Please reload this page shortly.");
    expect(server.calls.filter((c) => c.includes("/api/guidance")).length).toBe(1);
  });
});

describe("the end date block", () => {
  it("a running sponsorship: the seeded title and sentence with the partner and the date the server sent", async () => {
    server.sponsorship = notice("active");
    mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="settings" />);
    expect((await screen.findByTestId("sponsorship-end-date-settings-title")).textContent).toBe(END_DATE_TITLE);
    expect(screen.getByTestId("sponsorship-end-date-settings-body").textContent).toBe(END_DATE_BODY);
    expect(screen.getByTestId("sponsorship-end-date-settings").getAttribute("role")).toBe("status");
    expect(sponsorshipReads()).toEqual([`GET /api/companies/${COMPANY}/sponsorship-notice`]);
  });

  it("an approved record is what is shown, with its facts filled in", async () => {
    server.sponsorship = notice("active");
    server.records["partner_intake.sponsorship.end_date"] = { title: "Included by {partner}", body: "{partner} covers this membership until {endDate}." };
    mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="settings" />);
    expect((await screen.findByTestId("sponsorship-end-date-settings-title")).textContent).toBe(`Included by ${PARTNER}`);
    expect(screen.getByTestId("sponsorship-end-date-settings-body").textContent).toBe(`${PARTNER} covers this membership until ${ENDS_ON}.`);
  });

  it("an approved record that names a fact the block does not fill gives way to the seeded wording", async () => {
    server.sponsorship = notice("active");
    server.records["partner_intake.sponsorship.end_date"] = { title: "Included by {partner}", body: "{partner} pays {amount} until {endDate}." };
    mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="settings" />);
    expect((await screen.findByTestId("sponsorship-end-date-settings-body")).textContent).toBe(END_DATE_BODY);
    expect(screen.getByTestId("sponsorship-end-date-settings-title").textContent).toBe(`Included by ${PARTNER}`);
  });

  it("the block shows no amount, whatever the answer carries", async () => {
    server.sponsorship = notice("active", { amountMinor: 120000, currency: "CAD", planCode: "gold" });
    mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="settings" />);
    const block = await screen.findByTestId("sponsorship-end-date-settings");
    expect(block.textContent).toBe(END_DATE_TITLE + END_DATE_BODY);
  });

  it("nothing at all for a company without a sponsorship, a failed read, a read under way, or a state that is not running", async () => {
    for (const answer of [NOT_FOUND, UNAVAILABLE, json(401, { ok: false }), json(500, {}), "network" as const, "pending" as const,
      notice("held"), notice("ended"), notice("revoked"), notice("active", { endsAt: "2020-01-01T00:00:00.000Z" }), json(200, {}), json(200, null)]) {
      server.sponsorship = answer;
      const view = mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="settings" />);
      await settle();
      expect(view.container.innerHTML).toBe("");
      cleanup();
    }
  });

  it("no request is made without a company, or when the page hands the facts in", async () => {
    server.sponsorship = notice("active");
    const none = mount(<SponsorshipEndDateBlock companyId="" surface="settings" />);
    await settle();
    expect(none.container.innerHTML).toBe("");
    cleanup();
    mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="subscribe" facts={{ state: "active", partner: PARTNER, endDate: ENDS_ON }} />);
    expect((await screen.findByTestId("sponsorship-end-date-subscribe-body")).textContent).toBe(END_DATE_BODY);
    cleanup();
    const handedNothing = mount(<SponsorshipEndDateBlock companyId={COMPANY} surface="subscribe" facts={null} />);
    await settle();
    expect(handedNothing.container.innerHTML).toBe("");
    expect(sponsorshipReads()).toEqual([]);
  });
});

describe("the membership notice banner", () => {
  beforeEach(() => { server.records = { ...MEMBERSHIP_RECORDS }; });

  it("a running sponsorship: the end date sentence is added after the notice's own sentence and there is no renew link", async () => {
    server.sponsorship = notice("active");
    server.other = [membership()];
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("membership-notice-sponsorship")).textContent).toBe(END_DATE_BODY);
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
    const body = screen.getByTestId("membership-notice-body");
    expect(body.textContent).toBe(`Your Capavate membership ends on ${ENDS_ON}. It does not renew automatically.`);
    expect(body.nextElementSibling).toBe(screen.getByTestId("membership-notice-sponsorship"));
    /* Everything else the notice says is still there. */
    expect(screen.getByTestId("membership-notice-title").textContent).toBe("Your membership ends in 10 days");
    expect(screen.getByTestId("membership-notice-service-reports").textContent).toBe("Investor reports");
    expect(screen.getByTestId("membership-notice-new-period").textContent).toBe("Renewing starts a new membership period.");
    expect(screen.getByTestId("button-membership-notice-dismiss").textContent).toBe("Hide until tomorrow");
  });

  it("a running sponsorship: dismissal works as before, for the calendar day", async () => {
    server.sponsorship = notice("active");
    server.other = [membership()];
    mount(<MembershipNoticeBanner />);
    fireEvent.click(await screen.findByTestId("button-membership-notice-dismiss"));
    expect(screen.queryByTestId("membership-notice")).toBeNull();
    expect(localStorage.getItem(`capavate.membershipNotice.dismissedOn.${COMPANY}`)).toBe(localDayKey());
  });

  it("no sponsorship (404), a held, ended or revoked sponsorship, or one past its end: the notice as it was, with the renew link", async () => {
    for (const answer of [NOT_FOUND, notice("held"), notice("ended"), notice("revoked"), notice("active", { endsAt: "2020-01-01T00:00:00.000Z" })]) {
      server.sponsorship = answer;
      server.other = [membership()];
      mount(<MembershipNoticeBanner />);
      const link = await screen.findByTestId("link-membership-renew");
      expect(link.getAttribute("href")).toBe("/founder/billing");
      expect(link.textContent).toBe("Renew now");
      expect(screen.queryByTestId("membership-notice-sponsorship")).toBeNull();
      expect(screen.getByTestId("membership-notice-body").nextElementSibling).toBe(screen.getByTestId("membership-notice-services"));
      expect(screen.queryByTestId("sponsorship-unavailable-banner")).toBeNull();
      expect(screen.queryByTestId("membership-notice-sponsorship-ended")).toBeNull();
      cleanup();
    }
  });

  it("a read that gave no usable answer: no renew link; the unavailable notice stands in its place and the notice keeps its own sentences", async () => {
    for (const [name, answer] of NO_ANSWER) {
      server.sponsorship = answer;
      server.other = [membership()];
      mount(<MembershipNoticeBanner />);
      expect((await screen.findByTestId("sponsorship-unavailable-banner-title")).textContent, name).toBe(UNAVAILABLE_TITLE);
      expect(screen.getByTestId("sponsorship-unavailable-banner-body").textContent, name).toBe(UNAVAILABLE_BODY);
      expect(screen.queryByTestId("link-membership-renew"), name).toBeNull();
      expect(screen.queryByTestId("membership-notice-sponsorship"), name).toBeNull();
      /* It stands where the renew link was: after the sentence about a new period, last in the notice's text. */
      const block = screen.getByTestId("sponsorship-unavailable-banner");
      expect(block.previousElementSibling, name).toBe(screen.getByTestId("membership-notice-new-period"));
      expect(block.nextElementSibling, name).toBeNull();
      expect(screen.getByTestId("membership-notice-title").textContent, name).toBe("Your membership ends in 10 days");
      expect(screen.getByTestId("membership-notice-body").textContent, name).toBe(`Your Capavate membership ends on ${ENDS_ON}. It does not renew automatically.`);
      expect(screen.getByTestId("membership-notice-service-reports").textContent, name).toBe("Investor reports");
      expect(screen.getByTestId("membership-notice").textContent, name).not.toContain(PARTNER);
      cleanup();
    }
  });

  it("a read that gave no usable answer: dismissal works as before, and an ended membership shows the notice without a renew link", async () => {
    server.sponsorship = UNAVAILABLE;
    server.other = [membership()];
    mount(<MembershipNoticeBanner />);
    fireEvent.click(await screen.findByTestId("button-membership-notice-dismiss"));
    expect(screen.queryByTestId("membership-notice")).toBeNull();
    cleanup();
    localStorage.clear();
    server.other = [membership({ state: "ended", daysLeft: -1, threshold: null, dismissible: false })];
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("sponsorship-unavailable-banner-body")).textContent).toBe(UNAVAILABLE_BODY);
    expect(screen.getByTestId("membership-notice-title").textContent).toBe("Your membership has ended");
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
    expect(screen.queryByTestId("button-membership-notice-dismiss")).toBeNull();
  });

  it("the card told that the read was unavailable shows the notice and no renew link; told nothing, it keeps the link", async () => {
    mount(<MembershipNoticeCard notice={MEMBERSHIP} sponsorshipUnavailable />);
    expect((await screen.findByTestId("sponsorship-unavailable-banner-title")).textContent).toBe(UNAVAILABLE_TITLE);
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
    cleanup();
    mount(<MembershipNoticeCard notice={MEMBERSHIP} sponsorshipUnavailable={false} sponsorship={null} />);
    expect((await screen.findByTestId("link-membership-renew")).getAttribute("href")).toBe("/founder/billing");
    expect(screen.queryByTestId("sponsorship-unavailable-banner")).toBeNull();
  });

  it("while the sponsorship read is under way the notice, and with it the renew link, is not on the page", async () => {
    server.sponsorship = "pending";
    server.other = [membership()];
    mount(<MembershipNoticeBanner />);
    await waitFor(() => expect(server.calls.some((c) => c.includes("/membership-notice"))).toBe(true));
    await settle();
    expect(screen.queryByTestId("membership-notice")).toBeNull();
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
  });

  it("the card on its own, without a sponsorship handed in, is the card as it was", async () => {
    mount(<MembershipNoticeCard notice={MEMBERSHIP} />);
    expect((await screen.findByTestId("link-membership-renew")).getAttribute("href")).toBe("/founder/billing");
    expect(screen.queryByTestId("membership-notice-sponsorship")).toBeNull();
    expect(sponsorshipReads()).toEqual([]);
  });

  it("an ended membership with a running sponsorship still shows no renew link", async () => {
    server.sponsorship = notice("active");
    server.other = [membership({ state: "ended", daysLeft: -1, threshold: null, dismissible: false })];
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("membership-notice-sponsorship")).textContent).toBe(END_DATE_BODY);
    expect(screen.getByTestId("membership-notice-title").textContent).toBe("Your membership has ended");
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
  });
});

describe("the period a partner funded has ended (AM-API-58)", () => {
  const END = Date.parse(ENDS_AT);
  const DAY = 24 * 60 * 60 * 1000;
  /** The membership notice of a company with no access now, whose stated end is the end of the funded period. */
  const FUNDED_PERIOD_ENDED = { state: "ended" as const, periodEnd: ENDS_AT, daysLeft: 0, threshold: null, dismissible: false, sponsoredPeriodEnd: ENDS_AT };
  /** The sponsorship answer before the hourly job has written `ended`, and after. */
  const SWEEP_DELAYED = notice("active");
  const SWEPT = notice("ended");
  const at = (now: number) => { vi.spyOn(Date, "now").mockReturnValue(now); };

  beforeEach(() => { server.records = { ...MEMBERSHIP_RECORDS }; });

  it("before the end instant: the end date sentence, no ended sentence and no renew link", async () => {
    at(END - 1);
    server.sponsorship = notice("active");
    server.other = [membership({ daysLeft: 0, threshold: 7, sponsoredPeriodEnd: null })];
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("membership-notice-sponsorship")).textContent).toBe(END_DATE_BODY);
    expect(screen.queryByTestId("membership-notice-sponsorship-ended")).toBeNull();
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
  });

  it("at the end instant and after it, with the sweep delayed and with the sweep done: the ended sentence with the partner and the date, and the renew link", async () => {
    const cases: Array<[string, number, typeof SWEPT]> = [
      ["at the end instant, sweep delayed", END, SWEEP_DELAYED],
      ["at the end instant, swept", END, SWEPT],
      ["a millisecond after, sweep delayed", END + 1, SWEEP_DELAYED],
      ["a day after, sweep delayed", END + DAY, SWEEP_DELAYED],
      ["a day after, swept", END + DAY, SWEPT],
      ["sixty days after, swept", END + 60 * DAY, SWEPT],
    ];
    for (const [name, now, sponsorship] of cases) {
      at(now);
      server.sponsorship = sponsorship;
      server.other = [membership(FUNDED_PERIOD_ENDED)];
      mount(<MembershipNoticeBanner />);
      const sentence = await screen.findByTestId("membership-notice-sponsorship-ended");
      expect(sentence.textContent, name).toBe(ENDED_BODY);
      /* after the notice's own sentence, which still says that the membership ended */
      expect(screen.getByTestId("membership-notice-title").textContent, name).toBe("Your membership has ended");
      const body = screen.getByTestId("membership-notice-body");
      expect(body.textContent, name).toBe(`Your Capavate membership ended on ${ENDS_ON}.`);
      expect(body.nextElementSibling, name).toBe(sentence);
      /* the ordinary purchase action */
      const link = screen.getByTestId("link-membership-renew");
      expect(link.getAttribute("href"), name).toBe("/founder/billing");
      expect(link.textContent, name).toBe("Renew now");
      expect(screen.queryByTestId("membership-notice-sponsorship"), name).toBeNull();
      expect(screen.queryByTestId("sponsorship-unavailable-banner"), name).toBeNull();
      expect(screen.queryByTestId("button-membership-notice-dismiss"), name).toBeNull();
      expect(screen.getByTestId("membership-notice-service-reports").textContent, name).toBe("Investor reports");
      expect(screen.getByTestId("membership-notice").textContent, name).not.toMatch(/\$|USD|CAD/);
      cleanup();
      vi.restoreAllMocks();
    }
  });

  it("a company with its own membership after the funded period is never told that anything ended", async () => {
    at(END + DAY);
    const LATER = "2032-05-01T03:30:00.000Z";
    const own: Array<[string, Partial<MembershipNoticeView>, string]> = [
      ["its own period is running and its end is near", { state: "ending", periodEnd: LATER, daysLeft: 10, sponsoredPeriodEnd: null }, "Your membership ends in 10 days"],
      ["its own period is running, the field absent", { state: "ending", periodEnd: LATER, daysLeft: 10 }, "Your membership ends in 10 days"],
      ["its own later period has ended", { state: "ended", periodEnd: LATER, daysLeft: 0, threshold: null, dismissible: false, sponsoredPeriodEnd: null }, "Your membership has ended"],
    ];
    for (const [name, over, title] of own) {
      for (const sponsorship of [SWEEP_DELAYED, SWEPT]) {
        server.sponsorship = sponsorship;
        server.other = [membership(over)];
        mount(<MembershipNoticeBanner />);
        expect((await screen.findByTestId("link-membership-renew")).getAttribute("href"), name).toBe("/founder/billing");
        expect(screen.getByTestId("membership-notice-title").textContent, name).toBe(title);
        expect(screen.queryByTestId("membership-notice-sponsorship-ended"), name).toBeNull();
        expect(screen.queryByTestId("membership-notice-sponsorship"), name).toBeNull();
        expect(screen.getByTestId("membership-notice").textContent, name).not.toContain(PARTNER);
        cleanup();
      }
    }
    /* a membership with no end, and one with nothing near, show no notice at all, as before */
    for (const over of [{ state: "no_end" as const, periodEnd: null, daysLeft: null, sponsoredPeriodEnd: null }]) {
      server.sponsorship = SWEPT;
      server.other = [membership(over)];
      const view = mount(<MembershipNoticeBanner />);
      await settle();
      expect(view.container.innerHTML).toBe("");
      cleanup();
    }
  });

  it("the ended sentence is not shown when the two reads do not speak of the same period, or the sponsorship is absent, held or revoked; the renew link stays", async () => {
    at(END + DAY);
    const cases: Array<[string, typeof SWEPT, Partial<MembershipNoticeView>]> = [
      ["another instant", SWEPT, { ...FUNDED_PERIOD_ENDED, sponsoredPeriodEnd: "2031-04-01T00:00:00.000Z" }],
      ["a stated end that is not a date", SWEPT, { ...FUNDED_PERIOD_ENDED, sponsoredPeriodEnd: "soon" }],
      ["no sponsorship", NOT_FOUND, FUNDED_PERIOD_ENDED],
      ["held", notice("held"), FUNDED_PERIOD_ENDED],
      ["revoked", notice("revoked"), FUNDED_PERIOD_ENDED],
      ["ended without an end instant", notice("ended", { endsAt: null }), FUNDED_PERIOD_ENDED],
      ["a notice that does not say ended", SWEPT, { ...FUNDED_PERIOD_ENDED, state: "ending", daysLeft: 3 }],
    ];
    for (const [name, sponsorship, over] of cases) {
      server.sponsorship = sponsorship;
      server.other = [membership(over)];
      mount(<MembershipNoticeBanner />);
      expect((await screen.findByTestId("link-membership-renew")).getAttribute("href"), name).toBe("/founder/billing");
      await settle();
      expect(screen.queryByTestId("membership-notice-sponsorship-ended"), name).toBeNull();
      expect(screen.getByTestId("membership-notice").textContent, name).not.toContain(PARTNER);
      cleanup();
    }
  });

  it("when the sponsorship read gave no usable answer the unavailable notice still stands in place of the renew link, and nothing says a period ended", async () => {
    at(END + DAY);
    server.sponsorship = UNAVAILABLE;
    server.other = [membership(FUNDED_PERIOD_ENDED)];
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("sponsorship-unavailable-banner-body")).textContent).toBe(UNAVAILABLE_BODY);
    expect(screen.queryByTestId("link-membership-renew")).toBeNull();
    expect(screen.queryByTestId("membership-notice-sponsorship-ended")).toBeNull();
  });

  it("an approved record is what is shown, with its facts filled in; one that names a fact the notice does not fill gives way to the seeded wording", async () => {
    at(END + DAY);
    server.sponsorship = SWEPT;
    server.other = [membership(FUNDED_PERIOD_ENDED)];
    server.records["partner_intake.sponsorship.ended"] = { title: "Ended", body: "{partner} included this membership until {endDate}." };
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("membership-notice-sponsorship-ended")).textContent).toBe(`${PARTNER} included this membership until ${ENDS_ON}.`);
    cleanup();
    server.records["partner_intake.sponsorship.ended"] = { title: "Ended", body: "{partner} paid {amount} until {endDate}." };
    mount(<MembershipNoticeBanner />);
    expect((await screen.findByTestId("membership-notice-sponsorship-ended")).textContent).toBe(ENDED_BODY);
  });

  it("the card on its own: the sentence needs the notice's stated end and the ended fact, and shows no amount whatever the notice carries", async () => {
    const ended = { state: "ended" as const, partner: PARTNER, endDate: ENDS_ON, endsAt: ENDS_AT };
    mount(<MembershipNoticeCard notice={{ ...MEMBERSHIP, ...FUNDED_PERIOD_ENDED }} sponsorship={ended} />);
    expect((await screen.findByTestId("membership-notice-sponsorship-ended")).textContent).toBe(ENDED_BODY);
    expect(screen.getByTestId("link-membership-renew").getAttribute("href")).toBe("/founder/billing");
    cleanup();
    mount(<MembershipNoticeCard notice={{ ...MEMBERSHIP, ...FUNDED_PERIOD_ENDED, sponsoredPeriodEnd: null }} sponsorship={ended} />);
    await screen.findByTestId("link-membership-renew");
    await settle();
    expect(screen.queryByTestId("membership-notice-sponsorship-ended")).toBeNull();
    cleanup();
    mount(<MembershipNoticeCard notice={{ ...MEMBERSHIP, ...FUNDED_PERIOD_ENDED }} />);
    await screen.findByTestId("link-membership-renew");
    await settle();
    expect(screen.queryByTestId("membership-notice-sponsorship-ended")).toBeNull();
  });
});

describe("the dashboard notice for a held sponsorship", () => {
  it("held: the seeded title and sentence with the partner, and the dismiss button", async () => {
    server.sponsorship = notice("held");
    mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    expect((await screen.findByTestId("sponsorship-held-notice-title")).textContent).toBe(HELD_TITLE);
    expect(screen.getByTestId("sponsorship-held-notice-body").textContent).toBe(HELD_BODY);
    expect(screen.getByTestId("sponsorship-held-notice").getAttribute("role")).toBe("status");
    expect(screen.getByTestId("button-sponsorship-held-notice-dismiss").textContent).toBe("Hide until tomorrow");
  });

  it("an approved record and the membership notice's own dismiss label are what is shown", async () => {
    server.sponsorship = notice("held");
    server.records["partner_intake.sponsorship.held"] = { title: "Being set up", body: "{partner} is including a membership. We are checking one detail." };
    server.records["membership.notice.dismiss"] = { title: "Hide for today", body: "x" };
    mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    expect((await screen.findByTestId("sponsorship-held-notice-title")).textContent).toBe("Being set up");
    expect(screen.getByTestId("sponsorship-held-notice-body").textContent).toBe(`${PARTNER} is including a membership. We are checking one detail.`);
    expect(screen.getByTestId("button-sponsorship-held-notice-dismiss").textContent).toBe("Hide for today");
  });

  it("an approved record that names a fact the notice does not fill gives way to the seeded wording", async () => {
    server.sponsorship = notice("held");
    server.records["partner_intake.sponsorship.held"] = { title: "Being set up", body: "Held because {reason}." };
    mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    expect((await screen.findByTestId("sponsorship-held-notice-body")).textContent).toBe(HELD_BODY);
  });

  it("the reason for the hold is never shown", async () => {
    server.sponsorship = notice("held", { holdReason: "existing_paid_standing" });
    mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    expect((await screen.findByTestId("sponsorship-held-notice")).textContent).toBe(HELD_TITLE + HELD_BODY + "Hide until tomorrow");
  });

  it("dismissal lasts for the calendar day, is kept for this company only, and the notice returns on another day", async () => {
    server.sponsorship = notice("held");
    const view = mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    fireEvent.click(await screen.findByTestId("button-sponsorship-held-notice-dismiss"));
    expect(view.container.innerHTML).toBe("");
    expect(localStorage.getItem(`capavate.partnerSponsorshipHeldNotice.dismissedOn.${COMPANY}`)).toBe(localDayKey());
    expect(localStorage.length).toBe(1);
    cleanup();
    const again = mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    await settle();
    expect(again.container.innerHTML).toBe("");
    cleanup();
    mount(<SponsorshipHeldNotice companyId="co_other" />);
    expect(await screen.findByTestId("sponsorship-held-notice")).toBeTruthy();
    cleanup();
    localStorage.setItem(`capavate.partnerSponsorshipHeldNotice.dismissedOn.${COMPANY}`, "2000-01-01");
    mount(<SponsorshipHeldNotice companyId={COMPANY} />);
    expect(await screen.findByTestId("sponsorship-held-notice")).toBeTruthy();
  });

  it("nothing at all unless the sponsorship is held", async () => {
    for (const answer of [NOT_FOUND, UNAVAILABLE, json(401, { ok: false }), "network" as const, "pending" as const,
      notice("active"), notice("ended"), notice("revoked"), json(200, { ok: true, state: "held" }), json(200, {})]) {
      server.sponsorship = answer;
      const view = mount(<SponsorshipHeldNotice companyId={COMPANY} />);
      await settle();
      expect(view.container.innerHTML).toBe("");
      cleanup();
    }
    server.sponsorship = notice("held");
    const none = mount(<SponsorshipHeldNotice companyId="" />);
    await act(async () => { await settle(); });
    expect(none.container.innerHTML).toBe("");
  });
});
