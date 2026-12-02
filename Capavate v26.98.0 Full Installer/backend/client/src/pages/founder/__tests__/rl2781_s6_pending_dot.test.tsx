/**
 * RL2781 · S6 (A4, A-D11) — the mounted RoundDetail soft-circle tab dot lights
 * only for a soft circle awaiting the founder: intent / confirmed, or wired with
 * no committed funding row (kind absent or funding_commit) on the ledger the
 * page already reads. Wired-and-committed, lapsed and rejected never light it.
 * Before RL2781 every row whose status was not "committed" lit it — and the
 * server never writes "committed", so a round that recorded money kept the dot.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { COMPANY, INV, ROUND, calls, circle, fixture, mountRound, resetFixture, teardownFixture } from "./confirmation_fixture";

beforeEach(resetFixture);
afterEach(teardownFixture);

const committed = (kind?: string) => ({ companyId: COMPANY, roundId: ROUND, invitationId: INV, state: "committed", shares: "1000", ...(kind ? { kind } : {}) });
async function dot(status: string, entries: Array<Record<string, unknown>>) {
  fixture.softs = [circle(status)];
  fixture.ledger = { entries, complianceHold: false, verified: { ok: true } };
  mountRound();
  await screen.findByTestId("tab-soft");
  await waitFor(() => expect(calls.some((c) => c.url.startsWith("/api/founder/captable/ledger"))).toBe(true));
  await waitFor(() => expect(screen.getByTestId("tab-soft").textContent).toContain("Soft-circle book (1)"));
  return () => screen.queryByLabelText("pending confirmations");
}

describe("RL2781 S6 — pending dot", () => {
  it("wired with a committed funding_commit row → no dot", async () => {
    const q = await dot("wired", [committed("funding_commit")]);
    await waitFor(() => expect(q()).toBeNull());
  });
  it("wired with a committed row without kind (legacy) → no dot", async () => {
    const q = await dot("wired", [committed()]);
    await waitFor(() => expect(q()).toBeNull());
  });
  it("wired with nothing committed → dot", async () => {
    const q = await dot("wired", []);
    expect(q()).not.toBeNull();
  });
  it("intent → dot; confirmed → dot", async () => {
    expect((await dot("intent", []))()).not.toBeNull();
    teardownFixture(); resetFixture();
    expect((await dot("confirmed", []))()).not.toBeNull();
  });
  it("lapsed or rejected → no dot", async () => {
    expect((await dot("lapsed", []))()).toBeNull();
    teardownFixture(); resetFixture();
    expect((await dot("rejected", []))()).toBeNull();
  });
});
