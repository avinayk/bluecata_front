/**
 * SPVW2777 (v26.76.0) · SPV / Fund Creation Wizard v2 — page.
 *
 * Route: /collective/partner/spv-engine/new[?draft=<id>&template=<id>&clone=<spvId>]
 * The legacy inline wizard is untouched and reachable at /collective/partner/spv-engine?wizard=legacy.
 *
 * Everything shown comes from the server (catalogue, draft, evaluation); the page keeps
 * answers in a draft row (CAS revision, debounced autosave) and asks the server to create.
 * The create answer is the durable-create outcome; a recoverable interruption shows a
 * "Finish creating" action that calls `complete`.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { useCompanySectorTaxonomy } from "@/lib/companyTaxonomy";
import { mergeTargetCompanyChoices, targetCompanyOptionLabel } from "@/lib/partner/targetCompanyOptions";
import { attestationTextForType } from "@shared/spvAttestation";
import { engineSpvType } from "@shared/spvWizardCreateBody"; /* Opus-F15: the ONE spv-type rule, shared with the server's recorder */
import {
  WIZARD_STEPS, WIZARD_PHASES, fieldsFor, makeCtx, ccyOf, pathOf, effectiveValues, isManagedAnswer, type WizardValues, type WizardCtx, type WizardOption,
} from "@shared/spvWizardCatalogue";
import { SPV_RISK_NAMESPACE } from "@shared/companyTaxonomy";
import { SPV_WIZARD_STEP_COPY, SPV_WIZARD_NEEDS, SPV_WIZARD_TIMELINE, SPV_WIZARD_COMPARE } from "./spvWizardCopy";
import { useWizardGuidance, wizardCompareKey, wizardNeedsKey, wizardPhaseKey, wizardStepKeys, wizardTimelineKey } from "@/lib/guidanceWizard";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import { wizardApi, apiErrorBody, type DraftDTO, type EvaluationDTO, type CreateOutcomeDTO } from "./api";
import { FieldRenderer, PolicyChip } from "./FieldRenderer";
import { DisclosureNotice } from "@/components/DisclosureNotice"; /* MSPV W1 G1 · W1-06 */
import { WizardDocumentCopies } from "@/components/partner/WizardDocumentCopies"; /* MSPV W1 G4 · W1-11, mounted by G1 */
import { WizardDocumentRowGuidance } from "./WizardDocumentRowGuidance"; /* MSPV W1 G1 */
import { AdministrationExtras, ManagedCreateSummary, withAdministrationPrefill } from "./AdministrationExtras"; /* MSPV W1 G1 · W1-01a */
import { PrefillPanel, PrefillProvenance, prefillBlockOf } from "./PrefillPanel"; /* MSPV W2-02 */
import { SidePanel } from "./SidePanel";
import { ReviewStep } from "./ReviewStep";

const ENGINE_PATH = "/collective/partner/spv-engine";
const WRITE_ROLES = new Set(["managing_partner", "associate", "bd"]);

