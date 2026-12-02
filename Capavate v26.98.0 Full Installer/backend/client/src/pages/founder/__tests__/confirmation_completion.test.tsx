/**
 * STAGED Wave B mounted tests, not executed in preflight.
 * RoundDetail-only consumer checks; the real CAD SAFE batch engine, priced
 * regression, permissions, rollback and vehicle census require separate tests.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  COMPANY, INV, ROUND, SC, calls, circle, fixture, fundedEntry, life, mountRound, postCalls,
  resetFixture, response, spies, teardownFixture, toastTitles,
} from "./confirmation_fixture";
/* RL2780 · W-B — Commit and Record funds received now open a review dialog
   before any write; these tests go through it and keep their assertions. */
import { confirmCommitReview, confirmFundsReview } from "@/components/founder/__tests__/reviewDialogDriver";

beforeEach(resetFixture);
afterEach(teardownFixture);

const funded = () => ({ invitationId: INV, softCircleId: SC, roundId: ROUND, companyId: COMPANY, amountMinor: 2_500_800, currency: "CAD" });
function queueOne() { fixture.queue = { entries: [funded()], count: 1 }; }
function stageCount(stage: string) {
  return within(screen.getByTestId(`stage-${stage}`)).getByText(/^\d+$/).textContent;
}

