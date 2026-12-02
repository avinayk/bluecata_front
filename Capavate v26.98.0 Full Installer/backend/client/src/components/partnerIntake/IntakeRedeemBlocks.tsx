/**
 * Partner Integration API hub · Wave 1 · what the redeem page adds for a founder whose company was set up by a
 * partner (addendum 4.4).
 *
 *   <IntakeConsentBlock />      the statement of what the partner shared, the one required checkbox (the partner
 *                               can see whether the founder has claimed the company, its onboarding status and
 *                               claim date, and whether its membership is active), and the link to the decline page.
 *   <IntakeInvitationEnded />   the sentence shown when the server says the invitation has ended.
 *   <IntakeSponsorshipConsentBlock />
 *                               Wave 2: the further required checkbox shown only while a membership the partner
 *                               includes is waiting for the founder (the preview then carries `sponsorship`):
 *                               the term, that it starts today, the date it ends and that it does not renew by
 *                               itself. Never an amount. A company with a network plan or no plan carries no
 *                               `sponsorship`, and the block is not rendered. AM-API-55: when the preview
 *                               says the sponsorship wording could not be read (`wordingUnavailable: true`),
 *                               the block shows the held explanation (partner_intake.sponsorship.held) in
 *                               place of the agreement, with no checkbox; no third agreement is asked for or
 *                               sent, and the claim goes ahead.
 *
 * Both are rendered only for an intake invitation; every other invitation renders the redeem page as before and
 * makes no extra request. Every sentence is a guidance record of addendum 4.7. A founder who is claiming has no
 * account yet and cannot read the records, so the answer the page already fetched for the token carries the
 * wording (`wording`: the approved record of each key with its version, else the seeded wording with version
 * null). That is what is shown. Only when an answer carried no wording does the block read the records itself,
 * with the seeded wording of shared/partnerIntakeGuidance.ts as the last fallback. The block reports the
 * version of the consent sentence on screen (null for the seeded wording), which the page sends with the claim
 * so the server records the hash of exactly what was displayed.
 */
