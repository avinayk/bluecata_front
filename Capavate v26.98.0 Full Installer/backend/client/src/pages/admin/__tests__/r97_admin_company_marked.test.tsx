/**
 * Release 26.97.0 · the administrator's page of a company that is marked as test data.
 *
 * The list of companies leaves a marked company out, so the page used to say "Company not found." and the partner
 * link card, with "Unlink partner", could not be reached. The page now falls back to the single read of the company
 * once the list read has settled, and the partner link card starts with one notice line when the company is marked.
 *
 * The real company page is drawn at its own route, in the application's own query client. Only the transport and the
 * toast are stubbed; nothing is asked of a live server. Every company and partner here is made up for this file.
 * Expected words are read from the bundled seed of the records, not typed here.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import AdminCompanyDetail from "@/pages/admin/CompanyDetail";
import { ApiError, queryClient } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ADMIN_WAVE_E_SEED } from "@/lib/adminCopy.waveE.generated";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}
function apiError(status: number, code: string): ApiError {
  return new ApiError(status, code, code, { error: code });
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const NOTICE_KEY = "admin.company.test_data_notice";
const NOTICE = ADMIN_WAVE_G_SEED[NOTICE_KEY].body;
const UNLINK_SEED = { ...ADMIN_WAVE_E_SEED, ...ADMIN_WAVE_G_SEED };
const unlinkWords = (key: string) => UNLINK_SEED[`admin.company.unlink_partner.${key}`];

/** Companies the list holds, and two it leaves out. All ids have the length of a stored company id. */
const CO_LISTED = "co_97a0c1d2e3f4";
const CO_LISTED_OTHER = "co_97b1d2e3f4a5";
const CO_MARKED = "co_97c2e3f4a5b6";
const CO_NOWHERE = "co_97d3f4a5b6c7";
const CO_BLANK_STAGE = "co_97e9a0b1c2d3";
const ALL_IDS = [CO_LISTED, CO_LISTED_OTHER, CO_MARKED, CO_NOWHERE, CO_BLANK_STAGE];

const LIST_ROWS = [
  { id: CO_LISTED, name: "R97 Listed Company", region: "CA", sector: "Fintech", stage: "seed", hq: "Toronto" },
  { id: CO_LISTED_OTHER, name: "R97 Other Listed Company", region: "US", sector: "Health", stage: "series_a", hq: null },
];

const PARTNER = { id: "ac_consortium_partner_r97fixture01", name: "R97 Fixture Partners" };
const LINKED_AT = "2026-10-02T09:30:00.000Z";
const LINK = { status: "linked", partnerId: PARTNER.id, partnerName: PARTNER.name, linkedAt: LINKED_AT };

/** The single read of one company, as the route sends it: the stored record's own fields, the older partner
 *  fields, the stored link and, from this release, whether the company is marked as test data. */
function singleReply(
  companyId: string,
  opts: { name?: string; stage?: string; sector?: string; region?: string; marked?: boolean; link?: unknown } = {},
) {
  const company: Record<string, unknown> = {
    companyId,
    companyName: opts.name ?? "R97 Marked Company",
    legalName: `${opts.name ?? "R97 Marked Company"} Inc.`,
    sector: opts.sector ?? "Robotics",
    stage: opts.stage ?? "pre_seed",
    hq: "Montreal",
    role: "founder",
    consortiumPartnerId: PARTNER.id,
    consortiumPartner: { id: PARTNER.id, displayName: PARTNER.name },
  };
  if (opts.region !== undefined) company.region = opts.region;
  const reply: Record<string, unknown> = { company, consortiumLink: opts.link ?? LINK };
  if (opts.marked !== undefined) reply.testData = { marked: opts.marked };
  return reply;
}

