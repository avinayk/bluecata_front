/**
 * SPVW2777 (v26.76.0) · Review and create. Every answer grouped by step with its policy label,
 * the documents checklist preview, the fee schedule preview, the hard stops that block
 * creation, and the sign-off fields (engine attestation text is the existing one; it is
 * fetched from the existing `/api/partner/me/spv-wizard/defaults` and never re-worded here).
 *
 * MSPV W0-08: an answer chosen from a list is shown with the option's label
 * from its guidance record (one batched read for the page); a label that comes
 * from data (company, currency, jurisdiction) is shown as today.
 */
import { useMemo } from "react";
import { fieldCurrency, fieldsFor, WIZARD_STEPS, isAnswered, type WizardValues, type WizardCtx, type WizardField } from "@shared/spvWizardCatalogue";
import { formatWholeUnits } from "@/components/partner/partnerMoneyInput";
import { PolicyChip, FieldRenderer } from "./FieldRenderer";
import { countryName } from "@shared/spvWizardCatalogue";
import type { EvaluationDTO } from "./api";
import { useWizardGuidance, wizardGuidanceVars, wizardOptionKey } from "@/lib/guidanceWizard";

/** The shown label of a listed option. */
type OptionLabel = (f: WizardField, value: string, sourceLabel: string) => string;

function display(f: WizardField, v: WizardValues, currency: string, ctx: WizardCtx | undefined, optionLabel: OptionLabel): string {
  /* SPVW2778 (Sol preflight G03): the address is composed from five child answers — check them before the empty primary key */
  if (f.type === "address") return [v.office_street, v.office_city, v.office_region, v.office_postal, countryName(v.office_country)].filter(Boolean).join(", ") || "—";
  const raw = v[f.k];
  if (raw == null || raw === "" || (Array.isArray(raw) && raw.length === 0)) return "—";
  if (f.type === "countries") return Array.isArray(raw) ? raw.map((c) => countryName(c)).join(", ") : `${String(raw)} (typed earlier — pick from the list)`;
  if (f.type === "risks") { const labels = new Map((ctx?.risks ?? []).map((r) => [r[0], r[1]])); return Array.isArray(raw) ? raw.map((k) => labels.get(String(k)) ?? String(k)).join(" · ") : String(raw); }
  if (f.type === "pair") {
    const k2 = String(f.k2 ?? `${f.k}_2`);
    if (f.money) { const one = (x: unknown) => { try { return formatWholeUnits(BigInt(String(x)), currency); } catch { return String(x); } }; return `${one(raw)} – ${v[k2] ? one(v[k2]) : "—"}`; }
    const [u1, u2] = f.pairUnits ?? ["", ""];
    const plain = (x: unknown, u: string) => (x == null || x === "" ? "—" : `${String(x)}${u ? ` ${u}` : ""}`);
    return `${plain(raw, u1)} – ${plain(v[k2], u2)}`;
  }
  if (f.type === "money" || (f.type === "feeline" && String(v[`${f.k}_basis`] || "fixed") === "fixed")) {
    const shownIn = f.type === "money" ? fieldCurrency(f, v, currency) : currency; /* MSPV W2-02 (C-02): a reference minimum in the round's currency */
    const one = (x: unknown) => { try { return formatWholeUnits(BigInt(String(x)), shownIn); } catch { return String(x); } };
    return one(raw);
  }
  if (f.type === "feeline" || f.type === "pct") return `${raw}%`;
  if (Array.isArray(raw)) {
    const opts = new Map((f.options ?? []).map((o) => [o[0], o[1]]));
    return raw.map((x) => { const label = opts.get(String(x)); return label == null ? String(x) : optionLabel(f, String(x), label); }).join(", ");
  }
  const opt = (f.options ?? []).find((o) => o[0] === raw);
  if (opt) return optionLabel(f, opt[0], opt[1]);
  /* a stored answer that is no longer one of the offered choices is shown as stored, never blank, with a plain note (v26.76.1) */
  return f.options && f.options.length ? `${String(raw)} (no longer offered — choose again)` : String(raw);
}

