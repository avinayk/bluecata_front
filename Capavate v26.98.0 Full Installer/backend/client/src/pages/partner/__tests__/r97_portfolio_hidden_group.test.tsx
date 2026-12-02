/**
 * Release 26.97.0 · the Portfolio page lists the profiles hidden as test data.
 *
 * The Portfolio read leaves a company an administrator marked as test data out of its list, and names it in
 * `hiddenAsTestData` when this partner still holds a private profile of it. The page shows those companies in a group
 * of their own, after everything else, with a button that opens the same profile window the list opens.
 *
 * The real page, the real profile window and the real confirmation window are rendered in the application's own query
 * client. Only the transport, the toast, the shell and the partner identity are stubbed; nothing is asked of a live
 * server. Expected words are read from the bundled seeds of the records, not typed here.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import PartnerPortfolio from "@/pages/partner/PartnerPortfolio";
import { ApiError, queryClient } from "@/lib/queryClient";
import { fmtDayMonthYear } from "@/lib/format";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div data-testid="empty-state">{title}</div>,
}));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => {
    if (dial.role === "pending") return { ready: false, identity: null, error: null, unavailable: false, retry: () => undefined };
    return {
      ready: true,
      error: null,
      unavailable: false,
      retry: () => undefined,
      identity: {
        partnerId: "p_r97",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "u_r97", email: "r97@example.com", name: "R97 Partner" },
      },
    };
  },
}));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const GROUP_KEY = "partner.workspace.portfolio.hidden_test_data";
const NOTICE_KEY = "partner.workspace.portfolio.profile_load_failed";
/* Release 26.98.0 revises the words of the group; the page draws the copy of this release. */
const GROUP = PARTNER_WAVE_H_SEED[GROUP_KEY];
const NOTICE = PARTNER_WAVE_G_SEED[NOTICE_KEY];
const REMOVE = (key: string) => PARTNER_WAVE_E_SEED[`partner.workspace.remove.${key}`];

const CO_LISTED = "co_97a6c7d8e9f0";   // an ordinary row of the list
const CO_HIDDEN = "co_97b7d8e9f0a1";   // marked, with a name
const CO_NAMELESS = "co_97c8e9f0a1b2"; // marked, its name could not be read
const HIDDEN_AT = "2026-11-05T12:00:00.000Z";
const LIST_URL = "/api/partner/me/portfolio";

type Hidden = { companyId: string; companyName: string | null; updatedAt: string | null };
const HIDDEN_ROW: Hidden = { companyId: CO_HIDDEN, companyName: "R97 Hidden Co", updatedAt: HIDDEN_AT };
const NAMELESS_ROW: Hidden = { companyId: CO_NAMELESS, companyName: null, updatedAt: HIDDEN_AT };

/** What the list read answers: `undefined` leaves the field out of the reply. */
let hidden: Hidden[] | undefined = [HIDDEN_ROW];
/** What the window's read answers for a company: a failure to throw, or nothing for the stored profile. */
let profileFailure: Record<string, Error> = {};
let guidance: Record<string, { title: string | null; body: string }> | null = null;

const unavailable = () =>
  new ApiError(503, "COMPANY_ONBOARDING_UNAVAILABLE", "COMPANY_ONBOARDING_UNAVAILABLE", { error: "COMPANY_ONBOARDING_UNAVAILABLE" });

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && url === LIST_URL) {
      return jsonResponse({
        portfolio: [{ companyId: CO_LISTED, companyName: "R97 Listed Co", logoUrl: null, profile: null, updatedAt: null, onboarding: { state: "registered" } }],
        ...(hidden === undefined ? {} : { hiddenAsTestData: hidden }),
      });
    }
    if (method === "GET" && url.startsWith(`${LIST_URL}/`)) {
      const id = url.slice(LIST_URL.length + 1).split(/[/?]/)[0];
      if (profileFailure[id]) throw profileFailure[id];
      const row = [HIDDEN_ROW, NAMELESS_ROW].find((h) => h.companyId === id);
      return jsonResponse({
        companyId: id,
        companyName: row?.companyName ?? null,
        profile: row ? { contact: { companyEmail: "private@partner.example" } } : {},
        updatedAt: row?.updatedAt ?? null,
        source: { sector: "Fintech" },
        canViewFounderInvitation: false,
      });
    }
    if (method === "DELETE" && url.startsWith(`${LIST_URL}/`)) {
      const id = url.slice(LIST_URL.length + 1);
      hidden = (hidden ?? []).filter((h) => h.companyId !== id);
      return jsonResponse({ ok: true });
    }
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

const calls = (method: string, url: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method && c[1] === url);
const sent = (method: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method);
const guidanceCalls = () => apiRequestMock.mock.calls.filter((c) => String(c[1]).startsWith("/api/guidance?"));
const guidanceKeysAsked = () =>
  guidanceCalls().flatMap((c) => (new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)).get("keys") ?? "").split(","));

