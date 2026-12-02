/**
 * v25.48.2 Q9 (Ozan) — client-side Collective member gate.
 *
 * The Collective dashboard fires ~12 members-only API calls on mount (member
 * directory, soft-circles, DSC pipeline, deal room, etc.). For a signed-in user
 * who is NOT an active Collective member every one of those calls 403s, spraying
 * the console with errors and showing a broken page.
 *
 * W2 A5 (v26.2.0-w2) — the gate now resolves the full first-sign-on decision
 * via `GET /api/collective/gate-state` (membership, cap-table exemption, and
 * accreditation status) INSTEAD OF just `/api/me/chapters`, so that an active
 * member whose `accreditationStatus === "none"` is blocked with the
 * `CollectiveAccreditationBlocker` self-declaration surface before any
 * members-only child page mounts. Decision order:
 *   1. loading                          → spinner.
 *   2. gate-state fetch error           → visible retry card, children NOT mounted.
 *   3. !isMember                        → marketing panel + apply CTA (unchanged).
 *   4. requiresAccreditationDeclaration → CollectiveAccreditationBlocker.
 *   5. else                             → {children} (the real dashboard mounts).
 *
 * The surrounding CollectiveShell (sidebar + topbar nav) is untouched — the nav
 * stays so a curious non-member can still explore, they just land on the
 * marketing surface instead of a wall of 403s.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Sparkles, Users, Briefcase, TrendingUp, ArrowRight, AlertTriangle, RotateCw } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useEntitlement } from "@/lib/entitlement";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CollectiveAccreditationBlocker } from "@/components/collective/CollectiveAccreditationBlocker";
import { GuidanceText } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { COLLECTIVE_DENIAL_COPY, PRESENTATION_GATE_GUIDANCE_KEY } from "@/lib/collectiveGateError";
import type { CollectiveLegalCopy } from "@shared/collectiveLegalCopy";

/* W-COLLECTIVE Wave 1 (v4 §1.1 / v5 §C / v6 §2) — the shared denial-reason
   vocabulary. `unknown` is the only reason that renders the retry card; it is
   what the server reports when a signal source could not be READ (as opposed to
   read successfully and found lapsed), so an unreadable billing table can never
   present itself as billing copy or as a pending application. */
export type CollectiveDenialReason =
  | "not_authed"
  | "not_collective_member"
  | "partner_only"
  | "application_pending"
  | "billing_deactivation_pending"
  | "not_on_cap_table"
  | "accreditation_required"
  | "accreditation_unavailable"
  /* Collective registration W1 (D4) / W4 (4.4) — a `pending_payment` row, by its evidence. */
  | "membership_payment_due"
  | "application_fee_outstanding"
  | "activation_pending"
  | "membership_state_unknown"
  /* Wave P (A-WP-2) — a company application saved as `payment_pending`, waiting for its application fee. */
  | "presentation_payment_pending"
  | "unknown";

/** Collective registration W4 (4.4) — what the gate offers an approved applicant whose membership is
 *  not active yet: the membership page, never "apply again". The label names the one step due. */
export const PENDING_GATE_ACTION: Readonly<Record<string, string>> = Object.freeze({
  membership_payment_due: "Pay your membership",
  application_fee_outstanding: "Pay the application fee",
  activation_pending: "Open your membership page",
  membership_state_unknown: "Open your membership page",
  /* W4 fold (Review A / C) — an application under review is not told to apply again; the
     membership page states that it is with the review team. */
  application_pending: "See your application status",
  /* Wave P (R-P-37) — the founder resumes the company application on the apply page, not the membership page. */
  presentation_payment_pending: "Resume presentation application",
});

/** Where each pending action leads: the membership page, except the company application waiting for its fee. */
export const PENDING_GATE_HREF: Readonly<Record<string, string>> = Object.freeze({
  presentation_payment_pending: "/founder/apply-to-collective",
});

/* Wave C (R-C-5) — the ground the server applied, published on gate-state so this
   gate shows the same state the server enforces. `kind` is the only part read
   here; a partner seat is a real ground, so a seat holder is never sent to the
   partner workspace in place of the Collective application. */
export type CollectiveGroundKind = "cap_table" | "exempt" | "partner_seat" | "none";
const GROUND_UNAVAILABLE_KEY = "collective.ground.unavailable";

interface CollectiveGateStateResponse {
  ok: boolean;
  isMember: boolean;
  isPartnerOnly: boolean;
  /* Optional so an older/cached response renders exactly as before. */
  ground?: { kind: CollectiveGroundKind } | null;
  capTableExempt: boolean;
  accreditationStatus: "none" | "self_certified" | "verified";
  requiresAccreditationDeclaration: boolean;
  declarationEndpoint: string;
  /* Additive Wave 1 fields. Optional so an older/cached server response still
     renders exactly as before rather than falling into a blank state. */
  accessAllowed?: boolean;
  denialReason?: CollectiveDenialReason | null;
  denialMessage?: string | null;
  partnerWorkspaceRedirectTo?: string | null;
  copy?: {
    gateIndemnity?: CollectiveLegalCopy;
    declarationIndemnity?: CollectiveLegalCopy;
  };
}