/** SPVW2778 item 9 — everything that still blocks Create, in plain words, each with a jump to the step and field. */
export function WhatsLeft({ evaluation, fieldLabels, onGoToStep, onGoToField, saving }: {
  evaluation: EvaluationDTO | null; fieldLabels: Record<string, string>; onGoToStep: (i: number) => void; onGoToField?: (i: number, k: string) => void; saving?: string;
}) {
  if (!evaluation || saving === "saving" || saving === "dirty") return <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" data-testid="whats-left-loading">Checking your answers…</div>;
  /* Sol W2 05: after a failed or conflicting save the list below describes the LAST SAVED answers, not what is on the screen */
  if (saving === "error" || saving === "conflict") return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="whats-left-unsaved">
      <b>{saving === "conflict" ? "This draft changed in another tab." : "Your latest answers are not saved."}</b> {saving === "conflict" ? "Reload the page to continue from the latest saved answers; the check runs again after that." : "The check below only covers what was saved. Fix the save problem (see the message at the top), then this list refreshes."}
    </div>
  );
  const stepName = (i: number) => `${i}. ${WIZARD_STEPS[i]?.title ?? ""}`;
  const missing = Object.entries(evaluation.missingByStep).flatMap(([s, keys]) => keys.map((k) => ({ step: Number(s), k })));
  const invalid = Array.from(new Map((evaluation.invalidOptions ?? []).map((x) => [x.k, x])).values());
  const stops = evaluation.checks.stops;
  /* the body error ("the engine body cannot be built yet") repeats a missing answer or a stop while those exist; it is
     listed — and counted — only when it is the sole reason, exactly as the side panel does, so the two counts agree */
  const bodyErrorAlone = !!evaluation.createBodyError && missing.length === 0 && stops.length === 0;
  const total = missing.length + invalid.length + stops.length + (bodyErrorAlone ? 1 : 0);
  if (total === 0) return (
    <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900" data-testid="whats-left-clear">
      <b>Everything needed is in place.</b> Check the summary below, then click <b>Create the vehicle</b> at the bottom of this page.
    </div>
  );
  const jump = (i: number, k?: string) => (k && onGoToField ? onGoToField(i, k) : onGoToStep(i));
  return (
    <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900" data-testid="whats-left">
      <b>{total} thing{total === 1 ? "" : "s"} to finish before you can create the vehicle.</b>
      <p className="mt-0.5 text-xs text-rose-800">The Create button stays grey until this list is empty. Each line takes you to the exact question; unanswered questions are outlined in red on their step.</p>
      {missing.length ? (<>
        <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-rose-800">Required answers still open</div>
        <ul className="mt-1 list-disc pl-5">{missing.map(({ step, k }) => <li key={`m-${k}`}>{fieldLabels[k] ?? k} <span className="text-rose-700">(step {stepName(step)})</span> <button type="button" className="underline" onClick={() => jump(step, k)} data-testid={`goto-${k}`}>Go to it</button></li>)}</ul>
      </>) : null}
      {invalid.length ? (<>
        <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-rose-800">Answers that need to be chosen again</div>
        <ul className="mt-1 list-disc pl-5">{invalid.map((x) => <li key={`i-${x.k}`}>{fieldLabels[x.k] ?? x.k} — “{Array.isArray(x.value) ? x.value.join(", ") : String(x.value)}” is no longer one of the offered choices <span className="text-rose-700">(step {stepName(x.step)})</span> <button type="button" className="underline" onClick={() => jump(x.step, x.k)} data-testid={`goto-${x.k}`}>Go to it</button></li>)}</ul>
      </>) : null}
      {stops.length ? (<>
        <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-rose-800">Hard stops (the rules do not allow this combination)</div>
        <ul className="mt-1 list-disc pl-5" data-testid="review-stops">{stops.map((c) => <li key={c.code}>{c.text} <button type="button" className="underline" onClick={() => onGoToStep(c.step)}>Go to it</button> <span className="text-rose-700">(step {stepName(c.step)})</span></li>)}</ul>
      </>) : null}
      {bodyErrorAlone ? (<>
        <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-rose-800">Something the platform cannot accept yet</div>
        <p className="mt-1" data-testid="review-body-error">{evaluation.createBodyError!.message}</p>
      </>) : null}
    </div>
  );
}

