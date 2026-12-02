/**
 * Release 26.98.0 · the wording of the partner Billing page.
 *
 * The real `PartnerBilling` is drawn, one tab at a time. Only the network is stood in for, so a refused read
 * passes through the program's own handling of a refusal. Nothing is asked of a live server. Every firm, vehicle
 * and person below is made up.
 *
 * The text read is answered in one of two ways: with approved records whose words differ from the copy that is
 * built into the program, or with a failure, so that the page shows that copy.
 *
 *   1. withdrawn together with the three lines of the page "Subscribe"; the number is kept
 *   2. the six lines of the subscription tab, the vehicle fees tab and the fee schedule tab; and the reply the
 *      server sends today for a firm whose tier could not be determined, which draws no line of this release
 *   3. the card "Non-payment policy" when the grace period could not be determined: the words, and no internal
 *      name on the screen
 *   4. a refusal for any other reason reads as before on the commissions tab and on the invoices tab
 *   5. the commissions tab shows the stored line when no commission rate is set for the tier
 *   6. the invoices tab shows the same line, and does not say that there are no line items
 *
 * A case that shows the copy built into the program first waits until the request for its line has ended in
 * error, so that it does not pass on what is drawn while the request is still on its way.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerBilling from "../PartnerBilling";
import { PARTNER_BILLING_WAVE_H_SEED } from "@/lib/partnerBillingCopy.waveH.generated";
import { planTierLabel } from "@/lib/partnerDisplay";

const dial = vi.hoisted(() => ({ tab: "referral" }));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div> };
});
/* A neighbouring panel with reads of its own, not looked at here. */
vi.mock("@/components/partner/CompanyReferralEarnings", () => ({ CompanyReferralEarningsPanel: () => <div /> }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => `tab=${dial.tab}`,
    useLocation: () => ["/collective/partner/billing", () => undefined],
    useRoute: () => [false, {}],
    Link: ({ href, children }: { href?: string; children?: ReactNode }) => react.createElement("a", { href: href ?? "#" }, children),
  };
});
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "ac_consortium_partner_r98_billing",
      tier: "partner_builder",
      subRole: "managing_partner",
      status: "active",
      identity: { userId: "u_r98_billing", email: "person@example.com", name: "Northside Partners" },
    },
  }),
}));

/* ── The words ─────────────────────────────────────────────────────────────── */

const P = "partner.billing.";
const LINES = [
  "commission_rate_unresolved",
  "grace_period_not_set",
  "no_cycle_price",
  "fees_not_invoiced",
  "fee_currency_unknown",
  "tier_rate_standard",
  "tier_unknown_rate_standard",
] as const;
type Line = (typeof LINES)[number];

/** The words of a line in the copy that is built into the program. */
const copyBody = (line: Line) => PARTNER_BILLING_WAVE_H_SEED[`${P}${line}`].body;
/** The words of an approved record in this file: never those of the copy. The names in braces are kept. */
const RECORD_BODIES: Record<Line, string> = {
  commission_rate_unresolved: "Record of the line shown when no commission rate is set.",
  grace_period_not_set: "Record of the line shown when the grace period could not be determined.",
  no_cycle_price: "Record of the line for a cycle without a price: {cycle}.",
  fees_not_invoiced: "Record of the line above the fees not yet invoiced.",
  fee_currency_unknown: "Record of the line for a fee without a currency.",
  tier_rate_standard: "Record of the line for a tier without a rate of its own: {tier}.",
  tier_unknown_rate_standard: "Record of the line for a tier that could not be determined.",
};

type Source = "record" | "copy";
const SOURCES: Source[] = ["record", "copy"];
const wordsOf = (source: Source, line: Line) => (source === "record" ? RECORD_BODIES[line] : copyBody(line));
const filled = (words: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [name, value]) => text.split(`{${name}}`).join(value), words);

const RATE_CODE = "PARTNER_COMMISSION_RATE_UNRESOLVED";
const TIER = "partner_builder";
const SETTING = "partner_subscription_grace_days";
const FEE_KIND = "spv_deployment";
const VEHICLE = "spv_r98_billing_a";