type Answer = () => Promise<Response> | Response;
let list: Answer = () => jsonResponse({ rows: LIST_ROWS });
let singles: Record<string, Answer> = {};
let guidance: Record<string, { title: string | null; body: string }> | null = null;
let deleteReply: ((url: string) => unknown) | null = null;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && url === "/api/admin/companies/full") return list();
    if (method === "DELETE" && deleteReply) return jsonResponse(deleteReply(url));
    const m = /^\/api\/admin\/companies\/([^/?]+)(\/[a-z-]+)?$/.exec(url);
    if (method === "GET" && m && m[2] === "/profile") return jsonResponse({ ok: true, profile: { companyId: m[1], version: 3, updatedAt: "2026-11-01T00:00:00.000Z", updatedBy: null } });
    if (method === "GET" && m && m[2] === "/onboarding") return jsonResponse({ state: "registered", reason: "A founder is registered.", ownerInvitation: null, registeredFounders: [] });
    if (method === "GET" && m && m[2] === undefined) {
      const answer = singles[m[1]];
      if (!answer) throw apiError(404, "COMPANY_NOT_FOUND");
      return answer();
    }
    if (method === "GET" && url.startsWith("/api/rounds?")) return jsonResponse([]);
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = guidance?.[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

function mount(companyId: string) {
  const loc = memoryLocation({ path: `/admin/companies/${companyId}` });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router hook={loc.hook}>
          <RoleProvider>
            <AdminCompanyDetail />
          </RoleProvider>
        </Router>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const title = () => screen.getByTestId("text-page-title");
/** The line under the name in the page header. */
const headerLine = () => title().nextElementSibling?.textContent ?? "";
const card = () => screen.getByTestId("admin-company-partner-link");
const notice = () => screen.queryByTestId("admin-company-test-data-notice");
const requests = (method: string, url: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method && c[1] === url);
const guidanceKeysAsked = () =>
  apiRequestMock.mock.calls
    .filter((c) => String(c[1]).startsWith("/api/guidance?"))
    .flatMap((c) => (new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)).get("keys") ?? "").split(","));

