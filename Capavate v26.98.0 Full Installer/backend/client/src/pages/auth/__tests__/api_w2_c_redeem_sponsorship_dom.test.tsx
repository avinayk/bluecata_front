/**
 * Partner API hub · Wave 2 · Group C — the redeem page when a membership the partner includes is waiting
 * for the founder (W2_INTERFACES section 6): the real Redeem page, the real shared controls and the real
 * request error parsing. Only transport, navigation and the role and toast side effects are replaced.
 *
 * The preview carries `intake.sponsorship` only for a funded plan. A network plan and no plan carry none,
 * and the page then shows and sends exactly what it did before. When the preview says the sponsorship wording
 * could not be read (`wordingUnavailable: true`, AM-API-55) the page shows the held explanation in place of
 * the agreement, asks for no third agreement and still sends the claim.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Redeem from "../Redeem";
import { interpolateGuidance } from "@shared/guidanceKeys";
import {
  PARTNER_INTAKE_CONSENT_LINKAGE_STATUS,
  PARTNER_INTAKE_CONSENT_REQUIRED,
  PARTNER_INTAKE_CONSENT_SHARED,
  PARTNER_INTAKE_CONSENT_SPONSORSHIP,
  PARTNER_INTAKE_DECLINE_CONFIRM,
  PARTNER_INTAKE_SPONSORSHIP_HELD,
} from "@shared/partnerIntakeGuidance";

const { navigate, setRole, toast } = vi.hoisted(() => ({ navigate: vi.fn(), setRole: vi.fn(), toast: vi.fn() }));
vi.mock("wouter", () => ({
  useLocation: () => ["/auth/redeem", navigate],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/lib/role", () => ({ useRole: () => ({ setRole }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));

const token = "d".repeat(64);
const PARTNER = "Northwind Accelerator";
const COMPANY = "Tidewater Grid";
const ENDS_AT = "2027-11-14T16:20:05.123Z";
const served = (seed: { title: string; body: string }, version: number | null = null) => ({ title: seed.title, body: seed.body, version });
const wording = {
  [PARTNER_INTAKE_CONSENT_SHARED.key]: served(PARTNER_INTAKE_CONSENT_SHARED),
  [PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.key]: served(PARTNER_INTAKE_CONSENT_LINKAGE_STATUS),
  [PARTNER_INTAKE_CONSENT_REQUIRED.key]: served(PARTNER_INTAKE_CONSENT_REQUIRED),
  [PARTNER_INTAKE_DECLINE_CONFIRM.key]: served(PARTNER_INTAKE_DECLINE_CONFIRM),
};
const intake = {
  partnerDisplayName: PARTNER,
  companyName: COMPANY,
  sharedFields: ["company.name"],
  agreementVersion: "2026-11",
  agreementDate: "2026-11-02T10:00:00.000Z",
  claimDeadlineAt: "2026-12-14T09:00:00.000Z",
  wording,
};
const sponsorship = (over: Record<string, unknown> = {}) => ({
  planCode: "NW-ANNUAL",
  displayName: "Northwind annual membership",
  sponsoredTermMonths: 12,
  endsAtIfAcceptedToday: ENDS_AT,
  wording: served(PARTNER_INTAKE_CONSENT_SPONSORSHIP),
  ...over,
});

let preview: any;
let postBody: any;
let postStatus = 200;
let fetchMock: ReturnType<typeof vi.fn>;
let qc: QueryClient;

const posts = () => fetchMock.mock.calls.filter(([, options]) => options?.method === "POST");
const previews = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/auth/redeem/preview"));
const guidanceReads = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/guidance"));
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
function mount() {
  window.history.replaceState({}, "", `/auth/redeem?token=${token}`);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><Redeem /></QueryClientProvider>);
}
function ownerPreview(intakeView: unknown, over: Record<string, unknown> = {}) {
  return {
    ok: true, existingAccount: false, sessionState: "new_account",
    invitation: { kind: "team", companyId: "co_fixture", companyName: COMPANY, inviteeEmail: "founder@test.example", inviteeName: "Invited Founder", role: "owner", expiresAt: intake.claimDeadlineAt },
    ...(intakeView ? { intake: intakeView } : {}),
    ...over,
  };
}
function fillPasswordAndTerms() {
  fireEvent.change(screen.getByTestId("input-password"), { target: { value: "Fixture-password-1" } });
  fireEvent.change(screen.getByTestId("input-confirm"), { target: { value: "Fixture-password-1" } });
  fireEvent.click(screen.getByTestId("checkbox-tos"));
}
const ticked = (testId: string) => screen.getByTestId(testId).getAttribute("aria-checked");

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  preview = ownerPreview({ ...intake, sponsorship: sponsorship() });
  postStatus = 200;
  postBody = { ok: true, kind: "team", redirectTo: "/founder/dashboard", companyId: "co_fixture" };
  fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (String(url).includes("/api/auth/redeem/preview")) return response(preview, 200);
    if (String(url).endsWith("/api/auth/redeem") && options?.method === "POST") return response(postBody, postStatus);
    if (String(url).includes("/api/guidance")) return response({ error: "unauthorized" }, 401);
    throw new Error(`Unexpected local fixture request: ${String(url)}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  qc?.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("no membership is waiting for the founder", () => {
  it("a company with no plan: no sponsorship agreement is shown and the claim is sent exactly as before", async () => {
    preview = ownerPreview(intake);
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.queryByTestId("intake-sponsorship-block")).toBeNull();
    expect(screen.queryByTestId("checkbox-intake-sponsorship")).toBeNull();
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(posts()[0][1].body).toBe(JSON.stringify({ token, password: "Fixture-password-1", agreedToTerms: true, intakeConsent: { linkage: true, status: true, shownVersion: null } }));
  });

  it("a network plan (the preview carries no sponsorship, or null): the same", async () => {
    preview = ownerPreview({ ...intake, sponsorship: null });
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.queryByTestId("intake-sponsorship-block")).toBeNull();
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(posts()[0][1].body).intakeConsent).toEqual({ linkage: true, status: true, shownVersion: null });
  });

  it("a term of zero months is not a sponsorship to agree to", async () => {
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ sponsoredTermMonths: 0 }) });
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.queryByTestId("intake-sponsorship-block")).toBeNull();
  });

  it("an invitation that is not from a partner shows nothing of it", async () => {
    preview = ownerPreview(null);
    mount();
    await screen.findByTestId("form-redeem");
    expect(screen.queryByTestId("intake-sponsorship-block")).toBeNull();
    expect(guidanceReads()).toHaveLength(0);
  });
});

describe("a membership the partner includes is waiting for the founder", () => {
  it("shows the plan's consent sentence with the partner, the term and the end date the server sent, and no amount", async () => {
    mount();
    const block = await screen.findByTestId("intake-sponsorship-block");
    expect(screen.getByTestId("intake-sponsorship-title").textContent).toBe(`Membership included by ${PARTNER}`);
    expect(screen.getByTestId("intake-sponsorship-text").textContent).toBe(
      `I accept the Capavate membership that ${PARTNER} is including for this company. It runs for 12 months from today and ends on 14 November 2027. It does not renew automatically. After that date the membership continues only if I choose to continue it, at the regular price in force at that time.`,
    );
    expect(screen.getByTestId("intake-sponsorship-text").textContent).toBe(
      interpolateGuidance(PARTNER_INTAKE_CONSENT_SPONSORSHIP.body, { partner: PARTNER, months: "12 months", endDate: "14 November 2027" }),
    );
    expect(block.textContent).not.toMatch(/[{}]/);
    expect(block.textContent).not.toMatch(/[$€£¥]|\bUSD\b|\bCAD\b/);
    expect(ticked("checkbox-intake-sponsorship")).toBe("false");
    expect(screen.getByTestId("checkbox-intake-sponsorship").getAttribute("aria-required")).toBe("true");
    expect(screen.queryByTestId("intake-sponsorship-required")).toBeNull();
    /* the wording came with the preview: nothing is read from the guidance store */
    expect(guidanceReads()).toHaveLength(0);
    /* it sits in the form, after the agreement about what the partner can see */
    const form = screen.getByTestId("form-redeem");
    expect(form.contains(block)).toBe(true);
    expect(screen.getByTestId("intake-consent-block").compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("prints the date of the instant the server sent, in UTC, and a term of one month in the singular", async () => {
    /* 23:30 UTC on the last day of February is still 28 February, whatever the reader's clock says */
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ sponsoredTermMonths: 1, endsAtIfAcceptedToday: "2027-02-28T23:30:00.000Z" }) });
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    expect(screen.getByTestId("intake-sponsorship-text").textContent).toContain("It runs for 1 month from today and ends on 28 February 2027.");
  });

  it("shows the wording an administrator approved, and states its version with the claim", async () => {
    preview = ownerPreview({
      ...intake,
      sponsorship: sponsorship({ wording: { title: "Included by {partner}", body: "I accept {months} of membership from {partner}, ending on {endDate}. It does not renew by itself.", version: 6 } }),
    });
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    expect(screen.getByTestId("intake-sponsorship-title").textContent).toBe(`Included by ${PARTNER}`);
    expect(screen.getByTestId("intake-sponsorship-text").textContent).toBe(`I accept 12 months of membership from ${PARTNER}, ending on 14 November 2027. It does not renew by itself.`);
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(posts()[0][1].body).intakeConsent).toEqual({
      linkage: true, status: true, shownVersion: null, sponsorship: true, sponsorshipShownVersion: 6, sponsorshipShownEndsAt: ENDS_AT,
    });
  });

  it("shows the seeded wording, and says so with the claim, when the preview carried none", async () => {
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ wording: null }) });
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    expect(screen.getByTestId("intake-sponsorship-text").textContent).toBe(
      interpolateGuidance(PARTNER_INTAKE_CONSENT_SPONSORSHIP.body, { partner: PARTNER, months: "12 months", endDate: "14 November 2027" }),
    );
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(posts()[0][1].body).intakeConsent.sponsorshipShownVersion).toBeNull();
  });

  it("is required: the page says so under the box that is not ticked and sends nothing", async () => {
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    /* neither box ticked: both say so */
    expect((await screen.findByTestId("intake-consent-required")).textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(screen.getByTestId("intake-sponsorship-required").textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(screen.getByTestId("intake-sponsorship-required").getAttribute("role")).toBe("alert");
    expect(posts()).toHaveLength(0);
    /* the first agreement alone is not enough */
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    expect(screen.queryByTestId("intake-consent-required")).toBeNull();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    expect(screen.getByTestId("intake-sponsorship-required")).toBeTruthy();
    expect(posts()).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
    /* ticking the box clears the message, and the claim goes */
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    expect(screen.queryByTestId("intake-sponsorship-required")).toBeNull();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(posts()).toHaveLength(1);
  });

  it("the sponsorship box alone is not enough either", async () => {
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    expect((await screen.findByTestId("intake-consent-required")).textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(screen.queryByTestId("intake-sponsorship-required")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("sends the agreement, the version shown and the end instant exactly as the server sent it", async () => {
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(posts()).toHaveLength(1);
    expect(posts()[0][1].body).toBe(JSON.stringify({
      token, password: "Fixture-password-1", agreedToTerms: true,
      intakeConsent: { linkage: true, status: true, shownVersion: null, sponsorship: true, sponsorshipShownVersion: null, sponsorshipShownEndsAt: ENDS_AT },
    }));
    expect(setRole).toHaveBeenCalledWith("founder");
  });

  it("shows the served required sentence when an administrator changed it", async () => {
    preview = ownerPreview({ ...intake, wording: { ...wording, [PARTNER_INTAKE_CONSENT_REQUIRED.key]: { title: "Agreement needed", body: "Tick the box to carry on.", version: 3 } }, sponsorship: sponsorship() });
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    expect((await screen.findByTestId("intake-sponsorship-required")).textContent).toBe("Tick the box to carry on.");
  });

  it("when the server answers that the agreement is required, the page reads the preview again, prints the new end date and asks again", async () => {
    postStatus = 400;
    postBody = { ok: false, kind: "team", error: "CONSENT_REQUIRED" };
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    expect(previews()).toHaveLength(1);
    /* the day changed since the page was opened: the term now ends a day later */
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ endsAtIfAcceptedToday: "2027-11-15T00:00:07.000Z" }) });
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(screen.getByTestId("intake-sponsorship-text").textContent).toContain("ends on 15 November 2027."));
    expect(previews()).toHaveLength(2);
    expect(JSON.parse(posts()[0][1].body).intakeConsent.sponsorshipShownEndsAt).toBe(ENDS_AT);
    expect(ticked("checkbox-intake-sponsorship")).toBe("false");
    expect(ticked("checkbox-intake-consent")).toBe("false");
    expect(screen.getByTestId("intake-sponsorship-required").textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(screen.queryByTestId("text-redeem-submit-error")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    /* agreeing again sends the end instant now on screen */
    postStatus = 200;
    postBody = { ok: true, kind: "team", redirectTo: "/founder/dashboard", companyId: "co_fixture" };
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[1][1].body).intakeConsent).toEqual({
      linkage: true, status: true, shownVersion: null, sponsorship: true, sponsorshipShownVersion: null, sponsorshipShownEndsAt: "2027-11-15T00:00:07.000Z",
    });
  });

  it("a tick counts only for the text it was made under: a new end date or a new wording version on screen reads unticked", async () => {
    mount();
    await screen.findByTestId("intake-sponsorship-block");
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    expect(ticked("checkbox-intake-sponsorship")).toBe("true");
    /* the same day, a later instant: the text is the same, the tick stands */
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ endsAtIfAcceptedToday: "2027-11-14T18:00:00.000Z" }) });
    await qc.invalidateQueries();
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect(ticked("checkbox-intake-sponsorship")).toBe("true");
    /* another day: the box reads unticked */
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ endsAtIfAcceptedToday: "2027-11-15T00:00:01.000Z" }) });
    await qc.invalidateQueries();
    await waitFor(() => expect(screen.getByTestId("intake-sponsorship-text").textContent).toContain("15 November 2027"));
    expect(ticked("checkbox-intake-sponsorship")).toBe("false");
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    expect(ticked("checkbox-intake-sponsorship")).toBe("true");
    /* the wording was approved in a new version: unticked again */
    preview = ownerPreview({ ...intake, sponsorship: sponsorship({ endsAtIfAcceptedToday: "2027-11-15T00:00:01.000Z", wording: { ...served(PARTNER_INTAKE_CONSENT_SPONSORSHIP), version: 2 } }) });
    await qc.invalidateQueries();
    await waitFor(() => expect(ticked("checkbox-intake-sponsorship")).toBe("false"));
  });

  it("with an existing account and a matching session, the agreement sits in the accept form and travels with the claim", async () => {
    preview = ownerPreview({ ...intake, sponsorship: sponsorship() }, { existingAccount: true, sessionState: "matching" });
    mount();
    const form = await screen.findByTestId("form-redeem-team-accept");
    expect(form.contains(screen.getByTestId("intake-sponsorship-block"))).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-tos"));
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-accept-team-invitation"));
    expect((await screen.findByTestId("intake-sponsorship-required")).textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-accept-team-invitation"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[0][1].body)).toEqual({
      token, agreedToTerms: true,
      intakeConsent: { linkage: true, status: true, shownVersion: null, sponsorship: true, sponsorshipShownVersion: null, sponsorshipShownEndsAt: ENDS_AT },
    });
  });
});

