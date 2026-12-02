/**
 * Partner Integration API hub · Wave 1 · Group C · DOM: the profile notice on the founder's Company page
 * (addendum 4.7, partner_intake.profile.notice and partner_intake.profile.notice_choices).
 *
 * What is proved: the notice shows for an intake company with the seeded wording and the stored facts, while
 * the server says the details are still to review or a form choice is still to make (review finding B-MF-04);
 * the form choices are a second paragraph, shown only when there is one to name; an approved record wins over
 * the seeded wording, and gives way to it when it names a fact the notice does not fill; nothing at all is
 * rendered for a company that is not an intake company, while loading, on a failed read, when the partner or
 * the date cannot be read, or when the details are reviewed and no form choice is left; and dismissal lasts
 * for the calendar day.
 *
 * shared/partnerIntakeGuidance.ts is Group B's file and is used as it is, with no stand-in: the test proves
 * that its two constants carry the same title and body as this group's seed items, so the fallback shown and
 * the records seeded are the same words. The wording expected below is read from those seed items.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

interface SeedItem { key: string; audience: string; title: string; body: string }
const SEED_ITEMS = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../../scripts/guidance/seed_inputs/api_w1/items/API1-01.json"), "utf8"),
) as SeedItem[];
const SEEDED = SEED_ITEMS.find((i) => i.key === "partner_intake.profile.notice") as SeedItem;
const SEEDED_CHOICES = SEED_ITEMS.find((i) => i.key === "partner_intake.profile.notice_choices") as SeedItem;
const WAVE1_ITEMS = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../../scripts/guidance/seed_inputs/wave1/items/W1-20.json"), "utf8"),
) as SeedItem[] | { items: SeedItem[] };
const DISMISS_SEEDED = (Array.isArray(WAVE1_ITEMS) ? WAVE1_ITEMS : WAVE1_ITEMS.items).find((i) => i.key === "membership.notice.dismiss") as SeedItem;

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { PARTNER_INTAKE_GUIDANCE_SEEDS, PARTNER_INTAKE_PROFILE_NOTICE, PARTNER_INTAKE_PROFILE_NOTICE_CHOICES } from "@shared/partnerIntakeGuidance";
import { localDayKey } from "../MembershipNoticeBanner";
import {
  PartnerIntakeProfileNotice,
  partnerIntakeProfileNoticePath,
  partnerIntakeProfileNoticeSlots,
} from "../PartnerIntakeProfileNotice";

const COMPANY = "co_intake 1";
const NOTICE_PATH = partnerIntakeProfileNoticePath(COMPANY);
const DISMISS_STORAGE_KEY = `capavate.partnerIntakeProfileNotice.dismissedOn.${COMPANY}`;
const ANSWER = { ok: true, partnerName: "Northwind Accelerator", setUpAt: "2027-01-14T09:30:00.000Z", needsReview: true, pendingChoices: ["company.employees", "company.sector"] };
/** The answer of a company whose details are still to review and that has no form choice left. */
const REVIEW_ONLY = { ...ANSWER, pendingChoices: [] as string[] };
const filled = (text: string, list = "") =>
  text.replaceAll("{partner}", "Northwind Accelerator").replaceAll("{date}", "14 January 2027").replaceAll("{list}", list);
const SEEDED_BODY_FILLED = filled(SEEDED.body);
const seededChoices = (list: string) => filled(SEEDED_CHOICES.body, list);
const SEEDED_CHOICES_FILLED = seededChoices("industry and number of employees");