function useSearchParam(name: string): string | null {
  const [loc] = useLocation(); void loc;
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

/* Sol W2 06: only a refusal the server gave BEFORE writing anything (validation, permission, locked draft) proves the
   vehicle was not created. A 409 (another create in flight) or a lost response cannot, so the copy says "could not confirm". */
/* the codes spvWizardStore.createFromDraft throws BEFORE the claim (step "1. validate (nothing written)") plus the body-builder codes */
const PRE_WRITE_REFUSALS = new Set(["REQUIRED_ANSWERS_MISSING", "OPTION_NOT_ALLOWED", "CHECKS_FAILED", "DRAFT_NOT_FOUND", "DRAFT_LOCKED",
  "CARRY_BASIS_INVALID", "CURRENCY_NOT_CONFIRMED", "CURRENCY_REQUIRED", "FEE_FIXED_AMOUNT_REQUIRED", "JURISDICTION_REQUIRED", "MONEY_NOT_MINOR_INTEGER", "MONEY_REQUIRED", "MONEY_TOO_LARGE", "NAME_REQUIRED", "SERIES_UNSUPPORTED", "BODY_ERROR"]);
export function createRefused(e: { status?: number; error?: string }): boolean {
  /* Sol W2 06 R2: a 401/403 on a retry after an earlier unconfirmed attempt proves nothing about the first attempt, so only
     the server's own pre-claim validation codes count as "not created" */
  return !!e.error && PRE_WRITE_REFUSALS.has(e.error) && !!e.status && e.status >= 400 && e.status < 500;
}
export default function PartnerSpvWizard() {
  const role = useRequirePartnerRole();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const draftParam = useSearchParam("draft");
  const templateParam = useSearchParam("template");
  const cloneParam = useSearchParam("clone");

  const [draft, setDraft] = useState<DraftDTO | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationDTO | null>(null);
  const [values, setValues] = useState<WizardValues>({});
  const [step, setStep] = useState(0);
  /* Steps the partner has actually opened in this session (a resumed draft counts every step up to where it was left). Used only for the stepper's ticks. */
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set<number>([0]));
  useEffect(() => { setVisited((prev) => (prev.has(step) ? prev : new Set([...prev, step]))); }, [step]);
  const [saving, setSaving] = useState<"idle" | "dirty" | "saving" | "saved" | "conflict" | "error">("idle"); /* "dirty" = typed, autosave not yet sent (Sol W2 05) */
  const [creating, setCreating] = useState(false);
  const [outcome, setOutcome] = useState<CreateOutcomeDTO | null>(null);
  const [createError, setCreateError] = useState<{ error?: string; message?: string; detail?: unknown; status?: number } | null>(null);
  const pending = useRef<WizardValues>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<boolean>>(Promise.resolve(true)); /* the tail of the autosave chain */
  const revision = useRef(0);
  /* MSPV W2-02: the prefill request in flight and its last refusal. */
  const [prefilling, setPrefilling] = useState(false);
  const [prefillError, setPrefillError] = useState<unknown>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const canWrite = !!role.identity && WRITE_ROLES.has(role.identity.subRole);

  // reference data (existing endpoints, same as the legacy wizard)
  const sectorTaxonomy = useCompanySectorTaxonomy();
  /* SPVW2778 — DB-driven lists: risk statements (taxonomy namespace spv_risk, incl. retired for held values) and the
     vehicle currencies the server offers (currency_ref). The server validates against the same lists. */
  const riskTaxonomy = useCompanySectorTaxonomy(SPV_RISK_NAMESPACE);
  const catalogue = useQuery({ queryKey: ["spv-wizard", "catalogue"], enabled: role.ready && !!role.identity, queryFn: wizardApi.catalogue, retry: false, staleTime: 5 * 60_000 });
  const settings = useQuery<{ settings?: { addressLine1?: string; city?: string; country?: string } }>({ queryKey: ["/api/partner/me/workspace-settings"], enabled: role.ready && !!role.identity, queryFn: async () => (await apiRequest("GET", "/api/partner/me/workspace-settings")).json(), retry: false });
  const firmAddress = settings.data?.settings ? { street: settings.data.settings.addressLine1 ?? "", city: settings.data.settings.city ?? "", country: settings.data.settings.country ?? "" } : null;
  const clients = useQuery<{ clients: { companyId: string; companyName?: string | null }[] }>({ queryKey: ["/api/partner/me/clients"], enabled: role.ready && !!role.identity, queryFn: async () => (await apiRequest("GET", "/api/partner/me/clients")).json() });
  const portfolio = useQuery<{ portfolio: { companyId: string; companyName: string | null }[] }>({ queryKey: ["/api/partner/me/portfolio"], enabled: role.ready && !!role.identity, queryFn: async () => (await apiRequest("GET", "/api/partner/me/portfolio")).json() });
  const team = useQuery<{ members: Array<{ id: string; userId: string; name: string | null; subRole: string }> }>({ queryKey: ["/api/partner/me/team"], enabled: role.ready && !!role.identity, queryFn: async () => (await apiRequest("GET", "/api/partner/me/team")).json() });
  const templates = useQuery({ queryKey: ["/api/partner/me/spv-templates", "wizard-start"], queryFn: wizardApi.listTemplates, enabled: role.ready && !!role.identity && !draft, retry: false });
  const drafts = useQuery({ queryKey: ["spv-wizard", "drafts"], enabled: role.ready && !!role.identity && !draft, queryFn: wizardApi.listDrafts, retry: false });
  /* Kill switch (W12 review Grok #1): every wizard route answers 404 SPV_WIZARD_DISABLED when the flag is off. The page
     says so and points at the classic form; it never pretends to be a wizard that cannot save. */
  const wizardDisabled = (() => { const e = drafts.error as unknown; if (!e) return false; const b = apiErrorBody(e); return b.error === "SPV_WIZARD_DISABLED"; })();

  const ctx: WizardCtx = useMemo(() => makeCtx(values, {
    companies: mergeTargetCompanyChoices(clients.data?.clients, portfolio.data?.portfolio).map((c) => ({ id: c.companyId, label: targetCompanyOptionLabel(c) })),
    sectors: (sectorTaxonomy.allTerms ?? []).map((t) => [t.value, t.label] as [string, string]),
    teamAccounts: (team.data?.members ?? []).filter((m) => m.userId !== role.identity?.identity.userId).map((m) => [m.userId, m.name ?? m.userId, m.subRole] as [string, string, string]),
    /* Opus W2 P3: while the catalogue loads the built-in list is a placeholder; once it has loaded, the DB list is the truth;
       if the read FAILED the list is empty ("No currencies available") rather than a built-in list the DB may not hold */
    currencies: catalogue.isError ? [] : catalogue.data ? ((catalogue.data as { lists?: { currencies?: WizardOption[] } }).lists?.currencies ?? []) : null,
    risks: (riskTaxonomy.allTerms ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)).map((t) => [t.value, t.label, t.active ? "" : "retired"] as [string, string, string]),
  }), [values, clients.data, portfolio.data, sectorTaxonomy.allTerms, riskTaxonomy.allTerms, catalogue.data, team.data, role.identity]);
  const currency = ccyOf(values);
  /* SPVW2778 — what the screen shows = stored answers + the catalogue's derived defaults (the server stores the same
     effective values on the configuration record, so Review, Configuration tab and the screen agree). */
  const shown = useMemo(() => effectiveValues(values, ctx), [values, ctx]);
  function refreshCompanies() { void clients.refetch(); void portfolio.refetch(); }
  /* "Go to step" from the Review list: open the step, then focus the field. */
  const [focusKey, setFocusKey] = useState<string | null>(null);
  useEffect(() => {
    if (!focusKey) return;
    const el = document.querySelector<HTMLElement>(`[data-testid="field-${focusKey}"]`);
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("ring-2", "ring-rose-300", "rounded"); setTimeout(() => el.classList.remove("ring-2", "ring-rose-300", "rounded"), 2500); const input = el.querySelector<HTMLElement>("input, select, textarea, button"); input?.focus(); }
    setFocusKey(null);
  }, [focusKey, step]);
  async function goToField(stepIndex: number, key: string) { await goTo(stepIndex); setFocusKey(key); }

  // load or create the draft
  useEffect(() => {
    if (!role.ready || !role.identity || draft) return;
    let cancelled = false;
    (async () => {
      try {
        if (draftParam) {
          const r = await wizardApi.getDraft(draftParam);
          if (cancelled) return;
          applyDraft(r.draft, r.evaluation);
          if (r.draft.state !== "draft") { setOutcome({ state: r.draft.state, draftId: r.draft.id, spvId: r.draft.createdSpvId ?? r.draft.latchedSpvId, attentionReason: r.draft.attentionReason, launch: null, configVersionId: null }); setStep(12); }
        } else if (templateParam || cloneParam) {
          if (!canWrite) return;
          const r = await wizardApi.createDraft({ templateId: templateParam, cloneFromSpvId: cloneParam });
          if (cancelled) return;
          if (r.droppedKeys.length) toast({ title: "Some template answers were not copied", description: `Identity and banking answers are never carried by a template: ${r.droppedKeys.join(", ")}.` });
          if (r.cloneNotes?.length) toast({ title: "One answer was not carried from the source vehicle", description: r.cloneNotes.join(" "), duration: 15000 });
          navigate(`${ENGINE_PATH}/new?draft=${encodeURIComponent(r.draft.id)}`, { replace: true });
          const g = await wizardApi.getDraft(r.draft.id); applyDraft(g.draft, g.evaluation);
        }
      } catch (e) {
        const b = apiErrorBody(e);
        toast({ title: "Could not open the draft", description: b.message ?? b.error ?? "Unknown error", variant: "destructive" });
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role.ready, role.identity, draftParam, templateParam, cloneParam]);

  function applyDraft(d: DraftDTO, ev: EvaluationDTO) {
    setDraft(d); setEvaluation(ev); setValues(d.values); revision.current = d.revision; const at = Math.min(13, Math.max(0, d.step)); setStep(at);
    setVisited((prev) => { const n = new Set(prev); for (let i = 0; i <= Math.min(at, 11); i++) n.add(i); return n; });
  }

  /* One start path for new / template / clone. The start-screen buttons call this directly rather than navigating to
     `?template=` / `?clone=` (wouter's location hook does not re-render on a search-only change); those query forms
     still work on a fresh page load (the effect above) so links from other pages keep working. */
  async function startWith(input: { templateId?: string | null; cloneFromSpvId?: string | null }) {
    try {
      const r = await wizardApi.createDraft(input);
      if (r.droppedKeys.length) toast({ title: "Some template answers were not copied", description: `Identity and banking answers are never carried by a template: ${r.droppedKeys.join(", ")}.` });
      if (r.cloneNotes?.length) toast({ title: "One answer was not carried from the source vehicle", description: r.cloneNotes.join(" "), duration: 15000 });
      navigate(`${ENGINE_PATH}/new?draft=${encodeURIComponent(r.draft.id)}`, { replace: true }); const g = await wizardApi.getDraft(r.draft.id); applyDraft(g.draft, g.evaluation);
    } catch (e) { const b = apiErrorBody(e); toast({ title: "Could not start a draft", description: b.message ?? b.error, variant: "destructive" }); }
  }
  function startNew() { return startWith({}); }

  /* MSPV W2-02: unsaved answers are saved first, so the server fills in from the round on top of what the partner
     sees; the draft is then read back with its evaluation, and the partner stays on the same step. */
  async function applyPrefill(roundId: string) {
    if (!draft) return;
    setPrefilling(true); setPrefillError(null);
    try {
      if (!(await flush())) return;
      await wizardApi.prefill(draft.id, roundId);
      const g = await wizardApi.getDraft(draft.id);
      revision.current = g.draft.revision; setDraft(g.draft); setEvaluation(g.evaluation); setValues(g.draft.values);
    } catch (e) { setPrefillError(e); }
    finally { setPrefilling(false); }
  }

  // debounced CAS autosave
  function change(patchIn: WizardValues) {
    const patch = withAdministrationPrefill(patchIn, values); /* MSPV W1 G1 · W1-01a (LD-W1-27) */
    setValues((prev) => ({ ...prev, ...patch }));
    pending.current = { ...pending.current, ...patch };
    if (draft && canWrite) setSaving("dirty");
    scheduleSave();
  }
  function scheduleSave(stepTo?: number) {
    if (!draft || !canWrite) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(stepTo), 500);
  }
  /* Saves are SERIALISED (W12 review Sol #8): a flush waits for the in-flight PATCH first, so "Create" or a
     step change can never run ahead of an autosave that is still on the wire; the server then freezes exactly
     the answers the GP sees. */
  function flush(stepTo?: number): Promise<boolean> {
    /* Sol-R2-04: a true promise CHAIN. Every flush is appended behind the previous one, so two callers that arrive
       while a PATCH is on the wire run one after the other (never together), and "Create" only proceeds once ITS
       flush — the last link — has resolved. A failed link does not poison the chain: the pending answers were
       re-merged, and the next link retries them. */
    const run = inFlight.current.then(() => flushNow(stepTo), () => flushNow(stepTo));
    inFlight.current = run.catch(() => false);
    return run;
  }
  async function flushNow(stepTo?: number): Promise<boolean> {
    if (!draft) return false;
    const patch = pending.current; pending.current = {};
    if (Object.keys(patch).length === 0 && stepTo === undefined) return true;
    setSaving("saving");
    try {
      const r = await wizardApi.patchDraft(draft.id, { revision: revision.current, values: patch, step: stepTo });
      revision.current = r.draft.revision; setDraft(r.draft); setEvaluation(r.evaluation);
      setSaving(Object.keys(pending.current).length ? "dirty" : "saved"); /* Sol W2 05 R2: edits typed while this save was in flight are still unsaved */
      return true;
    } catch (e) {
      const b = apiErrorBody(e);
      if (b.error === "DRAFT_REVISION_CONFLICT") { setSaving("conflict"); toast({ title: "This draft changed in another tab", description: "Reload to continue from the latest saved answers.", variant: "destructive" }); }
      else if (b.error === "DRAFT_LOCKED") { setSaving("error"); toast({ title: "This draft is locked", description: "The vehicle is being created or already exists.", variant: "destructive" }); }
      else { setSaving("error"); toast({ title: "Could not save", description: b.message ?? b.error, variant: "destructive" }); }
      pending.current = { ...patch, ...pending.current };
      return false;
    }
  }
  async function goTo(i: number) {
    if (timer.current) clearTimeout(timer.current);
    if (draft && draft.state !== "draft") { setStep(i); return; } // locked: read-only navigation, no PATCH
    const ok = await flush(i);
    if (ok || !draft) setStep(i);
  }

  async function create() {
    if (!draft) return;
    setCreating(true); setCreateError(null);
    if (timer.current) clearTimeout(timer.current);
    const ok = await flush();
    if (!ok) { setCreating(false); return; }
    try {
      const o = await wizardApi.create(draft.id);
      setOutcome(o); setStep(12);
      qc.invalidateQueries({ queryKey: ["/api/partner/me/spv"] });
      qc.invalidateQueries({ queryKey: ["spv-wizard", "drafts"] });
    } catch (e) {
      const b = apiErrorBody(e); setCreateError(b);
      if (b.error === "DRAFT_CREATE_IN_PROGRESS") toast({ title: "Already being created", description: "Wait a moment and refresh this page." });
      const g = await wizardApi.getDraft(draft.id).catch(() => null);
      if (g) { applyDraft(g.draft, g.evaluation); if (g.draft.state !== "draft") { setOutcome({ state: g.draft.state, draftId: g.draft.id, spvId: g.draft.createdSpvId ?? g.draft.latchedSpvId, attentionReason: g.draft.attentionReason, launch: null, configVersionId: null }); setStep(12); } }
    } finally { setCreating(false); }
  }
  async function complete() {
    if (!draft) return;
    setCreating(true);
    try { const o = await wizardApi.complete(draft.id); setOutcome(o); setStep(12); }
    catch (e) { const b = apiErrorBody(e); setCreateError(b); }
    finally { setCreating(false); }
  }

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;

  const copy = SPV_WIZARD_STEP_COPY[step] ?? SPV_WIZARD_STEP_COPY[0];
  const fields = draft && step >= 1 && step <= 10 ? fieldsFor(step, values, ctx) : [];
  const fieldLabels: Record<string, string> = {};
  for (let s = 1; s <= 11; s++) for (const f of fieldsFor(s, values, ctx)) fieldLabels[f.k] = f.label; /* the question as asked, not the record label (Opus W2 P2) */
  const missingHere = new Set(evaluation?.missingByStep[String(step)] ?? []);
  const locked = !!outcome || (draft ? draft.state !== "draft" : false) || !canWrite;
  const prefillBlock = prefillBlockOf(values); /* MSPV W2-02 */

  return (
    <PartnerShell title="Create a vehicle" tier={role.identity.tier} subRole={role.identity.subRole} partnerName={role.identity.identity.name}>
      <div className="space-y-4" data-testid="spv-wizard-root">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">SPV / Fund Creation Wizard</h1>
            <p className="text-sm text-slate-600">Plain-English set-up for a single-deal SPV or a pooled fund. Every answer is labelled with what the platform does with it.</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {draft ? <span data-testid="save-state">{saving === "saving" || saving === "dirty" ? "Saving…" : saving === "saved" ? "Saved" : saving === "conflict" ? "Out of date — reload" : saving === "error" ? "Not saved" : "Draft"} · rev {draft.revision}</span> : null}
            <a className="underline" href={`${ENGINE_PATH}?wizard=legacy`} data-testid="legacy-wizard-link">Use the classic form instead</a>
            <Button variant="outline" size="sm" onClick={() => navigate(ENGINE_PATH)}>Back to vehicles</Button>
          </div>
        </div>

        {wizardDisabled ? (
          <section className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="wizard-disabled">
            The SPV/Fund Creation Wizard is switched off on this platform. Your vehicles, drafts and configuration records are kept; nothing is lost. Use the classic form to create a vehicle.
            <div className="mt-2"><Button size="sm" onClick={() => navigate(`${ENGINE_PATH}?wizard=legacy`)}>Open the classic form</Button></div>
          </section>
        ) : !draft ? (
          <section className="rounded-lg border border-slate-200 bg-white p-4" data-testid="wizard-start">
            <h2 className="text-base font-semibold">Start</h2>
            {!canWrite ? <p className="mt-1 text-sm text-amber-800">Your role can view vehicles but not create them. Ask a managing partner, associate or BD member.</p> : null}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={startNew} disabled={!canWrite} data-testid="wizard-start-new">Start a new vehicle</Button>
              <Button variant="outline" onClick={() => navigate("/collective/partner/spv-templates")}>Manage templates</Button>
            </div>
            {templates.data?.templates?.filter((t) => !t.isArchived).length ? (
              <div className="mt-3" data-testid="wizard-templates">
                <h3 className="text-sm font-medium">Start from a template</h3>
                <p className="text-xs text-slate-500">The draft starts from the template's engine terms as shown on the Templates page (type, jurisdiction, currency, target, minimum, cap, carry) plus any wizard answers saved on it. Identity and banking answers are never carried.</p>
                <ul className="mt-1 divide-y">
                  {templates.data.templates.filter((t) => !t.isArchived).map((t) => (
                    <li key={t.id} className="flex items-center justify-between py-1.5">
                      <span>{t.name} <span className="text-xs text-slate-500">· {t.spvType} · {t.jurisdiction} · {t.currency}</span></span>
                      <Button size="sm" variant="outline" disabled={!canWrite} data-testid={`wizard-template-${t.id}`} onClick={() => startWith({ templateId: t.id })}>Start from this template</Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {(() => {
              /* A draft is resumable until the vehicle exists. Created drafts are listed separately and open the
                 vehicle's configuration tab; nothing is hidden, nothing is re-creatable. */
              const all = drafts.data?.drafts ?? [];
              const resumable = all.filter((d) => d.state !== "created");
              const created = all.filter((d) => d.state === "created");
              return (
                <>
                  {resumable.length ? (
                    <div className="mt-4">
                      <h3 className="text-sm font-medium">Resume a draft</h3>
                      <ul className="mt-1 divide-y divide-slate-100 text-sm" data-testid="wizard-resumable-drafts">
                        {resumable.map((d) => (
                          <li key={d.id} className="flex items-center justify-between py-1.5">
                            <span>{String(d.values.name || "Untitled vehicle")} <span className="text-xs text-slate-500">· step {d.step} · {d.state.replace(/_/g, " ")} · {new Date(d.updatedAt).toLocaleString()}</span></span>
                            <span className="flex items-center gap-2">
                              <Button size="sm" variant="outline" onClick={() => navigate(`${ENGINE_PATH}/new?draft=${encodeURIComponent(d.id)}`)}>Open</Button>
                              {d.state === "draft" ? (
                                /* Discard is only offered for a plain draft: a `creating` / `created_pending_config` row owns a claim or a vehicle and is repaired through Open → Complete, never thrown away. */
                                <Button size="sm" variant="ghost" data-testid={`wizard-discard-${d.id}`} onClick={async () => {
                                  if (!window.confirm(`Discard the draft "${String(d.values.name || "Untitled vehicle")}"? Nothing has been created from it; this cannot be undone.`)) return;
                                  try { await wizardApi.abandonDraft(d.id); toast({ title: "Draft discarded" }); drafts.refetch(); }
                                  catch (e) { toast({ title: "The draft could not be discarded", description: e instanceof Error ? e.message : String(e), variant: "destructive" }); }
                                }}>Discard</Button>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {created.length ? (
                    <div className="mt-4">
                      <h3 className="text-sm font-medium">Created from this wizard</h3>
                      <ul className="mt-1 divide-y divide-slate-100 text-sm" data-testid="wizard-created-drafts">
                        {created.map((d) => (
                          <li key={d.id} className="flex items-center justify-between py-1.5">
                            <span>{String(d.frozenValues?.name || d.values.name || "Vehicle")} <span className="text-xs text-slate-500">· created · {new Date(d.updatedAt).toLocaleString()}</span></span>
                            {d.createdSpvId || d.latchedSpvId ? (
                              <span className="flex items-center gap-2">
                                <Button size="sm" variant="outline" onClick={() => navigate(`${ENGINE_PATH}?spv=${encodeURIComponent(String(d.createdSpvId || d.latchedSpvId))}&tab=config`)}>Open vehicle</Button>
                                <Button size="sm" variant="ghost" disabled={!canWrite} data-testid={`wizard-clone-${d.id}`} onClick={() => startWith({ cloneFromSpvId: String(d.createdSpvId || d.latchedSpvId) })}>Clone into a new draft</Button>
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              );
            })()}
          </section>
        ) : (
          <>
            <Stepper step={step} onGo={goTo} evaluation={evaluation} locked={locked} visited={visited} />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <main className="rounded-lg border border-slate-200 bg-white p-4">
                <header className="mb-3">
                  {step >= 1 && step <= 11 ? <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Step {step} of 11 · about {copy.mins} min</p> : step === 0 ? <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Before the 11 steps · about {copy.mins} min</p> : null}
                  <StepHeading stepId={copy.id} />
                  {step >= 1 && step <= 10 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600" data-testid="badge-legend">
                      <span className="text-slate-500">Each answer is labelled:</span>
                      <span><PolicyChip policy="engine" /> the platform acts on it</span>
                      <span><PolicyChip policy="document_only" /> investors see it; the platform does not charge or pay it</span>
                      <span><PolicyChip policy="record_only" /> recorded on the vehicle; the platform does not act on it</span>
                    </div>
                  ) : null}
                </header>

                {step === 0 ? <ReadyStep values={values} /> : null}
                {step >= 1 && step <= 10 ? (
                  <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
                    {fields.map((f) => <FieldRenderer key={f.k} field={f} values={shown} ctx={ctx} currency={currency} onChange={change} disabled={locked} missing={missingHere.has(f.k)} onRefreshCompanies={refreshCompanies} firmAddress={firmAddress} step={step} />)}
                  </div>
                ) : null}
                {step >= 1 && step <= 10 ? (
                  /* SPVW2778 item 1 — one guard-rail sentence per step (not per panel), wizard copy only */
                  <p className="mt-3 text-xs text-slate-500" data-testid="step-guidance-note">The "Learn more" notes on this step are general information to help you prepare, not legal advice. Your lawyer confirms what applies to your vehicle.</p>
                ) : null}
                {step === 1 && SPV_WIZARD_COMPARE.deal ? <CompareCardView id="deal" /> : null}
                {/* MSPV W1 G1 · W1-06 — the partner responsibilities notice on the Administration card; its accepted
                    version is the disclosure_version_id answer the managed launch carries. */}
                {step === 1 ? <AdministrationExtras values={values} /> : null}
                {step === 1 && isManagedAnswer(values) ? (
                  <div className="mt-4" data-testid="wizard-managed-disclosure">
                    <DisclosureNotice disclosureKey="managed_vehicle.partner_responsibilities" onAccepted={({ versionId }) => { if (values.disclosure_version_id !== versionId) change({ disclosure_version_id: versionId }); }} />
                  </div>
                ) : null}
                {/* MSPV W1 G1 · W1-11 (G4) — the uploaded copies for the documents checklist, and each row's guidance text. */}
                {step === 10 ? (
                  <div className="mt-4 space-y-3" data-testid="wizard-documents-copies">
                    <WizardDocumentRowGuidance rows={evaluation?.docRows ?? []} />
                    <WizardDocumentCopies draftId={draft?.id ?? null} spvId={outcome?.spvId ?? null} />
                  </div>
                ) : null}
                {/* MSPV W2-02: prefill from the chosen company's round, on the step that asks for the company. */}
                {draft && fields.some((f) => f.k === "company") && typeof values.company === "string" && values.company !== "" ? (
                  <PrefillPanel companyId={values.company} disabled={locked} onApply={(id) => void applyPrefill(id)} applyError={prefillError} applying={prefilling} prefill={prefillBlock} fieldLabels={fieldLabels} />
                ) : null}
                {step === 11 ? <ManagedCreateSummary values={shown} /> : null}
                {step === 11 && prefillBlock ? <PrefillProvenance prefill={prefillBlock} fieldLabels={fieldLabels} /> : null}
                {step === 11 ? (
                  <ReviewStep values={shown} ctx={ctx} currency={currency} evaluation={evaluation} onChange={change} onGoToStep={goTo} onGoToField={goToField} disabled={locked} attestationText={attestationTextForType(engineSpvType(values))} fieldLabels={fieldLabels} saving={saving} />
                ) : null}
                {step === 12 || step === 13 ? <AfterCreate outcome={outcome} draft={draft} step={step} onComplete={complete} busy={creating} error={createError} /> : null}

                {createError && step === 11 ? (
                  <div className="mt-3 rounded border border-rose-300 bg-rose-50 p-2 text-sm text-rose-900" data-testid="create-error">
                    <b>{createRefused(createError) ? "The vehicle was not created." : "We could not confirm whether the vehicle was created."}</b> {createError.message ?? (createRefused(createError) ? "Please check the open items in the panel on the right and try again." : "Refresh this page: if it was created, it opens on the next screen; otherwise you can try again.")}
                    <details className="mt-1 text-[11px] text-rose-800"><summary className="cursor-pointer">Technical details (for support)</summary><div className="mt-1">Code: {createError.error}</div>{createError.detail ? <pre className="mt-1 max-h-32 overflow-auto">{JSON.stringify(createError.detail, null, 1)}</pre> : null}</details>
                  </div>
                ) : null}

                <footer className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <Button variant="outline" onClick={() => goTo(Math.max(0, step - 1))} disabled={step === 0 || step >= 12}>{step >= 1 && step <= 11 ? `Back to ${step - 1}. ${WIZARD_STEPS[step - 1].title}` : "Back"}</Button>
                  {step >= 1 && step <= 11 ? <span className="hidden text-xs text-slate-500 sm:inline">Step {step} of 11</span> : null}
                  {step < 11 ? <Button onClick={() => goTo(step + 1)} data-testid="wizard-next">Continue to {step + 1}. {WIZARD_STEPS[step + 1].title}</Button> : null}
                  {step === 11 ? (
                    <span className="flex flex-col items-end gap-1">
                      <Button onClick={create} disabled={locked || creating || !evaluation?.canCreate} data-testid="wizard-create" title={!evaluation?.canCreate ? "Resolve the required answers and hard stops first" : undefined}>{creating ? "Creating…" : "Create the vehicle"}</Button>
                      {evaluation && !evaluation.canCreate && !locked ? <span className="text-[11px] text-rose-700" data-testid="create-blocked-why">{openItemCount(evaluation)} item{openItemCount(evaluation) === 1 ? "" : "s"} still open — see "What's left" at the top of this step.</span> : null}
                    </span>
                  ) : null}
                  {step === 12 ? <Button onClick={() => setStep(13)}>What happens next</Button> : null}
                  {step === 13 && outcome?.spvId ? <Button onClick={() => navigate(`${ENGINE_PATH}?spv=${encodeURIComponent(outcome.spvId!)}&tab=config`)}>Open the vehicle</Button> : null}
                </footer>
              </main>
              <SidePanel evaluation={evaluation} values={values} ctx={ctx} currency={currency} stepIndex={step} fieldLabels={fieldLabels} onGoToStep={goTo} created={(!!draft && (draft.state === "created" || draft.state === "created_needs_attention")) || outcome?.state === "created" || outcome?.state === "created_needs_attention"} />
            </div>
          </>
        )}
      </div>
    </PartnerShell>
  );
}

/** SPVW2778 item 9 — the number of distinct things blocking Create (required answers + answers not among the offered options + hard stops + a create-body problem). */
export function openItemCount(ev: EvaluationDTO): number {
  const missing = Object.values(ev.missingByStep).reduce((n, keys) => n + keys.length, 0);
  const invalid = new Set((ev.invalidOptions ?? []).map((x) => x.k)).size;
  const bodyErrorAlone = !!ev.createBodyError && missing === 0 && ev.checks.stops.length === 0; /* same rule as the side panel and What's left */
  return missing + invalid + ev.checks.stops.length + (bodyErrorAlone ? 1 : 0);
}

function Stepper({ step, onGo, evaluation, locked, visited }: { step: number; onGo: (i: number) => void; evaluation: EvaluationDTO | null; locked: boolean; visited: ReadonlySet<number> }) {
  const pct = Math.round((Math.min(step, 11) / 11) * 100);
  const phaseCopy = useWizardGuidance(WIZARD_PHASES.map(([label]) => wizardPhaseKey(label)));
  return (
    <nav className="rounded-lg border border-slate-200 bg-white p-3" aria-label="Wizard steps" data-testid="wizard-stepper">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
        <span>{step === 0 ? "Before you start" : `Step ${Math.min(step, 11)} of 11`}{step >= 12 ? " · created" : ""}</span>
        <span>{pct}% through the questions</span>
      </div>
      <div className="mb-3 h-1.5 w-full overflow-hidden rounded bg-slate-100" aria-hidden="true"><div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} /></div>
      <ol className="flex flex-wrap gap-x-4 gap-y-2">
        {WIZARD_PHASES.map(([phase, steps]) => (
          <li key={phase} className="flex flex-wrap items-center gap-1">
            <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{phaseCopy.text(wizardPhaseKey(phase), "")}</span>
            {steps.map((i) => {
              const s = WIZARD_STEPS[i]; const miss = evaluation?.missingByStep[String(i)]?.length ?? 0;
              const stops = evaluation?.checks.stops.filter((c) => c.step === i).length ?? 0;
              const bad = evaluation?.invalidOptions?.filter((x) => x.step === i).length ?? 0;
              const done = !!evaluation && i >= 1 && i <= 10 && miss === 0 && stops === 0 && bad === 0 && i !== step && visited.has(i); /* a tick only on a step the partner has actually opened (Opus U8) */
              const tone = i === step ? "bg-slate-900 text-white" : done ? "bg-emerald-50 text-emerald-900 hover:bg-emerald-100" : "bg-slate-100 text-slate-800 hover:bg-slate-200";
              return (
                <button key={i} type="button" onClick={() => onGo(i)} disabled={locked && i < 12} aria-current={i === step ? "step" : undefined}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${tone}`} data-testid={`step-${i}`} title={miss ? `${miss} required answer${miss === 1 ? "" : "s"} still open` : stops ? "A hard stop on this step" : bad ? "An answer on this step is no longer one of the offered choices" : done ? "Nothing open on this step" : s.question}>
                  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${i === step ? "bg-white text-slate-900" : done ? "bg-emerald-600 text-white" : "bg-white text-slate-700"}`}>{done ? "✓" : i}</span>
                  {s.title}
                  {miss ? <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] text-white" title={`${miss} to answer`}>{miss}</span> : null}
                  {stops ? <span className="ml-0.5 rounded-full bg-rose-700 px-1.5 text-[10px] text-white">stop</span> : null}
                </button>
              );
            })}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** W0-08: the step's title, question and intro from the guidance records (the intro only where the source has one). */
function StepHeading({ stepId }: { stepId: string }) {
  const keys = wizardStepKeys(stepId);
  const g = useWizardGuidance([keys.title, keys.question, keys.intro]);
  return (
    <>
      <h2 className="text-xl font-semibold text-slate-900">{g.text(keys.title, "")}</h2>
      <p className="mt-0.5 text-sm text-slate-700">{g.text(keys.question, "")}</p>
      {keys.intro ? (
        <details className="mt-2 text-sm text-slate-700" data-testid="step-why">
          <summary className="cursor-pointer select-none text-sm text-sky-800">Why this step matters</summary>
          <p className="mt-1">{g.text(keys.intro, "")}</p>
        </details>
      ) : null}
    </>
  );
}

/** A JSON-list record's items; the unavailable line when it cannot be read; nothing while loading. */
function guidanceList(g: ReturnType<typeof useWizardGuidance>, key: string): string[] {
  if (g.status === "loading") return [];
  return g.structured<string[]>(key) ?? [GUIDANCE_UNAVAILABLE_TEXT];
}

function ReadyStep({ values }: { values: WizardValues }) {
  const p = pathOf(values) ?? "P2";
  /* the source lists name the groups; their sentences come from the records */
  const needKeys = ["common", p].filter((name) => SPV_WIZARD_NEEDS[name]).map(wizardNeedsKey);
  const g = useWizardGuidance(needKeys);
  const needs = needKeys.flatMap((k) => guidanceList(g, k));
  return (
    <div className="space-y-3 text-sm" data-testid="wizard-ready">
      <div className="rounded border border-slate-200 bg-slate-50 p-3">
        <h3 className="font-medium">What you will need</h3>
        <ul className="mt-1 list-disc pl-5 text-slate-700">{needs.map((n, i) => <li key={`${i}-${n}`}>{n}</li>)}</ul>
      </div>
      <div className="rounded border border-slate-200 p-3">
        <h3 className="font-medium">What this wizard does — and does not — do</h3>
        <ul className="mt-1 list-disc pl-5 text-slate-700">
          <li>Creates the vehicle on the existing engine (name, jurisdiction, currency, amounts, mandate, management fee, scope, investor discovery) with your launch sign-off, exactly as the classic form does.</li>
          <li>Records every other answer on a numbered configuration record you can edit later from the vehicle page.</li>
          <li>Builds a documents checklist and a fee schedule for your lawyer. It does <b>not</b> prepare documents, does not run a second-approver process, and does not apply preferred return or catch-up to distributions.</li>
        </ul>
      </div>
    </div>
  );
}

function CompareCardView({ id }: { id: string }) {
  const key = wizardCompareKey(id);
  const g = useWizardGuidance([key]);
  if (g.status === "loading") return null;
  const c = g.structured<{ cols: string[]; rows: string[][] }>(key);
  if (!c) return <p className="mt-3 text-xs text-slate-600" data-testid="compare-unavailable">{GUIDANCE_UNAVAILABLE_TEXT}</p>;
  return (
    <div className="mt-3 overflow-auto rounded border border-slate-200">
      <table className="w-full text-xs"><thead><tr className="bg-slate-50"><th scope="col" className="px-2 py-1" aria-label="Question" />{c.cols.map((h) => <th key={h} scope="col" className="px-2 py-1 text-left font-medium text-slate-700">{h}</th>)}</tr></thead>
        <tbody>{c.rows.map((r, i) => <tr key={i} className="border-t border-slate-100">{r.map((cell, j) => j === 0 ? <th key={j} scope="row" className="px-2 py-1 text-left font-medium text-slate-600">{cell}</th> : <td key={j} className="px-2 py-1 text-slate-700">{cell}</td>)}</tr>)}</tbody></table>
    </div>
  );
}

/** Outcome screen: keep this vehicle's answers on one of the partner's templates (PUT …/spv-templates/:id/values).
 *  Only TEMPLATE_SAFE_KEYS are kept server-side; the response says what was kept and what was dropped (identity, banking). */
function SaveToTemplate({ draft }: { draft: DraftDTO }) {
  const { toast } = useToast();
  const templates = useQuery({ queryKey: ["/api/partner/me/spv-templates", "wizard-save"], queryFn: wizardApi.listTemplates, retry: false });
  const [templateId, setTemplateId] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ kept: number; dropped: number } | null>(null);
  const live = (templates.data?.templates ?? []).filter((t) => !t.isArchived);
  if (!live.length) return null;
  return (
    <div className="rounded border border-slate-200 p-3" data-testid="wizard-save-template">
      <h3 className="font-medium">Reuse these answers</h3>
      <p className="text-slate-700">Save this vehicle's answers onto one of your SPV templates so the next vehicle starts from them. The template's engine terms (type, jurisdiction, currency, target, minimum, cap, carry) stay as set on the Templates page; identity and banking answers are never saved to a template.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select className="h-8 rounded border px-2 text-sm" value={templateId} onChange={(e) => setTemplateId(e.target.value)} data-testid="wizard-save-template-select" disabled={saving}>
          <option value="">Choose a template…</option>
          {live.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <Button size="sm" variant="outline" disabled={!templateId || saving} data-testid="wizard-save-template-go" onClick={async () => {
          setSaving(true);
          try { const r = await wizardApi.saveTemplateValues(templateId, draft.frozenValues ?? draft.values); setDone({ kept: r.kept.length, dropped: r.droppedKeys.length }); toast({ title: "Template updated", description: `${r.kept.length} answers kept${r.droppedKeys.length ? `; ${r.droppedKeys.length} not carried (identity / banking)` : ""}.` }); }
          catch (e) { const b = apiErrorBody(e); toast({ title: "The template was not updated", description: `${b.error ?? ""} ${b.message ?? ""}`.trim(), variant: "destructive" }); }
          finally { setSaving(false); }
        }}>{saving ? "Saving…" : "Save to template"}</Button>
        {done ? <span className="text-xs text-slate-600" data-testid="wizard-save-template-done">Saved: {done.kept} answers kept{done.dropped ? `, ${done.dropped} not carried` : ""}.</span> : null}
      </div>
    </div>
  );
}

/** W0-08: the timeline rows in source order, each row's words from its record. */
function TimelineRows() {
  const keys = SPV_WIZARD_TIMELINE.map((row) => wizardTimelineKey(row[0]));
  const g = useWizardGuidance(keys);
  if (g.status === "loading") return null;
  return (
    <>
      {keys.map((k) => {
        const t = g.structured<string[]>(k);
        return t
          ? <li key={k} className="grid grid-cols-[110px_1fr] gap-2"><span className="text-xs text-slate-500">{t[0]}</span><span><b>{t[1]}</b> <span className="text-xs text-slate-500">· {t[2]}</span><div className="text-xs text-slate-600">{t[3]}</div></span></li>
          : <li key={k} className="text-xs text-slate-600">{GUIDANCE_UNAVAILABLE_TEXT}</li>;
      })}
    </>
  );
}

function AfterCreate({ outcome, draft, step, onComplete, busy, error }: { outcome: CreateOutcomeDTO | null; draft: DraftDTO; step: number; onComplete: () => void; busy: boolean; error: { error?: string; message?: string } | null }) {
  const state = outcome?.state ?? draft.state;
  const spvId = outcome?.spvId ?? draft.createdSpvId ?? draft.latchedSpvId;
  return (
    <div className="space-y-3 text-sm" data-testid="wizard-after-create">
      {state === "created" ? <div className="rounded border border-emerald-300 bg-emerald-50 p-3 text-emerald-900"><b>The vehicle is created and open.</b> Your sign-off is recorded, the configuration is saved as version 1, and the documents checklist is ready on the vehicle page.</div> : null}
      {state === "created_needs_attention" ? <div className="rounded border border-amber-300 bg-amber-50 p-3 text-amber-900"><b>The vehicle exists but one step needs a look.</b> Reason: {outcome?.attentionReason ?? draft.attentionReason ?? "see the vehicle page"}. Nothing was lost; check the vehicle's Configuration tab.</div> : null}
      {state === "created_pending_config" || state === "creating" ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-amber-900">
          <b>Creation was interrupted.</b> The vehicle may already exist. Finish creating to verify and complete it — no second vehicle and no second sign-off will be made.
          <div className="mt-2"><Button size="sm" onClick={onComplete} disabled={busy} data-testid="wizard-complete">{busy ? "Finishing…" : "Finish creating"}</Button></div>
          {error ? <p className="mt-1 text-xs">{error.error} {error.message}</p> : null}
        </div>
      ) : null}
      {state === "created" ? <SaveToTemplate draft={draft} /> : null}
      {step === 12 ? (
        <div className="rounded border border-slate-200 p-3">
          <h3 className="font-medium">Investors</h3>
          <p className="text-slate-700">Invite investors from the vehicle's Investors tab exactly as today. They see the summary terms; documents only once released; they commit when they choose.</p>
          {spvId ? <a className="mt-1 inline-block text-xs underline" href={`${ENGINE_PATH}?spv=${encodeURIComponent(spvId)}&tab=lps`}>Open the Investors tab</a> : null}
        </div>
      ) : (
        <div className="rounded border border-slate-200 p-3">
          <h3 className="font-medium">What happens next</h3>
          <ol className="mt-1 space-y-1">
            <TimelineRows />
          </ol>
        </div>
      )}
    </div>
  );
}
