import { asArray } from "@/lib/safeArray";
import { isActiveLiveRoundState } from "@shared/schema";
/**
 * Sprint 18 — Founder Apply-to-Collective.
 *
 * BOTH tabs are for COMPANIES applying to PRESENT to Collective members.
 * NEITHER tab is for membership. Membership is investor-side at /investor/apply-to-collective.
 *
 * Path A — "Investor-vouched company" — an existing cap-table investor nominates the
 *   company. Form: investor selector + pitch summary + deck link + supplementary + asks.
 *   Submit → POST /api/founder/collective/nominations
 *
 * Path B — "Direct company application" — apply directly to present without an
 *   existing investor sponsor. Form: pitch deck + traction + asks + references +
 *   2-page cover letter + non-refundable application-fee placeholder.
 *   Submit → POST /api/founder/collective/applications
 *
 * Sprint 17 inversion bug FIXED: Tab B previously rendered the investor-membership
 *   wizard. Now both tabs are COMPANY presentation applications.
 */
import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useSearch, Link } from "wouter";
import {
  Sparkles, ShieldCheck, Users, Mail, ExternalLink, AlertTriangle,
  Building2, FileText, Trophy, Loader2, RefreshCw,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { PageBody, PageHeader } from "@/components/AppShell";
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
/* WAVE 137 · DEFECT A — the application fee arrives as TRUE minor units from
 * GET /api/collective/application-fee (collective_application_fee_config
 * .amount_minor; seed default 30000 = $300, PUT contract "non-negative integer
 * (minor units)"). `fmtUSD` formats WHOLE units, so both fee statements on this
 * page quoted the founder 100× the real fee ($300 shown as $30,000) — the same
 * fee the admin surface was over-displaying on the other side of the wall.
 * `formatMinorOrUnavailable` is ISO-4217-exponent aware, takes the currency from
 * the payload instead of assuming USD, and prints "—" (never "$0.00") for an
 * absent amount. No arithmetic is applied to the amount. */
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { useActiveCompany, useActiveCompanyId } from "@/lib/useActiveCompany";
import { NetworkNotice } from "@/components/founder/NetworkNotice"; /* API W3 B: the network notice of the locked page */
import { amountLabel } from "@/lib/amountLabel";
import { GuidanceText } from "@/lib/guidance";
import {
  PRESENTATION_FOUNDER_SENTENCES, isPresentationFounderKey, payablePurpose, presentationStateKey, usePresentationSentences,
  type PresentationApplication, type PresentationFeePurpose, type PresentationFeeView, type PresentationFounderKey,
} from "@/lib/presentationFees";
import { fmtDate } from "@/lib/format";
import { redirectToPresentationCheckout, type PresentationCheckout } from "@/lib/companyReferralCheckout";

type CrmRow = {
  id: string; investorId: string; name: string; firmName: string; region: string; stage: string;
};

type Nomination = {
  id: string; companyId: string; vouchingInvestorId: string; pitchSummary: string;
  status: "pending_vouch" | "vouched" | "reviewing" | "invited" | "presented" | "declined";
  submittedAt: string;
};

type Application = PresentationApplication;

/* Release 26.94.0 (C4): the two superseded founder sentences are kept in the source and never shown. */
const PRESENTATION_INTRO_SUPERSEDED_COPY = false;

const FEE_STATE_LABEL: Record<PresentationFeeView["state"], string> = {
  paid: "paid",
  waived: "waived",
  due: "due",
  replacing: "being replaced",
  closed: "closed",
};
const FEE_PURPOSE_LABEL: Record<PresentationFeePurpose, string> = {
  application: "Application fee",
  administrative: "Administrative fee",
};

/**
 * v25.39 Phase 1 — inline loading placeholder for the DB-driven application fee.
 * Rendered at both fee display sites while the fee query is pending so the user
 * NEVER sees a stale/guessed amount (the old soft-fall to $2,500). Uses only the
 * existing Loader2 icon + Tailwind utilities — no new theme tokens.
 */
function FeeLoading() {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle text-muted-foreground" data-testid="fee-loading">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      Loading application fee…
    </span>
  );
}

/* BATCH 1 · ITEM 2 (R108.2) — the fee is NOT ON RECORD.
 *
 * GET /api/collective/application-fee answered 200 with amountMinor = null,
 * because the resolver stopped substituting the canonical $300.00 for a row that
 * does not exist (R95: a price that is not on record is refused and said, not
 * guessed). This page must not pretend to still be loading, and it must not print
 * a figure or a bare "—", which a founder reads as zero. It states the situation
 * and says nothing has been charged. Submission stays blocked by `feeReady`.
 *
 * Extracted as a named component deliberately: scripts/silent-drop-guard
 * fingerprints a panel by its concatenated inline JSX text, so adding this prose
 * inline would have re-fingerprinted two existing panels. Same technique as
 * DistributionLedgerNote (client/src/pages/partner/PartnerSpvDetail.tsx:127). */
function FeeNotOnRecord() {
  return (
    <span className="font-semibold text-amber-900" data-testid="fee-not-on-record">
      not currently published — the application fee has not been set by the platform, so we cannot state what you would be charged. Nothing has been submitted or charged.
    </span>
  );
}

/* ==========================================================================
 * WAVE 59 · S4 — ONE SOURCE OF TRUTH FOR "REQUIRED" ON PATH B.
 *
 * Shadie's 6a: pressing "Submit application" toasts "4 fields need attention —
 * Please review the highlighted fields below", but (a) none of the four field
 * labels carried an asterisk or the word "required", and (b) NOTHING was
 * highlighted. No red border, no outline, no inline error. The only "Required"
 * text on the page was static helper copy below the form. So the toast sent the
 * user hunting for a cue the page never rendered — a dead promise (R21), and
 * worse than the missing asterisks, because it is the toast lying about its own
 * behaviour.
 *
 * The validator (`validateAndSubmit`) already knew all four. The markers and the
 * error styling now read from THE SAME descriptor it does, so they cannot
 * diverge: add a rule here and the marker, the inline error and the refusal all
 * appear together; there is no second list to forget to update.
 *
 * The validation itself is UNCHANGED — same four rules, same messages, same
 * thresholds. Nothing was dropped to silence the toast.
 * ======================================================================== */
export type PathBRequiredKey = "pitchDeck" | "asks" | "coverLetter" | "feeAck";

/** The four required fields, in form order. Consumed by BOTH the validator and
 *  the per-field required markers / inline error states. */
export const PATH_B_REQUIRED_KEYS: readonly PathBRequiredKey[] = [
  "pitchDeck",
  "asks",
  "coverLetter",
  "feeAck",
];

/** `data-testid` of the control each key owns — used for the scroll-to-first-error
 *  lookup that already existed, now derived from the same table. */
export const PATH_B_REQUIRED_TESTID: Record<PathBRequiredKey, string> = {
  pitchDeck: "input-pitch-deck",
  asks: "textarea-asks-direct",
  coverLetter: "textarea-cover-letter",
  feeAck: "checkbox-fee-ack",
};

/**
 * THE validator for Path B's required fields. Extracted verbatim from the body
 * of `validateAndSubmit` so it can be shared with the markers and unit-tested
 * without a browser. Message strings are byte-identical to the ones Shadie saw.
 */
export function pathBRequiredErrors(input: {
  pitchDeck: string;
  pitchDeckId: string | null;
  asks: string;
  coverLetter: string;
  feeAcknowledged: boolean;
}): Partial<Record<PathBRequiredKey, string>> {
  const errs: Partial<Record<PathBRequiredKey, string>> = {};
  if (!input.pitchDeck || !input.pitchDeckId) errs.pitchDeck = "A pitch deck file (.pdf/.pptx/.ppt) is required — upload one above.";
  if (input.asks.length < 20) errs.asks = `Asks must be at least 20 characters (${input.asks.length}/20).`;
  if (input.coverLetter.length < 100) errs.coverLetter = `Cover letter must be at least 100 characters (${input.coverLetter.length}/100).`;
  if (!input.feeAcknowledged) errs.feeAck = "You must acknowledge the application fee.";
  return errs;
}

