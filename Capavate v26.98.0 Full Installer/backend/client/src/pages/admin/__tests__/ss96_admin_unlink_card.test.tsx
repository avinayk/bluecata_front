/**
 * Release 26.96.0 · the administrator's Partner link card and its Unlink window.
 *
 * The real company page and the real `RemoveRecordDialog` are rendered at the
 * page's own route. Only the transport is stubbed. The page refreshes through
 * the application's own query client, so that is the client it is rendered in.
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
import { partyReferenceLabel } from "@/lib/partnerDisplay";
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

const COMPANIES = ["co_261cb9e192f7", "co_d294747574f5", "co_565574d281cd", "co_fcd01b41dfd3", "co_ee3d29423f3a", "co_e60238e18fd2"];
const CO = COMPANIES[0];
const CO_OTHER = COMPANIES[1];

const PARTNER_A = { id: "cp_ss96_alpha", name: "Alpha Partners" };
const PARTNER_B = { id: "cp_ss96_bravo", name: "Bravo Capital" };
const PARTNER_C = { id: "cp_ss96_charlie", name: "Charlie Ventures" };
const LINKED_AT = "2026-10-02T09:30:00.000Z";
const LINKED_AT_LATER = "2026-11-20T14:00:00.000Z";

const seed = (key: string) => ({ ...ADMIN_WAVE_E_SEED, ...ADMIN_WAVE_G_SEED })[`admin.company.unlink_partner.${key}`];
const NONE_SENTENCE = seed("none").body;

type Link =
  | { status: "linked"; partnerId: string; partnerName: string | null; linkedAt: string }
  | { status: "none" }
  | { status: "unreadable" };
const linked = (p: { id: string; name: string | null }, linkedAt = LINKED_AT): Link => ({ status: "linked", partnerId: p.id, partnerName: p.name, linkedAt });

/** The GET reply for one company: the company record as the route spreads it,
 *  the older partner fields other readers use, and the stored link. */
function companyReply(companyId: string, link: Link | undefined, older: { id: string; name: string } | null = null) {
  const reply: Record<string, unknown> = {
    ok: true,
    company: { companyId, name: `Company ${companyId}`, consortiumPartnerId: older?.id ?? null, consortiumPartner: older ? { id: older.id, displayName: older.name } : null },
  };
  if (link !== undefined) reply.consortiumLink = link;
  return reply;
}
/** The DELETE reply as the route sends it: `company.companyId`, and no `company.id`. */
function unlinkReply(companyId: string, partnerId: string, founderList = "clear", attribution = "clear") {
  return { ok: true, company: { companyId, name: `Company ${companyId}`, consortiumPartnerId: null }, linkEnded: true, partnerId, founderList, attribution };
}

