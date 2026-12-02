/**
 * SPVW2777 (v26.76.0) · renders one catalogue field. Money answers are parsed with the
 * platform's `parseWholeUnits` at input time and stored as WIRE MINOR strings; the
 * policy label (engine / recorded only / documents only / not applied / label only /
 * preview only) is always shown next to the answer so no field promises an effect it
 * does not have.
 *
 * MSPV W0-08: help parts, option labels and descriptions, and static values
 * are read from the guidance records named in client/src/lib/guidanceWizard.ts
 * (one batched read per field). Options and values that come from data
 * (companies, currencies, jurisdictions, computed amounts) render as today.
 */
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LpDiscoveryField, type LpDiscoveryValue } from "@/components/partner/LpDiscoveryField";
import { parseWholeUnits, toWireMinor, minorToWholeUnitsInput } from "@/components/partner/partnerMoneyInput";
import { WIZARD_HELP_PARTS, useWizardGuidance, wizardGuidanceVars, wizardHelpKey, wizardOptionKey, wizardValueKey, type WizardHelpPart } from "@/lib/guidanceWizard";
import { GUIDANCE_UNAVAILABLE_TEXT, GuidanceText } from "@/lib/guidance";
import { COUNTRY_OPTIONS, countryName, fieldCurrency, isCountryCode, type WizardField, type WizardValues, type WizardCtx, type WizardFieldPolicy, type WizardOption } from "@shared/spvWizardCatalogue";

/** SPVW2778 — where a Consortium Partner adds a company that is not on Capavate yet (existing page: creates the
 *  company record and invites its founder). Opened in a new tab so the draft stays where it is. */
export const ADD_COMPANY_PATH = "/collective/partner/add-portfolio-company";

/** Three short labels on the screen; the precise meaning in the hover title and in the legend above each step. */
export const POLICY_LABEL: Record<WizardFieldPolicy, { text: string; title: string }> = {
  engine: { text: "Platform applies this", title: "Written to the vehicle's engine record; the platform acts on it (name, jurisdiction, currency, amounts, the fee line, scope, discovery, sign-off)." },
  document_only: { text: "Shown to investors — you apply it", title: "Appears on the manager fee sheet investors see; the platform never charges it, so you collect it under your documents." },
  preview_only: { text: "Shown to investors — you apply it", title: "Shown on distribution previews investors see; actual payouts on the platform do not apply it." },
  not_applied: { text: "Shown to investors — you apply it", title: "Disclosed to investors; the distribution engine does not apply this term today." },
  record_only: { text: "For your records", title: "Kept on the vehicle's configuration record for your documents and reviewers. The platform does not act on it; a few policy answers (transfers, side letters, reporting, risks) are repeated on the committed investor's summary." },
  label_only: { text: "For your records", title: "Stored as a label on the vehicle; the platform does not run the corresponding process." },
};
export const POLICY_TONE: Record<WizardFieldPolicy, string> = {
  engine: "bg-emerald-50 text-emerald-800 border-emerald-200",
  document_only: "bg-sky-50 text-sky-900 border-sky-200", preview_only: "bg-sky-50 text-sky-900 border-sky-200", not_applied: "bg-sky-50 text-sky-900 border-sky-200",
  record_only: "bg-slate-50 text-slate-700 border-slate-200", label_only: "bg-slate-50 text-slate-700 border-slate-200",
};

export function PolicyChip({ policy }: { policy?: WizardFieldPolicy }) {
  if (!policy) return null;
  const p = POLICY_LABEL[policy];
  return <span title={p.title} className={`inline-block rounded border px-1.5 py-0.5 text-[11px] leading-none ${POLICY_TONE[policy]}`} data-testid={`policy-${policy}`}>{p.text}</span>;
}

