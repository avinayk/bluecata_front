/* W3-B / C-5 — Accredited-investor SELF-CERTIFICATION capture surface.
 *
 * Reusable, self-contained capture card. Reads the served clause (version,
 * text, criteria, validity) + this investor's current declaration status from
 * GET /api/investor/compliance/accreditation-declaration, and records a signed
 * attestation via POST to the same route. The clause version and criterion ids
 * are ALWAYS server-authoritative — this component never sends a text blob.
 *
 * Rule #13 — the full legal name (typed signature) is MANDATORY: submit stays
 * disabled unless the acknowledgment is ticked, the signature is ≥2 chars, AND
 * at least one eligibility criterion is checked.
 *
 * Wired into the investor Collective-application flow and investor settings so
 * an individual can self-certify at apply time or re-certify later.
 */
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
import { reloadQueriesFresh } from "@/lib/freshQueryReload";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { NoticeScrollCue, NoticeUnavailable, useScrollOverflow } from "@/components/collective/CollectiveNoticeParts";
import {
  collectiveLegalCopyLabel, displayedNoticeOf, isUsableCollectiveNotice, splitCollectiveNoticeLead,
  type CollectiveLegalCopy, type CollectiveLegalCopySlot, type DisplayedCollectiveNotice,
} from "@shared/collectiveLegalCopy";

/* WAVE 215 — the criterion now carries its jurisdiction and how far the platform
   can stand behind any figure in its label. Both are optional so a criterion
   served under a superseded clause version still renders. */
type ThresholdConfidence = "verified" | "counsel_ratified" | "unverified";

interface AccreditationCriterion {
  id: string;
  region: string;
  label: string;
  jurisdiction?: string;
  confidence?: ThresholdConfidence;
  counselNote?: string;
  source?: string;
}

interface AccreditationJurisdictionDef {
  code: string;
  name: string;
  label: string;
  aliases?: string[];
}

interface AccreditationDeclarationRow {
  id: string;
  clauseVersion: string;
  criteria: string[];
  signatureName: string;
  signedAt: string;
  jurisdiction: string | null;
}

/** Collective registration W1 (D6) / W2 — appended, validity-aware gate read. */
export type AccreditationGateRead =
  | {
      readable: true;
      status: "none" | "self_certified" | "verified" | string;
      source: "profile" | "declaration" | "none" | string;
      jurisdiction: string | null;
      scope: string;
      signedAt: string | null;
      validUntil: string | null;
      declaration: {
        id: string; clauseVersion: string; signedAt: string; signedAtReadable: boolean;
        validUntil: string | null; current: boolean; jurisdiction: string | null;
      } | null;
    }
  | { readable: false };

export interface AccreditationStatusResponse {
  ok: boolean;
  clause: {
    version: string;
    text: string;
    ack: string;
    criteria: AccreditationCriterion[];
    validityDays: number;
    /* WAVE 215 — served by the route so the surface cannot invent a tenth
       jurisdiction or a criterion the server would refuse. */
    jurisdictions?: AccreditationJurisdictionDef[];
    criteriaByJurisdiction?: Record<string, AccreditationCriterion[]>;
    posture?: string;
    clauseTextSha256?: string | null;
  };
  accredited: boolean;
  signedCurrent: boolean;
  declaration: AccreditationDeclarationRow | null;
  /* Collective registration W1 (D6) — the validity-aware gate the Collective enforces. */
  gate?: AccreditationGateRead;
  /* WAVE 215 — the wording the stored declaration was actually signed under. */
  signedClause?: {
    version: string;
    text: string | null;
    textSha256: string | null;
    criteria: AccreditationCriterion[];
    supersededByCurrentVersion: boolean;
  } | null;
}

/**
 * WAVE 215 — resolve typed free text to one of the SERVED jurisdiction codes.
 * The candidate list comes from the server payload, never from a list hardcoded
 * here, so this surface cannot offer a jurisdiction the capture route would then
 * refuse. Returns `""` when the text resolves to nothing, which leaves the
 * selection untouched rather than guessing.
 */
