/**
 * MSPV Wave 1 · W1-15 · the guidance keys and refusal mapping shared by every bank details screen.
 */
import { ApiError } from "@/lib/queryClient";
import type { GuidanceResult } from "@/lib/guidance";
import { humanizeMachineKey } from "@/lib/partnerDisplay";

export const BANK_STATUS_KEYS = ["pending_confirmation", "active", "superseded", "expired"] as const;

/** The seeded titles of the four bank status records (migrations/0278), used
 *  only when the approved record is not available, so the screen reads the
 *  same before and after approval. */
export const BANK_STATUS_LABELS: Record<(typeof BANK_STATUS_KEYS)[number], string> = {
  pending_confirmation: "Waiting",
  active: "In use",
  superseded: "Replaced",
  expired: "Expired",
};

/** The label for a bank status: the approved record's title, then the seeded
 *  title, then a plain-words reading of an unknown value. Never the raw key. */
export function bankStatusLabel(guidance: GuidanceResult, status: string): string {
  const approved = guidance.records[`bank_detail.status.${status}`]?.title;
  if (approved) return approved;
  const seeded = (BANK_STATUS_LABELS as Record<string, string | undefined>)[status];
  return seeded ?? humanizeMachineKey(status);
}

export const BANK_GUIDANCE_KEYS = [
  "bank_detail.what",
  "bank_detail.why",
  "bank_detail.how_stored",
  "bank_detail.masked",
  "bank_detail.second_confirmation",
  "bank_detail.expiry",
  "bank_detail.pending_expiry",
  "bank_detail.empty",
  "bank_detail.confirmed",
  "bank_detail.replaced",
  "bank_detail.partner.what",
  "bank_detail.partner.pending_investors",
  "bank_detail.admin.what",
  "bank_detail.key_missing",
  "bank_detail.error.same_actor",
  "bank_detail.error.second_confirmation_required",
  "bank_detail.error.invalid",
  "bank_detail.error.not_found",
  "bank_detail.error.not_pending",
  "bank_detail.error.unavailable",
  ...BANK_STATUS_KEYS.map((s) => `bank_detail.status.${s}`),
] as const;

export interface BankDetailRow {
  id: string;
  subjectKind: string;
  subjectId: string;
  country: string;
  currency: string;
  maskedDisplay: string;
  status: string;
  createdBy: string;
  createdAt: string;
  confirmedBy: string | null;
  confirmedAt: string | null;
  supersededAt: string | null;
}

export function bankRefusalKey(e: unknown): string {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    if (typeof key === "string") return key;
  }
  return "bank_detail.error.unavailable";
}
