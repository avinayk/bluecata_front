/**
 * SPVW2777 · W3 — the vehicle's "Configuration" tab (v26.76.0).
 *
 * What it shows, all read from the server (nothing computed from a local copy):
 *   1. the configuration on record (version N, who/when, changed-after-sign-off flag, version list);
 *   2. an editor for the NON-engine answers (the catalogue's record-only / applied-by-platform keys);
 *      engine-bound answers are shown read-only with a pointer to their existing tab, and the server
 *      refuses them anyway (422 CONFIG_ENGINE_BOUND_KEY);
 *   3. the fee lines M1–M8 (M1 is the engine's own management-fee row; the rest are configuration);
 *   4. the documents checklist — attach a document already registered on the Documents tab, or mark a
 *      row "not applicable" where the catalogue allows it (must-haves never);
 *   5. readiness — must-haves and advisories with who controls each.
 *
 * A vehicle created with the classic form has no configuration on record: the tab says so plainly and
 * lets the GP start one by saving any answer (version 1 records every answer shown — the catalogue defaults plus the edit — so the record equals the screen; Opus W3-O4).
 *
 * Money is only ever shown with its currency code (W6c · D1) through the shared `formatMinor`.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { formatMinor } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { FieldRenderer } from "@/pages/partner/spvWizard/FieldRenderer";
import { wizardApi } from "@/pages/partner/spvWizard/api";
import { useCompanySectorTaxonomy } from "@/lib/companyTaxonomy";
import { SPV_RISK_NAMESPACE } from "@shared/companyTaxonomy";
import {
  ENGINE_BOUND_KEYS, fieldsFor, makeCtx, WIZARD_DEFAULTS, type WizardCtx, type WizardField, type WizardValues,
} from "@shared/spvWizardCatalogue";
import { SPV_WIZARD_STEP_COPY } from "@/pages/partner/spvWizard/spvWizardCopy";
import { useWizardGuidance, wizardStepKeys } from "@/lib/guidanceWizard";

/* ───────────────────────────── server shapes (mirrors server/spvWizardStore.ts) ───────────────────────────── */
interface ConfigVersion { id: string; versionNo: number; source: string; createdAt: string; createdBy: string | null; changedAfterSignoff: boolean; config?: WizardValues; snapshotHash?: string }
interface FeeLine { code: string; label: string; basis: string; amountState: "known" | "explicit_zero" | "unknown"; fixedAmountMinor: number | null; rateBps: number | null; currency: string | null; payer: string; timingClass: string; frequency: string | null; scopeText: string | null; counselWordingRequired: boolean; engineFeeId: string | null }
interface ChecklistRow { id: string; code: string; label: string; source: "upload" | "external" | "na"; status: "missing" | "registered" | "not_needed"; mustHave: boolean; documentId: string | null; naReason: string | null; docType: string; provider: string; when: string; plain: string; document: { id: string; title: string | null; docType: string } | null; sourcesAllowed: Array<"upload" | "external" | "na"> }
interface ChecklistEnvelope { rows: ChecklistRow[]; summary: { total: number; registered: number; notNeeded: number; missing: number; mustHaveMissing: string[] } }
interface ReadinessItem { key: string; label: string; kind: "must_have" | "advisory"; control: string; done: boolean; detail: string }
interface Readiness { onRecord: boolean; items: ReadinessItem[]; mustHaveOpen: number; advisoryOpen: number; ready: boolean }
export interface ConfigEnvelope {
  onRecord: boolean;
  version: ConfigVersion | null;
  versions: ConfigVersion[];
  feeLines: FeeLine[];
  checklist: ChecklistEnvelope;
  readiness: Readiness;
  engine: { spv: Record<string, unknown>; mandate: unknown; fees: unknown[]; legalForm: unknown };
  draft: Record<string, unknown> | null;
  editableKeys: string[];
  values: WizardValues;
  /** DB lists for the editor (SPVW2778): the partner's team roster minus the viewer, as the wizard offers it */
  lists?: { teamAccounts?: Array<[string, string, string?]> };
}

/* The server's `control` values are platform | self_confirm | guidance (server/spvWizardStore.ts readiness). */
export const CONTROL_LABEL: Record<string, string> = { platform: "the platform (checked automatically)", self_confirm: "you (confirm when done)", guidance: "you (guidance only)", you: "you", lawyer: "your lawyer", bank: "your bank", regulator: "the regulator", counsel: "counsel" };
const TIMING_LABEL: Record<string, string> = { at_closing: "At closing", annual: "Each year", per_event: "Per event", at_exit: "At exit / distribution", at_wind_down: "At wind-down" };
const BASIS_LABEL: Record<string, string> = { fixed: "Fixed amount", pct_of_commitments: "% of commitments", pct_of_called: "% of capital called", pct_of_investment: "% of each investment", pct_of_proceeds: "% of proceeds", pct_of_transfer: "% of the transfer" };