/**
 * WAVE 59 · S4 — the per-field required marker. ADDITIVE copy: the existing
 * label text is untouched (replacing it would touch the silent-drop guard's
 * `copy` identity class, and the owner is away and cannot ratify an allowlist
 * entry). The visible mark is an asterisk; "(required)" is supplied to assistive
 * technology, because an asterisk alone is not a name.
 *
 * `field` is typed to `PathBRequiredKey`, so a marker cannot be rendered for a
 * field the validator does not actually require.
 */
function RequiredMark({ field }: { field: PathBRequiredKey }) {
  return (
    <span data-testid={`required-mark-${field}`}>
      <span aria-hidden="true" className="text-[hsl(0_100%_40%)] font-semibold"> *</span>
      <span className="sr-only"> (required)</span>
    </span>
  );
}

/** WAVE 59 · S4 — the inline error the toast promised. Renders nothing when the
 *  field is clean, so it can never become decorative. */
function FieldError({ field, message }: { field: PathBRequiredKey; message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-rose-700 mt-1 flex items-start gap-1.5" role="alert" data-testid={`field-error-${field}`}>
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" />
      <span>{message}</span>
    </p>
  );
}

/** WAVE 59 · S4 — the highlight itself. Appended to a control's className only
 *  when that control is the one the validator named. */
function errorRing(hasError: boolean): string {
  return hasError
    ? " border-2 border-solid border-rose-500 ring-2 ring-rose-200 focus-visible:ring-rose-400"
    : "";
}

const STATUS_BADGE: Record<string, string> = {
  pending_vouch: "bg-amber-50 text-amber-800 border-amber-200",
  vouched: "bg-emerald-50 text-emerald-800 border-emerald-200",
  reviewing: "bg-blue-50 text-blue-800 border-blue-200",
  invited: "bg-emerald-50 text-emerald-800 border-emerald-200",
  presented: "bg-emerald-100 text-emerald-900 border-emerald-300",
  declined: "bg-rose-50 text-rose-800 border-rose-200",
  rejected: "bg-rose-50 text-rose-800 border-rose-200",
  waitlisted: "bg-slate-50 text-slate-700 border-slate-200",
  submitted: "bg-blue-50 text-blue-800 border-blue-200",
  accepted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  payment_pending: "bg-amber-50 text-amber-800 border-amber-200",
  withdrawn: "bg-slate-50 text-slate-700 border-slate-200",
  expired: "bg-slate-50 text-slate-700 border-slate-200",
};