describe("funded is not committed; completion is round-scoped", () => {
  it("company-wide ledger entries from five other rounds never inflate this round; queued CAD SAFE remains uncommitted", async () => {
    queueOne();
    fixture.ledger.entries = Array.from({ length: 5 }, (_, n) =>
      ({ id: `other_${n}`, state: "committed", companyId: COMPANY, roundId: `rnd_other_${n}`, currency: "CAD" }));
    mountRound();
    await screen.findByTestId("card-commit-pipeline");
    await waitFor(() => expect(stageCount("funded")).toBe("1"));
    expect(stageCount("committed")).toBe("0");
    expect(screen.getByTestId("card-commit-pipeline").textContent).toMatch(/Ledger entries:\s*0/);
    expect((screen.getByTestId("button-commit-funded") as HTMLButtonElement).disabled).toBe(false);
  });

  it("empty ledger plus queued money says awaiting commit rather than 'no funded entries'", async () => {
    queueOne();
    mountRound();
    await waitFor(() => expect(stageCount("funded")).toBe("1"));
    const card = screen.getByTestId("card-commit-pipeline");
    expect(card.textContent).toMatch(/awaiting commit|waiting to commit/i);
    expect(card.textContent).not.toMatch(/No funded entries yet/i);
    expect(stageCount("committed")).toBe("0");
  });

  it.each(["queue", "ledger", "hold"] as const)(
    "%s unavailable/held never enables a financial POST", async condition => {
      queueOne();
      if (condition === "queue") fixture.queueStatus = 503;
      if (condition === "ledger") fixture.ledgerStatus = 503;
      if (condition === "hold") fixture.ledger.complianceHold = true;
      mountRound();
      const btn = await screen.findByTestId("button-commit-funded");
      // Wait for the relevant read to settle rather than merely passing on the initial loading state.
      await waitFor(() => expect(calls.some(c =>
        c.method === "GET" && c.url.includes(condition === "queue" ? "/funded-queue" : "/ledger"))).toBe(true));
      if (condition === "hold") await screen.findByTestId("banner-compliance-hold");
      await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(true));
      fireEvent.click(btn);
      expect(postCalls("/commit-funded-batch")).toHaveLength(0);
      if (condition !== "hold") {
        await waitFor(() => expect(screen.getByTestId("card-commit-pipeline").textContent)
          .toMatch(/unavailable|retry|could not load/i), { timeout: 10_000 });
      }
    },
  );

  it("malformed 2xx receipt is unknown outcome, not success or zero; authoritative queue and ledger are reread", async () => {
    queueOne();
    // Committed count without a matching entry is not an auditable receipt.
    fixture.commit = { status: 200, body: { ok: true, committedCount: 1, entries: [] } };
    mountRound();
    const btn = await screen.findByTestId("button-commit-funded");
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    const reads = (path: string) => calls.filter(c => c.method === "GET" && c.url.includes(path)).length;
    const beforeQueue = reads("/funded-queue");
    const beforeLedger = reads("/ledger");
    fireEvent.click(btn);
    await confirmCommitReview();
    await waitFor(() => expect(postCalls("/commit-funded-batch")).toHaveLength(1));
    await waitFor(() => expect(reads("/funded-queue")).toBeGreaterThan(beforeQueue));
    await waitFor(() => expect(reads("/ledger")).toBeGreaterThan(beforeLedger));
    expect(toastTitles()).not.toContain("Funded entries committed");
    expect(toastTitles()).not.toContain("No funded entries");
    expect(postCalls("/investor-lifecycle/reconcile")).toHaveLength(0);
    expect(
      `${toastTitles().join(" ")} ${screen.getByTestId("card-commit-pipeline").textContent}`,
    ).toMatch(/unverified|unknown|could not verify/i);
    // After authoritative reread a retry policy may re-enable; never assert
    // indefinite disabling or falsely claim server rollback from this mock.
  });

  it("matching count but wrong-round commit receipt is unknown, with no CRM write or success claim", async () => {
    queueOne();
    fixture.commit = { status: 200, body: { ok: true, committedCount: 1,
      entries: [{ invitationId: INV, roundId: "rnd_other", companyId: COMPANY, state: "committed" }] } };
    mountRound();
    const btn = await screen.findByTestId("button-commit-funded");
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn);
    await confirmCommitReview();
    await waitFor(() => expect(toastTitles()).toContain("Commit outcome unverified"));
    expect(toastTitles()).not.toContain("Funded entries committed");
    expect(postCalls("/commit-funded-batch")).toHaveLength(1);
    expect(postCalls("/investor-lifecycle/reconcile")).toHaveLength(0);
  });

  it("queued row's Review final commit control navigates to the existing pipeline without a POST", async () => {
    queueOne();
    fixture.softs = [circle("wired")];
    fixture.lifecycle = [life("funded_queued")];
    mountRound();
    const review = await screen.findByTestId(`button-review-commit-${SC}`);
    fireEvent.click(review);
    const pipeline = screen.getByTestId("card-commit-pipeline");
    expect(pipeline.id).toBe("round-commit-pipeline");
    expect(document.activeElement).toBe(pipeline);
    expect(postCalls("/commit-funded-batch")).toHaveLength(0);
    expect(postCalls("/wire-funded")).toHaveLength(0);
  });

  it("second click while commit pending cannot submit a duplicate financial request", async () => {
    queueOne();
    let release!: (r: Response) => void;
    fixture.commit = () => new Promise<Response>(resolve => { release = resolve; });
    mountRound();
    const btn = await screen.findByTestId("button-commit-funded");
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn);
    await confirmCommitReview({ times: 2 });
    await waitFor(() => expect(postCalls("/commit-funded-batch")).toHaveLength(1));
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    release(response(200, { ok: true, committedCount: 0, entries: [] }));
    await waitFor(() => expect(postCalls("/commit-funded-batch")).toHaveLength(1));
  });
});