function renderPage() {
  return render(<QueryClientProvider client={queryClient}><PartnerPortfolio /></QueryClientProvider>);
}
/** Waits until the page has drawn its list. */
async function pageLoaded() {
  await screen.findByTestId(`portfolio-row-${CO_LISTED}`);
}
/** The children of the group, in order: the title, the words, then one element per company. */
function groupParts() {
  const group = screen.getByTestId("portfolio-hidden-test-data");
  const [title, body, ...rows] = Array.from(group.children) as HTMLElement[];
  return { group, title, body, rows };
}
async function openHidden(companyId: string) {
  fireEvent.click(await screen.findByTestId(`portfolio-hidden-edit-${companyId}`));
  await screen.findByTestId("portfolio-profile-modal");
}

beforeEach(() => {
  dial.role = "managing_partner";
  hidden = [HIDDEN_ROW];
  profileFailure = {};
  guidance = null;
  toast.mockReset();
  apiRequestMock.mockReset();
  queryClient.clear();
  install();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("r97 the Portfolio page lists the profiles hidden as test data", () => {
  it("the group renders when the field is not empty and is absent when it is empty or missing", async () => {
    renderPage();
    await pageLoaded();
    const { group, title, body, rows } = groupParts();
    expect(title.textContent).toBe(GROUP.title);
    expect(body.textContent).toBe(GROUP.body);
    expect(GROUP.title).toBe("Test companies");
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual([`portfolio-hidden-row-${CO_HIDDEN}`]);
    expect(Array.from(rows[0].children).map((el) => el.textContent)).toEqual([
      "R97 Hidden Co", "Reference 97B7D8E9F0A1", fmtDayMonthYear(HIDDEN_AT), "Edit profile",
    ]);
    /* It is the last thing in the page, after the list and the guide, and the hidden company is not a row of the list. */
    expect(screen.getByTestId("shell").lastElementChild).toBe(group);
    expect(screen.getByTestId("portfolio-surface-guide").compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId(`portfolio-row-${CO_HIDDEN}`)).toBeNull();
    cleanup();
    queryClient.clear();

    hidden = [];
    renderPage();
    await pageLoaded();
    expect(screen.queryByTestId("portfolio-hidden-test-data")).toBeNull();
    cleanup();
    queryClient.clear();

    hidden = undefined;
    renderPage();
    await pageLoaded();
    expect(screen.queryByTestId("portfolio-hidden-test-data")).toBeNull();
    expect(screen.getByTestId("portfolio-table")).toBeTruthy();
  });

  it("the button opens the editor for that company", async () => {
    renderPage();
    await pageLoaded();
    expect(calls("GET", `${LIST_URL}/${CO_HIDDEN}`).length).toBe(0);
    await openHidden(CO_HIDDEN);
    expect(screen.getByText("Private portfolio profile — R97 Hidden Co")).toBeTruthy();
    await waitFor(() => expect((screen.getByTestId("pf-contact-email") as HTMLInputElement).value).toBe("private@partner.example"));
    expect(calls("GET", `${LIST_URL}/${CO_HIDDEN}`).length).toBe(1);
    expect(calls("GET", `${LIST_URL}/${CO_LISTED}`).length).toBe(0);
    /* A role that cannot edit gets the same button under its other name. */
    cleanup();
    queryClient.clear();
    dial.role = "viewer";
    renderPage();
    await pageLoaded();
    expect(screen.getByTestId(`portfolio-hidden-edit-${CO_HIDDEN}`).textContent).toBe("View profile");
    await openHidden(CO_HIDDEN);
    await waitFor(() => expect(screen.getByTestId("portfolio-canonical-sector").textContent).toBe("Fintech"));
    expect(screen.queryByTestId("portfolio-save")).toBeNull();
  });

  it("a row with no name shows the description and the reference, in the group and in the editor's title, and no part of the id as a name", async () => {
    hidden = [HIDDEN_ROW, NAMELESS_ROW];
    renderPage();
    await pageLoaded();
    const row = screen.getByTestId(`portfolio-hidden-row-${CO_NAMELESS}`);
    const [name, reference] = Array.from(row.children) as HTMLElement[];
    expect(name.textContent).toBe("Unnamed company");
    expect(name.getAttribute("title")).toBe("Reference 97C8E9F0A1B2");
    expect(reference.textContent).toBe("Reference 97C8E9F0A1B2");
    for (const part of [CO_NAMELESS, "97c8e9f0a1b2", "97C8E9F0A1B2"]) expect(name.textContent).not.toContain(part);

    await openHidden(CO_NAMELESS);
    const heading = screen.getByText("Private portfolio profile — Unnamed company");
    expect(heading.textContent).toBe("Private portfolio profile — Unnamed company");
    for (const part of [CO_NAMELESS, "97c8e9f0a1b2", "97C8E9F0A1B2"]) expect(heading.textContent).not.toContain(part);
    expect(calls("GET", `${LIST_URL}/${CO_NAMELESS}`).length).toBe(1);
  });

  it("when the window's read answers 503 for a hidden row: the notice, no form, Save disabled, no Remove, and nothing is sent", async () => {
    hidden = [NAMELESS_ROW];
    profileFailure = { [CO_NAMELESS]: unavailable() };
    renderPage();
    await pageLoaded();
    await openHidden(CO_NAMELESS);
    const notice = await screen.findByTestId("portfolio-profile-load-failed");
    expect(Array.from(notice.children).map((el) => el.textContent)).toEqual([NOTICE.title, NOTICE.body]);
    expect(NOTICE.title).toBe("Profile not loaded");
    expect(screen.getByTestId("portfolio-canonical-sector").textContent).toBe("—");
    const modal = screen.getByTestId("portfolio-profile-modal");
    expect(Array.from(modal.querySelectorAll("button")).some((b) => b.textContent === "Close")).toBe(true);
    /* There is no form field. */
    expect(modal.querySelectorAll("input, select, textarea").length).toBe(0);
    expect(screen.queryByTestId("pf-contact-email")).toBeNull();
    /* Save is shown to a role that can edit, and is disabled; Remove is not shown, for a managing partner too. */
    const save = screen.getByTestId("portfolio-save") as HTMLButtonElement;
    expect(save.textContent).toBe("Save profile");
    expect(save.disabled).toBe(true);
    expect(screen.queryByTestId("portfolio-remove")).toBeNull();
    fireEvent.click(save);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent("PATCH").length).toBe(0);
    expect(sent("DELETE").length).toBe(0);
  });

  it("Remove from portfolio is offered to a managing partner only", async () => {
    renderPage();
    await pageLoaded();
    await openHidden(CO_HIDDEN);
    const remove = await screen.findByTestId("portfolio-remove");
    expect(remove.textContent).toBe(REMOVE("portfolio_profile.button").body);
    cleanup();
    queryClient.clear();

    for (const role of ["associate", "bd", "viewer"]) {
      dial.role = role;
      renderPage();
      await pageLoaded();
      await openHidden(CO_HIDDEN);
      await waitFor(() => expect(screen.getByTestId("portfolio-canonical-sector").textContent).toBe("Fintech"));
      expect(screen.queryByTestId("portfolio-remove")).toBeNull();
      cleanup();
      queryClient.clear();
    }
    expect(sent("DELETE").length).toBe(0);
  });

  it("after a removal the portfolio query is read again", async () => {
    hidden = [HIDDEN_ROW, NAMELESS_ROW];
    renderPage();
    await pageLoaded();
    await openHidden(CO_HIDDEN);
    fireEvent.click(await screen.findByTestId("portfolio-remove"));
    await screen.findByTestId("remove-profile-dialog");
    const listReads = calls("GET", LIST_URL).length;
    fireEvent.click(screen.getByTestId("remove-profile-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: REMOVE("portfolio_profile.done").title, description: REMOVE("portfolio_profile.done").body });
    expect(sent("DELETE").map((c) => c[1])).toEqual([`${LIST_URL}/${CO_HIDDEN}`]);
    await waitFor(() => expect(calls("GET", LIST_URL).length).toBeGreaterThan(listReads));
    /* The editor has closed, the removed company's row is gone and the other one stays. */
    await waitFor(() => expect(screen.queryByTestId("portfolio-profile-modal")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId(`portfolio-hidden-row-${CO_HIDDEN}`)).toBeNull());
    expect(screen.getByTestId(`portfolio-hidden-row-${CO_NAMELESS}`)).toBeTruthy();
  });

  it("no guidance key is requested before the identity is known", async () => {
    dial.role = "pending";
    const view = renderPage();
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceCalls().length).toBe(0);
    expect(calls("GET", LIST_URL).length).toBe(0);
    expect(screen.queryByTestId("portfolio-hidden-test-data")).toBeNull();

    dial.role = "managing_partner";
    view.rerender(<QueryClientProvider client={queryClient}><PartnerPortfolio /></QueryClientProvider>);
    await pageLoaded();
    await waitFor(() => expect(guidanceKeysAsked()).toContain(GROUP_KEY));
    for (const c of guidanceCalls()) {
      expect(new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)).get("audience")).toBe("partner");
    }
    /* The window's notice is asked for only once the window is open. */
    expect(guidanceKeysAsked()).not.toContain(NOTICE_KEY);
    await openHidden(CO_HIDDEN);
    await waitFor(() => expect(guidanceKeysAsked()).toContain(NOTICE_KEY));
  });

  it("an approved record replaces the bundled words", async () => {
    guidance = {
      [GROUP_KEY]: { title: "Approved group title", body: "Approved group words, different from the bundled ones." },
      [NOTICE_KEY]: { title: "Approved notice title", body: "Approved notice words, different from the bundled ones." },
    };
    hidden = [NAMELESS_ROW];
    profileFailure = { [CO_NAMELESS]: unavailable() };
    renderPage();
    await pageLoaded();
    await waitFor(() => expect(groupParts().title.textContent).toBe("Approved group title"));
    expect(groupParts().body.textContent).toBe("Approved group words, different from the bundled ones.");
    expect(screen.getByTestId("portfolio-hidden-test-data").textContent).not.toContain(GROUP.body);

    await openHidden(CO_NAMELESS);
    const notice = await screen.findByTestId("portfolio-profile-load-failed");
    await waitFor(() =>
      expect(Array.from(notice.children).map((el) => el.textContent)).toEqual([
        "Approved notice title", "Approved notice words, different from the bundled ones.",
      ]),
    );
  });

  it("while the list is being read the group is not drawn: no title, no row and no date; it appears once the answer is there", async () => {
    const answered = apiRequestMock.getMockImplementation()!;
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    apiRequestMock.mockImplementation(async (method: string, url: string) => {
      if (method === "GET" && url === LIST_URL) await held;
      return answered(method, url);
    });
    renderPage();
    await screen.findByTestId("portfolio-loading");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByTestId("portfolio-loading")).toBeTruthy();
    expect(screen.queryByTestId("portfolio-hidden-test-data")).toBeNull();
    expect(screen.queryByTestId(`portfolio-hidden-row-${CO_HIDDEN}`)).toBeNull();
    expect(screen.queryByTestId(`portfolio-hidden-edit-${CO_HIDDEN}`)).toBeNull();
    expect(screen.queryByTestId("portfolio-error")).toBeNull();
    const drawn = screen.getByTestId("shell").textContent ?? "";
    expect(drawn).not.toContain(GROUP.title);
    expect(drawn).not.toContain("R97 Hidden Co");
    expect(drawn).not.toContain(fmtDayMonthYear(HIDDEN_AT));

    release();
    await pageLoaded();
    expect(screen.queryByTestId("portfolio-loading")).toBeNull();
    expect(groupParts().rows.map((r) => r.getAttribute("data-testid"))).toEqual([`portfolio-hidden-row-${CO_HIDDEN}`]);
  });

  it("when the list read fails the existing error box is shown and the group is not, also when an earlier answer with hidden rows is still held", async () => {
    const answered = apiRequestMock.getMockImplementation()!;
    let failing = true;
    apiRequestMock.mockImplementation(async (method: string, url: string) => {
      if (failing && method === "GET" && url === LIST_URL) throw unavailable();
      return answered(method, url);
    });
    const nothingOfTheGroup = () => {
      expect(screen.getByTestId("portfolio-error").textContent).toBe("Could not load your portfolio. Please refresh and try again.");
      expect(screen.queryByTestId("portfolio-hidden-test-data")).toBeNull();
      expect(screen.queryByTestId(`portfolio-hidden-row-${CO_HIDDEN}`)).toBeNull();
      expect(screen.queryByTestId(`portfolio-hidden-edit-${CO_HIDDEN}`)).toBeNull();
      const drawn = screen.getByTestId("shell").textContent ?? "";
      expect(drawn).not.toContain(GROUP.title);
      expect(drawn).not.toContain("R97 Hidden Co");
      expect(drawn).not.toContain(fmtDayMonthYear(HIDDEN_AT));
    };

    /* The first read fails: nothing was ever read. */
    renderPage();
    await screen.findByTestId("portfolio-error");
    nothingOfTheGroup();
    expect(screen.queryByTestId("portfolio-table")).toBeNull();

    /* The read succeeds, and the group is drawn. */
    failing = false;
    await queryClient.refetchQueries({ queryKey: [LIST_URL] });
    await pageLoaded();
    expect(screen.queryByTestId("portfolio-error")).toBeNull();
    expect(groupParts().rows.map((r) => r.getAttribute("data-testid"))).toEqual([`portfolio-hidden-row-${CO_HIDDEN}`]);

    /* A later read fails while that answer is still held: the error box again, and no group. */
    failing = true;
    await queryClient.refetchQueries({ queryKey: [LIST_URL] });
    await screen.findByTestId("portfolio-error");
    expect(queryClient.getQueryData<{ hiddenAsTestData?: Hidden[] }>([LIST_URL])?.hiddenAsTestData).toEqual([HIDDEN_ROW]);
    nothingOfTheGroup();
    expect(sent("PATCH").length).toBe(0);
    expect(sent("DELETE").length).toBe(0);
  });
});
