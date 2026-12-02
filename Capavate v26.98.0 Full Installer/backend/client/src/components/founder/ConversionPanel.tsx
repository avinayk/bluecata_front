/**
 * RL2780 · W-D — Conversion tab on a round.
 *
 * Preferred round with SAFEs / notes outstanding:
 *   1. Preview the conversion at a price per share (Mode B) or a pre-money
 *      valuation (Mode A). Every figure on screen comes from the server's
 *      engine; this component formats strings, it never calculates.
 *   2. Lock the price with the founder's typed name and confirmation.
 *   3. Record a holder's signed decision as evidence when they cannot record
 *      it themselves (most-favoured-nation; note below its qualifying minimum).
 *   4. Before closing: what the close will execute, any change since the lock,
 *      and — when that change is material — confirm it and close here.
 * Convertible-note round: the note's conversion terms (W-3) — interest rate,
 *   simple/compounded, what happens to interest, cap basis and the qualifying
 *   financing minimum. Missing terms block the priced round's close; its
 *   blockers link here.
 * Common round: explains that nothing converts in it.
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock block of the read-only mode */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AlertTriangle, CheckCircle2, Lock, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
import { formatInstantInViewerZone } from "@shared/viewerTime";

type Blocker = { code: string; message: string; nextStep?: string | null; fixPath?: string | null };
type NoteTerms = { terms: Record<string, string | null>; editable: boolean };
type ConvRow = {
  id: string; ledgerSeq: number | null; holderName: string; sourceRoundName: string | null; instrument: string;
  eligible: boolean; reason: string | null; reasonText: string | null; nextStep: string | null; blocking: boolean; fixRoundId?: string | null;
  conversionPriceDisplay: string | null; interestAccrued: string | null; convertedAmount: string | null; shares: string | null; subSeries: string | null;
  /* RL2781 S3 — recorded view only: converted, but its ledger record could not be matched. */
  provenanceMissing?: boolean;
};
type Preview = {
  asOf: string; bindingHash: string; roundClass: string; mode: string; pricePerShare: string | null; pricePerShareDisplay: string | null;
  canClose: boolean; totals: { conversionShares?: string; newMoneyShares?: string; fdPost?: string } | null;
  convertibles: ConvRow[]; blockers: Blocker[]; refusals: Array<{ code: string; text: string; nextStep: string | null }>;
  estimateNote: string | null; basisNote: string | null; poolRecorded: string[];
  /* RL2781 S8 — present when the figures can be shown but this price cannot be locked. */
  lockRefusal?: { code: string; message: string };
};
type LockView = { id: string; mode: string; pricePerShareDisplay: string | null; attestedName: string; attestedAt: string; totals: Preview["totals"] } | null;
type State = {
  roundClass: string; roundState: string; conversionEnabled: boolean; priceLocked: boolean; lock: LockView;
  elections: Array<{ id: string; sourceLedgerSeq: number; kind: string; decision: string; recordedAs: string; evidenceRef: string | null; createdAt: string }>;
  manifests: Array<{ id: string; driftClass?: string | null; createdAt?: string }>;
  preview: Preview | null;
  /* RL2781 S3 — closed round with a manifest: the figures recorded at close (stored, not recomputed). */
  recorded?: Recorded | null;
  recordedUnavailable?: boolean;
  instrument?: string | null;
  noteTerms?: NoteTerms | null;
};
type Recorded = {
  manifestId: string; closeInstant: string | null; pricePerShareDisplay: string | null; fdPre: string | null;
  totals: { conversionShares?: string; newMoneyShares?: string; fdPost?: string } | null;
  convertibles: ConvRow[]; capitalization: { S_out?: string; O_gr?: string; O_pool?: string; O_inc?: string } | null; basisNote: string | null;
};
const RECORDED_UNREADABLE = "The recorded conversion could not be read. Reload before relying on this tab.";
type ClosePreview = {
  applies: boolean; drift: { class: string; deltaBpsOfFd: string; added: string[]; removed: string[]; priceChanged: boolean } | null;
  driftHash: string | null; requiresAttestation: boolean; blockers: Blocker[];
};