/** The sentence the server sends today with the commission-rate code: it names a menu path, an address and the tier. */
const SERVER_OLD_SENTENCE =
  `Your commission figures cannot be computed: no commission rate is configured for the "${TIER}" tier. ` +
  "Capavate will not assume a rate, because a commission rate is a payment term and guessing one would " +
  "create a money figure nobody agreed to. Nothing has been charged, paid or recorded, and no default rate " +
  'has been assumed. An administrator can set it under Admin \u2192 Fees & Billing \u2192 "Consortium Partner ' +
  `Promotions" \u2192 "Partner commission rates" (PUT /api/admin/partner-commission-rates/${TIER}). Until then this ledger cannot be produced.`;
const OTHER_CODE = "PARTNER_LEDGER_NOT_READY";
const OTHER_SENTENCE = "The ledger is being rebuilt. Nothing has been charged.";
/** The sentence the commissions tab types for a read that failed for any other reason. */
const LEDGER_NOT_LOADED = "Could not load your commission ledger. Please refresh and try again.";

/* ── The answers ───────────────────────────────────────────────────────────── */

function reply(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    text: async () => text,
    json: async () => JSON.parse(text),
    clone: () => reply(status, body),
  } as unknown as Response;
}

const SUBSCRIPTION = {
  subscription: null,
  partnerSubscription: {
    id: "psub_r98_billing", tierSlug: TIER, cycle: "annual", status: "active",
    amountMinor: 120_000, currency: "USD", currentPeriodEnd: "2027-01-31T00:00:00.000Z", graceUntil: null,
  },
  partnerSubscriptionEvents: [],
  enforcement: { configKey: SETTING, graceDays: 0, configMissing: true, subscriptions: [] },
  lifecycleUnavailable: null,
  purchasableCycles: ["annual"],
  unavailableCycles: [],
};
/** A quote that carries no amount: the page then says there is no price for the cycle. */
const QUOTE_WITHOUT_PRICE = { tier: TIER, cycle: "annual", amountMinor: null, currency: "USD", checkoutPath: "/api/partner/me/checkout", checkoutMethod: "POST" };
const OBLIGATIONS = {
  rows: [
    {
      spvId: VEHICLE, spvName: "Harbour Row Vehicle", spvStatus: "open", spvJurisdiction: null,
      state: "pending", amountMinor: 60_000, amountBasis: "recorded_on_billing_row", currency: null,
      feeBasis: null, basisSizeMinor: null, attempts: 0, lastReason: null, lastAttemptAt: null, chargedAt: null,
      createdAt: "2026-11-02T00:00:00.000Z", updatedAt: "2026-11-02T00:00:00.000Z", invoiced: false,
    },
  ],
  rowsRead: 1,
  readOk: true,
  readFailureCode: null,
  totalsByCurrency: {},
  unpricedRows: 0,
  unknownCurrencyRows: 1,
};
const aggregate = (tier: string | null) => ({
  ok: true,
  aggregate: {
    partnerId: "ac_consortium_partner_r98_billing",
    tier,
    tierError: null,
    commission: { rateFraction: 0.1, via: "tier", error: null },
    lines: [
      { feeKind: FEE_KIND, ok: true, amountMinor: 60_000, currency: "USD", computedVia: "platform_default", feeScheduleId: "fs_r98_billing", error: null, billingPeriod: "one_off" },
    ],
    spvFeeSchedules: [],
    computedAt: "2026-11-02T00:00:00.000Z",
    revision: "rev_r98_billing",
  },
  sseTopic: "partner-workspace",
  sseScope: "",
});

/** The reply the server sends today for a firm whose tier it could not determine, in the server's full shape:
    the tier's error once; its three fee rows, in its order, each unresolved with no amount, no currency and no
    way it was computed, and each with the name of the table that decides that fee; no commission rate, with the
    same error; and the firm as the scope of the reply (read in `server/lib/wave15FeeScheduleAggregate.ts`, the
    branch for a missing tier, in `server/lib/pricingDisplaySourceRepoint.ts` for the table names and in
    `server/lib/wave15Routes.ts` for the scope). The vehicle fee schedules of the reply are whatever the store
    holds; here it holds none. */
