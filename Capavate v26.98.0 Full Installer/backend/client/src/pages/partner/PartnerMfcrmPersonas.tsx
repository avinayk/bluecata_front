/**
 * WAVE 20 / XT-10 — Partner persona surface for the Managed-Founder CRM.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS PAGE EXISTS
 * ---------------------------------------------------------------------------
 * `server/managedFounderPersonaRoutes.ts` registers 17 partner-facing routes,
 * mounted at `server/routes.ts:1014`. Before this wave a grep of `client/` for
 * `mfcrm/angel`, `mfcrm/acct` or `mfcrm/law` returned ZERO hits: seventeen live,
 * gated, DB-backed endpoints with no door. Per the standing owner rule, an
 * engine with no route — or a route with no UI — is not shipped.
 *
 * This page is that door. It is DB-driven end to end: which persona it shows,
 * which controls inside it are enabled, and every row it lists all come from
 * the server. There is no seeded data, no in-memory list and no hardcoded
 * partner or firm anywhere in this file.
 *
 * ---------------------------------------------------------------------------
 * FAIL-CLOSED, AND THE REFUSAL IS RENDERED
 * ---------------------------------------------------------------------------
 * `sendError` (`server/managedFounderPersonaRoutes.ts:32-40`) maps anything that
 * is not a 404/400/500 to **403** — capability denials are authority denials.
 * A 403 here must show copy explaining what is missing. It must never render an
 * empty list, a zero, or a cheerful "nothing yet": a law firm with a live
 * conflict register being shown "No conflicts" because its profile is
 * unreadable is the precise failure mode this codebase has already shipped
 * once. Every list below therefore distinguishes THREE states — loading,
 * refused/errored (with copy), and genuinely empty — and never collapses the
 * middle one into the last.
 *
 * ---------------------------------------------------------------------------
 * MONEY AND PERCENT
 * ---------------------------------------------------------------------------
 * Rebills are integer minor units plus an ISO currency (`mf_acct_rebill`,
 * `server/mfcrmAcctStore.ts:105-108`). They render through `formatMinor`
 * (`client/src/lib/currency.ts:102`), which honours the ISO-4217 exponent, so a
 * ¥5000 JPY expense shows as ¥5,000 and not ¥50.00. There is no `/100` in this
 * file.
 *
 * Totals are grouped BY CURRENCY and never summed across them. Note that the
 * server's own `fundAdminReport` DOES sum `amount_minor` across currencies into
 * a single `pendingAmountMinor` (`server/mfcrmAcctStore.ts:156`) — that figure
 * is meaningless for a multi-currency partner, so this page deliberately does
 * not print it as money; it renders per-currency subtotals computed from the
 * rebill rows instead, and says so on screen. The server defect is recorded in
 * the wave report rather than papered over here.
 *
 * Chapter carry is stored in BASIS POINTS as an integer (`carry_bps`,
 * `server/mfcrmAngelStore.ts:63`). Basis points are not the fractional
 * convention `client/src/lib/percentDisplay.ts` guards, so the conversion is an
 * explicit, documented `bps / 100` unit change into `formatPercentValue`, never
 * the forbidden `n > 1 ? n / 100 : n` guess.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PartnerShell, PartnerEmptyState } from "@/components/partner/PartnerShell";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
/* `currencyExponent` is imported so the write side (major → minor) and the read
 * side (minor → display, via `formatMinorOrUnavailable` → `formatMinor`) use the
 * SAME ISO exponent table and cannot disagree. */
/* WAVE 284 — `formatMinor` is no longer imported here: every money value on this
   page now renders through `formatMinorOrUnavailable`, which calls `formatMinor`
   itself for a KNOWN amount and refuses for an unknown one. One entry point, so
   a subtotal cannot bypass the unknown check the way it used to. */
import { currencyExponent as currencyExponentFor } from "@/lib/currency";
/* WAVE 147 · R111 Q13 — `formatMinorOrUnavailable`. WAVE 284 — `isUnknownNumber`
   is the SAME predicate that helper uses internally, imported here so the
   subtotal and the row cell agree on what "no amount on record" means. Two
   different definitions of unknown is how the row and its total disagreed. */
import { formatMinorOrUnavailable, isUnknownNumber } from "@/lib/moneyDisplay";
import { formatPercentValue } from "@/lib/percentDisplay";
/* WAVE 124 · FINDING 1 — Reviewer C (C-25) measured server field names rendered
   as human content in a partner-facing CRM: a raw `company_id` under a column
   headed "Company", plus `doc_ref`, `doc_type`, `status`. The platform already
   owns the two helpers this needs; nothing new is written here. */
import { partyReferenceLabel, humanizeMachineKey, managedFounderStatusLabel } from "@/lib/partnerDisplay";
/* WAVE 340 - ITEM 2: the ONE spelling of "is a carry rate actually recorded?".
   Imported from shared/ rather than restated here, because the server's carry
   report applies the same rule and a rule stated twice is a rule that drifts. */
import {
  ANGEL_CHAPTER_CARRY_NOT_SET_LABEL,
  carryValueIsUnreadable,
  recordedCarryBps,
  type AngelChapterCarryFields,
} from "@shared/angelChapterCarry";
import {
  personaActionState,
  resolvePersona,
  type MfcrmCapability,
  type MfcrmGate,
  type MfcrmPersonaAction,
  type MfcrmPersonaDef,
  type MfcrmPersonaId,
} from "@/lib/partner/mfcrmPersona";
import { isPartnerOrganisationType, partnerOrganisationTypeLabel } from "@shared/partnerOrganisationType";
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { RemoveRecordDialog, RemoveRefusal, useRemoveRecordCopy } from "@/components/RemoveRecordDialog";

/* ------------------------------------------------------------ the page's words */

/**
 * Release 26.97.0. Every word of this page is an approved text line, read through the partner reader, with the
 * bundled words of the same line shown until it is read and whenever it cannot be read. The four lists below
 * name the lines by their suffix: the whole page, then the tools of each of the three firm types. Each list is
 * written once, here, as plain double-quoted literals, because a test reads this file as text to prove that
 * every line is drawn.
 */
const COMMON_TEXT = [
  "firm_tools.title",
  "firm_tools.intro",
  "firm_tools.intro_firm_type",
  "firm_tools.intro_example",
  "firm_tools.intro_roles",
  "firm_tools.firm_type",
  "firm_tools.header.angel",
  "firm_tools.header.acct",
  "firm_tools.header.law",
  "firm_tools.switches_help",
  "firm_tools.switch_on",
  "firm_tools.switch_off",
  "firm_tools.switch.chapters",
  "firm_tools.switch.expenses",
  "firm_tools.switch.documents",
  "firm_tools.switch.fund_admin",
  "firm_tools.switch.introduces_investors",
  "firm_tools.loading",
  "firm_tools.load_failed",
  "firm_tools.request_failed",
  "firm_tools.not_saved",
  "firm_tools.working",
  "firm_tools.no_tools",
  "firm_tools.no_tools_unset",
  "firm_tools.gate",
  "firm_tools.col_status",
  "firm_tools.col_company",
  "firm_tools.company_field",
  "firm_tools.field_type",
  "firm_tools.error.chapters_off",
  "firm_tools.error.expenses_off",
  "firm_tools.error.documents_off",
  "firm_tools.error.fund_admin_off",
  "firm_tools.error.introduces_investors_on",
  "firm_tools.error.company_not_yours",
  "firm_tools.error.company_required",
  "firm_tools.error.chapter_required",
  "firm_tools.error.description_required",
  "firm_tools.error.doc_ref_required",
  "firm_tools.error.matter_title_required",
  "firm_tools.error.conflict_code_required",
  "firm_tools.error.conflict_gone",
  "firm_tools.error.not_recorded",
  "firm_tools.error.chapter_name_required",
  "firm_tools.error.chapter_gone",
  "firm_tools.error.founder_gone",
] as const;
const ANGEL_TEXT = [
  "firm_tools.angel.chapters",
  "firm_tools.angel.chapters_empty",
  "firm_tools.angel.col_chapter",
  "firm_tools.angel.col_region",
  "firm_tools.angel.col_carry",
  "firm_tools.angel.rename_button",
  "firm_tools.angel.carry_button",
  "firm_tools.angel.remove_button",
  "firm_tools.angel.save_button",
  "firm_tools.angel.cancel_button",
  "firm_tools.angel.add",
  "firm_tools.angel.field_name",
  "firm_tools.angel.field_region",
  "firm_tools.angel.field_carry",
  "firm_tools.angel.add_button",
  "firm_tools.angel.added",
  "firm_tools.angel.read_only",
  "firm_tools.angel.file",
  "firm_tools.angel.field_founder",
  "firm_tools.angel.select_placeholder",
  "firm_tools.angel.file_button",
  "firm_tools.angel.filed",
  "firm_tools.angel.founders_empty",
  "firm_tools.angel.option_status",
  "firm_tools.angel.option_filed",
  "firm_tools.angel.report",
  "firm_tools.angel.col_filed",
  "firm_tools.angel.col_active",
  "firm_tools.angel.report_empty",
  "firm_tools.angel.carry_note",
  "firm_tools.angel.renamed",
  "firm_tools.angel.carry_saved",
  "remove.chapter.in_use",
] as const;
const ACCT_TEXT = [
  "firm_tools.acct.for",
  "firm_tools.acct.for_button",
  "firm_tools.acct.for_done",
  "firm_tools.acct.read_only",
  "firm_tools.acct.rebill",
  "firm_tools.acct.field_description",
  "firm_tools.acct.field_amount",
  "firm_tools.acct.field_currency",
  "firm_tools.acct.rebill_button",
  "firm_tools.acct.rebill_done",
  "firm_tools.acct.rebill_empty",
  "firm_tools.acct.pending",
  "firm_tools.acct.custody",
  "firm_tools.acct.field_doc_ref",
  "firm_tools.acct.col_reference",
  "firm_tools.acct.custody_button",
  "firm_tools.acct.custody_done",
  "firm_tools.acct.custody_empty",
  "firm_tools.acct.fund_admin",
  "firm_tools.acct.figure_engagements",
  "firm_tools.acct.figure_active",
  "firm_tools.acct.figure_custody",
  "firm_tools.acct.figure_rebills",
] as const;
const LAW_TEXT = [
  "firm_tools.law.matters",
  "firm_tools.law.field_title",
  "firm_tools.law.matter_button",
  "firm_tools.law.matter_done",
  "firm_tools.law.matters_empty",
  "firm_tools.law.cor",
  "firm_tools.law.cor_button",
  "firm_tools.law.cor_done",
  "firm_tools.law.conflicts",
  "firm_tools.law.field_conflict_code",
  "firm_tools.law.col_code",
  "firm_tools.law.field_counterparty",
  "firm_tools.law.conflict_button",
  "firm_tools.law.conflict_done",
  "firm_tools.law.resolve_button",
  "firm_tools.law.resolve_done",
  "firm_tools.law.conflicts_empty",
] as const;
type CommonSuffix = (typeof COMMON_TEXT)[number];
type CommonText = {
  title(s: CommonSuffix, vars?: Record<string, string | number>): string;
  body(s: CommonSuffix, vars?: Record<string, string | number>): string;
};

