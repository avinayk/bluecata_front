/**
 * STAGED Wave A tests, not executed in preflight.
 * Adopt beside RoundDetail.tsx with confirmation_fixture.tsx as a set.
 * These mounted-consumer tests do not substitute for the required DB/route
 * tests: atomic status change/replay, actor/scope/archive, fault, and the
 * funded/committed reject fence must be independently tested on real routes.
 * Preserve all existing S6 and withdrawn-row assertions unchanged.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useTermSheetStore } from "@/lib/termsheet/store";
import {
  COMPANY, INV, ROUND, SC, circle, fixture, life, mountRound,
  postCalls, resetFixture, response, spies, teardownFixture, toastTitles,
} from "./confirmation_fixture";

beforeEach(resetFixture);
afterEach(teardownFixture);

async function openAndSubmit() {
  fireEvent.click(await screen.findByTestId(`button-confirm-${SC}`));
  fireEvent.change(await screen.findByTestId("input-founder-confirm-name"), { target: { value: "Ada Founder" } });
  fireEvent.click(screen.getByTestId("checkbox-founder-confirm-ack"));
  fireEvent.click(screen.getByTestId("button-founder-confirm-submit"));
}

describe("interest acceptance is not funding or cap-table commit", () => {
  it.each([
    ["intent", true, false, true],
    ["confirmed", false, true, true],
    ["wired", false, false, false],
    ["rejected", false, false, false],
    ["committed", false, false, false],
  ])("%s exposes only eligible row controls", async (status, confirm, funded, withdraw) => {
    fixture.softs = [circle(status)];
    mountRound();
    const row = within(await screen.findByTestId(`row-sc-${SC}`));
    expect(!!row.queryByTestId(`button-confirm-${SC}`)).toBe(confirm);
    expect(!!row.queryByTestId(`button-wire-funded-${SC}`)).toBe(funded);
    expect(!!row.queryByTestId(`button-reject-sc-${SC}`)).toBe(withdraw);
    expect(row.getByTestId(`button-view-${SC}`)).toBeTruthy(); // preserve inspection
  });

  it.each(["funded_queued", "ledger_committed"])(
    "stale intent plus lifecycle %s cannot offer a backwards action",
    async durableState => {
      fixture.lifecycle = [life(durableState)];
      mountRound();
      await screen.findByTestId(`row-sc-${SC}`);
      await waitFor(() => expect(screen.queryByTestId(`button-confirm-${SC}`)).toBeNull());
      expect(screen.queryByTestId(`button-reject-sc-${SC}`)).toBeNull();
    },
  );

  it("stale intent plus a matching funded queue cannot confirm or withdraw, even if lifecycle projection lags", async () => {
    fixture.queue = { entries: [{ invitationId: INV, companyId: COMPANY, roundId: ROUND }], count: 1 };
    mountRound();
    await screen.findByTestId(`row-sc-${SC}`);
    await screen.findByTestId("card-commit-pipeline");
    await waitFor(() => expect(screen.queryByTestId(`button-confirm-${SC}`)).toBeNull());
    expect(screen.queryByTestId(`button-reject-sc-${SC}`)).toBeNull();
  });

  it("stale intent plus a matching committed ledger fact cannot offer backwards actions", async () => {
    fixture.ledger.entries = [{ invitationId: INV, softCircleId: SC, companyId: COMPANY, roundId: ROUND, state: "committed" }];
    mountRound();
    await screen.findByTestId(`row-sc-${SC}`);
    await waitFor(() => expect(screen.queryByTestId(`button-confirm-${SC}`)).toBeNull());
    expect(screen.queryByTestId(`button-reject-sc-${SC}`)).toBeNull();
  });

  it("refused POST keeps dialog open and creates neither local signature nor confirmed event/CRM write", async () => {
    fixture.validate = { status: 409, body: { ok: false, error: "INVALID_SOFT_CIRCLE_STATE" } };
    mountRound();
    await openAndSubmit();
    await waitFor(() => expect(toastTitles().some(s => /could not confirm/i.test(s))).toBe(true));
    expect(screen.getByTestId("button-founder-confirm-submit")).toBeTruthy();
    expect(postCalls("/validate")).toHaveLength(1);
    expect(postCalls("/investor-lifecycle/reconcile")).toHaveLength(0);
    expect(useTermSheetStore.getState().softCircleSigs[SC]).toBeUndefined();
    expect(spies.emit.mock.calls.some(c => c[0]?.type === "softcircle.confirmed")).toBe(false);
  });

  it("confirmed replay acknowledges already-confirmed without a second local signature/event/CRM write", async () => {
    // Race: row was intent at initial GET but another request confirmed it before POST.
    fixture.validate = {
      status: 200,
      body: { ok: true, scId: SC, validated: true, changed: false, replayed: true, softCircle: circle("confirmed") },
    };
    mountRound();
    await openAndSubmit();
    await waitFor(() => expect(toastTitles().some(s => /already confirm/i.test(s))).toBe(true));
    expect(postCalls("/validate")).toHaveLength(1);
    expect(postCalls("/investor-lifecycle/reconcile")).toHaveLength(0);
    expect(useTermSheetStore.getState().softCircleSigs[SC]).toBeUndefined();
    expect(spies.emit.mock.calls.some(c => c[0]?.type === "softcircle.confirmed")).toBe(false);
    expect(toastTitles()).not.toContain("Soft-circle confirmed");
  });

  it("malformed 200 acknowledgement is unknown, never a local success/signature", async () => {
    // A 2xx transport outcome is insufficient; missing explicit changed/replayed
    // and a scoped confirmed row must not fabricate a founder confirmation.
    fixture.validate = { status: 200, body: { ok: true, validated: true, scId: SC } };
    mountRound();
    await openAndSubmit();
    await waitFor(() => expect(toastTitles().some(s => /could not confirm/i.test(s))).toBe(true));
    expect(screen.getByTestId("button-founder-confirm-submit")).toBeTruthy();
    expect(postCalls("/validate")).toHaveLength(1);
    expect(postCalls("/investor-lifecycle/reconcile")).toHaveLength(0);
    expect(toastTitles()).not.toContain("Soft-circle confirmed");
    expect(useTermSheetStore.getState().softCircleSigs[SC]).toBeUndefined();
    expect(spies.emit.mock.calls.some(c => c[0]?.type === "softcircle.confirmed")).toBe(false);
  });

  it("pending POST is single-flight; a changed receipt publishes success only after response", async () => {
    let release!: (r: Response) => void;
    fixture.validate = () => new Promise<Response>(resolve => { release = resolve; });
    mountRound();
    await openAndSubmit();
    const submit = screen.getByTestId("button-founder-confirm-submit");
    fireEvent.click(submit);
    expect(postCalls("/validate")).toHaveLength(1);
    expect(useTermSheetStore.getState().softCircleSigs[SC]).toBeUndefined();
    expect(spies.emit.mock.calls.some(c => c[0]?.type === "softcircle.confirmed")).toBe(false);
    release(response(200, { ok: true, scId: SC, validated: true, changed: true, replayed: false, softCircle: circle("confirmed") }));
    await waitFor(() => expect(toastTitles()).toContain("Soft-circle confirmed"));
    expect(postCalls("/validate")).toHaveLength(1);
    expect(useTermSheetStore.getState().softCircleSigs[SC]).toBeTruthy();
    const confirmed = spies.emit.mock.calls.filter(c => c[0]?.type === "softcircle.confirmed");
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0][1]).toMatchObject({
      companyId: COMPANY, roundId: ROUND, actorId: "u_founder", actorRole: "founder",
    });
  });
});
