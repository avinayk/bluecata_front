/**
 * MSPV Wave 1 · G1 · W1-20 · the founder membership notice banner (LD-W1-14,
 * LD-W1-43).
 *
 * Shown at the top of every founder page (AppShell slot). It reads
 * GET /api/founder/companies/:companyId/membership-notice and states the end
 * date, the days left, the services that stop when the membership ends and the
 * renew link to the existing billing page. Colour follows the threshold
 * reached. Dismissal lasts for the calendar day it was made on and returns the
 * next day; once the membership has ended the banner cannot be dismissed.
 * Every sentence comes from a guidance record; the service names are the
 * pricing model's stored feature labels.
 */
import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useActiveCompanyId } from "@/lib/useActiveCompany";
import { useGuidance, GUIDANCE_UNAVAILABLE_TEXT, interpolate, type GuidanceResult } from "@/lib/guidance";
import CollapseUnavailableRuns from "@/components/guidance/CollapseUnavailableRuns";
import { formatPeriodEnd } from "@shared/membershipNoticeFormat";
import {
  SponsorshipEndDateSentence, SponsorshipEndedSentence, SponsorshipUnavailableNotice, sponsorshipEndedFor, sponsorshipRunning, useSponsorshipNotice, type SponsorshipNoticeFacts,
} from "@/components/founder/PartnerSponsorshipNotice"; /* Partner API hub W2: a membership a partner includes */

export interface MembershipNoticeView {
  companyId: string;
  state: "current" | "ending" | "ended" | "no_end" | "unavailable";
  periodEnd: string | null;
  daysLeft: number | null;
  threshold: number | null;
  thresholds: number[];
  services: Array<{ key: string; label: string }>;
  renewPath: string;
  dismissible: boolean;
  /**
   * AM-API-58: the end instant of a period a partner funded, only when the company has no access now and the
   * stated period end is the end of that period (then `state` is "ended" and `periodEnd` is this instant).
   * Null in every other case; an answer without the field reads as null.
   */
  sponsoredPeriodEnd?: string | null;
}

const KEYS = [
  "membership.notice.heading",
  "membership.notice.ended",
  "membership.notice.services_intro",
  "membership.notice.new_period",
  "membership.notice.renew_now",
  "membership.notice.dismiss",
] as const;

const DISMISS_PREFIX = "capavate.membershipNotice.dismissedOn.";

/** The local calendar day, so a dismissal returns the next morning. */
export function localDayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function readDismissedOn(companyId: string): string | null {
  try { return localStorage.getItem(DISMISS_PREFIX + companyId); } catch { return null; }
}

/** Tone by how close the end is: ended, the last threshold, an earlier one, or none reached. */
export function noticeTone(n: MembershipNoticeView): "ended" | "final" | "warning" | "neutral" {
  if (n.state === "ended") return "ended";
  if (n.state !== "ending" || n.threshold === null) return "neutral";
  return n.threshold === n.thresholds[n.thresholds.length - 1] ? "final" : "warning";
}

const TONE_CLASS: Record<ReturnType<typeof noticeTone>, string> = {
  ended: "border-rose-300 bg-rose-50 text-rose-950",
  final: "border-orange-300 bg-orange-50 text-orange-950",
  warning: "border-amber-300 bg-amber-50 text-amber-950",
  neutral: "border-slate-200 bg-slate-50 text-slate-900",
};

function text(g: GuidanceResult, key: string, part: "title" | "body", vars: Record<string, string | number>, fallback?: string): string {
  const r = g.records[key];
  if (!r) return fallback ?? GUIDANCE_UNAVAILABLE_TEXT;
  const raw = part === "title" ? r.title : r.body;
  return raw ? interpolate(raw, vars) : GUIDANCE_UNAVAILABLE_TEXT;
}

/**
 * `sponsorship` is the company's sponsorship read (Partner API hub W2). While a partner's sponsorship is
 * running the card adds who includes the membership and until which date, and offers no renew link.
 * `sponsorshipUnavailable` (AM-API-57) says that read gave no usable answer: the renew link is not offered
 * and the unavailable notice stands in its place, because an included membership cannot be ruled out.
 * When the notice says the period that ended is the one a partner funded (`sponsoredPeriodEnd`, AM-API-58) and
 * the sponsorship read says the same end instant, the card adds that the membership the partner included
 * ended on that date; the renew link stays, as the ordinary purchase action.
 */
