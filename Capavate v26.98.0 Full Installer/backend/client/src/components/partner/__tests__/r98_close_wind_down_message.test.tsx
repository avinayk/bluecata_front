/**
 * Release 26.98.0 · the message after "Close to new LPs" and after the one-step wind-down.
 *
 * When the answer of the server says that the vehicle's waiting Collective listing request was withdrawn in the same
 * step, the message carries one more sentence and stays for ten seconds. When the answer does not say so, the
 * message is exactly the one shown before this release. The messages of a refused close and of a wind-down that
 * was not stored are unchanged.
 *
 * The real `SpvDetailTabs` is rendered and the real tab is opened. Only the transport and the message function are
 * replaced, so each case reads the object the panel hands to the message function.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvDetailTabs, type SpvDetail } from "../SpvDetailTabs";
import { ApiError } from "@/lib/queryClient";
import { describeFailure } from "@/lib/failureMessage";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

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

const SPV = "spv_98000000000000a2";
const CLOSE_URL = `/api/partner/me/spv/${SPV}/close`;
const WIND_DOWN_URL = `/api/partner/me/spv/${SPV}/wind-down`;

/* The wording as the release stores it. The panel falls back to these lines while no approved record is read. */
const T1 = PARTNER_WAVE_H_SEED["partner.workspace.vehicle.listing.withdrawn_on_close"].body;
const T2 = PARTNER_WAVE_H_SEED["partner.workspace.vehicle.listing.withdrawn_on_wind_down"].body;
const DONE = PARTNER_WAVE_E_SEED["partner.workspace.wind_down.done"];
const NOT_SAVED = PARTNER_WAVE_E_SEED["partner.workspace.remove.not_saved"];

function openVehicle(): SpvDetail {
  return {
    spv: {
      status: "open", jurisdiction: "delaware", lpVisibility: "own_only", closeDate: null,
      targetRaiseMinor: 100_000_00, terms: { vintage: 2026 }, revisionHash: null, updatedAt: null,
    },
    mandate: { mode: "deal_specific", sector: ["Fintech"], geography: ["United States"], stage: ["seed"] },
    fees: [],
    subscriptions: [],
    register: [],
    deployments: [], distributions: [], documents: [], transfers: [], capitalAccounts: [],
    closeSummary: { confirmedCount: 0, confirmedMinor: 0, targetMinor: 100_000_00, underTarget: true, shortfallMinor: 100_000_00, suggestedTargetMinor: 0, note: "" },
  } as unknown as SpvDetail;
}

type Answer = (method: string, url: string) => Response | undefined;
let answer: Answer = () => undefined;

function mount(tab: "close" | "winddown") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onChanged = vi.fn();
  const utils = render(
    <QueryClientProvider client={qc}>
      <SpvDetailTabs spvId={SPV} detail={openVehicle()} currency="USD" canWrite onChanged={onChanged} />
    </QueryClientProvider>,
  );
  /* An inactive tab's panel is not mounted, so the tab is really opened. */
  const trigger = utils.container.querySelector<HTMLElement>(`[data-testid="spv-tab-${tab}"]`)!;
  fireEvent.mouseDown(trigger);
  fireEvent.click(trigger);
  return { ...utils, onChanged };
}

const posts = (url: string) => apiRequestMock.mock.calls.filter((c) => c[0] === "POST" && c[1] === url);

function close() {
  fireEvent.click(screen.getByTestId("spv-close-submit"));
}
function windDown() {
  fireEvent.click(screen.getByTestId("spv-winddown-open"));
  fireEvent.change(screen.getByTestId("spv-winddown-confirm"), { target: { value: "WIND DOWN" } });
  fireEvent.click(screen.getByTestId("spv-winddown-submit"));
}

beforeEach(() => {
  answer = () => undefined;
  toast.mockReset();
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string) => answer(method, url) ?? jsonResponse({}));
});
afterEach(() => cleanup());

