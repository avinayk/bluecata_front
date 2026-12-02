/**
 * W-SHADIE 3a (bulk CSV) — the bulk-import path is aligned to the same 7-day
 * default as the two dialogs.
 *
 * This route does NOT call createInvitation; it computes its own expiry and
 * inserts directly, so the `?? 14` reasoning that covers the other paths does
 * not apply here. It was a genuine third behaviour: server-set 14 days while
 * the dialog copy promised 30.
 *
 * GUARDRAIL: the server's `?? 14` OMISSION fallbacks in roundInvitationsStore
 * are deliberately NOT changed — waveC3_invite_preview_and_round_name.test.ts
 * depends on the 14-day render when expiryDays is omitted.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const BULK_SRC = readFileSync(
  resolve(__dirname, "../../../../../server/lib/bulkInvitationsRoutes.ts"),
  "utf8",
);

const STORE_SRC = readFileSync(
  resolve(__dirname, "../../../../../server/roundInvitationsStore.ts"),
  "utf8",
);

const DETAIL_SRC = readFileSync(
  resolve(__dirname, "../RoundDetail.tsx"),
  "utf8",
);

describe("RL2780 A3 — bulk CSV honours the chosen expiry or the configured default (was a hard-coded 7)", () => {
  it("resolves the batch and per-row expiry through the one validator and stores the chosen value", () => {
    expect(BULK_SRC).toContain("resolveInvitationExpiryDays(body.expiryDays, { requireExplicit: true })");
    expect(BULK_SRC).toContain("readInvitationExpiryDefaultDays()");
    expect(BULK_SRC).toContain("Date.now() + days * 24 * 60 * 60 * 1000");
    expect(BULK_SRC).not.toMatch(/\b7 \* 24\b/);
  });
  it("email copy (html + text) says the same number of days as the stored expiry", () => {
    expect(BULK_SRC).toContain("This invitation expires in ${r.expiryDays}");
    expect(BULK_SRC).not.toMatch(/expires in 7 days/);
  });
  it("the bulk dialog no longer promises 7 days; it shows the configured default and sends the chosen value", () => {
    expect(DETAIL_SRC).not.toMatch(/default 7-day/);
    expect(DETAIL_SRC).toContain("the default is {serverInviteExpiryDefault} days");
    expect(DETAIL_SRC).toContain("select-bulk-expiry");
    expect(DETAIL_SRC).toContain("{ invitations, expiryDays: bulkDays }");
  });
});

describe("RL2780 A3 — createInvitation default", () => {
  it("reads the configured default instead of a literal 14 (waveC3 still sees 14 because the seeded default is 14)", () => {
    expect(STORE_SRC).toContain("plusDaysIso(effectiveExpiryDays)");
    expect(STORE_SRC).toContain("readInvitationExpiryDefaultDays()");
    expect(STORE_SRC).not.toContain("args.expiryDays ?? 14");
  });
});