interface Props {
  field: WizardField;
  values: WizardValues;
  ctx: WizardCtx;
  currency: string;
  onChange: (patch: WizardValues) => void;
  disabled?: boolean;
  missing?: boolean;
  /** SPVW2778 — re-reads Clients + Portfolio after the partner added a company in the other tab (items 5). */
  onRefreshCompanies?: () => void;
  /** SPVW2778 — the firm's address on file (Settings → Profile); shown as a one-click fill on the office address (item 2). */
  firmAddress?: { street?: string; city?: string; country?: string } | null;
  /** The wizard step the field is shown on; names the record for a static value two steps share. */
  step?: number;
}

const HELP_LEAD: Record<WizardHelpPart, string> = { what: "What it is:", why: "Why it matters:", typical: "What most people choose:", next: "What happens next:" };

const str = (x: unknown) => (x == null ? "" : String(x));

/** Searchable multi-pick over the platform country list; stores ISO alpha-2 codes. A pre-v26.77 free-text answer is
 *  shown as legacy text until the partner picks from the list (it is never rewritten silently). */
function CountriesPicker({ k, value, disabled, onChange }: { k: string; value: unknown; disabled?: boolean; onChange: (codes: string[]) => void }) {
  const [q, setQ] = useState("");
  const all: string[] = Array.isArray(value) ? (value as unknown[]).map(String).filter((x) => x.trim()) : [];
  const selected: string[] = all.filter(isCountryCode);
  /* entries that are not country codes (older free-text answers) are shown, flagged and kept until the partner removes them by hand */
  const unknown: string[] = all.filter((x) => !isCountryCode(x));
  const legacy = typeof value === "string" && value.trim() ? value.trim() : "";
  const emit = (iso: string[], keepUnknown: string[] = unknown) => onChange([...keepUnknown, ...iso]);
  const needle = q.trim().toLowerCase();
  const matches = needle ? COUNTRY_OPTIONS.filter(([code, name]) => !selected.includes(code) && (name.toLowerCase().includes(needle) || code.toLowerCase() === needle)).slice(0, 12) : [];
  return (
    <div className="space-y-2">
      {legacy ? <p className="text-xs text-amber-800" data-testid={`legacy-${k}`}>Earlier answer (typed): “{legacy}”. Pick the countries from the list below to continue.</p> : null}
      <div className="flex flex-wrap gap-1.5" data-testid={`selected-${k}`}>
        {selected.length === 0 && unknown.length === 0 ? <span className="text-xs text-slate-500">No country picked yet.</span> : null}
        {unknown.map((txt) => (
          <button type="button" key={`u-${txt}`} disabled={disabled} onClick={() => emit(selected, unknown.filter((u) => u !== txt))} title="Not in the country list — remove it and pick from the list"
            className="rounded-full border border-amber-500 bg-amber-50 px-2.5 py-1 text-xs text-amber-900 disabled:opacity-50" data-testid={`legacy-${k}-${txt}`}>{txt} (not in the list) ×</button>
        ))}
        {selected.map((code) => (
          <button type="button" key={code} disabled={disabled} onClick={() => emit(selected.filter((c) => c !== code))} title="Remove"
            className="rounded-full border border-slate-900 bg-slate-900 px-2.5 py-1 text-xs text-white disabled:opacity-50" data-testid={`chip-${k}-${code}`}>{countryName(code)} ×</button>
        ))}
      </div>
      <Input value={q} disabled={disabled} placeholder="Type a country name to add it…" onChange={(e) => setQ(e.target.value)} data-testid={`search-${k}`} />
      {matches.length ? (
        <div className="flex flex-wrap gap-1.5">
          {matches.map(([code, name]) => (
            <button type="button" key={code} disabled={disabled} onClick={() => { emit([...selected, code]); setQ(""); }}
              className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 disabled:opacity-50" data-testid={`option-${k}-${code}`}>{name}</button>
          ))}
        </div>
      ) : needle ? <p className="text-xs text-slate-500">No country matches “{q}”.</p> : null}
    </div>
  );
}

