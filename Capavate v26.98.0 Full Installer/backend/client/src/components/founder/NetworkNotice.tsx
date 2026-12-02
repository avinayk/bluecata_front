/**
 * Partner Integration API hub · Wave 3 · the notice a founder of a network company sees on the dashboard and
 * on the Collective application page (W3_INTERFACES sections 2, 6 and 7; guidance record
 * partner_intake.network.notice).
 *
 * It follows the notices of Waves 1 and 2 (PartnerIntakeProfileNotice.tsx, SponsorshipHeldNotice.tsx). The
 * partner comes from the server answer for this company (GET /api/companies/:id/access-profile, read
 * through useAccessProfile); the title and the sentences come from the guidance record, with the seeded
 * wording of that same record (shared/partnerIntakeGuidance.ts) as the structural fallback while no
 * approved record can be read. The two actions are the lock block's own (AccessLock.tsx).
 *
 * Nothing is rendered, not even a wrapper, unless the answer says the company's effective profile is
 * network: not for a legacy or a full company, not while the answer is loading, not when the read fails and
 * not for a person who is not a member of the company.
 *
 * Dismissal follows the membership notice: it is kept in this browser and lasts for the calendar day it was
 * made on, so the notice returns the next day for as long as the company is on the network offer. A notice
 * that explains a locked page (`dismissible={false}`) cannot be hidden.
 */
import { useState } from "react";
import { useGuidance } from "@/lib/guidance";
import { useAccessProfile } from "@/lib/accessProfile";
import { localDayKey } from "@/components/founder/MembershipNoticeBanner";
import { ACCESS_ACTION_KEYS, AccessActions, accessWorded, useAccessSlots } from "@/components/founder/AccessLock";
import { PARTNER_INTAKE_NETWORK_NOTICE } from "@shared/partnerIntakeGuidance";

/** The button label is the membership notice's own record: every dashboard notice hides until the next day. */
const DISMISS_KEY = "membership.notice.dismiss";
const DISMISS_FALLBACK = "Hide until tomorrow";
const NOTICE_KEYS = [PARTNER_INTAKE_NETWORK_NOTICE.key, DISMISS_KEY, ...ACCESS_ACTION_KEYS] as const;
const DISMISS_PREFIX = "capavate.partnerIntakeNetworkNotice.dismissedOn.";

function readDismissedOn(companyId: string): string | null {
  try { return localStorage.getItem(DISMISS_PREFIX + companyId); } catch { return null; }
}

/** The network notice. `surface` names the page in the test ids. */
export function NetworkNotice({ companyId, surface = "dashboard", dismissible = true }: { companyId: string; surface?: string; dismissible?: boolean }) {
  const [dismissedOn, setDismissedOn] = useState<string | null>(null);
  const reading = useAccessProfile(companyId);
  const facts = reading.status === "network" ? reading : null;
  const g = useGuidance(facts ? NOTICE_KEYS : [], { audience: "founder" });
  const slots = useAccessSlots(companyId, facts);
  if (!facts || g.status === "loading") return null;
  const today = localDayKey();
  if (dismissible && (dismissedOn ?? readDismissedOn(companyId)) === today) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISS_PREFIX + companyId, today); } catch { /* storage unavailable; hidden for this view only */ }
    setDismissedOn(today);
  };
  const record = g.records[PARTNER_INTAKE_NETWORK_NOTICE.key];
  const dismissLabel = g.records[DISMISS_KEY]?.title ?? DISMISS_FALLBACK;
  return (
    <div className="mb-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900" role="status" data-testid={`network-notice-${surface}`}>
      <div className="flex items-start gap-3">
        <div className="flex-1 space-y-2">
          <div className="font-semibold" data-testid={`network-notice-title-${surface}`}>{accessWorded(record?.title, PARTNER_INTAKE_NETWORK_NOTICE.title, slots)}</div>
          <p data-testid={`network-notice-body-${surface}`}>{accessWorded(record?.body, PARTNER_INTAKE_NETWORK_NOTICE.body, slots)}</p>
          <AccessActions surface={`notice-${surface}`} facts={facts} records={g.records} slots={slots} />
        </div>
        {dismissible && (
          <button type="button" className="text-xs underline" onClick={dismiss} data-testid={`button-network-notice-dismiss-${surface}`}>
            {dismissLabel}
          </button>
        )}
      </div>
    </div>
  );
}
