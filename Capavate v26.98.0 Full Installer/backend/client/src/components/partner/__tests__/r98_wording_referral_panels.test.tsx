/**
 * Release 26.98.0 · the words of the referral request panels: the founder's panel, the partner's list and the
 * partner's setting.
 *
 * Every request goes through the real `apiRequest`, with `fetch` answering; nothing is asked of a live server.
 * The text read is answered 503 unless a case serves approved records, so the panels show the generated copy.
 *
 *   1. the founder's panel shows the count of reminders and the note on the record, or the typed sentence that
 *      the status is unavailable followed by the same note
 *   2. the proposed relationship is named by its line, with one full stop
 *   3. the partner's two options of the mode read their lines and keep their values
 *   4. the note on scope and the note under the setting
 *   5. what is not changed: the two sentences a person ticks, the two boxes for the letter, the line on the letter
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FounderReferralProgram, PartnerReferralNoticeSettings, PartnerReferralRequests } from "../CompanyReferralRequests";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

const F = "founder.referral_request.";
const W = "partner.workspace.";
/* The lines in the words of the wave file. */
const COUNTS = "Optional email reminders: {sent} sent, {queued} waiting, {review} need review.";
const RECORD_NOTE = "The request on this page is the record. A reminder marked as sent may still not have reached an inbox.";
const PROPOSED_A = "Mode A. The partner acts for your company.";
const PROPOSED_B = "Mode B. The partner advises; you act.";
const SCOPE_NOTE = "Scope describes the services you propose. This form does not create a signed letter and gives your firm no authority to act for the founder.";
const SETTING_NOTE = "Off unless you turn it on. When it is on, your firm's managing partners, associates and business development members may each get a short reminder at their account email. The reminder holds no founder details; those stay on the request page after sign-in. This setting is saved on its own, apart from the other settings.";
const UNAVAILABLE = "Optional email status is unavailable.";
/* Words the panels showed before this release. */
const EARLIER = [
  "handed to the mail provider", "awaiting handoff", "The in-app request remains authoritative", "mailbox delivery confirmation",
  "delegated services", "non-delegated client relationship", "verified authority evidence",
  "Scope describes the proposed services", "authority grant", "Off by default", "eligible partner seats", "signed-in request queue",
];

const future = () => new Date(Date.now() + 86_400_000).toISOString();
const preview = { companyName: "Consented Company", contactName: "Founder Person", contactEmail: "founder@example.invalid", contactPhone: null };
const purposes = ["round_preparation", "capital_sourcing", "advisory", "vehicle_formation"].map((key, sort) => ({
  key, labelGuidanceKey: `help_request.purpose.${key}.label`, descriptionGuidanceKey: `help_request.purpose.${key}.description`, sort,
}));
function context(extra: Record<string, unknown> = {}) {
  return { canManage: true, referral: { id: "ref_a", endsAt: future() },
    display: { kind: "referral", label: "Advisory Partner", partnerId: "partner_a", referralId: "ref_a", engagementId: null },
    contactPreview: preview, requests: [], engagements: [], purposes, linkedPartner: null, formationQuote: null, ...extra };
}
function request(id: string, message: string, extra: Record<string, unknown> = {}) {
  return { id, companyId: "company_a", purpose: "advisory", message,
    state: "requested", version: 1, responseDueAt: future(), expiresAt: future(), overdue: false,
    contactSnapshot: preview, deliveryState: "pending", conversion: null,
    acceptedMode: null, acceptedScope: [], acceptanceVersion: null, declineReason: null, ...extra };
}
const partnerCard = (extra: Record<string, unknown> = {}) => ({
  ...request("help_a", "Please help plan our round.", { state: "acknowledged", ...extra }), companyName: preview.companyName,
  contact: { contactName: preview.contactName, contactEmail: preview.contactEmail, contactPhone: null },
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let guidanceMode: "unavailable" | "approved" = "unavailable";
let guidanceUrls: string[] = [];
let founderContext: unknown = context();
let partnerRequests: unknown[] = [];
let posts: string[] = [];
const clients: QueryClient[] = [];

/* An approved record with other words than the copy. The line of the counts keeps its three names. */
const recordBody = (key: string) => (key === F + "reminder_counts" ? "Record of the counts: {sent} / {queued} / {review};" : `Record body of ${key};`);

beforeEach(() => {
  guidanceMode = "unavailable";
  guidanceUrls = [];
  founderContext = context();
  partnerRequests = [];
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    if (address === "/api/guidance") {
      guidanceUrls.push(u);
      const keys = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").filter((k) => k.startsWith(F) || k.startsWith(W));
      if (guidanceMode === "unavailable" || keys.length === 0) return json(503, { ok: false });
      const records: Record<string, unknown> = {};
      for (const k of keys) records[k] = { title: `Record title of ${k};`, body: recordBody(k), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json(200, { ok: true, records, missing: [] });
    }
    if (method !== "GET") { posts.push(`${method} ${address}`); return json(200, { ok: true }); }
    if (address === "/api/companies/company_a/referral-help-context") return json(200, founderContext);
    if (address === "/api/partner/me/referral-help-requests") return json(200, { requests: partnerRequests });
    if (address === "/api/partner/me/referral-notice-settings") return json(200, { initialized: true, enabled: false });
    return json(200, []);
  }));
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((c) => c.clear());
  vi.unstubAllGlobals();
});