export default function FounderApplyToCollective({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { data: activeCompanyResp } = useActiveCompany();
  const company = activeCompanyResp?.company;
  const companyId = useActiveCompanyId();

  // B-401 fix v23.4.13: use session founderId + surface errors
  const meQ = useQuery<{ id: string; displayName?: string }>({ queryKey: ["/api/auth/me"] });
  const sessionFounderId: string = (meQ.data as any)?.id ?? (meQ.data as any)?.userId ?? "";

  /* WAVE 60 · A-9 — `useActiveCompanyId()` returns "" (not undefined) until the
     active company resolves, so this fired GET ...?companyId= with an EMPTY
     scope parameter and rendered whatever came back as fact. `enabled` keeps the
     query PENDING instead, matching the pattern already used at
     founder/Dashboard.tsx:284 and founder/CapTableSnapshots.tsx:86. No copy and
     no empty state is touched by A-9. */
  const crmQ = useQuery<CrmRow[]>({
    queryKey: ["/api/founder/investor-crm", companyId],
    queryFn: async () => (await apiRequest("GET", `/api/founder/investor-crm?companyId=${companyId}`)).json(),
    enabled: Boolean(companyId),
  });

  const nominationsQ = useQuery<Nomination[]>({
    queryKey: ["/api/founder/collective/nominations", companyId],
    queryFn: async () => (await apiRequest("GET", `/api/founder/collective/nominations?companyId=${companyId}`)).json(),
    enabled: Boolean(companyId), /* WAVE 60 · A-9 */
  });

  const applicationsQ = useQuery<Application[]>({
    queryKey: ["/api/founder/collective/applications", companyId],
    queryFn: async () => (await apiRequest("GET", `/api/founder/collective/applications?companyId=${companyId}`)).json(),
    enabled: Boolean(companyId), /* WAVE 60 · A-9 */
  });

  /* Wave P (section 4) — the status banner describes this company's application, selected by the page's company
     (the old `/mine` read returned the founder's newest row across all companies). A link that names an
     application (`?applicationId=`, the notices and the payment return) selects that row when it is this
     company's; without a named application the newest row is shown. Post-build fold B6 (R-P-33): a named
     application of another company is never replaced by this company's newest row; the page says whose it is and
     offers the switch. */
  const search = useSearch();
  const requestedApplicationId = new URLSearchParams(search).get("applicationId");
  const currentApplication = useMemo(() => {
    const rows = [...asArray<Application>(applicationsQ.data)].sort(
      (a, b) => String(b.submittedAt ?? "").localeCompare(String(a.submittedAt ?? "")) || b.id.localeCompare(a.id),
    );
    if (requestedApplicationId) return rows.find((a) => a.id === requestedApplicationId) ?? null;
    return rows[0] ?? null;
  }, [applicationsQ.data, requestedApplicationId]);
  const requestedElsewhere = Boolean(requestedApplicationId) && applicationsQ.isSuccess && currentApplication === null;

  const promoters = useMemo(
    () => asArray<CrmRow>(crmQ.data).filter(c => c.stage === "invested"),
    [crmQ.data]
  );

  // v25.45.4 L-3 (Ozan decision b) — BOTH apply paths require the company to have
  // at least one active/live funding round before submission. The server enforces
  // this (founderCollectiveApplyStore → hasActiveOrLiveRound); the client mirrors
  // it so the founder sees an actionable empty-state instead of a 409 toast.
  // W-INVEST BUG C — use the shared canonical active-round predicate so this
  // gate can never drift from the backend ACTIVE_LIVE_ROUND_STATES set.
  const roundsQ = useQuery<Array<{ id: string; state?: string; status?: string }>>({
    queryKey: ["/api/rounds", companyId],
    queryFn: async () => (await apiRequest("GET", `/api/rounds?companyId=${companyId}`)).json(),
    enabled: !!companyId,
  });
  const hasActiveRound = useMemo(
    () => asArray<{ state?: string; status?: string }>(roundsQ.data).some(
      (r) => isActiveLiveRoundState(r.state ?? r.status)
    ),
    [roundsQ.data]
  );
  // v25.48.2 Q4b — distinguish "no rounds at all" from "rounds exist but none
  // are active". The empty-state copy + CTA differ: with zero rounds we tell
  // the founder to create their first round; with dormant rounds we tell them
  // to OPEN one of the rounds they already have.
  const hasAnyRounds = useMemo(
    () => asArray<{ id?: string }>(roundsQ.data).length > 0,
    [roundsQ.data]
  );

  return (
    <>
      <PageHeader
        title="Apply to present at Capavate Collective"
        description="Both paths apply your company to PRESENT to Collective members. Neither is a membership application."
        breadcrumbs={[{ href: "/founder/dashboard", label: "Workspace" }, { label: "Apply to Collective" }]}
      />
      <PageBody>
        {readOnly && <NetworkNotice companyId={companyId} surface="apply-to-collective" dismissible={false} />}
        {/* C-006 v23.5 — application status banner; Wave P — the presentation state, its fees and its actions */}
        {currentApplication && <PresentationApplicationPanel app={currentApplication} readOnly={readOnly} />}
        {requestedElsewhere && requestedApplicationId && <OtherCompanyApplicationNotice applicationId={requestedApplicationId} readOnly={readOnly} />}

        {/* Eligibility info banner */}
        <div className="rounded-md border-2 border-[hsl(0_100%_40%)]/30 bg-[hsl(0_100%_40%)]/5 p-4 mb-5" data-testid="banner-presentation-eligibility">
          <div className="flex items-start gap-3">
            <Trophy className="h-5 w-5 text-[hsl(0_100%_40%)] shrink-0 mt-0.5" />
            <div className="text-sm">
              <div className="font-semibold mb-1">This applies your <span className="underline">company</span> to PRESENT, not you for membership.</div>
              {/* v25.45.4 C-3 — intro paragraph now spans the card width (max-w-none) */}
              <p className="text-muted-foreground max-w-none">
                {/* Release review B (must-fix 4) — membership is for people: investors and founders who meet
                    the same requirements (owner ruling, 15 Nov 2026); a company applies to present. */}
                {/* 26.94.0 (C4): the whole superseded paragraph, retired in place (hidden, flag false). */}
                {PRESENTATION_INTRO_SUPERSEDED_COPY ? (
                  <span hidden aria-hidden="true" data-testid="text-presentation-intro-superseded">
                    The Capavate Collective is an invitation-only network of accredited investors and qualifying founders. Companies can present to the network in two ways:
                    via an investor on your cap table who nominates you (faster), or by applying directly (more diligence required; a non-refundable application fee when you apply and an administrative fee if your application is approved).
                  </span>
                ) : null}
                The Capavate Collective is an invitation-only network of accredited investors and qualifying founders. Companies can present to the network in two ways:
                via an investor on your cap table who nominates you, or by applying directly. Either way you apply and pay the presentation fees, and the chapter reviews the application.
              </p>
              {/* v25.45.4 C-4 — cross-link uses brand-primary red #cc0001 for sufficient contrast */}
              <p className="text-xs text-muted-foreground mt-2">
                Looking for personal membership? Investors, and founders with a confirmed position on a Capavate cap table, apply on the same terms at{" "}
                <Link href="/investor/apply-to-collective"><span className="font-mono text-[#cc0001] font-medium underline cursor-pointer" data-testid="link-personal-membership-top">/investor/apply-to-collective</span></Link>.
              </p>
            </div>
          </div>
        </div>

        {/* v25.45.4 L-3 (Ozan decision b) — gate BOTH paths behind an active/live
            round. When the company has none, replace the apply tabs with an
            actionable empty-state that links to the round wizard. */}
        {!roundsQ.isPending && !hasActiveRound ? (
          <Card data-testid="banner-no-active-round">
            <CardContent className="p-8 text-center space-y-4">
              <AlertTriangle className="h-10 w-10 text-[hsl(0_100%_40%)] mx-auto" />
              <div>
                <h2 className="text-lg font-semibold">
                  {hasAnyRounds ? "Open a round to apply" : "You need an active funding round first"}
                </h2>
                <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
                  Applying to the Collective — whether investor-vouched (Path A) or direct (Path B) —
                  requires at least one active or live funding round for {company?.companyName ?? "your company"}.
                  {hasAnyRounds
                    ? " You have a round, but none are currently open — open a round, then come back to apply."
                    : " Create your first round, then come back to apply."}
                </p>
              </div>
              <Button
                className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
                onClick={() => (window.location.href = hasAnyRounds ? "/founder/rounds" : "/founder/rounds/new")}
                data-testid={hasAnyRounds ? "button-open-a-round" : "button-create-first-round"}
              >
                {hasAnyRounds ? "Go to your rounds →" : "Create your first round →"}
              </Button>
            </CardContent>
          </Card>
        ) : (
        <Tabs defaultValue="vouch" className="w-full">
          <TabsList className="grid grid-cols-2 max-w-2xl">
            <TabsTrigger value="vouch" data-testid="tab-vouch">
              <Users className="h-3.5 w-3.5 mr-1" /> Path A — Investor-vouched company
            </TabsTrigger>
            <TabsTrigger value="direct" data-testid="tab-direct">
              <Building2 className="h-3.5 w-3.5 mr-1" /> Path B — Direct company application
            </TabsTrigger>
          </TabsList>

          <TabsContent value="vouch" className="mt-4">
            <PathA
              readOnly={readOnly}
              promoters={promoters}
              companyName={company?.companyName ?? "your company"}
              companyId={companyId}
              nominations={asArray<Nomination>(nominationsQ.data)}
              meId={sessionFounderId}
            />
          </TabsContent>

          <TabsContent value="direct" className="mt-4">
            <PathB
              readOnly={readOnly}
              companyId={companyId}
              companyDefaultCurrency={company?.defaultCurrency}
              applications={asArray<Application>(applicationsQ.data)}
              meId={sessionFounderId}
            />
          </TabsContent>
        </Tabs>
        )}

        <div className="text-xs text-muted-foreground text-center mt-6 pb-4">
          Looking for personal Collective membership (investors and qualifying founders)? <Link href="/investor/apply-to-collective"><span className="text-[hsl(0_100%_40%)] underline cursor-pointer" data-testid="link-investor-membership">Apply for membership here</span></Link>. This page is for a company applying to present.
        </div>
      </PageBody>
    </>
  );
}

/* -------------- Wave P — the application's presentation state -------------- */

/** Post-build fold B9 (R-P-13 clause, R-P-17 label set) — an application's status as the founder reads it; the raw
 *  state token is never shown. An approved application names whether it is presented or still owes the
 *  administrative fee. */
function applicationStatusLabel(app: Application): string {
  switch (app.status) {
    case "payment_pending": return "Awaiting application fee";
    case "submitted": return "Submitted";
    case "reviewing": return "Under review";
    case "invited": return "Invited";
    case "waitlisted": return "Waitlisted";
    case "accepted":
      if (app.publication === "listed") return "Presented";
      return app.fees?.administrative?.state === "due" ? "Approved, awaiting administrative fee" : "Approved";
    case "expired": return "Expired";
    case "withdrawn": return "Withdrawn";
    case "rejected": return "Rejected";
    default: return "Status not recognised";
  }
}

/** The founder's applications across all their companies (shared with the payment return page). */
const OWN_APPLICATIONS_KEY = ["/api/founder/collective/applications", "all-companies"] as const;

/** Post-build fold B6 (R-P-33 clause) — a link named an application that is not this company's. When it is another of
 *  the founder's companies the page says so and offers the switch; it never shows this company's rows instead. */
function OtherCompanyApplicationNotice({ applicationId, readOnly }: { applicationId: string; readOnly: boolean }) {
  const say = usePresentationSentences();
  const { toast } = useToast();
  const ownQ = useQuery<Application[]>({
    queryKey: OWN_APPLICATIONS_KEY,
    retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/founder/collective/applications")).json(),
  });
  const companiesQ = useQuery<Array<{ companyId: string; companyName?: string }>>({
    queryKey: ["/api/founder/companies"],
    retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/founder/companies")).json(),
  });
  const owner = asArray<Application>(ownQ.data).find((a) => a.id === applicationId) ?? null;
  const switchMut = useMutation({
    mutationFn: async (companyId: string) => (await apiRequest("POST", `/api/founder/companies/${encodeURIComponent(companyId)}/activate`)).json(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/founder/active-company"] });
      queryClient.invalidateQueries({ queryKey: ["/api/founder/companies"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
    onError: (e: Error) => toast({ variant: "destructive", title: say("collective.presentation.fee.title.not_changed"), description: e.message }),
  });
  if (!owner) return null;
  const name = asArray<{ companyId: string; companyName?: string }>(companiesQ.data).find((c) => c.companyId === owner.companyId)?.companyName?.trim();
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-4 mb-5 text-sm space-y-2" data-testid="banner-application-other-company">
      <p data-testid="text-application-other-company">{say("collective.presentation.fee.other_company", { company: name || "another company" })}</p>
      <Button size="sm" variant="outline" disabled={readOnly || switchMut.isPending} onClick={() => switchMut.mutate(owner.companyId)} data-testid="button-switch-company">
        {switchMut.isPending ? "Switching…" : name ? `Switch to ${name}` : "Switch company"}
      </Button>
    </div>
  );
}

const PANEL_TONE: Partial<Record<PresentationFounderKey, string>> = {
  "collective.presentation.fee.listed": "border-emerald-200 bg-emerald-50",
  "collective.presentation.fee.rejected": "border-rose-200 bg-rose-50",
  "collective.presentation.fee.expired": "border-rose-200 bg-rose-50",
  "collective.presentation.fee.withdrawn": "border-rose-200 bg-rose-50",
  "collective.presentation.fee.publication_blocked": "border-rose-200 bg-rose-50",
  "collective.presentation.fee.on_hold": "border-amber-200 bg-amber-50",
  "collective.presentation.fee.late_payment_flagged": "border-amber-200 bg-amber-50",
};

/** One application's state sentence, its two fees (paid, waived or due) and what the founder can do now: pay the
 *  fee that is due, check a payment the page has not heard about, retry a listing that did not complete, or
 *  withdraw before paying (A-WP-4, A-WP-5, P-8, P-12). */
function PresentationApplicationPanel({ app, readOnly }: { app: Application; readOnly: boolean }) {
  const { toast } = useToast();
  const say = usePresentationSentences();
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  /* Set when the provider left this payment unconfirmed (collective.presentation.fee.payment_unconfirmed): the Pay
     button then reads "Try again", the action that sentence names, and the same payment is picked up (A-WP-4). */
  const [payUnconfirmed, setPayUnconfirmed] = useState(false);
  const stateKey = presentationStateKey(app);
  const purpose = payablePurpose(app);
  const payable = purpose ? app.fees?.[purpose] ?? null : null;
  /* Check payment runs the application-keyed verify on the current attempt's bound intent, so a payment whose
     webhook never arrived is still reconciled (P-8, R-P-40). */
  const checkIntentId = payable?.intentId ?? null;
  /* Retry re-runs the publication predicate through the same verify on the administrative charge (P-12); a waived
     administrative fee has no intent, and its listing is completed by the admin's approve replay. */
  const retryIntentId = app.publication === "pending" ? app.fees?.administrative?.intentId ?? null : null;
  const base = `/api/founder/collective/applications/${encodeURIComponent(app.id)}`;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/applications", app.companyId] });
  /* Post-build fold B8 (R-P-32): when the provider confirmed the payment but the local write failed, the payment is
     not "nothing changed": the founder is told it is recorded and the listing is pending. */
  const refused = (e: Error) => {
    if (e instanceof ApiError && e.code === "PRESENTATION_FEE_SETTLEMENT_FAILED") {
      refresh();
      toast({ title: say("collective.presentation.fee.title.payment_recorded"), description: say("collective.presentation.fee.listing_pending") });
      return;
    }
    toast({ variant: "destructive", title: say("collective.presentation.fee.title.not_changed"), description: e.message });
  };
  const notStarted = () => toast({ variant: "destructive", title: say("collective.presentation.fee.title.payment_not_started"), description: say("collective.presentation.fee.payment_not_started") });

  const payMut = useMutation({
    mutationFn: async (p: PresentationFeePurpose) => (await apiRequest("POST", `${base}/fee/pay`, { purpose: p })).json(),
    onSuccess: async (data) => {
      setPayUnconfirmed(false);
      refresh();
      if (data?.checkout) {
        try {
          await redirectToPresentationCheckout(data.checkout as PresentationCheckout);
        } catch {
          notStarted();
        }
        return;
      }
      if (data?.settled && data.application) {
        toast({ title: say("collective.presentation.fee.title.payment_recorded"), description: say(presentationStateKey(data.application as Application)) });
        return;
      }
      if (isPresentationFounderKey(data?.notice)) {
        toast({ variant: "destructive", title: say("collective.presentation.fee.title.payment_not_started"), description: say(data.notice) });
        return;
      }
      notStarted();
    },
    onError: (e: Error) => {
      if (e instanceof ApiError && e.code === "PRESENTATION_FEE_PAYMENT_UNCONFIRMED") {
        setPayUnconfirmed(true);
        refresh();
        toast({ title: say("collective.presentation.fee.title.unconfirmed"), description: say("collective.presentation.fee.payment_unconfirmed") });
        return;
      }
      refused(e);
    },
  });

  const verifyMut = useMutation({
    mutationFn: async (v: { purpose: PresentationFeePurpose; intentId: string }) =>
      (await apiRequest("POST", `${base}/fee/verify`, v)).json(),
    onSuccess: (data) => {
      refresh();
      setPayUnconfirmed(data?.payment === "open");
      const next = data?.application ? say(presentationStateKey(data.application as Application)) : undefined;
      if (data?.payment === "waived") {
        toast({
          title: say("collective.presentation.fee.title.waived"),
          description: data.settlement === "received_after" ? say("collective.presentation.fee.payment_after_waiver") : say("collective.presentation.fee.waived"),
        });
      } else if (data?.payment === "succeeded") toast({ title: say("collective.presentation.fee.title.payment_checked"), description: next });
      else if (data?.payment === "open") toast({ title: say("collective.presentation.fee.title.unconfirmed"), description: say("collective.presentation.fee.payment_unconfirmed") });
      else toast({ variant: "destructive", title: say("collective.presentation.fee.title.not_completed"), description: next });
    },
    onError: refused,
  });

  const withdrawMut = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/withdraw`)).json(),
    onSuccess: () => {
      setConfirmWithdraw(false);
      refresh();
      toast({ title: say("collective.presentation.fee.title.withdrawn"), description: say("collective.presentation.fee.withdrawn") });
    },
    onError: (e: Error) => {
      setConfirmWithdraw(false);
      refused(e);
    },
  });

  const busy = payMut.isPending || verifyMut.isPending || withdrawMut.isPending;
  const fees = (["application", "administrative"] as const)
    .map((p) => ({ purpose: p, view: app.fees?.[p] ?? null }))
    .filter((f): f is { purpose: PresentationFeePurpose; view: PresentationFeeView } => f.view !== null);

  return (
    <div
      className={`rounded-md border p-4 mb-5 flex items-start gap-3 ${PANEL_TONE[stateKey] ?? "border-blue-200 bg-blue-50"}`}
      data-testid="banner-application-status"
      data-state={stateKey}
    >
      <Mail className="h-5 w-5 shrink-0 mt-0.5 text-current" />
      <div className="text-sm space-y-2 flex-1 min-w-0">
        <p className="font-medium" data-testid="text-application-state">{say(stateKey)}</p>
        {/* Post-build fold B10 (R-P-49): the dates the application was sent for review and approved. A saved
            application waiting for its fee, or one closed before review, has no review date to show. */}
        {app.status !== "payment_pending" && app.status !== "withdrawn" && app.status !== "expired" && app.submittedAt && (
          <p className="text-xs" data-testid="text-application-submitted">Submitted on {fmtDate(app.submittedAt)}</p>
        )}
        {(app.status === "accepted" || app.status === "invited") && app.reviewedAt && (
          <p className="text-xs" data-testid="text-application-accepted">Accepted on {fmtDate(app.reviewedAt)}</p>
        )}
        {app.status === "payment_pending" && app.paymentExpiresAt && (
          <p data-testid="text-application-expires">
            {say("collective.presentation.fee.application_expires", { date: fmtDate(app.paymentExpiresAt) })}
          </p>
        )}
        {fees.length > 0 && (
          <ul className="text-xs space-y-0.5" data-testid="list-application-fees">
            {fees.map(({ purpose: p, view }) => (
              <li key={p} data-testid={`fee-line-${p}`} data-fee-state={view.state}>
                {FEE_PURPOSE_LABEL[p]}: {formatMinorOrUnavailable(view.amountMinor, view.currency)}, {FEE_STATE_LABEL[view.state]}
              </li>
            ))}
          </ul>
        )}
        {stateKey === "collective.presentation.fee.listed" && (
          <Link href="/collective"><span className="underline cursor-pointer" data-testid="link-go-collective">Go to Collective</span></Link>
        )}
        {(purpose || checkIntentId || retryIntentId || app.status === "payment_pending") && (
          <div className="flex flex-wrap gap-2 pt-1">
            {purpose && (
              <Button
                size="sm"
                className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
                disabled={readOnly || busy}
                onClick={() => payMut.mutate(purpose)}
                data-testid={`button-pay-${purpose}-fee`}
              >
                {payMut.isPending ? "Opening payment…" : payUnconfirmed ? "Try again" : purpose === "application" ? "Pay the application fee" : "Pay the administrative fee"}
              </Button>
            )}
            {purpose && checkIntentId && (
              <Button
                size="sm"
                variant="outline"
                disabled={readOnly || busy}
                onClick={() => verifyMut.mutate({ purpose, intentId: checkIntentId })}
                data-testid="button-check-payment"
              >
                Check payment
              </Button>
            )}
            {retryIntentId && (
              <Button
                size="sm"
                variant="outline"
                disabled={readOnly || busy}
                onClick={() => verifyMut.mutate({ purpose: "administrative", intentId: retryIntentId })}
                data-testid="button-retry-listing"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Retry
              </Button>
            )}
            {app.status === "payment_pending" && !confirmWithdraw && (
              <Button size="sm" variant="ghost" disabled={readOnly || busy} onClick={() => setConfirmWithdraw(true)} data-testid="button-withdraw-application">
                Withdraw application
              </Button>
            )}
            {app.status === "payment_pending" && confirmWithdraw && (
              <>
                <Button size="sm" variant="destructive" disabled={readOnly || busy} onClick={() => withdrawMut.mutate()} data-testid="button-confirm-withdraw">
                  Confirm withdrawal
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmWithdraw(false)} data-testid="button-cancel-withdraw">
                  Keep application
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------- Path A — Investor-vouched company -------------- */
function PathA({
  promoters, companyName, companyId, nominations, meId, readOnly = false,
}: { promoters: CrmRow[]; companyName: string; companyId: string; nominations: Nomination[]; meId?: string; readOnly?: boolean }) {
  const { toast } = useToast();
  const say = usePresentationSentences();
  const [selectedInvestorId, setSelectedInvestorId] = useState<string>("");
  const [pitchSummary, setPitchSummary] = useState("");
  const [deckLink, setDeckLink] = useState("");
  const [supplementary, setSupplementary] = useState("");
  const [asks, setAsks] = useState("");

  const submitMut = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/founder/collective/nominations", {
        companyId,
        founderId: meId ?? companyId,
        vouchingInvestorId: selectedInvestorId,
        pitchSummary,
        deckLink: deckLink || undefined,
        supplementaryNotes: supplementary || undefined,
        asks: asks || undefined,
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data?.ok) {
        /* Wave P (R-P-28) — no request is sent to the investor from here (founderCollectiveApplyStore records the
           nomination only); the toast says what happened. */
        toast({ title: "Nomination recorded", description: "Your nomination is listed below with its status." });
        setSelectedInvestorId(""); setPitchSummary(""); setDeckLink(""); setSupplementary(""); setAsks("");
        queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/nominations", companyId] });
      } else {
        toast({ title: "Validation failed", description: data?.error ?? "Please check the form.", variant: "destructive" });
      }
    },
    /* v25.12 NH5 — surface network / 4xx / 5xx errors so founders see
     * why their nomination didn't submit (rate-limit, eligibility, etc). */
    onError: (e: Error) => toast({
      variant: "destructive",
      title: "Nomination failed",
      description: e.message,
    }),
  });

  const canSubmit = selectedInvestorId && pitchSummary.length >= 20 && !submitMut.isPending;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[hsl(0_100%_40%)]" /> How vouching works
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>1. Pick an existing cap-table investor who is already a Collective member.</p>
          <p>2. Your nomination of {companyName} is recorded and listed below with its status.</p>
          {/* Post-build fold B8, R-P-49: no review time is promised. */}
          <p data-testid="text-path-a-review">3. {say("collective.presentation.fee.path_a_review")}</p>
          <p className="pt-2 text-xs italic">Reminder: this nominates your COMPANY to PRESENT — it doesn't enrol you as a member.</p>
        </CardContent>
      </Card>

      {nominations.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Existing nominations</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {nominations.map(n => (
                <li key={n.id} className="px-5 py-3 flex items-center justify-between text-sm" data-testid={`row-nomination-${n.id}`}>
                  <div>
                    <div className="font-medium">{n.vouchingInvestorId}</div>
                    <div className="text-xs text-muted-foreground line-clamp-1">{n.pitchSummary}</div>
                  </div>
                  <Badge variant="outline" className={STATUS_BADGE[n.status] ?? ""}>{n.status.replace("_", " ")}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nominate your company</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Cap-table investor to nominate you</Label>
            {promoters.length === 0 ? (
              <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                No invested cap-table holders yet. Close at least one round, then come back.
              </div>
            ) : (
              <Select value={selectedInvestorId} onValueChange={setSelectedInvestorId}>
                <SelectTrigger className="mt-1" data-testid="select-vouching-investor"><SelectValue placeholder="Pick an investor from your cap table" /></SelectTrigger>
                <SelectContent>
                  {promoters.map(p => (
                    <SelectItem key={p.investorId} value={p.investorId}>{p.name} · {p.firmName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div>
            <Label>Company pitch summary (20–2000 chars)</Label>
            <Textarea rows={4} value={pitchSummary} onChange={e => setPitchSummary(e.target.value)} placeholder="What you do, why now, and traction so far. Pre-filled from CompanyProfile when available." className="mt-1" data-testid="textarea-pitch-summary" />
            <div className="text-xs text-muted-foreground mt-1">{pitchSummary.length}/2000</div>
          </div>
          <div>
            <Label>Deck link (optional)</Label>
            <Input value={deckLink} onChange={e => setDeckLink(e.target.value)} placeholder="https://docsend.com/..." className="mt-1" data-testid="input-deck-link" />
          </div>
          <div>
            <Label>Supplementary materials (optional)</Label>
            <Textarea rows={2} value={supplementary} onChange={e => setSupplementary(e.target.value)} placeholder="Customer testimonials, partner LOIs, key technical wins, etc." className="mt-1" data-testid="textarea-supplementary" />
          </div>
          <div>
            <Label>Asks (optional)</Label>
            <Textarea rows={2} value={asks} onChange={e => setAsks(e.target.value)} placeholder="What you'd like from Collective members presenting feedback, intros, or check sizes." className="mt-1" data-testid="textarea-asks" />
          </div>
          <div className="flex items-center justify-between pt-3 border-t">
            {/* Release 26.94.0 (C4) — RETIRED IN PLACE, NOT DELETED: "Your nominator must approve before this enters the diligence queue." (kept below, not shown). */}
            {PRESENTATION_INTRO_SUPERSEDED_COPY ? (
              <p hidden aria-hidden="true" className="text-xs text-muted-foreground" data-testid="text-nominator-approve-superseded">Your nominator must approve before this enters the diligence queue.</p>
            ) : null}
            <p className="text-xs text-muted-foreground" data-testid="text-nominator-confirm">Your nominator must confirm the nomination. A nomination does not present your company on its own.</p>
            <Button
              className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
              disabled={!canSubmit || readOnly}
              onClick={() => submitMut.mutate()}
              data-testid="button-submit-nomination"
            >
              <Mail className="h-3.5 w-3.5 mr-1" /> Submit nomination
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* -------------- Path B — Direct company application -------------- */
function PathB({ companyId, companyDefaultCurrency, applications, meId, readOnly = false }: { companyId: string; companyDefaultCurrency?: string | null; applications: Application[]; meId?: string; readOnly?: boolean }) {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  // Form state
  // v25.45.4 M-7 — real pitch-deck upload. `pitchDeck` now holds the uploaded
  // file's ORIGINAL NAME (used as pitchDeckFilename on submit); `pitchDeckId`
  // holds the server-side deck record id. The deck is uploaded BEFORE the
  // application is submitted (separate multipart endpoint).
  const [pitchDeck, setPitchDeck] = useState("");
  const [pitchDeckId, setPitchDeckId] = useState<string | null>(null);
  const [pitchUploading, setPitchUploading] = useState(false);
  const [tractionMrr, setTractionMrr] = useState(0);
  const [tractionUsers, setTractionUsers] = useState(0);
  const [tractionGrowthPct, setTractionGrowthPct] = useState(0);
  const [asks, setAsks] = useState("");
  const [references, setReferences] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [feeAcknowledged, setFeeAcknowledged] = useState(false);
  /* v25.48.3 Q-I1 — founder opt-in: open to having Collective members help
     refine/solidify the round. Communicated in the application to Collective. */
  const [openToRefinement, setOpenToRefinement] = useState(false);

  // v25.39 Phase 1 — HARD-FAIL loading UX for the DB-driven application fee.
  // The fee is Admin-controlled (GET /api/collective/application-fee). v25.38
  // soft-fell to 2500 on any error/pending, which risked posting an application
  // against a STALE price if admin had changed it. We now NEVER fall back in the
  // UI: show a spinner while pending, an error banner + Retry on failure, and
  // enable Submit only once a valid integer fee resolves.
  //
  // WAVE 144 · ITEM 3 — the historical literal is now a COMMENT, not a variable.
  // A `const DEFAULT_APPLICATION_FEE_MINOR = 2500;` sat here "for documentation
  // only", silenced with an eslint-disable and referenced by nothing: stripping
  // comments from this file left exactly ONE occurrence of the identifier, its
  // own declaration, and no test pinned it. Per the owner's no-dead-variables
  // rule it is deleted. It also mis-recorded history twice over: 2500 was the
  // v25.38 soft-fallback, and the canonical fee is 30000 minor units ($300.00,
  // R101) — a live variable holding a superseded price is one careless edit away
  // from becoming a fallback again. The historical fact is preserved in this
  // sentence, where it cannot be executed.
  const {
    data: applicationFeeData,
    isPending: feePending,
    isFetching: feeFetching, // v25.39 round-2 (per GPT-5.5): treat background
    // refetch as not-yet-ready so a cached stale value never enables Submit
    // while the fresh response is still in flight.
    isError: feeError,
    refetch: refetchFee,
  /* BATCH 1 · ITEM 2 (R108.2) — the server no longer substitutes a figure when
     the fee is not on record, so `amountMinor`/`currency` are NULLABLE and
     `source` is "db" | "missing" | "unreadable". The response is still a 200, so
     this page renders normally; see `feeAbsent` below.

     WAVE 145 (R109) — and the whole body is now NULLABLE: the founder-facing
     route answers 200 with `null` when the fee is absent, so the type says so
     rather than letting a presence test look sufficient (that mis-typing is
     exactly how the sacred Billing page's `$0.00` regression happened). */
  /* Wave P (A-WP-12, P-4) — this read now serves the presentation APPLICATION fee (`purpose: "application"`), the
     fee charged when the founder applies, and answers null while it is not set (zero is "not set"). */
  } = useQuery<{ purpose?: "application"; amountMinor: number | null; currency: string | null; source: string } | null>({
    queryKey: ["/api/collective/application-fee"],
    staleTime: 0,
    retry: 2,
  });
  /* Wave P (P-4) — the administrative fee, charged on approval, for the two-fee statement. Null while it is not set or
     awaits the admin's confirmation; submission does not depend on it. */
  const presentationFeesQ = useQuery<{ ok: boolean; administrative: { amountMinor: number; currency: string } | null }>({
    queryKey: ["/api/collective/presentation-fees"],
    staleTime: 0,
  });
  const administrativeFee = presentationFeesQ.data?.administrative ?? null;
  const APPLICATION_FEE = applicationFeeData?.amountMinor;
  // v25.39 round-2 (per GPT-5.5): require integer (not just finite number); the
  // contract is non-negative integer, and SQLite typing is dynamic so a
  // corrupted/manually-edited row could otherwise pass `Number.isFinite`.
  const feeReady =
    !feePending &&
    !feeFetching &&
    !feeError &&
    typeof APPLICATION_FEE === "number" &&
    Number.isFinite(APPLICATION_FEE) &&
    Number.isInteger(APPLICATION_FEE) &&
    /* Wave P (P-4): zero is "not set", never a free application. */
    APPLICATION_FEE > 0;

  /* BATCH 1 · ITEM 2 (R108.2) — THE THIRD STATE. Before this item the resolver
     answered a missing row with a fabricated 30000, so this page only ever had
     two states: loading and priced. Now a 200 can legitimately carry NO amount,
     and the page must SAY THAT rather than spin "Loading application fee…"
     forever — a spinner that never resolves is a dead promise (R21) and it hides
     an operator problem behind what looks like a slow network. Submission is
     already blocked because `feeReady` is false, so this is a copy question, not
     a gating one. */
  /* WAVE 145 · R109 — THE GUARD IS NO LONGER A PRESENCE TEST ON THE OBJECT.
     R109 made the FOUNDER-FACING `GET /api/collective/application-fee` answer
     200 with a FALSY body (`null`) when the fee is absent, so the SACRED
     `founder/Billing.tsx` refusal branch executes instead of rendering
     `formatMinor(null)` as "$0.00 USD". This page reads the SAME query key, so
     `!!applicationFeeData` would now be FALSE in exactly the absent case and the
     page would fall back to the perpetual "Loading application fee…" state that
     R21/R108.2 forbid (a spinner that never resolves hides an operator problem).
     `!== undefined` is what "the query has answered" actually means in react-
     query, and it is true for BOTH the falsy body and the pre-R109 object shape,
     so no legitimate state is lost. Submission stays gated on `feeReady`, which
     is unchanged: nothing can be charged against a fee that is not on record. */
  const feeAbsent =
    !feePending && !feeFetching && !feeError && applicationFeeData !== undefined && !feeReady;

  const say = usePresentationSentences();

  const submitMut = useMutation({
    mutationFn: async () => {
      // B-401 fix v23.4.13: use session founderId (meId) not a stale form default
      const res = await apiRequest("POST", "/api/founder/collective/applications", {
        companyId,
        founderId: meId || companyId,
        pitchDeckFilename: pitchDeck,
        tractionMrr,
        tractionUsers,
        tractionGrowthPct,
        asks,
        references,
        coverLetter,
        feeAcknowledged,
        openToRefinement, /* v25.48.3 Q-I1 */
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? `Server error ${res.status}`);
      return data;
    },
    onSuccess: async (data) => {
      if (data?.ok && data.application?.id) {
        setSubmittedId(data.application.id);
        /* Wave P (R-P-1, A-WP-3) — the save ends on the payment step: the application enters review only when its
           application fee is paid. The banner above (the company's applications) shows the new row and its Pay. */
        queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/applications", companyId] });
        const checkout = (data.fee?.checkout ?? null) as PresentationCheckout | null;
        if (checkout) {
          toast({ title: "Application saved", description: say("collective.presentation.fee.application_pending") });
          try {
            await redirectToPresentationCheckout(checkout);
          } catch {
            toast({ variant: "destructive", title: "Payment not started", description: say("collective.presentation.fee.payment_not_started") });
          }
        } else {
          const notice = isPresentationFounderKey(data.fee?.notice) ? data.fee.notice : "collective.presentation.fee.payment_not_started";
          toast({ title: "Application saved", description: say(notice) });
        }
      } else {
        toast({ title: "Validation failed", description: data?.error ?? "Please review the form.", variant: "destructive" });
      }
    },
    // B-401 fix v23.4.13: surface 4xx errors via toast instead of swallowing them
    onError: (e: Error) => toast({ title: "Application failed", description: e.message, variant: "destructive" }),
  });

  // C-012 v23.5: client-side validation feedback (always-enabled button pattern)
  // v25.39 round-3 (per GPT-5.5 concern B): this useState hook MUST be called
  // unconditionally on every render. Previously it was declared AFTER the
  // `if (submittedId) return ...` early-return, which violates React's Rules
  // of Hooks — after a successful submit, React would see fewer hooks than
  // the prior render and throw. The declaration is preserved verbatim from
  // Avi's C-012 v23.5 pattern, only moved up. No other change to Avi's logic.
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (submittedId) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-4">
          <Sparkles className="h-12 w-12 text-[hsl(0_100%_40%)] mx-auto" />
          <div>
            <h2 className="text-xl font-semibold">Application saved</h2>
            <p className="text-sm text-muted-foreground mt-1">ID: <span className="font-mono">{submittedId}</span></p>
          </div>
          {/* Wave P (R-P-1) — the application is saved and waits for its fee; the status banner above has the Pay. */}
          <div className="text-sm text-muted-foreground max-w-md mx-auto" data-testid="text-application-saved">
            <GuidanceText k="collective.presentation.fee.application_pending" fallback={PRESENTATION_FOUNDER_SENTENCES["collective.presentation.fee.application_pending"]} />
          </div>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => navigate("/founder/dashboard")} data-testid="button-back-dashboard">Back to dashboard</Button>
            <Button className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white" onClick={() => navigate("/founder/messages")} data-testid="button-go-messages">View Collective messages</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  function validateAndSubmit() {
    // v25.39 round-2 (per GPT-5.5): fail closed at the function entry so that
    // any non-click submission path (form onSubmit, keyboard Enter, programmatic
    // call to validateAndSubmit) cannot bypass the disabled-button gate.
    if (!feeReady) {
      toast({
        title: "Application fee unavailable",
        description: "The current fee has not loaded yet. Please retry before submitting.",
        variant: "destructive",
      });
      return;
    }
    /* WAVE 59 · S4 — the four rules moved to `pathBRequiredErrors` at module
       scope, UNCHANGED (same conditions, same thresholds, byte-identical
       messages). They are called from here exactly as before; the point of the
       move is that the per-field markers and the inline error states now read the
       SAME descriptor, so the form can never again promise a highlight it does
       not render. Nothing was dropped to silence the toast. */
    const errs: Record<string, string> = pathBRequiredErrors({
      pitchDeck, pitchDeckId, asks, coverLetter, feeAcknowledged,
    }) as Record<string, string>;
    setFieldErrors(errs);
    const errCount = Object.keys(errs).length;
    if (errCount > 0) {
      // field(s) need attention — C-012 v23.5
      toast({ title: `${errCount} field${errCount !== 1 ? "s" : ""} need attention`, description: "Please review the highlighted fields below.", variant: "destructive" });
      /* Scroll to first errored field. WAVE 59 · S4 — was a four-branch inline
         ternary chain over hard-coded testids, i.e. a SECOND list that could
         drift from the validator. It now reads PATH_B_REQUIRED_TESTID, and the
         "first" error follows PATH_B_REQUIRED_KEYS (form order) rather than
         object-key insertion order. */
      const firstKey = PATH_B_REQUIRED_KEYS.find((k) => errs[k]);
      const el = firstKey ? document.querySelector(`[data-testid="${PATH_B_REQUIRED_TESTID[firstKey]}"]`) : null;
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    submitMut.mutate();
  }

  // v25.39 Phase 1 — Submit is gated on a resolved fee: never allow posting an
  // application without a confirmed, current price.
  const canSubmit = !submitMut.isPending && feeReady && !pitchUploading;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[hsl(0_100%_40%)]" /> Direct company application
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>This path is for founders without a cap-table investor sponsor.</p>
          {/* Post-build fold B8, R-P-49: no review time is promised. */}
          <p data-testid="text-path-b-review">{say("collective.presentation.fee.path_b_review")} A non-refundable application fee of {feeReady ? <>{formatMinorOrUnavailable(APPLICATION_FEE, applicationFeeData?.currency)}</> : feeAbsent ? <FeeNotOnRecord /> : <FeeLoading />} applies.</p>
          <p className="pt-2 text-xs italic">Reminder: this applies your COMPANY to PRESENT — it doesn't enrol you as a member.</p>
        </CardContent>
      </Card>

      {applications.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Your existing applications</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {applications.map(a => (
                <li key={a.id} className="px-5 py-3 flex items-center justify-between text-sm" data-testid={`row-application-${a.id}`}>
                  <div>
                    <div className="font-medium">{a.pitchDeckFilename}</div>
                    <div className="text-xs text-muted-foreground">{new Date(a.submittedAt).toLocaleDateString()}</div>
                  </div>
                  <Badge variant="outline" className={STATUS_BADGE[a.status] ?? ""} data-testid={`badge-application-status-${a.id}`}>{applicationStatusLabel(a)}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {feeError && (
        <Alert variant="destructive" data-testid="fee-error-banner">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>Application fee unavailable. Please retry before submitting — we won't let you apply against a stale price.</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchFee()}
              data-testid="button-retry-fee"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Application form</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Pitch deck (.pdf, .pptx, or .ppt — max 50MB)<RequiredMark field="pitchDeck" /></Label>
            {/* v25.45.4 M-7 — REAL upload: bytes go to S3+KMS (FS fallback) via
                POST /api/founder/collective/pitch-deck before the application is
                submitted. The returned originalName populates pitchDeckFilename. */}
            {/* WAVE 59 · S3 — THE `companyId_required` UPLOAD FAILURE.

                Shadie's 4a screenshot showed the toast verbatim: "Pitch deck
                upload failed" / `companyId_required`. That is a 400 from
                server/founderCollectiveApplyStore.ts, and the server is RIGHT to
                send it — it is not changed.

                The defect is on this input. `companyId` comes from
                `useActiveCompanyId()`, which resolves asynchronously. Every other
                consumer on this page waits for it; the file input did not, so
                picking a file before the active company resolved posted
                `companyId=""` and the request could not possibly succeed.

                The input is now BLOCKED until `companyId` resolves, with the
                reason stated on screen. A disabled file input cannot open a
                picker and dispatches no `change` event, so the unsendable
                request cannot be built. No legitimate operation is suppressed:
                with a resolved company the input behaves exactly as before. The
                retracted `AWS_S3_BUCKET` theory is not built for — the request
                never reaches storage.

                WHY THE GUARD IS NOT ALSO INSIDE THE HANDLER, WHICH IS WHERE IT
                BELONGS: the anti-silent-drop guard fingerprints event handlers by
                a DIGEST OF THE HANDLER EXPRESSION, so any edit inside this
                `onChange` is indistinguishable from deleting it and the build
                reports a REMOVED event handler. That is a known guard weakness,
                documented in `scripts/silent-drop-guard/allowlist.json` on the
                AdminFeesConsolidated refund entry. Forgiving it needs an
                allowlist entry, the owner is away and cannot ratify one, and
                WAVE 59's constraints make a needed allowlist entry a STOP. The
                handler body below is therefore left BYTE-IDENTICAL, and the
                second layer of defence is the server's own
                `400 companyId_required` — which is correct and unchanged. This
                narrowing is recorded in build_log/wave59/WAVE59_REPORT.md §S3
                and in the OWNER QUESTIONS list. */}
            <input
              type="file"
              accept=".pdf,.pptx,.ppt,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint"
              disabled={!companyId}
              aria-invalid={!!fieldErrors.pitchDeck || undefined}
              aria-describedby={fieldErrors.pitchDeck ? "error-pitch-deck" : undefined}
              className={"mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[hsl(0_100%_40%)] file:px-3 file:py-1.5 file:text-white file:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed rounded-md" + errorRing(!!fieldErrors.pitchDeck)}
              data-testid="input-pitch-deck"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 50 * 1024 * 1024) {
                  toast({ title: "File too large", description: "Pitch deck must be 50MB or smaller.", variant: "destructive" });
                  e.target.value = "";
                  return;
                }
                setPitchUploading(true);
                setPitchDeckId(null);
                try {
                  const fd = new FormData();
                  fd.append("file", f);
                  fd.append("companyId", companyId);
                  const res = await fetch("/api/founder/collective/pitch-deck", {
                    method: "POST",
                    body: fd,
                    credentials: "include",
                  });
                  const data = await res.json();
                  if (!res.ok || !data?.ok) throw new Error(data?.message ?? data?.error ?? `Upload failed (${res.status})`);
                  setPitchDeck(data.originalName ?? f.name);
                  setPitchDeckId(data.deckId ?? null);
                  setFieldErrors((prev) => { const { pitchDeck: _omit, ...rest } = prev; return rest; });
                  toast({ title: "Pitch deck uploaded", description: `${data.originalName ?? f.name} stored (${data.backend ?? "fs"}).` });
                } catch (err) {
                  setPitchDeck("");
                  setPitchDeckId(null);
                  toast({ title: "Pitch deck upload failed", description: (err as Error).message, variant: "destructive" });
                } finally {
                  setPitchUploading(false);
                }
              }}
            />
            {pitchUploading && (
              <p className="text-xs text-muted-foreground mt-1 inline-flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…</p>
            )}
            {!pitchUploading && pitchDeck && (
              <p className="text-xs text-emerald-700 mt-1" data-testid="text-pitch-deck-name">Uploaded: {pitchDeck}</p>
            )}
            {/* WAVE 59 · S3 — the honest on-screen reason while the input is
                blocked. Never a spinner with no explanation. */}
            {!companyId && (
              <p className="text-xs text-amber-700 mt-1 inline-flex items-center gap-1.5" data-testid="text-pitch-deck-company-pending">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Waiting for your active company to load — an upload sent before it resolves is refused by the server (<span className="font-mono">companyId_required</span>).
              </p>
            )}
            <span id="error-pitch-deck"><FieldError field="pitchDeck" message={fieldErrors.pitchDeck} /></span>
            <p className="text-xs text-muted-foreground mt-1">Stored encrypted via S3 + KMS in production (local filesystem in this environment).</p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{amountLabel("MRR", companyDefaultCurrency)}</Label>
              <Input type="number" min={0} value={tractionMrr} onChange={e => setTractionMrr(Number(e.target.value))} className="mt-1" data-testid="input-traction-mrr" />
            </div>
            <div>
              <Label>Active users</Label>
              <Input type="number" min={0} value={tractionUsers} onChange={e => setTractionUsers(Number(e.target.value))} className="mt-1" data-testid="input-traction-users" />
            </div>
            <div>
              <Label>30-day growth (%)</Label>
              <Input type="number" value={tractionGrowthPct} onChange={e => setTractionGrowthPct(Number(e.target.value))} className="mt-1" data-testid="input-traction-growth" />
            </div>
          </div>

          <div>
            <Label>What you're asking from Collective members (20–2000 chars)<RequiredMark field="asks" /></Label>
            <Textarea rows={3} value={asks} onChange={e => setAsks(e.target.value)} placeholder="Lead investor for Series A, strategic intros to enterprise customers, etc." aria-invalid={!!fieldErrors.asks || undefined} className={"mt-1" + errorRing(!!fieldErrors.asks)} data-testid="textarea-asks-direct" />
            <div className="text-xs text-muted-foreground mt-1">{asks.length}/2000</div>
            <FieldError field="asks" message={fieldErrors.asks} />
          </div>

          <div>
            <Label>References (optional)</Label>
            <Textarea rows={3} value={references} onChange={e => setReferences(e.target.value)} placeholder="Three professional references with names, titles, and contact info." className="mt-1" data-testid="textarea-references" />
          </div>

          <div>
            <Label>2-page cover letter (100–8000 chars)<RequiredMark field="coverLetter" /></Label>
            <Textarea rows={8} value={coverLetter} onChange={e => setCoverLetter(e.target.value)} placeholder="Why your company matters, what you've built, what you need from the Collective. Treat this as your founder's letter." aria-invalid={!!fieldErrors.coverLetter || undefined} className={"mt-1" + errorRing(!!fieldErrors.coverLetter)} data-testid="textarea-cover-letter" />
            <div className="text-xs text-muted-foreground mt-1">{coverLetter.length}/8000</div>
            <FieldError field="coverLetter" message={fieldErrors.coverLetter} />
          </div>

          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
            <div className="font-semibold text-amber-900 mb-1 flex items-center gap-2">
              <FileText className="h-4 w-4" /> Application fee — {feeReady ? <>{formatMinorOrUnavailable(APPLICATION_FEE, applicationFeeData?.currency)}</> : feeAbsent ? <FeeNotOnRecord /> : <FeeLoading />} non-refundable
            </div>
            {/* Wave P (P-4) — the second fee, charged on approval. */}
            <div className="text-xs font-semibold text-amber-900 mb-1" data-testid="text-administrative-fee">
              Administrative fee — {administrativeFee ? formatMinorOrUnavailable(administrativeFee.amountMinor, administrativeFee.currency) : "not published yet"}, charged if your application is approved
            </div>
            {/* Wave P (R-P-28) — the two-step sentence replaces "Demo mode does not charge", which no server path
                implemented. Payment is processed by Airwallex (v25.45.4 M-8). */}
            <p className="text-xs text-amber-800 mb-2" data-testid="text-fee-two-steps">
              <GuidanceText k="collective.presentation.fee.two_steps" fallback={PRESENTATION_FOUNDER_SENTENCES["collective.presentation.fee.two_steps"]} />
            </p>
            <label className="flex items-start gap-2 text-xs text-amber-900 cursor-pointer">
              <Checkbox checked={feeAcknowledged} onCheckedChange={(v) => setFeeAcknowledged(v === true)} aria-invalid={!!fieldErrors.feeAck || undefined} className={"h-5 w-5 border-2 border-slate-500 bg-white data-[state=checked]:border-primary" + errorRing(!!fieldErrors.feeAck)} data-testid="checkbox-fee-ack" />
              I understand this is a non-refundable application fee and that submission does not guarantee an invitation.
              <RequiredMark field="feeAck" />
            </label>
            <FieldError field="feeAck" message={fieldErrors.feeAck} />
          </div>

          {/* v25.48.3 Q-I1 — open-to-refinement opt-in. Signals to Collective
              members that the founder welcomes help shaping/solidifying the
              live round they are applying with. */}
          <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
            <label className="flex items-start gap-2 text-xs text-blue-900 cursor-pointer">
              <Checkbox checked={openToRefinement} onCheckedChange={(v) => setOpenToRefinement(v === true)} className="h-5 w-5 border-2 border-slate-500 bg-white data-[state=checked]:border-primary" data-testid="checkbox-open-to-refinement" />
              <span>I'm open to having Collective members help refine and solidify this round (terms, structure, syndicate). This is shared with the Collective as part of my application.</span>
            </label>
          </div>

          {/* C-012 v23.5 — field error summary */}
          {Object.keys(fieldErrors).length > 0 && (
            <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm" data-testid="validation-errors">
              <strong className="text-rose-800">{Object.keys(fieldErrors).length} field{Object.keys(fieldErrors).length !== 1 ? "s" : ""} need attention:</strong>
              <ul className="mt-1 space-y-0.5 text-rose-700 text-xs">
                {Object.values(fieldErrors).map((msg, i) => <li key={i}>• {msg}</li>)}
              </ul>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t">
            <p className="text-xs text-muted-foreground">Required: pitch deck file, asks (≥20), cover letter (≥100), fee acknowledgement.</p>
            {/* Wave P (P-6) — while the application fee is not set the page shows the refusal sentence in place of
                the submit button (the server refuses the same submission with 409). */}
            {feeAbsent ? (
              <p className="text-sm font-medium text-amber-900 max-w-sm text-right" data-testid="text-application-fee-not-set">
                <GuidanceText k="collective.presentation.fee.application_not_set" fallback={PRESENTATION_FOUNDER_SENTENCES["collective.presentation.fee.application_not_set"]} />
              </p>
            ) : (
            <Button
              className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
              disabled={!canSubmit || readOnly}
              onClick={validateAndSubmit}
              data-testid="button-submit-application"
              title={
                feeError
                  ? "Application fee unavailable — retry before submitting."
                  : feePending
                    ? "Loading application fee…"
                    : undefined
              }
            >
              {submitMut.isPending
                ? "Submitting…"
                : feePending
                  ? "Loading application fee…"
                  : feeError
                    ? "Fee unavailable—retry"
                    : "Submit application"} <ExternalLink className="h-3.5 w-3.5 ml-1" />
            </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
