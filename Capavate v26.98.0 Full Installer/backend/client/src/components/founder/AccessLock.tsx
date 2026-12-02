/**
 * Partner Integration API hub · Wave 3 · the lock block a founder of a network company sees beside every
 * control that changes a round, the cap table or the exit waterfall (W3_INTERFACES sections 2 and 6;
 * guidance record partner_intake.lock.rounds).
 *
 * It follows the notices of Waves 1 and 2. The partner comes from the server answer for this company
 * (GET /api/companies/:id/access-profile, read through useAccessProfile); every word comes from a guidance
 * record, with the seeded wording of that same record as the structural fallback while no approved record
 * can be read. No sentence is written in this file.
 *
 * Two actions, both reachable by keyboard and never hidden:
 *   1. Buy a Capavate membership: a link to the membership page.
 *   2. Ask the partner: opens an explanation on the page (record partner_intake.access.ask_partner). It is
 *      not a navigation and Capavate sends nothing. It is offered only when the answer names the partner.
 *
 * Nothing is rendered, not even a wrapper, unless the answer says the company's effective profile is
 * network: a legacy company, a full company, a company whose profile is loading or could not be read, and a
 * person who is not a member of the company all see the page exactly as it is without this block.
 *
 *   variant "page"     the full block: title, explanation, both actions. One per page or dialog.
 *   variant "inline"   one line beside a group of disabled controls: the lock mark, the short label and both
 *                      actions.
 *   variant "mark"     the lock mark and the short label only, beside a control that repeats on every row of
 *                      a list; the page's own block carries the explanation and the actions.
 */
import { useId, useState } from "react";
import { Link } from "wouter";
import { Lock } from "lucide-react";
import { useGuidance, interpolate, type GuidanceRecordView } from "@/lib/guidance";
import { useAccessProfile, type AccessProfileFacts } from "@/lib/accessProfile";
import { useActiveCompany } from "@/lib/useActiveCompany";
import { PARTNER_INTAKE_LOCK_ROUNDS, partnerIntakeLockRoundsSlots, type PartnerIntakeGuidanceSeed } from "@shared/partnerIntakeGuidance";
import {
  PARTNER_INTAKE_ACCESS_ACTION_PARTNER, PARTNER_INTAKE_ACCESS_ACTION_SUBSCRIBE, PARTNER_INTAKE_ACCESS_ASK_PARTNER,
  PARTNER_INTAKE_ACCESS_COMPANY_FALLBACK, PARTNER_INTAKE_ACCESS_LOCKED_LABEL,
} from "@shared/partnerIntakeAccessCopy";

const UNFILLED_SLOT = /\{[A-Za-z][A-Za-z0-9_]*\}/;

/** The approved wording with its facts filled in, or the seeded wording when there is none or a fact it names is not filled. */
export function accessWorded(approved: string | null | undefined, seeded: string, facts: Readonly<Record<string, string>>): string {
  const filled = approved ? interpolate(approved, facts) : "";
  return filled && !UNFILLED_SLOT.test(filled) ? filled : interpolate(seeded, facts);
}

/** The records both the lock block and the network notice read for their two actions. */
export const ACCESS_ACTION_KEYS = [
  PARTNER_INTAKE_ACCESS_ACTION_SUBSCRIBE.key, PARTNER_INTAKE_ACCESS_ACTION_PARTNER.key, PARTNER_INTAKE_ACCESS_ASK_PARTNER.key,
] as const;

const LOCK_KEYS = [PARTNER_INTAKE_LOCK_ROUNDS.key, PARTNER_INTAKE_ACCESS_LOCKED_LABEL.key, ...ACCESS_ACTION_KEYS] as const;

/** The facts every access sentence may name: the partner and the company, each with its stand-in phrase. */
export function useAccessSlots(companyId: string, facts: AccessProfileFacts | null): { partner: string; company: string } {
  const active = useActiveCompany();
  const name = active?.data?.activeCompanyId === companyId ? (active.data.company?.companyName ?? "").trim() : "";
  return {
    partner: partnerIntakeLockRoundsSlots({ partner: facts?.partnerName ?? null }).partner,
    company: name || PARTNER_INTAKE_ACCESS_COMPANY_FALLBACK,
  };
}

function titleOf(records: Record<string, GuidanceRecordView>, seed: PartnerIntakeGuidanceSeed, slots: Readonly<Record<string, string>>): string {
  return accessWorded(records[seed.key]?.title, seed.title, slots);
}
function bodyOf(records: Record<string, GuidanceRecordView>, seed: PartnerIntakeGuidanceSeed, slots: Readonly<Record<string, string>>): string {
  return accessWorded(records[seed.key]?.body, seed.body, slots);
}

/**
 * The two actions and the explanation the second one opens. `surface` names the place in the test ids.
 * The second action is a disclosure button: `aria-expanded` and `aria-controls` tie it to the explanation,
 * which is announced when it opens.
 */
