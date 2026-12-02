/**
 * W-MFCRM — Managed Founders page (additive; DB-driven).
 *
 * Two surfaces on one route family:
 *   - /collective/partner/managed-founders          → list + dashboard widget
 *   - /collective/partner/managed-founders/:id       → engagement detail with the
 *     THREE CRM layers (Partner / General / Founder) as drill-down tabs.
 *
 * Every read hits the new /api/partner/me/mfcrm* endpoints (no mock/seed). The
 * server enforces per-partner isolation + capability gates; this page is a thin
 * DB-driven view and surfaces server errors rather than masking them.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useRoute } from "wouter";
import { PartnerShell, PartnerEmptyState } from "@/components/partner/PartnerShell";
import { useRequirePartnerRole, type PartnerSubRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
/* Release 26.96.0 · the opening lines of the list are read from the guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro, PartnerPageLine } from "@/components/partner/PartnerPageNote";
/* Release 26.97.0 · the shared confirmation window, for ending and reopening an engagement and withdrawing a request. */
import { RemoveRecordDialog, RemoveRefusal, useRemoveRecordCopy } from "@/components/RemoveRecordDialog";
/* Release 26.97.0 · which of the firm's own tools (chapters, matters) the create form offers. */
import { resolvePersona, type MfcrmCapability } from "@/lib/partner/mfcrmPersona";
import { apiRequest, ApiError, friendlyMessageForStatus } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LpDiscoveryField } from "@/components/partner/LpDiscoveryField"; /* LD2776 */
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
/* CP-MFC-12 — the ISO-4217 exponent table, shared with `formatMinor`, so the
 * write side (major → minor) can never disagree with the read side. */
import { currencyExponent } from "@/lib/currency";

/* WAVE 115 · FINDING 1 (L11) — `StatusBadge` rendered the raw engagement status
   (it arrives upper-cased, e.g. `ACTIVE`). The `data-testid` keeps the raw value,
   which is correct: machine-readable attributes are not customer copy. */
import { managedFounderStatusLabel, partyReferenceLabel, humanizeMachineKey } from "@/lib/partnerDisplay";
import { fmtDayMonthYear, fmtDayMonthYearTime } from "@/lib/format";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { isPartnerOrganisationType, partnerOrganisationTypeLabel } from "@shared/partnerOrganisationType"; /* Wave 6 CP-09 (LD-W6-29) */
interface Engagement {
  id: string;
  companyId: string;
  /* WAVE NB-B — additive; null when the company has no name on file. */
  companyName?: string | null;
  mode: "A" | "B";
  status: string;
  authorityArtifactRef: string | null;
  authorityExpiresAt: string | null;
  trialExpiresAt: string | null;
  chapterId: string | null;
  matterId: string | null;
  createdAt: string;
  /* Release 26.97.0 · on the read of one engagement only. A reply without it draws no reopen button. */
  reopenAllowedForPartner?: boolean;
  /* On the read of one engagement only: true when the company's founder ended this engagement. */
  endedByFounder?: boolean;
}

/* Release 26.97.0 · the firm's chapters and matters, as the two lists of Firm Tools return them. */
interface ChapterOption { id: string; name: string }
interface MatterOption { id: string; company_id: string; title: string }

/** The firm's own tool, "angel" or "law", or null when the firm has neither or is not classified. */
function scopeToolOf(capability: Capability | null): "angel" | "law" | null {
  const id = resolvePersona(capability as MfcrmCapability | null)?.id ?? null;
  return id === "angel" || id === "law" ? id : null;
}

interface Dashboard {
  classified: boolean;
  partnerType: string | null;
  engagements: { total: number; active: number; modeA: number; modeB: number; lapsed: number };
  openCrossoverFlags: number;
  queuedPushes: number;
}

/**
 * WAVE 17 ORP-031 — shape returned by `GET /api/partner/me/mfcrm/handovers`
 * (`server/managedFounderRoutes.ts:185` → `managedFounderStore.listHandovers`),
 * which mirrors the `mf_handover` columns. No field here is invented.
 */
interface HandoverRow {
  id: string;
  engagementId: string;
  companyId: string;
  direction: "A_TO_B" | "B_TO_A";
  initiatorParty: "partner" | "founder";
  status: string;
  createdAt: string;
  confirmedAt: string | null;
}

/* WAVE NB-B — `contactName` is additive and is null whenever no real name is on
   file. `contact_ref` keeps its exact stored value; it is still sent and still
   the thing support quotes. */
interface LayerRow { id: string; contact_ref: string; contactName?: string | null; layer: string; engagement_id: string | null; updated_at: string }

/** Shape returned by `managedFounderStore.listEvents` (server/managedFounderStore.ts:490) — camelCase, newest first. */
interface EngagementEvent {
  id: string;
  eventType: string;
  detail: Record<string, unknown> | null;
  actor: string | null;
  createdAt: string;
}

/**
 * WAVE 16 — ORP-031 (DEF-031, MFC-05 / MFC-06).
 *
 * WHAT WAS WRONG. `PARTNER_BUILT_VS_PROMISED.md:294` recorded it exactly: this
 * page's own empty state said *"Create an engagement for an attributed company to
 * begin managing it"*, and the page contained **0 `<Button>` and 0
 * `useMutation`** — the page told the partner to do something the page could not
 * do. VERIFIED AT SOURCE before writing a line: `POST
 * /api/partner/me/mfcrm/engagements` exists at `server/managedFounderRoutes.ts:83`,
 * `PATCH .../engagements/:id/mode` at `:130` and `POST .../engagements/:id/handover`
 * at `:152`, all three guarded by `requirePartnerAuth` +
 * `assertSubRole("managing_partner","associate","bd")`. So this is **WIRING, not
 * new server work** — no route, store method or migration was added for it.
 *
 * MFC-06 — THE INVISIBLE PREREQUISITE. Creation fails GATE 1 with
 * `CAPABILITY_UNCLASSIFIED` (`server/managedFounderStore.ts:373`) whenever the
 * partner's capability profile is unclassified, and Mode A additionally needs
 * `delegated_agency=true` plus an unexpired authority artifact (GATE 6, `:378-383`).
 * Those bits were invisible: the dashboard already returned `classified` and the
 * page never showed it. They are now rendered as an explicit, named prerequisite
 * panel BEFORE the form, and every gate code below is mapped to human copy so a
 * refusal explains itself instead of surfacing an enum.
 *
 * WHAT WAS STILL NOT FIXED BY THIS ITEM IN WAVE 16, stated rather than hidden:
 * the capability profile can only be set by an administrator
 * (`POST /api/admin/mfcrm/capability/:partnerId/seed` and `PATCH`) and there was
 * no admin client surface for either route. **WAVE 17 built it** —
 * `client/src/components/admin/MfcrmCapabilityPanel.tsx`, mounted on the admin
 * partner detail page (`client/src/pages/admin/PartnerDetail.tsx:509`). This page
 * still only makes the prerequisite VISIBLE and names who can grant it; it does
 * not grant it itself, and does not pretend to.
 */
const MFCRM_WRITE_ROLES: readonly PartnerSubRole[] = ["managing_partner", "associate", "bd"];

interface Capability {
  partnerId: string;
  partnerType: string | null;
  classified: boolean;
  delegatedAgency: boolean;
  advisoryCoseat: boolean;
  sourcesCapital: boolean;
  updatedAt: string | null;
}

/**
 * Server gate codes → human copy. Sources, each read at the line cited:
 *   CAPABILITY_UNCLASSIFIED / DELEGATED_AGENCY_REQUIRED / AUTHORITY_ARTIFACT_*
 *     — server/managedFounderStore.ts:373, :380, :381, :382
 *   COMPANY_ID_REQUIRED / COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED / INVALID_MODE
 *     — server/managedFounderRoutes.ts:92, :95, :44
 *   ENGAGEMENT_ALREADY_EXISTS — server/managedFounderStore.ts:436
 *
 * Release 26.98.0 · the four codes of the signed letter and of the choice of mode (DELEGATED_AGENCY_REQUIRED,
 * AUTHORITY_ARTIFACT_REQUIRED, AUTHORITY_ARTIFACT_EXPIRED, INVALID_MODE) are no longer in this table: their
 * sentences are stored lines, read in `mfRefusalLine` below.
 */
const MF_ERROR_COPY: Record<string, string> = {
  COMPANY_ID_REQUIRED: "Enter the company this engagement is for.",
  /* Kept for the SPV panel only (`spvOnBehalfError`): every other reader shows the guidance record for this code. */
  COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED:
    "That company is not attributed to your firm, so it cannot be managed by you. Attribution is recorded when the company is added through your firm.",
  ENGAGEMENT_ALREADY_EXISTS: "This company already has an engagement. Open it from the list below.",
  ENGAGEMENT_NOT_FOUND: "That engagement no longer exists, or is not attributed to your firm.",
};

/**
 * A `<input type="date">` yields `YYYY-MM-DD`, which `Date.parse` reads as UTC
 * MIDNIGHT. The server's expiry check is `t <= Date.now()`
 * (server/managedFounderStore.ts:80), so sending the bare date would mark an
 * artifact that expires TODAY as already expired and refuse the operation with
 * AUTHORITY_ARTIFACT_EXPIRED. We therefore send the END of the chosen day.
 */
function expiryToIso(day: string): string | null {
  if (!day) return null;
  return `${day}T23:59:59.999Z`;
}

/**
 * Release 26.97.0 · the refusals whose sentence is a guidance record, by reply code. Each key is written out, so
 * the reader of the component that calls this is asked for exactly these lines.
 */
