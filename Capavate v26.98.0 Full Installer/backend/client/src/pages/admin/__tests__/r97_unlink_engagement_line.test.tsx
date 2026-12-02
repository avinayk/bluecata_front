/**
 * Release 26.97.0 · the result of "Unlink partner" on the administrator's company page says, in a third line, whether
 * the partner's Managed Founders engagement with the company has ended.
 *
 * The unlink reply carries `engagement`, "clear" or "unconfirmed". The result shows the founder line, the sourcing
 * line and then the engagement line. A reply without the field, or with any other value, shows the unconfirmed line.
 *
 * The real company page and the real confirmation window are drawn at the page's own route, in the application's own
 * query client. Only the transport and the toast are stubbed; nothing is asked of a live server. Expected words are
 * read from the bundled seeds of the records, not typed here.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import AdminCompanyDetail from "@/pages/admin/CompanyDetail";
import { queryClient } from "@/lib/queryClient";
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

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const P = "admin.company.unlink_partner.";
const CLEAR_KEY = `${P}engagement_clear`;
const UNCONFIRMED_KEY = `${P}engagement_unconfirmed`;
/** The two new lines are rows of this release; the older lines of the result are rows of the earlier one. */
const ENGAGEMENT_CLEAR = ADMIN_WAVE_G_SEED[CLEAR_KEY].body;
const ENGAGEMENT_UNCONFIRMED = ADMIN_WAVE_G_SEED[UNCONFIRMED_KEY].body;
const older = (key: string) => ADMIN_WAVE_E_SEED[`${P}${key}`];

const CO = "co_97e4a5b6c7d8";
const PARTNER = { id: "ac_consortium_partner_r97fixture02", name: "R97 Fixture Capital" };
const LINKED_AT = "2026-10-02T09:30:00.000Z";

function unlinkReply(extra: Record<string, unknown>, founderList = "clear", attribution = "clear") {
  return { ok: true, company: { companyId: CO, companyName: "R97 Linked Company", consortiumPartnerId: null }, linkEnded: true, partnerId: PARTNER.id, founderList, attribution, ...extra };
}

let reply: () => unknown = () => unlinkReply({});
let guidance: Record<string, { title: string | null; body: string }> | null = null;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "DELETE" && url.startsWith(`/api/admin/companies/${CO}/consortium-partner`)) return jsonResponse(reply());
    if (method === "GET" && url === "/api/admin/companies/full") {
      return jsonResponse({ rows: [{ id: CO, name: "R97 Linked Company", region: "CA", sector: "Fintech", stage: "seed", hq: null }] });
    }
    const m = /^\/api\/admin\/companies\/([^/?]+)(\/[a-z-]+)?$/.exec(url);
    if (method === "GET" && m && m[2] === "/profile") return jsonResponse({ ok: true, profile: { companyId: m[1], version: 3, updatedAt: "2026-11-01T00:00:00.000Z", updatedBy: null } });
    if (method === "GET" && m && m[2] === "/onboarding") return jsonResponse({ state: "registered", reason: "A founder is registered.", ownerInvitation: null, registeredFounders: [] });
    if (method === "GET" && m && m[2] === undefined) {
      return jsonResponse({
        company: { companyId: m[1], companyName: "R97 Linked Company", consortiumPartnerId: PARTNER.id, consortiumPartner: { id: PARTNER.id, displayName: PARTNER.name } },
        consortiumLink: { status: "linked", partnerId: PARTNER.id, partnerName: PARTNER.name, linkedAt: LINKED_AT },
        testData: { marked: false },
      });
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

const guidanceKeysAsked = () =>
  apiRequestMock.mock.calls
    .filter((c) => String(c[1]).startsWith("/api/guidance?"))
    .flatMap((c) => (new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)).get("keys") ?? "").split(","));

/** Draws the page, opens the window, confirms, and gives the lines of the one result message, in order:
 *  the result's own sentence, then each added line. */
async function unlinkAndReadLines(): Promise<string[]> {
  toast.mockReset();
  const loc = memoryLocation({ path: `/admin/companies/${CO}` });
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
  fireEvent.click(await screen.findByTestId("admin-company-unlink-partner"));
  await screen.findByTestId("unlink-partner-dialog");
  /* The card's lines have been asked for before the press, so a served record is in place. */
  await waitFor(() => expect(guidanceKeysAsked()).toContain(CLEAR_KEY));
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  fireEvent.click(screen.getByTestId("unlink-partner-confirm"));
  await waitFor(() => expect(toast).toHaveBeenCalled());
  expect(toast).toHaveBeenCalledTimes(1);
  expect(toast.mock.calls[0][0].title).toBe(older("done").title);
  expect(toast.mock.calls[0][0].variant).toBeUndefined();
  const { container, unmount } = render(<>{toast.mock.calls[0][0].description}</>);
  const lines = Array.from(container.querySelectorAll("p")).map((p) => p.textContent ?? "");
  unmount();
  await waitFor(() => expect(screen.queryByTestId("unlink-partner-dialog")).toBeNull());
  cleanup();
  queryClient.clear();
  return lines;
}