export function AccessActions({ surface, facts, records, slots, compact = false }: {
  surface: string;
  facts: AccessProfileFacts;
  records: Record<string, GuidanceRecordView>;
  slots: { partner: string; company: string };
  compact?: boolean;
}) {
  const [askOpen, setAskOpen] = useState(false);
  const askId = useId();
  const button = compact
    ? "inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    : "inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900";
  const primary = compact
    ? "inline-flex items-center rounded-md border border-[hsl(219_45%_20%)] bg-[hsl(219_45%_20%)] px-2.5 py-1 text-xs font-medium text-white hover:bg-[hsl(219_45%_15%)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    : "inline-flex items-center rounded-md border border-[hsl(219_45%_20%)] bg-[hsl(219_45%_20%)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[hsl(219_45%_15%)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={facts.subscribeHref} className={primary} data-testid={`link-access-subscribe-${surface}`}>
          {titleOf(records, PARTNER_INTAKE_ACCESS_ACTION_SUBSCRIBE, slots)}
        </Link>
        {facts.partnerName && (
          <button
            type="button"
            className={button}
            aria-expanded={askOpen}
            aria-controls={askId}
            onClick={() => setAskOpen((open) => !open)}
            data-testid={`button-access-ask-partner-${surface}`}
          >
            {titleOf(records, PARTNER_INTAKE_ACCESS_ACTION_PARTNER, slots)}
          </button>
        )}
      </div>
      {facts.partnerName && (
        <div id={askId} role="status" hidden={!askOpen} className="mt-2 rounded-md border border-slate-200 bg-white px-3 py-2" data-testid={`access-ask-partner-${surface}`}>
          {askOpen && (
            <>
              <div className="font-semibold" data-testid={`access-ask-partner-title-${surface}`}>{titleOf(records, PARTNER_INTAKE_ACCESS_ASK_PARTNER, slots)}</div>
              <p data-testid={`access-ask-partner-body-${surface}`}>{bodyOf(records, PARTNER_INTAKE_ACCESS_ASK_PARTNER, slots)}</p>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** The lock block. `surface` names the place (for example "rounds" or "captable-securities") in the test ids. */
export function AccessLock({ companyId, surface, variant = "page" }: { companyId: string; surface: string; variant?: "page" | "inline" | "mark" }) {
  const reading = useAccessProfile(companyId);
  const facts = reading.status === "network" ? reading : null;
  const g = useGuidance(facts ? LOCK_KEYS : [], { audience: "founder" });
  const slots = useAccessSlots(companyId, facts);
  const titleId = useId();
  if (!facts) return null;
  const busy = g.status === "loading";
  const label = titleOf(g.records, PARTNER_INTAKE_ACCESS_LOCKED_LABEL, slots);
  if (variant === "mark") {
    return (
      <p
        className="inline-flex items-center gap-1.5 text-xs text-slate-700 print:hidden"
        aria-busy={busy}
        data-testid={`access-lock-${surface}`}
        data-access-lock="mark"
      >
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        {!busy && <span data-testid={`access-lock-title-${surface}`}>{label}</span>}
      </p>
    );
  }
  if (variant === "inline") {
    return (
      <div
        role="region"
        tabIndex={0}
        aria-labelledby={titleId}
        aria-busy={busy}
        className="my-2 print:hidden rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        data-testid={`access-lock-${surface}`}
        data-access-lock="inline"
      >
        {!busy && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-1.5 font-semibold" id={titleId} data-testid={`access-lock-title-${surface}`}>
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </span>
            <span className="flex-1 min-w-[12rem]" data-testid={`access-lock-body-${surface}`}>{bodyOf(g.records, PARTNER_INTAKE_ACCESS_LOCKED_LABEL, slots)}</span>
            <AccessActions surface={surface} facts={facts} records={g.records} slots={slots} compact />
          </div>
        )}
      </div>
    );
  }
  return (
    <div
      role="region"
      tabIndex={0}
      aria-labelledby={titleId}
      aria-busy={busy}
      className="mb-5 print:hidden rounded-md border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      data-testid={`access-lock-${surface}`}
      data-access-lock="page"
    >
      {!busy && (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white" aria-hidden="true">
            <Lock className="h-4 w-4" />
          </span>
          <div className="flex-1 space-y-2">
            <div className="font-semibold" id={titleId} data-testid={`access-lock-title-${surface}`}>{titleOf(g.records, PARTNER_INTAKE_LOCK_ROUNDS, slots)}</div>
            <p data-testid={`access-lock-body-${surface}`}>{bodyOf(g.records, PARTNER_INTAKE_LOCK_ROUNDS, slots)}</p>
            <AccessActions surface={surface} facts={facts} records={g.records} slots={slots} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The lock mark beside a navigation label. Its accessible name is the record's title. */
export function AccessLockGlyph({ companyId, surface }: { companyId: string; surface: string }) {
  const reading = useAccessProfile(companyId);
  const network = reading.status === "network";
  const g = useGuidance(network ? [PARTNER_INTAKE_ACCESS_LOCKED_LABEL.key] : [], { audience: "founder" });
  if (!network) return null;
  const label = g.records[PARTNER_INTAKE_ACCESS_LOCKED_LABEL.key]?.title ?? PARTNER_INTAKE_ACCESS_LOCKED_LABEL.title;
  return (
    <span role="img" aria-label={label} className="ml-1.5 inline-flex items-center align-middle" data-testid={`nav-access-lock-${surface}`}>
      <Lock className="h-3 w-3" aria-hidden="true" />
    </span>
  );
}

/** The lock mark beside a founder navigation label, for the founder's active company. */
export function NavAccessLock({ href }: { href: string }) {
  /* The same read the navigation already makes for its Rounds badge (AppShell.tsx, useFounderNav). */
  const active = useActiveCompany();
  const companyId = active?.data?.activeCompanyId ?? "";
  const surface = href.replace(/^\/founder\//, "").replace(/[^a-z0-9]+/gi, "-");
  return <AccessLockGlyph companyId={companyId} surface={surface} />;
}