describe("the sponsorship wording could not be read (AM-API-55)", () => {
  /** The sponsorship of a preview whose wording the server could not read, as the server sends it. */
  const unreadable = (over: Record<string, unknown> = {}) => sponsorship({ wording: null, wordingUnavailable: true, heldWording: served(PARTNER_INTAKE_SPONSORSHIP_HELD), ...over });
  const HELD_BODY = `Your included membership from ${PARTNER} is being set up. Capavate is checking one detail before it starts. Nothing is needed from you.`;

  it("shows the held explanation in place of the agreement: no sponsorship box, no term, no end date and no amount", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable() });
    mount();
    const held = await screen.findByTestId("intake-sponsorship-held");
    expect(screen.getByTestId("intake-sponsorship-held-title").textContent).toBe("Your included membership is being set up");
    expect(screen.getByTestId("intake-sponsorship-held-body").textContent).toBe(HELD_BODY);
    expect(held.getAttribute("role")).toBe("status");
    expect(held.textContent).toBe("Your included membership is being set up" + HELD_BODY);
    expect(screen.queryByTestId("intake-sponsorship-block")).toBeNull();
    expect(screen.queryByTestId("checkbox-intake-sponsorship")).toBeNull();
    expect(held.querySelector("input, button, [role=checkbox]")).toBeNull();
    expect(document.body.textContent).not.toContain("12 months");
    expect(document.body.textContent).not.toContain("14 November 2027");
    expect(document.body.textContent).not.toMatch(/\$|USD|CAD/);
    /* it stands where the agreement stands: after the consent block, before the terms box */
    const consent = screen.getByTestId("intake-consent-block");
    expect(consent.compareDocumentPosition(held) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(held.compareDocumentPosition(screen.getByTestId("checkbox-tos")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    /* the linkage and status agreement and the decline link are still there */
    expect(screen.getByTestId("checkbox-intake-consent")).toBeTruthy();
    expect(screen.getByTestId("link-intake-decline")).toBeTruthy();
    expect(guidanceReads()).toHaveLength(0);
  });

  it("asks for no third agreement and still sends the claim, with the linkage and status agreement only", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable() });
    mount();
    await screen.findByTestId("intake-sponsorship-held");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(posts()).toHaveLength(1);
    expect(posts()[0][1].body).toBe(JSON.stringify({ token, password: "Fixture-password-1", agreedToTerms: true, intakeConsent: { linkage: true, status: true, shownVersion: null } }));
    expect(screen.queryByTestId("intake-sponsorship-required")).toBeNull();
  });

  it("the linkage and status agreement is still required", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable() });
    mount();
    await screen.findByTestId("intake-sponsorship-held");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    expect((await screen.findByTestId("intake-consent-required")).textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(screen.queryByTestId("intake-sponsorship-required")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("shows the held wording an administrator approved, with the partner's name filled in", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable({ heldWording: { title: "Being set up", body: "{partner} is including a membership. We are checking one detail.", version: 3 } }) });
    mount();
    expect((await screen.findByTestId("intake-sponsorship-held-title")).textContent).toBe("Being set up");
    expect(screen.getByTestId("intake-sponsorship-held-body").textContent).toBe(`${PARTNER} is including a membership. We are checking one detail.`);
  });

  it("shows the seeded held wording when the preview carried none, or carried wording with a fact this page does not fill", async () => {
    for (const heldWording of [undefined, null, { title: "Being set up", body: "Held because {reason}.", version: 2 }, { title: "x", body: "  ", version: 1 }]) {
      preview = ownerPreview({ ...intake, sponsorship: unreadable({ heldWording }) });
      mount();
      expect((await screen.findByTestId("intake-sponsorship-held-body")).textContent).toBe(HELD_BODY);
      expect(screen.queryByTestId("checkbox-intake-sponsorship")).toBeNull();
      cleanup();
      qc.clear();
    }
  });

  it("the flag decides, whatever else the block carries: only the literal true shows the held explanation", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable({ wording: served(PARTNER_INTAKE_CONSENT_SPONSORSHIP) }) });
    mount();
    await screen.findByTestId("intake-sponsorship-held");
    expect(screen.queryByTestId("checkbox-intake-sponsorship")).toBeNull();
    cleanup();
    qc.clear();
    for (const flag of [false, "true", 1, null]) {
      preview = ownerPreview({ ...intake, sponsorship: sponsorship({ wordingUnavailable: flag }) });
      mount();
      await screen.findByTestId("intake-sponsorship-block");
      expect(screen.queryByTestId("intake-sponsorship-held")).toBeNull();
      cleanup();
      qc.clear();
    }
  });

  it("when the wording is readable again at the claim, the page reads the preview again, shows the agreement and asks for it", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable() });
    postStatus = 400;
    postBody = { ok: false, kind: "team", error: "CONSENT_REQUIRED" };
    mount();
    await screen.findByTestId("intake-sponsorship-held");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    preview = ownerPreview({ ...intake, sponsorship: sponsorship() });
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await screen.findByTestId("intake-sponsorship-block");
    expect(previews()).toHaveLength(2);
    expect(screen.queryByTestId("intake-sponsorship-held")).toBeNull();
    expect(JSON.parse(posts()[0][1].body).intakeConsent).toEqual({ linkage: true, status: true, shownVersion: null });
    expect(ticked("checkbox-intake-sponsorship")).toBe("false");
    expect(navigate).not.toHaveBeenCalled();
    postStatus = 200;
    postBody = { ok: true, kind: "team", redirectTo: "/founder/dashboard", companyId: "co_fixture" };
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("checkbox-intake-sponsorship"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[1][1].body).intakeConsent).toEqual({
      linkage: true, status: true, shownVersion: null, sponsorship: true, sponsorshipShownVersion: null, sponsorshipShownEndsAt: ENDS_AT,
    });
  });

  it("with an existing account and a matching session, the held explanation sits in the accept form and the claim is sent without a third agreement", async () => {
    preview = ownerPreview({ ...intake, sponsorship: unreadable() }, { existingAccount: true, sessionState: "matching" });
    mount();
    const form = await screen.findByTestId("form-redeem-team-accept");
    expect(form.contains(screen.getByTestId("intake-sponsorship-held"))).toBe(true);
    expect(screen.queryByTestId("checkbox-intake-sponsorship")).toBeNull();
    fireEvent.click(screen.getByTestId("checkbox-tos"));
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-accept-team-invitation"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[0][1].body)).toEqual({ token, agreedToTerms: true, intakeConsent: { linkage: true, status: true, shownVersion: null } });
  });
});