type Handler = (method: string, url: string, body?: unknown) => Promise<Response> | Response | undefined;
let handler: Handler = () => undefined;
let links: Record<string, () => Promise<Response> | Response> = {};
let guidance: Record<string, { title: string | null; body: string }> | null = null;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    const own = await handler(method, url, body);
    if (own !== undefined) return own;
    if (method === "GET" && url === "/api/admin/companies/full") {
      return jsonResponse({ rows: COMPANIES.map((id) => ({ id, name: `Company ${id}`, region: "CA", sector: "Fintech", stage: "seed", hq: null })) });
    }
    const m = /^\/api\/admin\/companies\/([^/?]+)(\/[a-z-]+)?$/.exec(url);
    if (method === "GET" && m && m[2] === "/profile") return jsonResponse({ ok: true, profile: { companyId: m[1], version: 3, updatedAt: "2026-11-01T00:00:00.000Z", updatedBy: null } });
    if (method === "GET" && m && m[2] === "/onboarding") return jsonResponse({ state: "registered", reason: "A founder is registered.", ownerInvitation: null, registeredFounders: [] });
    if (method === "GET" && m && m[2] === undefined) return (links[m[1]] ?? (() => jsonResponse(companyReply(m[1], { status: "none" }))))();
    if (method === "GET" && url.startsWith("/api/rounds?")) return jsonResponse([]);
    if (guidance && url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = guidance[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

const deletes = () => apiRequestMock.mock.calls.filter((c) => c[0] === "DELETE");
const linkReads = (companyId: string) => apiRequestMock.mock.calls.filter((c) => c[0] === "GET" && c[1] === `/api/admin/companies/${companyId}`);
const unlinkUrl = (companyId: string, partnerId: string, linkedAt: string) =>
  `/api/admin/companies/${companyId}/consortium-partner?expectedPartnerId=${encodeURIComponent(partnerId)}&expectedLinkedAt=${encodeURIComponent(linkedAt)}`;

function mount(companyId: string = CO) {
  const loc = memoryLocation({ path: `/admin/companies/${companyId}` });
  render(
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
  return { goTo: (id: string) => act(async () => { loc.navigate(`/admin/companies/${id}`); }) };
}
/** The page's link read is refreshed, as any refresh of the company record does. */
const refreshLink = (companyId: string = CO) =>
  act(async () => { await queryClient.invalidateQueries({ queryKey: ["/api/admin/companies", companyId], exact: true }); });

const card = () => screen.getByTestId("admin-company-partner-link");
async function cardLinked() {
  await screen.findByTestId("admin-company-partner-link-linked");
  return card();
}
async function openWindow() {
  fireEvent.click(await screen.findByTestId("admin-company-unlink-partner"));
  await screen.findByTestId("unlink-partner-dialog");
}
async function confirmWindow() {
  fireEvent.click(screen.getByTestId("unlink-partner-confirm"));
  await waitFor(() => expect(toast).toHaveBeenCalled());
}
/** A done message's text: the done body, then each added line. */
function doneLines(): string[] {
  const { container } = render(<>{toast.mock.calls[0][0].description}</>);
  const lines = Array.from(container.querySelectorAll("div > *")).map((el) => el.textContent ?? "");
  return lines.length > 0 ? lines : [container.textContent ?? ""];
}

beforeEach(() => {
  handler = () => undefined;
  links = {};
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

describe("Partner link card · what it shows", () => {
  it("first render with `company.consortiumPartner` naming partner A and `consortiumLink` naming partner B: the card and window show B, and the request carries B", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B), PARTNER_A));
    handler = (m, url) => (m === "DELETE" && url.startsWith(`/api/admin/companies/${CO}/consortium-partner`) ? jsonResponse(unlinkReply(CO, PARTNER_B.id)) : undefined);
    mount();
    const c = await cardLinked();
    expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`${seed("card").body} ${PARTNER_B.name}`);
    expect(c.textContent).not.toContain(PARTNER_A.name);
    expect(screen.getByTestId("admin-company-unlink-partner").textContent).toBe(seed("button").body);

    await openWindow();
    expect(screen.getByTestId("unlink-partner-which").textContent).toBe(`${seed("card").body} ${PARTNER_B.name}`);
    expect(screen.getByTestId("unlink-partner-dialog").textContent).not.toContain(PARTNER_A.name);
    await confirmWindow();
    expect(deletes().map((d) => d[1])).toEqual([unlinkUrl(CO, PARTNER_B.id, LINKED_AT)]);
    expect(String(deletes()[0][1])).not.toContain(PARTNER_A.id);
    expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
  });

  it("a linked partner with no stored name is shown by its reference, on the card and in the window", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked({ id: PARTNER_B.id, name: null })));
    mount();
    await cardLinked();
    expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`${seed("card").body} ${partyReferenceLabel(PARTNER_B.id)}`);
    await openWindow();
    expect(screen.getByTestId("unlink-partner-which").textContent).toBe(`${seed("card").body} ${partyReferenceLabel(PARTNER_B.id)}`);
  });

  it("the three card states, and loading and error never showing \"No partner is linked\"", async () => {
    /* Linked. */
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    mount();
    await cardLinked();
    expect(screen.getByTestId("admin-company-unlink-partner")).toBeTruthy();
    expect(card().textContent).not.toContain(NONE_SENTENCE);
    cleanup();
    queryClient.clear();

    /* None. */
    links[CO] = () => jsonResponse(companyReply(CO, { status: "none" }, PARTNER_A));
    mount();
    expect((await screen.findByTestId("admin-company-partner-link-none")).textContent).toBe(NONE_SENTENCE);
    expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
    /* The older partner field is never read by the card. */
    expect(card().textContent).not.toContain(PARTNER_A.name);
    cleanup();
    queryClient.clear();

    /* Unreadable: the route says so, or the field is not in the reply. */
    for (const link of [{ status: "unreadable" } as Link, undefined]) {
      links[CO] = () => jsonResponse(companyReply(CO, link, PARTNER_A));
      mount();
      expect((await screen.findByTestId("admin-company-partner-link-unreadable")).textContent).toBe(seed("unreadable").body);
      expect(card().textContent).not.toContain(NONE_SENTENCE);
      expect(card().textContent).not.toContain(PARTNER_A.name);
      expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
      cleanup();
      queryClient.clear();
    }

    /* Loading: the card is there, and says nothing yet. */
    const readsBefore = linkReads(CO).length;
    links[CO] = () => new Promise<Response>(() => {});
    mount();
    await screen.findByTestId("admin-company-onboarding");
    await waitFor(() => expect(linkReads(CO).length).toBe(readsBefore + 1));
    expect(card().textContent).toBe("");
    expect(document.body.textContent).not.toContain(NONE_SENTENCE);
    expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
    cleanup();
    queryClient.clear();

    /* A request error: an error line, never the "none" sentence. */
    for (const err of [apiError(500, "INTERNAL"), apiError(404, "COMPANY_NOT_FOUND"), new TypeError("Failed to fetch")]) {
      links[CO] = () => { throw err; };
      mount();
      expect((await screen.findByTestId("admin-company-partner-link-error")).textContent).toBe(seed("unreadable").body);
      expect(document.body.textContent).not.toContain(NONE_SENTENCE);
      expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
      cleanup();
      queryClient.clear();
    }
  });

  it("a loaded reply whose `company.companyId` is not the route id: no Unlink button", async () => {
    for (const reply of [
      companyReply(CO_OTHER, linked(PARTNER_B)),
      { ok: true, company: { id: CO, name: "Company" }, consortiumLink: linked(PARTNER_B) },
      { ok: true, consortiumLink: linked(PARTNER_B) },
    ]) {
      links[CO] = () => jsonResponse(reply);
      mount();
      await cardLinked();
      /* The link is still shown; only the action is withheld. */
      expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`${seed("card").body} ${PARTNER_B.name}`);
      expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
      cleanup();
      queryClient.clear();
    }
  });

  it("the card sits after Founder onboarding and before Historical round terms, and the page's other cards are still there", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    mount();
    await cardLinked();
    const onboarding = screen.getByTestId("admin-company-onboarding");
    const historical = screen.getByText("Historical round terms");
    expect(onboarding.compareDocumentPosition(card()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card().compareDocumentPosition(historical) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(onboarding.nextElementSibling).toBe(card());
    expect(onboarding.textContent).toContain("Founder onboarding");
    expect(screen.getByTestId("text-profile-version").textContent).toBe("v3");
    expect(screen.getAllByText(`Company ${CO}`).length).toBeGreaterThan(0);
  });
});

