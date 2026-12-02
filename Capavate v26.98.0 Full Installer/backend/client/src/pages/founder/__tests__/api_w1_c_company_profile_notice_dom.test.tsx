/**
 * Partner Integration API hub · Wave 1 · Group C · DOM: the founder's Company page with the profile notice
 * (addendum 4.7). The actual page is mounted; only the network, the active company, the toast and the
 * unrelated investor preview are isolated, as in s3_profile_save_safety.test.tsx.
 *
 * What is proved: for an intake company the notice is the first thing in the page body, above the details
 * it asks the founder to review; for every other company, and when the read fails, the page body is exactly
 * what it is without the notice; and after a confirmed save of the form the notice is read again on the same
 * mounted page, so a choice the founder has just made is no longer described as still to make (review finding
 * A-SF-02). A company with no form choice left shows the notice until its first saved form (review finding
 * B-MF-04): the server says the details are still to review until then, and this test's server does the same.
 *
 * No guidance record is answered here, so the wording shown is the seeded wording of Group B's two constants.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LegalDrawerProvider } from "@/lib/legalDrawer";
import { RoleProvider } from "@/lib/role";
import { getQueryFn, queryClient } from "@/lib/queryClient";
import { SEED_COMPANY_PROFILE } from "@/lib/profile/seed";
import { partnerIntakeProfileNoticePath } from "@/components/founder/PartnerIntakeProfileNotice";
import { PARTNER_INTAKE_PROFILE_NOTICE, PARTNER_INTAKE_PROFILE_NOTICE_CHOICES } from "@shared/partnerIntakeGuidance";
import Company from "../Company";

const COMPANY = "co_c_notice";
vi.mock("@/lib/useActiveCompany", async () => {
  const actual = await vi.importActual<typeof import("@/lib/useActiveCompany")>("@/lib/useActiveCompany");
  return { ...actual, useActiveCompanyId: () => COMPANY };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<typeof import("wouter")>("wouter");
  return { ...actual, useLocation: () => ["/founder/company", vi.fn()] };
});
vi.mock("@/pages/investor/CompanyDetail", () => ({ default: () => null }));

const NOTICE_PATH = partnerIntakeProfileNoticePath(COMPANY);
const answer = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
let noticeAnswer: () => Response;
let requested: string[];
/** The date of incorporation the saved form holds; a confirmed PATCH writes it, as the server does. */
let savedDate: string;
/** Whether a form of this company has been saved: the server stops saying the details are still to review. */
let formSaved: boolean;
let patchAnswer: (body: Record<string, any>) => Response;
let patches: Array<Record<string, any>>;
const PROFILE_PATH = `/api/companies/${COMPANY}/profile`;
const FACTS = { ok: true, partnerName: "Northwind Accelerator", setUpAt: "2027-01-14T09:30:00.000Z" };
const seeded = (text: string, list = "") =>
  text.replaceAll("{partner}", FACTS.partnerName).replaceAll("{date}", "14 January 2027").replaceAll("{list}", list);
const NOTICE_TITLE = seeded(PARTNER_INTAKE_PROFILE_NOTICE.title);
const NOTICE_BODY = seeded(PARTNER_INTAKE_PROFILE_NOTICE.body);
const choicesLine = (list: string) => seeded(PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.body, list);
function profile() {
  return { ...SEED_COMPANY_PROFILE, id: COMPANY, tenantId: `tenant_${COMPANY}`, updatedAt: "2027-01-14T10:00:00.000Z",
    contact: { ...SEED_COMPANY_PROFILE.contact, companyName: "Example Robotics", dateOfIncorporation: savedDate }, address: { ...SEED_COMPANY_PROFILE.address } };
}

