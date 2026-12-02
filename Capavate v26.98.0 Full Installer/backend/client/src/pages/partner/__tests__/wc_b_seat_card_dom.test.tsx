// @vitest-environment jsdom
/**
 * Group B (R-C-4) — the Collective seat card on partner Settings: hidden for a partner that may not see it,
 * nominate and release flows, the release reason rule, refusal codes mapped to guidance sentences, and no
 * raw id or code on screen. Radix Select is stood in for by a plain list so an option can be chosen in jsdom.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/lib/queryClient", async (load) => ({ ...(await load<typeof import("@/lib/queryClient")>()), apiRequest: vi.fn() }));
vi.mock("@/components/ui/select", () => {
  const Ctx = React.createContext<{ onValueChange?: (v: string) => void; disabled?: boolean; value?: string }>({});
  return {
    Select: ({ children, onValueChange, disabled, value }: any) => <Ctx.Provider value={{ onValueChange, disabled, value }}><div data-select-value={value}>{children}</div></Ctx.Provider>,
    SelectTrigger: ({ children, ...rest }: any) => <div {...rest}>{children}</div>,
    SelectValue: ({ placeholder }: any) => <span>{placeholder}</span>,
    SelectContent: ({ children }: any) => <div>{children}</div>,
    SelectItem: ({ children, value, ...rest }: any) => {
      const ctx = React.useContext(Ctx);
      return <button type="button" disabled={ctx.disabled} onClick={() => ctx.onValueChange?.(value)} {...rest}>{children}</button>;
    },
  };
});

import { apiRequest, ApiError } from "@/lib/queryClient";
import { CollectiveSeatCard } from "../PartnerSettings";

const body = (key: string) => COLLECTIVE_WAVE_C_SEED[key].body;
const title = (key: string) => COLLECTIVE_WAVE_C_SEED[key].title ?? COLLECTIVE_WAVE_C_SEED[key].body;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

const TEAM = { members: [
  { id: "ptm_1", userId: "u_seat_ada", name: "Ada Lovelace", email: "ada@example.com", status: "active" },
  { id: "ptm_2", userId: "u_seat_grace", name: null, email: "grace@example.com", status: "active" },
  { id: "ptm_3", userId: "u_seat_gone", name: "Removed Person", email: "gone@example.com", status: "removed" },
] };
type Seat = unknown;
let seatBody: Seat;
let seatStatus = 200;
let writeFailure: ApiError | null = null;
let guidanceRecords: Record<string, unknown> = {};
const calls: Array<{ method: string; url: string; body?: unknown }> = [];

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  seatStatus = 200;
  writeFailure = null;
  guidanceRecords = {};
  seatBody = { visible: true, seat: null, canNominate: true, activeCompanyCount: 2 };
  vi.mocked(apiRequest).mockImplementation((async (method: string, url: string, payload?: unknown) => {
    calls.push({ method, url, body: payload });
    if (url.startsWith("/api/guidance?")) return json({ ok: true, records: guidanceRecords });
    if (url === "/api/partner/me/collective-seat" && method === "GET") {
      if (seatStatus !== 200) throw new ApiError(seatStatus, "", "FAILED", null);
      return json(seatBody);
    }
    if (url === "/api/partner/me/team") return json(TEAM);
    if (url === "/api/partner/me/collective-seat") {
      if (writeFailure) throw writeFailure;
      return json({ ok: true });
    }
    throw new ApiError(404, "not_found", "not_found", null);
  }) as never);
});
afterEach(cleanup);

function mount(enabled = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CollectiveSeatCard enabled={enabled} /></QueryClientProvider>);
}
const writes = () => calls.filter((c) => c.method !== "GET");

describe("seat card visibility", () => {
  it("is not shown, and reads nothing, for a partner who is not a managing partner", async () => {
    mount(false);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-seat-card")).toBeNull();
    expect(calls.some((c) => c.url === "/api/partner/me/collective-seat")).toBe(false);
  });
  it("is not shown when the server answers visible false", async () => {
    seatBody = { visible: false };
    mount();
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me/collective-seat")).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("collective-seat-card")).toBeNull();
  });
  it("says the seat could not be read, with a retry, when the read fails; the card is not hidden", async () => {
    seatStatus = 500;
    mount();
    const err = await screen.findByTestId("collective-seat-error");
    expect(screen.getByTestId("collective-seat-title").textContent).toBe(title("collective.seat.card_title"));
    // Phase 5a fold (review C 2): the banner reads collective.seat.read_retry
    expect(screen.getByTestId("collective-seat-error-text").textContent).toBe("Seat status unavailable Your Collective seat could not be read. Try again.");
    expect(err.textContent).not.toMatch(/FAILED|500/);
    expect(screen.queryByTestId("collective-seat-nominate")).toBeNull();
    const reads = () => calls.filter((c) => c.url === "/api/partner/me/collective-seat" && c.method === "GET").length;
    const before = reads();
    seatStatus = 200;
    fireEvent.click(screen.getByTestId("collective-seat-retry"));
    expect(await screen.findByTestId("collective-seat-none-held")).toBeTruthy();
    expect(reads()).toBeGreaterThan(before);
    expect(screen.queryByTestId("collective-seat-error")).toBeNull();
  });
});

describe("seat card with no seat held", () => {
  it("shows the seeded title, help and no-seat sentences", async () => {
    mount();
    expect((await screen.findByTestId("collective-seat-title")).textContent).toBe(title("collective.seat.card_title"));
    expect(screen.getByTestId("collective-seat-help").textContent).toBe(body("collective.seat.card_help"));
    expect(screen.getByTestId("collective-seat-none-held").textContent).toBe(body("collective.seat.none_held"));
  });
  it("lists active team members by name, never by id, and nominates the one chosen", async () => {
    mount();
    const ada = await screen.findByTestId("collective-seat-option-u_seat_ada");
    expect(ada.textContent).toBe("Ada Lovelace");
    expect(screen.getByTestId("collective-seat-option-u_seat_grace").textContent).toBe("grace@example.com");
    expect(screen.queryByTestId("collective-seat-option-u_seat_gone")).toBeNull();
    const nominate = screen.getByTestId("collective-seat-nominate") as HTMLButtonElement;
    expect(nominate.disabled).toBe(true);
    fireEvent.click(ada);
    expect(nominate.disabled).toBe(false);
    fireEvent.click(nominate);
    await waitFor(() => expect(writes()).toEqual([{ method: "PUT", url: "/api/partner/me/collective-seat", body: { userId: "u_seat_ada" } }]));
    expect(document.body.textContent).not.toMatch(/u_seat_|ptm_/);
  });
  it("disables nominate and says why when the partner has no active company", async () => {
    seatBody = { visible: true, seat: null, canNominate: false, cannotNominateReason: "PARTNER_NO_ACTIVE_COMPANIES", activeCompanyCount: 0 };
    mount();
    expect((await screen.findByTestId("collective-seat-cannot-nominate")).textContent).toBe(body("collective.seat.no_active_companies"));
    expect((screen.getByTestId("collective-seat-nominate") as HTMLButtonElement).disabled).toBe(true);
  });
  it("explains a test partner without printing the code", async () => {
    seatBody = { visible: true, seat: null, canNominate: false, cannotNominateReason: "TEST_PARTNER", activeCompanyCount: 3 };
    mount();
    expect((await screen.findByTestId("collective-seat-cannot-nominate")).textContent).toBe(body("collective.seat.test_partner"));
    expect(document.body.textContent).not.toContain("TEST_PARTNER");
  });
  it.each([
    ["PARTNER_NO_ACTIVE_COMPANIES", "collective.seat.no_active_companies"],
    ["TEST_PARTNER", "collective.seat.test_partner"],
    ["SEAT_ALREADY_HELD", "collective.seat.already_held"],
    ["USER_ALREADY_SEATED", "collective.seat.user_already_seated"],
    ["NOMINEE_NOT_TEAM_MEMBER", "collective.seat.nominee_not_team_member"],
  ])("maps the nomination refusal %s to its guidance sentence", async (code, key) => {
    writeFailure = new ApiError(409, "server text", code, null);
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-option-u_seat_ada"));
    fireEvent.click(screen.getByTestId("collective-seat-nominate"));
    expect((await screen.findByTestId("collective-seat-refusal")).textContent).toBe(body(key));
    expect(document.body.textContent).not.toContain(code);
  });
});

describe("seat card with a seat held", () => {
  beforeEach(() => {
    seatBody = { visible: true, seat: { status: "held", nomineeName: "Ada Lovelace", nominatedAt: "2026-11-01T00:00:00Z", applicationState: "awaiting_payment" }, canNominate: false, activeCompanyCount: 2 };
  });
  it("shows the nominee and the state sentence, and no nominate control", async () => {
    mount();
    expect((await screen.findByTestId("collective-seat-nominee")).textContent).toBe("Ada Lovelace");
    expect(screen.getByTestId("collective-seat-state-text").textContent).toBe(body("collective.seat.state_awaiting_payment"));
    expect(screen.queryByTestId("collective-seat-nominate")).toBeNull();
    expect(calls.some((c) => c.url === "/api/partner/me/team")).toBe(false);
  });
  it("labels the reason field with the partner release-reason key, falling back to the seeded sentence until it is seeded", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-release"));
    const field = await screen.findByTestId("collective-seat-release-reason");
    const label = document.querySelector(`label[for="${field.id}"]`);
    expect(label?.textContent).toBe(body("collective.admin.seat_release.reason"));
  });
  it("shows the partner release-reason record when the server returns it", async () => {
    guidanceRecords = { "collective.seat.release_reason": { title: "Reason", body: "Record why you are releasing this seat." } };
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-release"));
    const field = await screen.findByTestId("collective-seat-release-reason");
    await waitFor(() => expect(document.querySelector(`label[for="${field.id}"]`)?.textContent).toBe("Record why you are releasing this seat."));
  });
  it("names the action in the failure toast from the seeded title, not a literal", async () => {
    writeFailure = new ApiError(500, "boom", "SOMETHING_ELSE", null);
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-release"));
    fireEvent.change(await screen.findByTestId("collective-seat-release-reason"), { target: { value: "No longer needed." } });
    fireEvent.click(screen.getByTestId("collective-seat-release-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast.mock.calls[0][0].title).toBe(title("collective.seat.release"));
  });
  it("requires a reason of at least three characters before the release can be confirmed", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-release"));
    const confirm = (await screen.findByTestId("collective-seat-release-confirm")) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("collective-seat-release-reason"), { target: { value: "ab" } });
    expect(screen.getByTestId("collective-seat-release-reason-problem").textContent).toBe(body("collective.admin.reason_required"));
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("collective-seat-release-reason"), { target: { value: "x".repeat(501) } });
    expect(screen.getByTestId("collective-seat-release-reason-problem").textContent).toBe(body("collective.admin.reason_too_long"));
    expect(confirm.disabled).toBe(true);
    expect(writes()).toEqual([]);
  });
  it("releases with the trimmed reason", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-release"));
    fireEvent.change(await screen.findByTestId("collective-seat-release-reason"), { target: { value: "  The nominee left the team.  " } });
    fireEvent.click(screen.getByTestId("collective-seat-release-confirm"));
    await waitFor(() => expect(writes()).toEqual([{ method: "DELETE", url: "/api/partner/me/collective-seat", body: { reason: "The nominee left the team." } }]));
    await waitFor(() => expect(screen.queryByTestId("collective-seat-release-dialog")).toBeNull());
  });
  it("closes the dialog and shows the not-held sentence when the seat was already released", async () => {
    writeFailure = new ApiError(409, "server text", "SEAT_NOT_HELD", null);
    mount();
    fireEvent.click(await screen.findByTestId("collective-seat-release"));
    fireEvent.change(await screen.findByTestId("collective-seat-release-reason"), { target: { value: "No longer needed." } });
    fireEvent.click(screen.getByTestId("collective-seat-release-confirm"));
    expect((await screen.findByTestId("collective-seat-refusal")).textContent).toBe(body("collective.seat.not_held"));
    await waitFor(() => expect(screen.queryByTestId("collective-seat-release-dialog")).toBeNull());
  });
});