describe("Unlink partner · the window", () => {
  it("the window shows `extra` and `other_effects`, with the fallback text when guidance is unavailable", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    /* Guidance answers nothing usable. */
    mount();
    await openWindow();
    await waitFor(() => expect(apiRequestMock.mock.calls.some((c) => String(c[1]).startsWith("/api/guidance?"))).toBe(true));
    expect(screen.getByText(seed("dialog").title as string)).toBeTruthy();
    expect(screen.getByTestId("unlink-partner-does").textContent).toBe(seed("dialog").body);
    expect(screen.getByTestId("unlink-partner-stays").textContent).toBe(seed("stays").body);
    expect(screen.getByTestId("unlink-partner-undo").textContent).toBe(seed("undo").body);
    const extra = screen.getByTestId("unlink-partner-extra");
    const other = screen.getByTestId("unlink-partner-other-effects");
    expect(extra.textContent).toContain(seed("extra").body);
    expect(other.textContent).toContain(seed("other_effects").title);
    expect(other.textContent).toContain(seed("other_effects").body);
    /* `other_effects` is under `extra`, and both are above the buttons. */
    expect(extra.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(other.compareDocumentPosition(screen.getByTestId("unlink-partner-confirm")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("unlink-partner-confirm").textContent).toBe(seed("button").body);
    expect(screen.getByTestId("unlink-partner-cancel").textContent).toBe(seed("cancel").body);
    /* Cancelling sends nothing. */
    fireEvent.click(screen.getByTestId("unlink-partner-cancel"));
    await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
    expect(deletes()).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
  });

  it("an approved guidance record wins over the bundled text, on the card and in the window", async () => {
    guidance = {
      "admin.company.unlink_partner.card": { title: "Partner link", body: "Approved linked partner:" },
      "admin.company.unlink_partner.other_effects": { title: "Approved effects title", body: "Approved effects body." },
    };
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    mount();
    await waitFor(() => expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`Approved linked partner: ${PARTNER_B.name}`));
    await openWindow();
    expect(screen.getByTestId("unlink-partner-which").textContent).toBe(`Approved linked partner: ${PARTNER_B.name}`);
    await waitFor(() => expect(screen.getByTestId("unlink-partner-other-effects").textContent).toContain("Approved effects body."));
    expect(screen.getByTestId("unlink-partner-other-effects").textContent).toContain("Approved effects title");
  });

  it("a refresh to partner C while the window is open: it closes with \"The link has changed\", and no request is sent", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    mount();
    await openWindow();
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_C, LINKED_AT_LATER)));
    await refreshLink();
    await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("link_changed").title, description: seed("link_changed").body }]);
    expect(deletes()).toEqual([]);
    /* The card now names C. */
    await waitFor(() => expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`${seed("card").body} ${PARTNER_C.name}`));
  });

  it.each([
    ["the same partner with a new link date", () => companyReply(CO, linked(PARTNER_B, LINKED_AT_LATER))],
    ["no link", () => companyReply(CO, { status: "none" })],
  ] as [string, () => unknown][])("a refresh to %s while the window is open: it closes with \"The link has changed\", and no request is sent", async (_name, next) => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    mount();
    await openWindow();
    links[CO] = () => jsonResponse(next());
    await refreshLink();
    await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("link_changed").title, description: seed("link_changed").body }]);
    expect(deletes()).toEqual([]);
  });

  it("a refresh with the same partner and link date leaves the window as it is", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    mount();
    await openWindow();
    const reads = linkReads(CO).length;
    await refreshLink();
    await waitFor(() => expect(linkReads(CO).length).toBeGreaterThan(reads));
    expect(screen.getByTestId("unlink-partner-dialog")).toBeTruthy();
    expect(screen.getByTestId("unlink-partner-which").textContent).toBe(`${seed("card").body} ${PARTNER_B.name}`);
    expect(toast).not.toHaveBeenCalled();
    expect(deletes()).toEqual([]);
  });

  it("a move to another company page while the window is open: it closes, no toast, no request", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    links[CO_OTHER] = () => jsonResponse(companyReply(CO_OTHER, linked(PARTNER_C)));
    const page = mount();
    await openWindow();
    await page.goTo(CO_OTHER);
    await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
    /* The other company's page, with its own link. */
    await waitFor(() => expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toBe(`${seed("card").body} ${PARTNER_C.name}`));
    expect(screen.getAllByText(`Company ${CO_OTHER}`).length).toBeGreaterThan(0);
    expect(toast).not.toHaveBeenCalled();
    expect(deletes()).toEqual([]);
    /* Opening the window there freezes that page's company and partner. */
    handler = (m, url) => (m === "DELETE" ? jsonResponse(unlinkReply(CO_OTHER, PARTNER_C.id)) : undefined);
    await openWindow();
    expect(screen.getByTestId("unlink-partner-which").textContent).toBe(`${seed("card").body} ${PARTNER_C.name}`);
    await confirmWindow();
    expect(deletes().map((d) => d[1])).toEqual([unlinkUrl(CO_OTHER, PARTNER_C.id, LINKED_AT)]);
  });

  it("the request path carries the frozen company id after the page's query refreshes", async () => {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    handler = (m, url) => (m === "DELETE" && url.startsWith(`/api/admin/companies/${CO}/`) ? jsonResponse(unlinkReply(CO, PARTNER_B.id)) : undefined);
    mount();
    await openWindow();
    /* The refreshed reply is about another company and names another partner's
       spelling; the link itself (partner and date) is the same, so the window stays. */
    const reads = linkReads(CO).length;
    links[CO] = () => jsonResponse(companyReply(CO_OTHER, { status: "linked", partnerId: PARTNER_B.id, partnerName: "Renamed After Opening", linkedAt: LINKED_AT }));
    await refreshLink();
    await waitFor(() => expect(linkReads(CO).length).toBeGreaterThan(reads));
    await waitFor(() => expect(screen.getByTestId("admin-company-partner-link-linked").textContent).toContain("Renamed After Opening"));
    expect(screen.getByTestId("unlink-partner-dialog")).toBeTruthy();
    /* The window still names what it froze. */
    expect(screen.getByTestId("unlink-partner-which").textContent).toBe(`${seed("card").body} ${PARTNER_B.name}`);
    await confirmWindow();
    expect(deletes().map((d) => d[1])).toEqual([unlinkUrl(CO, PARTNER_B.id, LINKED_AT)]);
    expect(String(deletes()[0][1])).not.toContain(CO_OTHER);
    expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
  });

  it("the link's date and the partner's id are sent exactly as stored, encoded for the address", async () => {
    const odd = { id: "cp ss96/odd&id", name: "Odd Id Partners" };
    const oddDate = "2026-10-02T09:30:00.000+00:00";
    links[CO] = () => jsonResponse(companyReply(CO, linked(odd, oddDate)));
    handler = (m) => (m === "DELETE" ? jsonResponse(unlinkReply(CO, odd.id)) : undefined);
    mount();
    await openWindow();
    await confirmWindow();
    const url = String(deletes()[0][1]);
    expect(url).toBe(unlinkUrl(CO, odd.id, oddDate));
    const query = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    expect(query.get("expectedPartnerId")).toBe(odd.id);
    expect(query.get("expectedLinkedAt")).toBe(oddDate);
    expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
  });
});

