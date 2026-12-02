/**
 * Capavate Collective landing (/investor/collective).
 *
 * Sprint 21 Wave G merged this page into Apply-to-Collective and left it as an
 * effect that redirected on mount and rendered nothing. Wave 6 replaces that
 * redirect with a landing: it names the Collective, offers the application,
 * and offers a confirmed member the way to their membership. Membership comes
 * from the shared gate-state answer; nothing here navigates on mount.
 *
 * Wave C (R-C-22, A-WC-23, G7): the card also states where the visitor stands, from the server's own reads: the
 * gate-state answer (a member the server lets in, or approved and awaiting payment), the applicant row (`pending_payment`), the caller's
 * application (`submitted` or `reviewing`) and the eligibility answer (which carries the ground: cap table, partner
 * seat or exemption). One of four guidance sentences `collective.investor_card.{member,approved,applied,eligible}`
 * is shown; none when the visitor is not eligible or a read has not answered, so nothing is guessed.
 *
 * Wave C fold (review 11): "approved" is stated only for the payment-due kind the applicant row names (or the gate's
 * own payment-due answer), never for any pending row; a pending row of another kind (activation pending, record
 * needing review, application fee outstanding) states nothing here, as the membership page words it. A lower state
 * is never stated while a higher-ranked read has not answered or has failed (`undefined` below means unresolved).
 */
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCollectiveGateState } from "@/lib/collective/useCollectiveGateState";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceTitle, useGuidance } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";

type InvestorCardState = "administrator" | "member" | "approved" | "applied" | "eligible";

/** The one state the card names, in precedence order; null when none can be stated from what the server answered. */
export function investorCardState(facts: {
  /** The server says the caller is an administrator who holds no active membership of their own. Stated before "member". */
  adminWithoutMembership?: boolean;
  isMember: boolean;
  /** A member whose access the server currently denies (for example billing): no sentence is stated. */
  deniedMember: boolean;
  approvedPayer: boolean;
  /** The applicant row's status; `undefined` while the read is unresolved or failed. */
  membershipStatus: string | null | undefined;
  /** `applicant/me.pending.kind` for a pending row; null when the row carries none. */
  pendingKind?: string | null;
  /** The caller's application status; `undefined` while the read is unresolved or failed. */
  applicationStatus: string | null | undefined;
  /** The eligibility answer; null while the read is unresolved or failed. */
  eligible: boolean | null;
}): InvestorCardState | null {
  if (facts.adminWithoutMembership === true) return "administrator";
  if (facts.isMember) return "member";
  if (facts.deniedMember) return null;
  if (facts.approvedPayer) return "approved";
  if (facts.membershipStatus === undefined) return null;
  if (facts.membershipStatus === "pending_payment") return facts.pendingKind === "membership_payment_due" ? "approved" : null;
  if (facts.applicationStatus === undefined) return null;
  if (facts.applicationStatus === "submitted" || facts.applicationStatus === "reviewing") return "applied";
  if (facts.eligible === true) return "eligible";
  return null;
}

function InvestorCardStateLine({ state }: { state: InvestorCardState }) {
  const k = `collective.investor_card.${state}`;
  const seed = COLLECTIVE_WAVE_C_SEED[k] ?? COLLECTIVE_WAVE_D_SEED[k];
  const g = useGuidance([k]);
  return (
    <div className="rounded-md border p-3 text-sm" data-testid="collective-landing-state" data-state={state}>
      <p className="font-medium" data-testid="collective-landing-state-title">{guidanceTitle(g, k, seed?.title ?? seed?.body)}</p>
      <p className="text-muted-foreground" data-testid="collective-landing-state-body">
        <GuidanceText k={k} fallback={seed?.body} />
      </p>
    </div>
  );
}

export default function Collective() {
  const gateState = useCollectiveGateState(true);
  const isMember = gateState.gate?.isMember === true;
  const read = <T,>(url: string) => async (): Promise<T> => (await apiRequest("GET", url)).json();
  const eligibilityQ = useQuery<{ eligible?: boolean } | null>({
    queryKey: ["/api/collective/eligibility"],
    queryFn: read("/api/collective/eligibility"),
    retry: false,
  });
  const mineQ = useQuery<{ application?: { status?: string } | null } | null>({
    queryKey: ["/api/collective/applications/mine"],
    queryFn: read("/api/collective/applications/mine"),
    retry: false,
  });
  const applicantQ = useQuery<{ membershipStatus?: string | null; pending?: { kind?: string } | null } | null>({
    queryKey: ["/api/collective/applicant/me"],
    queryFn: read("/api/collective/applicant/me"),
    retry: false,
  });
  const cardState =
    gateState.status === "checking" || gateState.status === "unknown"
      ? null
      : investorCardState({
          adminWithoutMembership: gateState.adminWithoutMembership,
          isMember: gateState.memberReadable,
          deniedMember: gateState.status === "denied_member",
          approvedPayer: gateState.approvedPayer,
          membershipStatus: applicantQ.isSuccess ? applicantQ.data?.membershipStatus ?? null : undefined,
          pendingKind: applicantQ.isSuccess ? applicantQ.data?.pending?.kind ?? null : null,
          applicationStatus: mineQ.isSuccess ? mineQ.data?.application?.status ?? null : undefined,
          eligible: eligibilityQ.isSuccess ? eligibilityQ.data?.eligible === true : null,
        });
  return (
    <div className="container mx-auto max-w-3xl px-4 py-8" data-testid="collective-landing">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl" data-testid="collective-landing-title">
            Capavate Collective
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground" data-testid="collective-landing-intro">
            The Collective is Capavate's member network. Apply to join, or open your membership if you are already a member.
          </p>
          {cardState && <InvestorCardStateLine state={cardState} />}
          <div className="flex flex-wrap gap-4">
            <Link
              href="/investor/apply-to-collective"
              className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              data-testid="link-collective-landing-apply"
            >
              Apply to join
            </Link>
            {isMember && (
              <Link
                href="/collective/membership"
                className="inline-flex items-center rounded-md border px-4 py-2 text-sm font-medium"
                data-testid="link-collective-landing-membership"
              >
                Open my membership
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
