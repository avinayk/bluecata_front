/**
 * MSPV Wave 3 · G5 · W3-08 · /admin/mspv/console
 *
 * One page across the managed vehicles: for each vehicle the requirement, verification, filing, fee, review, term and
 * wind-down figures, and beside them the platform items (unmapped issuer identities, the retention reference, the
 * notices that a customised required-components setting was kept). It reads GET /api/admin/mspv/console and changes
 * nothing. A figure the server could not read shows the word unavailable and never a zero; every count is the figure
 * of its source screen; every sentence is a guidance record.
 */
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { RefusalNote } from "@/components/vote/RefusalNote";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { apiRequest } from "@/lib/queryClient";
import ReadUnavailable from "@/components/partner/managed/ReadUnavailable";
import { money } from "@/components/partner/managed/managedApi";
import { ReadShapeError, expectArray, expectRecord, fieldBoolean, fieldNumber, fieldOneOf, fieldString, fieldStringOrNull } from "@/components/partner/managed/readShape";

/* `sourceRefs` (fix round 1, review C4): the source rows a figure was counted from, kept from the server contract and shown under the figure. */
type Section<T> = { state: "available"; value: T; sourceRefs: string[] } | { state: "unavailable"; sourceRefs: string[] };
type Counts = Record<string, number>;

interface Requirement { subjects: number; satisfied: number; blocked: number; evaluationUnavailable: number }
interface Verification { subjectKinds: number; byResult: Counts }
interface Filing { obligations: number; byState: Counts; pendingRules: number; skipped: boolean; jobsOff: boolean }
interface Fee { charges: number; byCurrency: Array<{ currency: string; charges: number; byStatus: Counts; overdue: number; totalMinor: number }> }
interface Review { items: number; open: number; openOverdue: number; openUnassigned: number; resolved: number; dismissed: number }
interface Term { state: string; termEnd: string | null; windDownStarted: boolean; currentCycle: number | null; openItems: number }
interface WindDown { preparation: "none" | "prepared" | "completed" | "abandoned"; evaluation: { evaluatedAt: string; ready: boolean; clear: number; blocking: number; unavailable: number } | null }
interface VehicleRow {
  spvId: string; name: string; currency: string; status: string;
  requirement: Section<Requirement>; verification: Section<Verification>; filing: Section<Filing>; fee: Section<Fee>;
  review: Section<Review>; term: Section<Term>; windDown: Section<WindDown>;
}
type Retention = { state: "not_configured" } | { state: "recorded"; policyRef: unknown; version: number } | { state: "unavailable" };
interface Notice { auditId: string; recordedAt: string }
interface ConsoleJson {
  generatedAt: string;
  vehicles: { total: number; limit: number; offset: number; rows: VehicleRow[] };
  unmappedIssuerIdentities: Section<{ count: number }>;
  retention: Retention;
  notices: Section<Notice[]>;
  schedulersOff: boolean;
}

const W = "console";
const PAGE_SIZE = 25;

function counts(raw: unknown): Counts {
  const r = expectRecord(raw, W);
  for (const k of Object.keys(r)) fieldNumber(r, k, W);
  return r as Counts;
}

/** Reads a section: available with a value the reader checks, or unavailable. Anything else is an unreadable payload. */
function section<T>(raw: unknown, read: (value: unknown) => T): Section<T> {
  const r = expectRecord(raw, W);
  const state = fieldOneOf(r, "state", ["available", "unavailable"] as const, W);
  const sourceRefs = expectArray(r.sourceRefs, W).map((x) => { if (typeof x !== "string") throw new ReadShapeError(W); return x; });
  if (state === "unavailable") return { state, sourceRefs };
  return { state, value: read(r.value), sourceRefs };
}

/** A section whose value is a record of figures. */
function recordSection<T>(raw: unknown, read: (value: Record<string, unknown>) => T): Section<T> {
  return section(raw, (value) => read(expectRecord(value, W)));
}

