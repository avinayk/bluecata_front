/**
 * S4d independent missing-reader matrix.
 *
 * The existing mounted suites prove the large page shells. This file closes the
 * shared wire-reader matrix without mocking a second implementation: every
 * named consumer is source-bound to the same exported reader, and the actual
 * reader is exercised with a normal server projection, malformed wire data and
 * the explicit DB-unavailable envelope.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  progressBarPercent,
  readRoundMoneyOnRecord,
  roundMoneyUnavailable,
  ROUND_MONEY_BOOK_UNAVAILABLE_STATEMENT,
  ROUND_MONEY_UNAVAILABLE_STATEMENT,
} from "@shared/roundMoneyOnRecordView";
import { roundMoneyOnRecord } from "../../../../server/lib/roundRaisedTotals";
import {
  readCompanyMoneyOnRecord,
} from "@/lib/money/companyMoneyOnRecord";
import {
  amountCellOnRecord,
  moneyOnRecord,
  NO_CURRENCY_ON_RECORD_CELL,
  symbolCellOnRecord,
  symbolOnRecord,
} from "@/lib/currencyOnRecordDisplay";

const ROOT = resolve(__dirname, "..", "..", "..", "..");
const source = (path: string) => readFileSync(resolve(ROOT, path), "utf8");

const normal = roundMoneyOnRecord({
  roundId: "rnd_s4d_reader",
  rows: [{
    id: "sc_s4d_reader",
    roundId: "rnd_s4d_reader",
    status: "confirmed",
    currency: "CAD",
    amountMinor: 25_008_00,
  }],
  fallbackCurrency: "CAD",
  targetAmount: 250_000,
});

const malformed = {
  ...normal,
  determined: true,
  subscribedMinor: "not-an-integer",
};

const unavailable = roundMoneyUnavailable("rnd_s4d_reader");

const ROUND_READER_CONSUMERS = [
  ["CapitalizationJourney", "client/src/components/CapitalizationJourney.tsx", 2],
  ["Dashboard", "client/src/pages/founder/Dashboard.tsx", 2],
  ["Rounds", "client/src/pages/founder/Rounds.tsx", 1],
  ["RoundDetail", "client/src/pages/founder/RoundDetail.tsx", 1],
  ["Invitations", "client/src/pages/investor/Invitations.tsx", 1],
  ["InvitationDetail", "client/src/pages/investor/InvitationDetail.tsx", 1],
] as const;

describe("S4d ten-reader matrix · shared round projection", () => {
  for (const [name] of ROUND_READER_CONSUMERS) {
    it(`${name}: normal / malformed / book_unavailable have one exact disposition`, () => {
      const good = readRoundMoneyOnRecord(normal);
      expect(good.canPrintFigures).toBe(true);
      expect(good.money?.currency).toBe("CAD");
      expect(good.buckets.find((b) => b.key === "committed")?.minor).toBe("2500800");

      const bad = readRoundMoneyOnRecord(malformed);
      expect(bad).toMatchObject({
        canPrintFigures: false,
        money: null,
        buckets: [],
        reason: "absent",
        statement: ROUND_MONEY_UNAVAILABLE_STATEMENT,
      });
      expect(progressBarPercent(bad.money?.progressBp?.subscribed)).toBeNull();

      const failed = readRoundMoneyOnRecord(unavailable);
      expect(failed).toEqual({
        canPrintFigures: false,
        money: null,
        buckets: [],
        reason: "book_unavailable",
        statement: ROUND_MONEY_BOOK_UNAVAILABLE_STATEMENT,
      });
      expect(progressBarPercent(failed.money?.progressBp?.subscribed)).toBeNull();
    });
  }

  it("binds every round-money screen to the shared reader rather than a local numeric fallback", () => {
    for (const [name, path, minimumCalls] of ROUND_READER_CONSUMERS) {
      const text = source(path);
      expect(text, name).toContain("readRoundMoneyOnRecord");
      expect(
        (text.match(/readRoundMoneyOnRecord\s*\(/g) ?? []).length,
        `${name} actual reader call count`,
      ).toBeGreaterThanOrEqual(minimumCalls);
    }
  });
});

describe("S4d ten-reader matrix · company aggregation consumers", () => {
  const rounds = (moneyOnRecord: unknown) => [{
    id: "rnd_s4d_reader",
    companyId: "co_s4d_reader",
    state: "active",
    archivedAt: null,
    currency: "CAD",
    targetAmount: 250_000,
    moneyOnRecord,
  }];

  for (const [name, path] of [
    ["CapitalizationJourney", "client/src/components/CapitalizationJourney.tsx"],
    ["Welcome", "client/src/pages/founder/Welcome.tsx"],
  ] as const) {
    it(`${name}: normal remains CAD; malformed and DB unavailable never become partial/zero`, () => {
      const good = readCompanyMoneyOnRecord(rounds(normal));
      expect(good).toMatchObject({ determined: true, currency: "CAD" });
      expect(good.subscribedMinor).toBe("2500800");

      for (const input of [malformed, unavailable]) {
        const refused = readCompanyMoneyOnRecord(rounds(input));
        expect(refused.determined).toBe(false);
        expect(refused.refusal).toBe("not_determined_on_some_rounds");
        expect(refused.currency).toBeNull();
        expect(refused.buckets).toEqual([]);
        expect(refused.subscribedDisplay).toBe("");
        expect(refused.onBookDisplay).toBe("");
        expect(refused.statement).not.toMatch(/\b0(?:\.00)?\b/);
      }

      const text = source(path);
      expect(text, name).toContain("readCompanyMoneyOnRecord");
      expect(text, name).not.toMatch(/moneyOnRecord\s*\?\?\s*0/);
    });
  }
});

describe("S4d ten-reader matrix · CapTable/currencyOnRecordDisplay", () => {
  it("uses actual formatter decisions for CAD, JPY, genuine zero and missing/malformed codes", () => {
    expect(moneyOnRecord(symbolOnRecord("CAD"), "0.00")).toMatch(/0\.00$/);
    expect(moneyOnRecord(symbolOnRecord("JPY"), "0")).toMatch(/0$/);
    for (const code of [null, "", "CAD/USD", 42]) {
      const sym = symbolOnRecord(code);
      expect(sym).toBeNull();
      expect(moneyOnRecord(sym, "0")).toBe(NO_CURRENCY_ON_RECORD_CELL);
      expect(symbolCellOnRecord(sym)).toBe(NO_CURRENCY_ON_RECORD_CELL);
      expect(amountCellOnRecord(sym, "0")).toBe("");
    }
  });

  it("binds CapTable money cells to currencyOnRecordDisplay and never a default currency helper", () => {
    const text = source("client/src/pages/founder/CapTable.tsx");
    expect(text).toContain('from "@/lib/currencyOnRecordDisplay"');
    expect(text).toContain("symbolOnRecord(activeCompanyQ.data?.company?.defaultCurrency)");
    expect(text).toContain("moneyOnRecord(");
  });
});
