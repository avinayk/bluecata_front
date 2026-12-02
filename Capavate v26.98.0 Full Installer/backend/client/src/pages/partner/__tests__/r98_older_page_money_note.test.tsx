/**
 * Release 26.98.0 · the note shown where money is recorded on a wound-down vehicle, on the older vehicle page.
 *
 * The older vehicle page records a capital call, a distribution and a commitment in three blocks. On a wound-down
 * vehicle each block shows the note directly after its heading, outside the money confirmation statement. On an
 * open or a closed vehicle no note is drawn, and the notice a closed vehicle shows today is unchanged. A seat that
 * does not see a block does not see the note of that block.
 *
 * The real page is rendered. Only the network and the page frame are replaced. The note itself, the tabbed
 * vehicle page and the managed distribution form are held by
 * `client/src/components/partner/__tests__/r98_wound_down_money_note.test.tsx`.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerSpvDetail from "../PartnerSpvDetail";
import { TooltipProvider } from "@/components/ui/tooltip";
import { spvClosedToNewCapitalNotice } from "@shared/spvClosedToNewCapital";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const SPV_ID = "spv_98000000000000b5";
const SPV_NAME = "Harbour Co-Investment Vehicle";
const KEY = "partner.workspace.vehicle.wound_down.money_note";
const TITLE = PARTNER_WAVE_H_SEED[KEY].title;
const BODY = PARTNER_WAVE_H_SEED[KEY].body;

const fixture = vi.hoisted(() => ({
  status: "wound_down" as string,
  archivedAt: "2026-06-30T00:00:00.000Z" as string | null,
  subRole: "managing_partner" as string,
  guidanceUrls: [] as string[],
}));

function response(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: { get: () => "application/json" },
    text: async () => text,
    json: async () => JSON.parse(text),
    clone: () => response(status, body),
  } as unknown as Response;
}

function installFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown) => {
      const u = String(url);
      /* No approved record is served, so the note shows the wording the release stores. */
      if (u.includes("/api/guidance")) {
        fixture.guidanceUrls.push(u);
        const keys = (new URL(u, "http://fixture").searchParams.get("keys") ?? "").split(",").filter(Boolean);
        return response(200, { ok: true, records: {}, missing: keys });
      }
      if (u.includes("lp-roster")) return response(200, { spvId: SPV_ID, lpVisibility: "gp_only", subscribers: [], invites: [] });
      if (u.includes("capital-calls")) return response(200, { capitalCalls: [] });
      if (u.includes("distributions")) return response(200, { distributions: [] });
      return response(200, {
        spv: {
          id: SPV_ID,
          name: SPV_NAME,
          jurisdiction: "delaware",
          spvType: "spv",
          targetRaiseMinor: null,
          capMinor: null,
          currency: "USD",
          status: fixture.status,
          archivedAt: fixture.archivedAt,
          revisionHash: "c".repeat(64),
          createdAt: "2026-01-15T00:00:00.000Z",
          terms: null,
        },
        positions: [],
      });
    }),
  );
}

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div>{title}</div>,
}));
vi.mock("wouter", () => ({
  useRoute: () => [true, { id: SPV_ID }],
  Link: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "p_r98",
      tier: "builder",
      subRole: fixture.subRole,
      identity: { userId: "u_r98", email: "partner@example.com", name: "R98 Partner" },
    },
  }),
}));
vi.mock("@/lib/sseClient", () => ({ useSse: () => {}, sseSubscribe: () => () => {} }));

async function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <PartnerSpvDetail />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  /* Every seat sees the roster block, so its presence says the vehicle has loaded. */
  await screen.findByTestId("partner-spv-lp-roster");
  return view;
}

const NOTE_IDS = {
  capitalCall: "partner-spv-wound-down-money-note-capital-call",
  distribution: "partner-spv-wound-down-money-note-distribution",
  commit: "partner-spv-wound-down-money-note-commit",
} as const;
const notesOnPage = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-testid*="wound-down-money-note"]')).map((n) => n.getAttribute("data-testid"));
const moneyNoteRequests = () => fixture.guidanceUrls.filter((u) => decodeURIComponent(u).includes("vehicle.wound_down.money_note"));
const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