beforeEach(() => {
  reply = () => unlinkReply({});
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

describe("r97 · Unlink partner: the third line of the result, about the Managed Founders engagement", () => {
  it("a reply with engagement clear shows the line that the engagement has ended, after the founder line and the sourcing line", async () => {
    reply = () => unlinkReply({ engagement: "clear" });
    const lines = await unlinkAndReadLines();
    expect(lines).toEqual([older("done").body, older("founder_clear").body, older("attribution_clear").body, ENGAGEMENT_CLEAR]);
    expect(lines).not.toContain(ENGAGEMENT_UNCONFIRMED);
    /* The two lines are different sentences, and each is a full one. */
    expect(ENGAGEMENT_CLEAR).not.toBe(ENGAGEMENT_UNCONFIRMED);
    expect(ENGAGEMENT_CLEAR.length).toBeGreaterThan(20);
    expect(ENGAGEMENT_UNCONFIRMED.length).toBeGreaterThan(20);
  });

  it("a reply with engagement unconfirmed shows the line that the end could not be confirmed", async () => {
    reply = () => unlinkReply({ engagement: "unconfirmed" });
    const lines = await unlinkAndReadLines();
    expect(lines).toEqual([older("done").body, older("founder_clear").body, older("attribution_clear").body, ENGAGEMENT_UNCONFIRMED]);
    expect(lines).not.toContain(ENGAGEMENT_CLEAR);
  });

  it("a reply with no engagement field, or with any other value in it, also shows the unconfirmed line", async () => {
    for (const extra of [{}, { engagement: null }, { engagement: "done" }, { engagement: true }, { engagement: "CLEAR" }]) {
      reply = () => unlinkReply(extra);
      const lines = await unlinkAndReadLines();
      expect(lines, JSON.stringify(extra)).toEqual([older("done").body, older("founder_clear").body, older("attribution_clear").body, ENGAGEMENT_UNCONFIRMED]);
    }
  });

  it("with no approved record served each line shows its bundled words; an approved record with different words replaces them", async () => {
    /* Nothing served: the bundled words of this release, asked for with the card's other lines, for the administrator. */
    reply = () => unlinkReply({ engagement: "clear" });
    expect((await unlinkAndReadLines())[3]).toBe(ADMIN_WAVE_G_SEED[CLEAR_KEY].body);
    expect(guidanceKeysAsked()).toContain(CLEAR_KEY);
    expect(guidanceKeysAsked()).toContain(UNCONFIRMED_KEY);
    const asked = apiRequestMock.mock.calls
      .map((c) => String(c[1]))
      .filter((u) => u.startsWith("/api/guidance?"))
      .map((u) => new URLSearchParams(u.slice(u.indexOf("?") + 1)))
      .filter((q) => (q.get("keys") ?? "").split(",").includes(CLEAR_KEY));
    expect(asked.length).toBeGreaterThan(0);
    for (const q of asked) expect(q.get("audience")).toBe("admin");
    reply = () => unlinkReply({ engagement: "unconfirmed" });
    expect((await unlinkAndReadLines())[3]).toBe(ADMIN_WAVE_G_SEED[UNCONFIRMED_KEY].body);

    /* Records served for the two lines only. */
    guidance = {
      [CLEAR_KEY]: { title: "Record title, ended", body: "Record body: the engagement has ended, in other words." },
      [UNCONFIRMED_KEY]: { title: "Record title, not confirmed", body: "Record body: the end is not confirmed, in other words." },
    };
    reply = () => unlinkReply({ engagement: "clear" });
    expect(await unlinkAndReadLines()).toEqual([
      older("done").body, older("founder_clear").body, older("attribution_clear").body,
      "Record body: the engagement has ended, in other words.",
    ]);
    reply = () => unlinkReply({ engagement: "unconfirmed" });
    expect(await unlinkAndReadLines()).toEqual([
      older("done").body, older("founder_clear").body, older("attribution_clear").body,
      "Record body: the end is not confirmed, in other words.",
    ]);
    reply = () => unlinkReply({});
    expect((await unlinkAndReadLines())[3]).toBe("Record body: the end is not confirmed, in other words.");
  });

  it("the founder line and the sourcing line are what they were, whatever the engagement line says", async () => {
    const firstTwo: [string, string, string, string][] = [
      ["clear", "clear", "founder_clear", "attribution_clear"],
      ["unconfirmed", "unconfirmed", "founder_unconfirmed", "attribution_unconfirmed"],
      ["clear", "unconfirmed", "founder_clear", "attribution_unconfirmed"],
      ["unconfirmed", "clear", "founder_unconfirmed", "attribution_clear"],
    ];
    const third: [Record<string, unknown>, string][] = [
      [{ engagement: "clear" }, ENGAGEMENT_CLEAR],
      [{ engagement: "unconfirmed" }, ENGAGEMENT_UNCONFIRMED],
      [{}, ENGAGEMENT_UNCONFIRMED],
    ];
    for (const [founderList, attribution, founderKey, attributionKey] of firstTwo) {
      for (const [extra, engagementLine] of third) {
        reply = () => unlinkReply(extra, founderList, attribution);
        const lines = await unlinkAndReadLines();
        const label = `${founderList}/${attribution}/${JSON.stringify(extra)}`;
        expect(lines.length, label).toBe(4);
        expect(lines[0], label).toBe(older("done").body);
        expect(lines[1], label).toBe(older(founderKey).body);
        expect(lines[2], label).toBe(older(attributionKey).body);
        expect(lines[3], label).toBe(engagementLine);
      }
    }
  });
});