function mount() {
  return render(<QueryClientProvider client={queryClient}><RoleProvider><TooltipProvider><LegalDrawerProvider><Company /></LegalDrawerProvider></TooltipProvider></RoleProvider></QueryClientProvider>);
}
/** The page body: the element that holds the stepper card. */
function pageBody(): HTMLElement {
  const card = screen.getByTestId("text-step-position").closest(".mb-5") as HTMLElement;
  return card.parentElement as HTMLElement;
}
async function noticeAnswered() {
  await waitFor(() => expect(requested.filter((u) => u === NOTICE_PATH)).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 30));
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  localStorage.clear();
  requested = [];
  patches = [];
  savedDate = SEED_COMPANY_PROFILE.contact.dateOfIncorporation;
  formSaved = false;
  patchAnswer = (body) => {
    if (typeof body?.contact?.dateOfIncorporation === "string") savedDate = body.contact.dateOfIncorporation;
    formSaved = true;
    return answer(profile());
  };
  noticeAnswer = () => answer({ ok: false, error: "NOT_FOUND" }, 404);
  queryClient.clear();
  queryClient.setDefaultOptions({ queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, staleTime: 0 }, mutations: { retry: false } });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (method === "GET") requested.push(url);
    if (url === NOTICE_PATH && method === "GET") return noticeAnswer();
    if (url === "/api/founder/companies") return answer({ companies: [{ id: COMPANY, name: "Example Robotics" }] });
    if (url === PROFILE_PATH && method === "PATCH") {
      const body = JSON.parse(String(init?.body)) as Record<string, any>;
      patches.push(body);
      return patchAnswer(body);
    }
    if (url === PROFILE_PATH && method === "GET") return answer(profile());
    if (url.includes("/billing")) return answer({ subscriptionStatus: "active" });
    return answer({});
  }));
});
afterEach(() => { cleanup(); queryClient.clear(); vi.unstubAllGlobals(); });