async function clickWire() {
  fireEvent.click(await screen.findByTestId(`button-wire-funded-${SC}`));
  await confirmFundsReview();
}
const wirePosts = () => postCalls("/funds-received");
const reconcilePosts = () => postCalls("/investor-lifecycle/reconcile");
const fundingReads = (path: string) => calls.filter(c => c.method === "GET" && c.url.includes(path)).length;
async function expectUnverifiedWire(title: RegExp, initial: Record<string, number>) {
  await waitFor(() => expect(toastTitles().some(s => title.test(s))).toBe(true));
  await waitFor(() => expect(fundingReads("/funded-queue")).toBeGreaterThan(initial.queue));
  await waitFor(() => expect(fundingReads("/ledger")).toBeGreaterThan(initial.ledger));
  await waitFor(() => expect(fundingReads("/investor-lifecycle")).toBeGreaterThan(initial.lifecycle));
  await waitFor(() => expect(fundingReads("/soft-circles")).toBeGreaterThan(initial.soft));
  expect(wirePosts()).toHaveLength(1);
  expect(reconcilePosts()).toHaveLength(0);
  expect(toastTitles()).not.toContain("Wire funded");
  expect(toastTitles()).not.toContain("Failed to mark funded");
  expect(toastTitles().join(" ")).not.toMatch(/rolled back/i);
  expect(spies.emit.mock.calls.some(c => c[0]?.type === "round.updated" && c[0]?.payload?.entityId === SC)).toBe(false);
}
function beforeFundingReads() {
  return {
    queue: fundingReads("/funded-queue"), ledger: fundingReads("/ledger"),
    lifecycle: fundingReads("/investor-lifecycle"), soft: fundingReads("/soft-circles"),
  };
}

