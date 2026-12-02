/**
 * RL2780 · W-B — shared test driver for the review dialogs that now sit in
 * front of every commit and every "Record funds received" write. Existing
 * mounted tests click the action, then call one of these to go through the
 * review (figures load → type name → tick "I confirm these figures" → submit),
 * so their request-byte and receipt assertions stay as they were.
 */
import { expect } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";

export const REVIEW_SIGNED_NAME = "Ada Founder";
export const REVIEW_BINDING_HASH = "bh_test_fixture";

/** Fill the commit review and press "Add to the cap table" (`times` presses). */
export async function confirmCommitReview(opts: { times?: number } = {}): Promise<HTMLButtonElement> {
  await screen.findByTestId("commit-review-figures");
  fireEvent.change(screen.getByTestId("commit-review-name"), { target: { value: REVIEW_SIGNED_NAME } });
  fireEvent.click(screen.getByTestId("commit-review-confirm"));
  const submit = screen.getByTestId("commit-review-submit") as HTMLButtonElement;
  await waitFor(() => expect(submit.disabled).toBe(false));
  for (let i = 0; i < (opts.times ?? 1); i++) fireEvent.click(submit);
  return submit;
}

/** Fill the funds review with the committed amount unchanged and submit. */
export async function confirmFundsReview(opts: { times?: number } = {}): Promise<HTMLButtonElement> {
  await screen.findByTestId("funds-received-dialog");
  fireEvent.change(screen.getByTestId("funds-received-name"), { target: { value: REVIEW_SIGNED_NAME } });
  fireEvent.click(screen.getByTestId("funds-received-confirm"));
  const submit = screen.getByTestId("funds-received-submit") as HTMLButtonElement;
  await waitFor(() => expect(submit.disabled).toBe(false));
  for (let i = 0; i < (opts.times ?? 1); i++) fireEvent.click(submit);
  return submit;
}

/** A commit-preview answer echoing the single-commit request (or the given items). */
export function previewReply(req: { scope?: string; invitationId?: string; amount?: string; shares?: string } | undefined,
  items?: Array<{ invitationId: string; investorId?: string; amount: string; currency?: string; shares: string }>) {
  const list = items ?? (req?.invitationId ? [{ invitationId: req.invitationId, amount: req.amount ?? "0", shares: req.shares ?? "0" }] : []);
  return {
    ok: true, bindingHash: REVIEW_BINDING_HASH, scope: req?.scope ?? "batch", roundCurrency: null, pricePerShare: null,
    attestationRequired: true,
    items: list.map((it) => ({ investorId: it.investorId ?? "", currency: it.currency ?? "", pricePerShare: null, fundedAt: null, lockedShares: null, ...it })),
  };
}

export const expectedCommitAttestation = { signedName: REVIEW_SIGNED_NAME, accepted: true, bindingHash: REVIEW_BINDING_HASH };