export function MembershipNoticeCard({ notice, onDismiss, sponsorship, sponsorshipUnavailable }: { notice: MembershipNoticeView; onDismiss?: () => void; sponsorship?: SponsorshipNoticeFacts | null; sponsorshipUnavailable?: boolean }) {
  const g = useGuidance(KEYS, { audience: "founder" });
  if (g.status === "loading") return null;
  const vars = { periodEnd: notice.periodEnd ? formatPeriodEnd(notice.periodEnd) : "", daysLeft: Math.max(0, notice.daysLeft ?? 0) };
  const headKey = notice.state === "ended" ? "membership.notice.ended" : "membership.notice.heading";
  const tone = noticeTone(notice);
  return (
    <div className={`rounded-md border px-4 py-3 text-sm ${TONE_CLASS[tone]}`} role="status" data-testid="membership-notice" data-tone={tone} data-state={notice.state}>
      <div className="flex items-start gap-3">
        <div className="flex-1 space-y-1">
          <CollapseUnavailableRuns />
          <div className="font-semibold" data-testid="membership-notice-title">{text(g, headKey, "title", vars)}</div>
          <p data-testid="membership-notice-body">{text(g, headKey, "body", vars)}</p>
          <SponsorshipEndDateSentence facts={sponsorship} />
          <SponsorshipEndedSentence ended={notice.state === "ended" ? sponsorshipEndedFor(sponsorship, notice.sponsoredPeriodEnd) : null} />
          {notice.services.length > 0 && (
            <div data-testid="membership-notice-services">
              <p>{text(g, "membership.notice.services_intro", "body", vars)}</p>
              <ul className="list-disc pl-5">
                {notice.services.map((s) => <li key={s.key} data-testid={`membership-notice-service-${s.key}`}>{s.label}</li>)}
              </ul>
            </div>
          )}
          <p data-testid="membership-notice-new-period">{text(g, "membership.notice.new_period", "body", vars)}</p>
          {sponsorshipUnavailable ? <SponsorshipUnavailableNotice surface="banner" /> : !sponsorshipRunning(sponsorship) && (
          <Link href={notice.renewPath} className="inline-block font-medium underline" data-testid="link-membership-renew">
            {text(g, "membership.notice.renew_now", "title", vars, "Renew now")}
          </Link>
          )}
        </div>
        {notice.dismissible && onDismiss && (
          <button type="button" className="text-xs underline" onClick={onDismiss} data-testid="button-membership-notice-dismiss">
            {text(g, "membership.notice.dismiss", "title", vars, "Hide until tomorrow")}
          </button>
        )}
      </div>
    </div>
  );
}

export function MembershipNoticeBanner() {
  const companyId = useActiveCompanyId();
  const [dismissedOn, setDismissedOn] = useState<string | null>(() => (companyId ? readDismissedOn(companyId) : null));
  const q = useQuery<MembershipNoticeView>({
    queryKey: ["/api/founder/companies", companyId, "membership-notice"],
    enabled: !!companyId,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiRequest("GET", `/api/founder/companies/${encodeURIComponent(companyId)}/membership-notice`)).json(),
  });
  const n = q.data;
  /* Partner API hub W2: the renew link waits for the sponsorship read, so it is never shown before the answer is known. */
  const sponsorship = useSponsorshipNotice(companyId);
  /* A response that is not a membership notice (no state, no services list) is treated as unavailable, never rendered from guessed fields. */
  if (!companyId || !n || typeof n.state !== "string" || !Array.isArray(n.services) || n.state === "no_end" || n.state === "unavailable") return null;
  if (sponsorship.loading) return null;
  const today = localDayKey();
  const storedDay = dismissedOn ?? readDismissedOn(companyId);
  if (n.dismissible && storedDay === today) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISS_PREFIX + companyId, today); } catch { /* storage unavailable; hidden for this view only */ }
    setDismissedOn(today);
  };
  return (
    <div className="px-6 pt-6 max-w-[1400px] mx-auto">
      <MembershipNoticeCard notice={n} onDismiss={dismiss} sponsorship={sponsorship.facts} sponsorshipUnavailable={sponsorship.unavailable} />
    </div>
  );
}