type MfRefusalSuffix =
  | "managed_founders.refusal_unclassified"
  | "managed_founders.refusal_not_attributed"
  | "managed_founders.refusal_not_active"
  | "managed_founders.refusal_expiry_unreadable"
  | "managed_founders.refusal_request_open"
  | "managed_founders.refusal_chapter"
  | "managed_founders.refusal_matter"
  | "managed_founders.refusal_founder_must_confirm"
  | "managed_founders.refusal_request_not_waiting"
  | "managed_founders.refusal_mode_a_not_included"
  | "managed_founders.refusal_letter_required"
  | "managed_founders.refusal_letter_ended"
  | "managed_founders.refusal_mode_choice";
function mfRefusalLine(text: { body(suffix: MfRefusalSuffix): string }, code: string): string | null {
  switch (code) {
    case "CAPABILITY_UNCLASSIFIED": return text.body("managed_founders.refusal_unclassified");
    case "COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED": return text.body("managed_founders.refusal_not_attributed");
    case "ENGAGEMENT_NOT_ACTIVE": return text.body("managed_founders.refusal_not_active");
    case "AUTHORITY_EXPIRY_UNREADABLE": return text.body("managed_founders.refusal_expiry_unreadable");
    case "HANDOVER_ALREADY_OPEN": return text.body("managed_founders.refusal_request_open");
    case "CHAPTER_NOT_FOUND": return text.body("managed_founders.refusal_chapter");
    case "MATTER_NOT_FOUND": return text.body("managed_founders.refusal_matter");
    case "FOUNDER_CONFIRMATION_REQUIRED": return text.body("managed_founders.refusal_founder_must_confirm");
    case "HANDOVER_NOT_PENDING": return text.body("managed_founders.refusal_request_not_waiting");
    case "DELEGATED_AGENCY_REQUIRED": return text.body("managed_founders.refusal_mode_a_not_included");
    case "AUTHORITY_ARTIFACT_REQUIRED": return text.body("managed_founders.refusal_letter_required");
    case "AUTHORITY_ARTIFACT_EXPIRED": return text.body("managed_founders.refusal_letter_ended");
    case "INVALID_MODE": return text.body("managed_founders.refusal_mode_choice");
    default: return null;
  }
}

/** A code in the table above shows its guidance record. Any other code reads as before. */
function mfErrorMessage(err: unknown, lineFor: (code: string) => string | null): string {
  const code = err instanceof ApiError ? err.code : null;
  const line = code ? lineFor(code) : null;
  if (line) return line;
  if (code && MF_ERROR_COPY[code]) return MF_ERROR_COPY[code];
  /* Release 26.97.0 · the message sent with a 500 is the store's own (it names a table and a row count) and is
     never shown. The sentence is the one a 500 with no message has always shown. */
  if (err instanceof ApiError && err.status === 500) return friendlyMessageForStatus(500);
  return (err as Error)?.message ?? "The request could not be completed.";
}

const LAYER_TABS = [
  { key: "partner", label: "Partner CRM" },
  { key: "general", label: "General CRM" },
  { key: "founder", label: "Founder CRM" },
] as const;

function ModeBadge({ mode, label }: { mode: "A" | "B"; label: string }) {
  return (
    <span
      className="inline-block rounded px-2 py-0.5 text-xs font-medium border border-[rgba(4,30,65,0.2)] bg-[rgba(4,30,65,0.05)] text-[var(--cv-color-navy)]"
      data-testid={`mf-mode-badge-${mode}`}
    >
      {label}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const active = status === "ACTIVE";
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-medium border ${active ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}
      data-testid={`mf-status-badge-${status}`}
    >
      {managedFounderStatusLabel(status)}
    </span>
  );
}

