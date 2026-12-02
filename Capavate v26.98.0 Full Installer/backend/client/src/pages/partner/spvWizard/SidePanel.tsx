/**
 * SPVW2777 (v26.76.0) · right-hand panel: live checks (stop / warning / info), what is still
 * required, the investor example ("if the investment doubles") and the step copy.
 *
 * MSPV W0-08: the glossary terms and definitions are read from the guidance
 * records wizard.glossary.<term>; the source list gives the order only.
 */
import type { EvaluationDTO } from "./api";
import type { WizardValues, WizardCtx } from "@shared/spvWizardCatalogue";
import { effCarry, moneyFmt, fmt } from "@shared/spvWizardCatalogue";
import { SPV_WIZARD_GLOSSARY } from "./spvWizardCopy";
import { useWizardGuidance, wizardGlossaryKey } from "@/lib/guidanceWizard";

export function SidePanel({ evaluation, values, ctx, currency, stepIndex, fieldLabels, onGoToStep, created = false }: { evaluation: EvaluationDTO | null; values: WizardValues; ctx: WizardCtx; currency: string; stepIndex: number; fieldLabels: Record<string, string>; onGoToStep?: (i: number) => void; created?: boolean }) {
  const ev = evaluation;
  const stops = ev?.checks.stops ?? []; const warnings = ev?.checks.warnings ?? []; const info = ev?.checks.info ?? [];
  const missing = ev ? Object.entries(ev.missingByStep) : [];
  /* The create-body error (the engine body cannot be built yet) is shown only when it is the sole reason: while answers are still missing or a stop is listed, it merely repeats one of them. */
  const bodyErrorAlone = !!ev?.createBodyError && missing.length === 0 && stops.length === 0;
  const openCount = missing.reduce((n, [, keys]) => n + keys.length, 0) + stops.length + (ev?.invalidOptions?.length ?? 0) + (bodyErrorAlone ? 1 : 0); /* every item listed below is counted (Opus U9) */
  const Step = ({ i }: { i: number | string }) => onGoToStep
    ? <button type="button" className="text-sky-800 underline-offset-2 hover:underline" onClick={() => onGoToStep(Number(i))}>Step {i}</button>
    : <span className="text-slate-500">Step {i}</span>;
  return (
    <aside className="space-y-4 text-sm" data-testid="wizard-side-panel">
      {created ? (
        /* SPVW2778: once the vehicle exists there is nothing left "to finish before you can create"; answers that are no
           longer offered are a Configuration-tab matter, so the panel says so instead of listing stale to-dos */
        <section className="rounded-lg border border-slate-200 bg-white p-3" data-testid="side-created-note">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vehicle created</h3>
          <p className="mt-1 text-slate-700">The answers below are the record at creation. Record-only answers can be changed on the vehicle's Configuration tab; engine terms stay as created.</p>
        </section>
      ) : (
      <section className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">To finish before you can create{openCount ? ` (${openCount})` : ""}</h3>
        {stops.map((c) => <Check key={c.code} tone="stop" text={c.text} step={c.step} onGoToStep={onGoToStep} />)}
        {missing.length === 0 && stops.length === 0 && !(ev?.invalidOptions?.length) && !ev?.createBodyError ? <p className="mt-1 text-emerald-700" data-testid="required-complete">All required answers are in.</p> : null}
        {bodyErrorAlone ? <Check tone="stop" text={ev!.createBodyError!.message} step={11} onGoToStep={onGoToStep} /> : null}
        {missing.length ? (
          <ul className="mt-1 space-y-1">
            {missing.map(([step, keys]) => <li key={step}><Step i={step} />: {keys.map((k) => fieldLabels[k] ?? k).join(", ")}</li>)}
          </ul>
        ) : null}
        {ev && ev.invalidOptions && ev.invalidOptions.length ? (
          <ul className="mt-2 space-y-0.5 text-rose-700" data-testid="invalid-options">
            {ev.invalidOptions.map((x) => <li key={`${x.k}-${String(x.value)}`}><Step i={x.step} />: {fieldLabels[x.k] ?? x.k} — "{String(x.value)}" is no longer one of the offered choices; choose again.</li>)}
          </ul>
        ) : null}
        {ev && ev.recommendedMissing.length ? <p className="mt-2 text-xs text-slate-500">Good to have (not blocking): {ev.recommendedMissing.map((k) => fieldLabels[k] ?? k).join(", ")}</p> : null}
      </section>
      )}
      <section className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Heads-up</h3>
        {warnings.length === 0 && info.length === 0 ? <p className="mt-1 text-slate-600">Nothing to flag yet.</p> : null}
        {warnings.map((c) => <Check key={c.code} tone="warning" text={c.text} step={c.step} onGoToStep={onGoToStep} />)}
        {info.map((c) => <Check key={c.code} tone="info" text={c.text} step={c.step} onGoToStep={onGoToStep} />)}
      </section>
      {stepIndex >= 5 ? <InvestorExample values={values} currency={currency} ctx={ctx} /> : null}
      <details className="rounded-lg border border-slate-200 bg-white p-3" data-testid="wizard-glossary">
        <summary className="cursor-pointer select-none text-xs font-semibold uppercase tracking-wide text-slate-500">Glossary — the terms used here</summary>
        <WizardGlossaryList />
      </details>
    </aside>
  );
}

