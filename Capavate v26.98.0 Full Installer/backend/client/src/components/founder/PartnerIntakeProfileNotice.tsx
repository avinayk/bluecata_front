/**
 * Partner Integration API hub · Wave 1 · the profile notice on the founder's Company page (addendum 4.7,
 * guidance records partner_intake.profile.notice and partner_intake.profile.notice_choices).
 *
 * A company that an intake partner set up shows who set it up and on which date, and asks the founder to
 * review the details. It is shown while the server says the details are still to review (`needsReview`: no
 * form of the company has been saved yet) or while a form choice is still to make. The form choices still
 * to make are a second paragraph, shown only when there is at least one. The facts come from the server
 * answer for this company; the title and the sentences come from the two guidance records, with the seeded
 * wording of those same records (shared/partnerIntakeGuidance.ts) as the structural fallback while no
 * approved record can be read. Any member of the company is answered, a co-founder who joined included.
 *
 * Nothing is rendered, not even a wrapper, for a company that is not an intake company (404), while the
 * answer is loading, when the read fails (401, 503 or anything else), when the answer is not `ok: true`
 * with a partner name, a readable date and a list of form choices, or when the details are reviewed and no
 * form choice is left. A sentence with a gap in it is never shown: an approved record that names a fact
 * this notice does not fill gives way to the seeded wording.
 *
 * Dismissal follows the membership notice: it is kept in this browser and lasts for the calendar day it was
 * made on, so the notice returns the next day for as long as the server says it is due. There is no other
 * way to end it: the first saved form does.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useGuidance, interpolate } from "@/lib/guidance";
import { localDayKey } from "@/components/founder/MembershipNoticeBanner";
import {
  PARTNER_INTAKE_PROFILE_NOTICE, PARTNER_INTAKE_PROFILE_NOTICE_CHOICES, partnerIntakeDate, partnerIntakeFormChoices,
} from "@shared/partnerIntakeGuidance";

/** The server answer for an intake company (GET /api/companies/:id/partner-intake-notice, 200). */
export interface PartnerIntakeProfileNoticeView {
  ok: true;
  partnerName: string;
  /** The instant the partner set the company up, as an ISO string. */
  setUpAt: string;
  /** True until a form of the company's details has been saved for the first time. */
  needsReview: boolean;
  /** The request field names of the form choices left to the founder, for example "company.sector". */
  pendingChoices: string[];
}

/** The button label is the membership notice's own record: both notices hide until the next day. */
const DISMISS_KEY = "membership.notice.dismiss";
const DISMISS_FALLBACK = "Hide until tomorrow";
const KEYS = [PARTNER_INTAKE_PROFILE_NOTICE.key, PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.key, DISMISS_KEY] as const;

const DISMISS_PREFIX = "capavate.partnerIntakeProfileNotice.dismissedOn.";

export function partnerIntakeProfileNoticePath(companyId: string): string {
  return `/api/companies/${encodeURIComponent(companyId)}/partner-intake-notice`;
}

function readDismissedOn(companyId: string): string | null {
  try { return localStorage.getItem(DISMISS_PREFIX + companyId); } catch { return null; }
}

/**
 * The facts the notice states, or null when it is not to be shown: the partner or the date cannot be read,
 * the form choices are not a list, or the details are reviewed and no form choice is left. `list` is empty
 * when no form choice is left; only `needsReview: true` itself is read as still to review.
 */
export function partnerIntakeProfileNoticeSlots(answer: unknown): { partner: string; date: string; list: string } | null {
  if (typeof answer !== "object" || answer === null) return null;
  const { ok, partnerName, setUpAt, needsReview, pendingChoices } = answer as Partial<Record<keyof PartnerIntakeProfileNoticeView, unknown>>;
  if (ok !== true || typeof partnerName !== "string" || typeof setUpAt !== "string" || !Array.isArray(pendingChoices)) return null;
  const partner = partnerName.trim();
  const date = partnerIntakeDate(setUpAt);
  const list = partnerIntakeFormChoices(pendingChoices.filter((name): name is string => typeof name === "string"));
  return partner && date && (needsReview === true || list) ? { partner, date, list } : null;
}

const UNFILLED_SLOT = /\{[A-Za-z][A-Za-z0-9_]*\}/;

/** The approved wording with its facts filled in, or the seeded wording when there is none or a fact it names is not filled. */
function worded(approved: string | null | undefined, seeded: string, facts: Readonly<Record<string, string>>): string {
  const filled = approved ? interpolate(approved, facts) : "";
  return filled && !UNFILLED_SLOT.test(filled) ? filled : interpolate(seeded, facts);
}

export function PartnerIntakeProfileNotice({ companyId }: { companyId: string }) {
  const [dismissedOn, setDismissedOn] = useState<string | null>(null);
  const q = useQuery<unknown>({
    queryKey: ["/api/companies", companyId, "partner-intake-notice"],
    enabled: !!companyId,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiRequest("GET", partnerIntakeProfileNoticePath(companyId))).json(),
  });
  const slots = q.isSuccess ? partnerIntakeProfileNoticeSlots(q.data) : null;
  const g = useGuidance(slots ? KEYS : [], { audience: "founder" });
  if (!slots || g.status === "loading") return null;
  const today = localDayKey();
  if ((dismissedOn ?? readDismissedOn(companyId)) === today) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISS_PREFIX + companyId, today); } catch { /* storage unavailable; hidden for this view only */ }
    setDismissedOn(today);
  };
  const record = g.records[PARTNER_INTAKE_PROFILE_NOTICE.key];
  /* The notice itself states the partner and the date; the form choices have their own record. */
  const facts = { partner: slots.partner, date: slots.date };
  const title = worded(record?.title, PARTNER_INTAKE_PROFILE_NOTICE.title, facts);
  const body = worded(record?.body, PARTNER_INTAKE_PROFILE_NOTICE.body, facts);
  const choices = slots.list
    ? worded(g.records[PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.key]?.body, PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.body, slots)
    : null;
  const dismissLabel = g.records[DISMISS_KEY]?.title ?? DISMISS_FALLBACK;
  return (
    <div className="mb-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900" role="status" data-testid="partner-intake-profile-notice">
      <div className="flex items-start gap-3">
        <div className="flex-1 space-y-1">
          <div className="font-semibold" data-testid="partner-intake-profile-notice-title">{title}</div>
          <p data-testid="partner-intake-profile-notice-body">{body}</p>
          {choices && <p data-testid="partner-intake-profile-notice-choices">{choices}</p>}
        </div>
        <button type="button" className="text-xs underline" onClick={dismiss} data-testid="button-partner-intake-profile-notice-dismiss">
          {dismissLabel}
        </button>
      </div>
    </div>
  );
}
