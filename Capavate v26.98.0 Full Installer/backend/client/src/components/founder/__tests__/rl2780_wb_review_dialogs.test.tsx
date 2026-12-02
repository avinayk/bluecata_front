/**
 * RL2780 · W-B — the commit review dialog and the Formation founders step helpers.
 * apiRequest is mocked; nothing touches a server or the file system.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiError } from "@/lib/queryClient";
import { CommitReviewDialog, FIGURES_CHANGED_MESSAGE } from "../CommitReviewDialogs";
import { defaultFormationDraft, formationDraftErrors, formationPayload, FORMATION_STEP_INTRO } from "../FormationFoundersStep";
import { confirmCommitReview, previewReply, REVIEW_BINDING_HASH, REVIEW_SIGNED_NAME } from "./reviewDialogDriver";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

afterEach(() => { cleanup(); apiRequestMock.mockReset(); });
const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as unknown as Response;

describe("commit review dialog", () => {
  it("nothing is written until the founder confirms; the commit carries the preview's reference", async () => {
    apiRequestMock.mockImplementation(async (_m: string, _u: string, b: unknown) => json(previewReply(b as never)));
    const onCommit = vi.fn(async () => undefined);
    render(<CommitReviewDialog open onOpenChange={() => undefined} onCommit={onCommit}
      request={{ companyId: "co", roundId: "r", scope: "single", invitationId: "inv", amount: "100.25", shares: "7" }} />);
    expect(await screen.findByTestId("commit-review-row-inv")).toBeTruthy();
    expect(onCommit).not.toHaveBeenCalled();
    expect((screen.getByTestId("commit-review-submit") as HTMLButtonElement).disabled).toBe(true);
    await confirmCommitReview();
    await waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
    expect((onCommit.mock.calls[0] as unknown[])[0]).toEqual({ signedName: REVIEW_SIGNED_NAME, accepted: true, bindingHash: REVIEW_BINDING_HASH });
  });

  it("a figures-changed refusal shows the exact sentence and reloads the figures", async () => {
    let previews = 0;
    apiRequestMock.mockImplementation(async (_m: string, _u: string, b: unknown) => { previews++; return json(previewReply(b as never)); });
    const onCommit = vi.fn(async () => {
      throw new ApiError(409, "changed", "attestation_binding_mismatch", { error: "attestation_binding_mismatch" });
    });
    render(<CommitReviewDialog open onOpenChange={() => undefined} onCommit={onCommit}
      request={{ companyId: "co", roundId: "r", scope: "single", invitationId: "inv", amount: "1", shares: "1" }} />);
    await confirmCommitReview();
    expect((await screen.findByTestId("commit-review-changed")).textContent).toBe(FIGURES_CHANGED_MESSAGE);
    await waitFor(() => expect(previews).toBe(2));
    expect((screen.getByTestId("commit-review-confirm") as HTMLInputElement).checked).toBe(false);
  });
});

describe("Formation founders step helpers", () => {
  it("intro copy is the plain-English sentence from the brief", () => {
    expect(FORMATION_STEP_INTRO).toBe("Your Formation round records who owns the company before any investor. There is no price yet; founders usually pay a nominal amount.");
  });

  it("refuses fractional shares and a missing paid choice; sends figures as typed", () => {
    const d = defaultFormationDraft("Ada Founder", "ada@example.test");
    const h = d.holders[0]!;
    expect(Object.keys(formationDraftErrors(d))).toContain(h.key);
    h.shares = "1000.5"; h.amountMode = ""; h.effectiveIssueDate = "2020-01-02";
    expect(formationDraftErrors(d)[h.key]).toMatch(/whole number/);
    expect(formationDraftErrors(d)[h.key]).toMatch(/what Ada Founder paid/);
    h.shares = "1,000,000"; h.amountMode = "amount"; h.amountPaid = "10.00"; h.nominalPrice = "0.00001";
    expect(formationDraftErrors(d)).toEqual({});
    expect(formationPayload(d).holders[0]).toEqual({
      self: true, name: "Ada Founder", email: "ada@example.test", shares: "1000000",
      amountPaid: "10.00", nominalPrice: "0.00001", effectiveIssueDate: "2020-01-02", vesting: null,
    });
  });
});