beforeEach(() => {
  list = () => jsonResponse({ rows: LIST_ROWS });
  singles = {};
  guidance = null;
  deleteReply = null;
  toast.mockReset();
  apiRequestMock.mockReset();
  queryClient.clear();
  install();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("r97 · the administrator's page of a company marked as test data", () => {
  it("(a) a marked company the list leaves out opens from the single read: its name in the header, the partner link card with Unlink partner, and the notice in its bundled words", async () => {
    singles[CO_MARKED] = () => jsonResponse(singleReply(CO_MARKED, { marked: true }));
    mount(CO_MARKED);

    await screen.findByTestId("admin-company-partner-link-linked");
    expect(screen.queryByTestId("text-not-found")).toBeNull();
    expect(title().textContent).toBe("R97 Marked Company");
    /* The stored record has no region, so the header shows a dash for it. */
    expect(headerLine()).toBe("Company profile · region — · stage pre_seed");

    /* The card: the notice first, then the linked partner and the button, as for any other company. */
    const line = notice();
    expect(line).toBeTruthy();
    expect(line?.textContent).toBe(NOTICE);
    expect(NOTICE.length).toBeGreaterThan(40);
    expect(card().querySelector("[data-testid]")).toBe(line);
    expect(line?.parentElement?.firstElementChild).toBe(line);
    const linkedLine = screen.getByTestId("admin-company-partner-link-linked");
    expect(linkedLine.textContent).toBe(`${unlinkWords("card").body} ${PARTNER.name}`);
    expect(line!.compareDocumentPosition(linkedLine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("admin-company-unlink-partner").textContent).toBe(unlinkWords("button").body);

    /* Every other card of the page is drawn, and the notice adds no card: the link card still follows onboarding. */
    expect(screen.getByTestId("btn-edit-profile")).toBeTruthy();
    expect(screen.getByTestId("btn-edit-ma")).toBeTruthy();
    expect(screen.getByTestId("admin-company-onboarding").nextElementSibling).toBe(card());
    expect(screen.getByText("Historical round terms")).toBeTruthy();
    /* The profile fields fall back to the single read's sector and stage, as they do to a list row's. */
    await waitFor(() => expect(screen.getByTestId("field-sector").textContent).toBe("Robotics"));
    expect(screen.getByTestId("field-stage").textContent).toBe("pre_seed");
    expect(screen.getByTestId("field-hqAddress").textContent).toBe("Montreal");
    /* The notice is asked for by its own key, for the administrator. */
    await waitFor(() => expect(guidanceKeysAsked()).toContain(NOTICE_KEY));
  });

  it("(b) the same company not marked: the page opens and shows no notice", async () => {
    for (const reply of [singleReply(CO_MARKED, { marked: false }), singleReply(CO_MARKED, {})]) {
      singles[CO_MARKED] = () => jsonResponse(reply);
      mount(CO_MARKED);
      await screen.findByTestId("admin-company-partner-link-linked");
      expect(title().textContent).toBe("R97 Marked Company");
      expect(headerLine()).toBe("Company profile · region — · stage pre_seed");
      expect(notice()).toBeNull();
      expect(document.body.textContent).not.toContain(NOTICE);
      expect(screen.getByTestId("admin-company-unlink-partner")).toBeTruthy();
      cleanup();
      queryClient.clear();
    }
    /* A value that is not `true` is not a mark. */
    singles[CO_MARKED] = () => jsonResponse({ ...singleReply(CO_MARKED, {}), testData: { marked: "yes" } });
    mount(CO_MARKED);
    await screen.findByTestId("admin-company-partner-link-linked");
    expect(notice()).toBeNull();
  });

  it("(c) a company in neither read: Company not found.", async () => {
    mount(CO_NOWHERE);
    const missing = await screen.findByTestId("text-not-found");
    expect(missing.textContent).toBe("Company not found.");
    expect(screen.queryByTestId("text-page-title")).toBeNull();
    expect(screen.queryByTestId("admin-company-partner-link")).toBeNull();
    expect(requests("GET", `/api/admin/companies/${CO_NOWHERE}`).length).toBeGreaterThan(0);
    cleanup();
    queryClient.clear();

    /* A single read that is about another company, or that carries no name, is not this company either. */
    for (const reply of [
      singleReply(CO_MARKED, { marked: true }),
      { company: { companyId: CO_NOWHERE, sector: "Robotics", stage: "pre_seed" }, consortiumLink: LINK, testData: { marked: true } },
    ]) {
      singles[CO_NOWHERE] = () => jsonResponse(reply);
      mount(CO_NOWHERE);
      expect((await screen.findByTestId("text-not-found")).textContent).toBe("Company not found.");
      expect(screen.queryByTestId("text-page-title")).toBeNull();
      cleanup();
      queryClient.clear();
    }
  });

  it("(d) a company in the list and in the single read: the header is the list row's, character for character as before", async () => {
    /* The single read carries other words, and no region; none of them reaches the header. */
    singles[CO_LISTED] = () => jsonResponse(singleReply(CO_LISTED, { name: "A Different Stored Name", stage: "series_c", sector: "Energy", marked: false }));
    mount(CO_LISTED);
    await screen.findByTestId("admin-company-partner-link-linked");
    expect(title().textContent).toBe("R97 Listed Company");
    expect(headerLine()).toBe("Company profile · region CA · stage seed");
    expect(document.body.textContent).not.toContain("A Different Stored Name");
    expect(notice()).toBeNull();
    await waitFor(() => expect(screen.getByTestId("field-sector").textContent).toBe("Fintech"));
    expect(screen.getByTestId("field-stage").textContent).toBe("seed");
    expect(screen.getByTestId("field-hqAddress").textContent).toBe("Toronto");
    cleanup();
    queryClient.clear();

    /* The list row is used before the single read has answered, as before. */
    singles[CO_LISTED_OTHER] = () => new Promise<Response>(() => {});
    mount(CO_LISTED_OTHER);
    await screen.findByTestId("admin-company-onboarding");
    expect(title().textContent).toBe("R97 Other Listed Company");
    expect(headerLine()).toBe("Company profile · region US · stage series_a");
    expect(card().textContent).toBe("");
  });

  it("(e) the list read fails and the single read has the company: the page opens from the single read", async () => {
    list = () => { throw apiError(500, "INTERNAL"); };
    singles[CO_LISTED] = () => jsonResponse(singleReply(CO_LISTED, { name: "R97 Listed Company", stage: "seed", sector: "Fintech", region: "CA", marked: false }));
    mount(CO_LISTED);
    await screen.findByTestId("admin-company-partner-link-linked");
    expect(screen.queryByTestId("text-not-found")).toBeNull();
    expect(title().textContent).toBe("R97 Listed Company");
    /* A region the single read does carry is shown. */
    expect(headerLine()).toBe("Company profile · region CA · stage seed");
    expect(notice()).toBeNull();
    expect(screen.getByTestId("admin-company-unlink-partner")).toBeTruthy();
    expect(requests("GET", "/api/admin/companies/full").length).toBeGreaterThan(0);
  });

  it("(f) while the single read is on its way and the list lacks the company: the loading placeholder, not Company not found.", async () => {
    let answer: (r: Response) => void = () => undefined;
    singles[CO_MARKED] = () => new Promise<Response>((resolve) => { answer = resolve; });
    const { container } = mount(CO_MARKED);

    /* The list and the profile have answered; only the single read is still open. */
    await waitFor(() => expect(requests("GET", "/api/admin/companies/full").length).toBe(1));
    await waitFor(() => expect(requests("GET", `/api/admin/companies/${CO_MARKED}`).length).toBe(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(queryClient.getQueryState(["/api/admin/companies/full"])?.status).toBe("success");
    expect(queryClient.getQueryState(["/api/admin/companies", CO_MARKED, "profile"])?.status).toBe("success");
    expect(queryClient.getQueryState(["/api/admin/companies", CO_MARKED])?.status).toBe("pending");
    expect(screen.queryByTestId("text-not-found")).toBeNull();
    expect(document.body.textContent).not.toContain("Company not found.");
    expect(screen.queryByTestId("text-page-title")).toBeNull();
    expect(container.querySelectorAll(".animate-pulse").length).toBe(2);

    /* The read answers: the page opens. */
    await act(async () => { answer(jsonResponse(singleReply(CO_MARKED, { marked: true }))); });
    await screen.findByTestId("admin-company-partner-link-linked");
    expect(title().textContent).toBe("R97 Marked Company");
    expect(notice()?.textContent).toBe(NOTICE);
  });

  it("(g) an approved record with different words replaces the bundled notice", async () => {
    guidance = { [NOTICE_KEY]: { title: "Record title of the notice", body: "Record body of the notice, in other words." } };
    singles[CO_MARKED] = () => jsonResponse(singleReply(CO_MARKED, { marked: true }));
    mount(CO_MARKED);
    await screen.findByTestId("admin-company-partner-link-linked");
    await waitFor(() => expect(notice()?.textContent).toBe("Record body of the notice, in other words."));
    expect(document.body.textContent).not.toContain(NOTICE);
    /* The other lines of the card keep their bundled words: no record was served for them. */
    expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`${unlinkWords("card").body} ${PARTNER.name}`);
  });

  it("(h) with ids of the length a stored company id has: the marked company's partner is unlinked from this page, and the page stays open", async () => {
    for (const id of ALL_IDS) expect(id).toMatch(/^co_[0-9a-f]{12}$/);
    expect(new Set(ALL_IDS).size).toBe(ALL_IDS.length);

    singles[CO_MARKED] = () => jsonResponse(singleReply(CO_MARKED, { marked: true }));
    deleteReply = () => ({
      ok: true,
      company: { companyId: CO_MARKED, companyName: "R97 Marked Company", consortiumPartnerId: null },
      linkEnded: true,
      partnerId: PARTNER.id,
      founderList: "clear",
      attribution: "clear",
      engagement: "clear",
    });
    mount(CO_MARKED);
    fireEvent.click(await screen.findByTestId("admin-company-unlink-partner"));
    await screen.findByTestId("unlink-partner-dialog");
    const readsBefore = requests("GET", `/api/admin/companies/${CO_MARKED}`).length;
    /* After the unlink the single read answers with no link; the company is still marked and still not listed. */
    singles[CO_MARKED] = () => jsonResponse(singleReply(CO_MARKED, { marked: true, link: { status: "none" } }));
    fireEvent.click(screen.getByTestId("unlink-partner-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalled());

    const deletes = apiRequestMock.mock.calls.filter((c) => c[0] === "DELETE");
    expect(deletes.map((d) => d[1])).toEqual([
      `/api/admin/companies/${CO_MARKED}/consortium-partner?expectedPartnerId=${encodeURIComponent(PARTNER.id)}&expectedLinkedAt=${encodeURIComponent(LINKED_AT)}`,
    ]);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0].title).toBe(unlinkWords("done").title);

    /* The single read is made again, and the page is drawn from it: open, with the notice, and no partner linked. */
    await waitFor(() => expect(requests("GET", `/api/admin/companies/${CO_MARKED}`).length).toBeGreaterThan(readsBefore));
    expect((await screen.findByTestId("admin-company-partner-link-none")).textContent).toBe(unlinkWords("none").body);
    expect(screen.queryByTestId("text-not-found")).toBeNull();
    expect(title().textContent).toBe("R97 Marked Company");
    expect(notice()?.textContent).toBe(NOTICE);
    expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
  });

  it("(i) an unmarked company in the list with a blank stage: the header is drawn exactly as before, with the blank and no dash; the dash is for a company opened from the single read", async () => {
    /* The company store gives a blank stage to a company whose stored record has none; the list carries it as it is. */
    list = () => jsonResponse({ rows: [...LIST_ROWS, { id: CO_BLANK_STAGE, name: "R97 Blank Stage Company", region: "CA", sector: "Fintech", stage: "", hq: null }] });
    singles[CO_BLANK_STAGE] = () => jsonResponse(singleReply(CO_BLANK_STAGE, { name: "R97 Blank Stage Company", stage: "", marked: false }));
    mount(CO_BLANK_STAGE);
    await screen.findByTestId("admin-company-partner-link-linked");
    expect(title().textContent).toBe("R97 Blank Stage Company");
    expect(headerLine()).toBe("Company profile · region CA · stage ");
    expect(headerLine()).not.toContain("—");
    expect(notice()).toBeNull();
    cleanup();
    queryClient.clear();

    /* The same blank stage on a marked company the list leaves out: the header of the single read shows a dash. */
    singles[CO_MARKED] = () => jsonResponse(singleReply(CO_MARKED, { stage: "", marked: true }));
    mount(CO_MARKED);
    await screen.findByTestId("admin-company-partner-link-linked");
    expect(title().textContent).toBe("R97 Marked Company");
    expect(headerLine()).toBe("Company profile · region — · stage —");
    expect(notice()?.textContent).toBe(NOTICE);
  });
});
