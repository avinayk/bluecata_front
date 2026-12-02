/* MSPV W2-01 (Phase 2): the holdings card on the vehicle's NAV tab.
   It lists every holding from the one holdings reader with its source, the issuer's ledger position for the
   vehicle, and lets the sponsor record, correct or remove a holding kept outside Capavate. Every figure is the
   stored record returned by GET /manual-holdings; explanations come from the holding.manual.* guidance records. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { formatMinor, decimalStringToMinor, currencyExponent } from "@/lib/currency";
import { describeFailure } from "@/lib/failureMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Instrument { kind: string; securityClass?: string; sharesText?: string }
interface HoldingLine {
  holdingId: string; lineageId: string; source: "deployment" | "manual"; companyId?: string; companyName: string;
  instrument: Instrument; costMinor: number; currency: string; acquiredAt: string; status: string; evidenceRef?: string;
}
interface ManualRecord {
  lineageId: string; companyName: string; crmContactId: string | null; instrument: Instrument; amountMinor: number;
  currency: string; acquiredAt: string; evidenceRef: string; status: "active" | "removed";
}
interface SameCompanyNote { lineageId: string; guidanceKey: string }
interface IssuerPosition { companyId: string; instrumentClass: string; sharesText: string; computedAt: string }
interface HoldingsResponse {
  holdings: ManualRecord[]; notes: SameCompanyNote[]; vehicleHoldings: HoldingLine[]; issuerPositions: IssuerPosition[];
}

const INSTRUMENT_KINDS = [
  { value: "equity", label: "Shares" },
  { value: "safe", label: "SAFE" },
  { value: "note", label: "Convertible note" },
  { value: "other", label: "Other" },
];

interface FormState {
  companyName: string; crmContactId: string; kind: string; securityClass: string; sharesText: string;
  amount: string; currency: string; acquiredAt: string; evidenceRef: string; reason: string;
}

function emptyForm(currency: string): FormState {
  return { companyName: "", crmContactId: "", kind: "equity", securityClass: "", sharesText: "", amount: "", currency, acquiredAt: "", evidenceRef: "", reason: "" };
}

function formFromRecord(r: ManualRecord): FormState {
  const exp = currencyExponent(r.currency);
  return {
    companyName: r.companyName, crmContactId: r.crmContactId ?? "", kind: r.instrument.kind,
    securityClass: r.instrument.securityClass ?? "", sharesText: r.instrument.sharesText ?? "",
    amount: (r.amountMinor / Math.pow(10, exp)).toFixed(exp), currency: r.currency, acquiredAt: r.acquiredAt,
    evidenceRef: r.evidenceRef, reason: "",
  };
}

/** The request body; throws when the typed amount is not an exact amount in the currency. */
function bodyFromForm(f: FormState): Record<string, unknown> {
  return {
    companyName: f.companyName,
    ...(f.crmContactId.trim() ? { crmContactId: f.crmContactId.trim() } : {}),
    instrument: { kind: f.kind, ...(f.securityClass.trim() ? { securityClass: f.securityClass.trim() } : {}), ...(f.sharesText.trim() ? { sharesText: f.sharesText.trim() } : {}) },
    amountMinor: decimalStringToMinor(f.amount, f.currency, "cost"),
    currency: f.currency.trim().toUpperCase(),
    acquiredAt: f.acquiredAt,
    evidenceRef: f.evidenceRef,
    reason: f.reason,
  };
}

function RefusalLine({ error }: { error: unknown }) {
  const key = error instanceof ApiError ? (error.payload as { guidanceKey?: string } | null)?.guidanceKey : undefined;
  /* The sentence for an amount the form cannot read is the holding.manual.amount_format record; a missing record shows the standing unavailable sentence. */
  const amountFormat = useGuidance(["holding.manual.amount_format"], { audience: "partner" });
  if (!key && amountFormat.status === "loading") return null;
  const hint = guidanceBody(amountFormat, "holding.manual.amount_format");
  return (
    <p role="alert" className="text-xs text-red-700" data-testid="manual-holding-refusal">
      {key ? <GuidanceText k={key} audience="partner" /> : describeFailure(error, "write", hint)}
    </p>
  );
}