/** SPVW2778 item 9 — what actually happens after Create, in the engine's own terms (status "open", invite-only until listed; nothing sent). */
export function AfterCreateGuide() {
  return (
    <details className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950" data-testid="after-create-guide">
      <summary className="cursor-pointer select-none font-semibold">What happens when you click "Create the vehicle"</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs">
        <li><b>The vehicle is created</b> on your Vehicles list with the status <b>Open</b> (open for commitments). The name, jurisdiction, currency, amounts, fee line and sign-off are written to the platform and cannot be changed in this wizard afterwards.</li>
        <li><b>Capavate's launch fee is recorded.</b> If a launch-fee band applies to your firm, the fee for this vehicle is added to your Billing page (Account → Billing) at creation. The amount comes from the fee schedule on file; if no band is set, nothing is charged at creation — Capavate can set a band and charge it later, and it would then appear on the same Billing page.</li>
        <li><b>Your other answers are saved</b> on the vehicle's <b>Configuration</b> tab as version 1 — fee schedule lines, policies, risk statements, the office address and the regulatory basis. You can edit those there later.</li>
        <li><b>The documents checklist is created</b> from your answers. Nothing is uploaded yet: on the Configuration tab you upload each document or pick one already on the vehicle. Optional documents can be marked "not needed" with a reason; must-have documents cannot. Your lawyer still prepares the legal documents.</li>
        <li><b>Who can see it:</b> only investors you invite. They see the summary terms; they see documents only once you release them. Showing it on the Collective listing (if you chose that scope) goes through a listing review by the chapter admin; until that approval the vehicle stays invite-only.</li>
        <li><b>Nothing is sent.</b> Clicking Create sends no invitations and no emails to investors. You invite investors from the vehicle when you are ready.</li>
        <li>If something fails half-way, the wizard shows a "Finish creating" button. It checks what already exists and completes the remaining step; no second vehicle and no second sign-off are made.</li>
      </ol>
    </details>
  );
}