function resolveTypedJurisdiction(raw: string, defs: AccreditationJurisdictionDef[]): string {
  const needle = raw.trim().toLowerCase();
  if (!needle) return "";
  for (const j of defs) {
    if (needle === j.code.toLowerCase()) return j.code;
    if (needle === j.name.toLowerCase()) return j.code;
    if ((j.aliases ?? []).some((a) => a.toLowerCase() === needle)) return j.code;
  }
  return "";
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const ENDPOINT = "/api/investor/compliance/accreditation-declaration";

/* W2 A7 — optional legal-copy slot props. Callers (e.g. the Collective
   first-sign-on blocker) may pass either `legalCopy` directly (already
   fetched, e.g. from `GET /api/collective/gate-state`) or a `copySlot`
   identifier for future direct-fetch callers. When present we render the
   `accreditation_declaration_indemnity` slot body + NON-LEGAL-ADVICE badge
   above the existing clause text. Neither prop changes any existing
   behavior, testids, or the KYC-is-separate disclosure below. */
export function AccreditationDeclaration({
  onSigned,
  copySlot,
  legalCopy,
  hideOptionalKycUpload = false,
  entryGateCopy,
  requireEntryNotices = false,
  onReloadNotices,
  reloadingNotices = false,
}: {
  onSigned?: () => void;
  copySlot?: CollectiveLegalCopySlot;
  legalCopy?: CollectiveLegalCopy;
  /* Collective registration W2 (2.7): the application wizard already has its own
     identity-document step, so the "Optional: upload KYC documents" link would send
     the applicant away mid-application. Default false — every other caller is unchanged. */
  hideOptionalKycUpload?: boolean;
  /* v26.94.0 (B-WD-6) — the entry screen's companion notice (text 1). With `requireEntryNotices` the submit waits
     until both notices are loaded and sends the two the screen displayed. Default off — other callers unchanged. */
  entryGateCopy?: CollectiveLegalCopy;
  requireEntryNotices?: boolean;
  /* M2 — reads the entry screen's notices again (Retry, and after a refused stale notice); settles once the new
     answer has arrived. Only the entry screen passes it. */
  onReloadNotices?: () => Promise<unknown>;  /* resolves true only when a new answer was read; anything else keeps the form disarmed */
  reloadingNotices?: boolean;
} = {}) {
  const { toast } = useToast();
  const [acceptedTuple, setAcceptedTuple] = useState<string | null>(null);
  /* M2 — a refused stale notice disarms the form until the notices have been read again. */
  const [noticesStale, setNoticesStale] = useState(false);
  const [noticeRefusal, setNoticeRefusal] = useState<string | null>(null);
  const [reviewCurrent, setReviewCurrent] = useState(false);
  const [signatureName, setSignatureName] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  /* WAVE 215 — the ONE jurisdiction being declared under. Empty means nothing has
     been chosen, and nothing can be signed while it is empty. */
  const [jurisdictionCode, setJurisdictionCode] = useState("");
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  /* WAVE 215 — quick-find, APPENDED rather than folded into the text box's own
     onChange (see R143.1 note at that input). Typing a country name or code in the
     free-text box selects the matching jurisdiction above; text that matches
     nothing leaves the selection alone rather than guessing. This never becomes
     the declared jurisdiction — only the selector's value is submitted. */
  const { data, isLoading, isError } = useQuery<AccreditationStatusResponse>({
    queryKey: [ENDPOINT],
    retry: false,
    queryFn: async () => (await apiRequest("GET", ENDPOINT)).json(),
  });

  const selectedCriteria = Object.keys(checked).filter((id) => checked[id]);

  // Every value, including the displayed tuple, is captured at the click.
  // Mutation execution/refetch may not substitute another version's wording.
  const signMutation = useMutation({
    mutationFn: async (body: {
      criteria: string[]; signatureName: string; jurisdiction?: string;
      displayedClauseVersion: string; displayedClauseTextSha256: string;
      displayedNotices?: DisplayedCollectiveNotice[];
    }) => {
      const j = await (await apiRequest("POST", ENDPOINT, body)).json();
      if (!j.ok) throw new Error(j.message || j.error || "sign_failed");
      return j as { declaration: AccreditationDeclarationRow };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ENDPOINT] });
      setAcceptedTuple(null);
      setReviewCurrent(false);
      toast({ title: "Accreditation self-certification recorded" });
      onSigned?.();
    },
    onError: (e: any) => {
      /* B-WD-6, M2 — a notice the server no longer holds, or a list it could not match: nothing was recorded. The
         form is disarmed and the tick cleared, the notices are read again, and the member may tick again only once
         fresh notices have arrived. The server's sentence tells the member what to do. */
      if (e instanceof ApiError && (e.code === "DISPLAYED_NOTICE_NOT_CURRENT" || e.code === "DISPLAYED_NOTICES_INVALID")) {
        setAcceptedTuple(null);
        setNoticeRefusal(e.message || null);
        setNoticesStale(true);
        void reloadEntryNotices();
      }
      /* Re-check fix 1 — the server could not check the notices just now: nothing was recorded. The form is
         disarmed and the tick cleared; the refusal stays on screen with a Retry that reads the notices again, and
         the form re-arms only once a valid answer has arrived. */
      if (e instanceof ApiError && e.code === "DISPLAYED_NOTICE_CHECK_UNAVAILABLE") {
        setAcceptedTuple(null);
        setNoticeRefusal(e.message || null);
        setNoticesStale(true);
      }
      toast({ title: "Could not record certification", description: e?.message, variant: "destructive" });
    },
  });

  /* Re-check fix 1 — reads the entry notices again (after a refusal, or from its Retry). The form stays disarmed
     unless the new answer was read; whether the notices in it are usable is then checked by `noticesReady`. */
  async function reloadEntryNotices() {
    setNoticesStale(true);
    let ok: unknown = true;
    try {
      ok = await (onReloadNotices ? onReloadNotices() : reloadQueriesFresh(queryClient, ["/api/collective/gate-state"]));
    } catch {
      ok = false;
    }
    /* Lead confirmation of 725fec6e — re-arm only on a confirmed fresh answer (true), never on an unknown result. */
    if (ok === true) {
      setNoticesStale(false);
      setNoticeRefusal(null);
    }
  }

  /* B-WD-6, M2, re-check fix 1 — the notices this entry screen displays, or null when the caller does not ask for
     them. One rule (isUsableCollectiveNotice) for rendering, readiness and Retry: both exact slots, each with a known
     source, a body that is not blank and a version the server accepts; never while they are being read again. */
  const gateNotice = displayedNoticeOf(entryGateCopy, "collective_gate_indemnity");
  const declarationNotice = displayedNoticeOf(legalCopy, "accreditation_declaration_indemnity");
  const entryNotices: DisplayedCollectiveNotice[] | null = requireEntryNotices
    ? [gateNotice, declarationNotice].filter((n): n is DisplayedCollectiveNotice => n !== null)
    : null;
  const noticesReady = entryNotices === null || (gateNotice !== null && declarationNotice !== null);
  const noticesArmed = noticesReady && !noticesStale && !reloadingNotices;
  const declarationParts = isUsableCollectiveNotice(legalCopy, "accreditation_declaration_indemnity") ? splitCollectiveNoticeLead(legalCopy.body) : null;
  const [declarationScrollRef, declarationOverflows] = useScrollOverflow<HTMLDivElement>(declarationParts?.rest);
  /* The notice tuple is part of what the tick accepts and is attached at the click as the mutation's variables;
     the click handlers themselves are unchanged. A notice that changes after the tick clears it. */
  const signMut = {
    ...signMutation,
    mutate: (vars: Parameters<typeof signMutation.mutate>[0]) => {
      if (!noticesArmed) return;
      setNoticeRefusal(null);
      signMutation.mutate(entryNotices === null ? vars : { ...vars, displayedNotices: entryNotices.map((n) => ({ ...n })) });
    },
  };

  const clause = data?.clause;
  const currentForm = !data?.declaration || reviewCurrent;
  const displayedVersion = currentForm ? clause?.version : data?.signedClause?.version;
  const displayedText = currentForm ? clause?.text : data?.signedClause?.text;
  const displayedDigest = currentForm ? clause?.clauseTextSha256 : data?.signedClause?.textSha256;
  const tupleAvailable = typeof displayedVersion === "string" && !!displayedVersion &&
    typeof displayedText === "string" && !!displayedText &&
    typeof displayedDigest === "string" && /^[0-9a-f]{64}$/.test(displayedDigest) &&
    (currentForm || displayedVersion === data?.declaration?.clauseVersion);
  const tupleKey = JSON.stringify([
    currentForm ? "current" : "reaffirmation", displayedVersion, displayedText, displayedDigest,
    currentForm ? null : data?.declaration?.id, entryNotices,
  ]);
  const accepted = tupleAvailable && acceptedTuple === tupleKey;
  useEffect(() => { setAcceptedTuple(null); }, [tupleKey]);
  const version = displayedVersion ?? data?.declaration?.clauseVersion ?? "—";
  const criteria = clause?.criteria ?? [];
  const alreadySignedCurrent = !!data?.signedCurrent;

  /* WAVE 215 — THE CLOSURE OF THE BLANKET TICK, ON THE SURFACE.
     Only the chosen jurisdiction's criteria are offered. Until a jurisdiction is
     chosen the list is EMPTY, so there is no state of this form in which an
     investor can tick an eligibility box that is not tied to a named regime.
     `clause.criteriaByJurisdiction` is served by the route; the flat
     `clause.criteria` is retained for callers reading the older shape and is used
     only as a filter fallback, never as an unscoped list to render. */
  const jurisdictionDefs = clause?.jurisdictions ?? [];
  const scopedCriteria: AccreditationCriterion[] = jurisdictionCode
    ? (clause?.criteriaByJurisdiction?.[jurisdictionCode] ??
       criteria.filter((c) => c.jurisdiction === jurisdictionCode))
    : [];

  /* Ticks that belong to a jurisdiction other than the current selection are not
     submitted, so switching jurisdiction cannot silently carry a foreign
     criterion into the declaration. */
  const scopedIds = new Set(scopedCriteria.map((c) => c.id));
  const submittableCriteria = selectedCriteria.filter((id) => scopedIds.has(id));

  /* The appended quick-find. Runs only when the free-text box changes and only
     when it resolves to one of the SERVED codes. */
  useEffect(() => {
    const resolved = resolveTypedJurisdiction(jurisdiction, jurisdictionDefs);
    if (resolved) setJurisdictionCode(resolved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jurisdiction, clause?.version]);

  const canSubmit =
    accepted &&
    signatureName.trim().length >= 2 &&
    jurisdictionCode.trim().length > 0 &&
    submittableCriteria.length > 0;
  const chooseIntention = (fresh: boolean) => {
    setAcceptedTuple(null); setChecked({}); setSignatureName("");
    setJurisdiction(""); setJurisdictionCode(""); setReviewCurrent(fresh);
  };

  return (
    <Card
      className="p-6"
      style={{
        background: "var(--cv-surface, #ffffff)",
        borderColor: "var(--cv-border, #e2e8f0)",
        color: "var(--cv-text, #0f172a)",
      }}
      data-testid="accreditation-card"
    >
      <div className="mb-4">
        <div className="text-xs uppercase tracking-wide" style={{ color: "var(--cv-text-muted, #64748b)" }}>
          Accredited-investor self-certification
        </div>
        {/* Wave 6 CAP-27 — plain title inserted before the version element; the
            version itself is secondary. The raw version string and the signed
            tuple are unchanged. */}
        <div className="text-lg font-semibold" data-testid="accreditation-title" style={{ color: "var(--cv-heading, #041e41)" }}>
          Accredited-investor declaration
        </div>
        <div className="text-xs" data-testid="accreditation-version" style={{ color: "var(--cv-heading, #041e41)" }}>
          {version}
        </div>
      </div>

      {isLoading && (
        <div className="text-sm" data-testid="accreditation-loading" style={{ color: "var(--cv-text-muted, #64748b)" }}>
          Loading…
        </div>
      )}

      {isError && (
        <div
          className="rounded-md border p-4 text-sm"
          data-testid="accreditation-error"
          style={{ background: "var(--cv-warn-bg, #fffbeb)", borderColor: "var(--cv-warn-border, #fde68a)", color: "var(--cv-warn-text, #92400e)" }}
        >
          Unable to load the certification right now. Please refresh.
        </div>
      )}

      {!isLoading && !isError && clause && (
        <>
          {/* M2/M3 — on the entry screen a declaration notice missing from the answer, or withdrawn with no approved
              successor, pauses signing until it can be shown. */}
          {requireEntryNotices && (!legalCopy || legalCopy.unavailable || !declarationParts) && (
            <NoticeUnavailable
              slot="accreditation_declaration_indemnity"
              copy={legalCopy}
              onRetry={() => { void (onReloadNotices ? onReloadNotices() : queryClient.refetchQueries({ queryKey: ["/api/collective/gate-state"] })); }}
              retrying={!!reloadingNotices}
            />
          )}
          {noticeRefusal && (
            <div role="alert" className="mb-4 flex flex-wrap items-center gap-2 text-[12px] text-red-700" data-testid="accreditation-notice-refusal-box">
              <p className="flex-1" data-testid="accreditation-notice-refusal">{noticeRefusal}</p>
              {/* Re-check fix 1 — the refusal's own Retry: reads the notices again; the form re-arms on a valid answer. */}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => { void reloadEntryNotices(); }}
                disabled={!!reloadingNotices}
                data-testid="button-accreditation-notice-retry"
              >
                Retry
              </Button>
            </div>
          )}
          {legalCopy && declarationParts && (
            <div
              className="mb-4 rounded-md border p-3 text-[12px] leading-relaxed break-words"
              style={{ background: "var(--cv-surface-muted, #f8fafc)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text-muted, #475569)" }}
              data-testid={`collective-legal-copy-${legalCopy.slot}`}
            >
              <div className="mb-1.5 flex items-center gap-2">
                {legalCopy.status === "NON_LEGAL_ADVICE" && (
                  <Badge variant="outline" className="text-[10px] uppercase tracking-wide" data-testid={`badge-non-legal-advice-${legalCopy.slot}`}>
                    NON-LEGAL-ADVICE
                  </Badge>
                )}
                {legalCopy.title && <span className="text-xs font-semibold">{legalCopy.title}</span>}
              </div>
              {declarationParts.lead && (
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide" data-testid={`collective-legal-copy-lead-${legalCopy.slot}`}>{declarationParts.lead}</p>
              )}
              {/* B-WD-9 — the body in a named, keyboard-focusable scroll area; the whole text stays in the page, the
                  "In short" paragraph first. Taller on a phone so that paragraph is readable without scrolling. */}
              <div
                ref={declarationScrollRef}
                role="region"
                aria-label={legalCopy.title ? `${legalCopy.title}, full text` : undefined}
                tabIndex={0}
                className="max-h-60 sm:max-h-48 overflow-y-auto pr-1 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                data-testid={`collective-legal-copy-scroll-${legalCopy.slot}`}
              >
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{declarationParts.rest}</p>
              </div>
              <NoticeScrollCue show={declarationOverflows} testId={`collective-legal-copy-scroll-cue-${legalCopy.slot}`} />
              {collectiveLegalCopyLabel(legalCopy) && (
                <div className="mt-2 pt-2 border-t text-[11px] text-slate-500" data-testid={`collective-legal-copy-label-${legalCopy.slot}`}>
                  {collectiveLegalCopyLabel(legalCopy)}
                </div>
              )}
            </div>
          )}
          <div
            data-testid="accreditation-text"
            className="mb-4 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md border p-3 text-[13px] leading-relaxed"
            style={{ background: "var(--cv-surface-muted, #f8fafc)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text, #1e293b)" }}
          >
            {currentForm ? "Current declaration for a new signing" : "Declaration previously signed — exact reaffirmation"}
            {"\n\n"}
            {displayedText ?? "The historical declaration text is unavailable. Reaffirmation is disabled; you may review and sign the current declaration instead."}
          </div>

          {/* v25.56 Avi item 5 — investor-grade disclosure: self-certification
              does NOT substitute for KYC/AML, which is between the investor and
              the company/founder. Plus an OPTIONAL (non-blocking) convenience
              link to the KYC document upload on the investor profile. */}
          <div
            data-testid="accreditation-kyc-disclosure"
            className="mb-4 rounded-md border p-3 text-[12px] leading-relaxed"
            style={{ background: "var(--cv-surface-muted, #f8fafc)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text-muted, #475569)" }}
          >
            <p>
              Any required KYC/AML identity verification should be completed directly
              between you and the company/founder. This self-declaration does not
              substitute for that verification, and Capavate does not perform it on
              your behalf.
            </p>
            {!hideOptionalKycUpload && (
              <p className="mt-2">
                <a
                  href="/investor/profile"
                  className="underline"
                  data-testid="link-optional-kyc-upload"
                  style={{ color: "var(--cv-link, #2563eb)" }}
                >
                  Optional: upload KYC documents (not required)
                </a>
              </p>
            )}
          </div>

          {/* WAVE 215 / ITEM C — the platform's ACTUAL posture, on screen, in the
              same register as the KYC disclosure above rather than a weaker one.
              Capavate records a declaration. It does not check it. Nothing in
              this flow is described as verified, and this panel exists so the
              investor does not have to infer that from an absence. */}
          <div
            data-testid="accreditation-posture-disclosure"
            className="mb-4 rounded-md border p-3 text-[12px] leading-relaxed"
            style={{ background: "var(--cv-warn-bg, #fffbeb)", borderColor: "var(--cv-warn-border, #fde68a)", color: "var(--cv-warn-text, #92400e)" }}
          >
            <p className="font-semibold">Capavate records your self-declaration.</p>
            {/* Collective registration W2 — the W220 H-4 sentence, restored verbatim (it had
                drifted out of this file; the pinned test was failing on every tree). */}
            <p className="mt-1" data-testid="accreditation-posture-h4">This records your declaration. It is not a check of it.</p>
            <p className="mt-1">
              What you sign here is your own statement about your own eligibility.
              Capavate stores it, timestamps it and can produce it later. Capavate
              does not confirm it, does not assess whether it is correct, and does
              not perform any verification on your behalf. Where the law requires
              an issuer to take reasonable steps to confirm an investor's status,
              that obligation sits with the issuer and with you.
            </p>
            <p className="mt-1">
              The company may request supporting documents or independent
              verification before accepting an investment. Select the criterion
              that applies to you under the relevant jurisdiction&apos;s rules.
              Confirm eligibility with the company or your professional adviser.
            </p>
          </div>

          {/* Prior evidence remains visible for valid OR lapsed declarations.
              Fresh-current signing is an explicit alternative, never a silent
              version upgrade through the historical confirmation action. */}
          {data?.declaration ? (
            <div className="space-y-3">
              <div
                className="rounded-md border p-4 text-sm"
                data-testid="accreditation-signed"
                style={{ background: "var(--cv-ok-bg, #ecfdf5)", borderColor: "var(--cv-ok-border, #a7f3d0)", color: "var(--cv-ok-text, #065f46)" }}
              >
                Self-certification <span className="font-medium">{data.declaration.clauseVersion}</span> signed on{" "}
                {formatDate(data.declaration.signedAt)} by{" "}
                <span className="font-medium">{data.declaration.signatureName}</span>. Valid for {clause.validityDays} days.
                {!alreadySignedCurrent && (
                  <span data-testid="accreditation-reconfirm-needed">
                    {" "}A newer wording version is available.
                  </span>
                )}
                {/* WAVE 215 — SIBLING, not a rewrite of the sentence above. That
                    sentence fires on a clause-VERSION difference, which is not the
                    same thing as an expiry: the wording was corrected, the
                    declaration was not cancelled. Saying only "no longer current"
                    reads as "you are no longer accredited", which would be false
                    and would push an eligible investor to think they are blocked. */}
                {!alreadySignedCurrent && (
                  <span data-testid="accreditation-version-not-expiry">
                    {" "}Your declaration remains on file and continues to count for
                    the {clause.validityDays} days from the date you signed it.
                    Reaffirming records the prior wording again. Only a fresh
                    current signing records the current wording; a wording
                    revision does not revoke your previous declaration.
                  </span>
                )}
                {/* v26.94.0 (B9) — the declaration's twelve months have ended: say so beside the signed line. */}
                {data.gate?.readable === true && data.gate.status === "none" && data.gate.declaration &&
                  !data.gate.declaration.current && data.gate.declaration.signedAtReadable &&
                  data.gate.declaration.validUntil && (
                  <span data-testid="accreditation-declaration-ended">
                    {" "}Its twelve months ended on {formatDate(data.gate.declaration.validUntil)}. Confirm it again
                    below to continue.
                  </span>
                )}
              </div>
              <Button type="button" disabled={signMut.isPending}
                data-testid={currentForm ? "button-review-prior-accreditation" : "button-review-current-accreditation"}
                onClick={() => chooseIntention(!currentForm)}>
                {currentForm ? "Return to the previously signed declaration" : "Review and sign the current declaration"}
              </Button>
              {!currentForm && <div
                className="rounded-md border p-4 text-sm"
                data-testid="accreditation-reconfirm"
                style={{ background: "var(--cv-surface-muted, #f8fafc)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text, #334155)" }}
              >
                <p className="mb-3">
                  If your accredited-investor status is unchanged, confirm your
                  declaration is still accurate. This records a new dated
                  self-certification on your profile.
                </p>
                <ul data-testid="accreditation-prior-criteria">
                  {data.signedClause?.criteria.map((criterion) => <li key={criterion.id}>{criterion.label}</li>)}
                </ul>
                {!tupleAvailable && <p role="alert" data-testid="accreditation-prior-unavailable">
                  The previous declaration&apos;s text or digest is unavailable. It cannot be reaffirmed.
                </p>}
                <label className="flex items-start gap-2 my-3">
                  <input type="checkbox" checked={accepted} disabled={!tupleAvailable || !noticesArmed}
                    data-testid="checkbox-accred-reaffirm-accept"
                    onChange={(e) => setAcceptedTuple(e.target.checked ? tupleKey : null)} />
                  <span>{clause.ack}</span>
                </label>
                <Button
                  onClick={() => {
                    if (!accepted || !displayedVersion || !displayedDigest) return;
                    signMut.mutate({
                      criteria: [...data.declaration!.criteria],
                      signatureName: data.declaration!.signatureName,
                      jurisdiction: data.declaration!.jurisdiction ?? undefined,
                      displayedClauseVersion: displayedVersion,
                      displayedClauseTextSha256: displayedDigest,
                    });
                  }}
                  disabled={signMut.isPending || !accepted || !noticesArmed}
                  data-testid="button-confirm-accreditation"
                >
                  Confirm you are still accredited
                </Button>
              </div>}
            </div>
          ) : null}
          {currentForm && (
            <div className="space-y-4">
              {!tupleAvailable && <p role="alert" data-testid="accreditation-current-unavailable">
                The current declaration&apos;s text or digest is unavailable. Refresh before signing.
              </p>}
              {/* WAVE 215 — JURISDICTION FIRST, AND REQUIRED.
                  Eligibility tests are not interchangeable between countries, so
                  the regime is chosen before any criterion is offered. This is
                  also the structural reason no blanket assertion is possible on
                  this surface: the criteria list below renders nothing at all
                  until one of the nine regimes is selected. */}
              <div className="space-y-1.5 max-w-sm">
                <Label className="text-xs">Which jurisdiction are you declaring under? (required)</Label>
                <select
                  value={jurisdictionCode}
                  onChange={(e) => setJurisdictionCode(e.target.value)}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                  style={{ background: "var(--cv-surface, #ffffff)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text, #0f172a)" }}
                  data-testid="select-accred-jurisdiction"
                >
                  <option value="">Select one jurisdiction…</option>
                  {jurisdictionDefs.map((j) => (
                    <option key={j.code} value={j.code}>
                      {j.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] leading-relaxed" data-testid="accreditation-one-jurisdiction-note" style={{ color: "var(--cv-text-muted, #64748b)" }}>
                  You declare under one jurisdiction at a time. There is no single
                  worldwide eligibility statement, because each regulator sets its
                  own test and the tests do not recognise one another.
                </p>
              </div>

              <div className="space-y-1.5 max-w-sm">
                <Label className="text-xs">Jurisdiction (optional)</Label>
                <Input
                  value={jurisdiction}
                  /* R143.1 — HANDLER EXPRESSION RESTORED VERBATIM. An earlier cut
                     of this wave folded the jurisdiction quick-find into this
                     handler, which the silent-drop guard correctly reported as a
                     REMOVED event handler: replacing a handler expression is a
                     drop, exactly as replacing a copy literal is. The quick-find
                     now lives in an appended effect below instead. */
                  onChange={(e) => setJurisdiction(e.target.value)}
                  placeholder="e.g. United States, United Kingdom"
                  data-testid="input-accred-jurisdiction"
                />
                <p className="text-[11px]" data-testid="accreditation-jurisdiction-typeahead-note" style={{ color: "var(--cv-text-muted, #64748b)" }}>
                  Type a country to jump to it in the list above. The list is what
                  gets recorded.
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Select every criterion that applies to you</Label>
                {!jurisdictionCode && (
                  <p className="text-sm" data-testid="accreditation-criteria-locked" style={{ color: "var(--cv-text-muted, #64748b)" }}>
                    Choose your jurisdiction above to see the eligibility criteria it
                    sets. Nothing can be signed until you do.
                  </p>
                )}
                {scopedCriteria.map((c) => (
                  <label key={c.id} className="flex items-start gap-2 text-sm" style={{ color: "var(--cv-text, #334155)" }}>
                    <input
                      type="checkbox"
                      checked={!!checked[c.id]}
                      onChange={(e) => setChecked((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                      className="mt-0.5"
                      data-testid={`checkbox-accred-${c.id}`}
                    />
                    <span>
                      <span className="mr-1 rounded px-1 text-[10px] font-medium uppercase" style={{ background: "var(--cv-chip-bg, #eef2ff)", color: "var(--cv-chip-text, #3730a3)" }}>
                        {c.region}
                      </span>
                      {c.label}
                    </span>
                  </label>
                ))}
              </div>

              <label className="flex items-start gap-2 text-sm" style={{ color: "var(--cv-text, #334155)" }}>
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAcceptedTuple(e.target.checked ? tupleKey : null)}
                  disabled={!tupleAvailable || !noticesArmed}
                  className="mt-0.5"
                  data-testid="checkbox-accred-accept"
                />
                <span>{clause.ack}</span>
              </label>

              <div className="space-y-1.5 max-w-sm">
                <Label className="text-xs">Type your full legal name to sign</Label>
                <Input
                  value={signatureName}
                  onChange={(e) => setSignatureName(e.target.value)}
                  placeholder="Full legal name"
                  data-testid="input-accred-signature"
                />
              </div>

              <Button
                onClick={() => {
                  if (!canSubmit || !displayedVersion || !displayedDigest) return;
                  signMut.mutate({
                    signatureName: signatureName.trim(), criteria: [...submittableCriteria],
                    jurisdiction: jurisdictionCode.trim() || undefined,
                    displayedClauseVersion: displayedVersion,
                    displayedClauseTextSha256: displayedDigest,
                  });
                }}
                disabled={signMut.isPending || !canSubmit || !noticesArmed}
                data-testid="button-sign-accreditation"
              >
                Sign self-certification
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

export default AccreditationDeclaration;