export function FieldRenderer({ field: f, values: v, ctx, currency, onChange, disabled, missing, onRefreshCompanies, firmAddress, step }: Props) {
  const id = useId();
  /* a static field shows no help box, so its help is not read */
  const helpParts = WIZARD_HELP_PARTS.filter((p) => f.type !== "static" && f.help?.[p]).map((p) => [p, wizardHelpKey(f.k, p, ctx, v)] as const);
  const optionList = f.type === "radio" || f.type === "select" || f.type === "multi" ? (f.options ?? []) : [];
  const optionKeys = new Map(optionList.map(([key, , desc]) => [key, { label: wizardOptionKey(f.k, key, "label", ctx, v), description: desc ? wizardOptionKey(f.k, key, "description", ctx, v) : null }]));
  /* the narrowed string (not a boolean) so the markup branch keeps its type */
  const htmlValue = typeof f.value === "string" && f.value.includes("<") ? f.value : null;
  const valueKey = f.type === "static" && !htmlValue ? wizardValueKey(f.k, step, ctx, v) : null;
  const g = useWizardGuidance([...helpParts.map(([, k]) => k), ...Array.from(optionKeys.values()).flatMap((o) => [o.label, o.description]), valueKey], wizardGuidanceVars(v, ctx));
  /* every help part shown today has a record; a part without one shows the unavailable line, never the source text */
  const helpText = (k: string | null) => (k ? g.text(k, "") : GUIDANCE_UNAVAILABLE_TEXT);
  const optionLabel = (key: string, text: string) => g.text(optionKeys.get(key)?.label ?? null, text);
  const optionDesc = (key: string, desc: string | undefined) => (desc ? g.text(optionKeys.get(key)?.description ?? null, desc) : desc);
  const options = optionList.map(([key, text, desc, dis]) => [key, optionLabel(key, text), optionDesc(key, desc), dis] as WizardOption);
  const label = (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium text-slate-900">{f.label}{f.req && f.type !== "static" ? <span className="text-rose-600"> *</span> : null}</label>
      <PolicyChip policy={f.policy} />
      {missing ? <span className="text-[11px] text-rose-600" data-testid={`missing-${f.k}`}>required</span> : null}
    </div>
  );
  const help = f.help ? (
    <details className="mt-1 text-xs text-slate-600">
      <summary className="cursor-pointer select-none text-sky-800">Learn more</summary>
      <div className="mt-1 space-y-1">
        {helpParts.map(([p, k]) => <p key={p}><b>{HELP_LEAD[p]}</b> {helpText(k)}</p>)}
      </div>
    </details>
  ) : null;
  const note = f.note ? <p className="mt-1 text-xs text-slate-600">{String(f.note)}</p> : null;
  const wrap = (child: React.ReactNode) => (
    <div className={`py-3 ${f.wide ? "md:col-span-2" : ""}`} data-testid={`field-${f.k}`}>
      {label}
      <div className="mt-1.5">{child}</div>
      {note}{help}
      {/* W3 G2: managed terms use the approved v2 explanation without replacing existing help. */}
      {typeof f.managedTermsGuidanceKey === "string" &&
        <p className="mt-1 text-xs"><GuidanceText k={f.managedTermsGuidanceKey} /></p>}
    </div>
  );
  const set = (val: unknown) => onChange({ [f.k]: val });
  /* SPVW2778 item 5 — the only way a company that is not on Capavate can be picked: add it through the existing page */
  const invitePara = (
    <p className="basis-full text-xs text-slate-600" data-testid={`invite-${f.k}`}>
      Don't see the company? <a href={ADD_COMPANY_PATH} target="_blank" rel="noopener noreferrer" className="text-sky-800 underline">Add it to Capavate and invite its founder</a> (opens in a new tab).
      When you're done, come back and <button type="button" className="text-sky-800 underline" disabled={disabled} onClick={() => onRefreshCompanies?.()} data-testid={`refresh-${f.k}`}>refresh this list</button>.
    </p>
  );

  switch (f.type) {
    case "static":
      return (
        <div className={`py-3 ${f.wide ? "md:col-span-2" : ""}`} data-testid={`field-${f.k}`}>
          <div className="text-sm font-medium text-slate-900">{f.xl ?? f.label}</div>
          {htmlValue ? (
            /* catalogue-authored markup (waterfall explainer); user values pass through esc() in the catalogue */
            <div className="mt-1 text-sm text-slate-700 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mt-1" dangerouslySetInnerHTML={{ __html: htmlValue }} />
          ) : (
            <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{g.text(valueKey, str(f.value))}</p>
          )}
        </div>
      );
    case "radio":
      return wrap(
        <div role="radiogroup" aria-labelledby={id} className="space-y-1.5">
          {options.map(([key, text, desc, dis]) => (
            <label key={key} className={`flex cursor-pointer items-start gap-2 rounded border p-2 ${v[f.k] === key ? "border-slate-900 bg-slate-50" : "border-slate-200"} ${dis || disabled ? "opacity-60" : ""}`}>
              <input type="radio" name={`${id}-${f.k}`} value={key} className="mt-1" checked={v[f.k] === key} disabled={!!dis || disabled} onChange={() => set(key)} />
              <span className="text-sm"><span className="font-medium text-slate-900">{text}</span>{desc ? <span className="block text-xs text-slate-600">{desc}</span> : null}</span>
            </label>
          ))}
        </div>,
      );
    case "select": {
      /* Sol W2 02: a held answer that is no longer among the offered choices (e.g. a second approver who left the team)
         stays readable in the box and is flagged; the evaluation lists it under "choose again" — it is never blanked. */
      const held = str(v[f.k]);
      const heldUnknown = !!held && !(f.options ?? []).some(([key]) => key === held);
      return wrap(
        <div>
          <select id={id} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm" value={held} disabled={disabled} onChange={(e) => set(e.target.value)}>
            {heldUnknown ? <option value={held}>{held} (no longer one of the choices)</option> : null}
            {options.map(([key, text, , dis]) => <option key={key} value={key} disabled={!!dis}>{text}</option>)}
          </select>
          {heldUnknown ? <p className="mt-1 text-xs text-amber-800" data-testid={`legacy-${f.k}`}>Held answer “{held}” is not one of the offered choices any more. Pick again from the list.</p> : null}
          {f.k === "company" ? invitePara : null /* Sol W2 03: the single-company vehicle gets the same add-and-refresh path as the pooled list */}
        </div>,
      );
    }
    case "text":
      return wrap(<Input id={id} value={str(v[f.k])} placeholder={f.ph} disabled={disabled} readOnly={f.ro} onChange={(e) => set(e.target.value)} />);
    case "textarea":
      return wrap(<Textarea id={id} value={str(v[f.k])} placeholder={f.ph} disabled={disabled} rows={3} onChange={(e) => set(e.target.value)} />);
    case "number":
      return wrap(<Input id={id} inputMode="numeric" value={str(v[f.k])} placeholder={f.ph} disabled={disabled} onChange={(e) => set(e.target.value.replace(/[^\d.-]/g, ""))} />);
    case "pct":
      return wrap(
        <div className="flex items-center gap-2">
          <Input id={id} inputMode="decimal" className="w-32" value={str(v[f.k])} placeholder={f.ph} disabled={disabled} onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))} />
          <span className="text-sm text-slate-600">%</span>
        </div>,
      );
    case "date":
      return wrap(<Input id={id} type="date" value={str(v[f.k])} disabled={disabled} onChange={(e) => set(e.target.value)} />);
    case "money": /* MSPV W2-02 (C-02): a reference minimum is entered in the round's currency from its prefill provenance */
      return wrap(<MoneyInput id={id} k={f.k} value={v[f.k]} currency={fieldCurrency(f, v, currency)} label={f.xl ?? f.label} disabled={disabled} onCommit={(wire) => set(wire)} />);
    case "feeline": {
      const basisKey = f.basisKey ? String(f.basisKey) : `${f.k}_basis`;
      const basis = str(v[basisKey] || "fixed");
      const bases = (f.bases ?? [["fixed", "Fixed amount"]]) as Array<[string, string]>;
      const isPct = basis !== "fixed";
      return wrap(
        <div className="flex flex-wrap items-center gap-2">
          {isPct ? (
            <div className="flex items-center gap-1"><Input inputMode="decimal" className="w-28" value={str(v[f.k])} disabled={disabled} onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))} /><span className="text-sm text-slate-600">%</span></div>
          ) : (
            <MoneyInput id={id} k={f.k} value={v[f.k]} currency={currency} label={f.xl ?? f.label} disabled={disabled} onCommit={(wire) => set(wire)} />
          )}
          {/* Sol W3-06 / Opus W3-O2: a basis change CLEARS the amount — a minor-unit amount is never re-read as a percent, nor a percent as money. */}
          <select className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm" value={basis} disabled={disabled} onChange={(e) => onChange({ [basisKey]: e.target.value, [f.k]: "" })}>
            {bases.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          {f.periodKey ? (
            <select className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm" value={str(v[String(f.periodKey)] || "annual_advance")} disabled={disabled} onChange={(e) => onChange({ [String(f.periodKey)]: e.target.value })}>
              <option value="annual_advance">Yearly, in advance</option><option value="annual_arrears">Yearly, in arrears</option><option value="quarterly">Quarterly</option>
            </select>
          ) : null}
          {f.nil ? <span className="text-xs text-slate-500">Enter 0 for none.</span> : null}
        </div>,
      );
    }
    case "pair": {
      const k2 = String(f.k2 ?? `${f.k}_2`);
      const [l1, l2] = f.pairLabels ?? ["Smallest", "Largest"];
      if (f.money) {
        return wrap(
          <div className="flex flex-wrap items-center gap-2">
            <MoneyInput id={id} k={f.k} value={v[f.k]} currency={currency} label={l1} disabled={disabled} onCommit={(wire) => set(wire)} />
            <span className="text-sm text-slate-500">to</span>
            <MoneyInput id={`${id}-2`} k={k2} value={v[k2]} currency={currency} label={l2} disabled={disabled} onCommit={(wire) => onChange({ [k2]: wire })} />
          </div>,
        );
      }
      /* plain-number pair (company count, borrowing % / days): never a money input */
      const [u1, u2] = f.pairUnits ?? ["", ""];
      const num = (e: React.ChangeEvent<HTMLInputElement>) => { const t = e.target.value.replace(/[^\d.]/g, ""); const i = t.indexOf("."); return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, ""); };
      return wrap(
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-sm text-slate-600"><span className="sr-only">{l1}</span>
            <Input id={id} className="w-24" inputMode="decimal" value={str(v[f.k])} disabled={disabled} aria-label={l1} onChange={(e) => set(num(e))} />{u1 && <span>{u1}</span>}</label>
          <span className="text-sm text-slate-500">to</span>
          <label className="flex items-center gap-1 text-sm text-slate-600"><span className="sr-only">{l2}</span>
            <Input id={`${id}-2`} className="w-24" inputMode="decimal" value={str(v[k2])} disabled={disabled} aria-label={l2} onChange={(e) => onChange({ [k2]: num(e) })} />{u2 && <span>{u2}</span>}</label>
        </div>,
      );
    }
    case "triple": {
      const k2 = String(f.k2 ?? `${f.k}_2`); const k3 = String(f.k3 ?? `${f.k}_3`);
      return wrap(
        <div className="flex flex-wrap items-center gap-2">
          <Input className="w-28" inputMode="decimal" value={str(v[f.k])} disabled={disabled} onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))} />
          <Input className="w-28" inputMode="decimal" value={str(v[k2])} disabled={disabled} onChange={(e) => onChange({ [k2]: e.target.value.replace(/[^\d.]/g, "") })} />
          <Input className="w-28" inputMode="decimal" value={str(v[k3])} disabled={disabled} onChange={(e) => onChange({ [k3]: e.target.value.replace(/[^\d.]/g, "") })} />
        </div>,
      );
    }
    case "multi":
    case "sectors":
    case "companies": {
      const opts: WizardOption[] = f.type === "multi" ? options : f.type === "sectors" ? ctx.sectors.map((s) => [s[0], s[1], s[2]] as WizardOption) : ctx.companies.map((c) => [c.id, c.label, c.disabled ? "not eligible" : "", !!c.disabled] as WizardOption);
      const cur: string[] = Array.isArray(v[f.k]) ? (v[f.k] as unknown[]).map(String) : [];
      const toggle = (key: string) => set(cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key]);
      return wrap(
        <div className="flex flex-wrap gap-1.5">
          {opts.length === 0 ? <span className="text-xs text-slate-500">{f.type === "companies" ? "No eligible companies yet — you can create the vehicle and link companies later." : "No options available."}</span> : null}
          {opts.map(([key, text, desc, dis]) => (
            <button type="button" key={key} disabled={!!dis || disabled} title={desc || undefined} onClick={() => toggle(key)}
              className={`rounded-full border px-2.5 py-1 text-xs ${cur.includes(key) ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800"} disabled:opacity-50`} data-testid={`chip-${f.k}-${key}`}>{text}</button>
          ))}
          {f.type === "companies" ? invitePara : null}
        </div>,
      );
    }
    case "countries":
      return wrap(<CountriesPicker k={f.k} value={v[f.k]} disabled={disabled} onChange={(codes) => set(codes)} />);
    case "risks": {
      /* SPVW2778 item 7 — ready-made statements from the admin-maintained list; retired ones stay visible only while selected */
      const cur: string[] = Array.isArray(v[f.k]) ? (v[f.k] as unknown[]).map(String) : [];
      const offered = ctx.risks.filter(([key, , state]) => state !== "retired" || cur.includes(key));
      /* Opus W2 P2: the frozen wording (`deal_risk_texts`) is aligned with the keys by position, so an edit keeps the two
         arrays in step — a removed key takes its sentence with it, an added key brings the current label. The server
         re-derives the frozen texts from the previous version on save; what is kept here only drives the note below. */
      const texts: string[] = Array.isArray(v.deal_risk_texts) ? (v.deal_risk_texts as unknown[]).map(String) : [];
      const toggle = (key: string) => {
        const i = cur.indexOf(key);
        const nextKeys = i >= 0 ? cur.filter((x) => x !== key) : [...cur, key];
        const nextTexts = texts.length === cur.length ? (i >= 0 ? texts.filter((_, j) => j !== i) : [...texts, ctx.risks.find((r) => r[0] === key)?.[1] ?? ""]) : texts;
        onChange(texts.length ? { [f.k]: nextKeys, deal_risk_texts: nextTexts } : { [f.k]: nextKeys });
      };
      return wrap(
        <div className="space-y-1.5">
          {offered.length === 0 ? <span className="text-xs text-slate-500">The risk statement list is not available right now. You can still write your own statements below.</span> : null}
          <div className="flex flex-wrap gap-1.5">
            {offered.map(([key, text, state]) => (
              <button type="button" key={key} disabled={disabled} onClick={() => toggle(key)} title={state === "retired" ? "No longer offered for new vehicles; kept because you selected it." : undefined}
                className={`rounded-full border px-2.5 py-1 text-left text-xs ${cur.includes(key) ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800"} disabled:opacity-50`} data-testid={`chip-${f.k}-${key}`}>{text}{state === "retired" ? " (no longer offered)" : ""}</button>
            ))}
          </div>
          <p className="text-xs text-slate-500">{cur.length} selected. Click a statement to add or remove it.</p>
          {(() => {
            /* on a created vehicle the record holds the wording the investor actually sees (frozen at creation); show it where the list has since changed */
            const labels = new Map(ctx.risks.map((r) => [r[0], r[1]]));
            const changed = texts.length === cur.length ? cur.map((k, i) => [k, texts[i]] as const).filter(([k, t]) => t && labels.get(k) && labels.get(k) !== t) : [];
            return changed.length ? <ul className="text-[11px] text-slate-600" data-testid="risk-frozen-wording">{changed.map(([k, t]) => <li key={k}>On this vehicle investors see: “{t}”</li>)}</ul> : null;
          })()}
        </div>,
      );
    }
    case "address": {
      /* SPVW2778 item 2 — country from the platform list (ISO code stored); street / city / region / postal stay free text
         (the platform's state and city data sets are partial — Opus preflight B3). A pre-v26.77 typed country is shown
         until the partner picks from the list. One-click fill from the firm profile when the address is empty. */
      const country = str(v.office_country);
      const legacyCountry = country && !isCountryCode(country) ? country : "";
      const empty = !str(v.office_street) && !str(v.office_city) && !country;
      const canFill = !!firmAddress && !!(firmAddress.street || firmAddress.city || firmAddress.country);
      return wrap(
        <div className="space-y-2">
          {canFill && empty && !disabled ? (
            <button type="button" className="text-xs text-sky-800 underline" data-testid="office-fill-from-profile"
              onClick={() => onChange({ office_street: firmAddress!.street ?? "", office_city: firmAddress!.city ?? "", office_country: firmAddress!.country ?? "" })}>
              Use my firm's address ({[firmAddress!.street, firmAddress!.city, isCountryCode(firmAddress!.country) ? countryName(firmAddress!.country) : firmAddress!.country].filter(Boolean).join(", ")})
            </button>
          ) : null}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <Input placeholder="Street" value={str(v.office_street)} disabled={disabled} onChange={(e) => onChange({ office_street: e.target.value })} className="md:col-span-2" />
            <Input placeholder="City" value={str(v.office_city)} disabled={disabled} onChange={(e) => onChange({ office_city: e.target.value })} />
            <Input placeholder="State / province" value={str(v.office_region)} disabled={disabled} onChange={(e) => onChange({ office_region: e.target.value })} />
            <Input placeholder="Postal code" value={str(v.office_postal)} disabled={disabled} onChange={(e) => onChange({ office_postal: e.target.value })} />
            <div>
              <select aria-label="Country" className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm" value={isCountryCode(country) ? country : ""} disabled={disabled} onChange={(e) => onChange({ office_country: e.target.value })} data-testid="office-country">
                <option value="">Country…</option>
                {COUNTRY_OPTIONS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
              {legacyCountry ? <p className="mt-1 text-xs text-amber-800" data-testid="legacy-office_country">Earlier answer (typed): “{legacyCountry}”. Pick the country from the list.</p> : null}
            </div>
          </div>
        </div>,
      );
    }
    case "lp_discovery":
      return wrap(<LpDiscoveryField idPrefix={`wiz-${f.k}`} value={(v[f.k] === "restricted" ? "restricted" : "open") as LpDiscoveryValue} disabled={disabled} onChange={(val) => set(val)} />);
    default:
      return wrap(<Input id={id} value={str(v[f.k])} disabled={disabled} onChange={(e) => set(e.target.value)} />);
  }
}

