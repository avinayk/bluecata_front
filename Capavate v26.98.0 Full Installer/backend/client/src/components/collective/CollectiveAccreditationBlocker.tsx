/**
 * W2 A5 — Collective first-sign-on accreditation blocker.
 *
 * Mounted by `CollectiveMemberGate` when `GET /api/collective/gate-state`
 * reports `requiresAccreditationDeclaration:true` (active member,
 * `accreditationStatus === "none"`). This surface is NOT KYC/AML — it only
 * captures the accredited-investor self-declaration required before a
 * member enters Collective. Uploading KYC documents is a separate, optional
 * convenience surfaced on the investor profile (see `OptionalKycUploadCard`)
 * and never gates entry here.
 *
 * On successful declaration (via the existing `AccreditationDeclaration`
 * card, which POSTs `/api/investor/compliance/accreditation-declaration`),
 * we invalidate the gate-state + chapters + declaration query keys so the
 * parent `CollectiveMemberGate` re-resolves membership and mounts children.
 *
 * v26.94.0 (B-WD-6, B-WD-9, B10 items 5 and 6) — each notice is a tidy box (title, the body in a scroll area, the
 * label as a footer line); the declaration's submit waits for both notices and sends the two it displayed; the
 * entry card ends with one cue. Two fixed sentences are corrected, the superseded words retired in place.
 */
import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { queryClient } from "@/lib/queryClient";
import { reloadQueriesFresh } from "@/lib/freshQueryReload";
import { AccreditationDeclaration } from "@/components/investor/AccreditationDeclaration";
import { useState } from "react";
import {
  collectiveLegalCopyLabel,
  isUsableCollectiveNotice,
  splitCollectiveNoticeLead,
  type CollectiveLegalCopy,
  type CollectiveLegalCopySlot,
} from "@shared/collectiveLegalCopy";
import { NoticeScrollCue, NoticeUnavailable, useScrollOverflow } from "@/components/collective/CollectiveNoticeParts";

/* v26.94.0 — retired-in-place flag (pattern of ApplyToCollective.tsx W220_RENDER_SUPERSEDED_COPY). */
const RELEASE_2694_RENDER_SUPERSEDED_COPY = false;

function LegalCopySlot({ copy, slot, onRetry, retrying }: { copy?: CollectiveLegalCopy; slot: CollectiveLegalCopySlot; onRetry: () => void; retrying: boolean }) {
  /* Re-check fix 1 — the same rule as the form's readiness: only a usable notice for this exact slot is shown. */
  const parts = isUsableCollectiveNotice(copy, slot) ? splitCollectiveNoticeLead(copy.body) : null;
  const [scrollRef, overflows] = useScrollOverflow<HTMLDivElement>(parts?.rest);
  /* M2/M3 — a notice missing from the answer, or withdrawn with no approved successor: this step is paused. */
  if (!copy || copy.unavailable || !parts) return <NoticeUnavailable slot={slot} copy={copy} onRetry={onRetry} retrying={retrying} />;
  const label = collectiveLegalCopyLabel(copy);
  return (
    <div
      className="mb-4 rounded-md border p-3 text-[12px] leading-relaxed break-words"
      style={{ background: "var(--cv-surface-muted, #f8fafc)", borderColor: "var(--cv-border, #e2e8f0)", color: "var(--cv-text-muted, #475569)" }}
      data-testid={`collective-legal-copy-${copy.slot}`}
    >
      <div className="mb-1.5 flex items-center gap-2">
        {copy.status === "NON_LEGAL_ADVICE" && (
          <Badge variant="outline" className="text-[10px] uppercase tracking-wide" data-testid={`badge-non-legal-advice-${copy.slot}`}>
            NON-LEGAL-ADVICE
          </Badge>
        )}
        {copy.title && <span className="text-xs font-semibold" style={{ color: "var(--cv-heading, #041e41)" }}>{copy.title}</span>}
      </div>
      {parts.lead && (
        <p className="mb-1.5 text-[11px] font-semibold tracking-wide" data-testid={`collective-legal-copy-lead-${copy.slot}`}>{parts.lead}</p>
      )}
      {/* B-WD-9 — the body in a named, keyboard-focusable scroll area; the whole text stays in the page, the
          "In short" paragraph first. Taller on a phone so that paragraph is readable without scrolling. */}
      <div
        ref={scrollRef}
        role="region"
        aria-label={copy.title ? `${copy.title}, full text` : undefined}
        tabIndex={0}
        className="max-h-60 sm:max-h-48 overflow-y-auto pr-1 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        data-testid={`collective-legal-copy-scroll-${copy.slot}`}
      >
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{parts.rest}</p>
      </div>
      <NoticeScrollCue show={overflows} testId={`collective-legal-copy-scroll-cue-${copy.slot}`} />
      {label && (
        <div className="mt-2 pt-2 border-t text-[11px] text-slate-500" data-testid={`collective-legal-copy-label-${copy.slot}`}>
          {label}
        </div>
      )}
    </div>
  );
}

