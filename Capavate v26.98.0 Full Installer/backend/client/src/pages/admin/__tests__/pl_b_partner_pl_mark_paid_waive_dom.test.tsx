/**
 * Pricing schedules Wave L, Group B (A-WL-8, M-6, M-7, M-9). The admin Partner P and L page:
 * "Mark paid" opens a reference prompt and posts the reference; "Waive" is offered only on a pending entry
 * the partner owes Capavate and posts a reason; a refusal shows the guidance record named by the server,
 * or the reader's unavailable sentence when that record cannot be read; the direction panel shows owed to
 * Capavate and owed to the partner per currency, never added together, plus the unclassified count.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const base = { partnerId: "p1", partnerName: "Acme", commissionPct: 0, paidAt: null, createdAt: "2026-10-01T00:00:00Z", computedVia: null, amountFundedMinor: 100000, spvFundId: null, currency: "USD", fundedCurrency: null };
const OWED_ROW = { ...base, id: "e_owed", dealRef: "d1", entryKind: "spv_annual_vehicle_fee", commissionMinor: 5000, status: "pending", direction: "owed_to_capavate" };
const PAYOUT_ROW = { ...base, id: "e_pay", dealRef: "d2", entryKind: "referral_commission", commissionMinor: 7000, status: "pending", direction: "owed_to_partner" };

const RECORDS: Record<string, { body: string; title: string | null }> = {
  "money.mark_paid.reference_required": { body: "Enter the reference for this payment, such as the bank transfer reference or the receipt number, so the record shows how the money arrived.", title: null },
  "money.waive.reason_required": { body: "Enter the reason for waiving this amount, from 3 to 1000 characters, so the record shows why it is no longer owed.", title: null },
  "money.pl.direction_split": { body: "Amounts the partner owes Capavate and amounts Capavate owes the partner are shown separately for each currency and are never added together. The cards above are the combined figure kept from before this split.", title: null },
  "money.pl.unclassified": { body: "These entries are of a kind with no recorded direction, so they are counted here and not added to either side.", title: null },
  "money.pl.waive_prompt": { body: "Enter the reason for waiving this amount. A waived amount is no longer owed and is never shown as overdue.", title: null },
  /* post-build B-6 and A-6: the refusal sentences the routes can return */
  "money.entry.not_found": { body: "This entry no longer exists. Refresh the page.", title: null },
  "money.entry.not_open": { body: "This entry is not open, so it cannot be marked paid or waived. Refresh the page to see its current state.", title: null },
  "money.entry.amount_not_positive": { body: "This entry has no positive amount, so no receipt can be recorded against it.", title: null },
  "money.waive.not_capavate_owed": { body: "Only an amount owed to Capavate can be waived here.", title: null },
  "money.waive.admin_actor_required": { body: "Sign in as an administrator to waive an amount.", title: null },
};

let guidanceOk = true;
let actionReply: { status: number; body: unknown } = { status: 200, body: { ok: true } };
const posts: Array<{ url: string; body: unknown }> = [];
const PL = {
  ok: true,
  entries: [OWED_ROW, PAYOUT_ROW],
  totals: { pending: 12000, paid: 0, all: 12000 },
  totalsCurrency: "USD",
  totalsCurrencyByBucket: { pending: "USD", paid: "USD", all: "USD" },
  totalsAvailable: true,
  totalsUnavailableReason: null,
  totalsCurrencies: ["USD"],
  totalsByCurrency: { all: [{ currency: "USD", minor: 12000 }], paid: [], pending: [{ currency: "USD", minor: 12000 }] },
  entriesWithoutRecordedCurrency: 0,
  unrecordedCurrencyMinor: { pending: 0, paid: 0, all: 0 },
  totalsLabel: "combined (legacy)",
  byDirection: {
    owed_to_capavate: { USD: { pendingMinor: 5000, paidMinor: 0, waivedMinor: 0, entries: 1 } },
    owed_to_partner: { USD: { pendingMinor: 7000, paidMinor: 0, waivedMinor: 0, entries: 1 } },
  },
  unclassified: { count: 2, kinds: ["spv_management_fee"] },
  directionWithoutRecordedCurrency: 0,
  total: 2,
};

const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const mk = (status: number, body: unknown) =>
  ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
const handler = vi.fn(async (method: string, url: string, data?: unknown) => {
  const p = pathOf(url);
  if (p === "/api/guidance") {
    if (!guidanceOk) return mk(200, { ok: true, records: {}, missing: Object.keys(RECORDS) });
    return mk(200, { ok: true, records: Object.fromEntries(Object.entries(RECORDS).map(([k, v]) => [k, { ...v, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }])), missing: [] });
  }
  if (method === "POST") {
    posts.push({ url: p, body: data });
    return mk(actionReply.status, actionReply.body);
  }
  if (p === "/api/admin/partner-pl") return mk(200, PL);
  if (p === "/api/admin/company-referral-earnings") return mk(200, { ok: true, entries: [], totalsByCurrency: [], candidates: [], attempts: [], refundReceipts: [] });
  return mk(200, { ok: true, earnings: [], rows: [], items: [], totals: [] });
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (m: string, url: string, data?: unknown) => handler(m, String(url), data) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => handler("GET", typeof input === "string" ? input : String((input as { url?: string })?.url ?? input))));

import PartnerPL, { PARTNER_PL_GUIDANCE_KEYS, refusalSentence } from "../PartnerPL";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

