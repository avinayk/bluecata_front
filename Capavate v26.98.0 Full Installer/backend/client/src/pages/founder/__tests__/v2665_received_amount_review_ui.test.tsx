/**
 * v26.65.0 #3 — mounted RoundDetail: optional received-amount review in the
 * commit pipeline. AUTHORED, NOT EXECUTED (Main runs it).
 * Reuses the existing confirmation fixture unchanged; only the new review POST
 * is answered here, every other request goes to the fixture's own fetch stub.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import {
  COMPANY, INV, ROUND, calls, circle, fixture, fundedEntry, mountRound, postCalls,
  resetFixture, response, spies, teardownFixture, toastTitles,
} from "./confirmation_fixture";

type ReviewReply = { status: number; body: unknown } | (() => Promise<Response>);
let reviewReply: ReviewReply;
const REVIEW_SUFFIX = `/api/founder/rounds/${ROUND}/funded/${INV}/received-amount`;

beforeEach(() => {
  resetFixture();
  const base = globalThis.fetch;
  reviewReply = { status: 200, body: {} };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "POST" && u === REVIEW_SUFFIX) {
      calls.push({ method, url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return typeof reviewReply === "function" ? reviewReply() : response(reviewReply.status, reviewReply.body);
    }
    return base(url as RequestInfo, init);
  }));
});
afterEach(teardownFixture);

function queueFunded() {
  fixture.softs = [circle("wired")];
  fixture.queue = { entries: [fundedEntry()], count: 1 };
}
const reviewed = (amount: string) => ({
  ok: true, unchanged: false,
  entry: { ...fundedEntry(), amount },
  review: { indicatedAmount: "25008", previousAmount: "25008", receivedAmount: amount, currency: "CAD", auditId: "audit_1" },
});
const queueReads = () => calls.filter(c => c.method === "GET" && c.url.includes("/funded-queue")).length;

async function openEditor(value: string) {
  const btn = await screen.findByTestId(`button-review-received-${INV}`);
  await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(btn);
  const input = screen.getByTestId(`input-received-amount-${INV}`) as HTMLInputElement;
  expect(input.value).toBe("25008");
  fireEvent.change(input, { target: { value } });
  return screen.getByTestId(`button-save-received-${INV}`) as HTMLButtonElement;
}

describe("received-amount review (optional, no new commit gate)", () => {
  it("shows the indication and the recorded amount; a differing amount needs acknowledgement; verified receipt", async () => {
    queueFunded();
    mountRound();
    const row = await screen.findByTestId(`funded-row-${INV}`);
    expect(row.textContent).toMatch(/Indicated:\s*25008 CAD/);
    expect(screen.getByTestId(`funded-amount-${INV}`).textContent).toMatch(/Recorded:\s*25008 CAD/);
    /* No new gate: the existing commit stays available. */
    await waitFor(() => expect((screen.getByTestId("button-commit-funded") as HTMLButtonElement).disabled).toBe(false));
    const save = await openEditor("24000");
    expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    await waitFor(() => expect(save.disabled).toBe(false));
    reviewReply = { status: 200, body: reviewed("24000") };
    const before = queueReads();
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("Received amount recorded"));
    expect(postCalls("/received-amount")).toHaveLength(1);
    expect(postCalls("/received-amount")[0]!.body).toEqual({
      receivedAmount: "24000", currency: "CAD", expectedCurrentAmount: "25008", acknowledgeDifference: true,
    });
    await waitFor(() => expect(queueReads()).toBeGreaterThan(before));
    expect(postCalls("/commit-funded-batch")).toHaveLength(0);
  });

  it("a 200 whose stored amount does not match is an unverified outcome, never success, and is not retried", async () => {
    queueFunded();
    mountRound();
    const save = await openEditor("24000");
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    reviewReply = { status: 200, body: { ...reviewed("24000"), entry: { ...fundedEntry(), amount: "25008" } } };
    const before = queueReads();
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("Review outcome unverified"));
    expect(toastTitles()).not.toContain("Received amount recorded");
    expect(await screen.findByTestId("received-amount-unverified")).toBeTruthy();
    await waitFor(() => expect(queueReads()).toBeGreaterThan(before));
    expect(postCalls("/received-amount")).toHaveLength(1);
  });

  it("a wrong-round receipt is unverified", async () => {
    queueFunded();
    mountRound();
    const save = await openEditor("24000");
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    reviewReply = { status: 200, body: { ...reviewed("24000"), entry: { ...fundedEntry(), amount: "24000", roundId: "rnd_other" } } };
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("Review outcome unverified"));
    expect(toastTitles()).not.toContain("Received amount recorded");
  });

  it("a stale-amount refusal is reported with its own copy and the queue is reread", async () => {
    queueFunded();
    mountRound();
    const save = await openEditor("24000");
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    reviewReply = { status: 409, body: { ok: false, error: "STALE_AMOUNT" } };
    const before = queueReads();
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("Amount not changed"));
    const t = toastCalls().find((v) => v.title === "Amount not changed");
    expect(String(t?.description)).toMatch(/recorded amount changed/i);
    await waitFor(() => expect(queueReads()).toBeGreaterThan(before));
    expect(postCalls("/received-amount")).toHaveLength(1);
  });

  it("while a review is pending the final commit cannot be submitted, and a second save click sends nothing", async () => {
    queueFunded();
    mountRound();
    const save = await openEditor("24000");
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    let release!: (r: Response) => void;
    reviewReply = () => new Promise<Response>((resolve) => { release = resolve; });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(postCalls("/received-amount")).toHaveLength(1);
    const commit = screen.getByTestId("button-commit-funded") as HTMLButtonElement;
    await waitFor(() => expect(commit.disabled).toBe(true));
    fireEvent.click(commit);
    expect(postCalls("/commit-funded-batch")).toHaveLength(0);
    release(response(200, reviewed("24000")));
    await waitFor(() => expect(toastTitles()).toContain("Received amount recorded"));
    expect(postCalls("/commit-funded-batch")).toHaveLength(0);
  });

  it.each([
    ["forged no-op after a differing request", { ok: true, unchanged: true, entry: { ...fundedEntry() } }],
    ["wrong investor", { ...reviewed("24000"), entry: { ...fundedEntry(), amount: "24000", investorId: "someone_else" } }],
    ["changed shares", { ...reviewed("24000"), entry: { ...fundedEntry(), amount: "24000", shares: "12" } }],
  ] as const)("%s is an unverified outcome; editor and draft stay open; not retried", async (_label, body) => {
    queueFunded();
    mountRound();
    const save = await openEditor("24000");
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    reviewReply = { status: 200, body };
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("Review outcome unverified"));
    expect(toastTitles()).not.toContain("Received amount recorded");
    expect(toastTitles()).not.toContain("No change");
    expect((screen.getByTestId(`input-received-amount-${INV}`) as HTMLInputElement).value).toBe("24000");
    expect(postCalls("/received-amount")).toHaveLength(1);
  });

  it("a genuine no-op (requested amount equals the recorded amount) is verified as No change", async () => {
    queueFunded();
    mountRound();
    const save = await openEditor("25008");
    expect(screen.queryByTestId(`checkbox-ack-difference-${INV}`)).toBeNull();
    reviewReply = { status: 200, body: { ok: true, unchanged: true, entry: { ...fundedEntry() } } };
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("No change"));
    expect(toastTitles()).not.toContain("Review outcome unverified");
    expect(postCalls("/received-amount")[0]!.body).toEqual({
      receivedAmount: "25008", currency: "CAD", expectedCurrentAmount: "25008", acknowledgeDifference: false,
    });
  });

  it("difference acknowledgement follows exact decimal equality, as the server does", async () => {
    queueFunded();
    mountRound();
    const save = await openEditor("25008.00");
    /* Exactly equal to the 25008 indication: no acknowledgement. */
    expect(screen.queryByTestId(`checkbox-ack-difference-${INV}`)).toBeNull();
    expect(save.disabled).toBe(false);
    /* Equal as a binary double but not as an exact decimal: acknowledgement required. */
    fireEvent.change(screen.getByTestId(`input-received-amount-${INV}`), { target: { value: "25008.0000000000000001" } });
    expect(Number("25008.0000000000000001")).toBe(25008);
    expect(screen.getByTestId(`checkbox-ack-difference-${INV}`)).toBeTruthy();
    expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByTestId(`checkbox-ack-difference-${INV}`));
    await waitFor(() => expect(save.disabled).toBe(false));
    reviewReply = { status: 200, body: reviewed("25008.0000000000000001") };
    fireEvent.click(save);
    await waitFor(() => expect(toastTitles()).toContain("Received amount recorded"));
    expect((postCalls("/received-amount")[0]!.body as { acknowledgeDifference: boolean }).acknowledgeDifference).toBe(true);
  });

  it.each(["abc", "-5", "0", "1e3", "12."])("invalid input %s is never submittable", async (bad) => {
    queueFunded();
    mountRound();
    const save = await openEditor(bad);
    expect(save.disabled).toBe(true);
    expect(screen.getByTestId(`received-amount-invalid-${INV}`)).toBeTruthy();
    expect(screen.queryByTestId(`checkbox-ack-difference-${INV}`)).toBeNull();
    fireEvent.click(save);
    expect(postCalls("/received-amount")).toHaveLength(0);
  });

  it("a compliance hold disables the review control", async () => {
    queueFunded();
    fixture.ledger.complianceHold = true;
    mountRound();
    await screen.findByTestId("banner-compliance-hold");
    const btn = await screen.findByTestId(`button-review-received-${INV}`);
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(btn);
    expect(screen.queryByTestId(`input-received-amount-${INV}`)).toBeNull();
    expect(postCalls("/received-amount")).toHaveLength(0);
  });

  it("queue rows for another round or without a string amount render no review control", async () => {
    fixture.softs = [circle("wired")];
    fixture.queue = { entries: [{ ...fundedEntry(), roundId: "rnd_other" }, { invitationId: "inv_x", roundId: ROUND, companyId: COMPANY, amountMinor: 100, currency: "CAD" }], count: 2 };
    mountRound();
    await screen.findByTestId("card-commit-pipeline");
    await waitFor(() => expect(calls.some(c => c.method === "GET" && c.url.includes("/funded-queue"))).toBe(true));
    expect(screen.queryByTestId("funded-amount-review")).toBeNull();
  });
});

function toastCalls(): Array<{ title?: string; description?: unknown }> {
  return spies.toast.mock.calls.map((c) => c[0] as { title?: string; description?: unknown });
}