/** Whole-unit text input; commits a wire MINOR string (or "") on blur / Enter. */
export function MoneyInput({ id, k, value, currency, label, disabled, onCommit }: { id: string; k: string; value: unknown; currency: string; label: string; disabled?: boolean; onCommit: (wire: string) => void }) {
  const initial = value == null || value === "" ? "" : minorToWholeUnitsInput(String(value), currency || "USD");
  const [raw, setRaw] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [seen, setSeen] = useState(String(value ?? ""));
  if (String(value ?? "") !== seen) { setSeen(String(value ?? "")); setRaw(initial); setErr(null); }
  const commit = () => {
    if (raw.trim() === "") { setErr(null); onCommit(""); return; }
    const r = parseWholeUnits(raw, currency || "USD", { label, allowZero: true });
    if (!r.ok) { setErr(r.message); return; }
    setErr(null); onCommit(toWireMinor(r.minor));
  };
  return (
    <div className="inline-flex flex-col">
      <div className="flex items-center gap-1">
        <span className="text-xs text-slate-500">{currency || "—"}</span>
        <Input id={id} data-testid={`money-${k}`} inputMode="decimal" className="w-40" value={raw} disabled={disabled || !currency} placeholder={currency ? "0" : "choose currency first"} onChange={(e) => setRaw(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} />
      </div>
      {err ? <span className="mt-0.5 text-[11px] text-rose-600">{err}</span> : null}
    </div>
  );
}