export function ReviewStep({ values, ctx, currency, evaluation, onChange, onGoToStep, onGoToField, disabled, attestationText, fieldLabels, saving }: {
  values: WizardValues; ctx: WizardCtx; currency: string; evaluation: EvaluationDTO | null;
  onChange: (patch: WizardValues) => void; onGoToStep: (i: number) => void; onGoToField?: (i: number, k: string) => void; disabled?: boolean; attestationText: string | null;
  fieldLabels?: Record<string, string>; saving?: string;
}) {
  const groups = useMemo(() => WIZARD_STEPS.filter((s) => s.index >= 1 && s.index <= 9).map((s) => ({ step: s, fields: fieldsFor(s.index, values, ctx).filter((f) => f.type !== "static") })), [values, ctx]);
  const reviewFields = useMemo(() => fieldsFor(11, values, ctx), [values, ctx]);
  /* the record key of every answered listed option on the page, read in one batch */
  const answeredOptionKeys = useMemo(() => {
    const out: string[] = [];
    for (const { fields } of groups) for (const f of fields) {
      if (!f.options?.length) continue;
      const raw = values[f.k];
      for (const x of Array.isArray(raw) ? raw : [raw]) {
        if (x == null || x === "" || !f.options.some((o) => o[0] === String(x))) continue;
        const k = wizardOptionKey(f.k, String(x), "label", ctx, values);
        if (k) out.push(k);
      }
    }
    return out;
  }, [groups, values, ctx]);
  const g = useWizardGuidance(answeredOptionKeys, wizardGuidanceVars(values, ctx));
  const optionLabel: OptionLabel = (f, value, sourceLabel) => g.text(wizardOptionKey(f.k, value, "label", ctx, values), sourceLabel);
  return (
    <div className="space-y-6" data-testid="wizard-review">
      {!disabled ? <WhatsLeft evaluation={evaluation} fieldLabels={fieldLabels ?? {}} onGoToStep={onGoToStep} onGoToField={onGoToField} saving={saving} /> : null}
      <AfterCreateGuide />
      {groups.map(({ step, fields }) => (
        <section key={step.id} className="rounded-lg border border-slate-200 bg-white">
          <header className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <h3 className="text-sm font-semibold text-slate-900">{step.index}. {step.title}</h3>
            <button type="button" className="text-xs text-slate-600 underline" onClick={() => onGoToStep(step.index)} disabled={disabled}>Edit</button>
          </header>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-1 px-3 py-2 md:grid-cols-2">
            {fields.map((f) => (
              <div key={f.k} className="flex items-start justify-between gap-2 border-b border-dashed border-slate-100 py-1 text-xs">
                <dt className="text-slate-600">{f.xl ?? f.label} <PolicyChip policy={f.policy} /></dt>
                <dd className={`text-right ${!isAnswered(values, f) && f.req ? "text-rose-600" : "text-slate-900"}`}>{display(f, values, currency, ctx, optionLabel)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      {evaluation ? (
        <section className="rounded-lg border border-slate-200 bg-white p-3">
          <h3 className="text-sm font-semibold text-slate-900">Fee schedule (document schedule)</h3>
          <p className="text-xs text-slate-600">Only the set-up fee / profit share row is applied by the platform's fee engine; the other lines are recorded for your documents.</p>
          <table className="mt-2 w-full text-xs"><tbody>
            {evaluation.feeLines.map((l) => (
              <tr key={l.code} className="border-t border-slate-100"><td className="py-1 text-slate-700">{l.code} · {l.label}</td><td className="py-1 text-right">{l.amountState === "unknown" ? "Not on record" : l.amountState === "explicit_zero" ? "None" : l.rateBps != null ? `${l.rateBps / 100}% (${l.basis.replace(/_/g, " ")})` : `${l.currency ?? currency} ${formatWholeUnits(BigInt(l.fixedAmountMinor ?? 0), l.currency ?? currency)}`}</td><td className="py-1 pl-2 text-right">{l.engine ? <PolicyChip policy="engine" /> : <PolicyChip policy="document_only" />}</td></tr>
            ))}
          </tbody></table>
          <h3 className="mt-4 text-sm font-semibold text-slate-900">Documents checklist (created with the vehicle)</h3>
          <ul className="mt-1 grid grid-cols-1 gap-1 text-xs md:grid-cols-2">
            {evaluation.docRows.map((r) => <li key={r.code} className="flex items-start gap-2"><span className={`mt-0.5 inline-block h-2 w-2 rounded-full ${r.source === "na" ? "bg-slate-300" : r.mustHave ? "bg-rose-400" : "bg-amber-300"}`} /><span><span className="text-slate-800">{r.label}</span> <span className="text-slate-500">· {r.source === "na" ? "not needed" : r.mustHave ? "must-have" : r.when}</span></span></li>)}
          </ul>
        </section>
      ) : null}
      <section className="rounded-lg border border-slate-300 bg-slate-50 p-3" data-testid="wizard-signoff">
        <h3 className="text-sm font-semibold text-slate-900">Launch sign-off</h3>
        {attestationText ? <p className="mt-1 whitespace-pre-line rounded border border-slate-200 bg-white p-2 text-xs text-slate-800" data-testid="attestation-text">{attestationText}</p> : <p className="mt-1 text-xs text-slate-600">Attestation text is loading from the platform…</p>}
        <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
          {reviewFields.map((f) => <FieldRenderer key={f.k} field={f} values={values} ctx={ctx} currency={currency} onChange={onChange} disabled={disabled} step={11} />)}
        </div>
      </section>
    </div>
  );
}