function readVehicle(raw: unknown): VehicleRow {
  const r = expectRecord(raw, W);
  return {
    spvId: fieldString(r, "spvId", W), name: fieldString(r, "name", W), currency: fieldString(r, "currency", W), status: fieldString(r, "status", W),
    requirement: recordSection(r.requirement, (v) => ({ subjects: fieldNumber(v, "subjects", W), satisfied: fieldNumber(v, "satisfied", W), blocked: fieldNumber(v, "blocked", W), evaluationUnavailable: fieldNumber(v, "evaluationUnavailable", W) })),
    verification: recordSection(r.verification, (v) => ({ subjectKinds: fieldNumber(v, "subjectKinds", W), byResult: counts(v.byResult) })),
    filing: recordSection(r.filing, (v) => ({ obligations: fieldNumber(v, "obligations", W), byState: counts(v.byState), pendingRules: fieldNumber(v, "pendingRules", W), skipped: fieldBoolean(v, "skipped", W), jobsOff: fieldBoolean(v, "jobsOff", W) })),
    fee: recordSection(r.fee, (v) => ({
      charges: fieldNumber(v, "charges", W),
      byCurrency: expectArray(v.byCurrency, W).map((x) => {
        const c = expectRecord(x, W);
        return { currency: fieldString(c, "currency", W), charges: fieldNumber(c, "charges", W), byStatus: counts(c.byStatus), overdue: fieldNumber(c, "overdue", W), totalMinor: fieldNumber(c, "totalMinor", W) };
      }),
    })),
    review: recordSection(r.review, (v) => ({ items: fieldNumber(v, "items", W), open: fieldNumber(v, "open", W), openOverdue: fieldNumber(v, "openOverdue", W), openUnassigned: fieldNumber(v, "openUnassigned", W), resolved: fieldNumber(v, "resolved", W), dismissed: fieldNumber(v, "dismissed", W) })),
    term: recordSection(r.term, (v) => {
      const cycle = v.currentCycle;
      if (cycle !== null) fieldNumber(v, "currentCycle", W);
      return { state: fieldString(v, "state", W), termEnd: fieldStringOrNull(v, "termEnd", W), windDownStarted: fieldBoolean(v, "windDownStarted", W), currentCycle: cycle as number | null, openItems: fieldNumber(v, "openItems", W) };
    }),
    windDown: recordSection(r.windDown, (v) => {
      const preparation = fieldOneOf(v, "preparation", ["none", "prepared", "completed", "abandoned"] as const, W);
      let evaluation: WindDown["evaluation"] = null;
      if (v.evaluation !== null) {
        const e = expectRecord(v.evaluation, W);
        evaluation = { evaluatedAt: fieldString(e, "evaluatedAt", W), ready: fieldBoolean(e, "ready", W), clear: fieldNumber(e, "clear", W), blocking: fieldNumber(e, "blocking", W), unavailable: fieldNumber(e, "unavailable", W) };
      }
      return { preparation, evaluation };
    }),
  };
}

function readConsole(raw: unknown): ConsoleJson {
  const top = expectRecord(raw, W);
  if (top.ok !== true) throw new ReadShapeError(W);
  const c = expectRecord(top.console, W);
  const vehicles = expectRecord(c.vehicles, W);
  const retention = expectRecord(c.retention, W);
  const retentionState = fieldOneOf(retention, "state", ["not_configured", "recorded", "unavailable"] as const, W);
  const schedulers = expectRecord(c.schedulers, W);
  return {
    generatedAt: fieldString(c, "generatedAt", W),
    vehicles: { total: fieldNumber(vehicles, "total", W), limit: fieldNumber(vehicles, "limit", W), offset: fieldNumber(vehicles, "offset", W), rows: expectArray(vehicles.rows, W).map(readVehicle) },
    unmappedIssuerIdentities: recordSection(c.unmappedIssuerIdentities, (v) => ({ count: fieldNumber(v, "count", W) })),
    retention: retentionState === "recorded" ? { state: retentionState, policyRef: retention.policyRef, version: fieldNumber(retention, "version", W) } : { state: retentionState },
    notices: section(c.notices, (value) => expectArray(value, W).map((n) => {
      const x = expectRecord(n, W);
      return { auditId: fieldString(x, "auditId", W), recordedAt: fieldString(x, "recordedAt", W) };
    })),
    schedulersOff: fieldBoolean(schedulers, "off", W),
  };
}

