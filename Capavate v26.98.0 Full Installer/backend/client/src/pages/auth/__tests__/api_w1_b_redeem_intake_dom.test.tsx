/**
 * Partner Integration API hub · Wave 1 Group B · the intake branch of the redeem page (brief item 8,
 * addendum 4.4): the real Redeem page, the real shared controls, the real guidance reader and the real request
 * error parsing. Only transport, navigation and the role and toast side effects are replaced.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Redeem from "../Redeem";
import { interpolateGuidance } from "@shared/guidanceKeys";
import {
  PARTNER_INTAKE_CLAIM_ENDED,
  PARTNER_INTAKE_CONSENT_LINKAGE_STATUS,
  PARTNER_INTAKE_CONSENT_REQUIRED,
  PARTNER_INTAKE_CONSENT_SHARED,
  PARTNER_INTAKE_DECLINE_CONFIRM,
} from "@shared/partnerIntakeGuidance";

const { navigate, setRole, toast } = vi.hoisted(() => ({ navigate: vi.fn(), setRole: vi.fn(), toast: vi.fn() }));
vi.mock("wouter", () => ({
  useLocation: () => ["/auth/redeem", navigate],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/lib/role", () => ({ useRole: () => ({ setRole }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));

const token = "c".repeat(64);
const PARTNER = "Northwind Accelerator";
const COMPANY = "Tidewater Grid";
const intake = {
  partnerDisplayName: PARTNER,
  companyName: COMPANY,
  sharedFields: ["company.name", "company.websiteUrl", "founder.title"],
  agreementVersion: "2026-11",
  agreementDate: "2026-11-02T10:00:00.000Z",
  claimDeadlineAt: "2026-12-14T09:00:00.000Z",
};

let preview: any;
let previewStatus = 200;
let postBody: any;
let postStatus = 200;
/** What GET /api/guidance answers: a status and a body. 401 is what a person who is not signed in gets. */
let guidance: { status: number; body: unknown };
let fetchMock: ReturnType<typeof vi.fn>;
let qc: QueryClient;