function HoldingForm({ initial, vehicleCurrency, mode, onSubmit, onCancel, pending, error }: {
  initial: FormState; vehicleCurrency: string; mode: "record" | "correct";
  onSubmit: (f: FormState) => void; onCancel: () => void; pending: boolean; error: unknown;
}) {
  const [f, setF] = useState<FormState>(initial);
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const field = (k: keyof FormState, label: string, type = "text") => (
    <div className="space-y-1">
      <Label htmlFor={`mh-${mode}-${k}`}>{label}</Label>
      <Input id={`mh-${mode}-${k}`} type={type} value={f[k]} onChange={set(k)} data-testid={`manual-holding-${k}`} />
    </div>
  );
  const mismatch = f.currency.trim() !== "" && f.currency.trim().toUpperCase() !== vehicleCurrency.toUpperCase();
  return (
    <form
      className="space-y-2 rounded-md border p-3"
      data-testid={`manual-holding-form-${mode}`}
      onSubmit={(e) => { e.preventDefault(); onSubmit(f); }}
    >
      <p className="text-xs">
        <GuidanceText k={mode === "record" ? "holding.manual.what" : "holding.manual.correction"} audience="partner" />
      </p>
      {field("companyName", "Company name")}
      {field("crmContactId", "Contact in your CRM (optional)")}
      <div className="space-y-1">
        <Label htmlFor={`mh-${mode}-kind`}>Instrument</Label>
        <select id={`mh-${mode}-kind`} className="w-full rounded-md border px-2 py-1 text-sm" value={f.kind} onChange={set("kind")} data-testid="manual-holding-kind">
          {INSTRUMENT_KINDS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {field("securityClass", "Class of security (optional)")}
      {field("sharesText", "Number of shares or units, as written on the evidence (optional)")}
      {field("amount", "Cost")}
      {field("currency", "Currency")}
      {mismatch ? <p className="text-xs" data-testid="manual-holding-currency-mismatch"><GuidanceText k="holding.manual.currency_mismatch" audience="partner" /></p> : null}
      {field("acquiredAt", "Date acquired", "date")}
      <p className="text-xs"><GuidanceText k="holding.manual.carry_base" audience="partner" /></p>
      {field("evidenceRef", "Evidence reference")}
      <p className="text-xs"><GuidanceText k="holding.manual.evidence" audience="partner" /></p>
      {field("reason", "Reason")}
      {error ? <RefusalLine error={error} /> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending} data-testid={`manual-holding-submit-${mode}`}>
          {mode === "record" ? "Save holding" : "Save correction"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function ManualHoldingsCard({ spvId, currency, canWrite }: { spvId: string; currency: string; canWrite: boolean }) {
  const qc = useQueryClient();
  const url = `/api/partner/me/spv/${spvId}/manual-holdings`;
  const queryKey = [url];
  const q = useQuery<HoldingsResponse>({ queryKey, queryFn: async () => (await apiRequest("GET", url)).json(), retry: false });
  const [adding, setAdding] = useState(false);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [removalReason, setRemovalReason] = useState("");
  const [formError, setFormError] = useState<unknown>(null);
  const done = () => { setAdding(false); setCorrecting(null); setRemoving(null); setRemovalReason(""); setFormError(null); return qc.invalidateQueries({ queryKey }); };
  const save = useMutation({
    mutationFn: async (a: { path: string; body: Record<string, unknown> }) => (await apiRequest("POST", a.path, a.body)).json(),
    onSuccess: done,
    onError: (e) => setFormError(e),
  });
  const submit = (path: string) => (f: FormState) => {
    try { save.mutate({ path, body: bodyFromForm(f) }); } catch (e) { setFormError(e); }
  };

  /* A vehicle the viewer may not read shows nothing, the same way the term line does. */
  /* A response without the holdings list is treated the same way; the other lists default to empty. */
  if (q.isError || !q.data || !Array.isArray(q.data.vehicleHoldings)) return null;
  const data = {
    ...q.data,
    holdings: Array.isArray(q.data.holdings) ? q.data.holdings : [],
    notes: Array.isArray(q.data.notes) ? q.data.notes : [],
    issuerPositions: Array.isArray(q.data.issuerPositions) ? q.data.issuerPositions : [],
  };
  const records = new Map(data.holdings.filter((r) => r.status === "active").map((r) => [r.lineageId, r]));
  const notes = new Map(data.notes.map((n) => [n.lineageId, n.guidanceKey]));

  return (
    <section className="mt-4 space-y-3" data-testid="manual-holdings-card">
      <h3 className="text-sm font-semibold">Holdings</h3>
      {data.vehicleHoldings.length === 0 ? (
        <p className="text-xs" data-testid="manual-holdings-none"><GuidanceText k="holding.manual.none" audience="partner" /></p>
      ) : (
        <ul className="space-y-2">
          {data.vehicleHoldings.map((h) => {
            const rec = h.source === "manual" ? records.get(h.lineageId) : undefined;
            const note = notes.get(h.lineageId);
            return (
              <li key={h.holdingId} className="rounded-md border p-2 text-xs space-y-1" data-testid={`holding-${h.lineageId}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{h.companyName}</span>
                  <span data-testid={`holding-source-${h.lineageId}`}>{h.source === "manual" ? "Recorded by the sponsor" : "Invested through Capavate"}</span>
                </div>
                <div>
                  {h.instrument.securityClass ?? h.instrument.kind}
                  {h.instrument.sharesText ? `, ${h.instrument.sharesText}` : ""}
                  {`, cost ${formatMinor(h.costMinor, h.currency)}, acquired ${h.acquiredAt.slice(0, 10)}`}
                </div>
                {h.source === "manual" ? <p><GuidanceText k="holding.manual.source_label" audience="partner" /></p> : null}
                {h.evidenceRef ? <div>Evidence: {h.evidenceRef}</div> : null}
                {note ? <p data-testid={`holding-same-company-${h.lineageId}`}><GuidanceText k={note} audience="partner" /></p> : null}
                {canWrite && rec ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setFormError(null); setCorrecting(h.lineageId); setRemoving(null); }} data-testid={`holding-correct-${h.lineageId}`}>Correct</Button>
                    <Button size="sm" variant="outline" onClick={() => { setFormError(null); setRemoving(h.lineageId); setCorrecting(null); }} data-testid={`holding-remove-${h.lineageId}`}>Remove</Button>
                  </div>
                ) : null}
                {correcting === h.lineageId && rec ? (
                  <HoldingForm
                    initial={formFromRecord(rec)} vehicleCurrency={currency} mode="correct"
                    onSubmit={submit(`${url}/${h.lineageId}/corrections`)} onCancel={() => setCorrecting(null)}
                    pending={save.isPending} error={formError}
                  />
                ) : null}
                {removing === h.lineageId ? (
                  <form
                    className="space-y-2 rounded-md border p-3" data-testid="manual-holding-form-remove"
                    onSubmit={(e) => { e.preventDefault(); save.mutate({ path: `${url}/${h.lineageId}/removal`, body: { reason: removalReason } }); }}
                  >
                    <p><GuidanceText k="holding.manual.removal" audience="partner" /></p>
                    <Label htmlFor={`mh-remove-reason-${h.lineageId}`}>Reason</Label>
                    <Input id={`mh-remove-reason-${h.lineageId}`} value={removalReason} onChange={(e) => setRemovalReason(e.target.value)} data-testid="manual-holding-removal-reason" />
                    {formError ? <RefusalLine error={formError} /> : null}
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={save.isPending} data-testid="manual-holding-submit-remove">Remove holding</Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
                    </div>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <div className="space-y-1 text-xs" data-testid="issuer-positions">
        <h4 className="font-medium">Position on the company's own ledger</h4>
        {data.issuerPositions.length === 0 ? (
          <p data-testid="issuer-positions-none"><GuidanceText k="holding.manual.issuer_none" audience="partner" /></p>
        ) : (
          <ul>
            {data.issuerPositions.map((p) => (
              <li key={`${p.companyId}-${p.instrumentClass}`} data-testid={`issuer-position-${p.companyId}`}>
                {`${p.instrumentClass}: ${p.sharesText}, as computed on ${p.computedAt.slice(0, 10)}`}
              </li>
            ))}
          </ul>
        )}
      </div>
      {canWrite && !adding ? (
        <Button size="sm" onClick={() => { setFormError(null); setAdding(true); }} data-testid="manual-holding-add">Record a holding kept outside Capavate</Button>
      ) : null}
      {canWrite && adding ? (
        <HoldingForm initial={emptyForm(currency)} vehicleCurrency={currency} mode="record" onSubmit={submit(url)} onCancel={() => setAdding(false)} pending={save.isPending} error={formError} />
      ) : null}
    </section>
  );
}