beforeEach(() => {
  fixture.status = "wound_down";
  fixture.archivedAt = "2026-06-30T00:00:00.000Z";
  fixture.subRole = "managing_partner";
  fixture.guidanceUrls.length = 0;
  installFetch();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the older vehicle page", () => {
  it("1. wound-down vehicle, managing partner: three notes, one in each block, each after its heading and outside the confirmation statement", async () => {
    await mount();
    expect(notesOnPage()).toEqual([NOTE_IDS.capitalCall, NOTE_IDS.distribution, NOTE_IDS.commit]);

    const blocks: Array<{ note: string; block: string; heading: string; statement: string }> = [
      { note: NOTE_IDS.capitalCall, block: "partner-spv-capital-call-form", heading: "Record Capital Call", statement: "w211-panel-capital-call" },
      { note: NOTE_IDS.distribution, block: "partner-spv-distribution-form", heading: "Record Distribution", statement: "w211-panel-distribution" },
      { note: NOTE_IDS.commit, block: "partner-spv-lp-commit-form", heading: "Commit an LP to the cap table", statement: "w211-panel-lp-commit" },
    ];
    for (const b of blocks) {
      const block = screen.getByTestId(b.block);
      const note = screen.getByTestId(b.note);
      /* The heading is the block's first element and the note is the element directly after it. */
      expect(block.firstElementChild?.textContent).toBe(b.heading);
      expect(block.firstElementChild?.nextElementSibling).toBe(note);
      expect(note.getAttribute("role")).toBe("note");
      expect(note.children[0].textContent).toBe(TITLE);
      expect(note.children[1].textContent).toBe(BODY);
      const statement = screen.getByTestId(b.statement);
      expect(block.contains(statement)).toBe(true);
      expect(statement.contains(note)).toBe(false);
      expect(statement.textContent).not.toContain(BODY);
      expect(isBefore(note, statement)).toBe(true);
    }
    /* The distribution block's own note of today stands directly after the new one. */
    expect(screen.getByTestId(NOTE_IDS.distribution).nextElementSibling).toBe(screen.getByTestId("partner-spv-distribution-disabled-note"));
  });

  it("2. open vehicle: no note, the three blocks as before, and the text is not asked for", async () => {
    fixture.status = "open";
    fixture.archivedAt = null;
    await mount();
    expect(notesOnPage()).toEqual([]);
    expect(document.body.textContent).not.toContain(TITLE);
    expect(screen.getByTestId("partner-spv-capital-call-form").children[0].textContent).toBe("Record Capital Call");
    expect(screen.getByTestId("partner-spv-distribution-form").children[0].textContent).toBe("Record Distribution");
    expect(screen.getByTestId("partner-spv-distribution-form").children[1]).toBe(screen.getByTestId("partner-spv-distribution-disabled-note"));
    expect(screen.getByTestId("partner-spv-lp-commit-form").children[0].textContent).toBe("Commit an LP to the cap table");
    expect(screen.getByTestId("partner-spv-lp-commit-closed-notice").textContent).toBe("");
    expect(moneyNoteRequests()).toEqual([]);
  });

  it("3. closed vehicle: no note, and the closed notice of today is unchanged", async () => {
    fixture.status = "closed";
    fixture.archivedAt = null;
    await mount();
    expect(notesOnPage()).toEqual([]);
    expect(document.body.textContent).not.toContain(TITLE);
    const notice = screen.getByTestId("partner-spv-lp-commit-closed-notice");
    expect(notice.textContent).toBe(spvClosedToNewCapitalNotice(SPV_NAME));
    expect(notice.className).toBe("text-xs text-rose-700");
    /* With no note, the closed notice is still the element directly after the heading. */
    expect(screen.getByTestId("partner-spv-lp-commit-form").children[1]).toBe(notice);
    expect(moneyNoteRequests()).toEqual([]);
  });

  it("4. a seat that does not see a block does not see its note", async () => {
    /* An associate sees the commitment block only. */
    fixture.subRole = "associate";
    await mount();
    expect(screen.queryByTestId("partner-spv-capital-call-form")).toBeNull();
    expect(screen.queryByTestId("partner-spv-distribution-form")).toBeNull();
    expect(screen.getByTestId("partner-spv-lp-commit-form")).toBeTruthy();
    expect(notesOnPage()).toEqual([NOTE_IDS.commit]);
    cleanup();

    /* A seat that sees none of the three blocks sees no note, and the text is not asked for. */
    fixture.subRole = "analyst";
    fixture.guidanceUrls.length = 0;
    await mount();
    expect(screen.queryByTestId("partner-spv-capital-call-form")).toBeNull();
    expect(screen.queryByTestId("partner-spv-distribution-form")).toBeNull();
    expect(screen.queryByTestId("partner-spv-lp-commit-form")).toBeNull();
    expect(notesOnPage()).toEqual([]);
    expect(document.body.textContent).not.toContain(TITLE);
    expect(moneyNoteRequests()).toEqual([]);
  });
});
