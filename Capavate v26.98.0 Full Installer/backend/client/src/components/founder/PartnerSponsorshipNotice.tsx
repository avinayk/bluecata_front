/**
 * Partner Integration API hub · Wave 2 · what a founder is told about a membership a partner includes
 * (W2_INTERFACES section 6; guidance records partner_intake.sponsorship.end_date,
 * partner_intake.sponsorship.held, partner_intake.sponsorship.unavailable and
 * partner_intake.sponsorship.ended).
 *
 *   useSponsorshipNotice(companyId)   the facts of GET /api/companies/:id/sponsorship-notice, whether the
 *                                     read is still under way, and whether it gave no usable answer.
 *   <SponsorshipEndDateBlock />       Settings (billing) and the plan page: who includes the membership
 *                                     and until which date, while the sponsorship is running.
 *   <SponsorshipEndDateSentence />    the same sentence inside the membership notice banner.
 *   <SponsorshipUnavailableNotice />  what stands where a payment control would be when the read gave no
 *                                     usable answer (AM-API-57).
 *   <SponsorshipEndedSentence />      inside the membership notice banner: the period the partner funded
 *                                     ended on its date (AM-API-58).
 *   <SponsorshipEndedBlock />         the same fact above the checkout action of the plan page.
 *
 * The dashboard notice for a held sponsorship is SponsorshipHeldNotice.tsx, which reads through the same
 * hook. This file imports nothing from the membership notice banner, which imports it.
 *
 * The facts come from the server answer for this company; the title and the sentences come from the
 * guidance records named above, with the seeded wording of those same records (shared/partnerIntakeGuidance.ts) as the
 * structural fallback while no approved record can be read. The answer carries no amount, and nothing here
 * shows one.
 *
 * The read has three outcomes (AM-API-57). Present: a 200 answer that is `ok: true` with a partner name and
 * one of the four states. Confirmed absent: 404, the server's answer for a company without a sponsorship.
 * Unavailable: everything else (401, 503, any other status, a network failure, a request paused because the
 * browser is offline, a body that cannot be read, a 200 body that is not such an answer, and an `active`
 * answer without a readable end instant). An unavailable read is never taken as proof that there is no
 * sponsorship: the two places that offer a payment control show the unavailable notice in its place.
 *
 * The end date block renders nothing, not even a wrapper, for a company without a sponsorship (404), while
 * the answer is loading, when the read is unavailable, or when the sponsorship is not running. A sponsorship
 * is running only while its state is `active` and its end instant
 * is still ahead: from the end instant on, every page is the ordinary page again, whether or not the
 * hourly job has written `ended` yet. A sentence with a gap in it is never shown: an approved record that
 * names a fact this notice does not fill gives way to the seeded wording.
 *
 * The end is a fact that is kept (AM-API-58): from the end instant on the facts say `ended`, with the partner
 * and the end date, whether the state is already `ended` or still `active` with its end instant behind. That
 * fact is shown only where the membership notice of the company says that the period that ended is the one a
 * partner funded (`sponsoredPeriodEnd`, the same instant as the sponsorship's end), so a company with its own
 * paid membership is never told that anything ended. The ordinary purchase action stays beside it. A revoked
 * sponsorship and an ended one without a readable end instant say nothing.
 *
 * A payment control must not be reachable while a sponsorship is running, so the two places that offer one
 * (the checkout action of the plan page and the renew link of the membership notice) wait for this read:
 * `loading` is true from the moment the request leaves until it is answered or fails, and false when no
 * request is made (no company) or the browser is offline and the request is paused.
 */
import { onlineManager, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useGuidance, interpolate } from "@/lib/guidance";
import {
  PARTNER_INTAKE_SPONSORSHIP_END_DATE,
  PARTNER_INTAKE_SPONSORSHIP_ENDED,
  PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE,
  partnerIntakeSponsorshipEndDateSlots,
  partnerIntakeSponsorshipHeldSlots,
} from "@shared/partnerIntakeGuidance";

/** The server answer for a company with a sponsorship (GET /api/companies/:id/sponsorship-notice, 200). */
export interface SponsorshipNoticeView {
  ok: true;
  partnerName: string;
  /** The state of the company's latest sponsorship: `active`, `held`, `ended` or `revoked`. */
  state: string;
  startsAt: string | null;
  endsAt: string | null;
}