const TIER_CODE = "PARTNER_TIER_UNRESOLVED";
const FIRM_AS_SENT = "ac_consortium_partner_r98_billing";
const FEE_ROWS_AS_SENT = [
  ["subscription_monthly", "partner_tier_price"],
  ["subscription_annual", "partner_tier_price"],
  [FEE_KIND, "platform_fees"],
] as const;
const aggregateAsSentWithoutTier = () => ({
  ok: true,
  aggregate: {
    partnerId: FIRM_AS_SENT,
    tier: null,
    tierError: TIER_CODE,
    commission: { rateFraction: null, via: null, error: TIER_CODE },
    lines: FEE_ROWS_AS_SENT.map(([feeKind, authoritativeSource]) => (
      { feeKind, ok: false, amountMinor: null, currency: null, computedVia: null, feeScheduleId: null, error: TIER_CODE, billingPeriod: null, authoritativeSource, pendingRepoint: false }
    )),
    spvFeeSchedules: [],
    spvFeeSchedulesError: null,
    computedAt: "2026-11-02T00:00:00.000Z",
    revision: "rev_r98_billing_no_tier",
  },
  sseTopic: "partner-workspace",
  sseScope: FIRM_AS_SENT,
});

let source: Source = "copy";
/** When true the fee schedule is answered with the reply the server sends today for a firm without a tier. */
let withoutTierAsSent = false;
let client: QueryClient;
let billing: { status: number; body: unknown } = { status: 200, body: { entries: [] } };
let tierOnRecord: string | null = TIER;
/** Each request the page has made for stored lines: the keys it names and the audience it asks as. */
let asked: Array<{ keys: string[]; audience: string | null }> = [];

function install() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      const u = String(url);
      const method = init?.method ?? "GET";
      if (u.startsWith("/api/guidance?")) {
        const query = new URLSearchParams(u.slice(u.indexOf("?") + 1));
        const keys = (query.get("keys") ?? "").split(",").filter(Boolean);
        asked.push({ keys, audience: query.get("audience") });
        if (source === "copy") return reply(500, { error: "internal", message: "The lines could not be read." });
        const records: Record<string, { key: string; title: string | null; body: string }> = {};
        const missing: string[] = [];
        for (const k of keys) {
          const line = LINES.find((l) => `${P}${l}` === k);
          if (line) records[k] = { key: k, title: null, body: RECORD_BODIES[line] };
          else missing.push(k);
        }
        return reply(200, { ok: true, records, missing });
      }
      if (u === "/api/partner/me/billing") return reply(billing.status, billing.body);
      if (u === "/api/partner/me/subscription") return reply(200, SUBSCRIPTION);
      if (u === "/api/partner/me/subscribe" && method === "POST") return reply(200, QUOTE_WITHOUT_PRICE);
      if (u === "/api/partner/me/spv-fees") return reply(200, { entries: [], totalsByCurrency: {} });
      if (u === "/api/partner/me/spv-deployment-fee-obligations") return reply(200, OBLIGATIONS);
      if (u === "/api/partner/fee-schedule/aggregate") return reply(200, withoutTierAsSent ? aggregateAsSentWithoutTier() : aggregate(tierOnRecord));
      /* Every other read of the page: an answer with nothing in it, in the shape each section reads. */
      return reply(200, { ok: true, entries: [], rows: [], events: [], subscriptions: [], superseded: [], settlements: [], total: 0 });
    }),
  );
}

function draw(tab: string) {
  dial.tab = tab;
  install();
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PartnerBilling />
    </QueryClientProvider>,
  );
}

/** Waits until every request the page has made for this line has ended: answered when records are served, in
    error when they are not. Then one more turn, so that the page has drawn what the ended request gives it. */
async function lineReadEnded(line: Line) {
  const key = `${P}${line}`;
  const ended = source === "record" ? "success" : "error";
  await waitFor(() => {
    const requests = client.getQueryCache().findAll().filter((q) => JSON.stringify(q.queryKey).includes(`"${key}"`));
    expect(requests.length, key).toBeGreaterThan(0);
    for (const q of requests) expect(q.state.status, key).toBe(ended);
  });
  await act(async () => {
    await new Promise((turn) => setTimeout(turn, 0));
  });
}
/** Waits until the element with this test id holds exactly these words. */
async function reads(testId: string, words: string) {
  const node = await screen.findByTestId(testId);
  await waitFor(() => expect((screen.getByTestId(testId).textContent ?? "").trim()).toBe(words));
  return node.isConnected ? node : screen.getByTestId(testId);
}
/** Waits until the element with this test id holds these words among others. */
async function holds(testId: string, words: string) {
  await screen.findByTestId(testId);
  await waitFor(() => expect(screen.getByTestId(testId).textContent ?? "").toContain(words));
  return screen.getByTestId(testId);
}

