/**
 * Release 26.98.0 · the Transfers tab of a wound-down vehicle.
 *
 * On a wound-down vehicle one sentence stands where the button "Record transfer" stands on any other vehicle, and
 * every seat that opens the tab sees it. On a vehicle that is not wound down the tab is what it was: the button for
 * a seat that may write, nothing for a read-only seat. The lesson and the list of transfers are always shown.
 *
 * The real `SpvDetailTabs` is rendered and the real tab is opened. Only the transport is replaced.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvDetailTabs, type SpvDetail } from "../SpvDetailTabs";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

const SPV = "spv_98000000000000a3";
/* The sentence as the release stores it. The tab falls back to it while no approved record is read. */
const T3 = PARTNER_WAVE_H_SEED["partner.workspace.vehicle.transfer.wound_down"].body;

function vehicle(status: string, archivedAt: string | null): SpvDetail {
  return {
    spv: {
      status, archivedAt, jurisdiction: "delaware", lpVisibility: "own_only", closeDate: null,
      targetRaiseMinor: 100_000_00, terms: { vintage: 2026 }, revisionHash: null, updatedAt: null,
    },
    mandate: { mode: "deal_specific", sector: ["Fintech"], geography: ["United States"], stage: ["seed"] },
    fees: [],
    subscriptions: [],
    register: [],
    deployments: [], distributions: [], documents: [],
    transfers: [{ id: "tr_98_one", fromInvestorId: "u_r98_from", toInvestorId: "u_r98_to", status: "recorded" }],
    capitalAccounts: [],
    closeSummary: { confirmedCount: 0, confirmedMinor: 0, targetMinor: 100_000_00, underTarget: true, shortfallMinor: 100_000_00, suggestedTargetMinor: 0, note: "" },
  } as unknown as SpvDetail;
}

const WOUND_DOWN = () => vehicle("wound_down", "2026-06-30T00:00:00.000Z");
/* A row of older data: the wind-down date is there and the status is another one. */
const DATE_ONLY = () => vehicle("closed", "2026-06-30T00:00:00.000Z");
const OPEN = () => vehicle("open", null);

function mount(detail: SpvDetail, canWrite: boolean) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={qc}>
      <SpvDetailTabs spvId={SPV} detail={detail} currency="USD" canWrite={canWrite} onChanged={vi.fn()} />
    </QueryClientProvider>,
  );
  /* An inactive tab's panel is not mounted, so the tab is really opened. */
  const trigger = utils.container.querySelector<HTMLElement>('[data-testid="spv-tab-transfers"]')!;
  fireEvent.mouseDown(trigger);
  fireEvent.click(trigger);
  return utils;
}

const sentence = () => screen.queryByTestId("spv-transfer-wound-down");
const button = () => screen.queryByTestId("spv-transfer-add-open");
const form = () => screen.queryByTestId("spv-transfer-add");

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async () => jsonResponse({}));
});
afterEach(() => cleanup());

describe("the Transfers tab of a wound-down vehicle", () => {
  it("1. a seat that may write: the sentence is shown and the button \"Record transfer\" is absent", () => {
    mount(WOUND_DOWN(), true);
    expect(T3).toBe("This vehicle is wound down, so a transfer between investors can no longer be recorded.");
    expect(sentence()?.textContent).toBe(T3);
    expect(button()).toBeNull();
    expect(form()).toBeNull();
  });

  it("2. a read-only seat: the sentence is shown", () => {
    mount(WOUND_DOWN(), false);
    expect(sentence()?.textContent).toBe(T3);
    expect(button()).toBeNull();
  });

  it("3. a vehicle with the wind-down date and another status: as on a wound-down vehicle", () => {
    mount(DATE_ONLY(), true);
    expect(sentence()?.textContent).toBe(T3);
    expect(button()).toBeNull();
    expect(form()).toBeNull();
  });
});

describe("the Transfers tab of a vehicle that is not wound down", () => {
  it("4. a seat that may write: the button is shown and opens the form; the sentence is absent", () => {
    mount(OPEN(), true);
    expect(sentence()).toBeNull();
    expect(button()?.textContent).toBe("Record transfer");
    fireEvent.click(button()!);
    expect(screen.getByTestId("spv-transfer-add-panel").textContent).toContain("Record secondary transfer");
  });

  it("5. a read-only seat: neither the button nor the sentence, as before", () => {
    mount(OPEN(), false);
    expect(sentence()).toBeNull();
    expect(button()).toBeNull();
    expect(form()).toBeNull();
  });
});

describe("what the tab always shows", () => {
  it("6. the lesson and the list of transfers are shown in all five cases", () => {
    for (const [detail, canWrite] of [
      [WOUND_DOWN(), true], [WOUND_DOWN(), false], [DATE_ONLY(), true], [OPEN(), true], [OPEN(), false],
    ] as Array<[SpvDetail, boolean]>) {
      mount(detail, canWrite);
      /* The lesson's block is there; its words are read from the server and are not this test's subject. */
      expect(screen.getByTestId("spv-edu-transfers")).toBeTruthy();
      const list = screen.getByTestId("spv-detail-transfers");
      expect(list.children).toHaveLength(1);
      expect(list.textContent).toContain("→");
      expect(list.textContent).not.toContain("no transfers");
      cleanup();
    }
  });

  it("7. at 1280 and at 360 pixels the sentence is in the document, with no fixed width and no rule against wrapping", () => {
    const widthBefore = window.innerWidth;
    try {
      for (const width of [1280, 360]) {
        act(() => {
          Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
          window.dispatchEvent(new Event("resize"));
        });
        mount(WOUND_DOWN(), true);
        const el = sentence()!;
        expect(document.body.contains(el)).toBe(true);
        expect(el.textContent).toBe(T3);
        const classes = Array.from(el.classList);
        expect(classes).not.toContain("whitespace-nowrap");
        expect(classes.filter((c) => /^(?:w|min-w|max-w)-/.test(c))).toEqual([]);
        expect(el.getAttribute("style")).toBeNull();
        cleanup();
      }
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: widthBefore });
    }
  });
});
