/**
 * Partner Integration API hub · Wave 2 · the dashboard notice while a company's included membership is held
 * for a check (W2_INTERFACES section 6; guidance record partner_intake.sponsorship.held).
 *
 * It follows the profile notice of Wave 1 (PartnerIntakeProfileNotice.tsx). The partner comes from the
 * server answer for this company (GET /api/companies/:id/sponsorship-notice, read through
 * useSponsorshipNotice); the title and the sentence come from the guidance record, with the seeded wording
 * of that same record (shared/partnerIntakeGuidance.ts) as the structural fallback while no approved record
 * can be read. The reason for the hold is Capavate's to resolve and is not shown to the founder.
 *
 * Nothing is rendered, not even a wrapper, unless the answer says the sponsorship is `held`: not for a
 * company without a sponsorship (404), not while the answer is loading, not when the read fails, and not
 * for a sponsorship that is running, ended or revoked.
 *
 * Dismissal follows the membership notice: it is kept in this browser and lasts for the calendar day it was
 * made on, so the notice returns the next day for as long as the server says the sponsorship is held.
 */
import { useState } from "react";
import { useGuidance } from "@/lib/guidance";
import { localDayKey } from "@/components/founder/MembershipNoticeBanner";
import { sponsorshipWorded, useSponsorshipNotice } from "@/components/founder/PartnerSponsorshipNotice";
import { PARTNER_INTAKE_SPONSORSHIP_HELD } from "@shared/partnerIntakeGuidance";

/** The button label is the membership notice's own record: both notices hide until the next day. */
const DISMISS_KEY = "membership.notice.dismiss";
const DISMISS_FALLBACK = "Hide until tomorrow";
const HELD_KEYS = [PARTNER_INTAKE_SPONSORSHIP_HELD.key, DISMISS_KEY] as const;
const DISMISS_PREFIX = "capavate.partnerSponsorshipHeldNotice.dismissedOn.";

function readDismissedOn(companyId: string): string | null {
  try { return localStorage.getItem(DISMISS_PREFIX + companyId); } catch { return null; }
}

/** The dashboard notice while the company's sponsorship is held for a check. */
export function SponsorshipHeldNotice({ companyId }: { companyId: string }) {
  const [dismissedOn, setDismissedOn] = useState<string | null>(null);
  const { facts } = useSponsorshipNotice(companyId);
  const held = facts?.state === "held" ? facts : null;
  const g = useGuidance(held ? HELD_KEYS : [], { audience: "founder" });
  if (!held || g.status === "loading") return null;
  const today = localDayKey();
  if ((dismissedOn ?? readDismissedOn(companyId)) === today) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISS_PREFIX + companyId, today); } catch { /* storage unavailable; hidden for this view only */ }
    setDismissedOn(today);
  };
  const slots = { partner: held.partner };
  const record = g.records[PARTNER_INTAKE_SPONSORSHIP_HELD.key];
  const dismissLabel = g.records[DISMISS_KEY]?.title ?? DISMISS_FALLBACK;
  return (
    <div className="mb-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900" role="status" data-testid="sponsorship-held-notice">
      <div className="flex items-start gap-3">
        <div className="flex-1 space-y-1">
          <div className="font-semibold" data-testid="sponsorship-held-notice-title">{sponsorshipWorded(record?.title, PARTNER_INTAKE_SPONSORSHIP_HELD.title, slots)}</div>
          <p data-testid="sponsorship-held-notice-body">{sponsorshipWorded(record?.body, PARTNER_INTAKE_SPONSORSHIP_HELD.body, slots)}</p>
        </div>
        <button type="button" className="text-xs underline" onClick={dismiss} data-testid="button-sponsorship-held-notice-dismiss">
          {dismissLabel}
        </button>
      </div>
    </div>
  );
}