/* ---------------------------------------------------------------- error copy */

/**
 * A reply that says a record could not be looked up before anything was written. Nothing was changed, and
 * the reply holds a code and no sentence, so the page says its own not-saved line.
 */
const NOT_LOOKED_UP_LINE: Record<string, CommonSuffix> = {
  LOOKUP_UNAVAILABLE: "firm_tools.not_saved",
};

/** The line for a 503 that says the record could not be looked up, or nothing for any other reply. */
function notLookedUpLine(err: unknown): CommonSuffix | null {
  if (!(err instanceof ApiError) || err.status !== 503 || err.code === null) return null;
  return Object.prototype.hasOwnProperty.call(NOT_LOOKED_UP_LINE, err.code) ? NOT_LOOKED_UP_LINE[err.code] : null;
}

/**
 * Server error code → the text line that says it to a partner. Every code below was read in the store or route
 * that throws it; none is invented. A code with no line falls through to the server's own message, which is
 * always shown rather than swallowed.
 */
const ERROR_LINE: Record<string, CommonSuffix> = {
  ...NOT_LOOKED_UP_LINE,
  CHAPTER_SCOPING_REQUIRED: "firm_tools.error.chapters_off",
  PAYS_ON_BEHALF_REQUIRED: "firm_tools.error.expenses_off",
  DOCUMENT_CUSTODY_REQUIRED: "firm_tools.error.documents_off",
  FUND_ADMIN_REQUIRED: "firm_tools.error.fund_admin_off",
  INVESTOR_SPINE_FORBIDDEN: "firm_tools.error.introduces_investors_on",
  CAPABILITY_UNCLASSIFIED: "firm_tools.no_tools_unset",
  COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED: "firm_tools.error.company_not_yours",
  COMPANY_ID_REQUIRED: "firm_tools.error.company_required",
  CHAPTER_NAME_REQUIRED: "firm_tools.error.chapter_name_required",
  CHAPTER_ID_REQUIRED: "firm_tools.error.chapter_required",
  CHAPTER_NOT_FOUND: "firm_tools.error.chapter_gone",
  ENGAGEMENT_NOT_FOUND: "firm_tools.error.founder_gone",
  DESCRIPTION_REQUIRED: "firm_tools.error.description_required",
  DOC_REF_REQUIRED: "firm_tools.error.doc_ref_required",
  MATTER_TITLE_REQUIRED: "firm_tools.error.matter_title_required",
  CONFLICT_CODE_REQUIRED: "firm_tools.error.conflict_code_required",
  CONFLICT_NOT_FOUND: "firm_tools.error.conflict_gone",
  STRICT_PERSIST_FAILED: "firm_tools.error.not_recorded",
  WRITE_NOT_DURABLE: "firm_tools.not_saved",
};

function personaErrorMessage(err: unknown, t: CommonText): string {
  const code = err instanceof ApiError ? err.code : null;
  const line = code ? ERROR_LINE[code] : undefined;
  if (line) return t.body(line);
  const msg = (err as Error)?.message;
  return msg && msg.trim() ? msg : t.body("firm_tools.request_failed");
}

/**
 * The rendered failure state for a list. RULE 3: a refusal is copy, never an
 * empty state and never a zero. `testId` is distinct per list so a harness can
 * pin that THIS list refused, not merely that some error text exists on the
 * page.
 */
function PersonaLoadError({ err, testId }: { err: unknown; testId: string }) {
  const t = usePartnerText(COMMON_TEXT, true);
  const code = err instanceof ApiError ? err.code : null;
  return (
    <div
      className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
      data-testid={testId}
    >
      <div className="font-medium">{t.title("firm_tools.load_failed")}</div>
      <div className="mt-1" data-testid={`${testId}-message`}>{personaErrorMessage(err, t)}</div>
      {code && (
        <div className="mt-1 text-xs text-rose-700" data-testid={`${testId}-code`}>
          {t.body("firm_tools.load_failed")} {code}
        </div>
      )}
    </div>
  );
}

/** The rendered refusal for a CONTROL whose capability gate the profile fails.
 *  Shown INSTEAD of the control, so the partner never presses a button that is
 *  guaranteed to 403. Its sentence is the one the server's refusal of the same
 *  switch maps to, so a switched-off tool reads the same before and after a try. */