describe("wire receipt is proof of queueing only, never cap-table commit", () => {
  it("M1 shared observers use real company+round URLs; verified wire reveals queue 1 and enables final commit", async () => {
    fixture.softs = [circle("confirmed")];
    fixture.wire = async () => {
      fixture.queue = { entries: [fundedEntry()], count: 1 };
      fixture.softs = [circle("wired")];
      fixture.lifecycle = [life("funded_queued")];
      return response(200, { ok: true, entry: fundedEntry() });
    };
    mountRound();
    const btn = await screen.findByTestId("button-commit-funded");
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(true));
    await clickWire();
    await waitFor(() => expect(toastTitles()).toContain("Wire funded"));
    await waitFor(() => expect(stageCount("funded")).toBe("1"));
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByTestId("commit-reads-unavailable")).toBeNull();
    for (const [fragment, expected] of [
      ["/funded-queue", `/api/founder/captable/funded-queue?companyId=${COMPANY}&roundId=${ROUND}`],
      ["/ledger", `/api/founder/captable/ledger?companyId=${COMPANY}&roundId=${ROUND}`],
    ] as const) {
      const urls = calls.filter(c => c.method === "GET" && c.url.includes(fragment)).map(c => c.url);
      expect(urls.length).toBeGreaterThan(1);
      expect(urls.every(u => u === expected)).toBe(true);
    }
    expect(postCalls("/commit-funded-batch")).toHaveLength(0);
  });

  it("M1 confirmed interest invalidates the exact soft-circle and lifecycle URLs, with no funding POST", async () => {
    fixture.validate = async () => {
      fixture.softs = [circle("confirmed")];
      fixture.lifecycle = [life("confirmed")];
      return response(200, { ok: true, validated: true, scId: SC,
        changed: true, replayed: false, softCircle: circle("confirmed") });
    };
    mountRound();
    fireEvent.click(await screen.findByTestId(`button-confirm-${SC}`));
    fireEvent.change(await screen.findByTestId("input-founder-confirm-name"), { target: { value: "Ada Founder" } });
    fireEvent.click(screen.getByTestId("checkbox-founder-confirm-ack"));
    const beforeSoft = fundingReads("/soft-circles");
    const beforeLifecycle = fundingReads("/investor-lifecycle");
    fireEvent.click(screen.getByTestId("button-founder-confirm-submit"));
    await waitFor(() => expect(toastTitles()).toContain("Soft-circle confirmed"));
    await waitFor(() => expect(fundingReads("/soft-circles")).toBeGreaterThan(beforeSoft));
    await waitFor(() => expect(fundingReads("/investor-lifecycle")).toBeGreaterThan(beforeLifecycle));
    expect(calls.filter(c => c.method === "GET" && c.url.includes("/soft-circles"))
      .every(c => c.url === `/api/rounds/${ROUND}/soft-circles`)).toBe(true);
    expect(calls.filter(c => c.method === "GET" && c.url.includes("/investor-lifecycle"))
      .every(c => c.url === `/api/founder/rounds/${ROUND}/investor-lifecycle`)).toBe(true);
    expect(postCalls("/wire-funded")).toHaveLength(0);
    expect(postCalls("/commit-funded-batch")).toHaveLength(0);
  });

  const badReplies = [
    ["B-1 missing entry", { ok: true }],
    ["B-2 wrong invitation", { ok: true, entry: { ...fundedEntry(), invitationId: "inv_not_this_investor" } }],
    ["B-3 wrong round", { ok: true, entry: { ...fundedEntry(), roundId: "rnd_not_this_round" } }],
    ["B-3 wrong company", { ok: true, entry: { ...fundedEntry(), companyId: "co_not_this_company" } }],
  ] as const;
  it.each(badReplies)("%s: 200 cannot publish funded success or CRM", async (_label, body) => {
    fixture.softs = [circle("confirmed")];
    fixture.wire = { status: 200, body };
    mountRound();
    await screen.findByTestId(`button-wire-funded-${SC}`);
    const before = beforeFundingReads();
    await clickWire();
    await expectUnverifiedWire(/funding outcome unverified/i, before);
  });

  it("B-4 lost response TypeError: unknown, reads refreshed, never automatically resent", async () => {
    fixture.softs = [circle("confirmed")];
    fixture.wire = async () => { throw new TypeError("Failed to fetch"); };
    mountRound();
    await screen.findByTestId(`button-wire-funded-${SC}`);
    const before = beforeFundingReads();
    await clickWire();
    await expectUnverifiedWire(/funding outcome unverified/i, before);
  });

  it("B-5 wired-state refusal is neutral already-recorded, not a false financial failure", async () => {
    fixture.softs = [circle("confirmed")]; // initial display lags server state
    fixture.wire = { status: 400, body: { ok: false, error: "INVALID_SOFT_CIRCLE_STATE", status: "wired" } };
    mountRound();
    await screen.findByTestId(`button-wire-funded-${SC}`);
    const before = beforeFundingReads();
    await clickWire();
    await expectUnverifiedWire(/funding already recorded/i, before);
  });

  it("B-6 synchronous click lock prevents a second wire POST while first response is pending", async () => {
    fixture.softs = [circle("confirmed")];
    let release!: (r: Response) => void;
    fixture.wire = () => new Promise<Response>(resolve => { release = resolve; });
    mountRound();
    const btn = await screen.findByTestId(`button-wire-funded-${SC}`);
    fireEvent.click(btn);
    await confirmFundsReview({ times: 2 });
    // Both presses stay in the same tick. React Query starts mutationFn in a
    // microtask, so wait for the first POST instead of asserting too early.
    await waitFor(() => expect(wirePosts()).toHaveLength(1));
    release(response(200, { ok: true, entry: fundedEntry() }));
    await waitFor(() => expect(toastTitles()).toContain("Wire funded"));
    expect(wirePosts()).toHaveLength(1);
  });

  it.each(["safe_post", "preferred"] as const)(
    "B-7 %s accepts a matched real-shape queued entry with shares '0' without claiming a committed position",
    async instrument => {
      fixture.round.instrument = instrument;
      fixture.softs = [circle("confirmed")];
      fixture.wire = { status: 200, body: { ok: true, entry: fundedEntry("0") } };
      mountRound();
      await clickWire();
      await waitFor(() => expect(toastTitles()).toContain("Wire funded"));
      expect(wirePosts()).toHaveLength(1);
      expect(reconcilePosts()).toHaveLength(1);
      const successToast = spies.toast.mock.calls.find(c => (c[0] as { title?: string })?.title === "Wire funded")?.[0] as { description?: string } | undefined;
      expect(successToast?.description).toMatch(/funded queue/i);
      expect(successToast?.description).not.toMatch(/committed|issued/i);
      expect(postCalls("/commit-funded-batch")).toHaveLength(0);
    },
  );
});