/**
 * What a page acts on: a running sponsorship with its partner and end date, a held one with its partner, or
 * one whose period has ended with its partner, its end date and its end instant.
 */
export type SponsorshipNoticeFacts =
  | { state: "active"; partner: string; endDate: string }
  | { state: "held"; partner: string }
  | { state: "ended"; partner: string; endDate: string; endsAt: string };

export function sponsorshipNoticePath(companyId: string): string {
  return `/api/companies/${encodeURIComponent(companyId)}/sponsorship-notice`;
}

/**
 * The facts of an answer, or null when there is nothing to say: the answer is not `ok: true`, the partner
 * cannot be read, the state is `revoked` or unknown, or an `active` or `ended` sponsorship has no readable
 * end instant. An `active` sponsorship whose end instant is not ahead of `now` has ended, as an `ended` one has.
 */
export function sponsorshipNoticeFacts(answer: unknown, now: number = Date.now()): SponsorshipNoticeFacts | null {
  if (typeof answer !== "object" || answer === null) return null;
  const { ok, partnerName, state, endsAt } = answer as Partial<Record<keyof SponsorshipNoticeView, unknown>>;
  if (ok !== true || typeof partnerName !== "string") return null;
  const partner = partnerName.trim();
  if (!partner) return null;
  if (state === "held") return { state: "held", ...partnerIntakeSponsorshipHeldSlots({ partner }) };
  if ((state !== "active" && state !== "ended") || typeof endsAt !== "string") return null;
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end)) return null;
  const slots = partnerIntakeSponsorshipEndDateSlots({ partner, endsAt });
  if (!slots.endDate) return null;
  return state === "active" && end > now ? { state: "active", ...slots } : { state: "ended", ...slots, endsAt };
}

const NOTICE_STATES: readonly string[] = ["active", "held", "ended", "revoked"];

/**
 * True when a 200 body is an answer of the route: `ok: true`, a partner name, one of the four states and,
 * for `active`, an end instant that reads as a date. Anything else, an empty object included, is not an
 * answer, and the read is unavailable (AM-API-57).
 */
export function sponsorshipNoticeReadable(answer: unknown): boolean {
  if (typeof answer !== "object" || answer === null) return false;
  const { ok, partnerName, state, endsAt } = answer as Partial<Record<keyof SponsorshipNoticeView, unknown>>;
  if (ok !== true || typeof partnerName !== "string" || !partnerName.trim()) return false;
  if (typeof state !== "string" || !NOTICE_STATES.includes(state)) return false;
  if (state !== "active") return true;
  return typeof endsAt === "string" && Number.isFinite(Date.parse(endsAt)) && partnerIntakeSponsorshipEndDateSlots({ partner: partnerName, endsAt }).endDate !== "";
}

export interface SponsorshipNoticeRead {
  /** The facts, or null while loading, on 404, when the read is unavailable and when there is nothing to say. */
  facts: SponsorshipNoticeFacts | null;
  /** True while the first answer for this company is on its way. */
  loading: boolean;
  /**
   * True when the read gave no usable answer: neither a readable notice nor the 404 of a company without a
   * sponsorship. Whether a partner includes the membership is then not known, and no payment control is offered.
   */
  unavailable: boolean;
}

/** The sponsorship read of a company. No request is made without a company, and a failed read is not repeated. */
export function useSponsorshipNotice(companyId: string): SponsorshipNoticeRead {
  const q = useQuery<unknown>({
    queryKey: ["/api/companies", companyId, "sponsorship-notice"],
    enabled: !!companyId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => (await apiRequest("GET", sponsorshipNoticePath(companyId))).json(),
  });
  if (q.isSuccess) {
    return sponsorshipNoticeReadable(q.data)
      ? { facts: sponsorshipNoticeFacts(q.data), loading: false, unavailable: false }
      : { facts: null, loading: false, unavailable: true };
  }
  /* 404 is the server's answer for a company without a sponsorship (apiRequest throws an error that carries
     the status); any other failure is no answer. */
  if (q.isError) return { facts: null, loading: false, unavailable: (q.error as { status?: unknown } | null)?.status !== 404 };
  if (q.isLoading) return { facts: null, loading: true, unavailable: false };
  /* No request is made without a company. A request that is paused because the browser is offline never left: no answer. */
  return { facts: null, loading: false, unavailable: q.isPaused === true };
}