function GateNotice({ action, capability, testId }: { action: MfcrmPersonaAction; capability: MfcrmCapability | null; testId: string }) {
  const t = usePartnerText(COMMON_TEXT, true);
  const state = personaActionState(action, capability);
  if (state.allowed) return null;
  return (
    <div
      className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
      data-testid={testId}
    >
      <div className="font-medium">{t.title("firm_tools.gate")}</div>
      <div className="mt-1" data-testid={`${testId}-reason`}>
        {t.body(state.blockedBy ? (ERROR_LINE[state.blockedBy.serverCode] ?? "firm_tools.request_failed") : "firm_tools.no_tools_unset")}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- primitives */

function SectionCard({ title, description, testId, children }: { title: string; description?: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-lg border border-[var(--cv-color-border)] bg-white p-4" data-testid={testId}>
      <h3 className="text-sm font-semibold text-[var(--cv-color-text)]">{title}</h3>
      {description && <p className="mt-0.5 text-xs text-[var(--cv-color-text-muted)]">{description}</p>}
      <div className="mt-3 overflow-x-auto">{children}</div>
    </section>
  );
}

/** Chapter carry, basis points → percent. `carry_bps` is an integer count of
 *  hundredths of a percent, so 2000 bps is 20%. This is a UNIT conversion with
 *  a known source unit, not a magnitude guess. */
/** A typed percent string to BASIS POINTS, or `null` when nothing usable was
 *  typed. NULL is the honest answer for a blank box: rounding "" to 0 is how the
 *  fabricated zero got into the database in the first place. Rounding a typed
 *  RATE to the nearest basis point is not the forbidden "round a per-party
 *  share" - no amount is being apportioned - and it is what makes a typed 12.5%
 *  land on 1250 rather than 1249. */
function carryPctToBpsOrNull(pct: string): number | null {
  if (typeof pct !== "string" || pct.trim() === "") return null;
  const n = Number(pct);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function carryBpsToPercentText(bps: unknown): string {
  const n = typeof bps === "number" ? bps : Number(bps);
  if (!Number.isFinite(n)) return "—";
  return formatPercentValue(n / 100);
}

/**
 * WAVE B - ITEM 2b, SUPERSEDED BY WAVE 340 - ITEM 2. KEPT AS THE HISTORY.
 *
 * The owner's point was: "a chapter does not necessarily have a 'carry' unless
 * it is a fund." The column behind these two cells was `carry_bps INTEGER NOT
 * NULL DEFAULT 0`, and BOTH writers coerced a missing value to 0, so a chapter
 * with NO carry arrangement and a chapter where exactly 0% was agreed were
 * stored IDENTICALLY. Wave B could not tell them apart, so it rendered EVERY
 * stored zero as "No carry rate confirmed" - which was honest about the
 * ambiguity but ALSO HID A REAL, DELIBERATELY AGREED 0%.
 *
 * WAVE 340 - ITEM 2 removes the ambiguity at the source instead of describing
 * it. The owner ruled on 2026-09-06 that the default must be NULL, not zero.
 * Migration 0233 adds `carry_bps_recorded`, nullable and with NO default, and
 * both writers now store NULL when nobody supplied a rate. So:
 *
 *   recorded = 20%   ->  "20.00%"    (unchanged)
 *   recorded = 0%    ->  "0.00%"     (NEW: a real agreed zero is now SHOWN)
 *   nothing recorded ->  "Not set"   (the owner's words)
 *
 * The combining rule lives in shared/angelChapterCarry.ts, ONCE, because the
 * server's carry report needs the same rule and a rule stated twice drifts.
 * A row written before migration 0233 whose `carry_bps` is non-zero still shows
 * that rate - NOTHING IS HIDDEN by the change.
 *
 * NO ARITHMETIC IS CHANGED. Every rate that renders is still handed to
 * `carryBpsToPercentText` above, unmodified.
 */
function chapterCarryText(row: AngelChapterCarryFields | null | undefined): string {
  /* An unreadable stored value keeps the em dash it has always had. "Not set" is
     a claim that nobody recorded a rate, and that claim is not available here. */
  if (carryValueIsUnreadable(row)) return carryBpsToPercentText(Number.NaN);
  const bps = recordedCarryBps(row);
  if (bps === null) return ANGEL_CHAPTER_CARRY_NOT_SET_LABEL;
  return carryBpsToPercentText(bps);
}

/** The standing explanation of what a chapter carry rate is and is not. It
 *  states a RULE, so it is true before any data loads, while data is loading,
 *  when the load fails, and when there are no chapters at all. */
function ChapterCarryMeaningNote({ testId }: { testId: string }) {
  const a = usePartnerText(ANGEL_TEXT, true);
  return (
    <p className="mt-3 text-xs text-[var(--cv-color-text-muted)]" data-testid={testId}>{a.body("firm_tools.angel.carry_note")}</p>
  );
}

/* =========================================================== ANGEL persona */

/* WAVE 340 - ITEM 2: `carry_bps_recorded` / `carryBpsRecorded` are the honest
   fields (NULL = no rate recorded). The legacy `carry_bps` / `carryBps` are kept
   because pre-migration rows still hold their rate there and it must keep
   showing. */
interface ChapterRow { id: string; name: string; region: string | null; carry_bps: number; carry_bps_recorded: number | null; status: string }
interface CarryReportRow { chapterId: string; name: string; region: string | null; carryBps: number; carryBpsRecorded: number | null; engagementCount: number; activeCount: number }
/** One managed founder of the firm, as the founder pick-list reads it. */
interface FounderOption { id: string; companyId: string; companyName: string | null; status: string; chapterId: string | null }

function AngelPersona({ persona, capability, canWrite, canRemove }: { persona: MfcrmPersonaDef; capability: MfcrmCapability | null; canWrite: boolean; canRemove: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const t = usePartnerText(COMMON_TEXT, true);
  const a = usePartnerText(ANGEL_TEXT, true);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [carryPct, setCarryPct] = useState("");
  const [engagementId, setEngagementId] = useState("");
  const [assignChapterId, setAssignChapterId] = useState("");

  const act = (id: string) => persona.actions.find((a) => a.id === id)!;

  const chaptersQ = useQuery<{ chapters: ChapterRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/angel/chapters"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/angel/chapters")).json(),
  });
  const reportQ = useQuery<{ report: CarryReportRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/angel/carry-report"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/angel/carry-report")).json(),
  });

  /* The firm's managed founders, for the founder pick-list. The key is the one the Managed Founders page uses
     for the same request, so the two pages share one cached list. It is read only when the person may file. */
  const fileAllowed = canWrite && personaActionState(act("angel-engagement-chapter"), capability).allowed;
  const foundersQ = useQuery<{ engagements: FounderOption[] }>({
    queryKey: ["/api/partner/me/mfcrm/engagements"],
    enabled: fileAllowed,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/engagements")).json(),
  });
  const founders = foundersQ.data?.engagements ?? [];

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/angel/chapters"] });
    qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/angel/carry-report"] });
    qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/engagements"] });
  };

  const createM = useMutation({
    mutationFn: async () => {
      /* Percent input → basis points. Rounding a user-typed RATE to the nearest
       * basis point is not the forbidden "round a per-party share" — no amount
       * is being apportioned here; the server itself truncates to an integer
       * (`Math.trunc`, mfcrmAngelStore.ts:63), so rounding first is what makes
       * a typed 12.5% land on 1250 rather than 1249. */
      /* WAVE 340 - ITEM 2: a blank (or unusable) Carry box sends NULL, not 0. It
         used to send 0 - `Number("")` is 0 and `Number.isFinite(0)` is true - so
         leaving the box alone stored a claim that 0% carry had been agreed. */
      const carryBps = carryPctToBpsOrNull(carryPct);
      return (await apiRequest("POST", "/api/partner/me/mfcrm/angel/chapters", {
        name, region: region.trim() ? region.trim() : null, carryBps,
      })).json();
    },
    onSuccess: () => { setName(""); setRegion(""); setCarryPct(""); invalidate(); toast({ title: a.body("firm_tools.angel.added") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const carryM = useMutation({
    mutationFn: async (v: { chapterId: string; pct: string }) => {
      /* WAVE 340 - ITEM 2: saving an empty box CLEARS the rate back to "Not set"
         instead of recording 0%. */
      const carryBps = carryPctToBpsOrNull(v.pct);
      return (await apiRequest("PATCH", `/api/partner/me/mfcrm/angel/chapters/${encodeURIComponent(v.chapterId)}/carry`, { carryBps })).json();
    },
    onSuccess: () => { invalidate(); toast({ title: a.body("firm_tools.angel.carry_saved") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  /* The filing takes the chapter's name so the toast can say it. A refusal also refreshes the lists, so a
     chapter or a founder that has gone leaves the pick-lists. */
  const assignM = useMutation({
    mutationFn: async (_chapterName: string) =>
      (await apiRequest("POST", `/api/partner/me/mfcrm/angel/engagements/${encodeURIComponent(engagementId)}/chapter`, { chapterId: assignChapterId })).json(),
    onSuccess: (_reply, chapterName) => { setEngagementId(""); setAssignChapterId(""); invalidate(); toast({ title: a.body("firm_tools.angel.filed", { chapter: chapterName }) }); },
    onError: (e) => { invalidate(); toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }); },
  });

  /* The rename always sends the region, so clearing the box clears the region. A refused rename refreshes the
     list, so a chapter removed in another window leaves the page. */
  const renameM = useMutation({
    mutationFn: async (v: { chapterId: string; name: string; region: string }) =>
      (await apiRequest("PATCH", `/api/partner/me/mfcrm/angel/chapters/${encodeURIComponent(v.chapterId)}`, {
        name: v.name, region: v.region.trim() ? v.region.trim() : null,
      })).json(),
    onSuccess: () => { invalidate(); toast({ title: a.body("firm_tools.angel.renamed") }); },
    onError: (e) => { invalidate(); toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }); },
  });

  /* The removal goes through the page's own mutation, so the app's sign-in redirect still runs. It has no
     toast of its own: the confirmation window reports every outcome. */
  const [removeTarget, setRemoveTarget] = useState<ChapterRow | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const removeCopy = useRemoveRecordCopy("chapter", "partner");
  const removeM = useMutation({
    mutationFn: async (chapterId: string): Promise<{ chapter?: { id?: unknown; status?: unknown } | null } | null> =>
      (await apiRequest("DELETE", `/api/partner/me/mfcrm/angel/chapters/${encodeURIComponent(chapterId)}`)).json(),
  });

  const chapters = chaptersQ.data?.chapters ?? [];

  /* The words of one option of the founder pick-list. A company with no name shows its short reference form,
     never the stored value. A founder whose engagement is not active shows its state in brackets; a founder
     already filed shows where. */
  const founderLabel = (e: FounderOption): string => {
    const company = e.companyName?.trim() || partyReferenceLabel(e.companyId);
    const named = String(e.status).toUpperCase() === "ACTIVE"
      ? company
      : a.body("firm_tools.angel.option_status", { company, status: managedFounderStatusLabel(e.status) });
    const filedUnder = e.chapterId ? chapters.find((c) => c.id === e.chapterId)?.name : undefined;
    return filedUnder ? a.body("firm_tools.angel.option_filed", { company: named, chapter: filedUnder }) : named;
  };

  return (
    <div data-testid="mfcrm-persona-angel">
      <SectionCard title={a.title("firm_tools.angel.chapters")} description={a.body("firm_tools.angel.chapters")} testId="mfcrm-angel-chapters">
        {chaptersQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-chapters-loading">{t.title("firm_tools.loading")}</div>}
        {chaptersQ.isError && <PersonaLoadError err={chaptersQ.error} testId="mfcrm-angel-chapters-error" />}
        {!chaptersQ.isLoading && !chaptersQ.isError && chapters.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-chapters-empty">
            {a.body("firm_tools.angel.chapters_empty")}
          </div>
        )}
        {!chaptersQ.isError && chapters.length > 0 && (
          <table className="w-full text-sm" data-testid="mfcrm-angel-chapters-table">
            <thead>
              <tr className="text-left text-xs text-[var(--cv-color-text-muted)]">
                <th className="py-1">{a.body("firm_tools.angel.col_chapter")}</th><th className="py-1">{a.body("firm_tools.angel.col_region")}</th><th className="py-1">{a.body("firm_tools.angel.col_carry")}</th><th className="py-1">{t.body("firm_tools.col_status")}</th><th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {chapters.map((c) => (
                <tr key={c.id} className="border-t border-[var(--cv-color-border)]" data-testid={`mfcrm-angel-chapter-${c.id}`}>
                  <td className="py-1.5">{c.name}</td>
                  <td className="py-1.5">{c.region ?? "—"}</td>
                  <td className="py-1.5" data-testid={`mfcrm-angel-chapter-carry-${c.id}`}>{chapterCarryText(c)}</td>
                  <td className="py-1.5">{humanizeMachineKey(c.status)}</td>
                  <td className="py-1.5 text-right">
                    {canWrite && personaActionState(act("angel-chapter-carry"), capability).allowed && (
                      <span className="inline-flex flex-wrap items-center justify-end gap-1">
                        <ChapterRenameEditor
                          chapterId={c.id}
                          currentName={c.name}
                          currentRegion={c.region}
                          pending={renameM.isPending}
                          onSave={(name, region) => renameM.mutateAsync({ chapterId: c.id, name, region })}
                        />
                        <ChapterCarryEditor
                          chapterId={c.id}
                          currentBps={c.carry_bps}
                          pending={carryM.isPending}
                          onSave={(pct) => carryM.mutate({ chapterId: c.id, pct })}
                        />
                        {canRemove && (
                          <Button variant="outline" size="sm" className="ml-2 border-rose-200 text-rose-700 hover:bg-rose-50" data-testid={`mfcrm-angel-remove-${c.id}`} onClick={() => { setRemoveTarget(c); setRemoveOpen(true); }}>
                            {a.body("firm_tools.angel.remove_button")}
                          </Button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* WAVE B · ITEM 2b — appended LAST inside the card, as a static sibling.
            Nothing above it moved. */}
        <ChapterCarryMeaningNote testId="mfcrm-angel-chapters-carry-meaning" />
      </SectionCard>

      <SectionCard title={a.title("firm_tools.angel.add")} description={a.body("firm_tools.angel.add")} testId="mfcrm-angel-create">
        <GateNotice action={act("angel-chapter-create")} capability={capability} testId="mfcrm-angel-create-gate" />
        {!canWrite && (
          <div className="rounded-md border border-[var(--cv-color-border)] bg-[var(--cv-color-surface-muted)] p-3 text-sm" data-testid="mfcrm-angel-create-role">
            {a.body("firm_tools.angel.read_only")}
          </div>
        )}
        {canWrite && personaActionState(act("angel-chapter-create"), capability).allowed && (
          <div className="grid gap-2 sm:grid-cols-4">
            <div><Label htmlFor="mfcrm-ch-name">{a.title("firm_tools.angel.field_name")}</Label><Input id="mfcrm-ch-name" data-testid="mfcrm-angel-create-name" value={name} onChange={(e) => setName(e.target.value)} /><span className="mt-1 block text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-create-name-hint">{a.body("firm_tools.angel.field_name")}</span></div>
            <div><Label htmlFor="mfcrm-ch-region">{a.title("firm_tools.angel.field_region")}</Label><Input id="mfcrm-ch-region" data-testid="mfcrm-angel-create-region" value={region} onChange={(e) => setRegion(e.target.value)} /><span className="mt-1 block text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-create-region-hint">{a.body("firm_tools.angel.field_region")}</span></div>
            <div><Label htmlFor="mfcrm-ch-carry">{a.title("firm_tools.angel.field_carry")}</Label><Input id="mfcrm-ch-carry" data-testid="mfcrm-angel-create-carry" inputMode="decimal" value={carryPct} onChange={(e) => setCarryPct(e.target.value)} /><span className="mt-1 block text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-create-carry-hint">{a.body("firm_tools.angel.field_carry")}</span></div>
            <div className="flex items-end">
              <Button data-testid="mfcrm-angel-create-submit" disabled={createM.isPending || !name.trim()} onClick={() => createM.mutate()}>
                {createM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.angel.add_button")}
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.angel.file")} description={a.body("firm_tools.angel.file")} testId="mfcrm-angel-assign">
        <GateNotice action={act("angel-engagement-chapter")} capability={capability} testId="mfcrm-angel-assign-gate" />
        {fileAllowed && foundersQ.isError && <PersonaLoadError err={foundersQ.error} testId="mfcrm-angel-assign-founders-error" />}
        {fileAllowed && !foundersQ.isLoading && !foundersQ.isError && founders.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-assign-founders-empty">{a.body("firm_tools.angel.founders_empty")}</div>
        )}
        {fileAllowed && !foundersQ.isError && (foundersQ.isLoading || founders.length > 0) && (
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <Label htmlFor="mfcrm-as-eng">{a.body("firm_tools.angel.field_founder")}</Label>
              <select
                id="mfcrm-as-eng"
                data-testid="mfcrm-angel-assign-engagement"
                className="h-10 w-full rounded-md border border-[var(--cv-color-border)] bg-white px-2 text-sm"
                value={engagementId}
                disabled={foundersQ.isLoading}
                onChange={(e) => setEngagementId(e.target.value)}
              >
                <option value="">{foundersQ.isLoading ? t.title("firm_tools.loading") : a.body("firm_tools.angel.select_placeholder")}</option>
                {founders.map((e) => <option key={e.id} value={e.id}>{founderLabel(e)}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="mfcrm-as-ch">{a.body("firm_tools.angel.col_chapter")}</Label>
              <select
                id="mfcrm-as-ch"
                data-testid="mfcrm-angel-assign-chapter"
                className="h-10 w-full rounded-md border border-[var(--cv-color-border)] bg-white px-2 text-sm"
                value={assignChapterId}
                onChange={(e) => setAssignChapterId(e.target.value)}
              >
                <option value="">{a.body("firm_tools.angel.select_placeholder")}</option>
                {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="flex items-end">
              <Button data-testid="mfcrm-angel-assign-submit" disabled={assignM.isPending || !engagementId.trim() || !assignChapterId} onClick={() => assignM.mutate(chapters.find((c) => c.id === assignChapterId)?.name ?? "")}>
                {assignM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.angel.file_button")}
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.angel.report")} description={a.body("firm_tools.angel.report")} testId="mfcrm-angel-report">
        {reportQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-report-loading">{t.title("firm_tools.loading")}</div>}
        {reportQ.isError && <PersonaLoadError err={reportQ.error} testId="mfcrm-angel-report-error" />}
        {!reportQ.isLoading && !reportQ.isError && (reportQ.data?.report ?? []).length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-angel-report-empty">{a.body("firm_tools.angel.report_empty")}</div>
        )}
        {!reportQ.isError && (reportQ.data?.report ?? []).length > 0 && (
          <table className="w-full text-sm" data-testid="mfcrm-angel-report-table">
            <thead><tr className="text-left text-xs text-[var(--cv-color-text-muted)]"><th className="py-1">{a.body("firm_tools.angel.col_chapter")}</th><th className="py-1">{a.body("firm_tools.angel.col_carry")}</th><th className="py-1">{a.body("firm_tools.angel.col_filed")}</th><th className="py-1">{a.body("firm_tools.angel.col_active")}</th></tr></thead>
            <tbody>
              {(reportQ.data?.report ?? []).map((r) => (
                <tr key={r.chapterId} className="border-t border-[var(--cv-color-border)]" data-testid={`mfcrm-angel-report-${r.chapterId}`}>
                  <td className="py-1.5">{r.name}</td>
                  <td className="py-1.5" data-testid={`mfcrm-angel-report-carry-${r.chapterId}`}>{chapterCarryText(r)}</td>
                  <td className="py-1.5">{r.engagementCount}</td>
                  <td className="py-1.5">{r.activeCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ChapterCarryMeaningNote testId="mfcrm-angel-report-carry-meaning" />
      </SectionCard>

      <RemoveRecordDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        copy={{ ...removeCopy, which: removeTarget === null ? null : removeTarget.name }}
        onConfirm={async () => {
          const target = removeTarget;
          if (target === null) throw new RemoveRefusal(removeCopy.refusedBody);
          try {
            return await removeM.mutateAsync(target.id);
          } catch (e) {
            if (e instanceof ApiError && e.status === 409 && e.code === "CHAPTER_IN_USE") {
              const count = Number((e.payload as { inUseCount?: unknown } | null)?.inUseCount);
              if (Number.isInteger(count) && count > 0) throw new RemoveRefusal(a.body("remove.chapter.in_use", { count }));
            }
            if (e instanceof ApiError && e.status === 403 && e.code === "CHAPTER_SCOPING_REQUIRED") {
              throw new RemoveRefusal(t.body("firm_tools.error.chapters_off"));
            }
            // The chapter could not be looked up, so nothing was removed: the page's own not-saved line.
            const notLookedUp = notLookedUpLine(e);
            if (notLookedUp !== null) throw new RemoveRefusal(t.body(notLookedUp));
            throw e;
          }
        }}
        confirmReply={(reply) => {
          const c = reply?.chapter;
          if (removeTarget === null || c == null || c.id !== removeTarget.id) return null;
          return c.status === "removed" ? { ok: true } : null;
        }}
        onSettled={() => invalidate()}
        testid="mfcrm-angel-remove"
      />
    </div>
  );
}

function ChapterRenameEditor({ chapterId, currentName, currentRegion, pending, onSave }: {
  chapterId: string; currentName: string; currentRegion: string | null; pending: boolean;
  onSave: (name: string, region: string) => Promise<unknown>;
}) {
  const a = usePartnerText(ANGEL_TEXT, true);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(currentName);
  const [region, setRegion] = useState(currentRegion ?? "");
  if (!open) {
    return (
      <Button variant="outline" size="sm" data-testid={`mfcrm-angel-rename-${chapterId}`}
        onClick={() => { setName(currentName); setRegion(currentRegion ?? ""); setOpen(true); }}>
        {a.body("firm_tools.angel.rename_button")}
      </Button>
    );
  }
  /* The boxes close only when the rename was saved, or on Cancel. A refused rename leaves them open with the
     typed words; the mutation has already shown the toast, so the second handler does nothing. */
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1">
      <Input className="h-8 w-40" aria-label={a.title("firm_tools.angel.field_name")} data-testid={`mfcrm-angel-rename-name-${chapterId}`} value={name} onChange={(e) => setName(e.target.value)} />
      <Input className="h-8 w-32" aria-label={a.title("firm_tools.angel.field_region")} data-testid={`mfcrm-angel-rename-region-${chapterId}`} value={region} onChange={(e) => setRegion(e.target.value)} />
      <Button size="sm" disabled={pending || !name.trim()} data-testid={`mfcrm-angel-rename-save-${chapterId}`} onClick={() => { onSave(name, region).then(() => setOpen(false), () => {}); }}>{a.body("firm_tools.angel.save_button")}</Button>
      <Button size="sm" variant="outline" data-testid={`mfcrm-angel-rename-cancel-${chapterId}`} onClick={() => setOpen(false)}>{a.body("firm_tools.angel.cancel_button")}</Button>
    </span>
  );
}

function ChapterCarryEditor({ chapterId, currentBps, pending, onSave }: { chapterId: string; currentBps: number; pending: boolean; onSave: (pct: string) => void }) {
  const a = usePartnerText(ANGEL_TEXT, true);
  const [open, setOpen] = useState(false);
  /* Seed from basis points, not from the formatted string, so re-saving an
   * unedited field is a no-op instead of a silent rounding drift. */
  /* WAVE B · ITEM 2b — a stored zero is NOT a measured rate, so the box opens
   * EMPTY rather than pre-filled with "0". Saving it blank still sends 0, which
   * is byte-identical to what pre-filling "0" and saving sent, so the "re-saving
   * an unedited field is a no-op" property above is preserved exactly. */
  const [pct, setPct] = useState(Number(currentBps) === 0 ? "" : String((Number(currentBps) || 0) / 100));
  if (!open) {
    return <Button variant="outline" size="sm" data-testid={`mfcrm-angel-carry-edit-${chapterId}`} onClick={() => setOpen(true)}>{a.body("firm_tools.angel.carry_button")}</Button>;
  }
  return (
    <span className="inline-flex items-center gap-1">
      <Input className="h-8 w-20" inputMode="decimal" placeholder="—" data-testid={`mfcrm-angel-carry-input-${chapterId}`} value={pct} onChange={(e) => setPct(e.target.value)} />
      <Button size="sm" disabled={pending} data-testid={`mfcrm-angel-carry-save-${chapterId}`} onClick={() => { onSave(pct); setOpen(false); }}>{a.body("firm_tools.angel.save_button")}</Button>
    </span>
  );
}

/* ====================================================== ACCOUNTING persona */

interface RebillRow { id: string; company_id: string; description: string; amount_minor: number; currency: string; status: string; incurred_at: string | null }
interface CustodyRow { id: string; company_id: string; doc_ref: string; doc_type: string | null; status: string; created_at: string }

function AcctPersona({ persona, capability, canWrite }: { persona: MfcrmPersonaDef; capability: MfcrmCapability | null; canWrite: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const t = usePartnerText(COMMON_TEXT, true);
  const a = usePartnerText(ACCT_TEXT, true);
  const act = (id: string) => persona.actions.find((a) => a.id === id)!;

  const [forCompany, setForCompany] = useState("");
  const [rbCompany, setRbCompany] = useState("");
  const [rbDesc, setRbDesc] = useState("");
  const [rbAmount, setRbAmount] = useState("");
  const [rbCurrency, setRbCurrency] = useState("USD");
  const [cuCompany, setCuCompany] = useState("");
  const [cuDocRef, setCuDocRef] = useState("");
  const [cuDocType, setCuDocType] = useState("");

  const rebillsQ = useQuery<{ rebills: RebillRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/acct/rebill"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/acct/rebill")).json(),
  });
  const custodyQ = useQuery<{ custody: CustodyRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/acct/custody"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/acct/custody")).json(),
  });
  const fundAdminAllowed = personaActionState(act("acct-fund-admin-report"), capability).allowed;
  /* WAVE 23 · ITEM 3: `pendingAmountMinor` is now `number | null` — null when
   * the pending rebills span more than one currency. `pendingByCurrency` is
   * the authoritative shape. This component still does not render the scalar
   * (see the note at the bottom of the fund-admin card). */
  const reportQ = useQuery<{ engagements: number; activeEngagements: number; custodyDocs: number; rebills: { total: number; pendingAmountMinor: number | null; pendingByCurrency: Array<{ currency: string; minor: number }> } }>({
    queryKey: ["/api/partner/me/mfcrm/acct/fund-admin-report"],
    /* Only fetched when the profile actually grants fundAdmin. This is a UX
     * choice, not the security boundary — the server asserts the same
     * capability (mfcrmAcctStore.ts:151) and 403s regardless. */
    enabled: fundAdminAllowed,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/acct/fund-admin-report")).json(),
  });

  /**
   * Pending rebill totals, GROUPED BY CURRENCY. Summing 5000 JPY and 5000 USD
   * into "10000" is meaningless, so nothing is added across currency codes.
   * Each subtotal renders through `formatMinorOrUnavailable`, which applies that
   * currency's ISO exponent for a known amount — JPY (0) prints ¥5,000, USD (2)
   * prints $50.00 for the SAME integer, which is exactly the case a hardcoded
   * `/100` gets wrong — and refuses to print anything for an unknown one.
   */
  /* ══════════════════════════════════════════════════════════════════════════════
     WAVE 284 · R231 — THE PER-CURRENCY SUBTOTAL NO LONGER COUNTS AN UNKNOWN
     AMOUNT AS ZERO.
     ══════════════════════════════════════════════════════════════════════════════
     WHAT WAS HERE: `(acc.get(code) ?? 0) + (Number(r.amount_minor) || 0)`.

     Wave 147 already fixed the PER-ROW cell below: a pending expense with no
     amount on record prints "Not on record" there. This subtotal, three lines
     up the same card, added the same row in as a ZERO. So the table said the
     amount was not on record and the total underneath it confidently stated a
     figure that had silently left that expense out — and when the unknown row
     was the ONLY pending one in its currency, the total read as a real,
     formatted zero. A partner reading it would conclude nothing was owed.

     NOW: a currency's subtotal is a number only when EVERY pending row in that
     currency has an amount we actually hold. Otherwise `minor` is `null`, the
     span renders the platform's one wording for unknown money — the same words
     as the row cell — and the note appended below the list says how many rows
     caused it. Nothing is summed partially and presented as a total.

     THIS MUST NOT EAT A REAL ZERO, AND DOES NOT. `isUnknownNumber(0)` is
     `false`, so a genuinely zero-cost expense is a known amount and still
     totals and formats as one. A row stored as the string "5000" is likewise
     still known: the integer test runs on the coerced value, so widening the
     column type later cannot turn working rows into refusals. What is treated
     as unknown is absent/empty/NaN, and a value that is not a whole count of
     minor units — which cannot be added without silently adjusting it. */
  const pendingByCurrency = useMemo(() => {
    const rows = rebillsQ.data?.rebills ?? [];
    const acc = new Map<string, { minor: number; known: number; unknown: number }>();
    for (const r of rows) {
      if (r.status !== "pending") continue;
      const code = (r.currency || "USD").toUpperCase();
      const cell = acc.get(code) ?? { minor: 0, known: 0, unknown: 0 };
      const n = Number(r.amount_minor);
      if (isUnknownNumber(r.amount_minor) || !Number.isSafeInteger(n)) {
        cell.unknown += 1;
      } else {
        cell.minor += n;
        cell.known += 1;
      }
      acc.set(code, cell);
    }
    /* Array.from, never [...iterator] — TS2802 under this tsconfig (rule 9). */
    return Array.from(acc.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([code, c]) => ({
        code,
        /* `null` — not 0 — whenever any row in this currency is unknown. */
        minor: c.unknown > 0 ? null : c.minor,
        knownRows: c.known,
        unknownRows: c.unknown,
      }));
  }, [rebillsQ.data]);

  const forM = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/partner/me/mfcrm/acct/firm-of-record", { companyId: forCompany.trim() })).json(),
    onSuccess: () => { setForCompany(""); toast({ title: a.body("firm_tools.acct.for_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const rebillM = useMutation({
    mutationFn: async () => {
      /* Major → integer minor units for the SELECTED currency's exponent. A
       * hardcoded ×100 would bill a JPY expense a hundred times over. */
      const amountMinor = majorToMinor(rbAmount, rbCurrency);
      return (await apiRequest("POST", "/api/partner/me/mfcrm/acct/rebill", {
        companyId: rbCompany.trim(), description: rbDesc, amountMinor, currency: rbCurrency.toUpperCase(),
      })).json();
    },
    onSuccess: () => { setRbDesc(""); setRbAmount(""); qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/acct/rebill"] }); qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/acct/fund-admin-report"] }); toast({ title: a.body("firm_tools.acct.rebill_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const custodyM = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/partner/me/mfcrm/acct/custody", {
      companyId: cuCompany.trim(), docRef: cuDocRef, docType: cuDocType.trim() ? cuDocType.trim() : null,
    })).json(),
    onSuccess: () => { setCuDocRef(""); setCuDocType(""); qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/acct/custody"] }); toast({ title: a.body("firm_tools.acct.custody_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const rebills = rebillsQ.data?.rebills ?? [];
  const custody = custodyQ.data?.custody ?? [];

  return (
    <div data-testid="mfcrm-persona-acct">
      <SectionCard title={a.title("firm_tools.acct.for")} description={a.body("firm_tools.acct.for")} testId="mfcrm-acct-for">
        {canWrite ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="sm:col-span-2"><Label htmlFor="mfcrm-for-co">{t.body("firm_tools.company_field")}</Label><Input id="mfcrm-for-co" data-testid="mfcrm-acct-for-company" value={forCompany} onChange={(e) => setForCompany(e.target.value)} /></div>
            <div className="flex items-end">
              <Button data-testid="mfcrm-acct-for-submit" disabled={forM.isPending || !forCompany.trim()} onClick={() => forM.mutate()}>{forM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.acct.for_button")}</Button>
            </div>
          </div>
        ) : (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-for-role">{a.body("firm_tools.acct.read_only")}</div>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.acct.rebill")} description={a.body("firm_tools.acct.rebill")} testId="mfcrm-acct-rebill">
        <GateNotice action={act("acct-rebill-create")} capability={capability} testId="mfcrm-acct-rebill-gate" />
        {canWrite && personaActionState(act("acct-rebill-create"), capability).allowed && (
          <div className="mb-3 grid gap-2 sm:grid-cols-5">
            <div><Label htmlFor="mfcrm-rb-co">{t.body("firm_tools.company_field")}</Label><Input id="mfcrm-rb-co" data-testid="mfcrm-acct-rebill-company" value={rbCompany} onChange={(e) => setRbCompany(e.target.value)} /></div>
            <div className="sm:col-span-2"><Label htmlFor="mfcrm-rb-desc">{a.body("firm_tools.acct.field_description")}</Label><Input id="mfcrm-rb-desc" data-testid="mfcrm-acct-rebill-desc" value={rbDesc} onChange={(e) => setRbDesc(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-rb-amt">{a.body("firm_tools.acct.field_amount")}</Label><Input id="mfcrm-rb-amt" data-testid="mfcrm-acct-rebill-amount" inputMode="decimal" value={rbAmount} onChange={(e) => setRbAmount(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-rb-cur">{a.body("firm_tools.acct.field_currency")}</Label><Input id="mfcrm-rb-cur" data-testid="mfcrm-acct-rebill-currency" value={rbCurrency} onChange={(e) => setRbCurrency(e.target.value)} /></div>
            <div className="flex items-end sm:col-span-5">
              <Button data-testid="mfcrm-acct-rebill-submit" disabled={rebillM.isPending || !rbCompany.trim() || !rbDesc.trim()} onClick={() => rebillM.mutate()}>{rebillM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.acct.rebill_button")}</Button>
            </div>
          </div>
        )}
        {rebillsQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-rebill-loading">{t.title("firm_tools.loading")}</div>}
        {rebillsQ.isError && <PersonaLoadError err={rebillsQ.error} testId="mfcrm-acct-rebill-error" />}
        {!rebillsQ.isLoading && !rebillsQ.isError && rebills.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-rebill-empty">{a.body("firm_tools.acct.rebill_empty")}</div>
        )}
        {!rebillsQ.isError && rebills.length > 0 && (
          <>
            <table className="w-full text-sm" data-testid="mfcrm-acct-rebill-table">
              <thead><tr className="text-left text-xs text-[var(--cv-color-text-muted)]"><th className="py-1">{t.body("firm_tools.col_company")}</th><th className="py-1">{a.body("firm_tools.acct.field_description")}</th><th className="py-1">{a.body("firm_tools.acct.field_amount")}</th><th className="py-1">{t.body("firm_tools.col_status")}</th></tr></thead>
              <tbody>
                {rebills.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--cv-color-border)]" data-testid={`mfcrm-acct-rebill-${r.id}`}>
                    <td className="py-1.5">{partyReferenceLabel(r.company_id)}</td>
                    <td className="py-1.5">{r.description}</td>
                    <td className="py-1.5" data-testid={`mfcrm-acct-rebill-amount-${r.id}`}>{/* WAVE 147 · R111 Q13 — `Number(x) || 0` turned a rebill with no amount on
                        record into a billed $0.00. It also swallowed a stored `"0"`
                        (falsy after Number) into the same branch, so the two were
                        indistinguishable. The helper refuses only genuinely-absent
                        values and still formats a real zero. */}
                    {formatMinorOrUnavailable(r.amount_minor as number | null | undefined, (r.currency || "USD").toUpperCase())}</td>
                    <td className="py-1.5">{humanizeMachineKey(r.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 text-sm" data-testid="mfcrm-acct-rebill-pending-totals">
              <span className="text-xs text-[var(--cv-color-text-muted)]">{a.title("firm_tools.acct.pending")} </span>
              {pendingByCurrency.length === 0
                ? <span data-testid="mfcrm-acct-rebill-pending-none">{a.body("firm_tools.acct.pending")}</span>
                : pendingByCurrency.map(({ code, minor }) => (
                    <span key={code} className="mr-3 font-medium" data-testid={`mfcrm-acct-rebill-pending-${code}`}>{formatMinorOrUnavailable(minor, code)}</span>
                  ))}
              <span className="ml-1 block text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-rebill-pending-unknown-note">{pendingUnknownNote(pendingByCurrency)}</span>
            </div>
          </>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.acct.custody")} description={a.body("firm_tools.acct.custody")} testId="mfcrm-acct-custody">
        <GateNotice action={act("acct-custody-create")} capability={capability} testId="mfcrm-acct-custody-gate" />
        {canWrite && personaActionState(act("acct-custody-create"), capability).allowed && (
          <div className="mb-3 grid gap-2 sm:grid-cols-4">
            <div><Label htmlFor="mfcrm-cu-co">{t.body("firm_tools.company_field")}</Label><Input id="mfcrm-cu-co" data-testid="mfcrm-acct-custody-company" value={cuCompany} onChange={(e) => setCuCompany(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-cu-ref">{a.body("firm_tools.acct.field_doc_ref")}</Label><Input id="mfcrm-cu-ref" data-testid="mfcrm-acct-custody-docref" value={cuDocRef} onChange={(e) => setCuDocRef(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-cu-type">{t.body("firm_tools.field_type")}</Label><Input id="mfcrm-cu-type" data-testid="mfcrm-acct-custody-doctype" value={cuDocType} onChange={(e) => setCuDocType(e.target.value)} /></div>
            <div className="flex items-end"><Button data-testid="mfcrm-acct-custody-submit" disabled={custodyM.isPending || !cuCompany.trim() || !cuDocRef.trim()} onClick={() => custodyM.mutate()}>{custodyM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.acct.custody_button")}</Button></div>
          </div>
        )}
        {custodyQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-custody-loading">{t.title("firm_tools.loading")}</div>}
        {custodyQ.isError && <PersonaLoadError err={custodyQ.error} testId="mfcrm-acct-custody-error" />}
        {!custodyQ.isLoading && !custodyQ.isError && custody.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-custody-empty">{a.body("firm_tools.acct.custody_empty")}</div>
        )}
        {!custodyQ.isError && custody.length > 0 && (
          <table className="w-full text-sm" data-testid="mfcrm-acct-custody-table">
            <thead><tr className="text-left text-xs text-[var(--cv-color-text-muted)]"><th className="py-1">{t.body("firm_tools.col_company")}</th><th className="py-1">{a.body("firm_tools.acct.col_reference")}</th><th className="py-1">{t.body("firm_tools.field_type")}</th><th className="py-1">{t.body("firm_tools.col_status")}</th></tr></thead>
            <tbody>
              {custody.map((c) => (
                <tr key={c.id} className="border-t border-[var(--cv-color-border)]" data-testid={`mfcrm-acct-custody-${c.id}`}>
                  <td className="py-1.5">{partyReferenceLabel(c.company_id)}</td><td className="py-1.5">{partyReferenceLabel(c.doc_ref)}</td><td className="py-1.5">{humanizeMachineKey(c.doc_type, "—")}</td><td className="py-1.5">{humanizeMachineKey(c.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.acct.fund_admin")} description={a.body("firm_tools.acct.fund_admin")} testId="mfcrm-acct-fundadmin">
        <GateNotice action={act("acct-fund-admin-report")} capability={capability} testId="mfcrm-acct-fundadmin-gate" />
        {fundAdminAllowed && reportQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-acct-fundadmin-loading">{t.title("firm_tools.loading")}</div>}
        {fundAdminAllowed && reportQ.isError && <PersonaLoadError err={reportQ.error} testId="mfcrm-acct-fundadmin-error" />}
        {fundAdminAllowed && reportQ.data && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="mfcrm-acct-fundadmin-figures">
            <Figure label={a.body("firm_tools.acct.figure_engagements")} value={String(reportQ.data.engagements)} testId="mfcrm-acct-fa-engagements" />
            <Figure label={a.body("firm_tools.acct.figure_active")} value={String(reportQ.data.activeEngagements)} testId="mfcrm-acct-fa-active" />
            <Figure label={a.body("firm_tools.acct.figure_custody")} value={String(reportQ.data.custodyDocs)} testId="mfcrm-acct-fa-custody" />
            <Figure label={a.body("firm_tools.acct.figure_rebills")} value={String(reportQ.data.rebills.total)} testId="mfcrm-acct-fa-rebills" />
          </div>
        )}
        {/* WAVE 23 · ITEM 3: the report's `pendingAmountMinor` used to be a sum
            ACROSS currencies. It is now per-currency-grouped server-side and is
            `null` whenever the pending rebills are mixed, so it can never again
            carry a meaningless number. It is still not rendered here: the
            per-currency pending subtotals above the rebill table remain the
            correct presentation of the same underlying rows. */}
      </SectionCard>
    </div>
  );
}

function Figure({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="rounded-lg border border-[var(--cv-color-border)] bg-white p-3" data-testid={testId}>
      <div className="text-xs text-[var(--cv-color-text-muted)]">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}

/**
 * WAVE 284 · R231 — THE SENTENCE THAT EXPLAINS A SUBTOTAL WE DO NOT HAVE.
 *
 * Returns the empty string when every pending rebill in every currency has an
 * amount on record — there is then nothing to explain, and the card reads
 * exactly as it did before this wave. Otherwise it names HOW MANY rows and
 * WHICH currencies, so a partner reading "Not on record" where a total used to
 * be can tell why and how much is missing from the picture.
 *
 * It states a count and currency codes only. No row identifier is ever put on
 * screen (w124).
 *
 * Exported so the proof can drive every branch directly as well as through the
 * rendered DOM.
 */
export function pendingUnknownNote(
  entries: Array<{ code: string; minor: number | null; knownRows: number; unknownRows: number }>,
): string {
  const affected = entries.filter((e) => e.unknownRows > 0);
  if (affected.length === 0) return "";
  const rows = affected.reduce((n, e) => n + e.unknownRows, 0);
  const codes = affected.map((e) => e.code);
  const codeList =
    codes.length === 1
      ? codes[0]
      : `${codes.slice(0, -1).join(", ")} and ${codes[codes.length - 1]}`;
  const subject = rows === 1 ? "1 pending expense has" : `${rows} pending expenses have`;
  const object = codes.length === 1 ? `the ${codeList} total is` : `the ${codeList} totals are`;
  return `${subject} no amount on record, so ${object} not shown. Nothing has been assumed or added up in part.`;
}

/**
 * A typed major amount → integer minor units, using the currency's real ISO
 * exponent. `formatMinor` is the read-side counterpart; this is the write side
 * and must agree with it or a round-trip drifts.
 *
 * JPY (exponent 0): "5000" → 5000.   USD (exponent 2): "50.00" → 5000.
 * BHD (exponent 3): "5.000" → 5000.
 *
 * A hardcoded ×100 gets two of those three wrong, which is why the exponent is
 * derived rather than assumed.
 */
export function majorToMinor(input: string, currency: string): number {
  const n = Number(String(input).trim());
  if (!Number.isFinite(n)) return 0;
  const exp = currencyExponentFor(currency);
  /* Round at the currency's own precision. Rounding a single typed AMOUNT is
   * not the forbidden per-party share rounding — nothing is being apportioned
   * between parties here. */
  return Math.round(n * Math.pow(10, exp));
}

/* ============================================================ LAW persona */

interface MatterRow { id: string; company_id: string; title: string; matter_type: string | null; status: string }
interface ConflictRow { id: string; company_id: string; matter_id: string | null; conflict_code: string; counterparty: string | null; status: string }

function LawPersona({ persona, capability, canWrite }: { persona: MfcrmPersonaDef; capability: MfcrmCapability | null; canWrite: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const t = usePartnerText(COMMON_TEXT, true);
  const a = usePartnerText(LAW_TEXT, true);
  const act = (id: string) => persona.actions.find((a) => a.id === id)!;

  const [mtCompany, setMtCompany] = useState("");
  const [mtTitle, setMtTitle] = useState("");
  const [mtType, setMtType] = useState("");
  const [corCompany, setCorCompany] = useState("");
  const [cfCompany, setCfCompany] = useState("");
  const [cfCode, setCfCode] = useState("");
  const [cfCounterparty, setCfCounterparty] = useState("");

  const mattersQ = useQuery<{ matters: MatterRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/law/matters"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/law/matters")).json(),
  });
  const conflictsQ = useQuery<{ conflicts: ConflictRow[] }>({
    queryKey: ["/api/partner/me/mfcrm/law/conflicts"],
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/law/conflicts")).json(),
  });

  const matterM = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/partner/me/mfcrm/law/matters", {
      companyId: mtCompany.trim(), title: mtTitle, matterType: mtType.trim() ? mtType.trim() : null,
    })).json(),
    onSuccess: () => { setMtTitle(""); setMtType(""); qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/law/matters"] }); toast({ title: a.body("firm_tools.law.matter_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const corM = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/partner/me/mfcrm/law/counsel-of-record", { companyId: corCompany.trim() })).json(),
    onSuccess: () => { setCorCompany(""); toast({ title: a.body("firm_tools.law.cor_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const flagM = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/partner/me/mfcrm/law/conflicts", {
      companyId: cfCompany.trim(), conflictCode: cfCode, counterparty: cfCounterparty.trim() ? cfCounterparty.trim() : null,
    })).json(),
    onSuccess: () => { setCfCode(""); setCfCounterparty(""); qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/law/conflicts"] }); toast({ title: a.title("firm_tools.law.conflict_done"), description: a.body("firm_tools.law.conflict_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const resolveM = useMutation({
    mutationFn: async (id: string) => (await apiRequest("POST", `/api/partner/me/mfcrm/law/conflicts/${encodeURIComponent(id)}/resolve`)).json(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/partner/me/mfcrm/law/conflicts"] }); toast({ title: a.body("firm_tools.law.resolve_done") }); },
    onError: (e) => toast({ title: t.title("firm_tools.request_failed"), description: personaErrorMessage(e, t), variant: "destructive" }),
  });

  const matters = mattersQ.data?.matters ?? [];
  const conflicts = conflictsQ.data?.conflicts ?? [];

  return (
    <div data-testid="mfcrm-persona-law">
      <SectionCard title={a.title("firm_tools.law.matters")} description={a.body("firm_tools.law.matters")} testId="mfcrm-law-matters">
        {canWrite && (
          <div className="mb-3 grid gap-2 sm:grid-cols-4">
            <div><Label htmlFor="mfcrm-mt-co">{t.body("firm_tools.company_field")}</Label><Input id="mfcrm-mt-co" data-testid="mfcrm-law-matter-company" value={mtCompany} onChange={(e) => setMtCompany(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-mt-title">{a.body("firm_tools.law.field_title")}</Label><Input id="mfcrm-mt-title" data-testid="mfcrm-law-matter-title" value={mtTitle} onChange={(e) => setMtTitle(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-mt-type">{t.body("firm_tools.field_type")}</Label><Input id="mfcrm-mt-type" data-testid="mfcrm-law-matter-type" value={mtType} onChange={(e) => setMtType(e.target.value)} /></div>
            <div className="flex items-end"><Button data-testid="mfcrm-law-matter-submit" disabled={matterM.isPending || !mtCompany.trim() || !mtTitle.trim()} onClick={() => matterM.mutate()}>{matterM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.law.matter_button")}</Button></div>
          </div>
        )}
        {mattersQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-law-matters-loading">{t.title("firm_tools.loading")}</div>}
        {mattersQ.isError && <PersonaLoadError err={mattersQ.error} testId="mfcrm-law-matters-error" />}
        {!mattersQ.isLoading && !mattersQ.isError && matters.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-law-matters-empty">{a.body("firm_tools.law.matters_empty")}</div>
        )}
        {!mattersQ.isError && matters.length > 0 && (
          <table className="w-full text-sm" data-testid="mfcrm-law-matters-table">
            <thead><tr className="text-left text-xs text-[var(--cv-color-text-muted)]"><th className="py-1">{t.body("firm_tools.col_company")}</th><th className="py-1">{a.body("firm_tools.law.field_title")}</th><th className="py-1">{t.body("firm_tools.field_type")}</th><th className="py-1">{t.body("firm_tools.col_status")}</th></tr></thead>
            <tbody>
              {matters.map((m) => (
                <tr key={m.id} className="border-t border-[var(--cv-color-border)]" data-testid={`mfcrm-law-matter-${m.id}`}>
                  <td className="py-1.5">{partyReferenceLabel(m.company_id)}</td><td className="py-1.5">{m.title}</td><td className="py-1.5">{humanizeMachineKey(m.matter_type, "—")}</td><td className="py-1.5">{humanizeMachineKey(m.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.law.cor")} description={a.body("firm_tools.law.cor")} testId="mfcrm-law-cor">
        <GateNotice action={act("law-counsel-of-record")} capability={capability} testId="mfcrm-law-cor-gate" />
        {canWrite && personaActionState(act("law-counsel-of-record"), capability).allowed && (
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="sm:col-span-2"><Label htmlFor="mfcrm-cor-co">{t.body("firm_tools.company_field")}</Label><Input id="mfcrm-cor-co" data-testid="mfcrm-law-cor-company" value={corCompany} onChange={(e) => setCorCompany(e.target.value)} /></div>
            <div className="flex items-end"><Button data-testid="mfcrm-law-cor-submit" disabled={corM.isPending || !corCompany.trim()} onClick={() => corM.mutate()}>{corM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.law.cor_button")}</Button></div>
          </div>
        )}
      </SectionCard>

      <SectionCard title={a.title("firm_tools.law.conflicts")} description={a.body("firm_tools.law.conflicts")} testId="mfcrm-law-conflicts">
        {canWrite && (
          <div className="mb-3 grid gap-2 sm:grid-cols-4">
            <div><Label htmlFor="mfcrm-cf-co">{t.body("firm_tools.company_field")}</Label><Input id="mfcrm-cf-co" data-testid="mfcrm-law-conflict-company" value={cfCompany} onChange={(e) => setCfCompany(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-cf-code">{a.body("firm_tools.law.field_conflict_code")}</Label><Input id="mfcrm-cf-code" data-testid="mfcrm-law-conflict-code" value={cfCode} onChange={(e) => setCfCode(e.target.value)} /></div>
            <div><Label htmlFor="mfcrm-cf-cp">{a.body("firm_tools.law.field_counterparty")}</Label><Input id="mfcrm-cf-cp" data-testid="mfcrm-law-conflict-counterparty" value={cfCounterparty} onChange={(e) => setCfCounterparty(e.target.value)} /></div>
            <div className="flex items-end"><Button data-testid="mfcrm-law-conflict-submit" disabled={flagM.isPending || !cfCompany.trim() || !cfCode.trim()} onClick={() => flagM.mutate()}>{flagM.isPending ? t.body("firm_tools.working") : a.body("firm_tools.law.conflict_button")}</Button></div>
          </div>
        )}
        {conflictsQ.isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-law-conflicts-loading">{t.title("firm_tools.loading")}</div>}
        {conflictsQ.isError && <PersonaLoadError err={conflictsQ.error} testId="mfcrm-law-conflicts-error" />}
        {!conflictsQ.isLoading && !conflictsQ.isError && conflicts.length === 0 && (
          <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="mfcrm-law-conflicts-empty">{a.body("firm_tools.law.conflicts_empty")}</div>
        )}
        {!conflictsQ.isError && conflicts.length > 0 && (
          <table className="w-full text-sm" data-testid="mfcrm-law-conflicts-table">
            <thead><tr className="text-left text-xs text-[var(--cv-color-text-muted)]"><th className="py-1">{t.body("firm_tools.col_company")}</th><th className="py-1">{a.body("firm_tools.law.col_code")}</th><th className="py-1">{a.body("firm_tools.law.field_counterparty")}</th><th className="py-1">{t.body("firm_tools.col_status")}</th><th className="py-1" /></tr></thead>
            <tbody>
              {conflicts.map((c) => (
                <tr key={c.id} className="border-t border-[var(--cv-color-border)]" data-testid={`mfcrm-law-conflict-${c.id}`}>
                  <td className="py-1.5">{partyReferenceLabel(c.company_id)}</td><td className="py-1.5">{c.conflict_code}</td><td className="py-1.5">{c.counterparty ?? "—"}</td>
                  <td className="py-1.5" data-testid={`mfcrm-law-conflict-status-${c.id}`}>{humanizeMachineKey(c.status)}</td>
                  <td className="py-1.5 text-right">
                    {canWrite && c.status === "open" && (
                      <Button size="sm" variant="outline" data-testid={`mfcrm-law-conflict-resolve-${c.id}`} disabled={resolveM.isPending} onClick={() => resolveM.mutate(c.id)}>{a.body("firm_tools.law.resolve_button")}</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
}

/* ================================================================== page */

const WRITE_SUB_ROLES = ["managing_partner", "associate", "bd"];

/** The name of each switch that gates a tool of this page, by the capability field the server reads. */
const SWITCH_NAME: Record<string, CommonSuffix> = {
  chapterScoping: "firm_tools.switch.chapters",
  paysOnBehalf: "firm_tools.switch.expenses",
  documentCustody: "firm_tools.switch.documents",
  fundAdmin: "firm_tools.switch.fund_admin",
  sourcesCapital: "firm_tools.switch.introduces_investors",
};
/** The line under the firm type in the header, one for each firm type that has tools. */
const HEADER_LINE: Record<MfcrmPersonaId, CommonSuffix> = {
  angel: "firm_tools.header.angel",
  acct: "firm_tools.header.acct",
  law: "firm_tools.header.law",
};

/** The firm type in words: the platform's own name for a known type, else the stored value made readable. */
function firmTypeName(partnerType: string | null | undefined): string {
  return isPartnerOrganisationType(partnerType)
    ? (partnerOrganisationTypeLabel(partnerType) ?? "")
    : humanizeMachineKey(partnerType, "");
}

export default function PartnerMfcrmPersonas() {
  const role = useRequirePartnerRole();
  /* No text is requested until the partner identity is known. Until then the bundled words are returned. */
  const t = usePartnerText(COMMON_TEXT, role.ready && !!role.identity);

  const capQ = useQuery<{ capability: MfcrmCapability }>({
    queryKey: ["/api/partner/me/mfcrm/capability"],
    enabled: role.ready,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/mfcrm/capability")).json(),
  });

  const capability = capQ.data?.capability ?? null;
  const persona = resolvePersona(capability);
  const canWrite = !!role.identity && WRITE_SUB_ROLES.indexOf(role.identity.subRole) >= 0;
  const type = firmTypeName(capability?.partnerType);

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;

  return (
    <PartnerShell
      title={t.title("firm_tools.title")}
      tier={role.identity.tier}
      subRole={role.identity.subRole}
      partnerName={role.identity.identity.name}
    >
      {/* ═══════════════════════════════════════════════════════════════════
          WALKTHROUGH WAVE F · ITEM 2a — "It requires additional descriptions
          throughout the page, as I suspect Consortium Partners may be confused
          about what this section is about."

          WHAT WAS ACTUALLY MISSING. The page opened straight onto a persona label
          and a row of on/off chips. Nothing on screen said what persona tools
          ARE, that the set on show is decided by an administrator's
          classification of the firm rather than by anything the partner chose, or
          that the chips are the reason a given tool may refuse. A partner could
          only infer all three.

          FOUR PARAGRAPHS: ONE FOR EACH OF THOSE QUESTIONS AND ONE EXAMPLE, and
          nothing else. No figure, no count, no status — which is why this block is
          rendered ABOVE and OUTSIDE the loading, error, unclassified and
          resolved branches: there is nothing in it that could be false while the
          capability profile is still being read or has failed to read.

          BUILT AS PLAIN DIVS ON PURPOSE. `section`, `aside` and `nav` are panel
          tags to the silent-drop guard; a new one here would renumber the panel
          ordinals of every SectionCard below it. Divs create no panel record, so
          this block is purely additive.
          ═══════════════════════════════════════════════════════════════════ */}
      <div className="mb-4 rounded-lg bg-white p-4" data-cv-wf="persona-intro" data-testid="mfcrm-persona-intro">
        <h2 className="text-sm font-semibold text-[var(--cv-color-text)]" data-testid="mfcrm-persona-intro-heading">{t.title("firm_tools.intro")}</h2>
        <p className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-persona-intro-what">{t.body("firm_tools.intro")}</p>
        <p className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-persona-intro-classification">{t.body("firm_tools.intro_firm_type")}</p>
        <p className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-persona-intro-example">{t.body("firm_tools.intro_example")}</p>
        <p className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-persona-intro-gates">{t.body("firm_tools.intro_roles")}</p>
      </div>

      {capQ.isLoading && (
        <div className="text-[var(--cv-color-text-muted)]" data-testid="mfcrm-persona-loading">{t.body("firm_tools.loading")}</div>
      )}

      {/* RULE 3 — a failed capability read is RENDERED. It is never allowed to
          fall through to "you have no persona tools", which would tell a law
          firm with a live conflict register that it has none. */}
      {capQ.isError && <PersonaLoadError err={capQ.error} testId="mfcrm-persona-capability-error" />}

      {!capQ.isLoading && !capQ.isError && !persona && (
        <PartnerEmptyState
          title={
            capability && capability.classified && type
              ? t.title("firm_tools.no_tools", { type })
              : t.title("firm_tools.no_tools_unset")
          }
          description={
            capability && capability.classified && type
              ? t.body("firm_tools.no_tools", { type })
              : t.body("firm_tools.no_tools_unset")
          }
        />
      )}

      {persona && (
        <>
          <div className="mb-4 rounded-lg border border-[var(--cv-color-border)] bg-[var(--cv-color-surface-muted)] p-3" data-testid="mfcrm-persona-header">
            <div className="text-sm font-semibold">
              {t.body("firm_tools.firm_type")} <span data-testid="mfcrm-persona-label">{firmTypeName(persona.partnerType)}</span>
            </div>
            <div className="text-xs text-[var(--cv-color-text-muted)]">{t.body(HEADER_LINE[persona.id])}</div>
            <div className="mt-2 flex flex-wrap gap-1" data-testid="mfcrm-persona-capabilities">
              {personaSwitches(persona).map((g) => {
                const k = String(g.key);
                const on = !!capability && !!(capability as unknown as Record<string, unknown>)[k];
                const switchName = SWITCH_NAME[k] ? t.body(SWITCH_NAME[k]) : k;
                const words = on
                  ? t.body("firm_tools.switch_on", { switch: switchName })
                  : t.body("firm_tools.switch_off", { switch: switchName });
                return on && !g.equals ? (
                  <span
                    key={k}
                    className="rounded px-2 py-0.5 text-xs border border-amber-200 bg-amber-50 text-amber-900"
                    data-testid={`mfcrm-persona-cap-${k}`}
                  >
                    {words}
                  </span>
                ) : (
                  <span
                    key={k}
                    className={`rounded px-2 py-0.5 text-xs border ${on ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-[var(--cv-color-border)] bg-white text-[var(--cv-color-text-muted)]"}`}
                    data-testid={`mfcrm-persona-cap-${k}`}
                  >
                    {words}
                  </span>
                );
              })}
            </div>
            <div className="mt-2 text-xs text-[var(--cv-color-text-muted)]" data-testid="mfcrm-persona-capabilities-help">{t.body("firm_tools.switches_help")}</div>
          </div>

          {persona.id === "angel" && <AngelPersona persona={persona} capability={capability} canWrite={canWrite} canRemove={role.identity.subRole === "managing_partner"} />}
          {persona.id === "acct" && <AcctPersona persona={persona} capability={capability} canWrite={canWrite} />}
          {persona.id === "law" && <LawPersona persona={persona} capability={capability} canWrite={canWrite} />}
        </>
      )}
    </PartnerShell>
  );
}

/** The switches worth showing in the header: the ones that gate a tool of the
 *  firm's own type, each once, as the gate that names it, derived from the
 *  shared table so a new gate appears here automatically. */
function personaSwitches(persona: MfcrmPersonaDef): MfcrmGate[] {
  const seen = new Map<string, MfcrmGate>();
  for (const a of persona.actions) for (const g of a.gates) if (!seen.has(String(g.key))) seen.set(String(g.key), g);
  return Array.from(seen.values());
}