describe("the Company page of an intake company", () => {
  it("shows the notice first in the page body, above the details, with the seeded wording", async () => {
    noticeAnswer = () => answer({ ...FACTS, needsReview: true, pendingChoices: ["company.sector"] });
    mount();
    const notice = await screen.findByTestId("partner-intake-profile-notice");
    expect(screen.getByTestId("partner-intake-profile-notice-title").textContent).toBe(NOTICE_TITLE);
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(NOTICE_BODY);
    expect(screen.getByTestId("partner-intake-profile-notice-choices").textContent).toBe(choicesLine("industry"));
    expect(NOTICE_BODY).not.toMatch(/[{}]/);
    const body = pageBody();
    expect(notice.parentElement).toBe(body);
    expect(body.firstElementChild).toBe(notice);
    expect(notice.compareDocumentPosition(screen.getByTestId("input-company-name")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(requested.filter((u) => u === NOTICE_PATH)).toHaveLength(1);
  });
});

describe("the Company page of any other company is what it was", () => {
  async function bodyWithoutNotice(): Promise<string> {
    mount();
    await screen.findByTestId("input-company-name");
    await noticeAnswered();
    expect(screen.queryByTestId("partner-intake-profile-notice")).toBeNull();
    const body = pageBody();
    expect(body.firstElementChild?.contains(screen.getByTestId("text-step-position"))).toBe(true);
    /* Element ids generated per mount (":r1:", ":r2:" and so on) differ between mounts and say nothing about the page. */
    return body.innerHTML.replace(/:r[0-9a-z]+:/g, ":r:");
  }

  it("not an intake company (404), facts that cannot be read (503) and an answer of another shape give the same page body", async () => {
    const notIntake = await bodyWithoutNotice();
    cleanup(); queryClient.clear(); requested = [];
    noticeAnswer = () => answer({ ok: false, error: "PARTNER_API_UNAVAILABLE" }, 503);
    const failed = await bodyWithoutNotice();
    cleanup(); queryClient.clear(); requested = [];
    noticeAnswer = () => answer({});
    const otherShape = await bodyWithoutNotice();
    expect(failed).toBe(notIntake);
    expect(otherShape).toBe(notIntake);
    expect(notIntake).not.toContain("partner-intake");
  });
});

describe("the notice follows the saved form on the same mounted page", () => {
  /**
   * What the server route answers: the details are still to review until a form has been saved, and a
   * recorded choice is left out once the saved form holds it.
   */
  const noticeFor = (recorded: string[]) => () =>
    answer({ ...FACTS, needsReview: !formSaved, pendingChoices: recorded.filter((name) => name !== "company.foundedYear" || savedDate.trim() === "") });
  const choicesShown = () => screen.queryByTestId("partner-intake-profile-notice-choices")?.textContent ?? null;
  const noticeReads = () => requested.filter((u) => u === NOTICE_PATH).length;
  function saveDateOfIncorporation(value: string) {
    fireEvent.change(screen.getByTestId("input-date-incorporation"), { target: { value } });
    fireEvent.click(screen.getByTestId("button-save-draft"));
  }

  it("a saved choice leaves the sentence without navigation; the other choice stays", async () => {
    savedDate = "";
    noticeAnswer = noticeFor(["company.sector", "company.foundedYear"]);
    mount();
    const body = await screen.findByTestId("partner-intake-profile-notice-body");
    expect(body.textContent).toBe(NOTICE_BODY);
    expect(choicesShown()).toBe(choicesLine("industry and date of incorporation"));
    const nameInput = screen.getByTestId("input-company-name");
    expect(noticeReads()).toBe(1);

    saveDateOfIncorporation("2021-03-04");
    await waitFor(() => expect(patches).toEqual([{ contact: { dateOfIncorporation: "2021-03-04" } }]));
    await waitFor(() => expect(choicesShown()).toBe(choicesLine("industry")));
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(NOTICE_BODY);
    expect(noticeReads()).toBe(2);
    /* The page was not left or mounted again: the same field element is still in the document. */
    expect(screen.getByTestId("input-company-name")).toBe(nameInput);
    expect(document.body.contains(nameInput)).toBe(true);
  });

  it("saving the last choice removes the notice without navigation", async () => {
    savedDate = "";
    noticeAnswer = noticeFor(["company.foundedYear"]);
    mount();
    const body = await screen.findByTestId("partner-intake-profile-notice-body");
    expect(body.textContent).toBe(NOTICE_BODY);
    expect(choicesShown()).toBe(choicesLine("date of incorporation"));
    const nameInput = screen.getByTestId("input-company-name");

    saveDateOfIncorporation("2021-03-04");
    await waitFor(() => expect(patches).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId("partner-intake-profile-notice")).toBeNull());
    expect(noticeReads()).toBe(2);
    expect(screen.getByTestId("input-company-name")).toBe(nameInput);
    expect(pageBody().firstElementChild?.contains(screen.getByTestId("text-step-position"))).toBe(true);
  });

  it("a company with no form choice left shows the notice, one paragraph, until its first saved form", async () => {
    savedDate = "";
    noticeAnswer = noticeFor([]);
    mount();
    const notice = await screen.findByTestId("partner-intake-profile-notice");
    expect(screen.getByTestId("partner-intake-profile-notice-title").textContent).toBe(NOTICE_TITLE);
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(NOTICE_BODY);
    expect(choicesShown()).toBeNull();
    expect(notice.textContent).not.toMatch(/[{}]/);
    expect(pageBody().firstElementChild).toBe(notice);
    const nameInput = screen.getByTestId("input-company-name");

    saveDateOfIncorporation("2021-03-04");
    await waitFor(() => expect(patches).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId("partner-intake-profile-notice")).toBeNull());
    expect(noticeReads()).toBe(2);
    expect(screen.getByTestId("input-company-name")).toBe(nameInput);
    expect(pageBody().firstElementChild?.contains(screen.getByTestId("text-step-position"))).toBe(true);
  });

  it("while the server still says the details are to review, a saved last choice leaves the notice and removes only its second paragraph", async () => {
    savedDate = "";
    noticeAnswer = () => answer({ ...FACTS, needsReview: true, pendingChoices: savedDate.trim() === "" ? ["company.foundedYear"] : [] });
    mount();
    await screen.findByTestId("partner-intake-profile-notice-body");
    expect(choicesShown()).toBe(choicesLine("date of incorporation"));

    saveDateOfIncorporation("2021-03-04");
    await waitFor(() => expect(patches).toHaveLength(1));
    await waitFor(() => expect(choicesShown()).toBeNull());
    expect(noticeReads()).toBe(2);
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(NOTICE_BODY);
  });

  it("when the read after a confirmed save fails, the notice is withdrawn rather than left saying what was last read", async () => {
    savedDate = "";
    const listed = noticeFor(["company.sector", "company.foundedYear"]);
    noticeAnswer = () => (savedDate === "" ? listed() : answer({ ok: false, error: "PARTNER_API_UNAVAILABLE" }, 503));
    mount();
    await screen.findByTestId("partner-intake-profile-notice-body");

    saveDateOfIncorporation("2021-03-04");
    await waitFor(() => expect(patches).toHaveLength(1));
    await waitFor(() => expect(noticeReads()).toBe(2));
    await waitFor(() => expect(screen.queryByTestId("partner-intake-profile-notice")).toBeNull());
    expect(pageBody().firstElementChild?.contains(screen.getByTestId("text-step-position"))).toBe(true);
  });

  it("a save that is not confirmed does not read the notice again and leaves the sentence as it was", async () => {
    savedDate = "";
    noticeAnswer = noticeFor(["company.sector", "company.foundedYear"]);
    patchAnswer = () => answer({ ok: false, error: "VALIDATION_FAILED", message: "Invalid patch" }, 400);
    mount();
    await screen.findByTestId("partner-intake-profile-notice-body");

    saveDateOfIncorporation("2021-03-04");
    await waitFor(() => expect(patches).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 150));
    expect(noticeReads()).toBe(1);
    expect(screen.getByTestId("partner-intake-profile-notice-body").textContent).toBe(NOTICE_BODY);
    expect(choicesShown()).toBe(choicesLine("industry and date of incorporation"));
  });
});