const GATE_STATE_KEY = ["/api/collective/gate-state"];

// Fail-closed default used whenever the gate-state fetch throws — treated as
// "no active membership" so a broken/unavailable endpoint never silently
// admits a user into members-only pages.
const FAIL_CLOSED_STATE: CollectiveGateStateResponse = {
  ok: false,
  isMember: false,
  isPartnerOnly: false,
  capTableExempt: false,
  accreditationStatus: "none",
  requiresAccreditationDeclaration: false,
  declarationEndpoint: "/api/investor/compliance/accreditation-declaration",
};

function useCollectiveGateState(): {
  loading: boolean;
  state: CollectiveGateStateResponse | null;
  error: Error | null;
  refetch: () => void;
} {
  const q = useQuery<CollectiveGateStateResponse>({
    queryKey: GATE_STATE_KEY,
    queryFn: async () => (await apiRequest("GET", "/api/collective/gate-state")).json(),
    retry: false,
    staleTime: 30_000,
  });
  return {
    loading: q.isLoading,
    state: q.data ?? null,
    error: q.isError ? (q.error as Error) : null,
    refetch: () => void q.refetch(),
  };
}

const HIGHLIGHTS = [
  { icon: Users, title: "Curated member network", body: "Connect with accredited investors, operators, and consortium partners across every chapter." },
  { icon: Briefcase, title: "Live deal room", body: "See soft-circling rounds and syndicate opportunities the moment they open." },
  { icon: TrendingUp, title: "M&A intelligence", body: "DSC pipeline, composite scores, and transaction-prep tooling built for the network." },
];