const anyUnavailable = (c: ConsoleJson): boolean =>
  c.unmappedIssuerIdentities.state === "unavailable" || c.retention.state === "unavailable" || c.notices.state === "unavailable" ||
  c.vehicles.rows.some((r) => [r.requirement, r.verification, r.filing, r.fee, r.review, r.term, r.windDown].some((s) => s.state === "unavailable"));

/* The per-key counts of a section as one text, or the seeded word for none (review C7: no sentence fragment is composed here). */
const countList = (c: Counts) => (Object.keys(c).length === 0 ? "" : `; ${Object.entries(c).map(([k, n]) => `${k.replace(/_/g, " ")}: ${n}`).join(", ")}`);
/* A yes-or-no figure as the seeded sentence when true, or an empty text. */
const flag = (g: ReturnType<typeof useGuidance>, on: boolean, key: string) => (on ? `; ${guidanceBody(g, key)}` : "");

/** The rows behind one figure, read from `GET /api/admin/mspv/console/:spvId/rows/:section` (fix round 3, review C4). */
type SourceRow = { id: string; facts: Record<string, string | number | boolean | null> };
function readSourceRows(raw: unknown): Section<{ rows: SourceRow[] }> {
  const top = expectRecord(raw, W);
  if (top.ok !== true) throw new ReadShapeError(W);
  return recordSection(top.rows, (v) => ({
    rows: expectArray(v.rows, W).map((x) => {
      const r = expectRecord(x, W);
      const facts = expectRecord(r.facts, W);
      for (const value of Object.values(facts)) if (value !== null && !["string", "number", "boolean"].includes(typeof value)) throw new ReadShapeError(W);
      return { id: fieldString(r, "id", W), facts: facts as SourceRow["facts"] };
    }),
  }));
}