function feeAmount(l: FeeLine): string {
  if (l.amountState === "unknown") return "Not entered";
  if (l.amountState === "explicit_zero") return "None (explicitly zero)";
  if (l.rateBps != null) return `${(l.rateBps / 100).toFixed(2)} %`;
  if (l.fixedAmountMinor != null && l.currency) return formatMinor(l.fixedAmountMinor, l.currency, { currencyDisplay: "code" });
  return "Not entered";
}

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    const p = (e.payload ?? {}) as { error?: string; message?: string; detail?: Record<string, unknown> };
    const d = p.detail ?? {};
    if (p.error === "CONFIG_ENGINE_BOUND_KEY") return `These answers belong to the vehicle's engine and are edited on their own tab: ${(d.keys as string[] | undefined)?.join(", ") ?? ""}.`;
    if (p.error === "OPTION_NOT_ALLOWED") return `Some answers are not among the offered options: ${((d.invalidOptions as Array<{ k: string }> | undefined) ?? []).map((x) => x.k).join(", ")}.`;
    if (p.error === "CHECKS_FAILED") return `Hard stops must be resolved first: ${((d.stops as Array<{ text?: string; msg?: string }> | undefined) ?? []).map((x) => x.text ?? x.msg ?? "").join(" · ")}`;
    if (p.error === "NA_NOT_ALLOWED_MUST_HAVE") return "A must-have document cannot be marked not applicable.";
    if (p.error === "SOURCE_NOT_ALLOWED") return "This document cannot be marked that way for this vehicle.";
    if (p.error === "DOCUMENT_NOT_FOUND") return "That document is not registered on this vehicle.";
    if (p.error === "AGREEMENT_NOT_SIGNED") return "Sign the Consortium Partner Agreement before making changes.";
    return p.message || p.error || e.message;
  }
  return (e as Error)?.message || "Something went wrong.";
}

/* The server's envelope is complete by construction; a partial or foreign body (a proxy page, a mocked
   transport) is normalised to "not on record" rather than crashing the whole tab strip. */
function normaliseEnvelope(raw: unknown): ConfigEnvelope {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ConfigEnvelope>;
  const checklist = r.checklist && Array.isArray(r.checklist.rows) ? r.checklist : { rows: [], summary: { total: 0, registered: 0, notNeeded: 0, missing: 0, mustHaveMissing: [] } };
  const readiness = r.readiness && Array.isArray(r.readiness.items) ? r.readiness : { onRecord: false, items: [], mustHaveOpen: 0, advisoryOpen: 0, ready: false };
  return {
    onRecord: !!r.onRecord && !!r.version,
    version: r.version ?? null,
    versions: Array.isArray(r.versions) ? r.versions : [],
    feeLines: Array.isArray(r.feeLines) ? r.feeLines : [],
    checklist: { rows: checklist.rows, summary: { ...{ total: 0, registered: 0, notNeeded: 0, missing: 0, mustHaveMissing: [] as string[] }, ...(checklist.summary ?? {}) } },
    readiness,
    engine: r.engine && typeof r.engine === "object" ? r.engine : { spv: {}, mandate: null, fees: [], legalForm: null },
    draft: r.draft ?? null,
    editableKeys: Array.isArray(r.editableKeys) ? r.editableKeys : [],
    values: r.values && typeof r.values === "object" ? r.values : {},
    lists: { teamAccounts: Array.isArray(r.lists?.teamAccounts) ? r.lists!.teamAccounts!.filter((t) => Array.isArray(t) && t.length >= 2).map((t) => [String(t[0]), String(t[1]), t[2] ? String(t[2]) : ""] as [string, string, string]) : [] },
  };
}

/* ───────────────────────────── the panel ───────────────────────────── */
export type RegisteredDocumentLite = { id: string; title: string | null; docType: string };

/**
 * `documents` is the vehicle detail's own register (`detail.documents`, the same rows the Documents tab lists);
 * the sponsor has no separate GET for documents, so the Configuration tab reads the one source the detail
 * already carries and `onChanged` refreshes it after "Register new". No second document list, no new route.
 */