describe("Unlink partner · outcomes", () => {
  async function openOn(reply: () => unknown) {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    handler = (m, url) => (m === "DELETE" && url.startsWith(`/api/admin/companies/${CO}/consortium-partner`) ? jsonResponse(reply()) : undefined);
    mount();
    await openWindow();
  }
  async function openOnError(err: unknown) {
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    handler = (m, url) => {
      if (m === "DELETE" && url.startsWith(`/api/admin/companies/${CO}/consortium-partner`)) throw err;
      return undefined;
    };
    mount();
    await openWindow();
  }

  it("done lines for `clear` and for `unconfirmed`", async () => {
    const cases: [string, string, string, string][] = [
      ["clear", "clear", "founder_clear", "attribution_clear"],
      ["unconfirmed", "unconfirmed", "founder_unconfirmed", "attribution_unconfirmed"],
      ["clear", "unconfirmed", "founder_clear", "attribution_unconfirmed"],
      ["unconfirmed", "clear", "founder_unconfirmed", "attribution_clear"],
    ];
    for (const [founderList, attribution, founderKey, attributionKey] of cases) {
      toast.mockReset();
      await openOn(() => unlinkReply(CO, PARTNER_B.id, founderList, attribution));
      await confirmWindow();
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
      expect(toast.mock.calls[0][0].variant).toBeUndefined();
      const text = doneLines().join("\n");
      expect(text).toContain(seed("done").body);
      expect(text).toContain(seed(founderKey).body);
      expect(text).toContain(seed(attributionKey).body);
      for (const absent of ["founder_clear", "founder_unconfirmed", "attribution_clear", "attribution_unconfirmed"].filter((k) => k !== founderKey && k !== attributionKey)) {
        expect(text).not.toContain(seed(absent).body);
      }
      await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
      cleanup();
      queryClient.clear();
    }
  });

  it("a label the reply does not carry, or carries with another value, reads as unconfirmed", async () => {
    await openOn(() => ({ ok: true, company: { companyId: CO }, linkEnded: true, partnerId: PARTNER_B.id, attribution: "done" }));
    await confirmWindow();
    expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
    const text = doneLines().join("\n");
    expect(text).toContain(seed("founder_unconfirmed").body);
    expect(text).toContain(seed("attribution_unconfirmed").body);
    expect(text).not.toContain(seed("founder_clear").body);
    expect(text).not.toContain(seed("attribution_clear").body);
  });

  it("the real reply shape, with `company.companyId` and no `company.id`: done, and the link is read again", async () => {
    await openOn(() => unlinkReply(CO, PARTNER_B.id));
    const reads = linkReads(CO).length;
    links[CO] = () => jsonResponse(companyReply(CO, { status: "none" }));
    await confirmWindow();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
    await waitFor(() => expect(linkReads(CO).length).toBeGreaterThan(reads));
    /* The card now reads what is stored, and nothing else is announced. */
    expect((await screen.findByTestId("admin-company-partner-link-none")).textContent).toBe(NONE_SENTENCE);
    expect(screen.queryByTestId("admin-company-unlink-partner")).toBeNull();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a `company.companyId` that differs", () => unlinkReply(CO_OTHER, PARTNER_B.id)],
    ["`company.id` in place of `company.companyId`", () => ({ ok: true, company: { id: CO }, linkEnded: true, partnerId: PARTNER_B.id, founderList: "clear", attribution: "clear" })],
    ["another partner's id", () => unlinkReply(CO, PARTNER_A.id)],
    ["no `linkEnded`", () => ({ ok: true, company: { companyId: CO }, partnerId: PARTNER_B.id })],
    ["the older reply, `{ ok: true, company }` only", () => ({ ok: true, company: { companyId: CO } })],
    ["nothing", () => null],
  ] as [string, () => unknown][])("a reply with %s: \"couldn't confirm\"", async (_name, reply) => {
    await openOn(reply);
    const reads = linkReads(CO).length;
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("unconfirmed").title, description: seed("unconfirmed").body }]);
    /* The link is read again on this outcome too. */
    await waitFor(() => expect(linkReads(CO).length).toBeGreaterThan(reads));
  });

  it("both 404 codes, each with its own sentence", async () => {
    await openOnError(apiError(404, "CONSORTIUM_LINK_NOT_FOUND"));
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("not_linked").title, description: seed("not_linked").body }]);
    expect(seed("not_linked").title).toBe("Link already ended");
    cleanup();
    queryClient.clear();
    toast.mockReset();

    await openOnError(apiError(404, "COMPANY_NOT_FOUND"));
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("unavailable").title, description: seed("unavailable").body }]);
    expect(seed("unavailable").body).toBe("This company isn't available here.");
  });

  it("the server found another link than the one shown: \"The link has changed\"", async () => {
    await openOnError(apiError(409, "CONSORTIUM_LINK_CHANGED"));
    const reads = linkReads(CO).length;
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("link_changed").title, description: seed("link_changed").body }]);
    await waitFor(() => expect(linkReads(CO).length).toBeGreaterThan(reads));
  });

  it("the write was not stored: \"Not saved\", the window stays open, and a second press sends the same request", async () => {
    let fail = true;
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    handler = (m) => {
      if (m !== "DELETE") return undefined;
      if (fail) throw apiError(503, "WRITE_NOT_DURABLE");
      return jsonResponse(unlinkReply(CO, PARTNER_B.id));
    };
    mount();
    await openWindow();
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([{ variant: "destructive", title: seed("not_saved").title, description: seed("not_saved").body }]);
    expect(screen.getByTestId("unlink-partner-dialog")).toBeTruthy();
    fail = false;
    await waitFor(() => expect((screen.getByTestId("unlink-partner-confirm") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("unlink-partner-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    expect(toast.mock.calls[1][0].title).toBe(seed("done").title);
    expect(deletes().map((d) => d[1])).toEqual([unlinkUrl(CO, PARTNER_B.id, LINKED_AT), unlinkUrl(CO, PARTNER_B.id, LINKED_AT)]);
  });

  it("a reply that never arrived, or an error the page does not know: \"couldn't confirm\"", async () => {
    for (const err of [new TypeError("Failed to fetch"), apiError(500, "INTERNAL"), apiError(404, "NOT_FOUND"), apiError(503, "SERVICE_UNAVAILABLE")]) {
      toast.mockReset();
      await openOnError(err);
      await confirmWindow();
      expect(toast.mock.calls.map((c) => c[0])).toEqual([{ title: seed("unconfirmed").title, description: seed("unconfirmed").body }]);
      cleanup();
      queryClient.clear();
    }
  });

  it("a request refused before any write: \"Not done\", and the window stays open", async () => {
    for (const err of [apiError(400, "EXPECTED_LINK_REQUIRED"), apiError(403, "ADMIN_REQUIRED")]) {
      toast.mockReset();
      await openOnError(err);
      await confirmWindow();
      expect(toast.mock.calls.map((c) => c[0])).toEqual([{ variant: "destructive", title: seed("refused").title, description: seed("refused").body }]);
      expect(screen.getByTestId("unlink-partner-dialog")).toBeTruthy();
      cleanup();
      queryClient.clear();
    }
  });

  it("a refresh while the request is running: the window waits for the reply", async () => {
    let answer: (r: Response) => void = () => {};
    links[CO] = () => jsonResponse(companyReply(CO, linked(PARTNER_B)));
    handler = (m) => (m === "DELETE" ? new Promise<Response>((resolve) => { answer = resolve; }) : undefined);
    mount();
    await openWindow();
    fireEvent.click(screen.getByTestId("unlink-partner-confirm"));
    await waitFor(() => expect(deletes().length).toBe(1));
    /* The link is read again while the request is out, and now shows none. */
    links[CO] = () => jsonResponse(companyReply(CO, { status: "none" }));
    await refreshLink();
    await screen.findByTestId("admin-company-partner-link-none");
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByTestId("unlink-partner-dialog")).toBeTruthy();
    await act(async () => { answer(jsonResponse(unlinkReply(CO, PARTNER_B.id))); });
    await waitFor(() => expect(toast).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
    /* One message: the reply's own. */
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0].title).toBe(seed("done").title);
    expect(deletes().length).toBe(1);
  });
});