function CollectiveMarketing({
  denialReason,
  denialMessage,
  partnerWorkspaceRedirectTo,
  groundKind,
}: {
  denialReason?: CollectiveDenialReason | null;
  denialMessage?: string | null;
  partnerWorkspaceRedirectTo?: string | null;
  groundKind?: CollectiveGroundKind | null;
}) {
  /* Collective registration W2 (addendum A14, owner ruling 15 Nov 2026): personal membership
     is applied for on ONE form, by investors and founders alike; a founder also sees the
     separate route for the company's application to present.
     W4 fold (Review C) — "founder" is the server's fact, not the topbar chip: the chip defaults
     to founder for every returning session (client/src/lib/role.tsx), so keying on it showed
     the company route to investors. The route is shown when the signed-in account founds at
     least one company on the platform (`/api/auth/me` → founder.companies), which is the only
     account that can apply for a company to present. */
  const applyHref = "/investor/apply-to-collective";
  const entitlementQ = useEntitlement();
  const founderCompanies = entitlementQ.data?.founder?.companies?.length ?? 0;
  const founderPresentHref = founderCompanies > 0 ? "/founder/apply-to-collective" : null;
  /* v4 §1.1 — `isPartnerOnly` previously had no consumer anywhere in the client,
     so a repaired value would have changed nothing on screen. A partner-only
     session now gets a route into the workspace it actually owns instead of an
     apply CTA it cannot use. */
  /* Wave C (R-C-5) — the partner-only route is for a partner team member with NO
     Collective ground. A person whose ground is a cap-table position, an
     exemption or a held partner seat is not sent away from the application, even
     if an older server still answers `partner_only`. An absent ground (an older
     response) keeps the earlier behaviour. */
  const hasGround = groundKind !== undefined && groundKind !== null && groundKind !== "none";
  const partnerOnly = denialReason === "partner_only" && !!partnerWorkspaceRedirectTo && !hasGround;
  /* An application already in review must not be told to apply again. */
  const applicationPending = denialReason === "application_pending";
  /* Collective registration W4 (4.4) — an approved applicant is sent to the membership page, where the
     one step due (membership payment, application fee, activation retry, or an administrator's
     re-approval) is shown with the server's facts; the apply button is withheld for them. */
  const pendingAction = denialReason ? PENDING_GATE_ACTION[denialReason] ?? null : null;
  const pendingHref = (denialReason && PENDING_GATE_HREF[denialReason]) || "/collective/membership";
  const presentationPending = denialReason === "presentation_payment_pending";

  return (
    <div className="max-w-4xl mx-auto px-6 py-10" data-testid="collective-member-gate-marketing">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 text-[#cc0001] text-xs font-semibold uppercase tracking-wider mb-3">
          <Sparkles className="h-4 w-4" /> Invitation-only network
        </div>
        <h1 className="text-3xl font-semibold text-[#1A1A2E]">Capavate Collective</h1>
        {/* Collective registration W4 (4.2) — an applicant whose application is on file is not
            told to apply; the sentence under the button says what the next step is. The original
            sentence is kept byte-for-byte for everyone else. */}
        {pendingAction ? (
          <p className="text-muted-foreground mt-3 max-w-2xl mx-auto" data-testid="text-collective-gate-intro-pending">
            The Collective is a private, invitation-only network of accredited investors and
            high-signal companies. You are signed in, but your account is not yet an active
            member of a Collective chapter — your application is on file; the next step is below.
          </p>
        ) : (
          <p className="text-muted-foreground mt-3 max-w-2xl mx-auto">
            The Collective is a private, invitation-only network of accredited investors and
            high-signal companies. You are signed in, but your account is not yet an active
            member of a Collective chapter — apply to unlock the member experience.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3 mb-8">
        {HIGHLIGHTS.map((h) => (
          <Card key={h.title} className="border-black/5">
            <CardContent className="p-5">
              <h.icon className="h-6 w-6 text-[#cc0001] mb-3" />
              <h3 className="font-semibold text-sm mb-1">{h.title}</h3>
              <p className="text-xs text-muted-foreground">{h.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col items-center gap-3">
        {partnerOnly ? (
          <Button
            className="bg-[#cc0001] hover:bg-[#a30001] text-white gap-2"
            data-testid="button-collective-partner-workspace"
            asChild
          >
            <Link href={partnerWorkspaceRedirectTo!}>
              You have a Consortium Partner workspace <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : pendingAction ? (
          <Button
            className="bg-[#cc0001] hover:bg-[#a30001] text-white gap-2"
            data-testid="button-collective-membership-page"
            asChild
          >
            <Link href={pendingHref}>
              {pendingAction} <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <Button
            className="bg-[#cc0001] hover:bg-[#a30001] text-white gap-2"
            data-testid="button-collective-apply"
            asChild
          >
            <Link href={applyHref}>
              Apply to the Collective <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
        {!partnerOnly && !presentationPending && founderPresentHref && (
          <Button variant="outline" className="gap-2" data-testid="button-collective-apply-present" asChild>
            <Link href={founderPresentHref}>
              Apply for your company to present <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
        <p className="text-xs text-muted-foreground" data-testid="text-collective-gate-reason">
          {presentationPending ? (
            <GuidanceText k={PRESENTATION_GATE_GUIDANCE_KEY} fallback={COLLECTIVE_DENIAL_COPY.presentation_payment_pending} />
          ) : denialMessage ??
            (applicationPending
              ? "Your Collective application is with our review team."
              : "Already applied? Your access unlocks automatically once your membership is approved.")}
        </p>
      </div>
    </div>
  );
}

function CollectiveGateRetry({ onRetry, groundUnavailable = false }: { onRetry: () => void; groundUnavailable?: boolean }) {
  return (
    <div className="max-w-lg mx-auto px-6 py-16" data-testid="collective-member-gate-error">
      <Card className="border-black/5">
        <CardContent className="p-6 flex flex-col items-center text-center gap-3">
          <AlertTriangle className="h-8 w-8 text-[#cc0001]" />
          {/* Wave C — a ground read that failed (503 GROUND_UNAVAILABLE) says so in its own
              sentence; any other failure keeps the earlier one. */}
          <p className="text-sm text-muted-foreground" data-testid={groundUnavailable ? "collective-gate-ground-unavailable" : undefined}>
            {groundUnavailable ? (
              <GuidanceText k={GROUND_UNAVAILABLE_KEY} audience="investor" fallback={COLLECTIVE_WAVE_C_SEED[GROUND_UNAVAILABLE_KEY].body} />
            ) : (
              "We could not verify your Collective access. Refresh or contact support."
            )}
          </p>
          <Button
            variant="outline"
            className="gap-2"
            onClick={onRetry}
            data-testid="button-collective-gate-retry"
          >
            <RotateCw className="h-4 w-4" /> Retry
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export function CollectiveMemberGate({ children }: { children: React.ReactNode }) {
  const { loading, state, error, refetch } = useCollectiveGateState();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24" data-testid="collective-member-gate-loading">
        <div className="h-8 w-8 rounded-full border-2 border-[#cc0001]/30 border-t-[#cc0001] animate-spin" />
      </div>
    );
  }

  if (error) {
    return <CollectiveGateRetry onRetry={refetch} groundUnavailable={error instanceof ApiError && error.code === "GROUND_UNAVAILABLE"} />;
  }

  // Fail-closed on a missing/malformed response — never mount children.
  const resolved = state ?? FAIL_CLOSED_STATE;

  /* W-COLLECTIVE Wave 1 (v5 §C) — `unknown` means a signal source could not be
     read. That is NOT a membership verdict, so it renders the retry card rather
     than the marketing panel or billing copy. Children are still not mounted. */
  if (resolved.denialReason === "unknown") {
    return <CollectiveGateRetry onRetry={refetch} />;
  }

  if (!resolved.isMember) {
    return (
      <CollectiveMarketing
        denialReason={resolved.denialReason}
        denialMessage={resolved.denialMessage}
        partnerWorkspaceRedirectTo={resolved.partnerWorkspaceRedirectTo}
        groundKind={resolved.ground?.kind ?? null}
      />
    );
  }

  if (resolved.requiresAccreditationDeclaration) {
    return (
      <CollectiveAccreditationBlocker
        onDeclared={refetch}
        gateCopy={resolved.copy?.gateIndemnity}
        declarationCopy={resolved.copy?.declarationIndemnity}
      />
    );
  }

  return <>{children}</>;
}

export default CollectiveMemberGate;