const refusal = (code: string, message: string) => ({ status: 409, body: { error: code, tier: TIER, message } });

beforeEach(() => {
  source = "copy";
  billing = { status: 200, body: { entries: [] } };
  tierOnRecord = TIER;
  withoutTierAsSent = false;
  asked = [];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the wording of the partner Billing page", () => {
  it("the records of this file differ from the copy, and the copy holds every line", () => {
    for (const line of LINES) {
      expect(copyBody(line).length, line).toBeGreaterThan(0);
      expect(RECORD_BODIES[line], line).not.toBe(copyBody(line));
    }
    expect(copyBody("no_cycle_price")).toContain("{cycle}");
    expect(copyBody("tier_rate_standard")).toContain("{tier}");
    expect(planTierLabel(TIER)).not.toBe(TIER);
  });

  for (const from of SOURCES) {
    const origin = from === "record" ? "from an approved record" : "from the copy when the read fails";

    describe(`2 · the six lines, ${origin}`, () => {
      it("the subscription tab: the card on non-payment reads the line for a grace period that could not be determined", async () => {
        source = from;
        draw("subscription");
        await lineReadEnded("grace_period_not_set");
        await reads("enforcement-config-missing", wordsOf(from, "grace_period_not_set"));
        expect(screen.getByTestId("partner-enforcement-projection").textContent).toContain("Non-payment policy");
      });

      it("the subscription tab: a quote without an amount reads the line for a cycle without a price, with the cycle in it", async () => {
        source = from;
        draw("subscription");
        await lineReadEnded("no_cycle_price");
        fireEvent.click(await screen.findByTestId("subscribe-quote-btn"));
        const node = await reads("subscribe-quote-none", filled(wordsOf(from, "no_cycle_price"), { cycle: "annual" }));
        expect(node.textContent).toContain("annual");
        expect(node.textContent).not.toContain("{cycle}");
      });

      it("the vehicle fees tab: the card of fees not yet invoiced reads its line, and a fee without a currency reads its own", async () => {
        source = from;
        draw("spv-fees");
        await lineReadEnded("fees_not_invoiced");
        await lineReadEnded("fee_currency_unknown");
        const card = await holds("partner-deployment-fee-obligations", wordsOf(from, "fees_not_invoiced"));
        expect(card.textContent).toContain("Deployment fees raised but not yet invoiced");
        const row = await holds(`partner-deployment-fee-obligation-${VEHICLE}`, wordsOf(from, "fee_currency_unknown"));
        expect(row.textContent).toContain("Harbour Row Vehicle");
        /* The figure itself is drawn as before. */
        expect(screen.getByTestId(`partner-deployment-fee-amount-${VEHICLE}`).textContent).toBe("60000 (minor units)");
      });

      it("the fee schedule tab, tier on record: the line names the tier as a partner knows it", async () => {
        source = from;
        tierOnRecord = TIER;
        draw("fee-schedule");
        await lineReadEnded("tier_rate_standard");
        const node = await reads(
          `partner-feeschedule-via-absent-${FEE_KIND}`,
          filled(wordsOf(from, "tier_rate_standard"), { tier: planTierLabel(TIER) }),
        );
        expect(node.textContent).toContain(planTierLabel(TIER));
        expect(node.textContent).not.toContain(TIER);
        expect(node.textContent).not.toContain("{tier}");
      });

      /* A reply the server does not send today: a fee with a rate beside a tier that is not given. The branch of
         the page stood before this release and is kept, and with it its line. */
      it("the fee schedule tab, a reply the server does not send today (a rate without a tier): the line for a tier that could not be determined", async () => {
        source = from;
        tierOnRecord = null;
        draw("fee-schedule");
        await lineReadEnded("tier_unknown_rate_standard");
        await reads(`partner-feeschedule-via-absent-${FEE_KIND}`, wordsOf(from, "tier_unknown_rate_standard"));
      });

      it("the fee schedule tab, the reply the server sends today for a firm without a tier, with its three fee rows: no amount in any row, no commission rate, the page's older notices, and no sentence under a rate", async () => {
        source = from;
        withoutTierAsSent = true;
        draw("fee-schedule");
        await lineReadEnded("tier_unknown_rate_standard");
        const notice = await screen.findByTestId("partner-feeschedule-tier-error");
        expect((notice.textContent ?? "").trim()).toBe("Not resolved \u2014 we could not determine your billing tier. Contact support and we will confirm it.");
        expect(notice.getAttribute("data-error-code")).toBe(TIER_CODE);
        /* The three fee rows of the reply, in its order: each says "Unresolved" where an amount would stand,
           and none has the sentence that stands under a rate. */
        const rows = Array.from(screen.getByTestId("partner-feeschedule-table").querySelectorAll("tbody tr"));
        expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual(FEE_ROWS_AS_SENT.map(([kind]) => `partner-feeschedule-row-${kind}`));
        for (const [kind] of FEE_ROWS_AS_SENT) {
          const amount = screen.getByTestId(`partner-feeschedule-row-${kind}`).querySelectorAll("td")[1];
          expect((amount?.textContent ?? "").trim(), kind).toBe("Unresolved");
          expect((screen.getByTestId(`partner-feeschedule-unresolved-${kind}`).textContent ?? "").trim(), kind).toBe("Unresolved");
          expect(screen.queryByTestId(`partner-feeschedule-via-absent-${kind}`), kind).toBeNull();
        }
        /* No commission rate is shown: neither the figure nor where it comes from, and no percentage in the two
           cards above the table; the page's older notice stands in its place. */
        expect(screen.queryByTestId("partner-feeschedule-commission")).toBeNull();
        expect(screen.queryByTestId("partner-feeschedule-commission-via")).toBeNull();
        const noRate = screen.getByTestId("partner-feeschedule-commission-error");
        expect((noRate.textContent ?? "").trim()).toBe("Not resolved \u2014 your commission rate could not be determined. Contact support and we will confirm it.");
        expect(noRate.getAttribute("data-error-code")).toBe(TIER_CODE);
        expect(screen.getByTestId("partner-feeschedule-summary").textContent ?? "").not.toMatch(/%/);
        expect(screen.queryByTestId("partner-feeschedule-tier")).toBeNull();
        for (const line of ["tier_rate_standard", "tier_unknown_rate_standard"] as const) {
          expect(document.body.textContent, line).not.toContain(wordsOf(from, line));
          expect(document.body.textContent, line).not.toContain(filled(wordsOf(from, line), { tier: planTierLabel(TIER) }));
        }
        expect(document.body.textContent).not.toContain(TIER_CODE);
      });
    });

    describe(`5 and 6 · no commission rate is set for the tier, ${origin}`, () => {
      it("5 · the commissions tab shows the stored line as an alert, not the server's sentence", async () => {
        source = from;
        billing = refusal(RATE_CODE, SERVER_OLD_SENTENCE);
        draw("referral");
        await lineReadEnded("commission_rate_unresolved");
        const node = await reads("partner-billing-rate-unresolved", wordsOf(from, "commission_rate_unresolved"));
        expect(node.getAttribute("role")).toBe("alert");
        for (const absent of ["Admin", "/api/", TIER]) expect(node.textContent, absent).not.toContain(absent);
        expect(screen.queryByTestId("partner-billing-error")).toBeNull();
        expect(screen.queryByTestId("partner-billing-forbidden")).toBeNull();
        expect(document.body.textContent).not.toContain("Partner commission rates");
      });

      it("6 · the invoices tab shows the same line as an alert, and does not say that there are no line items", async () => {
        source = from;
        billing = refusal(RATE_CODE, SERVER_OLD_SENTENCE);
        draw("invoices");
        await lineReadEnded("commission_rate_unresolved");
        const node = await reads("partner-invoices-rate-unresolved", wordsOf(from, "commission_rate_unresolved"));
        expect(node.getAttribute("role")).toBe("alert");
        for (const absent of ["Admin", "/api/", TIER]) expect(node.textContent, absent).not.toContain(absent);
        expect(screen.queryByText("No invoice line items yet")).toBeNull();
        expect(screen.queryByTestId("partner-invoices-read-failed")).toBeNull();
        expect(document.body.textContent).not.toContain("Partner commission rates");
      });
    });
  }

  describe("3 · the card on non-payment when the grace period could not be determined", () => {
    it("reads the line of this release word for word, and its words promise no more than the program does", async () => {
      source = "copy";
      draw("subscription");
      await lineReadEnded("grace_period_not_set");
      const node = await reads("enforcement-config-missing", copyBody("grace_period_not_set"));
      const words = node.textContent ?? "";
      expect(words).toContain("is not suspended");
      expect(words).toContain("does not take effect");
      expect(words.endsWith("Ask Capavate support.")).toBe(true);
      /* Only the suspension that runs by itself stops: the sentence does not say that a subscription can never be
         suspended (ruling B5B-10). The words the page typed before this release are gone. */
      expect(words).toContain("is not suspended automatically");
      expect(words).not.toContain("no automatic suspension will run");
      expect(words).not.toContain("administrator");
    });

    for (const from of SOURCES) {
      it(`the setting's internal name is not on the screen (${from})`, async () => {
        source = from;
        draw("subscription");
        await lineReadEnded("grace_period_not_set");
        await reads("enforcement-config-missing", wordsOf(from, "grace_period_not_set"));
        expect(document.body.textContent).not.toContain(SETTING);
      });

      it(`the fee kind's internal name is not in the sentence under the rate, with the tier on record or not (${from})`, async () => {
        source = from;
        for (const tier of [TIER, null]) {
          tierOnRecord = tier;
          draw("fee-schedule");
          const line: Line = tier ? "tier_rate_standard" : "tier_unknown_rate_standard";
          await lineReadEnded(line);
          const node = await reads(`partner-feeschedule-via-absent-${FEE_KIND}`, filled(wordsOf(from, line), { tier: planTierLabel(TIER) }));
          expect(node.textContent).not.toContain(FEE_KIND);
          expect(node.textContent).not.toContain("Admin");
          expect(node.textContent).not.toContain("Fee Schedules");
          cleanup();
        }
      });
    }
  });

  describe("4 · a refusal for any other reason reads as before", () => {
    it("the commissions tab shows the sentence it has always shown for a read that failed, and no line of this release", async () => {
      source = "record";
      billing = refusal(OTHER_CODE, OTHER_SENTENCE);
      draw("referral");
      const node = await screen.findByTestId("partner-billing-error");
      expect((node.textContent ?? "").trim()).toBe(LEDGER_NOT_LOADED);
      expect(screen.queryByTestId("partner-billing-rate-unresolved")).toBeNull();
      expect(document.body.textContent).not.toContain(RECORD_BODIES.commission_rate_unresolved);
      expect(document.body.textContent).not.toContain(copyBody("commission_rate_unresolved"));
    });

    it("the invoices tab shows the server's own sentence in the place for a read that failed", async () => {
      source = "record";
      billing = refusal(OTHER_CODE, OTHER_SENTENCE);
      draw("invoices");
      const node = await screen.findByTestId("partner-invoices-read-failed");
      expect((node.textContent ?? "").trim()).toBe(OTHER_SENTENCE);
      expect(node.getAttribute("role")).toBe("alert");
      expect(screen.queryByTestId("partner-invoices-rate-unresolved")).toBeNull();
      expect(screen.queryByText("No invoice line items yet")).toBeNull();
      expect(document.body.textContent).not.toContain(RECORD_BODIES.commission_rate_unresolved);
      expect(document.body.textContent).not.toContain(copyBody("commission_rate_unresolved"));
    });
  });

  it("a tab asks only for the lines it draws, as a partner", async () => {
    const LINES_OF_TAB: Array<[string, string, Line[]]> = [
      ["subscription", "enforcement-config-missing", ["grace_period_not_set", "no_cycle_price"]],
      ["referral", "partner-billing-rate-unresolved", ["commission_rate_unresolved"]],
      ["invoices", "partner-invoices-rate-unresolved", ["commission_rate_unresolved"]],
      ["spv-fees", "partner-deployment-fee-obligations", ["fees_not_invoiced", "fee_currency_unknown"]],
      ["fee-schedule", `partner-feeschedule-via-absent-${FEE_KIND}`, ["tier_rate_standard", "tier_unknown_rate_standard"]],
    ];
    for (const [tab, testId, lines] of LINES_OF_TAB) {
      source = "record";
      asked = [];
      billing = refusal(RATE_CODE, SERVER_OLD_SENTENCE);
      draw(tab);
      await holds(testId, "Record of the line");
      const mine = asked.filter((r) => r.keys.some((k) => LINES.some((l) => `${P}${l}` === k)));
      expect(mine.length, tab).toBeGreaterThan(0);
      for (const r of mine) {
        expect([...r.keys].sort(), tab).toEqual(lines.map((l) => `${P}${l}`).sort());
        expect(r.audience, tab).toBe("partner");
      }
      cleanup();
    }
  });
});