export default function SpvConfigPanel({ spvId, canWrite, canUploadFiles, onChanged, documents }: { spvId: string; canWrite: boolean; /** SPVW2778 — managing partner / associate (the Files upload route's gate); BD seats link and mark only */ canUploadFiles?: boolean; onChanged?: () => void; documents: RegisteredDocumentLite[] }) {
  const qc = useQueryClient();
  const q = useQuery<ConfigEnvelope>({
    queryKey: ["/api/partner/me/spv", spvId, "config"],
    queryFn: () => wizardApi.config(spvId) as unknown as Promise<ConfigEnvelope>,
    retry: false,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["/api/partner/me/spv", spvId, "config"] });
    onChanged?.();
  };

  if (q.isLoading) return <div className="text-xs text-[var(--cv-color-text-muted)]" data-testid="spv-config-loading">Loading the configuration…</div>;
  if (q.error) {
    const e = q.error as unknown;
    const status = e instanceof ApiError ? e.status : null;
    const code = e instanceof ApiError ? ((e.payload as { error?: string } | null)?.error ?? e.code) : null;
    if (code === "SPV_WIZARD_DISABLED") {
      return (
        <div className="text-xs text-[var(--cv-color-text-muted)] rounded-md p-2 border border-[var(--cv-color-border)]" data-testid="spv-config-disabled">
          The SPV/Fund Creation Wizard is switched off on this platform, so the configuration record is not readable right now. Every other tab of this vehicle is unaffected.
        </div>
      );
    }
    return (
      <div className="text-xs text-amber-900 rounded-md p-2" style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)" }} data-testid="spv-config-error">
        {status === 404 ? "This vehicle was not found for your firm." : `The configuration could not be read just now (${errorText(e)}). Nothing was changed.`}
      </div>
    );
  }
  const env = normaliseEnvelope(q.data);
  return (
    <div className="space-y-4" data-testid="spv-config-panel">
      <OnRecordHeader env={env} />
      <ReadinessBlock readiness={env.readiness} />
      <FeeLinesBlock lines={env.feeLines} onRecord={env.onRecord} />
      <ChecklistBlock spvId={spvId} env={env.checklist} docs={documents} canWrite={canWrite} canUploadFiles={canUploadFiles} onChanged={refresh} />
      <ConfigEditor spvId={spvId} env={env} canWrite={canWrite} onSaved={refresh} />
    </div>
  );
}