function mount(ui: JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
const keysAsked = (prefix: string) =>
  Array.from(new Set(guidanceUrls.flatMap((u) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",")).filter((k) => k.startsWith(prefix)))).sort();
const audienceOf = (prefix: string) =>
  Array.from(new Set(guidanceUrls.filter((u) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").some((k) => k.startsWith(prefix)))
    .map((u) => new URL(u, "http://localhost").searchParams.get("audience"))));
/* The block of one request in the founder's panel, found by the request's own message. */
async function founderRequests(): Promise<void> {
  fireEvent.click(await screen.findByText("View partner introductions"));
  await settled();
}
const blockOf = (message: string) => screen.getByText(message).closest("section") as HTMLElement;
const paragraphs = (el: HTMLElement) => Array.from(el.querySelectorAll("p")).map((p) => p.textContent ?? "");
const reminderLine = (message: string) => paragraphs(blockOf(message)).filter((t) => t.startsWith("Optional email") || t.startsWith("Record of the counts"));
const proposedLine = (message: string) => paragraphs(blockOf(message)).filter((t) => t.startsWith("Proposed relationship"));
/* The partner's form for one request. */
async function partnerForm(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByText("Propose relationship or decline"));
  return screen.getByTestId("partner-referral-help-queue");
}
const modeOptions = () => Array.from((screen.getByLabelText("Proposed engagement mode") as HTMLSelectElement).options).map((o) => [o.value, o.textContent]);