const posts = () => fetchMock.mock.calls.filter(([, options]) => options?.method === "POST");
const guidanceReads = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/guidance"));
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
function mount() {
  window.history.replaceState({}, "", `/auth/redeem?token=${token}`);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><Redeem /></QueryClientProvider>);
}
function newAccountPreview(withIntake: boolean) {
  return {
    ok: true, existingAccount: false, sessionState: "new_account",
    invitation: {
      kind: "team", companyId: "co_fixture", companyName: COMPANY,
      inviteeEmail: "founder@test.example", inviteeName: "Invited Founder",
      role: "owner", expiresAt: intake.claimDeadlineAt,
    },
    ...(withIntake ? { intake } : {}),
  };
}
function fillPasswordAndTerms() {
  fireEvent.change(screen.getByTestId("input-password"), { target: { value: "Fixture-password-1" } });
  fireEvent.change(screen.getByTestId("input-confirm"), { target: { value: "Fixture-password-1" } });
  fireEvent.click(screen.getByTestId("checkbox-tos"));
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  preview = newAccountPreview(true);
  previewStatus = postStatus = 200;
  postBody = { ok: true, kind: "team", redirectTo: "/founder/dashboard", companyId: "co_fixture" };
  guidance = { status: 401, body: { error: "unauthorized" } };
  fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (String(url).includes("/api/auth/redeem/preview")) return response(preview, previewStatus);
    if (String(url).endsWith("/api/auth/redeem") && options?.method === "POST") return response(postBody, postStatus);
    if (String(url).includes("/api/guidance")) return response(guidance.body, guidance.status);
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

describe("an invitation that is not from a partner", () => {
  it("renders no consent block, reads no guidance and sends the claim exactly as before", async () => {
    preview = newAccountPreview(false);
    mount();
    await screen.findByTestId("form-redeem");
    expect(screen.queryByTestId("intake-consent-block")).toBeNull();
    expect(screen.queryByTestId("link-intake-decline")).toBeNull();
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(posts()).toHaveLength(1);
    expect(posts()[0][1].body).toBe(JSON.stringify({ token, password: "Fixture-password-1", agreedToTerms: true }));
    expect(guidanceReads()).toHaveLength(0);
  });

  it("an explicit intake: null is treated the same", async () => {
    preview = { ...newAccountPreview(false), intake: null };
    mount();
    await screen.findByTestId("form-redeem");
    expect(screen.queryByTestId("intake-consent-block")).toBeNull();
    expect(guidanceReads()).toHaveLength(0);
  });
});

describe("the founder of a company set up by a partner", () => {
  it("is told what was shared and under which agreement, in the seeded wording when no record can be read", async () => {
    mount();
    await screen.findByTestId("intake-consent-block");
    await waitFor(() => expect(guidanceReads().length).toBeGreaterThan(0));
    const sharedVars = { partner: PARTNER, sharedFacts: "company name, website and your job title", agreementVersion: "2026-11", agreementDate: "2 November 2026" };
    await waitFor(() =>
      expect(screen.getByTestId("intake-consent-shared-body").textContent).toBe(interpolateGuidance(PARTNER_INTAKE_CONSENT_SHARED.body, sharedVars)),
    );
    expect(screen.getByTestId("intake-consent-shared-title").textContent).toBe(`What ${PARTNER} shared with Capavate`);
    expect(screen.getByTestId("intake-consent-title").textContent).toBe(`What ${PARTNER} can see`);
    expect(screen.getByTestId("intake-consent-text").textContent).toBe(
      interpolateGuidance(PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.body, { partner: PARTNER, company: COMPANY }),
    );
    /* No slot is left unfilled anywhere in the block. */
    expect(screen.getByTestId("intake-consent-block").textContent).not.toMatch(/[{}]/);
    /* The way out is a link to the decline page carrying the same token; following it declines nothing. */
    const declineLink = screen.getByTestId("link-intake-decline");
    expect(declineLink.textContent).toBe(PARTNER_INTAKE_DECLINE_CONFIRM.title);
    expect(declineLink.getAttribute("href")).toBe(`/auth/partner-invitation/decline?token=${token}`);
    expect(screen.getByTestId("checkbox-intake-consent").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByTestId("checkbox-intake-consent").getAttribute("aria-required")).toBe("true");
    expect(screen.queryByTestId("intake-consent-required")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("says nothing about co-founders when the partner named none", async () => {
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.queryByTestId("intake-consent-cofounders")).toBeNull();
    expect(screen.getByTestId("intake-consent-block").textContent).not.toMatch(/co-founder/i);
  });

  it("lists the co-founders the partner named with what was shared, and says that taking the account over sends their invitations (AM-API-32)", async () => {
    preview = { ...newAccountPreview(true), intake: { ...intake, coFounderCount: 2 } };
    mount();
    await screen.findByTestId("intake-consent-block");
    await waitFor(() =>
      expect(screen.getByTestId("intake-consent-shared-body").textContent).toBe(
        `${PARTNER} gave Capavate your name, your email address and these company details: company name, website, your job title and the names and email addresses of 2 co-founders. This was shared under agreement version 2026-11, signed on 2 November 2026.`,
      ),
    );
    expect(screen.getByTestId("intake-consent-cofounders").textContent).toBe(
      `When you take over this account, Capavate sends an invitation in your name to each co-founder ${PARTNER} named, asking them to join ${COMPANY}.`,
    );
    expect(screen.getByTestId("intake-consent-block").textContent).not.toMatch(/[{}]/);

    /* One co-founder reads in the singular; the sentence about the invitations is the same. */
    cleanup();
    preview = { ...newAccountPreview(true), intake: { ...intake, coFounderCount: 1 } };
    mount();
    await screen.findByTestId("intake-consent-block");
    await waitFor(() =>
      expect(screen.getByTestId("intake-consent-shared-body").textContent).toContain("your job title and the name and email address of one co-founder."),
    );
    expect(screen.getByTestId("intake-consent-cofounders")).toBeTruthy();
  });

  it("shows the served sentence about the co-founders when the answer carried one", async () => {
    const wording = {
      [PARTNER_INTAKE_CONSENT_SHARED.key]: { title: PARTNER_INTAKE_CONSENT_SHARED.title, body: PARTNER_INTAKE_CONSENT_SHARED.body, version: null },
      [PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.key]: { title: PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.title, body: PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.body, version: null },
      "partner_intake.consent.cofounders": { title: "Co-founders", body: "Taking over {company} invites the co-founders {partner} named.", version: 4 },
    };
    preview = { ...newAccountPreview(true), intake: { ...intake, coFounderCount: 3, wording } };
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.getByTestId("intake-consent-cofounders").textContent).toBe(`Taking over ${COMPANY} invites the co-founders ${PARTNER} named.`);
    expect(guidanceReads()).toHaveLength(0);
  });

  it("cannot continue without the agreement: the page says so and sends nothing", async () => {
    mount();
    await screen.findByTestId("intake-consent-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    const required = await screen.findByTestId("intake-consent-required");
    expect(required.textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(required.getAttribute("role")).toBe("alert");
    expect(posts()).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
    /* Ticking the box clears the message. */
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    expect(screen.queryByTestId("intake-consent-required")).toBeNull();
  });

  it("sends the agreement with the claim and says the seeded wording was on screen", async () => {
    mount();
    await screen.findByTestId("intake-consent-block");
    await waitFor(() => expect(guidanceReads().length).toBeGreaterThan(0));
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1].body)).toEqual({
      token, password: "Fixture-password-1", agreedToTerms: true,
      intakeConsent: { linkage: true, status: true, shownVersion: null },
    });
    expect(setRole).toHaveBeenCalledWith("founder");
  });

  it("shows the approved wording when it can be read and states its version with the claim", async () => {
    const approved = "I agree that {partner} can see that {company} uses Capavate and whether it is an active member.";
    guidance = {
      status: 200,
      body: {
        ok: true, missing: [],
        records: {
          [PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.key]: {
            body: approved, title: "What {partner} is shown", why: null, example: null, ruleReference: null, glossaryKeys: null, version: 7,
          },
        },
      },
    };
    mount();
    await screen.findByTestId("intake-consent-block");
    await waitFor(() =>
      expect(screen.getByTestId("intake-consent-text").textContent).toBe(interpolateGuidance(approved, { partner: PARTNER, company: COMPANY })),
    );
    expect(screen.getByTestId("intake-consent-title").textContent).toBe(`What ${PARTNER} is shown`);
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(posts()[0][1].body).intakeConsent).toEqual({ linkage: true, status: true, shownVersion: 7 });
  });

  it("asks again when the server answers that the agreement is required", async () => {
    postStatus = 400;
    postBody = { ok: false, kind: "team", error: "CONSENT_REQUIRED" };
    mount();
    await screen.findByTestId("intake-consent-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    const required = await screen.findByTestId("intake-consent-required");
    expect(required.textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(screen.getByTestId("checkbox-intake-consent").getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByTestId("text-redeem-submit-error")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("with an existing account and a matching session, the agreement sits in the accept form and travels with the claim", async () => {
    preview = { ...newAccountPreview(true), existingAccount: true, sessionState: "matching" };
    mount();
    await screen.findByTestId("form-redeem-team-accept");
    expect(screen.getByTestId("form-redeem-team-accept").contains(screen.getByTestId("intake-consent-block"))).toBe(true);
    expect(screen.queryByTestId("input-password")).toBeNull();
    fireEvent.click(screen.getByTestId("checkbox-tos"));
    fireEvent.click(screen.getByTestId("button-accept-team-invitation"));
    expect((await screen.findByTestId("intake-consent-required")).textContent).toBe(PARTNER_INTAKE_CONSENT_REQUIRED.body);
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-accept-team-invitation"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[0][1].body)).toEqual({
      token, agreedToTerms: true, intakeConsent: { linkage: true, status: true, shownVersion: null },
    });
  });
});

/**
 * The wording the answers bound to the token carry (the approved records as the server holds them). The founder
 * is not signed in, so GET /api/guidance answers 401 throughout: nothing here can come from it.
 */
describe("wording edited by an administrator reaches a founder who is not signed in", () => {
  const served = {
    [PARTNER_INTAKE_CONSENT_SHARED.key]: { title: "What {partner} told us", body: "{partner} gave Capavate these details: {sharedFacts}. Agreement {agreementVersion}, signed {agreementDate}.", version: 2 },
    [PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.key]: { title: "What {partner} will see", body: "I agree that {partner} can see that {company} uses Capavate and whether its membership is active.", version: 9 },
    [PARTNER_INTAKE_CONSENT_REQUIRED.key]: { title: "Agreement needed", body: "Tick the box to carry on.", version: 3 },
    [PARTNER_INTAKE_DECLINE_CONFIRM.key]: { title: "No, I do not want this account", body: "Unused on this page.", version: 5 },
  };

  it("shows the served sentences with their slots filled, reads no guidance, and states the served version with the claim", async () => {
    preview = { ...newAccountPreview(true), intake: { ...intake, wording: served } };
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.getByTestId("intake-consent-shared-title").textContent).toBe(`What ${PARTNER} told us`);
    expect(screen.getByTestId("intake-consent-shared-body").textContent).toContain(`${PARTNER} gave Capavate these details: `);
    expect(screen.getByTestId("intake-consent-title").textContent).toBe(`What ${PARTNER} will see`);
    expect(screen.getByTestId("intake-consent-text").textContent).toBe(
      `I agree that ${PARTNER} can see that ${COMPANY} uses Capavate and whether its membership is active.`,
    );
    expect(screen.getByTestId("link-intake-decline").textContent).toBe("No, I do not want this account");
    expect(screen.getByTestId("intake-consent-block").textContent).not.toMatch(/[{}]/);

    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    expect((await screen.findByTestId("intake-consent-required")).textContent).toBe("Tick the box to carry on.");
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[0][1].body).intakeConsent).toEqual({ linkage: true, status: true, shownVersion: 9 });
    expect(guidanceReads()).toHaveLength(0);
  });

  it("states null when the served wording is the seeded wording", async () => {
    const seededWording = Object.fromEntries(
      [PARTNER_INTAKE_CONSENT_SHARED, PARTNER_INTAKE_CONSENT_LINKAGE_STATUS, PARTNER_INTAKE_CONSENT_REQUIRED, PARTNER_INTAKE_DECLINE_CONFIRM]
        .map((seed) => [seed.key, { title: seed.title, body: seed.body, version: null }]),
    );
    preview = { ...newAccountPreview(true), intake: { ...intake, wording: seededWording } };
    mount();
    await screen.findByTestId("intake-consent-block");
    expect(screen.getByTestId("intake-consent-text").textContent).toBe(
      interpolateGuidance(PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.body, { partner: PARTNER, company: COMPANY }),
    );
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[0][1].body).intakeConsent).toEqual({ linkage: true, status: true, shownVersion: null });
    expect(guidanceReads()).toHaveLength(0);
  });

  it("when the sentence changed while the page was open, it reads the invitation again, shows the new sentence and asks again", async () => {
    preview = { ...newAccountPreview(true), intake: { ...intake, wording: served } };
    postStatus = 400;
    postBody = { ok: false, kind: "team", error: "CONSENT_REQUIRED" };
    mount();
    await screen.findByTestId("intake-consent-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    /* An administrator approves a new version before the founder presses the button. */
    const newer = { ...served, [PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.key]: { title: "What {partner} will see", body: "I agree that {partner} can see {company} on Capavate.", version: 10 } };
    preview = { ...newAccountPreview(true), intake: { ...intake, wording: newer } };
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(screen.getByTestId("intake-consent-text").textContent).toBe(`I agree that ${PARTNER} can see ${COMPANY} on Capavate.`));
    expect(screen.getByTestId("checkbox-intake-consent").getAttribute("aria-checked")).toBe("false");
    expect(JSON.parse(posts()[0][1].body).intakeConsent.shownVersion).toBe(9);

    postStatus = 200;
    postBody = { ok: true, kind: "team", redirectTo: "/founder/dashboard", companyId: "co_fixture" };
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/founder/dashboard"));
    expect(JSON.parse(posts()[1][1].body).intakeConsent.shownVersion).toBe(10);
  });

  it("the ended page shows the sentence the 410 carried, on arrival and when the claim is refused", async () => {
    const endedWording = { [PARTNER_INTAKE_CLAIM_ENDED.key]: { title: "This invitation is closed", body: "Ask {partner} to send a new one.", version: 3 } };
    previewStatus = 410;
    preview = { ok: false, kind: "team", error: "INVITATION_ENDED", partnerDisplayName: PARTNER, wording: endedWording };
    mount();
    expect((await screen.findByTestId("text-intake-invitation-ended")).textContent).toBe(`Ask ${PARTNER} to send a new one.`);
    expect(screen.getByRole("heading", { name: "This invitation is closed" })).toBeTruthy();
    expect(guidanceReads()).toHaveLength(0);
    cleanup();

    previewStatus = 200;
    preview = { ...newAccountPreview(true), intake: { ...intake, wording: served } };
    postStatus = 410;
    postBody = { ok: false, kind: "team", error: "INVITATION_ENDED", partnerDisplayName: PARTNER, wording: endedWording };
    mount();
    await screen.findByTestId("intake-consent-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    expect((await screen.findByTestId("text-intake-invitation-ended")).textContent).toBe(`Ask ${PARTNER} to send a new one.`);
    expect(screen.getByRole("heading", { name: "This invitation is closed" })).toBeTruthy();
    expect(guidanceReads()).toHaveLength(0);
  });
});