import { useEffect } from "react";
import { Link } from "wouter";
import { Checkbox } from "@/components/ui/checkbox";
import { guidanceBody, guidanceTitle, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import {
  PARTNER_INTAKE_CLAIM_ENDED,
  PARTNER_INTAKE_CONSENT_COFOUNDERS,
  PARTNER_INTAKE_CONSENT_LINKAGE_STATUS,
  PARTNER_INTAKE_CONSENT_REQUIRED,
  PARTNER_INTAKE_CONSENT_SHARED,
  PARTNER_INTAKE_CONSENT_SPONSORSHIP,
  PARTNER_INTAKE_DECLINE_CONFIRM,
  PARTNER_INTAKE_SPONSORSHIP_HELD,
  partnerIntakeDate,
  partnerIntakeSponsorshipConsentSlots,
  partnerIntakeSponsorshipHeldSlots,
  partnerIntakeServedWording,
  partnerIntakeSharedFacts,
  type PartnerIntakeGuidanceSeed,
  type PartnerIntakeWording,
  type PartnerIntakeWordingMap,
} from "@shared/partnerIntakeGuidance";

/**
 * The name shown for the team role of an invitation on the redeem page (AM-API-36). The stored role word is
 * never shown. A role the page does not know, or none, reads "Team member": that is the role the server gives
 * such an invitation when it is accepted.
 */
const TEAM_ROLE_LABELS: Readonly<Record<string, string>> = {
  owner: "Founder",
  co_founder: "Co-founder",
  admin: "Administrator",
  member: "Team member",
  viewer: "Viewer",
};

export function teamRoleLabel(role: unknown): string {
  return typeof role === "string" && Object.prototype.hasOwnProperty.call(TEAM_ROLE_LABELS, role) ? TEAM_ROLE_LABELS[role] : TEAM_ROLE_LABELS.member;
}

/** The intake facts the redeem preview carries for the founder of an intake company. */
export interface IntakeRedeemView {
  partnerDisplayName: string;
  companyName: string;
  sharedFields: string[];
  /** How many co-founders the partner named; absent or zero when it named none. */
  coFounderCount?: number;
  agreementVersion: string;
  agreementDate: string;
  claimDeadlineAt: string;
  /** The sentences of the consent block as the server holds them now. */
  wording?: PartnerIntakeWordingMap | null;
  /** Wave 2: present only while a membership the partner includes is waiting for the founder. */
  sponsorship?: IntakeSponsorshipView | null;
}

/** The membership a partner includes, as the preview carries it. It never carries an amount. */
export interface IntakeSponsorshipView {
  planCode: string;
  displayName: string;
  sponsoredTermMonths: number;
  /** The instant the term would end if the founder accepted now. Sent back with the claim exactly as received. */
  endsAtIfAcceptedToday: string;
  wording?: PartnerIntakeWording | null;
  /**
   * AM-API-55: present, and `true`, only when the server could not read the sponsorship wording; `wording` is
   * then null. The founder is asked for no sponsorship agreement and the membership is held after the claim.
   */
  wordingUnavailable?: true;
  /**
   * AM-API-55: with `wordingUnavailable`, the held explanation (partner_intake.sponsorship.held) as the server
   * holds it, with its slots unfilled; absent when the server could not read that record either.
   */
  heldWording?: PartnerIntakeWording | null;
}

/** AM-API-55: true when the preview says the sponsorship wording could not be read. */
export function intakeSponsorshipWordingUnavailable(intake: IntakeRedeemView | null | undefined): boolean {
  const s = intake?.sponsorship;
  return !!s && typeof s === "object" && s.wordingUnavailable === true;
}

const UNFILLED_SLOT = /\{[A-Za-z][A-Za-z0-9_]*\}/;

/**
 * AM-API-55: the held explanation shown in place of the agreement: the wording the preview carried with the
 * partner's name filled in, else the seeded wording of the same record. A sentence with a gap in it is never
 * shown: served wording that names a fact this page does not fill gives way to the seeded wording.
 */
export function intakeSponsorshipHeldExplanation(intake: IntakeRedeemView): { title: string; body: string } {
  const slots = partnerIntakeSponsorshipHeldSlots({ partner: intake.partnerDisplayName });
  const served = partnerIntakeServedWording({ [PARTNER_INTAKE_SPONSORSHIP_HELD.key]: intake.sponsorship?.heldWording }, PARTNER_INTAKE_SPONSORSHIP_HELD.key);
  const worded = (approved: string | undefined, seeded: string) => {
    const filled = approved ? interpolate(approved, slots) : "";
    return filled && !UNFILLED_SLOT.test(filled) ? filled : interpolate(seeded, slots);
  };
  return { title: worded(served?.title, PARTNER_INTAKE_SPONSORSHIP_HELD.title), body: worded(served?.body, PARTNER_INTAKE_SPONSORSHIP_HELD.body) };
}

/**
 * The sponsorship of a preview when it can be shown in full: a term of whole months above zero and an end
 * instant that reads as a date. Anything else is null, and no sponsorship agreement is shown or sent. A
 * sponsorship whose wording the server could not read is null here too (AM-API-55): there is no sentence to
 * agree to, so no agreement is asked for or sent.
 */
export function intakeSponsorshipOf(intake: IntakeRedeemView | null | undefined): IntakeSponsorshipView | null {
  const s = intake?.sponsorship;
  if (!s || typeof s !== "object") return null;
  if (s.wordingUnavailable === true) return null;
  if (!Number.isInteger(s.sponsoredTermMonths) || s.sponsoredTermMonths < 1) return null;
  if (typeof s.endsAtIfAcceptedToday !== "string" || partnerIntakeDate(s.endsAtIfAcceptedToday) === "") return null;
  return s;
}

/** The sponsorship consent sentence on screen: what the preview carried, else the seeded wording (version null). */
export function intakeSponsorshipWording(sponsorship: IntakeSponsorshipView): PartnerIntakeWording {
  return (
    partnerIntakeServedWording({ [PARTNER_INTAKE_CONSENT_SPONSORSHIP.key]: sponsorship.wording }, PARTNER_INTAKE_CONSENT_SPONSORSHIP.key) ?? {
      title: PARTNER_INTAKE_CONSENT_SPONSORSHIP.title,
      body: PARTNER_INTAKE_CONSENT_SPONSORSHIP.body,
      version: null,
    }
  );
}

/**
 * What the founder agrees to, as one string: the term, the end date as printed and the version of the wording.
 * A tick counts only for the text it was made under; when any of the three changes the box reads unticked.
 */
export function intakeSponsorshipShownAs(sponsorship: IntakeSponsorshipView): string {
  const slots = partnerIntakeSponsorshipConsentSlots({ partner: "", months: sponsorship.sponsoredTermMonths, endsAt: sponsorship.endsAtIfAcceptedToday });
  return [slots.months, slots.endDate, String(intakeSponsorshipWording(sponsorship).version)].join("|");
}

/**
 * The wording on screen for a key: what the token-bound answer carried; else the guidance record this visitor
 * could read; else the seeded wording. `version` is null whenever the seeded wording is on screen.
 */
export function intakeWordingOnScreen(served: unknown, g: GuidanceResult, seed: PartnerIntakeGuidanceSeed): PartnerIntakeWording {
  const fromAnswer = partnerIntakeServedWording(served, seed.key);
  if (fromAnswer) return fromAnswer;
  const record = g.status === "ready" ? g.records[seed.key] : undefined;
  return {
    title: guidanceTitle(g, seed.key, seed.title),
    body: guidanceBody(g, seed.key, seed.body),
    version: record ? record.version : null,
  };
}

/** What the page sends with the claim. */
export interface IntakeConsentBody {
  linkage: true;
  status: true;
  shownVersion: number | null;
  /** Wave 2: sent only while a membership the partner includes is waiting for the founder. */
  sponsorship?: true;
  /** The version of the approved sponsorship sentence on screen, or null for the seeded wording. */
  sponsorshipShownVersion?: number | null;
  /** The end instant the page printed the end date from: the preview's `endsAtIfAcceptedToday`, as received. */
  sponsorshipShownEndsAt?: string;
}

/** The sponsorship part of what the page sends with the claim; nothing when no sponsorship is on screen. */
export function intakeSponsorshipConsentFields(intake: IntakeRedeemView | null | undefined): Pick<IntakeConsentBody, "sponsorship" | "sponsorshipShownVersion" | "sponsorshipShownEndsAt"> {
  const sponsorship = intakeSponsorshipOf(intake);
  if (!sponsorship) return {};
  return {
    sponsorship: true,
    sponsorshipShownVersion: intakeSponsorshipWording(sponsorship).version,
    sponsorshipShownEndsAt: sponsorship.endsAtIfAcceptedToday,
  };
}

export const PARTNER_INVITATION_DECLINE_PAGE = "/auth/partner-invitation/decline";

export function declinePageHref(token: string): string {
  return `${PARTNER_INVITATION_DECLINE_PAGE}?token=${encodeURIComponent(token)}`;
}

const CONSENT_KEYS = [
  PARTNER_INTAKE_CONSENT_SHARED.key,
  PARTNER_INTAKE_CONSENT_LINKAGE_STATUS.key,
  PARTNER_INTAKE_CONSENT_REQUIRED.key,
  PARTNER_INTAKE_DECLINE_CONFIRM.key,
  PARTNER_INTAKE_CONSENT_COFOUNDERS.key,
] as const;

export interface IntakeConsentBlockProps {
  intake: IntakeRedeemView;
  token: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** True once the founder tried to continue without the agreement. */
  showRequired: boolean;
  /** Told the version of the approved consent sentence on screen, or null for the seeded wording. */
  onShownVersion: (version: number | null) => void;
}

export function IntakeConsentBlock({ intake, token, checked, onCheckedChange, showRequired, onShownVersion }: IntakeConsentBlockProps) {
  /* No request is made when the preview carried the wording, which it does for every intake invitation. */
  const g = useGuidance(intake.wording ? [] : CONSENT_KEYS);
  const shared = intakeWordingOnScreen(intake.wording, g, PARTNER_INTAKE_CONSENT_SHARED);
  const consent = intakeWordingOnScreen(intake.wording, g, PARTNER_INTAKE_CONSENT_LINKAGE_STATUS);
  const required = intakeWordingOnScreen(intake.wording, g, PARTNER_INTAKE_CONSENT_REQUIRED);
  const decline = intakeWordingOnScreen(intake.wording, g, PARTNER_INTAKE_DECLINE_CONFIRM);
  /* AM-API-32: the co-founders the partner named are listed with what was shared, and the founder is told that
     taking the account over sends their invitations. */
  const coFounderCount = Number.isInteger(intake.coFounderCount) && (intake.coFounderCount as number) > 0 ? (intake.coFounderCount as number) : 0;
  const cofounders = intakeWordingOnScreen(intake.wording, g, PARTNER_INTAKE_CONSENT_COFOUNDERS);
  const shownVersion = consent.version;
  useEffect(() => { onShownVersion(shownVersion); }, [shownVersion, onShownVersion]);

  const partner = intake.partnerDisplayName;
  const sharedVars = {
    partner,
    sharedFacts: partnerIntakeSharedFacts(intake.sharedFields, coFounderCount),
    agreementVersion: intake.agreementVersion,
    agreementDate: partnerIntakeDate(intake.agreementDate),
  };
  const consentVars = { partner, company: intake.companyName };

  return (
    <div className="rounded-md border border-black/10 bg-muted/30 p-4 text-sm space-y-3" data-testid="intake-consent-block">
      <div data-testid="intake-consent-shared">
        <p className="font-medium" data-testid="intake-consent-shared-title">
          {interpolate(shared.title, sharedVars)}
        </p>
        <p className="mt-1 text-muted-foreground" data-testid="intake-consent-shared-body">
          {interpolate(shared.body, sharedVars)}
        </p>
        {coFounderCount > 0 ? (
          <p className="mt-1 text-muted-foreground" data-testid="intake-consent-cofounders">
            {interpolate(cofounders.body, consentVars)}
          </p>
        ) : null}
      </div>
      <div data-testid="intake-consent-agreement">
        <p className="font-medium" data-testid="intake-consent-title">
          {interpolate(consent.title, consentVars)}
        </p>
        <label className="mt-1 flex items-start gap-2 cursor-pointer" data-testid="intake-consent-label">
          <Checkbox
            checked={checked}
            onCheckedChange={(v) => onCheckedChange(v === true)}
            aria-required="true"
            className="mt-0.5 h-5 w-5 border-2 border-[hsl(158_64%_32%)] bg-white shadow-sm ring-1 ring-[hsl(158_64%_32%)]/25 data-[state=checked]:bg-[hsl(158_64%_32%)] data-[state=checked]:border-[hsl(158_64%_32%)] data-[state=checked]:text-white"
            data-testid="checkbox-intake-consent"
          />
          <span className="text-muted-foreground" data-testid="intake-consent-text">
            {interpolate(consent.body, consentVars)}
          </span>
        </label>
      </div>
      {showRequired && !checked ? (
        <p role="alert" className="text-red-700" data-testid="intake-consent-required">
          {required.body}
        </p>
      ) : null}
      <p data-testid="intake-consent-decline">
        <Link href={declinePageHref(token)} className="underline" data-testid="link-intake-decline">
          {decline.title}
        </Link>
      </p>
    </div>
  );
}

export interface IntakeSponsorshipConsentBlockProps {
  intake: IntakeRedeemView;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** True once the founder tried to continue without the agreement. */
  showRequired: boolean;
}

/**
 * Wave 2: the agreement to the membership the partner includes. Rendered only when the preview carries a
 * sponsorship that can be shown in full. The sentence is the one the preview carried for the plan, with the
 * partner's name, the term and the end date the server computed; the date printed is that instant's date.
 * When the preview says the wording could not be read, the held explanation is rendered instead (AM-API-55).
 */
export function IntakeSponsorshipConsentBlock({ intake, checked, onCheckedChange, showRequired }: IntakeSponsorshipConsentBlockProps) {
  if (intakeSponsorshipWordingUnavailable(intake)) {
    /* AM-API-55: the wording could not be read. The held explanation stands in place of the agreement; nothing is ticked. */
    const held = intakeSponsorshipHeldExplanation(intake);
    return (
      <div className="rounded-md border border-black/10 bg-muted/30 p-4 text-sm space-y-1" role="status" data-testid="intake-sponsorship-held">
        <p className="font-medium" data-testid="intake-sponsorship-held-title">{held.title}</p>
        <p className="text-muted-foreground" data-testid="intake-sponsorship-held-body">{held.body}</p>
      </div>
    );
  }
  const sponsorship = intakeSponsorshipOf(intake);
  if (!sponsorship) return null;
  const wording = intakeSponsorshipWording(sponsorship);
  const required = partnerIntakeServedWording(intake.wording, PARTNER_INTAKE_CONSENT_REQUIRED.key) ?? PARTNER_INTAKE_CONSENT_REQUIRED;
  const slots = partnerIntakeSponsorshipConsentSlots({
    partner: intake.partnerDisplayName,
    months: sponsorship.sponsoredTermMonths,
    endsAt: sponsorship.endsAtIfAcceptedToday,
  });
  return (
    <div className="rounded-md border border-black/10 bg-muted/30 p-4 text-sm space-y-3" data-testid="intake-sponsorship-block">
      <p className="font-medium" data-testid="intake-sponsorship-title">
        {interpolate(wording.title, slots)}
      </p>
      <label className="flex items-start gap-2 cursor-pointer" data-testid="intake-sponsorship-label">
        <Checkbox
          checked={checked}
          onCheckedChange={(v) => onCheckedChange(v === true)}
          aria-required="true"
          className="mt-0.5 h-5 w-5 border-2 border-[hsl(158_64%_32%)] bg-white shadow-sm ring-1 ring-[hsl(158_64%_32%)]/25 data-[state=checked]:bg-[hsl(158_64%_32%)] data-[state=checked]:border-[hsl(158_64%_32%)] data-[state=checked]:text-white"
          data-testid="checkbox-intake-sponsorship"
        />
        <span className="text-muted-foreground" data-testid="intake-sponsorship-text">
          {interpolate(wording.body, slots)}
        </span>
      </label>
      {showRequired && !checked ? (
        <p role="alert" className="text-red-700" data-testid="intake-sponsorship-required">
          {required.body}
        </p>
      ) : null}
    </div>
  );
}

const ENDED_KEYS = [PARTNER_INTAKE_CLAIM_ENDED.key] as const;

/** The heading of the invitation-ended page. `guidance` is what the page read for the key when the answer carried no wording. */
export function intakeEndedTitle(wording: unknown, guidance: GuidanceResult): string {
  return intakeWordingOnScreen(wording, guidance, PARTNER_INTAKE_CLAIM_ENDED).title;
}

/** The body sentence of the invitation-ended page. `wording` is what the 410 answer carried. */
export function IntakeInvitationEnded({ partner, wording }: { partner: string; wording?: unknown }) {
  const g = useGuidance(partnerIntakeServedWording(wording, PARTNER_INTAKE_CLAIM_ENDED.key) ? [] : ENDED_KEYS);
  return (
    <p className="text-sm text-muted-foreground" data-testid="text-intake-invitation-ended">
      {interpolate(intakeWordingOnScreen(wording, g, PARTNER_INTAKE_CLAIM_ENDED).body, { partner })}
    </p>
  );
}