function OnRecordHeader({ env }: { env: ConfigEnvelope }) {
  const v = env.version;
  return (
    <div className="rounded-md border border-[var(--cv-color-border)] p-3" data-testid="spv-config-on-record">
      <div className="font-medium text-sm">Configuration on record</div>
      {!env.onRecord ? (
        <div className="text-xs text-[var(--cv-color-text-muted)] mt-1" data-testid="spv-config-not-on-record">
          Not on record. This vehicle was created with the classic form, so there is no wizard configuration yet. Its engine terms (name, jurisdiction, currency, target, fees, mandate) are on their own tabs and are unaffected. Saving any answer below starts a configuration record (version 1) holding every answer shown here, defaults included.
          {(env.engine.spv as { jurisdiction?: string }).jurisdiction === "canadian_lp" ? <span data-testid="spv-config-ca-warning"> For this Canadian vehicle the investment-fund classification starts as "pending": once a record exists, subscription documents cannot be released to investors until counsel's answer is recorded here (step 9).</span> : null}
        </div>
      ) : (
        <div className="text-xs mt-1 space-y-1">
          <div>
            Version <span className="font-medium">{v!.versionNo}</span> · {new Date(v!.createdAt).toLocaleString()} · {v!.source === "wizard_create" ? "saved by the wizard at creation" : "saved by a partner edit"}
            {v!.changedAfterSignoff ? <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900" data-testid="spv-config-changed-after-signoff">changed after the launch sign-off</span> : null}
          </div>
          {env.versions.length > 1 ? (
            <details>
              <summary className="cursor-pointer text-[var(--cv-color-text-muted)]">All versions ({env.versions.length})</summary>
              <ul className="mt-1 space-y-0.5">
                {env.versions.map((x) => <li key={x.id} data-testid={`spv-config-version-${x.versionNo}`}>v{x.versionNo} · {new Date(x.createdAt).toLocaleString()} · {x.source.replace(/_/g, " ")}{x.changedAfterSignoff ? " · after sign-off" : ""}</li>)}
              </ul>
            </details>
          ) : null}
          <div className="text-[var(--cv-color-text-muted)]">Every version is kept; nothing is overwritten. The engine's own terms are not in this record — they live on the vehicle and are edited on their own tabs.</div>
        </div>
      )}
    </div>
  );
}

function ReadinessBlock({ readiness }: { readiness: Readiness }) {
  return (
    <div className="rounded-md border border-[var(--cv-color-border)] p-3" data-testid="spv-config-readiness">
      <div className="flex items-center justify-between">
        <div className="font-medium text-sm">Readiness</div>
        <div className="text-xs" data-testid="spv-config-readiness-summary">
          {readiness.ready ? <span className="text-emerald-700">All must-haves done</span> : <span className="text-amber-900">{readiness.mustHaveOpen} must-have{readiness.mustHaveOpen === 1 ? "" : "s"} open</span>}
          {readiness.advisoryOpen ? <span className="text-[var(--cv-color-text-muted)]"> · {readiness.advisoryOpen} advisory</span> : null}
        </div>
      </div>
      <ul className="mt-2 space-y-1 text-xs">
        {readiness.items.map((i) => (
          <li key={i.key} className="flex items-start gap-2" data-testid={`spv-readiness-${i.key}`}>
            <span className={`mt-0.5 inline-block h-3 w-3 rounded-full ${i.done ? "bg-emerald-500" : i.kind === "must_have" ? "bg-amber-500" : "bg-slate-300"}`} aria-hidden />
            <span className="flex-1">
              <span className="font-medium">{i.label}</span>
              <span className="text-[var(--cv-color-text-muted)]"> · {i.kind === "must_have" ? "must-have" : "advisory"} · controlled by {CONTROL_LABEL[i.control] ?? i.control}</span>
              <div className="text-[var(--cv-color-text-muted)]">{i.detail}</div>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 text-[10px] text-[var(--cv-color-text-muted)]">Readiness is information for you. It never blocks the engine: invitations, commitments, documents and fees work exactly as before.</div>
    </div>
  );
}

function FeeLinesBlock({ lines, onRecord }: { lines: FeeLine[]; onRecord: boolean }) {
  return (
    <div className="rounded-md border border-[var(--cv-color-border)] p-3" data-testid="spv-config-fee-lines">
      <div className="font-medium text-sm">Fee lines</div>
      {!onRecord ? (
        <div className="text-xs text-[var(--cv-color-text-muted)] mt-1">No fee lines on record. The engine's fee schedule is on the Fees tab.</div>
      ) : (
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-[var(--cv-color-text-muted)]"><th className="py-1 pr-2">Line</th><th className="py-1 pr-2">Basis</th><th className="py-1 pr-2">Amount</th><th className="py-1 pr-2">Who pays · when</th><th className="py-1 pr-2">Where it is applied</th></tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.code} className="border-t border-[var(--cv-color-border)]" data-testid={`spv-fee-line-${l.code}`}>
                <td className="py-1 pr-2"><span className="font-medium">{l.code}</span> {l.label}</td>
                <td className="py-1 pr-2">{BASIS_LABEL[l.basis] ?? l.basis}</td>
                <td className="py-1 pr-2">{feeAmount(l)}</td>
                <td className="py-1 pr-2">{l.payer === "vehicle" ? "The vehicle (all investors in proportion)" : l.payer === "investor" ? "The investor concerned" : l.payer} · {TIMING_LABEL[l.timingClass] ?? l.timingClass}{l.frequency ? ` (${l.frequency.replace(/_/g, " ")})` : ""}</td>
                <td className="py-1 pr-2">{l.engineFeeId ? <span className="text-emerald-800">Engine fee schedule (charged by the platform)</span> : <span className="text-[var(--cv-color-text-muted)]">Recorded for your documents{l.counselWordingRequired ? " · counsel wording required" : ""}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ChecklistBlock({ spvId, env, docs, canWrite, canUploadFiles, onChanged }: { spvId: string; env: ChecklistEnvelope; docs: Array<{ id: string; title: string | null; docType: string }>; canWrite: boolean; canUploadFiles?: boolean; onChanged: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [attachFor, setAttachFor] = useState<string | null>(null);
  const [pick, setPick] = useState<string>("");
  const [naFor, setNaFor] = useState<string | null>(null);
  const [naReason, setNaReason] = useState("");
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const attach = useMutation({
    mutationFn: ({ code, documentId }: { code: string; documentId: string }) => wizardApi.attachChecklist(spvId, code, documentId),
    onSuccess: () => { setErr(null); setAttachFor(null); setPick(""); onChanged(); },
    onError: (e) => setErr(errorText(e)),
  });
  /* SPVW2778 item 10 — "Upload a file": ONE click runs the platform's existing three steps, each through its existing route
     and each truthful on failure (nothing is re-done, nothing is hidden):
       1. the bytes go to the partner's Files (POST /api/partner/me/files, multipart; 16 MB; managing partner / associate)
          — the same durable store the LP download gate (`sponsorHoldsFile`) reads;
       2. the document is registered on the vehicle with the row's own type (POST /api/partner/me/spv/:id/documents);
       3. the registered document is attached to the checklist row.
     The state below remembers where the chain stopped, so "Try again" resumes from that step: a file that is already in
     Files is never uploaded twice, a document already registered is never registered twice (Opus preflight). */
  type UploadState = { code: string; fileName: string; phase: "uploading" | "registering" | "attaching" | "done" | "failed"; failedAt?: "uploading" | "registering" | "attaching"; unknownOutcome?: boolean; storageKey?: string; storageBackend?: string; contentType?: string; sizeBytes?: number; documentId?: string; message?: string };
  const [upload, setUpload] = useState<UploadState | null>(null);
  const pendingFile = useRef<File | null>(null);
  async function runChain(st: UploadState, row: ChecklistRow): Promise<void> {
    let cur = { ...st, message: undefined } as UploadState;
    try {
      if (!cur.storageKey) {
        const file = pendingFile.current; if (!file) throw new Error("Choose the file again.");
        cur = { ...cur, phase: "uploading" }; setUpload(cur);
        const fd = new FormData(); fd.append("file", file); fd.append("scope", "team");
        const up = await (await apiRequest("POST", `/api/partner/me/files`, fd)).json() as { file: { storageKey: string; storageBackend?: string | null; mimeType?: string | null; sizeBytes?: number | null } };
        cur = { ...cur, storageKey: up.file.storageKey, storageBackend: up.file.storageBackend ?? undefined, contentType: up.file.mimeType ?? file.type ?? undefined, sizeBytes: up.file.sizeBytes ?? file.size }; setUpload(cur);
      }
      if (!cur.documentId) {
        cur = { ...cur, phase: "registering" }; setUpload(cur);
        const reg = await (await apiRequest("POST", `/api/partner/me/spv/${spvId}/documents`, { docType: row.docType, title: cur.fileName, storageKey: cur.storageKey, storageBackend: cur.storageBackend, contentType: cur.contentType, sizeBytes: cur.sizeBytes })).json() as { document: { id: string } };
        cur = { ...cur, documentId: reg.document.id }; setUpload(cur);
      }
      cur = { ...cur, phase: "attaching" }; setUpload(cur);
      await wizardApi.attachChecklist(spvId, row.code, cur.documentId!);
      setUpload({ ...cur, phase: "done" }); pendingFile.current = null; setErr(null); onChanged();
    } catch (e) {
      /* Sol W2 04: a server answer (ApiError) is a KNOWN failure — nothing was written for that step. A lost response
         (network error, timeout) is an UNKNOWN outcome: the step may have completed. The partner is told to check Files /
         Documents before trying again instead of being promised a duplicate-free retry. */
      const knownCode = e instanceof ApiError ? String((e.payload as { error?: string } | undefined)?.error ?? e.code ?? "") : "";
      const unconfirmed5xx = e instanceof ApiError && e.status >= 500 && knownCode !== "AGREEMENT_STATE_UNAVAILABLE"; /* Sol W2 04 R2: a 502/504 from the gateway does not say what the server did */
      const unknownOutcome = (!(e instanceof ApiError) || unconfirmed5xx) && cur.phase !== "attaching";
      setUpload({ ...cur, phase: "failed", failedAt: cur.phase === "done" ? "attaching" : (cur.phase as "uploading" | "registering" | "attaching"), unknownOutcome, message: uploadErrorText(e, cur.phase, unknownOutcome) });
      if (cur.documentId || cur.storageKey) onChanged(); /* whatever did complete is now visible (Files / Documents tab) */
    }
  }
  function uploadErrorText(e: unknown, phase: UploadState["phase"], unknownOutcome = false): string {
    const api = e instanceof ApiError ? e : null;
    const code = api ? String((api.payload as { error?: string } | undefined)?.error ?? api.code ?? "") : "";
    if (unknownOutcome) return phase === "uploading"
      ? "The platform did not answer, so we cannot tell whether the file reached your Files. Open Account → Files: if it is not there, click Try again. If it is there, Try again stores a second copy — delete the extra one in Files afterwards."
      : "The platform did not answer, so we cannot tell whether the document was registered. Check the Documents tab: if it is there, use \"Use a file already on this vehicle\"; if not, click Try again (the file itself is not uploaded twice).";
    if (api?.status === 503 && code === "AGREEMENT_STATE_UNAVAILABLE") return "The platform could not read your partner agreement status just now. Nothing was lost — wait a moment and click Try again.";
    if (api?.status === 413 || code === "FILE_TOO_LARGE" || /too large|LIMIT_FILE_SIZE/i.test(api?.message ?? "")) return "This file is larger than 16 MB. Make it smaller and try again.";
    if (code === "AGREEMENT_NOT_SIGNED" || code === "AGREEMENT_RESIGN_REQUIRED" || code === "PARTNER_AGREEMENT_REQUIRED" || (api?.status === 403 && /agreement/i.test(api.message))) return phase === "registering" ? "The file is in your Files, but the partner agreement has to be signed before documents can be registered on a vehicle. Sign it (Account → Agreement), then click Try again — the file will not be uploaded twice." : "The partner agreement has to be signed first (Account → Agreement).";
    if (api?.status === 403) return "Your seat is not allowed to do this step. A managing partner or associate can finish it; nothing already completed is lost.";
    const base = e instanceof Error ? e.message : String(e);
    if (phase === "uploading") return `The upload did not finish (${base}). Nothing was saved — click Try again.`;
    if (phase === "registering") return `The file is in your Files, but it could not be registered on the vehicle (${base}). Click Try again — the file will not be uploaded twice.`;
    return `The document is registered (see the Documents tab) but could not be attached to this line (${base}). Click Try again, or use "Use a file already on this vehicle".`;
  }
  const mark = useMutation({
    mutationFn: ({ code, source, reason }: { code: string; source: string; reason?: string | null }) => wizardApi.patchChecklist(spvId, code, { source, naReason: reason ?? null }),
    onSuccess: () => { setErr(null); setNaFor(null); setNaReason(""); onChanged(); },
    onError: (e) => setErr(errorText(e)),
  });
  const rows = env.rows ?? [];
  const phaseText = (u: UploadState) => u.phase === "uploading" ? "Uploading the file…" : u.phase === "registering" ? "Saving it on the vehicle…" : u.phase === "attaching" ? "Linking it to this line…" : u.phase === "done" ? "Done — added." : "";
  return (
    <div className="rounded-md border border-[var(--cv-color-border)] p-3" data-testid="spv-config-checklist">
      <div className="flex items-center justify-between">
        <div className="font-medium text-sm">Documents checklist</div>
        <div className="text-xs text-[var(--cv-color-text-muted)]" data-testid="spv-config-checklist-summary">{env.summary.registered} added · {env.summary.notNeeded} not needed · {env.summary.missing} still to do{env.summary.mustHaveMissing.length ? ` (${env.summary.mustHaveMissing.length} must-have)` : ""}</div>
      </div>
      <p className="mt-1 text-[11px] text-[var(--cv-color-text-muted)]" data-testid="spv-config-checklist-help">
        Each line is a document this vehicle normally needs, worked out from your answers. For each one: <b>upload the file</b>, <b>use a file already on this vehicle</b>, or, for optional documents, <b>mark it not needed</b> with a short reason (must-have documents cannot be marked not needed). Your lawyer still prepares the legal documents; this list only keeps track of them.
        {canWrite && canUploadFiles !== true ? <> Uploading needs a managing partner or associate seat; you can still link files already on the vehicle and mark lines not needed.</> : null}
      </p>
      {rows.length === 0 ? <div className="text-xs text-[var(--cv-color-text-muted)] mt-1">No checklist on record for this vehicle.</div> : null}
      {err ? <div className="mt-2 text-xs text-rose-700" data-testid="spv-config-checklist-error">{err}</div> : null}
      <ul className="mt-2 divide-y divide-[var(--cv-color-border)] text-xs">
        {rows.map((r) => (
          <li key={r.code} className="py-1.5" data-testid={`spv-checklist-${r.code}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <span className="font-medium">{r.label}</span>{r.mustHave ? <span className="ml-1 rounded bg-slate-100 px-1 text-[10px]">must-have</span> : null}
                <div className="text-[var(--cv-color-text-muted)]" data-testid={`spv-checklist-status-${r.code}`}>
                  {r.status === "registered" ? <><span className="text-emerald-800">Added</span>{r.document ? <> · {r.document.title || r.document.docType}</> : null}</> : r.status === "not_needed" ? <><span className="text-slate-700">Marked not needed</span>{r.naReason ? <> · {r.naReason}</> : null}</> : <><span className="text-amber-800">Not added yet</span> · {/^(needed|recommended|final|only)/i.test(r.when) ? r.when : `needed ${r.when}`} · usually from {r.provider}</>}
                </div>
              </div>
              {canWrite ? (
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  {r.status === "missing" && canUploadFiles === true ? ( /* a row marked "not needed" first comes back with "Needed after all"; Opus W2 P3: the upload button needs an explicit yes from the host (managing partner / associate) */
                    <>
                      <input type="file" className="hidden" ref={(el) => { fileInputs.current[r.code] = el; }} data-testid={`spv-checklist-file-${r.code}`}
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; pendingFile.current = f; setAttachFor(null); setNaFor(null); void runChain({ code: r.code, fileName: f.name, phase: "uploading" }, r); }} />
                      <Button size="sm" onClick={() => fileInputs.current[r.code]?.click()} disabled={upload?.phase === "uploading" || upload?.phase === "registering" || upload?.phase === "attaching"} data-testid={`spv-checklist-upload-${r.code}`}>Upload a file</Button>
                    </>
                  ) : null}
                  {r.status === "missing" ? <Button size="sm" variant="outline" onClick={() => { setAttachFor(attachFor === r.code ? null : r.code); setNaFor(null); }} data-testid={`spv-checklist-attach-${r.code}`}>Use a file already on this vehicle</Button> : null}
                  {r.sourcesAllowed.includes("na") && r.status !== "not_needed" ? <Button size="sm" variant="ghost" onClick={() => { setNaFor(naFor === r.code ? null : r.code); setAttachFor(null); }} data-testid={`spv-checklist-na-${r.code}`}>Mark not needed</Button> : null}
                  {r.status === "not_needed" ? <Button size="sm" variant="ghost" onClick={() => mark.mutate({ code: r.code, source: r.sourcesAllowed.find((s) => s !== "na") ?? "upload" })} data-testid={`spv-checklist-reopen-${r.code}`}>Needed after all</Button> : null}
                </div>
              ) : null}
            </div>
            {upload && upload.code === r.code ? (
              <div className={`mt-1 text-[11px] ${upload.phase === "failed" ? "text-rose-700" : upload.phase === "done" ? "text-emerald-800" : "text-[var(--cv-color-text-muted)]"}`} data-testid={`spv-checklist-upload-state-${r.code}`} aria-live="polite">
                {upload.fileName}: {upload.phase === "failed" ? upload.message : phaseText(upload)}
                {upload.phase === "failed" ? <> <Button size="sm" variant="outline" className="ml-2 h-6 px-2" onClick={() => void runChain(upload, r)} data-testid={`spv-checklist-upload-retry-${r.code}`}>Try again</Button></> : null}
              </div>
            ) : null}
            {attachFor === r.code ? (
              <div className="mt-1 flex flex-wrap items-center gap-2" data-testid={`spv-checklist-attach-form-${r.code}`}>
                <select className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Document already on this vehicle">
                  <option value="">Choose a document already on this vehicle…</option>
                  {docs.filter((d) => r.docType === "other" || d.docType === r.docType).map((d) => <option key={d.id} value={d.id}>{d.title || d.id} · {d.docType}</option>)}
                </select>
                {!docs.some((d) => r.docType === "other" || d.docType === r.docType) ? <span className="text-[10px] text-amber-900">Nothing of this kind is on the vehicle yet — use "Upload a file".</span> : null}
                <Button size="sm" disabled={!pick || attach.isPending} onClick={() => attach.mutate({ code: r.code, documentId: pick })}>Use this file</Button>
                <span className="text-[10px] text-[var(--cv-color-text-muted)]">Files on the Documents tab can be linked here; nothing is copied.</span>
              </div>
            ) : null}
            {naFor === r.code ? (
              <div className="mt-1 flex flex-wrap items-center gap-2" data-testid={`spv-checklist-na-form-${r.code}`}>
                <input className="h-8 flex-1 rounded-md border border-slate-300 px-2 text-xs" placeholder="Why it is not needed for this vehicle (kept on record)" value={naReason} onChange={(e) => setNaReason(e.target.value)} />
                <Button size="sm" disabled={!naReason.trim() || mark.isPending} onClick={() => mark.mutate({ code: r.code, source: "na", reason: naReason.trim() })}>Mark not needed</Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConfigEditor({ spvId, env, canWrite, onSaved }: { spvId: string; env: ConfigEnvelope; canWrite: boolean; onSaved: () => void }) {
  const [draft, setDraft] = useState<WizardValues>({});
  const [err, setErr] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  /* Sol W3-10: a new version only clears the answers that version RECORDED; an edit made after the save was submitted
     stays in the draft (and the form is disabled while a save is on the wire, so that window is deliberate, not a race). */
  const submitted = useRef<WizardValues | null>(null);
  useEffect(() => {
    const sent = submitted.current; submitted.current = null;
    /* An EXTERNAL version (another seat saved) keeps every unsent local edit — nothing typed here is ever erased by a refresh. */
    setDraft((d) => { if (!sent) return d; const keep: WizardValues = {}; for (const [k, val] of Object.entries(d)) if (!(k in sent) || JSON.stringify(sent[k]) !== JSON.stringify(val)) keep[k] = val; return keep; });
  }, [env.version?.id]);
  const sectorTaxonomy = useCompanySectorTaxonomy();
  const riskTaxonomy = useCompanySectorTaxonomy(SPV_RISK_NAMESPACE); /* SPVW2778 — risk statements (incl. retired, for held selections) */
  const values: WizardValues = useMemo(() => ({ ...WIZARD_DEFAULTS, ...env.values, ...draft, __step: 11 }), [env.values, draft]);
  const ctx: WizardCtx = useMemo(() => makeCtx(values, {
    sectors: (sectorTaxonomy.allTerms ?? []).map((t) => [t.value, t.label] as [string, string]),
    risks: (riskTaxonomy.allTerms ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)).map((t) => [t.value, t.label, t.active ? "" : "retired"] as [string, string, string]),
    teamAccounts: env.lists?.teamAccounts ?? [], /* Sol W2 02: second-approver roster from the envelope */
  }), [values, sectorTaxonomy.allTerms, riskTaxonomy.allTerms, env.lists]);
  const currency = String(values.ccy || (env.engine.spv as { currency?: string }).currency || "");
  const groups = useMemo(() => {
    /* MSPV W0-08: a step's title is its guidance record wizard.step.<id>.title; a step without step copy keeps "Step n" */
    const out: Array<{ step: number; titleKey: string | null; fields: WizardField[] }> = [];
    for (let s = 1; s <= 9; s++) {
      const fields = fieldsFor(s, values, ctx).filter((f) => f.type !== "static" && !ENGINE_BOUND_KEYS.has(f.k) && f.type !== "companies" && f.type !== "lp_discovery");
      const stepId = SPV_WIZARD_STEP_COPY[s]?.id;
      if (fields.length) out.push({ step: s, titleKey: stepId ? wizardStepKeys(stepId).title : null, fields });
    }
    return out;
  }, [values, ctx]);
  const stepTitles = useWizardGuidance(groups.map((gr) => gr.titleKey));
  const save = useMutation({
    mutationFn: () => { submitted.current = { ...draft }; return wizardApi.saveConfig(spvId, draft) as unknown as Promise<{ created: boolean; version: ConfigVersion }>; },
    onSuccess: (r) => {
      setErr(null); setSavedNote(r.created ? `Saved as version ${r.version.versionNo}.` : "No change to record — the content is identical to the current version.");
      const sent = submitted.current ?? {};
      if (!r.created) { submitted.current = null; setDraft((d) => { const keep: WizardValues = {}; for (const [k, val] of Object.entries(d)) if (!(k in sent) || JSON.stringify(sent[k]) !== JSON.stringify(val)) keep[k] = val; return keep; }); }
      onSaved();
    },
    onError: (e) => setErr(errorText(e)),
  });
  const dirty = Object.keys(draft).length > 0;
  return (
    <div className="rounded-md border border-[var(--cv-color-border)] p-3" data-testid="spv-config-editor">
      <div className="flex items-center justify-between">
        <div className="font-medium text-sm">Configuration answers</div>
        {canWrite ? <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate()} data-testid="spv-config-save">{save.isPending ? "Saving…" : env.onRecord ? "Save as a new version" : "Start the configuration record"}</Button> : null}
      </div>
      <div className="text-[10px] text-[var(--cv-color-text-muted)] mt-1">Only the answers the platform records or applies outside the engine are editable here. Engine terms (name, jurisdiction, currency, target, minimum, carry, mandate rules) are edited on their own tabs and never from this record.</div>
      {err ? <div className="mt-2 text-xs text-rose-700" data-testid="spv-config-save-error">{err}</div> : null}
      {savedNote && !err ? <div className="mt-2 text-xs text-emerald-800" data-testid="spv-config-saved">{savedNote}</div> : null}
      <div className="mt-2 space-y-4">
        {groups.map((g) => (
          <details key={g.step} open={g.step <= 3} data-testid={`spv-config-group-${g.step}`}>
            <summary className="cursor-pointer text-xs font-medium">{g.step}. {stepTitles.text(g.titleKey, `Step ${g.step}`)}</summary>
            <div className="mt-2 grid grid-cols-1 gap-x-6 md:grid-cols-2">
              {g.fields.map((f) => (
                <FieldRenderer key={f.k} field={f} values={values} ctx={ctx} currency={currency} disabled={!canWrite || save.isPending} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} step={g.step} />
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