export function CollectiveAccreditationBlocker({
  onDeclared,
  gateCopy,
  declarationCopy,
}: {
  onDeclared: () => void;
  gateCopy?: CollectiveLegalCopy;
  declarationCopy?: CollectiveLegalCopy;
}) {
  const handleSigned = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
    queryClient.invalidateQueries({ queryKey: ["/api/me/chapters"] });
    queryClient.invalidateQueries({ queryKey: ["/api/investor/compliance/accreditation-declaration"] });
    onDeclared();
  };

  /* M2 — the notices come with the gate answer; Retry and a refused stale notice both read it again. The promise
     settles when the new answer has arrived, so the form re-arms only on fresh notices. Re-check fix 1: it resolves
     false when that read failed, so the form stays disarmed and the Retry stays on screen. */
  const [retrying, setRetrying] = useState(false);
  const reloadNotices = () => {
    setRetrying(true);
    /* Lead confirmation of 725fec6e — only a new successful answer counts; a paused (offline) reload that keeps the
       old data resolves false, so the refusal stays and the form stays disarmed. */
    return reloadQueriesFresh(queryClient, ["/api/collective/gate-state"])
      .catch(() => false)
      .finally(() => setRetrying(false));
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-10" data-testid="collective-accreditation-blocker">
      <Card className="mb-4 border-black/5">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-[#cc0001]" />
            Complete accredited-investor self-declaration
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2" data-testid="collective-accreditation-blocker-body">
          <p data-testid="text-blocker-membership-active">
            Your Collective membership is active. Before you enter the Collective member area, complete the
            accredited-investor self-declaration below. It lasts twelve months; after that you are asked to confirm it
            again.
          </p>
          <p data-testid="text-blocker-not-kyc">
            This declaration is <span className="font-medium">not</span> a KYC/AML identity check. Capavate does not
            run these checks for Collective membership. A company you invest in, or the Consortium Partner running a vehicle, may ask you for
            its own checks; those never block your Collective access.
          </p>
          {/* v26.94.0 (B10 items 5 and 6) — RETIRED IN PLACE, NOT DELETED: the superseded sentences called the
              declaration one-time and described a verification step. Kept in the source behind an identifier flag;
              never shown. */}
          {RELEASE_2694_RENDER_SUPERSEDED_COPY ? (
            <div hidden aria-hidden="true" data-testid="superseded-blocker-copy">
              <p>
                Your Collective membership is active, but before you can enter the Collective member
                experience you need to complete a one-time accredited-investor self-declaration below.
              </p>
              <p>
                This declaration is <span className="font-medium">not</span> a KYC/AML identity check. Any
                required KYC/AML verification happens separately, directly between you and the
                company/founder — it is optional and never blocks your Collective access.
              </p>
            </div>
          ) : null}
          {/* B-WD-9 — the one cue that ends the entry card; it names both notices and the shorter Confirm path. */}
          <p className="font-medium text-slate-700" data-testid="text-blocker-entry-cue">
            Read both notices below. Then select your jurisdiction, tick the criteria that apply to you and type your
            full legal name to enter the Collective. If you are confirming an earlier declaration, tick the box and
            select Confirm you are still accredited.
          </p>
        </CardContent>
      </Card>

      <LegalCopySlot copy={gateCopy} slot="collective_gate_indemnity" onRetry={() => { void reloadNotices(); }} retrying={retrying} />

      <AccreditationDeclaration
        onSigned={handleSigned}
        legalCopy={declarationCopy}
        entryGateCopy={gateCopy}
        requireEntryNotices
        onReloadNotices={reloadNotices}
        reloadingNotices={retrying}
      />
    </div>
  );
}

export default CollectiveAccreditationBlocker;