describe("r98 the wording of the referral request panels", () => {
  it("1. the founder's panel shows the count of reminders with its three numbers and then the note on the record; with no summary it shows the typed sentence that the status is unavailable, then the same note, and no counts", async () => {
    founderContext = context({ display: { kind: "none", label: null }, requests: [
      request("help_a", "A request with three counts.", { noticeSummary: { available: true, sent: 2, queued: 1, review: 3 } }),
      request("help_b", "A request with a summary and no counts.", { noticeSummary: { available: true } }),
      request("help_c", "A request whose summary is unavailable.", { noticeSummary: { available: false, sent: 7, queued: 8, review: 9 } }),
      request("help_d", "A request with no summary."),
    ] });
    mount(<FounderReferralProgram companyId="company_a" />);
    await founderRequests();
    /* From the generated copy, while the read fails. */
    expect(reminderLine("A request with three counts.")).toEqual([`Optional email reminders: 2 sent, 1 waiting, 3 need review. ${RECORD_NOTE}`]);
    expect(reminderLine("A request with a summary and no counts.")).toEqual([`Optional email reminders: 0 sent, 0 waiting, 0 need review. ${RECORD_NOTE}`]);
    expect(reminderLine("A request whose summary is unavailable.")).toEqual([`${UNAVAILABLE} ${RECORD_NOTE}`]);
    expect(reminderLine("A request with no summary.")).toEqual([`${UNAVAILABLE} ${RECORD_NOTE}`]);
    for (const message of ["A request whose summary is unavailable.", "A request with no summary."]) {
      expect(blockOf(message).textContent).not.toMatch(/\d+ (sent|waiting|need review)/);
    }
    expect(FOUNDER_WAVE_H_SEED[F + "reminder_counts"].body).toBe(COUNTS);
    expect(FOUNDER_WAVE_H_SEED[F + "reminder_record_note"].body).toBe(RECORD_NOTE);
    const panel = screen.getByRole("dialog");
    for (const words of EARLIER) expect(panel.textContent, words).not.toContain(words);
    expect(panel.textContent).not.toContain("{");
    /* The four lines are asked for in one request, for the founder audience. */
    expect(keysAsked(F)).toEqual(["proposed_mode_a", "proposed_mode_b", "reminder_counts", "reminder_record_note"].map((s) => F + s));
    expect(audienceOf(F)).toEqual(["founder"]);

    /* From an approved record. */
    cleanup();
    clients.splice(0).forEach((c) => c.clear());
    guidanceMode = "approved";
    mount(<FounderReferralProgram companyId="company_a" />);
    await founderRequests();
    await waitFor(() => expect(reminderLine("A request with three counts.")).toEqual([`Record of the counts: 2 / 1 / 3; ${recordBody(F + "reminder_record_note")}`]));
    expect(reminderLine("A request with no summary.")).toEqual([`${UNAVAILABLE} ${recordBody(F + "reminder_record_note")}`]);
    expect(reminderLine("A request whose summary is unavailable.")).toEqual([`${UNAVAILABLE} ${recordBody(F + "reminder_record_note")}`]);
  });

  it("2. the proposed relationship is named by its line after the typed words Proposed relationship, with one full stop", async () => {
    founderContext = context({ display: { kind: "none", label: null }, requests: [
      request("help_a", "An offer to act for the company.", { state: "accepted", version: 2, acceptedMode: "A", acceptedScope: ["advisory"], acceptanceVersion: 2,
        authorityArtifactRef: "Engagement letter of 3 March 2026", authorityExpiresAt: "2027-03-03T12:00:00.000Z" }),
      request("help_b", "An offer to advise.", { state: "accepted", version: 2, acceptedMode: "B", acceptedScope: ["advisory"], acceptanceVersion: 2 }),
      request("help_c", "A request not yet answered."),
    ] });
    mount(<FounderReferralProgram companyId="company_a" />);
    await founderRequests();
    expect(proposedLine("An offer to act for the company.")).toEqual([`Proposed relationship: ${PROPOSED_A}`]);
    expect(proposedLine("An offer to advise.")).toEqual([`Proposed relationship: ${PROPOSED_B}`]);
    expect(proposedLine("A request not yet answered.")).toEqual([]);
    for (const line of [...proposedLine("An offer to act for the company."), ...proposedLine("An offer to advise.")]) {
      expect(line.endsWith(".")).toBe(true);
      expect(line.endsWith("..")).toBe(false);
    }
    expect(FOUNDER_WAVE_H_SEED[F + "proposed_mode_a"].body).toBe(PROPOSED_A);
    expect(FOUNDER_WAVE_H_SEED[F + "proposed_mode_b"].body).toBe(PROPOSED_B);

    cleanup();
    clients.splice(0).forEach((c) => c.clear());
    guidanceMode = "approved";
    mount(<FounderReferralProgram companyId="company_a" />);
    await founderRequests();
    /* The record's words are shown as they are stored: the page adds no full stop of its own. */
    await waitFor(() => expect(proposedLine("An offer to act for the company.")).toEqual([`Proposed relationship: ${recordBody(F + "proposed_mode_a")}`]));
    expect(proposedLine("An offer to advise.")).toEqual([`Proposed relationship: ${recordBody(F + "proposed_mode_b")}`]);
  });

  it("3. the partner's two options of the mode read Advising (Mode B) and Acting for the founder (Mode A), in that order, and keep the values B and A", async () => {
    partnerRequests = [partnerCard()];
    mount(<PartnerReferralRequests />);
    await partnerForm();
    expect(modeOptions()).toEqual([["", "Choose explicitly"], ["B", "Advising (Mode B)"], ["A", "Acting for the founder (Mode A)"]]);
    expect(PARTNER_WAVE_G_SEED[W + "managed_founders.mode_b"].body).toBe("Advising (Mode B)");
    expect(PARTNER_WAVE_G_SEED[W + "managed_founders.mode_a"].body).toBe("Acting for the founder (Mode A)");
    /* Choosing an option stores its value: the boxes for the letter appear for A and not for B. */
    fireEvent.change(screen.getByLabelText("Proposed engagement mode"), { target: { value: "B" } });
    expect(screen.queryByLabelText("Authority artifact reference")).toBeNull();
    fireEvent.change(screen.getByLabelText("Proposed engagement mode"), { target: { value: "A" } });
    expect(screen.getByLabelText("Authority artifact reference")).toBeTruthy();

    cleanup();
    clients.splice(0).forEach((c) => c.clear());
    guidanceMode = "approved";
    mount(<PartnerReferralRequests />);
    await partnerForm();
    await waitFor(() => expect(modeOptions()).toEqual([
      ["", "Choose explicitly"], ["B", recordBody(W + "managed_founders.mode_b")], ["A", recordBody(W + "managed_founders.mode_a")],
    ]));
    expect(audienceOf(W)).toEqual(["partner"]);
  });

  it("4. the note on scope under the partner's form and the note under the reminder setting show their lines, from the copy and from an approved record", async () => {
    partnerRequests = [partnerCard()];
    mount(<><PartnerReferralRequests /><PartnerReferralNoticeSettings canWrite /></>);
    const form = await partnerForm();
    const setting = screen.getByTestId("partner-referral-notice-settings");
    expect(paragraphs(form)).toContain(SCOPE_NOTE);
    expect(paragraphs(setting)[0]).toBe(SETTING_NOTE);
    expect(PARTNER_WAVE_H_SEED[W + "referral_requests.scope_note"].body).toBe(SCOPE_NOTE);
    expect(PARTNER_WAVE_H_SEED[W + "referral_requests.reminder_setting_note"].body).toBe(SETTING_NOTE);
    for (const words of EARLIER) {
      expect(form.textContent, words).not.toContain(words);
      expect(setting.textContent, words).not.toContain(words);
    }
    /* The label of the setting is as it was. */
    expect(setting.querySelector("label")?.textContent).toBe("Optional email reminders for founder referral requests");
    await settled();
    expect(keysAsked(W)).toEqual(["managed_founders.mode_a", "managed_founders.mode_b", "referral_requests.reminder_setting_note", "referral_requests.scope_note"].map((s) => W + s));

    cleanup();
    clients.splice(0).forEach((c) => c.clear());
    guidanceMode = "approved";
    mount(<><PartnerReferralRequests /><PartnerReferralNoticeSettings canWrite /></>);
    const formAgain = await partnerForm();
    await waitFor(() => expect(paragraphs(formAgain)).toContain(recordBody(W + "referral_requests.scope_note")));
    await waitFor(() => expect(paragraphs(screen.getByTestId("partner-referral-notice-settings"))[0]).toBe(recordBody(W + "referral_requests.reminder_setting_note")));
  });

  it("5. the two sentences a person ticks, the two boxes for the letter and the line on the letter are word for word as before", async () => {
    founderContext = context({ requests: [
      request("help_a", "An offer to act for the company.", { state: "accepted", version: 2, acceptedMode: "A", acceptedScope: ["advisory"], acceptanceVersion: 2,
        authorityArtifactRef: "Engagement letter of 3 March 2026", authorityExpiresAt: "2027-03-03T12:00:00.000Z" }),
      request("help_b", "An offer with no end date.", { state: "accepted", version: 2, acceptedMode: "A", acceptedScope: ["advisory"], acceptanceVersion: 2,
        authorityArtifactRef: "Engagement letter of 4 April 2026", authorityExpiresAt: null }),
    ] });
    mount(<FounderReferralProgram companyId="company_a" />);
    fireEvent.click(await screen.findByText("Engage with your assigned Consortium Partner"));
    await settled();
    const labels = Array.from(screen.getByRole("dialog").querySelectorAll("label")).map((l) => (l.textContent ?? "").trim());
    expect(labels).toContain("I consent to sharing the exact details above with this Consortium Partner.");
    expect(labels.filter((l) => l === "I confirm this exact partner offer and authorize the existing client-engagement process. Badge changes alone grant no access.")).toHaveLength(2);
    expect(paragraphs(blockOf("An offer to act for the company."))).toContain(
      `Authority record Engagement letter of 3 March 2026; expiry ${new Date("2027-03-03T12:00:00.000Z").toLocaleString()}.`,
    );
    expect(paragraphs(blockOf("An offer with no end date."))).toContain("Authority record Engagement letter of 4 April 2026; expiry not recorded.");
    expect(paragraphs(blockOf("An offer to act for the company."))).toContain("Agreed scope: advisory.");

    cleanup();
    clients.splice(0).forEach((c) => c.clear());
    partnerRequests = [partnerCard()];
    mount(<PartnerReferralRequests />);
    const form = await partnerForm();
    fireEvent.change(screen.getByLabelText("Proposed engagement mode"), { target: { value: "A" } });
    const formLabels = Array.from(form.querySelectorAll("label")).map((l) => l.textContent ?? "");
    expect(formLabels).toContain("Existing verified authority artifact reference");
    expect(formLabels).toContain("Exact authority expiry (ISO timestamp)");
    expect(formLabels).toContain("Agreed scope (comma-separated scope names)");
    expect((screen.getByLabelText("Authority artifact reference") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Authority expiry") as HTMLInputElement).value).toBe("");
    expect(posts).toEqual([]);
  });
});