describe("the message after Close to new LPs", () => {
  it("1. the answer says a listing request was withdrawn: the title of today, the sentence about the request, shown for ten seconds", async () => {
    answer = (m, url) => (m === "POST" && url === CLOSE_URL ? jsonResponse({ spv: { id: SPV, status: "closed" }, summary: {}, listingRequestWithdrawn: true }) : undefined);
    const view = mount("close");
    close();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: "Closed to new LPs", description: T1, duration: 10000 });
    /* The sentence is the stored wording of the release, word for word. */
    expect(T1).toBe(
      "Your request to list this vehicle on the Collective was withdrawn, because a vehicle that is closed to new investors cannot be listed. If the vehicle is reopened to new investors, you can send a new request.",
    );
    expect(posts(CLOSE_URL).length).toBe(1);
    expect(view.onChanged).toHaveBeenCalledTimes(1);
  });

  it("2. the answer does not say so: the title only, exactly as before", async () => {
    for (const body of [
      { spv: { id: SPV, status: "closed" }, summary: {} },
      { spv: { id: SPV, status: "closed" }, summary: {}, listingRequestWithdrawn: false },
    ]) {
      toast.mockReset();
      answer = (m, url) => (m === "POST" && url === CLOSE_URL ? jsonResponse(body) : undefined);
      const view = mount("close");
      close();
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: "Closed to new LPs" });
      expect(view.onChanged).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it("6. a refused close: the message \"Could not close\" of today, and nothing about a listing request", async () => {
    const refused = new ApiError(409, "SPV_CLOSE_SOURCE_INVALID", "SPV_CLOSE_SOURCE_INVALID", { error: "SPV_CLOSE_SOURCE_INVALID" });
    apiRequestMock.mockImplementation(async (method: string, url: string) => {
      if (method === "POST" && url === CLOSE_URL) throw refused;
      return jsonResponse({});
    });
    const view = mount("close");
    close();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: "Could not close", description: describeFailure(refused, "write") });
    expect(String(toast.mock.calls[0][0].description)).not.toContain("Collective");
    expect(view.onChanged).not.toHaveBeenCalled();
  });
});

describe("the message after the one-step wind-down", () => {
  it("3. the answer says a listing request was withdrawn: the sentence of today, one space, the sentence about the request, shown for ten seconds", async () => {
    answer = (m, url) => (m === "POST" && url === WIND_DOWN_URL ? jsonResponse({ spv: { id: SPV, status: "wound_down" }, listingRequestWithdrawn: true }) : undefined);
    const view = mount("winddown");
    windDown();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: DONE.title, description: `${DONE.body} ${T2}`, duration: 10000 });
    /* Both sentences are the stored wording, word for word. */
    expect(DONE.body).toBe("The vehicle is now wound down. Its records are kept.");
    expect(T2).toBe("Your request to list this vehicle on the Collective was withdrawn, because a wound-down vehicle cannot be listed.");
    expect(posts(WIND_DOWN_URL).length).toBe(1);
    expect(posts(WIND_DOWN_URL)[0][2]).toEqual({});
    expect(view.onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("spv-winddown-panel")).toBeNull());
  });

  it("4. the answer does not say so: the sentence of today only, exactly as before", async () => {
    for (const body of [
      { spv: { id: SPV, status: "wound_down" } },
      { spv: { id: SPV, status: "wound_down" }, listingRequestWithdrawn: false },
    ]) {
      toast.mockReset();
      answer = (m, url) => (m === "POST" && url === WIND_DOWN_URL ? jsonResponse(body) : undefined);
      const view = mount("winddown");
      windDown();
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: DONE.title, description: DONE.body });
      expect(view.onChanged).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it("5. answered 503 WRITE_NOT_DURABLE: the message \"Not saved\" of today, and the panel stays open", async () => {
    apiRequestMock.mockImplementation(async (method: string, url: string) => {
      if (method === "POST" && url === WIND_DOWN_URL) throw new ApiError(503, "WRITE_NOT_DURABLE", "WRITE_NOT_DURABLE", { error: "WRITE_NOT_DURABLE" });
      return jsonResponse({});
    });
    const view = mount("winddown");
    windDown();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(NOT_SAVED.title).toBe("Not saved");
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: NOT_SAVED.title, description: NOT_SAVED.body });
    expect(view.onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId("spv-winddown-panel")).toBeTruthy();
  });
});