/** True while a sponsorship is running: the one condition under which a page offers no payment control. */
export function sponsorshipRunning(facts: SponsorshipNoticeFacts | null | undefined): boolean {
  return facts?.state === "active";
}

const UNFILLED_SLOT = /\{[A-Za-z][A-Za-z0-9_]*\}/;

/** The approved wording with its facts filled in, or the seeded wording when there is none or a fact it names is not filled. */
export function sponsorshipWorded(approved: string | null | undefined, seeded: string, facts: Readonly<Record<string, string>>): string {
  const filled = approved ? interpolate(approved, facts) : "";
  return filled && !UNFILLED_SLOT.test(filled) ? filled : interpolate(seeded, facts);
}

const END_DATE_KEYS = [PARTNER_INTAKE_SPONSORSHIP_END_DATE.key] as const;

/** The title and the sentence of the end date record for a running sponsorship, or null while the record is being read. */
function useEndDateWording(facts: SponsorshipNoticeFacts | null | undefined): { title: string; body: string } | null {
  const running = facts?.state === "active" ? facts : null;
  const g = useGuidance(running ? END_DATE_KEYS : [], { audience: "founder" });
  if (!running || g.status === "loading") return null;
  const slots = { partner: running.partner, endDate: running.endDate };
  const record = g.records[PARTNER_INTAKE_SPONSORSHIP_END_DATE.key];
  return {
    title: sponsorshipWorded(record?.title, PARTNER_INTAKE_SPONSORSHIP_END_DATE.title, slots),
    body: sponsorshipWorded(record?.body, PARTNER_INTAKE_SPONSORSHIP_END_DATE.body, slots),
  };
}

/**
 * The disclosure block of Settings (billing) and of the plan page. `surface` names the page in the test ids.
 * `facts` is handed in by a page that already read them (the plan page decides its checkout on the same
 * read); without it the block reads them itself.
 */
export function SponsorshipEndDateBlock({ companyId, surface, facts }: { companyId: string; surface: "settings" | "subscribe"; facts?: SponsorshipNoticeFacts | null }) {
  const own = useSponsorshipNotice(facts === undefined ? companyId : "");
  const wording = useEndDateWording(facts === undefined ? own.facts : facts);
  if (!wording) return null;
  return (
    <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900" role="status" data-testid={`sponsorship-end-date-${surface}`}>
      <div className="font-semibold" data-testid={`sponsorship-end-date-${surface}-title`}>{wording.title}</div>
      <p className="mt-1" data-testid={`sponsorship-end-date-${surface}-body`}>{wording.body}</p>
    </div>
  );
}

/** The end date sentence inside the membership notice banner, for a running sponsorship. */
export function SponsorshipEndDateSentence({ facts }: { facts: SponsorshipNoticeFacts | null | undefined }) {
  const wording = useEndDateWording(facts);
  if (!wording) return null;
  return <p data-testid="membership-notice-sponsorship">{wording.body}</p>;
}

const UNAVAILABLE_KEYS = [PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE.key] as const;

/**
 * AM-API-57: what stands where the checkout action (the plan page) or the renew link (the membership notice)
 * would be when the sponsorship read gave no usable answer. It names no partner and no date, because none is
 * known. The wording is the approved record, or the seeded wording of the same record while no approved
 * record can be read. `surface` names the place in the test ids.
 */
export function SponsorshipUnavailableNotice({ surface }: { surface: "subscribe" | "banner" }) {
  const g = useGuidance(UNAVAILABLE_KEYS, { audience: "founder" });
  /* Offline, the record read is paused and never answers: the seeded wording is shown rather than an empty place. */
  if (g.status === "loading" && onlineManager.isOnline()) return null;
  const record = g.records[PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE.key];
  const title = sponsorshipWorded(record?.title, PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE.title, {});
  const body = sponsorshipWorded(record?.body, PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE.body, {});
  if (surface === "banner") {
    return (
      <div role="status" data-testid="sponsorship-unavailable-banner">
        <div className="font-medium" data-testid="sponsorship-unavailable-banner-title">{title}</div>
        <p data-testid="sponsorship-unavailable-banner-body">{body}</p>
      </div>
    );
  }
  return (
    <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900" role="status" data-testid="sponsorship-unavailable-subscribe">
      <div className="font-semibold" data-testid="sponsorship-unavailable-subscribe-title">{title}</div>
      <p className="mt-1" data-testid="sponsorship-unavailable-subscribe-body">{body}</p>
    </div>
  );
}