/** Digit grouping for an integer string (display only; no arithmetic). */
function group(s: string | null | undefined): string {
  if (!s) return "—";
  const [i, f] = s.split(".");
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f !== undefined ? `.${f}` : "");
}

function errorText(err: unknown): { text: string; blockers: Blocker[] } {
  if (err instanceof ApiError) {
    const p = (err.payload ?? {}) as { message?: string; blockers?: Blocker[] };
    return { text: p.message ?? "The server refused this. Nothing was changed.", blockers: Array.isArray(p.blockers) ? p.blockers : [] };
  }
  return { text: "Capavate could not reach the server. Nothing was changed. Please try again.", blockers: [] };
}

function BlockerList({ items }: { items: Blocker[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-2" data-testid="conversion-blockers">
      {items.map((b, i) => (
        <li key={`${b.code}-${i}`} className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm">
          <div className="flex gap-2"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" /><span>{b.message}</span></div>
          {b.nextStep && <div className="mt-1 pl-6 text-muted-foreground">Next step: {b.nextStep}</div>}
          {b.fixPath && !(typeof window !== "undefined" && b.fixPath.split("?")[0] === window.location.pathname) && <div className="mt-1 pl-6"><Link href={b.fixPath} className="underline text-primary" data-testid={`link-fix-${b.code}`}>Go there now</Link></div>}
        </li>
      ))}
    </ul>
  );
}

function ConversionTable({ rows }: { rows: ConvRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No SAFEs or notes are outstanding.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="conversion-table">
        <thead>
          <tr className="text-left text-muted-foreground border-b">
            <th className="py-2 pr-3">Holder</th><th className="py-2 pr-3">From</th><th className="py-2 pr-3">Interest</th>
            <th className="py-2 pr-3">Converts</th><th className="py-2 pr-3">Price per share</th><th className="py-2 pr-3">Shares</th><th className="py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-b align-top">
              <td className="py-2 pr-3">{c.holderName}</td>
              <td className="py-2 pr-3">{c.provenanceMissing ? <span data-testid={`conversion-provenance-missing-${c.id}`}>{RECORDED_UNREADABLE}</span> : c.sourceRoundName ?? "—"}</td>
              <td className="py-2 pr-3">{group(c.interestAccrued)}</td>
              <td className="py-2 pr-3">{group(c.convertedAmount)}</td>
              <td className="py-2 pr-3">{c.conversionPriceDisplay ?? "—"}</td>
              <td className="py-2 pr-3">{group(c.shares)}</td>
              <td className="py-2">
                {c.eligible ? <span className="text-emerald-700">Converts{c.subSeries ? ` (${c.subSeries})` : ""}</span> : <span>{c.reasonText ?? "Does not convert"}</span>}
                {!c.eligible && c.nextStep && <div className="text-muted-foreground">Next step: {c.nextStep}</div>}
                {!c.eligible && c.fixRoundId && <Link href={`/founder/rounds/${encodeURIComponent(c.fixRoundId)}?tab=conversion`} className="underline text-primary" data-testid={`link-note-terms-${c.id}`}>Open the note's conversion terms</Link>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NOTE_CHOICES: Record<string, Array<{ value: string; label: string }>> = {
  interestKind: [{ value: "simple", label: "Simple interest" }, { value: "compounded", label: "Compounded interest" }],
  compounding: [{ value: "annual", label: "Annually" }],
  interestTreatment: [{ value: "converts", label: "Converts into shares with the principal" }, { value: "paid_in_cash", label: "Paid out in cash" }],
  capBasis: [{ value: "pre_money", label: "Before the new money (pre-money)" }, { value: "post_money", label: "After the new money (post-money)" }],
};
const NOTE_LABELS: Record<string, string> = {
  interestKind: "Interest type",
  compounding: "Compounding period (compounded interest only)",
  interestTreatment: "What happens to interest at conversion",
  capBasis: "Valuation cap is measured",
};

/** W-3 — the note's conversion terms. Values are sent as written; the server validates them. */
function NoteConversionTermsCard({ roundId, note, accessLocked = false, companyId = "" }: { roundId: string; note: NoteTerms; accessLocked?: boolean; companyId?: string }) {
  const { toast } = useToast();
  const initial = note.terms;
  const [form, setForm] = useState<Record<string, string>>(() => ({
    interestRate: initial.interestRate ?? "",
    interestKind: initial.interestKind ?? "",
    compounding: initial.compounding ?? "",
    interestTreatment: initial.interestTreatment ?? "",
    capBasis: initial.capBasis ?? "",
    qualifyingFinancingMinimum: initial.qualifyingFinancingMinimum ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const missing = [
    !initial.interestRate ? "the interest rate" : null,
    !initial.qualifyingFinancingMinimum ? "the qualifying financing minimum" : null,
  ].filter(Boolean) as string[];

  async function save() {
    setSaving(true); setErr(null);
    const body: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(form)) {
      const before = initial[k] ?? "";
      if (v.trim() !== before) body[k] = v.trim() === "" ? null : v.trim();
    }
    if (Object.keys(body).length === 0) { setSaving(false); setErr("Nothing has changed."); return; }
    try {
      await apiRequest("PATCH", `/api/founder/rounds/${encodeURIComponent(roundId)}/conversion-terms`, body);
      toast({ title: "Conversion terms saved", description: "A priced round's conversion preview now uses these terms." });
      void queryClient.invalidateQueries({ queryKey: [`/api/founder/rounds/${roundId}/conversion`] });
    } catch (e) {
      setErr(errorText(e).text);
    } finally { setSaving(false); }
  }

  return (
    <Card data-testid="note-conversion-terms">
      <CardHeader><CardTitle>Note conversion terms</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {accessLocked && <AccessLock companyId={companyId} surface="round-note-terms" variant="inline" />}
        <p className="text-muted-foreground">These terms decide how this round's notes convert when a priced preferred round closes. Enter them as written in the note.</p>
        {note.editable && missing.length > 0 && (
          <BlockerList items={[{ code: "note-terms-missing", message: `Not recorded yet: ${missing.join(", ")}.`, nextStep: "A priced round cannot close with automatic conversion until these are recorded. Fill them in below and save." }]} />
        )}
        {!note.editable && <p>Notes from this round have already converted into shares, so these terms can no longer change.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="nt-rate">Interest rate (% a year)</Label>
            <Input id="nt-rate" inputMode="decimal" value={form.interestRate} onChange={(e) => set("interestRate", e.target.value)} disabled={!note.editable} placeholder="e.g. 8" data-testid="input-note-interest-rate" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="nt-qfm">Qualifying financing minimum</Label>
            <Input id="nt-qfm" inputMode="decimal" value={form.qualifyingFinancingMinimum} onChange={(e) => set("qualifyingFinancingMinimum", e.target.value)} disabled={!note.editable} placeholder="e.g. 1000000 (0 = any equity financing)" data-testid="input-note-qualifying-minimum" />
            <p className="text-xs text-muted-foreground">In the round's currency. Enter 0 if the note converts at any equity financing.</p>
          </div>
          {(["interestKind", "compounding", "interestTreatment", "capBasis"] as const).map((k) => (
            <div key={k} className="space-y-1">
              <Label htmlFor={`nt-${k}`}>{NOTE_LABELS[k]}</Label>
              <select id={`nt-${k}`} className="w-full rounded-md border bg-background p-2" value={form[k]} onChange={(e) => set(k, e.target.value)}
                disabled={!note.editable || (k === "compounding" && form.interestKind !== "compounded")} data-testid={`select-note-${k}`}>
                <option value="">{k === "capBasis" ? "Not recorded (treated as pre-money)" : k === "interestTreatment" ? "Not recorded (interest converts)" : k === "interestKind" ? "Not recorded (treated as simple)" : "Not recorded (annually)"}</option>
                {NOTE_CHOICES[k]!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          ))}
        </div>
        {err && <p className="text-destructive" data-testid="text-note-terms-error">{err}</p>}
        {note.editable && <Button onClick={save} disabled={saving || accessLocked} data-testid="button-save-note-terms">{saving ? "Saving…" : "Save conversion terms"}</Button>}
      </CardContent>
    </Card>
  );
}

export function ConversionPanel({ roundId, founderName, accessLocked = false, companyId = "" }: { roundId: string; founderName: string; accessLocked?: boolean; companyId?: string }) {
  const { toast } = useToast();
  const key = [`/api/founder/rounds/${roundId}/conversion`];
  const state = useQuery<State>({ queryKey: key, queryFn: async () => (await apiRequest("GET", key[0]!)).json() });
  const closePv = useQuery<ClosePreview>({
    queryKey: [`/api/founder/rounds/${roundId}/conversion/close-preview`],
    queryFn: async () => (await apiRequest("GET", `/api/founder/rounds/${encodeURIComponent(roundId)}/conversion/close-preview`)).json(),
    enabled: !!state.data?.priceLocked,
  });
  const [mode, setMode] = useState<"price_given" | "solve_price">("price_given");
  const [value, setValue] = useState("");
  /* RL2781 S8 (A-D6) — the preview result and its lock refusal belong to the inputs
     that produced them: they are kept with that mode and typed value and apply only
     while both are unchanged. Editing either hides the figures and the Lock controls
     until a preview is run for the current inputs. */
  const [previewFor, setPreviewFor] = useState<{ mode: string; value: string; preview: Preview } | null>(null);
  const preview = previewFor && previewFor.mode === mode && previewFor.value === value ? previewFor.preview : null;
  const lockRefusal = preview?.lockRefusal ?? null;
  const [problem, setProblem] = useState<{ text: string; blockers: Blocker[] } | null>(null);
  const [signedName, setSignedName] = useState("");
  const [accepted, setAccepted] = useState(false);
  /* an attestation is given for one set of inputs: editing them withdraws it */
  useEffect(() => { setAccepted(false); }, [mode, value]);
  const [busy, setBusy] = useState(false);
  const [ev, setEv] = useState<{ seq: string; kind: string; decision: string; ref: string }>({ seq: "", kind: "mfn", decision: "adopt_terms", ref: "" });
  const [driftName, setDriftName] = useState("");
  const [driftOk, setDriftOk] = useState(false);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: [`/api/founder/rounds/${roundId}/conversion/close-preview`] });
    void queryClient.invalidateQueries({ queryKey: [`/api/founder/rounds/${roundId}/close-state`] });
  };
  const body = () => (mode === "price_given" ? { mode, pricePerShare: value.trim() } : { mode, preMoneyValuation: value.trim().replace(/,/g, "") });

  async function runPreview() {
    setBusy(true); setProblem(null);
    try {
      const r = await apiRequest("POST", `/api/founder/rounds/${encodeURIComponent(roundId)}/price-lock/preview`, body());
      const p = (await r.json()) as Preview;
      setPreviewFor({ mode, value, preview: p }); setAccepted(false);
    } catch (e) { setPreviewFor(null); setProblem(errorText(e)); } finally { setBusy(false); }
  }
  async function lock() {
    if (!preview) return;
    setBusy(true); setProblem(null);
    try {
      await apiRequest("POST", `/api/founder/rounds/${encodeURIComponent(roundId)}/price-lock`, {
        ...body(), asOf: preview.asOf, bindingHash: preview.bindingHash, attestation: { signedName: signedName.trim(), accepted },
      });
      toast({ title: "Price locked", description: "SAFEs and notes will convert at this price when the round closes." });
      setPreviewFor(null); refresh();
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(false); }
  }
  async function recordEvidence() {
    setBusy(true); setProblem(null);
    try {
      await apiRequest("POST", `/api/founder/rounds/${encodeURIComponent(roundId)}/conversion/elections`, {
        sourceLedgerSeq: Number(ev.seq), kind: ev.kind, decision: ev.decision, evidenceRef: ev.ref.trim(),
      });
      toast({ title: "Decision recorded", description: "The holder's decision is saved with your evidence reference." });
      setEv({ seq: "", kind: "mfn", decision: "adopt_terms", ref: "" }); refresh();
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(false); }
  }
  async function closeWithDrift() {
    const cp = closePv.data;
    if (!cp?.driftHash) return;
    setBusy(true); setProblem(null);
    try {
      await apiRequest("POST", `/api/founder/rounds/${encodeURIComponent(roundId)}/close`, {
        reason: "manual_close", conversionAttestation: { signedName: driftName.trim(), acceptDrift: driftOk, driftHash: cp.driftHash },
      });
      toast({ title: "Round closed", description: "The conversion was recorded with the close." });
      refresh();
    } catch (e) { setProblem(errorText(e)); refresh(); } finally { setBusy(false); }
  }

  if (state.isLoading) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading the conversion…</CardContent></Card>;
  if (state.isError || !state.data) {
    return (
      <Card><CardContent className="p-6 text-sm space-y-3">
        <p>The conversion could not be loaded. Nothing was changed.</p>
        <Button variant="outline" size="sm" onClick={() => state.refetch()} data-testid="button-conversion-retry"><RefreshCw className="h-4 w-4 mr-1" />Try again</Button>
      </CardContent></Card>
    );
  }
  const s = state.data;
  const closed = /^closed/.test(s.roundState);

  if (s.noteTerms) {
    return <NoteConversionTermsCard roundId={roundId} note={s.noteTerms} accessLocked={accessLocked} companyId={companyId} />;
  }

  if (s.roundClass !== "preferred") {
    return (
      <Card data-testid="conversion-panel"><CardHeader><CardTitle>Conversion</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {s.roundClass === "common"
            ? "This round issues common shares. SAFEs and notes convert only in a preferred round, so nothing converts here."
            : "SAFEs and notes convert when a priced preferred round closes. This round is not one, so there is nothing to convert here."}
        </CardContent></Card>
    );
  }

  const pv = preview ?? s.preview;
  /* RL2781 S3 — on a closed round with a manifest the recorded card replaces the current-price card. */
  const showsRecord = closed && (!!s.recorded || !!s.recordedUnavailable);
  return (
    <div className="space-y-4" data-testid="conversion-panel">
      {accessLocked && <AccessLock companyId={companyId} surface="round-conversion" variant="inline" />}
      {!s.conversionEnabled && (
        <Card><CardContent className="p-4 text-sm">Share conversion is switched off on this platform. Conversions already recorded stay on the cap table; new prices cannot be locked for conversion until it is switched back on.</CardContent></Card>
      )}

      {s.manifests.length > 0 && (
        <Card><CardContent className="p-4 text-sm flex gap-2"><CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600" />
          <span>The conversion was recorded when this round closed. The converted holdings are on the cap table.</span></CardContent></Card>
      )}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Lock className="h-4 w-4" />Conversion price</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {s.lock ? (
            <div data-testid="conversion-lock">
              <p>Locked at <strong>{s.lock.pricePerShareDisplay}</strong> per share by {s.lock.attestedName} on {new Date(s.lock.attestedAt).toLocaleString()}.</p>
              <p className="text-muted-foreground">Once investment is committed at this price, the price stands. Investments in this round are recorded with the share counts calculated at this price.</p>
            </div>
          ) : (
            <p className="text-muted-foreground">SAFEs and notes convert into shares of this round when it closes. Lock the price first: review the conversion below, then confirm it.</p>
          )}
          {!closed && s.conversionEnabled && (
            <div className="space-y-3">
              <RadioGroup value={mode} onValueChange={(v) => setMode(v as typeof mode)} className="flex flex-wrap gap-4">
                <div className="flex items-center gap-2"><RadioGroupItem value="price_given" id="cv-mode-b" data-testid="radio-mode-price" /><Label htmlFor="cv-mode-b">I know the price per share</Label></div>
                <div className="flex items-center gap-2"><RadioGroupItem value="solve_price" id="cv-mode-a" data-testid="radio-mode-premoney" /><Label htmlFor="cv-mode-a">I know the pre-money valuation</Label></div>
              </RadioGroup>
              <div className="flex gap-2 items-end">
                <div className="space-y-1">
                  <Label htmlFor="cv-value">{mode === "price_given" ? "Price per share" : "Pre-money valuation"}</Label>
                  <Input id="cv-value" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" placeholder={mode === "price_given" ? "1.20" : "40000000"} data-testid="input-conversion-value" />
                </div>
                <Button variant="outline" onClick={runPreview} disabled={busy || value.trim() === "" || accessLocked} data-testid="button-conversion-preview">Preview conversion</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {problem && (
        <Card><CardContent className="p-4 space-y-2 text-sm" data-testid="conversion-problem"><p>{problem.text}</p><BlockerList items={problem.blockers} /></CardContent></Card>
      )}

      {pv && !showsRecord && (
        <Card>
          <CardHeader><CardTitle>{preview ? "Preview" : "Conversion at the current price"}</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>Price per share: <strong>{pv.pricePerShareDisplay ?? "—"}</strong>. SAFE and note shares: <strong>{group(pv.totals?.conversionShares)}</strong>. Fully diluted after the round: <strong>{group(pv.totals?.fdPost)}</strong>.</p>
            {pv.estimateNote && <p className="text-muted-foreground">{pv.estimateNote}</p>}
            {pv.basisNote && <p className="text-muted-foreground" data-testid="conversion-basis-note">{pv.basisNote}</p>}
            <ConversionTable rows={pv.convertibles} />
            <BlockerList items={[
              ...pv.blockers.filter((b) => !(b as { convertibleId?: string | null }).convertibleId),
              ...pv.refusals.map((r) => ({ code: r.code, message: r.text, nextStep: r.nextStep })),
              ...(pv.poolRecorded.length > 0 ? [{ code: "pool", message: `An option pool is recorded: ${pv.poolRecorded.join("; ")}.`, nextStep: "In this release Capavate cannot convert SAFEs and notes automatically when the company has an option pool. Contact support to record this conversion." }] : []),
            ]} />
            {preview && !closed && (
              <div className="space-y-2 border-t pt-3">
                {lockRefusal && <p data-testid="conversion-lock-refusal">{lockRefusal.message}</p>}
                <Label htmlFor="cv-sign">Type your full name to lock this price</Label>
                <Input id="cv-sign" value={signedName} onChange={(e) => setSignedName(e.target.value)} placeholder={founderName} data-testid="input-lock-signed-name" />
                <div className="flex items-start gap-2">
                  <Checkbox id="cv-accept" checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} data-testid="checkbox-lock-accept" />
                  <Label htmlFor="cv-accept" className="font-normal">I have reviewed the price and the conversion of every SAFE and note above. I understand the final figures are calculated when the round closes.</Label>
                </div>
                <Button onClick={lock} disabled={busy || !!lockRefusal || !accepted || signedName.trim().length < 2 || accessLocked} data-testid="button-lock-price"><Lock className="h-4 w-4 mr-1" />Lock price</Button>
                <p className="text-muted-foreground">The preview expires after 30 minutes. If anything changes before you lock, preview again.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!closed && (
        <Card>
          <CardHeader><CardTitle>Record a holder's decision</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">Holders record their own decisions on their investor page. If a holder gave you a signed decision instead, record it here with a reference to the document.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ev-seq">SAFE or note</Label>
                <select id="ev-seq" className="w-full rounded-md border bg-background p-2" value={ev.seq} onChange={(e) => setEv({ ...ev, seq: e.target.value })} data-testid="select-election-source">
                  <option value="">Choose…</option>
                  {(pv?.convertibles ?? []).map((c) => <option key={c.id} value={String(c.ledgerSeq ?? "")}>{c.holderName} — {c.sourceRoundName ?? c.instrument}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ev-kind">Decision</Label>
                <select id="ev-kind" className="w-full rounded-md border bg-background p-2" value={`${ev.kind}:${ev.decision}`}
                  onChange={(e) => { const [kind, decision] = e.target.value.split(":"); setEv({ ...ev, kind: kind!, decision: decision! }); }} data-testid="select-election-decision">
                  <option value="mfn:adopt_terms">Adopt the better later terms (most-favoured-nation)</option>
                  <option value="mfn:decline">Keep own terms (most-favoured-nation)</option>
                  <option value="below_threshold:convert">Convert although the round is below the note's minimum</option>
                  <option value="below_threshold:hold">Keep the note outstanding</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-ref">Evidence reference</Label>
              <Input id="ev-ref" value={ev.ref} onChange={(e) => setEv({ ...ev, ref: e.target.value })} placeholder="e.g. Signed election letter, 3 Nov 2026" data-testid="input-election-evidence" />
            </div>
            <Button variant="outline" onClick={recordEvidence} disabled={busy || ev.seq === "" || ev.ref.trim().length < 3 || accessLocked} data-testid="button-record-election">Record decision</Button>
          </CardContent>
        </Card>
      )}

      {s.priceLocked && !closed && closePv.data?.applies && (
        <Card>
          <CardHeader><CardTitle>Before you close</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm" data-testid="conversion-close-preview">
            {closePv.data.drift?.class === "none" && <p>Nothing has changed since the price was locked. Close the round from the Close round tab.</p>}
            {closePv.data.drift?.class === "immaterial" && <p>A small change since the lock ({closePv.data.drift.deltaBpsOfFd} basis points of the fully diluted shares). Close the round from the Close round tab.</p>}
            <BlockerList items={closePv.data.blockers.filter((b) => b.code !== "conversion_drift_material")} />
            {closePv.data.requiresAttestation && (
              <div className="space-y-2">
                <p>The conversion has changed materially since the price was locked
                  {closePv.data.drift?.added.length ? `: ${closePv.data.drift.added.length} SAFE or note added` : ""}
                  {closePv.data.drift?.removed.length ? `, ${closePv.data.drift.removed.length} no longer converting` : ""}
                  {` (${closePv.data.drift?.deltaBpsOfFd ?? "?"} basis points of the fully diluted shares)`}. Review the figures above, then confirm and close.</p>
                <Label htmlFor="cv-drift-name">Type your full name</Label>
                <Input id="cv-drift-name" value={driftName} onChange={(e) => setDriftName(e.target.value)} placeholder={founderName} data-testid="input-drift-signed-name" />
                <div className="flex items-start gap-2">
                  <Checkbox id="cv-drift-ok" checked={driftOk} onCheckedChange={(v) => setDriftOk(v === true)} data-testid="checkbox-drift-accept" />
                  <Label htmlFor="cv-drift-ok" className="font-normal">I have reviewed the changes and want the round to close with the conversion shown.</Label>
                </div>
                <Button onClick={closeWithDrift} disabled={busy || !driftOk || driftName.trim().length < 2 || accessLocked} data-testid="button-close-with-drift">Confirm and close round</Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {showsRecord && (
        <Card data-testid="conversion-recorded">
          <CardHeader><CardTitle>Recorded conversion</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {s.recorded ? (
              <>
                {s.recorded.closeInstant && <p>These are the figures recorded when the round closed on {formatInstantInViewerZone(s.recorded.closeInstant)}.</p>}
                <p>Price per share: <strong>{s.recorded.pricePerShareDisplay ?? "—"}</strong>. SAFE and note shares: <strong>{group(s.recorded.totals?.conversionShares)}</strong>. Fully diluted after the round: <strong>{group(s.recorded.totals?.fdPost)}</strong>.</p>
                {s.recorded.capitalization && (
                  <p className="text-muted-foreground" data-testid="conversion-recorded-basis">
                    Fully diluted before the round: {group(s.recorded.fdPre)} ({[
                      `${group(s.recorded.capitalization.S_out)} shares outstanding`,
                      `${group(s.recorded.capitalization.O_gr)} options granted`,
                      ...(s.recorded.capitalization.O_pool && s.recorded.capitalization.O_pool !== "0" ? [`${group(s.recorded.capitalization.O_pool)} options in the unissued pool`] : []),
                      ...(s.recorded.capitalization.O_inc && s.recorded.capitalization.O_inc !== "0" ? [`${group(s.recorded.capitalization.O_inc)} option-pool top-up`] : []),
                    ].join(", ")}).
                  </p>
                )}
                {s.recorded.basisNote && <p className="text-muted-foreground" data-testid="conversion-basis-note">{s.recorded.basisNote}</p>}
                <ConversionTable rows={s.recorded.convertibles} />
              </>
            ) : (
              <p data-testid="conversion-recorded-unavailable">{RECORDED_UNREADABLE}</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default ConversionPanel;