beforeEach(() => {
  guidanceOk = true;
  actionReply = { status: 200, body: { ok: true } };
  posts.length = 0;
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><PartnerPL /></TooltipProvider></RoleProvider></QueryClientProvider>);
}

describe("Partner P and L mark paid asks for a reference", () => {
  it("opens the prompt with the guidance sentence and posts the reference", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-mark-paid-e_owed"));
    const help = await screen.findByTestId("text-prompt-help-e_owed");
    await waitFor(() => expect(help.textContent).toBe(RECORDS["money.mark_paid.reference_required"].body));
    fireEvent.change(screen.getByTestId("input-mark-paid-reference-e_owed"), { target: { value: "WIRE-2026-11-17" } });
    fireEvent.click(screen.getByTestId("button-confirm-mark-paid-e_owed"));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ url: "/api/admin/partner-pl/e_owed/mark-paid", body: { reference: "WIRE-2026-11-17" } });
    await waitFor(() => expect(screen.queryByTestId("prompt-mark-paid-e_owed")).toBeNull());
  });

  it("a refusal shows the guidance record the server names", async () => {
    actionReply = { status: 400, body: { ok: false, error: "REFERENCE_REQUIRED", code: "REFERENCE_REQUIRED", guidanceKey: "money.mark_paid.reference_required", message: "a payment reference is required" } };
    mount();
    fireEvent.click(await screen.findByTestId("button-mark-paid-e_owed"));
    fireEvent.click(await screen.findByTestId("button-confirm-mark-paid-e_owed"));
    const err = await screen.findByTestId("text-prompt-error-e_owed");
    expect(err.textContent).toBe(RECORDS["money.mark_paid.reference_required"].body);
    expect(posts[0].body).toEqual({ reference: "" });
  });

  it("when the guidance cannot be read, the prompt and the refusal show the unavailable sentence", async () => {
    guidanceOk = false;
    actionReply = { status: 409, body: { ok: false, code: "ENTRY_NOT_OPEN", guidanceKey: "money.entry.not_open" } };
    mount();
    fireEvent.click(await screen.findByTestId("button-mark-paid-e_owed"));
    await waitFor(() => expect(screen.getByTestId("text-prompt-help-e_owed").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    fireEvent.click(screen.getByTestId("button-confirm-mark-paid-e_owed"));
    expect((await screen.findByTestId("text-prompt-error-e_owed")).textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});

describe("Partner P and L waive", () => {
  it("is offered only on a pending entry the partner owes Capavate, and posts the reason", async () => {
    mount();
    await screen.findByTestId("button-mark-paid-e_pay");
    expect(screen.queryByTestId("button-waive-e_pay")).toBeNull();
    fireEvent.click(screen.getByTestId("button-waive-e_owed"));
    await waitFor(() => expect(screen.getByTestId("text-prompt-help-e_owed").textContent).toBe(RECORDS["money.pl.waive_prompt"].body));
    fireEvent.change(screen.getByTestId("input-waive-reason-e_owed"), { target: { value: "goodwill credit agreed with partner" } });
    fireEvent.click(screen.getByTestId("button-confirm-waive-e_owed"));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ url: "/api/admin/partner-pl/e_owed/waive", body: { reason: "goodwill credit agreed with partner" } });
  });

  it("a short reason is refused with the waive guidance record", async () => {
    actionReply = { status: 400, body: { ok: false, code: "WAIVE_REASON_REQUIRED", guidanceKey: "money.waive.reason_required" } };
    mount();
    fireEvent.click(await screen.findByTestId("button-waive-e_owed"));
    fireEvent.change(screen.getByTestId("input-waive-reason-e_owed"), { target: { value: "x" } });
    fireEvent.click(screen.getByTestId("button-confirm-waive-e_owed"));
    expect((await screen.findByTestId("text-prompt-error-e_owed")).textContent).toBe(RECORDS["money.waive.reason_required"].body);
  });
});

describe("Partner P and L direction split", () => {
  it("shows each direction per currency, never summed, plus the unclassified count, and keeps the legacy cards", async () => {
    mount();
    const panel = await screen.findByTestId("panel-pl-by-direction");
    expect(screen.getByTestId("text-pl-direction-owed_to_capavate-USD").textContent).toContain("$50.00 pending");
    expect(screen.getByTestId("text-pl-direction-owed_to_partner-USD").textContent).toContain("$70.00 pending");
    expect(panel.textContent).not.toContain("$120.00");
    expect(screen.getByTestId("text-pl-totals-label").textContent).toBe("Cards above: combined (legacy)");
    await waitFor(() => expect(screen.getByTestId("text-pl-direction-help").textContent).toBe(RECORDS["money.pl.direction_split"].body));
    expect(screen.getByTestId("text-pl-unclassified").textContent).toContain("2 unclassified (spv_management_fee).");
    expect(screen.getByTestId("text-pl-unclassified").textContent).toContain(RECORDS["money.pl.unclassified"].body);
    expect(screen.getByTestId("card-total-all").textContent).toContain("$120.00");
  });

  it("names every key it reads and refusalSentence falls back to the unavailable sentence", () => {
    expect([...PARTNER_PL_GUIDANCE_KEYS].sort()).toEqual(Object.keys(RECORDS).sort());
    expect(refusalSentence({}, { guidanceKey: "money.entry.not_open" })).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(refusalSentence({}, null)).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});