/** The facts of an ended sponsorship, as the ended wording needs them. */
export type SponsorshipEndedFacts = Extract<SponsorshipNoticeFacts, { state: "ended" }>;

/**
 * AM-API-58: the ended sponsorship a place may speak of, or null. `sponsoredPeriodEnd` is the field of the
 * company's membership notice: an instant only when the company has no access now and the period that ended
 * is the one a partner funded. The facts are returned only when that instant is the end instant of this
 * sponsorship; in every other case (the company has its own membership, the notice could not be read, the
 * two reads speak of different periods) there is nothing to say.
 */
export function sponsorshipEndedFor(facts: SponsorshipNoticeFacts | null | undefined, sponsoredPeriodEnd: unknown): SponsorshipEndedFacts | null {
  if (facts?.state !== "ended" || typeof sponsoredPeriodEnd !== "string") return null;
  const stated = Date.parse(sponsoredPeriodEnd);
  return Number.isFinite(stated) && stated === Date.parse(facts.endsAt) ? facts : null;
}

const ENDED_KEYS = [PARTNER_INTAKE_SPONSORSHIP_ENDED.key] as const;

/** The title and the sentence of the ended record, or null when there is nothing to say or the record is being read. */
function useEndedWording(ended: SponsorshipEndedFacts | null): { title: string; body: string } | null {
  const g = useGuidance(ended ? ENDED_KEYS : [], { audience: "founder" });
  /* Offline, the record read is paused and never answers: the seeded wording is shown. */
  if (!ended || (g.status === "loading" && onlineManager.isOnline())) return null;
  const slots = { partner: ended.partner, endDate: ended.endDate };
  const record = g.records[PARTNER_INTAKE_SPONSORSHIP_ENDED.key];
  return {
    title: sponsorshipWorded(record?.title, PARTNER_INTAKE_SPONSORSHIP_ENDED.title, slots),
    body: sponsorshipWorded(record?.body, PARTNER_INTAKE_SPONSORSHIP_ENDED.body, slots),
  };
}

/**
 * The ended sentence inside the membership notice banner, after the banner's own sentence. `ended` is what
 * sponsorshipEndedFor answered for the notice the banner shows. The renew link of the banner stays.
 */
export function SponsorshipEndedSentence({ ended }: { ended: SponsorshipEndedFacts | null }) {
  const wording = useEndedWording(ended);
  if (!wording) return null;
  return <p data-testid="membership-notice-sponsorship-ended">{wording.body}</p>;
}

/**
 * The ended block of the plan page, directly above the checkout action, which is unchanged. The plan page is
 * shown outside the founder shell, so the membership notice banner is not on it; this block reads the same
 * membership notice (the banner's address and cache entry), and only for a sponsorship whose period has
 * ended. It renders nothing, not even a wrapper, in every other case and when that read gives no answer.
 */
export function SponsorshipEndedBlock({ companyId, facts }: { companyId: string; facts: SponsorshipNoticeFacts | null | undefined }) {
  const candidate = facts?.state === "ended" ? facts : null;
  const notice = useQuery<unknown>({
    queryKey: ["/api/founder/companies", companyId, "membership-notice"],
    enabled: !!companyId && candidate !== null,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiRequest("GET", `/api/founder/companies/${encodeURIComponent(companyId)}/membership-notice`)).json(),
  });
  const stated = typeof notice.data === "object" && notice.data !== null ? (notice.data as { sponsoredPeriodEnd?: unknown }).sponsoredPeriodEnd : null;
  const wording = useEndedWording(sponsorshipEndedFor(candidate, stated));
  if (!wording) return null;
  return (
    <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900" role="status" data-testid="sponsorship-ended-subscribe">
      <div className="font-semibold" data-testid="sponsorship-ended-subscribe-title">{wording.title}</div>
      <p className="mt-1" data-testid="sponsorship-ended-subscribe-body">{wording.body}</p>
    </div>
  );
}