function json(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

type Records = Record<string, { title: string | null; body: string }>;
interface World { notice: () => unknown | Promise<unknown>; records?: Records; guidanceFails?: boolean }

function mount(world: World, companyId: string = COMPANY) {
  apiRequestMock.mockImplementation(async (_method: string, url: string) => {
    if (url.startsWith("/api/guidance")) {
      if (world.guidanceFails) throw new Error("503: guidance unavailable");
      const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) if (world.records?.[k]) records[k] = { ...world.records[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json({ ok: true, records, missing: keys.filter((k) => !world.records?.[k]) });
    }
    if (url === NOTICE_PATH) return json(await world.notice());
    throw new Error(`404: unexpected request ${url}`);
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <div data-testid="host"><PartnerIntakeProfileNotice companyId={companyId} /></div>
    </QueryClientProvider>,
  );
}

const calls = (prefix: string) => apiRequestMock.mock.calls.filter((c) => String(c[1]).startsWith(prefix));
/** The read has been answered and the component has had its chance to render. */
async function settled() {
  await waitFor(() => expect(calls(NOTICE_PATH).length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 30));
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("the wording is the seeded record", () => {
  it("the fallback constant carries the title and body of this group's seed item, a founder record", () => {
    expect(SEEDED.audience).toBe("founder");
    expect(PARTNER_INTAKE_PROFILE_NOTICE.key).toBe("partner_intake.profile.notice");
    expect(PARTNER_INTAKE_PROFILE_NOTICE.title).toBe(SEEDED.title);
    expect(PARTNER_INTAKE_PROFILE_NOTICE.body).toBe(SEEDED.body);
  });

  it("the seed item holds every founder record of Group B's file, in its order, with the same title and body, and nothing else", () => {
    const words = (i: { key: string; title: string; body: string }) => ({ key: i.key, title: i.title, body: i.body });
    expect(SEED_ITEMS.map(words)).toEqual(PARTNER_INTAKE_GUIDANCE_SEEDS.map(words));
    expect(SEED_ITEMS.map((i) => i.audience)).toEqual(SEED_ITEMS.map(() => "founder"));
    expect(SEED_ITEMS.map((i) => i.key)).toContain("partner_intake.consent.cofounders");
  });

  it("the form choices have their own founder record, and its fallback constant carries the same words", () => {
    expect(SEEDED_CHOICES.audience).toBe("founder");
    expect(PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.key).toBe("partner_intake.profile.notice_choices");
    expect(PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.title).toBe(SEEDED_CHOICES.title);
    expect(PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.body).toBe(SEEDED_CHOICES.body);
    expect(SEEDED_CHOICES.body).toBe("These form choices are still to make: {list}.");
  });

  it("the notice itself names the partner and the date and never the list, so it reads whole with no form choice left", () => {
    expect(SEEDED.title).toContain("{partner}");
    expect(SEEDED.body).toContain("{partner}");
    expect(SEEDED.body).toContain("{date}");
    expect(`${SEEDED.title} ${SEEDED.body}`).not.toContain("{list}");
    expect(SEEDED_BODY_FILLED).not.toMatch(/[{}]/);
    expect(SEEDED_CHOICES_FILLED).not.toMatch(/[{}]/);
  });

  it("the dismiss fallback is the seeded title of the membership notice's dismiss record", async () => {
    expect(DISMISS_SEEDED.title).toBe("Hide until tomorrow");
    mount({ notice: () => ANSWER });
    expect((await screen.findByTestId("button-partner-intake-profile-notice-dismiss")).textContent).toBe(DISMISS_SEEDED.title);
  });
});

describe("an intake company", () => {
  it("shows who set the company up, the date and the form choices still to make, in the seeded wording", async () => {
    mount({ notice: () => ANSWER });
    expect((await screen.findByTestId("partner-intake-profile-notice-title")).textContent).toBe(filled(SEEDED.title));
    const body = screen.getByTestId("partner-intake-profile-notice-body");
    const choices = screen.getByTestId("partner-intake-profile-notice-choices");
    expect(body.textContent).toBe(SEEDED_BODY_FILLED);
    expect(choices.textContent).toBe(SEEDED_CHOICES_FILLED);
    /* Two paragraphs, the form choices second. */
    expect(body.tagName).toBe("P");
    expect(choices.tagName).toBe("P");
    expect(body.nextElementSibling).toBe(choices);
    expect(screen.getByTestId("partner-intake-profile-notice").getAttribute("role")).toBe("status");
  });

  it("asks Group B's route for this company once, with the id encoded, and reads guidance as a founder", async () => {
    mount({ notice: () => ANSWER });
    await screen.findByTestId("partner-intake-profile-notice");
    expect(NOTICE_PATH).toBe("/api/companies/co_intake%201/partner-intake-notice");
    expect(calls(NOTICE_PATH)).toHaveLength(1);
    expect(calls(NOTICE_PATH)[0][0]).toBe("GET");
    const guidance = calls("/api/guidance");
    expect(guidance).toHaveLength(1);
    const params = new URL(String(guidance[0][1]), "http://x").searchParams;
    expect(params.get("audience")).toBe("founder");
    expect(params.get("keys")?.split(",").sort()).toEqual([
      "membership.notice.dismiss", "partner_intake.profile.notice", "partner_intake.profile.notice_choices",
    ]);
  });

  it("an approved record wins over the seeded wording, and its slots are filled from the same facts", async () => {
    mount({
      notice: () => ANSWER,
      records: {
        "partner_intake.profile.notice": { title: "{partner} created this profile", body: "Created by {partner} on {date}." },
        "partner_intake.profile.notice_choices": { title: null, body: "Still open: {list}." },
        "membership.notice.dismiss": { title: "Hide for today", body: "x" },
      },
    });
    expect((await screen.findByTestId("partner-intake-profile-notice-title")).textContent).toBe("Northwind Accelerator created this profile");
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe("Created by Northwind Accelerator on 14 January 2027.");
    expect(screen.getByTestId("partner-intake-profile-notice-choices").textContent).toBe("Still open: industry and number of employees.");
    expect(screen.getByTestId("button-partner-intake-profile-notice-dismiss").textContent).toBe("Hide for today");
  });

  it("an approved record of one of the two leaves the other in its seeded wording", async () => {
    mount({ notice: () => ANSWER, records: { "partner_intake.profile.notice_choices": { title: null, body: "Still open: {list}." } } });
    expect((await screen.findByTestId("partner-intake-profile-notice-body")).textContent).toBe(SEEDED_BODY_FILLED);
    expect(screen.getByTestId("partner-intake-profile-notice-choices").textContent).toBe("Still open: industry and number of employees.");
  });

  it("an approved record without a title keeps the seeded title", async () => {
    mount({ notice: () => ANSWER, records: { "partner_intake.profile.notice": { title: null, body: "Created on {date}." } } });
    expect((await screen.findByTestId("partner-intake-profile-notice-title")).textContent).toBe(filled(SEEDED.title));
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe("Created on 14 January 2027.");
  });

  it.each([
    ["with form choices still to make", ANSWER, SEEDED_CHOICES_FILLED],
    ["with no form choice left", REVIEW_ONLY, null],
  ])("an approved record that names a fact the notice does not fill gives way to the seeded wording, %s", async (_name, answer, choices) => {
    mount({
      notice: () => answer,
      records: {
        "partner_intake.profile.notice": { title: "Set up by {partner} for {owner}", body: "Created on {date}. Still open: {list}." },
        "partner_intake.profile.notice_choices": { title: null, body: "Still open for {owner}: {list}." },
      },
    });
    expect((await screen.findByTestId("partner-intake-profile-notice-title")).textContent).toBe(filled(SEEDED.title));
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(SEEDED_BODY_FILLED);
    expect(screen.queryByTestId("partner-intake-profile-notice-choices")?.textContent ?? null).toBe(choices);
    expect(screen.getByTestId("partner-intake-profile-notice").textContent).not.toMatch(/[{}]/);
  });

  it("shows the seeded wording, never the unavailable text, when guidance cannot be read", async () => {
    mount({ notice: () => ANSWER, guidanceFails: true });
    expect((await screen.findByTestId("partner-intake-profile-notice-body")).textContent).toBe(SEEDED_BODY_FILLED);
    expect(screen.getByTestId("partner-intake-profile-notice-choices").textContent).toBe(SEEDED_CHOICES_FILLED);
    expect(screen.getByTestId("host").textContent).not.toContain("unavailable");
  });

  it("all four form choices read in the order of the form, whatever order the answer has", async () => {
    mount({ notice: () => ({ ...ANSWER, pendingChoices: ["company.description", "company.foundedYear", "company.employees", "company.sector"] }) });
    expect((await screen.findByTestId("partner-intake-profile-notice-choices")).textContent).toBe(
      seededChoices("industry, number of employees, date of incorporation and problem and solution statements"),
    );
  });

  it("one form choice reads as one name; a name the platform does not know is left out", async () => {
    mount({ notice: () => ({ ...ANSWER, pendingChoices: ["company.sector", "company.unknown", 7] }) });
    expect((await screen.findByTestId("partner-intake-profile-notice-choices")).textContent).toBe(seededChoices("industry"));
  });

  it("no brace is left in what is shown, and no field name", async () => {
    mount({ notice: () => ANSWER });
    const text = (await screen.findByTestId("partner-intake-profile-notice")).textContent ?? "";
    expect(text).not.toMatch(/[{}]/);
    expect(text).not.toContain("company.");
  });
});

describe("the details are still to review and no form choice is left", () => {
  it.each([
    ["the list of form choices is empty", REVIEW_ONLY],
    ["the list names only choices the platform does not know", { ...ANSWER, pendingChoices: ["company.unknown", 7] }],
  ])("the notice is shown without the second paragraph when %s", async (_name, answer) => {
    expect(partnerIntakeProfileNoticeSlots(answer)).toEqual({ partner: "Northwind Accelerator", date: "14 January 2027", list: "" });
    mount({ notice: () => answer });
    expect((await screen.findByTestId("partner-intake-profile-notice-title")).textContent).toBe(filled(SEEDED.title));
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(SEEDED_BODY_FILLED);
    expect(screen.queryByTestId("partner-intake-profile-notice-choices")).toBeNull();
    const text = screen.getByTestId("partner-intake-profile-notice").textContent ?? "";
    expect(text).toBe(`${filled(SEEDED.title)}${SEEDED_BODY_FILLED}${DISMISS_SEEDED.title}`);
    expect(text).not.toMatch(/[{}]/);
    expect(text).not.toContain("still to make");
  });

  it("an approved record of the form choices is not shown either", async () => {
    mount({ notice: () => REVIEW_ONLY, records: { "partner_intake.profile.notice_choices": { title: null, body: "Still open: {list}." } } });
    await screen.findByTestId("partner-intake-profile-notice-body");
    expect(screen.getByTestId("host").textContent).not.toContain("Still open");
  });

  it("there is no control but the one that hides the notice until tomorrow", async () => {
    mount({ notice: () => REVIEW_ONLY });
    const notice = await screen.findByTestId("partner-intake-profile-notice");
    const controls = notice.querySelectorAll("button, a, input, select, textarea, [role='button']");
    expect(controls).toHaveLength(1);
    expect(controls[0].getAttribute("data-testid")).toBe("button-partner-intake-profile-notice-dismiss");
  });
});

describe("a form choice is still to make after the details were reviewed", () => {
  it.each([
    ["the server says the details are reviewed", { ...ANSWER, needsReview: false }],
    ["the server does not say whether the details are reviewed", { ok: true, partnerName: ANSWER.partnerName, setUpAt: ANSWER.setUpAt, pendingChoices: ANSWER.pendingChoices }],
  ])("the notice is shown with both paragraphs when %s", async (_name, answer) => {
    mount({ notice: () => answer });
    expect((await screen.findByTestId("partner-intake-profile-notice-body")).textContent).toBe(SEEDED_BODY_FILLED);
    expect(screen.getByTestId("partner-intake-profile-notice-choices").textContent).toBe(SEEDED_CHOICES_FILLED);
  });
});

describe("nothing is rendered, not even a wrapper", () => {
  const empty = () => expect(screen.getByTestId("host").innerHTML).toBe("");

  it("for a company that is not an intake company (404)", async () => {
    mount({ notice: () => { throw new Error("404: {\"ok\":false,\"error\":\"NOT_FOUND\"}"); } });
    await settled();
    empty();
    expect(calls("/api/guidance")).toHaveLength(0);
  });

  it.each([
    ["the person is not signed in (401)", "401: {\"error\":\"Unauthorized\"}"],
    ["the facts cannot be read (503)", "503: {\"ok\":false,\"error\":\"PARTNER_API_UNAVAILABLE\"}"],
    ["the server fails (500)", "500: Internal Server Error"],
  ])("when %s", async (_name, message) => {
    mount({ notice: () => { throw new Error(message); } });
    await settled();
    empty();
    expect(calls("/api/guidance")).toHaveLength(0);
  });

  it("while the read is pending", async () => {
    let release: (v: unknown) => void = () => {};
    mount({ notice: () => new Promise((r) => { release = r; }) });
    await waitFor(() => expect(calls(NOTICE_PATH)).toHaveLength(1));
    empty();
    release(ANSWER);
    await screen.findByTestId("partner-intake-profile-notice");
  });

  it("without a company id, and no request is made", async () => {
    mount({ notice: () => ANSWER }, "");
    await new Promise((r) => setTimeout(r, 30));
    empty();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it.each([
    ["the details are reviewed and no form choice is left", { ...REVIEW_ONLY, needsReview: false }],
    ["the details are reviewed and only unknown form choices are listed", { ...ANSWER, needsReview: false, pendingChoices: ["company.unknown"] }],
    ["no form choice is left and the server does not say whether the details are reviewed", { ok: true, partnerName: ANSWER.partnerName, setUpAt: ANSWER.setUpAt, pendingChoices: [] }],
    ["no form choice is left and what the server says about review is not true or false", { ...REVIEW_ONLY, needsReview: "true" }],
    ["no form choice is left and the review fact is the number one", { ...REVIEW_ONLY, needsReview: 1 }],
    ["the list is not a list", { ...ANSWER, pendingChoices: "company.sector" }],
    ["the list is missing, though the details are still to review", { ok: true, partnerName: ANSWER.partnerName, setUpAt: ANSWER.setUpAt, needsReview: true }],
    ["the partner name is empty", { ...ANSWER, partnerName: "  " }],
    ["the partner name is missing", { ok: true, setUpAt: ANSWER.setUpAt, needsReview: true, pendingChoices: ANSWER.pendingChoices }],
    ["the answer does not say ok: true", { partnerName: ANSWER.partnerName, setUpAt: ANSWER.setUpAt, needsReview: true, pendingChoices: ANSWER.pendingChoices }],
    ["the answer says ok: false with the three facts", { ...ANSWER, ok: false }],
    ["the date is unreadable", { ...ANSWER, setUpAt: "not a date" }],
    ["the date is missing", { ...ANSWER, setUpAt: null }],
    ["the answer is null", null],
    ["the answer is an empty object", {}],
    ["the answer is a refusal body", { ok: false, error: "NOT_FOUND" }],
  ])("when %s", async (_name, answer) => {
    expect(partnerIntakeProfileNoticeSlots(answer)).toBeNull();
    mount({ notice: () => answer });
    await settled();
    empty();
  });
});

describe("dismissal lasts for the calendar day", () => {
  it("hides the notice and records today's date for this company only", async () => {
    mount({ notice: () => ANSWER });
    fireEvent.click(await screen.findByTestId("button-partner-intake-profile-notice-dismiss"));
    expect(screen.queryByTestId("partner-intake-profile-notice")).toBeNull();
    expect(screen.getByTestId("host").innerHTML).toBe("");
    expect(localStorage.getItem(DISMISS_STORAGE_KEY)).toBe(localDayKey());
    expect(localStorage.length).toBe(1);
  });

  it("stays hidden for the rest of the day and returns the next day", async () => {
    localStorage.setItem(DISMISS_STORAGE_KEY, localDayKey());
    mount({ notice: () => ANSWER });
    await settled();
    expect(screen.queryByTestId("partner-intake-profile-notice")).toBeNull();
    cleanup();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    localStorage.setItem(DISMISS_STORAGE_KEY, localDayKey(yesterday));
    mount({ notice: () => ANSWER });
    expect(await screen.findByTestId("partner-intake-profile-notice")).toBeTruthy();
  });

  it("a notice with no form choice left is hidden for the day and returns the next day in the same way", async () => {
    mount({ notice: () => REVIEW_ONLY });
    fireEvent.click(await screen.findByTestId("button-partner-intake-profile-notice-dismiss"));
    expect(screen.getByTestId("host").innerHTML).toBe("");
    expect(localStorage.getItem(DISMISS_STORAGE_KEY)).toBe(localDayKey());
    cleanup();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    localStorage.setItem(DISMISS_STORAGE_KEY, localDayKey(yesterday));
    mount({ notice: () => REVIEW_ONLY });
    expect(await screen.findByTestId("partner-intake-profile-notice")).toBeTruthy();
  });

  it("a dismissal made for another company does not hide this one", async () => {
    localStorage.setItem("capavate.partnerIntakeProfileNotice.dismissedOn.co_other", localDayKey());
    mount({ notice: () => ANSWER });
    expect(await screen.findByTestId("partner-intake-profile-notice")).toBeTruthy();
  });

  it("stores nothing but the day: no partner name, no date, no choice", async () => {
    mount({ notice: () => ANSWER });
    fireEvent.click(await screen.findByTestId("button-partner-intake-profile-notice-dismiss"));
    const stored = JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    expect(stored).not.toContain("Northwind");
    expect(stored).not.toContain("2027");
    expect(stored).not.toContain("industry");
  });
});