/* ---------- Detail view (engagement + 3 CRM-layer tabs) ---------- */
function ManagedFounderDetail({ engagementId, role, capability }: { engagementId: string; role: ReturnType<typeof useRequirePartnerRole>; capability: Capability | null }) {
  const [tab, setTab] = useState<(typeof LAYER_TABS)[number]["key"]>("partner");
  /* No record is requested before the partner identity is known. */
  const text = usePartnerText(["managed_founders.mode_a", "managed_founders.mode_b", "managed_founders.tabs_empty_note", "managed_founders.client_link", "managed_founders.founder_tab_note", "managed_founders.detail_letter", "managed_founders.detail_letter_ends", "managed_founders.tab_no_contacts", "managed_founders.on_behalf.no_letter"], role.ready && !!role.identity);

  const engQ = useQuery<{ engagement: Engagement }>({
    queryKey: [`/api/partner/me/mfcrm/engagements/${engagementId}`],
    enabled: role.ready,
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/mfcrm/engagements/${engagementId}`)).json(),
  });

  const companyId = engQ.data?.engagement.companyId ?? "";

  /* ORP-031 — the engagement event log. `GET .../engagements/:id/events`
   * (server/managedFounderRoutes.ts:123) existed with NO client caller, so every
   * gate decision, mode change and hand-over recorded by `recordEvent`
   * (server/managedFounderStore.ts:459) was invisible to the partner it concerned. */
  const eventsQ = useQuery<{ events: EngagementEvent[] }>({
    queryKey: [`/api/partner/me/mfcrm/engagements/${engagementId}/events`],
    enabled: role.ready,
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/mfcrm/engagements/${engagementId}/events`)).json(),
  });

  const layersQ = useQuery<{ layers: LayerRow[] }>({
    queryKey: [`/api/partner/me/mfcrm/layers/${companyId}`],
    enabled: role.ready && !!companyId,
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/mfcrm/layers/${companyId}`)).json(),
  });

  /* Release 26.97.0 · the chapter's name and the matter's title, from the firm's own two lists. Each list is read
     only when the firm has that tool and the engagement holds such an id. */
  const scopeTool = scopeToolOf(capability);
  const chapterId = engQ.data?.engagement.chapterId ?? null;
  const matterId = engQ.data?.engagement.matterId ?? null;
  const chaptersQ = useQuery<{ chapters: ChapterOption[] }>({
    queryKey: ["/api/partner/me/mfcrm/angel/chapters"],
    enabled: role.ready && scopeTool === "angel" && !!chapterId,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/angel/chapters")).json(),
  });
  const mattersQ = useQuery<{ matters: MatterOption[] }>({
    queryKey: ["/api/partner/me/mfcrm/law/matters"],
    enabled: role.ready && scopeTool === "law" && !!matterId,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/law/matters")).json(),
  });

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;

  if (engQ.isLoading) return <div className="text-[var(--cv-color-text-muted)]" data-testid="mf-detail-loading">Loading…</div>;
  if (engQ.isError || !engQ.data) {
    return (
      <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" data-testid="mf-detail-error">
        Could not load this engagement. It may not exist or may not be attributed to your partner.
      </div>
    );
  }

  const e = engQ.data.engagement;
  const layers = layersQ.data?.layers ?? [];
  const layerRows = layers.filter((l) => l.layer === tab);
  /* The name when the list holds it, else the short reference form; never the stored text itself. A name is
     taken only from a list whose last read succeeded: the answer the page still holds from before a read that
     failed is not used. */
  const chapterName = e.chapterId
    ? (scopeTool === "angel" && chaptersQ.isSuccess ? chaptersQ.data?.chapters?.find((c) => c.id === e.chapterId)?.name : undefined) ?? partyReferenceLabel(e.chapterId)
    : "—";
  const matterName = e.matterId
    ? (scopeTool === "law" && mattersQ.isSuccess ? mattersQ.data?.matters?.find((m) => m.id === e.matterId)?.title : undefined) ?? partyReferenceLabel(e.matterId)
    : "—";

  /* ═══════════════════════════════════════════════════════════════════════════
     WAVE 234 — THE AUTHORITY SENTENCE, WHERE THE FIELD IT EXPLAINS IS READ.
     ═══════════════════════════════════════════════════════════════════════════
     THIS IS A PLACEMENT FIX AND NOTHING ELSE. The band document cited the wrong
     constant; the preflight correction is right and I verified it against the
     code before building:

       - The six labelled fields already exist (the `<dl>` immediately below).
       - The sentence already exists — `SPV_ON_BEHALF_GATE_COPY
         .AUTHORITY_ARTIFACT_REQUIRED` (~:569). It is NOT
         `MF_ERROR_COPY.AUTHORITY_ARTIFACT_REQUIRED` (:137), which is different
         wording for a different moment (creating the engagement, not reading it).
       - The predicate already exists — `localSpvOnBehalfBlockers` (:596).

     So nothing is authored here. The gap is that the "Authority artifact" field
     renders a bare em-dash when no artifact is on record, and the sentence that
     explains that dash lives in `SpvOnBehalfPanel`, further down the page and
     framed as a reason a VEHICLE cannot be created. A partner reading the
     engagement summary sees "—" and is told nothing where they are looking.

     WHAT THIS DOES NOT DO:
       - It does not surface an authority fingerprint. It renders ONLY when the
         artifact reference is ABSENT, so there is no populated value to leak and
         no unproved fingerprint is displayed anywhere.
       - It excludes Mode B (co-seat) — `e.mode === "A"`. A co-seat engagement is
         not missing an artifact; it does not need one, and telling a Mode B
         partner to "record one" would be false.
       - It gates NOTHING. No control is hidden, disabled or reordered, and the
         existing panel below is untouched. This is additive text only (R190.10).
       - It claims no check. The sentence states what is not on record; it does
         not say anything is verified, and it says nothing about any person.
       - It renders no figure and no money.

     WHY AN IDENTIFIER FLAG AND NOT AN INLINE `&&`: `drop:restyle` reads a literal
     `{false && …}` as a SUPPRESSION. A named boolean cannot be mistaken for one.

     WHY THE CONSTANT AND NOT THE TEXT: inlining the sentence as literal JSX would
     create a second copy identity for wording that already has one, which later
     reads as a DROP when either copy moves. Rendering the constant keeps one
     source of wording, so the guard's copy count is expected UNCHANGED, not risen.

     WHY A `div` AND NOT A PANEL: `div` is not in the guard's `PANEL_TAGS`, so
     appending it inside the existing card renumbers no sibling panel.

     Release 26.98.0 · the sentence is a stored line. The note below reads it through
     this page's reader (`managed_founders.on_behalf.no_letter`), the same line the
     panel further down reads, so the two show the same words. The condition still
     uses the predicate and the constant, as before. */
  const authorityArtifactMissingModeA =
    e.mode === "A" &&
    localSpvOnBehalfBlockers(e).includes(SPV_ON_BEHALF_GATE_COPY.AUTHORITY_ARTIFACT_REQUIRED);

  return (
    <div data-testid="mf-detail">
      <Link href="/collective/partner/managed-founders" className="text-sm text-[var(--cv-color-primary)] hover:underline" data-testid="mf-detail-back">← Back to Managed Founders</Link>

      <div className="mt-3 bg-white rounded-lg border border-[var(--cv-color-border)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* WAVE NB-B — the company's name is the heading when we hold one.
              Unlike the Portfolio table there is NO adjacent name column here, so
              a bare reference was standing in for a name. `partyReferenceLabel`
              is unchanged and remains the floor. */}
          <h2 className="text-lg font-semibold">{e.companyName ?? partyReferenceLabel(e.companyId)}</h2>
          <ModeBadge mode={e.mode} label={e.mode === "A" ? text.body("managed_founders.mode_a") : text.body("managed_founders.mode_b")} />
          <StatusBadge status={e.status} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div><dt className="text-[var(--cv-color-text-muted)]">{text.body("managed_founders.detail_letter")}</dt><dd>{e.authorityArtifactRef ?? "—"}</dd></div>
          <div><dt className="text-[var(--cv-color-text-muted)]">{text.body("managed_founders.detail_letter_ends")}</dt><dd>{fmtDayMonthYear(e.authorityExpiresAt)}</dd></div>
          <div><dt className="text-[var(--cv-color-text-muted)]">Chapter</dt><dd>{chapterName}</dd></div>
          <div><dt className="text-[var(--cv-color-text-muted)]">Matter</dt><dd>{matterName}</dd></div>
          <div><dt className="text-[var(--cv-color-text-muted)]">Created</dt><dd>{fmtDayMonthYear(e.createdAt)}</dd></div>
        </dl>
        {/* WAVE 234 — appended AFTER the grid, as its sibling, not as a seventh
            cell. It is a statement about the engagement, not a labelled field,
            and putting it inside the `<dl>` would misalign the two-and-three
            column layout at every breakpoint. See the block comment above. */}
        {authorityArtifactMissingModeA && (
          <div className="mt-3 text-sm text-amber-900" data-testid="mf-detail-authority-note">
            {text.body("managed_founders.on_behalf.no_letter")}
          </div>
        )}
        {/* Release 26.97.0 · the firm's notes, contacts and stage for this company are on the client's page. */}
        <div className="mt-3 text-sm">
          <Link href={`/collective/partner/clients/${e.companyId}`} className="text-[var(--cv-color-primary)] hover:underline" data-testid="mf-detail-client-link">
            {text.body("managed_founders.client_link")}
          </Link>
        </div>
      </div>

      {/* ORP-031 — mode change (PATCH .../mode, server/managedFounderRoutes.ts:130)
          and hand-over initiate (POST .../handover, :152). Both routes existed with
          no caller: an engagement could be created but never moved. */}
      <EngagementActions engagement={e} subRole={role.identity.subRole} />

      {/* WAVE 20 / CP-MFC-12 — SPV-on-behalf. Both halves of the engine were
          live and orphaned: POST /api/partner/me/mfcrm/spv-on-behalf
          (server/managedFounderRoutes.ts:332) and GET (:367), backed by
          managedFounderStore.createSpvOnBehalf (:874) / listSpvOnBehalf (:937).
          A whole-client grep for "spv-on-behalf" returned ZERO callers, so the
          one money path a Mode-A firm has for standing up a vehicle for its
          founder existed only as an API. Mounted on the ENGAGEMENT DETAIL
          because GATE 3 is per-engagement, not per-partner
          (assertDelegatedWriteAuthority, :437): the same firm can be authorised
          for one founder and not another, so the control has to live where the
          engagement is. A sibling element, never text appended inside an
          existing node. */}
      <SpvOnBehalfPanel engagement={e} subRole={role.identity.subRole} />

      {/* 3 CRM layers as drill-down tabs */}
      <div className="mt-4">
        <div className="flex gap-1 border-b border-[var(--cv-color-border)]" role="tablist" data-testid="mf-layer-tabs">
          {LAYER_TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 ${tab === t.key ? "border-[var(--cv-color-primary)] text-[var(--cv-color-navy)]" : "border-transparent text-[var(--cv-color-text-muted)]"}`}
              data-testid={`mf-layer-tab-${t.key}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-b-lg border border-t-0 border-[var(--cv-color-border)] overflow-hidden">
          <table className="w-full text-sm" data-testid={`mf-layer-table-${tab}`}>
            <thead className="bg-[var(--cv-color-surface-2)]">
              <tr>
                <th className="text-left p-3">Contact</th>
                <th className="text-left p-3">Layer</th>
                <th className="text-left p-3">Updated</th>
              </tr>
            </thead>
            <tbody>
              {layerRows.length === 0 && (
                <tr data-testid="mf-layer-empty"><td className="p-3 text-[var(--cv-color-text-muted)]" colSpan={3}>{text.body("managed_founders.tab_no_contacts")}</td></tr>
              )}
              {layerRows.map((l) => (
                <tr key={l.id} className="border-t" data-testid={`mf-layer-row-${l.id}`}>
                  {/* WAVE NB-B — was the raw composite storage key. The floor is
                      `partyReferenceLabel`, already imported in this file: unique
                      per row, labelled as a reference, and never invented. */}
                  <td className="p-3 font-medium">{l.contactName ?? partyReferenceLabel(l.contact_ref)}</td>
                  <td className="p-3 text-[var(--cv-color-text-muted)]">{l.layer}</td>
                  <td className="p-3 text-[var(--cv-color-text-muted)]">{fmtDayMonthYear(l.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Release 26.97.0 · the line is outside the table and its wrapper. Release 26.98.0 · each of the two tabs
            has its own line. Nothing writes a row of the tab "General CRM". A row of the tab "Founder CRM" is
            written in one place only, when the firm records a funded commitment for an investor in this company
            (`softCircleGraduate`, server/managedFounderStore.ts). */}
        {(tab === "general" || tab === "founder") && (
          <div className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mf-layer-note">
            {tab === "founder" ? text.body("managed_founders.founder_tab_note") : text.body("managed_founders.tabs_empty_note")}
          </div>
        )}
      </div>

      {/* ORP-031 — the event log, previously unread by any client. */}
      <div className="mt-4 bg-white rounded-lg border border-[var(--cv-color-border)] p-4" data-testid="mf-events">
        <h3 className="text-sm font-semibold">Engagement history</h3>
        {(eventsQ.data?.events.length ?? 0) === 0 ? (
          <div className="mt-2 text-sm text-[var(--cv-color-text-muted)]" data-testid="mf-events-empty">
            No recorded events for this engagement yet.
          </div>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {(eventsQ.data?.events ?? []).map((ev) => (
              <li key={ev.id} className="flex flex-wrap gap-2" data-testid={`mf-event-${ev.id}`}>
                <span className="text-[var(--cv-color-text-muted)]">
                  {fmtDayMonthYearTime(ev.createdAt)}
                </span>
                <span className="font-medium">{humanizeMachineKey(ev.eventType)}</span>
                {ev.actor && <span className="text-[var(--cv-color-text-muted)]">{ev.actor}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------- ORP-031: mode change + hand-over ---------- */

function EngagementActions({
  engagement,
  subRole,
}: {
  engagement: Engagement;
  subRole: PartnerSubRole;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const canWrite = MFCRM_WRITE_ROLES.includes(subRole);
  const [artifactRef, setArtifactRef] = useState("");
  const [artifactExpiry, setArtifactExpiry] = useState("");
  const [handover, setHandover] = useState<{ id: string; status?: string } | null>(null);
  /* Release 26.97.0 · which confirmation window is open, and the waiting request a withdrawal is asked for. */
  const [windowOpen, setWindowOpen] = useState<"end" | "reopen" | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState<HandoverRow | null>(null);

  /* Release 26.97.0 · the words of this card are read from the guidance records. The card is mounted only after
     the partner identity is known. */
  const text = usePartnerText([
    "managed_founders.change_heading",
    "managed_founders.mode_help",
    "managed_founders.change_help",
    "managed_founders.mode_meaning",
    "managed_founders.authority_label",
    "managed_founders.authority_placeholder",
    "managed_founders.authority_help",
    "managed_founders.ask_founder_button",
    "managed_founders.ask_founder_sending",
    "managed_founders.ask_founder_done",
    "managed_founders.ask_founder_failed",
    "managed_founders.requests_waiting",
    "managed_founders.request_sent_by_firm",
    "managed_founders.request_waiting",
    "managed_founders.not_active",
    "managed_founders.ended_note",
    "managed_founders.ended_by_founder_note",
    "managed_founders.refusal_unclassified",
    "managed_founders.refusal_not_attributed",
    "managed_founders.refusal_not_active",
    "managed_founders.refusal_expiry_unreadable",
    "managed_founders.refusal_request_open",
    "managed_founders.refusal_chapter",
    "managed_founders.refusal_matter",
    "managed_founders.refusal_founder_must_confirm",
    "managed_founders.refusal_request_not_waiting",
    "managed_founders.refusal_mode_a_not_included",
    "managed_founders.refusal_letter_required",
    "managed_founders.refusal_letter_ended",
    "managed_founders.refusal_mode_choice",
    "managed_founders.refusal_reopen_not_linked",
    "managed_founders.refusal_reopen_lapsed",
    "managed_founders.refusal_reopen_founder_ended",
    "managed_founders.refusal_reopen_end_unreadable",
    "managed_founders.refusal_reopen_already_active",
    "managed_founders.refusal_reopen_not_registered",
    "managed_founders.refusal_reopen_referral_pending",
    "managed_founders.refusal_reopen_other_record",
    "managed_founders.refusal_reopen_unavailable",
  ], true);
  const refusalLine = (code: string) => mfRefusalLine(text, code);
  const endCopy = useRemoveRecordCopy("engagement_end", "partner");
  const reopenCopy = useRemoveRecordCopy("engagement_reopen", "partner");
  const withdrawCopy = useRemoveRecordCopy("handover_withdraw", "partner");

  /* WAVE 17 ORP-031 — pending hand-overs now come from the SERVER, not from React
     state. Wave 16 wired initiate + confirm, but the id lived only in `handover`
     above, so a refresh, a second operator, or a founder-initiated hand-over left
     a durable `mf_handover` row with no way to confirm it. `GET
     /api/partner/me/mfcrm/handovers` (server/managedFounderRoutes.ts:185) is the
     listing that was missing. The local state is kept as the optimistic echo of
     the initiate response only. */
  const handoversQ = useQuery<{ handovers: HandoverRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/handovers", engagement.id],
    queryFn: async () =>
      (await apiRequest("GET", `/api/partner/me/mfcrm/handovers?engagementId=${encodeURIComponent(engagement.id)}`)).json(),
  });
  const pendingHandovers: HandoverRow[] = (handoversQ.data?.handovers ?? []).filter(
    (h) => h.status === "initiated",
  );

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: [`/api/partner/me/mfcrm/engagements/${engagement.id}`] });
    qc.invalidateQueries({ queryKey: [`/api/partner/me/mfcrm/engagements/${engagement.id}/events`] });
    qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/engagements"] });
    qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/dashboard"] });
    qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/handovers", engagement.id] });
  };

  /* The only change made at once is the one back to Advising (Mode B), which needs no letter. A move to Acting
     for the founder (Mode A) is a request the founder confirms (`initiateHandover` below). */
  const changeMode = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/partner/me/mfcrm/engagements/${engagement.id}/mode`, {
        mode: "B",
        authorityArtifactRef: null,
        authorityExpiresAt: null,
      });
      return res.json();
    },
    onSuccess: () => {
      invalidate();
      /* The title names the mode; the second line says in plain words what the two modes mean. */
      toast({ title: "Engagement moved to Mode B", description: text.body("managed_founders.mode_meaning") });
    },
    onError: (err) =>
      toast({ variant: "destructive", title: "Could not change the mode", description: mfErrorMessage(err, refusalLine) }),
  });

  const initiateHandover = useMutation({
    mutationFn: async (): Promise<{ handover: { id: string; status?: string } }> => {
      const res = await apiRequest("POST", `/api/partner/me/mfcrm/engagements/${engagement.id}/handover`, {
        direction: engagement.mode === "A" ? "A_TO_B" : "B_TO_A",
        initiatorParty: "partner",
        authorityArtifactRef: engagement.mode === "B" ? artifactRef.trim() || null : null,
        authorityExpiresAt: engagement.mode === "B" ? expiryToIso(artifactExpiry) : null,
      });
      return res.json();
    },
    onSuccess: (data) => {
      setHandover(data.handover);
      invalidate();
      /* CP2775 C-10 — the counterparty confirms; this firm cannot confirm its own. */
      toast({ title: text.title("managed_founders.ask_founder_done"), description: text.body("managed_founders.ask_founder_done") });
    },
    onError: (err) =>
      toast({ variant: "destructive", title: text.body("managed_founders.ask_founder_failed"), description: mfErrorMessage(err, refusalLine) }),
  });

  /* CP2775 C-10 (W3 review Opus H2) — the partner-side confirm mutation was
     removed: the server refuses self-confirmation and the founder confirms from
     their own dashboard. */

  /* Release 26.97.0 · end and reopen the engagement, and withdraw a waiting request. Each is sent by the shared
     confirmation window, which reports every outcome; none has a toast of its own. */
  type EngagementReply = { engagement?: { id?: unknown; status?: unknown; mode?: unknown } | null; changed?: unknown } | null;
  const endEngagement = useMutation({
    mutationFn: async (): Promise<EngagementReply> =>
      (await apiRequest("POST", `/api/partner/me/mfcrm/engagements/${engagement.id}/end`, {})).json(),
  });
  const reopenEngagement = useMutation({
    mutationFn: async (): Promise<EngagementReply> =>
      (await apiRequest("POST", `/api/partner/me/mfcrm/engagements/${engagement.id}/reopen`, {})).json(),
  });
  const withdrawHandover = useMutation({
    mutationFn: async (handoverId: string): Promise<{ handover?: { id?: unknown; status?: unknown } | null } | null> =>
      (await apiRequest("POST", `/api/partner/me/mfcrm/handovers/${handoverId}/withdraw`, {})).json(),
  });
  /* The refusals of a reopen that have a sentence of their own, by status and code. */
  const reopenRefusal = (err: unknown): string | null => {
    if (!(err instanceof ApiError)) return null;
    const { status, code } = err;
    if (status === 409 && code === "REOPEN_COMPANY_NOT_LINKED") return text.body("managed_founders.refusal_reopen_not_linked");
    if (status === 409 && code === "ENGAGEMENT_LAPSED_BEFORE_END") return text.body("managed_founders.refusal_reopen_lapsed");
    if (status === 409 && code === "ENGAGEMENT_ENDED_BY_FOUNDER") return text.body("managed_founders.refusal_reopen_founder_ended");
    if (status === 409 && code === "ENGAGEMENT_END_NOT_READABLE") return text.body("managed_founders.refusal_reopen_end_unreadable");
    if (status === 403 && code === "COMPANY_NOT_REGISTERED") return text.body("managed_founders.refusal_reopen_not_registered");
    if (status === 409 && code === "REFERRAL_CONVERSION_PENDING") return text.body("managed_founders.refusal_reopen_referral_pending");
    if (status === 409 && code === "REOPEN_NOT_AVAILABLE") return text.body("managed_founders.refusal_reopen_other_record");
    if (status === 503 && code === "COMPANY_ONBOARDING_UNAVAILABLE") return text.body("managed_founders.refusal_reopen_unavailable");
    return null;
  };
  /* A waiting request in the words its row shows. */
  const handoverWords = (h: HandoverRow): string =>
    `${h.direction === "B_TO_A" ? "Mode B → Mode A" : "Mode A → Mode B"} · ${text.body("managed_founders.request_sent_by_firm")}${h.createdAt ? ` · ${fmtDayMonthYear(h.createdAt)}` : ""}`;

  const active = engagement.status === "ACTIVE";
  const ended = engagement.status === "TERMINATED";
  const isManagingPartner = subRole === "managing_partner";
  const companyWords = engagement.companyName ?? partyReferenceLabel(engagement.companyId);

  return (
    <div className="mt-4 bg-white rounded-lg border border-[var(--cv-color-border)] p-4" data-testid="mf-actions">
      <h3 className="text-sm font-semibold">{text.body("managed_founders.change_heading")}</h3>
      <div className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mf-actions-mode-help">
        {text.body("managed_founders.mode_help")}
      </div>
      <p className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mf-actions-change-help">
        {text.body("managed_founders.change_help")}
      </p>
      {!canWrite && (
        <div className="mt-2 text-sm text-amber-900" data-testid="mf-actions-readonly">
          Your partner role is read-only for managed founders, so these actions are unavailable.
        </div>
      )}
      {canWrite && (
        <>
          {active && engagement.mode === "B" && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <Label htmlFor="mf-act-artifact">{text.body("managed_founders.authority_label")}</Label>
                <Input
                  id="mf-act-artifact"
                  data-testid="mf-actions-artifact"
                  value={artifactRef}
                  onChange={(ev) => setArtifactRef(ev.target.value)}
                  placeholder={text.body("managed_founders.authority_placeholder")}
                />
                <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-actions-artifact-help">
                  {text.body("managed_founders.authority_help")}
                </div>
              </div>
              <div>
                <Label htmlFor="mf-act-expiry">Authority expires</Label>
                <Input
                  id="mf-act-expiry"
                  data-testid="mf-actions-expiry"
                  type="date"
                  value={artifactExpiry}
                  onChange={(ev) => setArtifactExpiry(ev.target.value)}
                />
              </div>
            </div>
          )}
          {active && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {/* Drawn only on an engagement in Mode A. On an engagement in Mode B the request to the founder is
                  the one action of this row, and takes the filled style. */}
              {engagement.mode === "A" && (
                <Button
                  data-testid="mf-actions-change-mode"
                  disabled={changeMode.isPending}
                  onClick={() => changeMode.mutate()}
                >
                  {changeMode.isPending ? "Changing…" : "Move to Mode B"}
                </Button>
              )}
              <Button
                variant={engagement.mode === "A" ? "outline" : undefined}
                data-testid="mf-actions-handover"
                disabled={initiateHandover.isPending || (engagement.mode === "B" && artifactRef.trim() === "")}
                onClick={() => initiateHandover.mutate()}
              >
                {initiateHandover.isPending ? text.body("managed_founders.ask_founder_sending") : text.body("managed_founders.ask_founder_button")}
              </Button>
              {/* CP2775 C-10 (W3 review Opus H2) — this firm NEVER confirms a hand-over
                  here: there is no founder-initiation route, so every pending row was
                  written by a partner seat whatever its stored label says, and the
                  server refuses self-confirmation. The founder confirms from their
                  dashboard. */}
            </div>
          )}
          {/* Release 26.97.0 · an engagement that is not active cannot be moved, so the letter fields and the two
              buttons above are not drawn; this sentence says why. */}
          {!active && (
            <div className="mt-3 text-sm text-[var(--cv-color-text-muted)]" data-testid="mf-actions-not-active">
              {ended
                ? engagement.endedByFounder === true ? text.body("managed_founders.ended_by_founder_note") : text.body("managed_founders.ended_note")
                : text.body("managed_founders.not_active")}
            </div>
          )}
          {/* WAVE 17 ORP-031 — every pending hand-over on record, from the server,
              each individually confirmable. A sibling element (never appended text
              inside an existing node) so the drop guard reads it as an addition. */}
          {pendingHandovers.length > 0 && (
            <div className="mt-3 rounded-md border border-[var(--cv-color-border)] p-3" data-testid="mf-handovers-pending">
              <div className="text-xs font-semibold">{text.body("managed_founders.requests_waiting")}</div>
              <ul className="mt-2 space-y-2">
                {pendingHandovers.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 text-xs" data-testid={`mf-handover-row-${h.id}`}>
                    <span>
                      {h.direction === "B_TO_A" ? "Mode B → Mode A" : "Mode A → Mode B"}
                      {" · "}{text.body("managed_founders.request_sent_by_firm")}
                      {h.createdAt ? ` · ${fmtDayMonthYear(h.createdAt)}` : ""}
                    </span>
                    <span className="text-[11px] text-[var(--cv-color-text-muted)]" data-testid={`mf-handover-awaiting-founder-${h.id}`}>
                      {text.body("managed_founders.request_waiting")}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid={`mf-handover-withdraw-${h.id}`}
                      onClick={() => { setWithdrawTarget(h); setWithdrawOpen(true); }}
                    >
                      {withdrawCopy.confirmLabel}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {/* Release 26.97.0 · end and reopen, for the managing partner only. Reopen is offered only when the read of
          this engagement says the server would allow it. */}
      {isManagingPartner && (!ended || engagement.reopenAllowedForPartner === true) && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {!ended && (
            <Button variant="outline" data-testid="mf-actions-end" onClick={() => setWindowOpen("end")}>
              {endCopy.confirmLabel}
            </Button>
          )}
          {ended && engagement.reopenAllowedForPartner === true && (
            <Button variant="outline" data-testid="mf-actions-reopen" onClick={() => setWindowOpen("reopen")}>
              {reopenCopy.confirmLabel}
            </Button>
          )}
        </div>
      )}

      <RemoveRecordDialog
        open={windowOpen === "end"}
        onOpenChange={(o) => setWindowOpen(o ? "end" : null)}
        copy={{ ...endCopy, which: companyWords }}
        onConfirm={() => endEngagement.mutateAsync()}
        confirmReply={(reply) => {
          const e = reply?.engagement;
          if (e == null || e.id !== engagement.id || e.status !== "TERMINATED") return null;
          if (reply?.changed === true) return { ok: true };
          if (reply?.changed === false) return { ok: false, kind: "already_ended" };
          return null;
        }}
        onSettled={invalidate}
        testid="mf-end"
      />
      <RemoveRecordDialog
        open={windowOpen === "reopen"}
        onOpenChange={(o) => setWindowOpen(o ? "reopen" : null)}
        copy={{ ...reopenCopy, which: companyWords }}
        onConfirm={async () => {
          let reply: EngagementReply;
          try {
            reply = await reopenEngagement.mutateAsync();
          } catch (err) {
            const line = reopenRefusal(err);
            if (line !== null) throw new RemoveRefusal(line);
            throw err;
          }
          /* Already active: it may be acting for the founder, so the success sentence could be untrue. */
          if (reply?.changed === false) throw new RemoveRefusal(text.body("managed_founders.refusal_reopen_already_active"));
          return reply;
        }}
        confirmReply={(reply) => {
          const e = reply?.engagement;
          return e != null && e.id === engagement.id && e.status === "ACTIVE" && e.mode === "B" && reply?.changed === true ? { ok: true } : null;
        }}
        onSettled={invalidate}
        testid="mf-reopen"
      />
      <RemoveRecordDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        copy={{ ...withdrawCopy, which: withdrawTarget ? handoverWords(withdrawTarget) : null }}
        onConfirm={async () => {
          if (withdrawTarget === null) throw new RemoveRefusal(withdrawCopy.refusedBody);
          return withdrawHandover.mutateAsync(withdrawTarget.id);
        }}
        confirmReply={(reply) => {
          const h = reply?.handover;
          return withdrawTarget !== null && h != null && h.id === withdrawTarget.id && h.status === "withdrawn" ? { ok: true } : null;
        }}
        mapRefusal={(status, code) => (status === 409 && code === "HANDOVER_NOT_PENDING" ? "already_ended" : null)}
        onSettled={invalidate}
        testid="mf-handover-withdraw"
      />
    </div>
  );
}

/* ---------- WAVE 20 / CP-MFC-12: SPV-on-behalf ---------- */

interface SpvOnBehalfRow {
  id: string;
  spv_id: string;
  company_id: string;
  engagement_id: string;
  created_at: string;
  curr_hash?: string | null;
}

/**
 * Every distinct reason GATE 3 refuses an SPV-on-behalf, in the partner's own
 * words. Read from `assertDelegatedWriteAuthority`
 * (server/managedFounderStore.ts:437-445) — each code below is thrown on the
 * line noted, so an unexplained 403 cannot reach the partner.
 *
 * These are AUTHORITY refusals, not faults. Every one is RENDERED as copy
 * naming the missing precondition; none is allowed to degrade into an empty
 * panel or a disabled button with no explanation.
 */
export const SPV_ON_BEHALF_GATE_COPY: Record<string, string> = {
  DELEGATED_AGENCY_REQUIRED: PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.on_behalf.mode_a_not_included"].body,
  SPV_WRITE_AUTHORITY_REQUIRED: PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.on_behalf.vehicles_not_included"].body,
  ENGAGEMENT_NOT_ACTIVE:
    "This engagement is not active, so no vehicle can be created under it.",
  ENGAGEMENT_MODE_NOT_A: PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.on_behalf.mode_b"].body,
  AUTHORITY_ARTIFACT_REQUIRED: PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.on_behalf.no_letter"].body,
  AUTHORITY_ARTIFACT_EXPIRED: PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.on_behalf.letter_ended"].body,
  ENGAGEMENT_NOT_FOUND:
    "That engagement no longer exists, or is not attributed to your firm.",
};

/** The sentence of a code of the table above. The panel reads the stored lines and passes its own; without one
    the values of the table are used. */
type SpvOnBehalfSentence = (code: string) => string | null;

function spvOnBehalfError(err: unknown, sentenceFor?: SpvOnBehalfSentence): string {
  const code = err instanceof ApiError ? err.code : null;
  const stored = code && sentenceFor ? sentenceFor(code) : null;
  if (stored) return stored;
  if (code && SPV_ON_BEHALF_GATE_COPY[code]) return SPV_ON_BEHALF_GATE_COPY[code];
  if (code && MF_ERROR_COPY[code]) return MF_ERROR_COPY[code];
  /* Release 26.97.0 · as on the rest of this page: a 500's own message is never shown. */
  if (err instanceof ApiError && err.status === 500) return friendlyMessageForStatus(500);
  const m = (err as Error)?.message;
  return m && m.trim() ? m : "The vehicle could not be created.";
}

/**
 * The client-side preconditions for GATE 3 that are knowable from the
 * ENGAGEMENT alone (mode, status, artifact presence and expiry). Used to explain
 * the block BEFORE the partner fills in a form that is certain to 403 — never
 * as the security boundary, which stays on the server and re-checks all of it
 * plus the two capability flags this cannot see.
 *
 * Expiry is compared the way the server compares it (`isExpired`,
 * server/managedFounderStore.ts:80 — `t <= Date.now()`), so the two agree on an
 * artifact expiring right now.
 */
export function localSpvOnBehalfBlockers(e: Engagement, sentenceFor?: SpvOnBehalfSentence): string[] {
  const out: string[] = [];
  const copy: Record<string, string> = { ...SPV_ON_BEHALF_GATE_COPY };
  if (sentenceFor) for (const code of Object.keys(copy)) copy[code] = sentenceFor(code) ?? copy[code];
  if (e.status !== "ACTIVE") out.push(copy.ENGAGEMENT_NOT_ACTIVE);
  if (e.mode !== "A") out.push(copy.ENGAGEMENT_MODE_NOT_A);
  if (!e.authorityArtifactRef || !e.authorityArtifactRef.trim()) {
    out.push(copy.AUTHORITY_ARTIFACT_REQUIRED);
  } else if (e.authorityExpiresAt) {
    const t = Date.parse(e.authorityExpiresAt);
    if (Number.isFinite(t) && t <= Date.now()) out.push(copy.AUTHORITY_ARTIFACT_EXPIRED);
  }
  return out;
}

export function SpvOnBehalfPanel({ engagement, subRole }: { engagement: Engagement; subRole: PartnerSubRole }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const canWrite = MFCRM_WRITE_ROLES.includes(subRole);

  const [name, setName] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [carryBasis, setCarryBasis] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [targetRaise, setTargetRaise] = useState("");
  const [lpDiscovery, setLpDiscovery] = useState<"open" | "restricted">("open"); /* LD2776 — creation-only */

  /* Release 26.98.0 · the five sentences of this panel that are stored lines. The panel is mounted only on the
     page of one engagement, after the partner identity is known. */
  const text = usePartnerText([
    "managed_founders.on_behalf.mode_a_not_included",
    "managed_founders.on_behalf.vehicles_not_included",
    "managed_founders.on_behalf.mode_b",
    "managed_founders.on_behalf.no_letter",
    "managed_founders.on_behalf.letter_ended",
  ], true);
  const storedSentences: Record<string, string> = {
    DELEGATED_AGENCY_REQUIRED: text.body("managed_founders.on_behalf.mode_a_not_included"),
    SPV_WRITE_AUTHORITY_REQUIRED: text.body("managed_founders.on_behalf.vehicles_not_included"),
    ENGAGEMENT_MODE_NOT_A: text.body("managed_founders.on_behalf.mode_b"),
    AUTHORITY_ARTIFACT_REQUIRED: text.body("managed_founders.on_behalf.no_letter"),
    AUTHORITY_ARTIFACT_EXPIRED: text.body("managed_founders.on_behalf.letter_ended"),
  };
  const sentenceFor: SpvOnBehalfSentence = (code) => storedSentences[code] ?? null;

  const listQ = useQuery<{ spvOnBehalf: SpvOnBehalfRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/spv-on-behalf", engagement.companyId],
    queryFn: async () =>
      (await apiRequest("GET", `/api/partner/me/mfcrm/spv-on-behalf?companyId=${encodeURIComponent(engagement.companyId)}`)).json(),
  });

  const createM = useMutation({
    mutationFn: async () => {
      /* Target raise is an OPTIONAL integer minor-unit amount. The major value
       * the operator types is scaled by the SELECTED currency's real ISO-4217
       * exponent, not by a hardcoded 100 — a hardcoded 100 would set a
       * ¥50,000,000 target to ¥5,000,000,000. An empty field sends null, which
       * the route already accepts (:356), rather than a fabricated 0 target. */
      const trimmed = targetRaise.trim();
      let targetRaiseMinor: number | null = null;
      if (trimmed) {
        const n = Number(trimmed);
        if (!Number.isFinite(n)) throw new Error("Enter a numeric target raise, or leave it blank.");
        targetRaiseMinor = Math.round(n * Math.pow(10, currencyExponent(currency)));
      }
      return (await apiRequest("POST", "/api/partner/me/mfcrm/spv-on-behalf", {
        companyId: engagement.companyId,
        engagementId: engagement.id,
        name,
        jurisdiction,
        carryBasis,
        currency: currency.toUpperCase(),
        targetRaiseMinor,
        lpDiscovery, /* LD2776 */
      })).json();
    },
    onSuccess: () => {
      setName(""); setJurisdiction(""); setCarryBasis(""); setTargetRaise(""); setLpDiscovery("open");
      qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/spv-on-behalf", engagement.companyId] });
      qc.invalidateQueries({ queryKey: [`/api/partner/me/mfcrm/engagements/${engagement.id}/events`] });
      toast({ title: "Vehicle created on the founder's behalf" });
    },
    onError: (err) => toast({ title: "Could not create the vehicle", description: spvOnBehalfError(err, sentenceFor), variant: "destructive" }),
  });

  const blockers = localSpvOnBehalfBlockers(engagement, sentenceFor);
  const rows = listQ.data?.spvOnBehalf ?? [];

  return (
    <div className="mt-3 bg-white rounded-lg border border-[var(--cv-color-border)] p-4" data-testid="mf-spv-on-behalf">
      <h3 className="text-sm font-semibold">SPV on behalf of this founder</h3>
      <p className="mt-0.5 text-xs text-[var(--cv-color-text-muted)]">
        {/* 2026-09-19 — owner-approved copy (final reconciled spec) replaces the
            WAVE 285 two-part sentence. One <p>, same sibling index; the W285
            disclosure testid is kept on the second sentence so the "not shared /
            no investor access" statement stays individually addressable. */}
        Creates a vehicle for this founder and records your action.{" "}
        <span data-testid="mf-sob-push-not-delivered">
          Creating the vehicle does not publish it to the Collective or give investors access.
        </span>
      </p>

      {/* Existing on-behalf vehicles. Loading, refusal and genuinely-empty are
          three DISTINCT rendered states; a failed read is never shown as
          "none yet", which would tell a firm with live vehicles it has none. */}
      <div className="mt-3">
        {listQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mf-sob-loading">Loading…</div>}
        {listQ.isError && (
          <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900" data-testid="mf-sob-error">
            Existing on-behalf vehicles could not be loaded, so this list may be incomplete.
            <span className="block mt-1" data-testid="mf-sob-error-message">{spvOnBehalfError(listQ.error, sentenceFor)}</span>
          </div>
        )}
        {!listQ.isLoading && !listQ.isError && rows.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mf-sob-empty">
            No vehicles have been created on this founder&apos;s behalf.
          </div>
        )}
        {!listQ.isError && rows.length > 0 && (
          <ul className="space-y-1 text-sm" data-testid="mf-sob-list">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cv-color-border)] py-1.5" data-testid={`mf-sob-row-${r.id}`}>
                <Link href={`/collective/partner/spvs/${encodeURIComponent(r.spv_id)}`} className="underline" data-testid={`mf-sob-link-${r.id}`}>
                  {r.spv_id}
                </Link>
                <span className="text-xs text-[var(--cv-color-text-muted)]">
                  {fmtDayMonthYear(r.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* RULE 3 — the refusal is RENDERED. When this engagement cannot support an
          on-behalf vehicle the partner is told exactly which precondition fails,
          instead of being shown a form that always 403s. */}
      {blockers.length > 0 && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="mf-sob-blocked">
          <div className="font-medium">A vehicle cannot be created on this engagement yet.</div>
          <ul className="mt-1 list-disc pl-5">
            {blockers.map((b) => <li key={b} data-testid="mf-sob-blocker">{b}</li>)}
          </ul>
        </div>
      )}

      {!canWrite && (
        <div className="mt-3 text-sm text-[var(--cv-color-text-muted)]" data-testid="mf-sob-role">
          Your sub-role is read-only for this action. A managing partner, associate or BD user can create the vehicle.
        </div>
      )}

      {canWrite && blockers.length === 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-5" data-testid="mf-sob-form">
          <div><Label htmlFor="mf-sob-name">Vehicle name</Label><Input id="mf-sob-name" data-testid="mf-sob-name" value={name} onChange={(ev) => setName(ev.target.value)} /></div>
          <div><Label htmlFor="mf-sob-jur">Jurisdiction</Label><Input id="mf-sob-jur" data-testid="mf-sob-jurisdiction" value={jurisdiction} onChange={(ev) => setJurisdiction(ev.target.value)} /></div>
          <div><Label htmlFor="mf-sob-carry">Carry basis</Label><Input id="mf-sob-carry" data-testid="mf-sob-carry-basis" value={carryBasis} onChange={(ev) => setCarryBasis(ev.target.value)} /></div>
          <div><Label htmlFor="mf-sob-cur">Currency</Label><Input id="mf-sob-cur" data-testid="mf-sob-currency" value={currency} onChange={(ev) => setCurrency(ev.target.value)} /></div>
          <div><Label htmlFor="mf-sob-target">Target raise (optional)</Label><Input id="mf-sob-target" inputMode="decimal" data-testid="mf-sob-target-raise" value={targetRaise} onChange={(ev) => setTargetRaise(ev.target.value)} />
            <p className="text-[10px] text-muted-foreground" data-testid="mf-sob-target-is-a-goal">
              The fundraising goal for this vehicle, not a limit. Commitments may exceed it.
            </p>
          </div>
          <div className="sm:col-span-5">
            {/* LD2776 — per-vehicle LP discovery, chosen once at creation (same control as every other door). */}
            <LpDiscoveryField idPrefix="mf-sob-lpdiscovery" value={lpDiscovery} onChange={setLpDiscovery} />
          </div>
          <div className="sm:col-span-5">
            <Button
              data-testid="mf-sob-submit"
              disabled={createM.isPending || !name.trim() || !jurisdiction.trim() || !carryBasis.trim()}
              onClick={() => createM.mutate()}
            >
              {createM.isPending ? "Creating…" : "Create vehicle on behalf"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- ORP-031 / MFC-05: Create an engagement ---------- */

/**
 * The create surface the empty state has been promising. Deliberately mounted on
 * the LIST view (not behind a route) so the promise and the control are in the
 * same place a partner reads them.
 */
function CreateEngagementPanel({
  capability,
  subRole,
}: {
  capability: Capability | null;
  subRole: PartnerSubRole;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [companyId, setCompanyId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [matterId, setMatterId] = useState("");

  /* Attributed companies. `/api/partner/me/portfolio` (server/partnerRoutes.ts:873)
   * is the closest existing list surface, offered as SUGGESTIONS only — it is not
   * the same set as `mf_attribution`, which is what the server actually checks
   * (`server/managedFounderRoutes.ts:31-33`). Presenting it as a closed dropdown
   * would silently hide legitimately attributable companies, so the field stays a
   * free text input with a datalist and the server's attribution refusal is shown
   * verbatim in human words. */
  const portfolioQ = useQuery<{ portfolio: Array<{ companyId: string; companyName: string | null; onboarding?: { state: "registered" | "pending" | "indeterminate" | "error" } }> }>({
    queryKey: ["/api/partner/me/portfolio"],
    enabled: open,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/portfolio")).json(),
    refetchOnWindowFocus: true,
    refetchInterval: open ? 15_000 : false,
    refetchIntervalInBackground: false,
  });
  const selectedCompany = !portfolioQ.isPending && !portfolioQ.isError
    ? (portfolioQ.data?.portfolio ?? []).find((p) => p.companyId === companyId.trim())
    : undefined;

  const canWrite = MFCRM_WRITE_ROLES.includes(subRole);
  const classified = capability?.classified === true;

  /* Release 26.97.0 · the words of the form are read from the guidance records. The panel is drawn only below
     the page's own wait for the partner identity. */
  const text = usePartnerText([
    "managed_founders.company_placeholder",
    "managed_founders.company_help",
    "managed_founders.create_starts_advising",
    "managed_founders.mode_help",
    "managed_founders.chapter_none",
    "managed_founders.chapter_empty",
    "managed_founders.matter_none",
    "managed_founders.matter_empty",
    "managed_founders.scope_unavailable",
    "managed_founders.refusal_unclassified",
    "managed_founders.refusal_not_attributed",
    "managed_founders.refusal_not_active",
    "managed_founders.refusal_expiry_unreadable",
    "managed_founders.refusal_request_open",
    "managed_founders.refusal_chapter",
    "managed_founders.refusal_matter",
    "managed_founders.refusal_founder_must_confirm",
    "managed_founders.refusal_request_not_waiting",
    "managed_founders.create_not_saved",
    "managed_founders.firm_type_line",
    "managed_founders.firm_type_not_recorded",
    "managed_founders.company_names_unavailable",
  ], true);
  /* Release 26.98.0 · this form's reader is not asked for the four lines of the signed letter, which the table of
     `mfRefusalLine` also holds: the server cannot answer this form with their codes. If it ever did, the words
     shown would be those of the copy built into the program. Hence the one type assertion. */
  const refusalLine = (code: string) => mfRefusalLine(text as Parameters<typeof mfRefusalLine>[0], code);
  /* A reply of 503 with the code WRITE_NOT_DURABLE, and no other reply, proves that nothing was stored, so only
     that reply is answered with the line that says the engagement was not created. The test is made here and
     not in the shared refusal reader: the page of one engagement shows other sentences for the same code. */
  const createFailure = (err: unknown): string =>
    err instanceof ApiError && err.status === 503 && err.code === "WRITE_NOT_DURABLE"
      ? text.body("managed_founders.create_not_saved")
      : mfErrorMessage(err, refusalLine);

  /* Release 26.97.0 · the chapter and the matter are chosen from the firm's own two lists, the ones Firm Tools
     keeps. An angel network is offered its chapters, a law firm its matters for the company entered, and any
     other firm neither. */
  const scopeTool = scopeToolOf(capability);
  const chaptersQ = useQuery<{ chapters: ChapterOption[] }>({
    queryKey: ["/api/partner/me/mfcrm/angel/chapters"],
    enabled: open && scopeTool === "angel",
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/angel/chapters")).json(),
  });
  const mattersQ = useQuery<{ matters: MatterOption[] }>({
    queryKey: ["/api/partner/me/mfcrm/law/matters"],
    enabled: open && scopeTool === "law",
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/law/matters")).json(),
  });
  /* Options come only from a list whose last read succeeded. Both lists are shared with Firm Tools, which reads
     them again after its own changes; when such a read fails, the answer still held from before is not offered. */
  const chaptersRead = chaptersQ.isSuccess;
  const mattersRead = mattersQ.isSuccess;
  const chapterOptions = useMemo(
    () => (chaptersRead ? [...(chaptersQ.data?.chapters ?? [])] : []).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [chaptersQ.data, chaptersRead],
  );
  const companyKey = companyId.trim();
  const matterOptions = useMemo(
    () => (companyKey === "" || !mattersRead ? [] : (mattersQ.data?.matters ?? []).filter((m) => m.company_id === companyKey))
      .sort((a, b) => String(a.title).localeCompare(String(b.title))),
    [mattersQ.data, mattersRead, companyKey],
  );
  /* What the box shows and what is sent are the same value, and it is always one of the options offered: a
     chapter or a matter that is no longer offered (the list was read again without it, the list cannot be
     read, or, for a matter, the company box names another company) is not chosen and is not kept. */
  const offeredChapterId = chapterOptions.some((c) => c.id === chapterId) ? chapterId : "";
  const offeredMatterId = matterOptions.some((m) => m.id === matterId) ? matterId : "";
  useEffect(() => {
    if (chapterId !== offeredChapterId) setChapterId(offeredChapterId);
  }, [chapterId, offeredChapterId]);
  useEffect(() => {
    if (matterId !== offeredMatterId) setMatterId(offeredMatterId);
  }, [matterId, offeredMatterId]);

  const create = useMutation({
    mutationFn: async (): Promise<{ engagement: Engagement }> => {
      const res = await apiRequest("POST", "/api/partner/me/mfcrm/engagements", {
        companyId: companyId.trim(),
        /* A box that is not shown sends nothing. */
        chapterId: scopeTool === "angel" ? offeredChapterId || null : null,
        matterId: scopeTool === "law" ? offeredMatterId || null : null,
      });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/engagements"] });
      qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/dashboard"] });
      setOpen(false);
      setCompanyId(""); setChapterId(""); setMatterId("");
      toast({ title: "Engagement created", description: "It is now listed below." });
    },
    onError: (err) =>
      toast({ variant: "destructive", title: "Could not create the engagement", description: createFailure(err) }),
  });

  const blockedReason = !canWrite
    ? "Your partner role is read-only for managed founders. A managing partner, associate or BD can create engagements."
    : capability === null
      ? null
      : !classified
        ? text.body("managed_founders.refusal_unclassified")
        : null;

  return (
    <div className="mb-4" data-testid="mf-create-panel">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          data-testid="mf-create-open"
          disabled={blockedReason !== null}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Cancel" : "Create an engagement"}
        </Button>
        {capability && (
          <span className="text-xs text-[var(--cv-color-text-muted)]" data-testid="mf-capability-summary">
            {text.body("managed_founders.firm_type_line", {
              type: (isPartnerOrganisationType(capability.partnerType) ? partnerOrganisationTypeLabel(capability.partnerType) : null)
                ?? humanizeMachineKey(capability.partnerType, text.body("managed_founders.firm_type_not_recorded")),
            })}
          </span>
        )}
      </div>

      {/* MFC-06 — the prerequisite, made visible. A SIBLING element, never text
          appended inside the button's own node. */}
      {blockedReason && (
        <div
          className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
          data-testid="mf-create-blocked"
        >
          {blockedReason}
        </div>
      )}

      {open && (
        <div className="mt-3 rounded-lg border border-[var(--cv-color-border)] bg-white p-4" data-testid="mf-create-form">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="mf-company">Company *</Label>
              <Input
                id="mf-company"
                data-testid="mf-create-company"
                list="mf-company-options"
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                placeholder={text.body("managed_founders.company_placeholder")}
              />
              <datalist id="mf-company-options">
                {(portfolioQ.data?.portfolio ?? []).filter((p) => p.onboarding?.state === "registered").map((p) => (
                  <option key={p.companyId} value={p.companyId}>
                    {p.companyName?.trim() || "Name not on record"} · {partyReferenceLabel(p.companyId)}
                  </option>
                ))}
              </datalist>
              {companyId.trim() && (
                <div className="mt-2 rounded-md border p-2 text-xs" aria-live="polite" data-testid="mf-create-company-summary">
                  <p>{selectedCompany ? selectedCompany.companyName?.trim() || "Name not on record" : "Name unavailable from this list"}</p>
                  <p>{partyReferenceLabel(companyId.trim())}</p>
                  {portfolioQ.isPending && <p>Loading company names.</p>}
                  {portfolioQ.isError && <p>{text.body("managed_founders.company_names_unavailable")}</p>}
                  {selectedCompany && (
                    <p>{selectedCompany.onboarding?.state === "registered"
                      ? "Founder registration complete."
                      : selectedCompany.onboarding?.state === "pending"
                        ? "Founder registration pending."
                        : "Founder registration not confirmed."}</p>
                  )}
                  {selectedCompany && selectedCompany.onboarding?.state !== "registered" && (
                    <p>An engagement cannot be started until the owner completes founder registration.</p>
                  )}
                </div>
              )}
              <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-create-company-help">
                {text.body("managed_founders.company_help")}
              </div>
            </div>

            {/* A new engagement always starts as Advising (Mode B); this cell says so. */}
            <div>
              <Label>{text.title("managed_founders.create_starts_advising")}</Label>
              <div className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mf-create-starts-advising">
                {text.body("managed_founders.create_starts_advising")}
              </div>
              <div className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mf-create-mode-help">
                {text.body("managed_founders.mode_help")}
              </div>
            </div>

            {scopeTool === "angel" && (
              <div>
                <Label htmlFor="mf-chapter">Chapter (optional)</Label>
                <select
                  id="mf-chapter"
                  data-testid="mf-create-chapter"
                  value={offeredChapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="w-full rounded-md border border-[var(--cv-color-border)] px-3 py-2 text-sm"
                >
                  <option value="">{text.body("managed_founders.chapter_none")}</option>
                  {chapterOptions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {chaptersQ.isError && (
                  <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-create-chapter-unavailable">
                    {text.body("managed_founders.scope_unavailable")}
                  </div>
                )}
                {chaptersQ.isSuccess && chapterOptions.length === 0 && (
                  <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-create-chapter-empty">
                    {text.body("managed_founders.chapter_empty")}
                  </div>
                )}
              </div>
            )}
            {scopeTool === "law" && (
              <div>
                <Label htmlFor="mf-matter">Matter (optional)</Label>
                <select
                  id="mf-matter"
                  data-testid="mf-create-matter"
                  value={offeredMatterId}
                  onChange={(e) => setMatterId(e.target.value)}
                  className="w-full rounded-md border border-[var(--cv-color-border)] px-3 py-2 text-sm"
                >
                  <option value="">{text.body("managed_founders.matter_none")}</option>
                  {matterOptions.map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
                {mattersQ.isError && (
                  <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-create-matter-unavailable">
                    {text.body("managed_founders.scope_unavailable")}
                  </div>
                )}
                {mattersQ.isSuccess && companyKey !== "" && matterOptions.length === 0 && (
                  <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-create-matter-empty">
                    {text.body("managed_founders.matter_empty")}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center gap-3">
            <Button
              data-testid="mf-create-submit"
              disabled={create.isPending || !companyId.trim()}
              onClick={() => create.mutate()}
            >
              {create.isPending ? "Creating…" : "Create engagement"}
            </Button>
            <Button variant="outline" data-testid="mf-create-cancel" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>

          {create.isError && (
            <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900" data-testid="mf-create-error">
              {createFailure(create.error)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- List view + dashboard widget ---------- */
export default function PartnerManagedFounders() {
  const role = useRequirePartnerRole();
  const [, params] = useRoute("/collective/partner/managed-founders/:id");
  const detailId = params?.id ?? "";
  const [search, setSearch] = useState("");

  const dashQ = useQuery<Dashboard>({
    queryKey: ["/api/partner/me/mfcrm/dashboard"],
    enabled: role.ready && !detailId,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/dashboard")).json(),
  });

  /* ORP-031 — the capability profile the server gates on. The endpoint already
   * existed (server/managedFounderRoutes.ts:65) and had no client caller. */
  const capQ = useQuery<{ capability: Capability }>({
    queryKey: ["/api/partner/me/mfcrm/capability"],
    enabled: role.ready,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/capability")).json(),
  });

  const listQ = useQuery<{ engagements: Engagement[] }>({
    queryKey: ["/api/partner/me/mfcrm/engagements"],
    enabled: role.ready && !detailId,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/engagements")).json(),
  });

  const filtered = useMemo(() => {
    const rows = listQ.data?.engagements ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    /* WAVE NB-B — the name is now what the row DISPLAYS, so it must also be what
       the search box searches. Without this, typing the company name a partner
       can plainly see would return "No engagements match your search." The two
       existing terms are unchanged and still match. */
    return rows.filter(
      (e) =>
        e.companyId.toLowerCase().includes(needle) ||
        e.id.toLowerCase().includes(needle) ||
        (e.companyName ?? "").toLowerCase().includes(needle),
    );
  }, [listQ.data, search]);

  /* No record is requested before the partner identity is known. */
  const t = usePartnerText(["managed_founders.intro", "managed_founders.who_pays", "managed_founders.empty", "managed_founders.tile_conflicts_note", "managed_founders.mode_a", "managed_founders.mode_b"], role.ready && !!role.identity);

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;

  /* The words are read here, above the markup, and passed down as plain values. */
  const introTitle = t.title("managed_founders.intro");
  const introBody = t.body("managed_founders.intro");

  return (
    <PartnerShell title="Managed Founders" tier={role.identity.tier} subRole={role.identity.subRole} partnerName={role.identity.identity.name}>
      {detailId ? (
        <ManagedFounderDetail engagementId={detailId} role={role} capability={capQ.data?.capability ?? null} />
      ) : (
        <>
          {/* Release 26.96.0 · the opening lines, on the list only and never on the page of one engagement. */}
          <PartnerPageIntro title={introTitle} body={introBody} testid="managed-founders-intro" />
          {/* Release 26.97.0 · who pays, as its own element between the opening lines and the create control. */}
          <PartnerPageLine title={t.title("managed_founders.who_pays")} body={t.body("managed_founders.who_pays")} testid="managed-founders-who-pays" />
          {/* ORP-031 / MFC-05 — the create control the empty state promises. */}
          <CreateEngagementPanel
            capability={capQ.data?.capability ?? null}
            subRole={role.identity.subRole}
          />

          {/* Dashboard widget */}
          {dashQ.data && (
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="mf-dashboard-widget">
              <div className="rounded-lg border border-[var(--cv-color-border)] bg-white p-3">
                <div className="text-xs text-[var(--cv-color-text-muted)]">Engagements</div>
                <div className="text-xl font-semibold">{dashQ.data.engagements.total}</div>
              </div>
              <div className="rounded-lg border border-[var(--cv-color-border)] bg-white p-3">
                <div className="text-xs text-[var(--cv-color-text-muted)]">Active</div>
                <div className="text-xl font-semibold">{dashQ.data.engagements.active}</div>
              </div>
              <div className="rounded-lg border border-[var(--cv-color-border)] bg-white p-3">
                <div className="text-xs text-[var(--cv-color-text-muted)]">Open crossover flags</div>
                <div className="text-xl font-semibold">{dashQ.data.openCrossoverFlags}</div>
                {/* Release 26.97.0 · nothing can raise this number yet. The line is the tile's last child. */}
                <div className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="mf-tile-conflicts-note">
                  {t.body("managed_founders.tile_conflicts_note")}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--cv-color-border)] bg-white p-3">
                <div className="text-xs text-[var(--cv-color-text-muted)]">Pending sharing requests</div>
                <div className="text-xl font-semibold">{dashQ.data.queuedPushes}</div>
              </div>
              {/* WAVE 285 — the "Queued pushes" tile counts `mf_collective_push`
                  rows whose status is still 'queued'
                  (server/managedFounderStore.ts, dashboard(): queuedPushes).

                  MEASURED, not inherited. The Band 15 preflight (§5.2) states
                  that `createSpvOnBehalf` has "no callers anywhere" and that the
                  figure is therefore "permanently zero". THAT IS WRONG, in both
                  halves:
                    · ENQUEUE IS REACHABLE FROM THIS PRODUCT. Wave 20 wired it:
                      SpvOnBehalfPanel's createM mutation POSTs
                      /api/partner/me/mfcrm/spv-on-behalf, the route calls
                      managedFounderStore.createSpvOnBehalf, and that INSERTs a
                      mf_collective_push row with status 'queued' inside the same
                      transaction. Driven over HTTP by
                      server/__tests__/w285_collective_push_disclosure_http.test.ts,
                      which asserts the stored row via rawDb() and the counter
                      moving 0 -> 1.
                    · NOTHING DRAINS IT. `processCollectivePush` exists only as a
                      word in a comment; there is no scheduler and no worker. The
                      one route that can move a push out of 'queued'
                      (POST .../collective-push/:pushId/mark) has ZERO client
                      callers, asserted === 0 by
                      client/src/pages/partner/__tests__/w285_queued_pushes_disclosure_dom.test.tsx.

                  So the number is not a dead zero — it is a counter that can only
                  RISE, in front of a delivery step this platform does not have.
                  A GP reading "Queued pushes: 3" would reasonably believe three
                  deals are on their way to the Collective. None of them are.

                  APPENDED, LAST IN THE GRID, AS A STATIC SIBLING (guard rules 1,
                  3, 4, 5): the tile's own label and value are untouched, the
                  sentence is a literal inside JSX and is not hoisted to a
                  constant, and it is rendered unconditionally so it is never a
                  suppression. It sits inside `{dashQ.data && …}`, which is the
                  ONLY branch that can reach the tile at all — while the dashboard
                  query is loading or has errored there is no widget and no tile,
                  so there is no state in which the tile renders without this
                  sentence, and no state in which this sentence renders without
                  the tile. Building the delivery pipeline is NOT authorised
                  (preflight §5.5: a caller, a worker with idempotency and a
                  dead-letter state, a receiving contract, disclosure at both ends,
                  and a legal review — a programme, not a wave). */}
              <div
                className="col-span-2 sm:col-span-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                data-testid="mf-queued-pushes-no-delivery"
              >
                {/* 2026-09-19 — owner-approved copy (final reconciled spec). Same
                    tile, same counter, same sibling position; only the wording. */}
                Requests recorded for vehicles created on a founder’s behalf. Pending requests have not been shared with the Collective and do not give investors access.
              </div>
            </div>
          )}

          {listQ.isLoading && <div className="text-[var(--cv-color-text-muted)]" data-testid="mf-loading">Loading…</div>}
          {listQ.isError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" data-testid="mf-error">
              Could not load managed founders. Please refresh and try again.
            </div>
          )}
          {!listQ.isLoading && !listQ.isError && (listQ.data?.engagements.length ?? 0) === 0 && (
            <PartnerEmptyState
              title={t.title("managed_founders.empty")}
              description={t.body("managed_founders.empty")}
            />
          )}

          {!listQ.isError && (listQ.data?.engagements.length ?? 0) > 0 && (
            <>
              <div className="mb-4 flex flex-wrap gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search company or engagement…"
                  className="max-w-xs flex-1 rounded-md border border-[var(--cv-color-border)] px-3 py-2 text-sm"
                  data-testid="mf-search"
                />
              </div>
              <div className="bg-white rounded-lg border border-[var(--cv-color-border)] overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]" data-testid="mf-table">
                  <thead className="bg-[var(--cv-color-surface-2)]">
                    <tr>
                      <th className="text-left p-3">Company</th>
                      <th className="text-left p-3">Mode</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">Created</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 && (
                      <tr data-testid="mf-no-match"><td className="p-3 text-[var(--cv-color-text-muted)]" colSpan={5}>No engagements match your search.</td></tr>
                    )}
                    {filtered.map((e) => (
                      <tr key={e.id} className="border-t" data-testid={`mf-row-${e.id}`}>
                        <td className="p-3 font-medium">{e.companyName ?? partyReferenceLabel(e.companyId)}</td>
                        <td className="p-3"><ModeBadge mode={e.mode} label={e.mode === "A" ? t.body("managed_founders.mode_a") : t.body("managed_founders.mode_b")} /></td>
                        <td className="p-3"><StatusBadge status={e.status} /></td>
                        <td className="p-3 text-[var(--cv-color-text-muted)]">{fmtDayMonthYear(e.createdAt)}</td>
                        <td className="p-3 text-right">
                          <Link href={`/collective/partner/managed-founders/${e.id}`} className="text-[var(--cv-color-primary)] hover:underline" data-testid={`mf-view-${e.id}`}>
                            View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </PartnerShell>
  );
}