describe("an invitation from a partner that has ended", () => {
  it("says so on arrival, names the partner and offers no form", async () => {
    previewStatus = 410;
    preview = { ok: false, kind: "team", error: "INVITATION_ENDED", partnerDisplayName: PARTNER };
    mount();
    const ended = await screen.findByTestId("text-intake-invitation-ended");
    expect(ended.textContent).toBe(interpolateGuidance(PARTNER_INTAKE_CLAIM_ENDED.body, { partner: PARTNER }));
    expect(screen.getByRole("heading", { name: PARTNER_INTAKE_CLAIM_ENDED.title })).toBeTruthy();
    expect(screen.queryByTestId("form-redeem")).toBeNull();
    expect(screen.queryByTestId("text-redeem-error")).toBeNull();
    expect(screen.queryByTestId("input-password")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("says so when the claim itself is refused because the window closed while the page was open", async () => {
    postStatus = 410;
    postBody = { ok: false, kind: "team", error: "INVITATION_ENDED", partnerDisplayName: PARTNER };
    mount();
    await screen.findByTestId("intake-consent-block");
    fillPasswordAndTerms();
    fireEvent.click(screen.getByTestId("checkbox-intake-consent"));
    fireEvent.click(screen.getByTestId("button-submit-redeem"));
    const ended = await screen.findByTestId("text-intake-invitation-ended");
    expect(ended.textContent).toBe(interpolateGuidance(PARTNER_INTAKE_CLAIM_ENDED.body, { partner: PARTNER }));
    expect(screen.queryByTestId("form-redeem")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(setRole).not.toHaveBeenCalled();
  });

  it("an ordinary expired team invitation keeps its own wording", async () => {
    previewStatus = 410;
    preview = { ok: false, kind: "team", error: "expired" };
    mount();
    const text = await screen.findByTestId("text-redeem-error");
    expect(text.textContent).toBe("This invitation has expired. Ask for a new invitation.");
    expect(screen.queryByTestId("text-intake-invitation-ended")).toBeNull();
    expect(guidanceReads()).toHaveLength(0);
  });
});