/** The side-panel glossary in source order; a term whose record cannot be read keeps its name and shows the unavailable line. */
function WizardGlossaryList() {
  const terms = Object.keys(SPV_WIZARD_GLOSSARY);
  const g = useWizardGuidance(terms.map(wizardGlossaryKey));
  return (
    <dl className="mt-2 max-h-72 space-y-1 overflow-auto">
      {terms.map((term) => {
        const key = wizardGlossaryKey(term);
        return <div key={term}><dt className="font-medium text-slate-800">{g.record(key)?.title ?? term}</dt><dd className="text-xs text-slate-600">{g.text(key, "")}</dd></div>;
      })}
    </dl>
  );
}

function Check({ tone, text, step, onGoToStep }: { tone: "stop" | "warning" | "info"; text: string; step: number; onGoToStep?: (i: number) => void }) {
  const cls = tone === "stop" ? "border-rose-300 bg-rose-50 text-rose-900" : tone === "warning" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-sky-200 bg-sky-50 text-sky-900";
  const word = tone === "stop" ? "Must fix" : tone === "warning" ? "Check this" : "Good to know";
  return (
    <div className={`mt-1.5 rounded border p-2 text-xs ${cls}`} data-testid={`check-${tone}`}>
      <b>{word}</b> {onGoToStep ? <button type="button" className="text-[10px] underline-offset-2 opacity-80 hover:underline" onClick={() => onGoToStep(step)}>step {step}</button> : <span className="text-[10px] opacity-70">(step {step})</span>}
      <div>{text}</div>
    </div>
  );
}

/** Illustration only. Shows what the recorded terms would do to one investor's cheque if the investment doubled. */
export function InvestorExample({ values: v, currency, ctx }: { values: WizardValues; currency: string; ctx: WizardCtx }) {
  const exMajor = ctx.exampleMajor; const minor = exMajor * 100;
  const carry = effCarry(v);
  const m1 = Number(v.m1) || 0; const target = Number(v.target) || 0;
  const setupShare = target > 0 ? Math.round((m1 * minor) / target) : 0;
  const invested = minor - setupShare;
  const proceeds = invested * 2; const profit = proceeds - invested;
  const pref = Number(v.pref) || 0;
  const mgrShare = Math.round(profit * (carry / 100));
  const investorGets = proceeds - mgrShare;
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-3" data-testid="investor-example">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">If the investment doubles</h3>
      <p className="mt-1 text-xs text-slate-600">What one investor putting in {currency} {fmt(exMajor)} would get back if the investment doubled, using the fees you entered.{pref ? ` The ${pref}% preferred return is not applied in this simple example.` : ""}</p>
      <table className="mt-2 w-full text-xs"><tbody>
        <tr><td className="py-0.5 text-slate-600">Share of set-up fee</td><td className="text-right">{moneyFmt(currency, setupShare)}</td></tr>
        <tr><td className="py-0.5 text-slate-600">Invested</td><td className="text-right">{moneyFmt(currency, invested)}</td></tr>
        <tr><td className="py-0.5 text-slate-600">Proceeds (×2)</td><td className="text-right">{moneyFmt(currency, proceeds)}</td></tr>
        <tr><td className="py-0.5 text-slate-600">Manager profit share ({carry}%)</td><td className="text-right">{moneyFmt(currency, mgrShare)}</td></tr>
        <tr className="font-medium"><td className="py-0.5">Investor receives</td><td className="text-right">{moneyFmt(currency, investorGets)}</td></tr>
      </tbody></table>
    </section>
  );
}