/** The drawer under a figure: every row it was counted from, with the stored facts of each row; unavailable is said, never emptied. */
function SourceRows({ spvId, name }: { spvId: string; name: string }) {
  const q = useQuery({
    queryKey: ["admin-mspv-console-rows", spvId, name],
    queryFn: async () => readSourceRows(await (await apiRequest("GET", `/api/admin/mspv/console/${encodeURIComponent(spvId)}/rows/${name}`)).json()),
    retry: false,
  });
  if (q.isPending) return <Skeleton className="mt-1 h-4 w-full" aria-busy="true" data-testid={`console-${spvId}-${name}-rows-loading`} />;
  if (q.isError || q.data.state === "unavailable") {
    return <p className="text-xs" data-testid={`console-${spvId}-${name}-rows-unavailable`}><GuidanceText k="console.rows.unavailable" audience="admin" /></p>;
  }
  const rows = q.data.value.rows;
  if (rows.length === 0) return <p className="text-xs" data-testid={`console-${spvId}-${name}-rows-none`}><GuidanceText k="console.rows.none" audience="admin" /></p>;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.facts)))];
  return (
    <div className="mt-1 space-y-1" data-testid={`console-${spvId}-${name}-rows`}>
      <p className="text-xs"><GuidanceText k="console.rows.what" audience="admin" /></p>
      <table className="w-full text-xs">
        <thead><tr className="text-left"><th className="pr-2">id</th>{keys.map((k) => <th key={k} className="pr-2">{k.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t" data-testid={`console-row-source-${r.id}`}>
              <td className="pr-2"><code>{r.id}</code></td>
              {keys.map((k) => <td key={k} className="pr-2">{r.facts[k] === null || r.facts[k] === undefined ? "" : String(r.facts[k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Owner configuration keys (fix round 4, LD-W3-B56): O-W3-3 recorded from the console ───────────────────────────── */
type OwnerKey = { key: string; kind: "retention_policy_ref" | "wind_down_cash_threshold_minor"; currency: string | null; value: string | number | null; version: number | null; updatedAt: string | null; sourceRef: string };
function readOwnerKeys(raw: unknown): OwnerKey[] {
  const top = expectRecord(raw, W);
  if (top.ok !== true) throw new ReadShapeError(W);
  return expectArray(top.keys, W).map((x) => {
    const r = expectRecord(x, W);
    const value = r.value;
    if (value !== null && typeof value !== "string" && typeof value !== "number") throw new ReadShapeError(W);
    const version = r.version;
    if (version !== null && typeof version !== "number") throw new ReadShapeError(W);
    return { key: fieldString(r, "key", W), kind: fieldOneOf(r, "kind", ["retention_policy_ref", "wind_down_cash_threshold_minor"] as const, W), currency: fieldStringOrNull(r, "currency", W), value, version, updatedAt: fieldStringOrNull(r, "updatedAt", W), sourceRef: fieldString(r, "sourceRef", W) };
  });
}

/** One key: its current value (or not set), one input, one save; a refusal is stated from its record; the saved version is echoed. */
function OwnerKeyRow({ k }: { k: OwnerKey }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const value = k.kind === "retention_policy_ref" ? draft : Number(draft);
      const r = await apiRequest("PUT", `/api/admin/mspv/config/${encodeURIComponent(k.key)}`, { value, expectedVersion: k.version });
      const body = expectRecord(await r.json(), W);
      return { version: fieldNumber(body, "version", W) };
    },
    onSuccess: () => { setDraft(""); void qc.invalidateQueries({ queryKey: ["admin-mspv-config"] }); void qc.invalidateQueries({ queryKey: ["/api/admin/mspv/console"] }); },
    // a refused save asks for the keys to be re-read so the current value and version shown become the server's; the draft is kept for the administrator to compare and decide (fix round 5, review R4-C2; the refusal text says to wait for the refresh, fix round 6)
    onError: () => { void qc.invalidateQueries({ queryKey: ["admin-mspv-config"] }); },
  });
  const id = k.currency ? `${k.kind}-${k.currency}` : k.kind;
  return (
    <div className="space-y-1" data-testid={`console-config-${id}`}>
      <label className="font-semibold" htmlFor={`console-config-input-${id}`}>
        {k.kind === "retention_policy_ref" ? <GuidanceText k="console.config.retention_label" audience="admin" /> : <GuidanceText k="console.config.threshold_label" audience="admin" vars={{ currency: k.currency ?? "" }} />}
      </label>
      <p className="text-xs" data-testid={`console-config-${id}-current`}>
        {k.value === null ? <GuidanceText k="console.config.not_set" audience="admin" /> : <GuidanceText k="console.config.current" audience="admin" vars={{ value: String(k.value), version: k.version ?? "", updatedAt: k.updatedAt ?? "" }} />}
      </p>
      <p className="text-xs text-muted-foreground"><code>{k.sourceRef}</code></p>
      <div className="flex gap-2">
        <Input id={`console-config-input-${id}`} value={draft} inputMode={k.kind === "retention_policy_ref" ? "text" : "numeric"} onChange={(e) => setDraft(e.target.value)} data-testid={`console-config-input-${id}`} />
        <Button type="button" size="sm" disabled={save.isPending || draft.trim() === ""} onClick={() => save.mutate()} data-testid={`console-config-save-${id}`}><GuidanceText k="console.config.save" audience="admin" fallback="Save" /></Button>
      </div>
      {save.isSuccess ? <p className="text-xs" data-testid={`console-config-${id}-saved`}><GuidanceText k="console.config.saved" audience="admin" vars={{ version: save.data.version }} /></p> : null}
      <RefusalNote error={save.error} audience="admin" testid={`console-config-${id}-refusal`} />
    </div>
  );
}

function OwnerConfiguration() {
  const q = useQuery({ queryKey: ["admin-mspv-config"], retry: false, queryFn: async () => readOwnerKeys(await (await apiRequest("GET", "/api/admin/mspv/config")).json()) });
  return (
    <div data-testid="console-config" className="space-y-3">
      <p className="font-semibold">Owner configuration</p>
      <p className="text-xs"><GuidanceText k="console.config.what" audience="admin" /></p>
      {q.isError ? <ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="console-config-unavailable" /> : null}
      {q.data?.map((k) => <OwnerKeyRow key={k.key} k={k} />)}
    </div>
  );
}

/** One table cell: the figures of an available section (a guidance sentence over the figures) or the unavailable record,
 *  followed by the source references the figure was counted from and, on request, the rows themselves (review C4). */
function Cell<T>({ spvId, name, s, children }: { spvId: string; name: string; s: Section<T>; children: (value: T) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <td className="px-2 py-1 align-top" data-testid={`console-${spvId}-${name}`}>
      <div data-testid={`console-${spvId}-${name}-figure`}>
        {s.state === "available" ? children(s.value) : <span data-testid={`console-${spvId}-${name}-unavailable`}><GuidanceText k="console.cell.unavailable" audience="admin" /></span>}
      </div>
      {s.sourceRefs.length > 0 ? (
        <ul className="mt-1 text-xs text-muted-foreground" data-testid={`console-${spvId}-${name}-sources`}>
          {s.sourceRefs.map((ref) => <li key={ref}><code>{ref}</code></li>)}
        </ul>
      ) : null}
      <Button type="button" variant="ghost" size="sm" className="h-auto p-0 text-xs" data-testid={`console-${spvId}-${name}-rows-toggle`} onClick={() => setOpen(!open)}>
        <GuidanceText k={open ? "console.rows.close" : "console.rows.open"} audience="admin" fallback={open ? "Hide the rows" : "Show the rows behind this figure"} />
      </Button>
      {open ? <SourceRows spvId={spvId} name={name} /> : null}
    </td>
  );
}

const KEYS = [
  "console.what", "console.unavailable", "console.vehicles_none", "console.retention_not_configured", "console.retention_recorded",
  "console.unmapped_identities", "console.required_components_kept", "scheduler.off",
  "console.cell.none", "console.cell.filing_skipped", "console.cell.wind_down_started", "console.cell.wind_down_not_started", "console.cell.ready", "console.cell.not_ready", "console.cell.jobs_off",
  "console.rows.open", "console.rows.close", "console.rows.what", "console.rows.none", "console.rows.unavailable",
  "console.config.what", "console.config.retention_label", "console.config.threshold_label", "console.config.not_set", "console.config.current", "console.config.save", "console.config.saved",
];

function policyRefText(ref: unknown): string {
  if (typeof ref === "string") return ref;
  if (ref && typeof ref === "object" && typeof (ref as { reference?: unknown }).reference === "string") return (ref as { reference: string }).reference;
  return JSON.stringify(ref);
}

export default function Console() {
  const page = useGuidance(KEYS, { audience: "admin" });
  const [offset, setOffset] = useState(0);
  const q = useQuery<ConsoleJson>({
    queryKey: ["/api/admin/mspv/console", offset],
    retry: false,
    queryFn: async () => readConsole(await (await apiRequest("GET", `/api/admin/mspv/console?limit=${PAGE_SIZE}&offset=${offset}`)).json()),
  });
  const view = q.isError ? undefined : q.data;
  return (
    <>
      <PageHeader title="Compliance console" description={guidanceBody(page, "console.what")} />
      <PageBody className="space-y-6">
        {q.isError ? <ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="console-read-unavailable" /> : null}
        {view ? (
          <>
            {anyUnavailable(view) ? <p className="text-sm" data-testid="console-unavailable-note"><GuidanceText k="console.unavailable" audience="admin" /></p> : null}
            {view.schedulersOff ? <p className="text-sm" data-testid="console-schedulers-off"><GuidanceText k="scheduler.off" audience="admin" fallback="Scheduled runs are switched off in this environment. A job runs only when an administrator starts it here." /></p> : null}

            <Card data-testid="console-platform">
              <CardHeader><CardTitle>Platform items</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div data-testid="console-unmapped">
                  <p className="font-semibold">Unmapped issuer identities</p>
                  {view.unmappedIssuerIdentities.state === "available"
                    ? <p><span data-testid="console-unmapped-count">{view.unmappedIssuerIdentities.value.count}</span> <GuidanceText k="console.unmapped_identities" audience="admin" /></p>
                    : <p data-testid="console-unmapped-unavailable">unavailable</p>}
                </div>
                <OwnerConfiguration />
                <div data-testid="console-retention">
                  <p className="font-semibold">Retention reference</p>
                  {view.retention.state === "not_configured" ? <p><GuidanceText k="console.retention_not_configured" audience="admin" /></p> : null}
                  {view.retention.state === "recorded"
                    ? <><p><GuidanceText k="console.retention_recorded" audience="admin" /></p><p data-testid="console-retention-ref">{policyRefText(view.retention.policyRef)} (version {view.retention.version})</p></>
                    : null}
                  {view.retention.state === "unavailable" ? <p data-testid="console-retention-unavailable">unavailable</p> : null}
                </div>
                <div data-testid="console-notices">
                  <p className="font-semibold">Required components notices</p>
                  {view.notices.state === "unavailable" ? <p data-testid="console-notices-unavailable">unavailable</p> : null}
                  {view.notices.state === "available" && view.notices.value.length > 0 ? (
                    <>
                      <p><GuidanceText k="console.required_components_kept" audience="admin" /></p>
                      <ul className="list-disc pl-5">
                        {view.notices.value.map((n) => <li key={n.auditId} data-testid={`console-notice-${n.auditId}`}>{n.recordedAt}</li>)}
                      </ul>
                    </>
                  ) : null}
                  {view.notices.state === "available" && view.notices.value.length === 0 ? <p data-testid="console-notices-none">None recorded</p> : null}
                </div>
              </CardContent>
            </Card>

            {view.vehicles.rows.length === 0 ? (
              <p className="text-sm" data-testid="console-vehicles-none"><GuidanceText k="console.vehicles_none" audience="admin" /></p>
            ) : (
              <div className="overflow-x-auto" data-testid="console-vehicles">
                <table className="w-full min-w-[72rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs">
                      <th className="px-2 sticky left-0 z-10 bg-background">Vehicle</th><th className="px-2">Requirements</th><th className="px-2">Verification</th><th className="px-2">Filings</th>
                      <th className="px-2">Fees</th><th className="px-2">Reviews</th><th className="px-2">Term</th><th className="px-2">Wind-down</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.vehicles.rows.map((r) => (
                      <tr key={r.spvId} className="border-t" data-testid={`console-row-${r.spvId}`}>
                        <td className="px-2 py-1 align-top sticky left-0 z-10 bg-background"><span className="font-semibold">{r.name}</span><br />{r.status} · {r.currency}</td>
                        <Cell spvId={r.spvId} name="requirement" s={r.requirement}>{(v) => <GuidanceText k="console.cell.requirement" audience="admin" vars={{ subjects: v.subjects, satisfied: v.satisfied, blocked: v.blocked, evaluationUnavailable: v.evaluationUnavailable }} />}</Cell>
                        <Cell spvId={r.spvId} name="verification" s={r.verification}>{(v) => <GuidanceText k="console.cell.verification" audience="admin" vars={{ subjectKinds: v.subjectKinds, byResult: countList(v.byResult) }} />}</Cell>
                        <Cell spvId={r.spvId} name="filing" s={r.filing}>
                          {(v) => <GuidanceText k="console.cell.filing" audience="admin" vars={{ obligations: v.obligations, byState: countList(v.byState), pendingRules: v.pendingRules, skipped: flag(page, v.skipped, "console.cell.filing_skipped"), jobsOff: flag(page, v.jobsOff, "console.cell.jobs_off") }} />}
                        </Cell>
                        <Cell spvId={r.spvId} name="fee" s={r.fee}>
                          {(v) => (
                            <>
                              <span><GuidanceText k="console.cell.fee" audience="admin" vars={{ charges: v.charges }} /></span>
                              {v.byCurrency.map((c) => <div key={c.currency} data-testid={`console-${r.spvId}-fee-${c.currency}`}><GuidanceText k="console.cell.fee_currency" audience="admin" vars={{ currency: c.currency, charges: c.charges, overdue: c.overdue, total: money(c.totalMinor, c.currency), byStatus: countList(c.byStatus) }} /></div>)}
                            </>
                          )}
                        </Cell>
                        <Cell spvId={r.spvId} name="review" s={r.review}>{(v) => <GuidanceText k="console.cell.review" audience="admin" vars={{ items: v.items, open: v.open, openOverdue: v.openOverdue, openUnassigned: v.openUnassigned, resolved: v.resolved, dismissed: v.dismissed }} />}</Cell>
                        <Cell spvId={r.spvId} name="term" s={r.term}>
                          {(v) => <GuidanceText k="console.cell.term" audience="admin" vars={{ state: v.state.replace(/_/g, " "), termEnd: v.termEnd ?? guidanceBody(page, "console.cell.none"), windDown: guidanceBody(page, v.windDownStarted ? "console.cell.wind_down_started" : "console.cell.wind_down_not_started"), cycle: v.currentCycle ?? guidanceBody(page, "console.cell.none"), openItems: v.openItems }} />}
                        </Cell>
                        <Cell spvId={r.spvId} name="wind-down" s={r.windDown}>
                          {(v) => (
                            <>
                              <span><GuidanceText k={`console.cell.wind_down_preparation.${v.preparation}`} audience="admin" /></span>
                              {v.evaluation ? <div data-testid={`console-${r.spvId}-wind-down-evaluation`}><GuidanceText k="console.cell.wind_down_evaluation" audience="admin" vars={{ evaluatedAt: v.evaluation.evaluatedAt, readiness: guidanceBody(page, v.evaluation.ready ? "console.cell.ready" : "console.cell.not_ready"), clear: v.evaluation.clear, blocking: v.evaluation.blocking, unavailable: v.evaluation.unavailable }} /></div> : null}
                            </>
                          )}
                        </Cell>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center gap-3 text-sm" data-testid="console-paging">
              <Button type="button" size="sm" variant="outline" disabled={view.vehicles.offset <= 0} onClick={() => setOffset(Math.max(view.vehicles.offset - PAGE_SIZE, 0))} data-testid="console-previous">Previous</Button>
              <span data-testid="console-range">{view.vehicles.rows.length === 0 ? 0 : view.vehicles.offset + 1} to {view.vehicles.offset + view.vehicles.rows.length} of {view.vehicles.total}</span>
              <Button type="button" size="sm" variant="outline" disabled={view.vehicles.offset + view.vehicles.rows.length >= view.vehicles.total} onClick={() => setOffset(view.vehicles.offset + PAGE_SIZE)} data-testid="console-next">Next</Button>
            </div>
          </>
        ) : null}
      </PageBody>
    </>
  );
}
