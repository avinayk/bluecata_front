/**
 * Close Round panel — gated by the SERVER's close-readiness check.
 *
 * v26.78.0 W-1. The panel used to run a browser-side "dual-engine
 * reconciliation" over a hard-coded demo fixture (sprint3
 * buildDemoComputeOpts). That fixture never matched a real round, so every
 * real round was blocked. The panel now reads the round's readiness from
 * `GET /api/founder/rounds/:id/close-state` (computed from the database; the
 * same check is re-run inside the server's close transaction) and shows it.
 *
 * Steps:
 * 1. Readiness read-out: what (if anything) stops this round closing, with a
 *    link to where each item is fixed.
 * 2. Pending soft-circle commitments: count + acknowledgement (not a blocker).
 * 3. Close round → typed-round-name confirmation → strict server close.
 * 4. After close: the server's durable close state is shown.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock block of the read-only mode */
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle, RefreshCw, ClipboardCheck, Lock, CheckCircle2, ChevronRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useEntitlement } from "@/lib/entitlement";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient"; /* v25.20 Lane 4 — real server close */
/* v26.65 U6 — the platform's timezone-safe date-only formatter (WAVE 87). */
import { fmtDate } from "@/lib/format";

type Props = {
  roundId: string;
  companyId?: string;
  roundName?: string;
  /** Retained for call-site compatibility; the close is recorded under the
   *  signed-in account by the server, so no display name is used here. */
  founderName?: string;
  /** API W3 B: true for a company on the network offer; the close controls stay on the page, disabled. */
  accessLocked?: boolean;
};

/* ============================================================
 * AUDIT EVIDENCE — WHAT THIS SCREEN RECORDS.
 *
 * WAVE 22 · ITEM 1 removed the client-side generators that invented an IP
 * address and an identity hash for the round-close sign-offs. v26.78.0 W-1
 * retires those local sign-offs altogether (they were preview
 * acknowledgements, and the admin counter-signature could only be given from
 * the demo role chip). This screen therefore writes NO client-side audit
 * evidence. The close is recorded server-side by
 * `POST /api/founder/rounds/:id/close` under the signed-in account; the
 * server stamps the address it actually observed on the durable record.
 * ============================================================ */

/* ============================================================
 * v26.65 #7 — THE SERVER DECIDES WHETHER THE ROUND IS CLOSED.
 *
 *  · the POST carries only `{reason, lapsePending}`; the server records the
 *    round's own fixed currency;
 *  · single-flight (ref lock + disabled control) while closing or unknown;
 *  · the round is shown closed ONLY on a verified, round-bound, terminal
 *    durable receipt, or on the strict `close-state` read;
 *  · a 4xx is a definitive refusal; a 5xx / network failure / malformed body
 *    is an UNKNOWN outcome, reconciled by `GET close-state`, never retried
 *    automatically;
 *  · the close is enabled only when the pending preview really loaded.
 * v26.78.0 W-1 adds: the close is enabled only when a FRESH close-state read
 * (completed after this mount) says the round is ready.
 * ============================================================ */
/* Same vocabulary as the server's strict terminal read (roundsStore
   STRICT_TERMINAL_STATES), which includes an existing `funded` round. This is
   READ vocabulary only; the panel never requests `funded` as a new close. */
const TERMINAL_CLOSE_STATES = new Set(["closed", "closed_funded", "closed_aborted", "funded"]);

/** Verified close proof, bound to the round, company and signed-in actor it
 *  was obtained for. `currency` null = the round has no recorded currency. */
type DurableClose = { roundId: string; companyId: string; actorId: string; closeState: string; closeDate: string | null; currency: string | null };
type CloseContext = { roundId: string; companyId: string; actorId: string };

/** A durable close-state object is accepted only when its terminal flag agrees
 *  with the terminal vocabulary, it is bound to this round and company, and
 *  its currency is a non-empty string or an explicit null. */
function durableCloseFrom(v: unknown, ctx: CloseContext): DurableClose | null {
  const d = v as { roundId?: unknown; companyId?: unknown; state?: unknown; terminal?: unknown; closeDate?: unknown; currency?: unknown } | null;
  if (!d || typeof d !== "object") return null;
  if (d.roundId !== ctx.roundId || d.companyId !== ctx.companyId) return null;
  if (typeof d.state !== "string" || !TERMINAL_CLOSE_STATES.has(d.state) || d.terminal !== true) return null;
  if (!(d.currency === null || (typeof d.currency === "string" && d.currency.length > 0))) return null;
  if (d.closeDate != null && typeof d.closeDate !== "string") return null;
  return {
    roundId: ctx.roundId, companyId: ctx.companyId, actorId: ctx.actorId,
    closeState: d.state, closeDate: (d.closeDate as string | null | undefined) ?? null, currency: d.currency as string | null,
  };
}

function closeStateLabel(s: string): string {
  if (s === "closed_funded") return "Closed, funded";
  if (s === "closed_aborted") return "Closed, aborted";
  if (s === "funded") return "Funded";
  return "Closed";
}

function closeCurrencyLabel(c: string | null): string {
  return c === null ? "currency not recorded" : c;
}

const CLOSE_REFUSAL_COPY: Record<string, string> = {
  FORBIDDEN: "Only the company's founder or co-founder can lock a price, record investments or close a round. Ask them to do this step.",
  NOT_ROUND_OWNER: "Only the company's founder or co-founder can lock a price, record investments or close a round. Ask them to do this step.",
  ROUND_NOT_FOUND: "This round could not be found. It may have been removed.",
  INVALID_FINAL_STATE: "The closing state was not accepted.",
  FINAL_CURRENCY_MISMATCH: "The closing currency must be the round's own currency.",
  UNAUTHENTICATED: "Your session has ended. Sign in again, then retry.",
  CLOSE_BLOCKED: "Something changed since the last check, and the round is no longer ready to close. Nothing was changed. The current reasons are listed above.",
  CLOSE_READINESS_UNAVAILABLE: "Capavate could not check whether this round is ready to close, so it was not closed. Nothing was changed; please try again.",
};

/* ── v26.78.0 W-1 — the server's readiness read-out ───────────────────────── */
type CloseBlocker = { code: string; message: string; fixPath: string | null };
type CloseReadiness = {
  ready: boolean;
  blockers: CloseBlocker[];
  summary: {
    roundName: string;
    fundedAwaitingCommit: number;
    committedEntries: number;
    pendingSoftCircles: number;
    complianceHold: boolean;
  };
};

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

function blockerFrom(v: unknown): CloseBlocker | null {
  const b = v as { code?: unknown; message?: unknown; fixPath?: unknown } | null;
  if (!b || typeof b !== "object" || typeof b.code !== "string" || typeof b.message !== "string" || b.message.length === 0) return null;
  if (!(b.fixPath === null || typeof b.fixPath === "string")) return null;
  return { code: b.code, message: b.message, fixPath: b.fixPath as string | null };
}

/** Readiness is accepted only when it is well-formed and self-consistent
 *  (`ready` exactly when there are no blockers). Anything else is unverified. */
function readinessFrom(v: unknown): CloseReadiness | null {
  const r = v as { ready?: unknown; blockers?: unknown; summary?: Record<string, unknown> } | null;
  if (!r || typeof r !== "object" || typeof r.ready !== "boolean" || !Array.isArray(r.blockers)) return null;
  const blockers: CloseBlocker[] = [];
  for (const raw of r.blockers) { const b = blockerFrom(raw); if (!b) return null; blockers.push(b); }
  if (r.ready !== (blockers.length === 0)) return null;
  const s = r.summary;
  if (!s || typeof s !== "object" || typeof s.roundName !== "string" || !isCount(s.fundedAwaitingCommit)
    || !isCount(s.committedEntries) || !isCount(s.pendingSoftCircles) || typeof s.complianceHold !== "boolean") return null;
  return {
    ready: r.ready, blockers,
    summary: {
      roundName: s.roundName, fundedAwaitingCommit: s.fundedAwaitingCommit, committedEntries: s.committedEntries,
      pendingSoftCircles: s.pendingSoftCircles, complianceHold: s.complianceHold,
    },
  };
}

type CloseStateRead = {
  ok: true;
  terminal: boolean;
  durable: DurableClose | null;
  readiness: CloseReadiness;
  /** ui.close.serverReadiness — UI-only switch; the server checks stay on. */
  serverReadinessUi: boolean;
};

/** Strict close-state read. The terminal flag must agree with the state:
 *  a contradictory body is unverified (thrown), never an "open" grant. */
async function readCloseState(ctx: CloseContext): Promise<CloseStateRead> {
  const res = await apiRequest("GET", `/api/founder/rounds/${encodeURIComponent(ctx.roundId)}/close-state`);
  const body = await res.json() as { ok?: unknown; roundId?: unknown; companyId?: unknown; terminal?: unknown; state?: unknown; readiness?: unknown; ui?: { serverReadiness?: unknown } | null };
  if (body?.ok !== true || body.roundId !== ctx.roundId || typeof body.terminal !== "boolean" || typeof body.state !== "string") {
    throw new Error("close-state response could not be verified");
  }
  /* The server reports the round's own company; it must be this panel's. */
  if (body.companyId !== undefined && body.companyId !== ctx.companyId) throw new Error("close-state response is for another company");
  if (body.terminal !== TERMINAL_CLOSE_STATES.has(body.state)) throw new Error("close-state response is contradictory");
  const readiness = readinessFrom(body.readiness);
  if (!readiness) throw new Error("close-state readiness could not be verified");
  /* Code default ON: anything but an explicit false keeps the read-out. */
  const serverReadinessUi = body.ui?.serverReadiness !== false;
  if (!body.terminal) return { ok: true, terminal: false, durable: null, readiness, serverReadinessUi };
  const durable = durableCloseFrom({ companyId: ctx.companyId, ...body, terminal: true }, ctx);
  if (!durable) throw new Error("close-state response could not be verified");
  return { ok: true, terminal: true, durable, readiness, serverReadinessUi };
}

const normaliseName = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/* Keys refreshed after a verified close: rounds, the round's close-state and
   pending preview, and every cap-table read (the close freezes the round). */
function invalidateAfterClose(roundId: string, companyId: string) {
  queryClient.invalidateQueries({ queryKey: ["/api/rounds"] });
  queryClient.invalidateQueries({ queryKey: [`/api/founder/rounds/${roundId}/pending-commitments`] });
  queryClient.invalidateQueries({ queryKey: [`/api/founder/rounds/${roundId}/close-state`] });
  queryClient.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey[0];
      if (typeof k !== "string") return false;
      /* RL2779 integration (Opus post-build F2): the founder Cap Table page and the round
         detail read ["/api/companies", companyId, "securities" | "cap-table" | "attribution"];
         they are refreshed too, so no page shows the pre-close state for its stale window. */
      if (k === "/api/companies") return q.queryKey[1] === companyId;
      return k.startsWith("/api/founder/captable") || k.startsWith("/api/captable") || k.startsWith("/api/comms/cap-table");
    },
  });
}

type ClosePhase = "idle" | "closing" | "refused" | "unknown" | "verifying" | "not_closed";

/* v26.65 #7 U3 — the panel's close state is isolated per signed-in actor,
   company and round: a context change remounts the inner panel, so no proof,
   phase, acknowledgement or in-flight continuation crosses contexts. The actor
   comes from the authenticated session (useEntitlement), never the role chip. */
export default function CloseRoundPanel(props: Props) {
  const ent = useEntitlement();
  const actorId = ent.data?.isAuthed === true && typeof ent.data.userId === "string" && ent.data.userId.length > 0 ? ent.data.userId : null;
  /* No fallback company: without the active company the close cannot be bound. */
  const companyId = typeof props.companyId === "string" ? props.companyId : "";
  return (
    <CloseRoundPanelInner
      key={`${actorId ?? "no-session"}|${companyId}|${props.roundId}`}
      {...props}
      companyId={companyId}
      actorId={actorId}
      sessionLoading={ent.isLoading}
    />
  );
}

function CloseRoundPanelInner({ roundId, companyId = "", roundName, actorId, sessionLoading, accessLocked = false }: Props & { actorId: string | null; sessionLoading: boolean }) {
  const { toast } = useToast();
  const closeLock = useRef(false);
  /* Unmount guard. The inner panel is keyed by actor/company/round, so a
     context replacement unmounts this instance: no continuation started here
     may toast, invalidate or set state afterwards. Layout-effect cleanup runs
     synchronously in the commit that removes this instance. */
  const live = useRef(true);
  useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const mountedAt = useRef(Date.now());
  const ctx: CloseContext | null = actorId && companyId ? { roundId, companyId, actorId } : null;
  const [phase, setPhase] = useState<ClosePhase>("idle");
  const [refusal, setRefusal] = useState<string | null>(null);
  const [refusalBlockers, setRefusalBlockers] = useState<CloseBlocker[]>([]);
  const [verified, setVerified] = useState<DurableClose | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typedName, setTypedName] = useState("");
  /* v26.65 #7 — strict durable close state; never the cached round. Keyed by
     actor/company/round and always refetched on mount; only a successful read
     completed after this mount is proof. Cached data from an earlier mount or
     retained after a failed refetch is not. */
  const closeStateQuery = useQuery<CloseStateRead>({
    queryKey: [`/api/founder/rounds/${roundId}/close-state`, actorId, companyId],
    queryFn: () => readCloseState(ctx!),
    enabled: ctx !== null,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });
  const freshRead = closeStateQuery.status === "success" && !closeStateQuery.isFetching &&
    closeStateQuery.dataUpdatedAt >= mountedAt.current ? closeStateQuery.data : undefined;
  const boundVerified = verified && ctx && verified.roundId === ctx.roundId && verified.companyId === ctx.companyId && verified.actorId === ctx.actorId ? verified : null;
  const serverClosed: DurableClose | null = boundVerified ?? freshRead?.durable ?? null;
  const isClosed = serverClosed !== null;
  const openRead = freshRead && !freshRead.terminal ? freshRead : undefined;
  const showReadiness = openRead ? openRead.serverReadinessUi : true;
  /* Flag on: the fresh server read-out must say ready. Flag off: the read-out
     is hidden and the server alone refuses a close that is not ready. */
  const readyToClose = !!openRead && (!openRead.serverReadinessUi || openRead.readiness.ready);
  // v25.48.2 Q13 — pending (un-confirmed) soft-circle commitments that a close
  // will lapse. Drives the pre-finalize warning + acknowledgement.
  const [ackLapse, setAckLapse] = useState(false);
  const pending = useQuery<{ ok: boolean; count: number; totalMinor: number }>({
    queryKey: [`/api/founder/rounds/${roundId}/pending-commitments`, actorId, companyId],
    queryFn: async () => (await apiRequest("GET", `/api/founder/rounds/${encodeURIComponent(roundId)}/pending-commitments`)).json(),
    enabled: !isClosed && ctx !== null,
    staleTime: 10_000,
  });
  /* v26.65 #7 — a failed or malformed preview is NOT zero pending commitments. */
  const pendingReady = pending.isSuccess && pending.data?.ok === true &&
    Number.isSafeInteger(pending.data?.count) && (pending.data?.count ?? -1) >= 0;
  const pendingCount = pendingReady ? (pending.data!.count) : 0;
  const closeBusy = phase === "closing" || phase === "verifying" || phase === "unknown";
  const canClose = !!ctx && !isClosed && !closeBusy && readyToClose && pendingReady && (pendingCount === 0 || ackLapse);

  /* The name typed in the confirmation must match the round's recorded name
     (from the server read; the page's copy as a fallback). A round with no
     recorded name is confirmed by typing the word "close". */
  const expectedName = (openRead?.readiness.summary.roundName ?? "").trim() || (roundName ?? "").trim();
  const confirmWord = expectedName || "close";
  const typedMatches = normaliseName(typedName) === normaliseName(confirmWord);

  /* v26.65 #7 — local effects run ONLY after the server close is verified. */
  function sealVerified(durable: DurableClose, alreadyClosed: boolean) {
    if (!live.current) return;
    setVerified(durable);
    setPhase("idle");
    setRefusal(null);
    setRefusalBlockers([]);
    /* Post-commit listener: a refresh failure must never turn a verified
       close into an error or skip its confirmation. */
    try { invalidateAfterClose(roundId, durable.companyId); } catch { /* the next read refreshes */ }
    if (alreadyClosed) {
      toast({ title: "Round already closed", description: "The server had already recorded this round as closed. Nothing was changed." });
      return;
    }
    toast({ title: "Round closed", description: "The server recorded the close in the round's own currency." });
  }

  async function reconcileUnknown() {
    if (!live.current || !ctx) return;
    setPhase("verifying");
    try {
      const read = await readCloseState(ctx);
      if (!live.current) return;
      if (read.terminal && read.durable) { sealVerified(read.durable, false); return; }
      setPhase("not_closed");
      void closeStateQuery.refetch();
      toast({ title: "Round not closed", description: "The server shows this round is still open. You can try closing it again." });
    } catch {
      if (!live.current) return;
      setPhase("unknown");
      toast({ title: "Close outcome unknown", description: "The close could not be confirmed. Verify again before taking any other action.", variant: "destructive" });
    }
  }

  async function commitClose() {
    if (closeLock.current || !canClose || !ctx || !typedMatches) return;
    closeLock.current = true;
    setConfirmOpen(false);
    setPhase("closing");
    setRefusal(null);
    setRefusalBlockers([]);
    try {
      let body: { ok?: unknown; alreadyClosed?: unknown; round?: { id?: unknown } | null; durable?: unknown } | null = null;
      try {
        const res = await apiRequest("POST", `/api/founder/rounds/${encodeURIComponent(roundId)}/close`, {
          reason: "manual_close",
          // v25.48.2 Q13 — founder acknowledged the warning; lapse un-confirmed
          // commitments server-side (confirmed/wired/committed are preserved).
          lapsePending: pendingCount > 0,
        });
        body = await res.json();
      } catch (err) {
        if (!live.current) return;
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          const payload = err.payload as { error?: unknown; blockers?: unknown } | null;
          const code = payload?.error;
          const copy = (typeof code === "string" && CLOSE_REFUSAL_COPY[code]) || "The server refused to close this round. Nothing was changed.";
          const blockers = Array.isArray(payload?.blockers) ? payload!.blockers.map(blockerFrom).filter((b): b is CloseBlocker => b !== null) : [];
          setRefusal(copy);
          setRefusalBlockers(blockers);
          setPhase("refused");
          /* A refusal may mean the readiness changed: read it again. */
          void closeStateQuery.refetch();
          toast({ title: "Round not closed", description: copy, variant: "destructive" });
          return;
        }
        await reconcileUnknown();
        return;
      }
      if (!live.current) return;
      const durable = body?.ok === true && body.round?.id === roundId ? durableCloseFrom(body.durable, ctx) : null;
      if (durable && typeof body?.alreadyClosed === "boolean") { sealVerified(durable, body.alreadyClosed); return; }
      await reconcileUnknown();
    } finally {
      closeLock.current = false;
    }
  }

  const summary = openRead?.readiness.summary;
  const blockers = openRead?.readiness.blockers ?? [];

  return (
    <div className="space-y-4" data-testid="panel-close-round">
      {/* Step 1 — the server's readiness check */}
      {!isClosed && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-muted-foreground" />Step 1 — Check the round is ready to close</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3" data-testid="close-readiness-intro">
              Closing a round ends fundraising for it and locks its record. Capavate first checks that every investment you received is on the cap table, so the round you close matches the money in your account.
            </p>
            {summary && showReadiness && (
              <p className="text-sm mb-3" data-testid="close-readiness-summary">
                For this round right now: {summary.committedEntries} investment{summary.committedEntries === 1 ? " is" : "s are"} on the cap table, {summary.fundedAwaitingCommit} {summary.fundedAwaitingCommit === 1 ? "is" : "are"} funded but not yet on the cap table, and {summary.pendingSoftCircles} soft-circle commitment{summary.pendingSoftCircles === 1 ? " is" : "s are"} still pending.
              </p>
            )}
            {openRead && showReadiness && openRead.readiness.ready && (
              <div className="flex items-start gap-3 rounded-md border border-emerald-300 bg-emerald-50 p-3" data-testid="close-readiness-ready">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <div className="text-sm text-emerald-900">
                  <div className="font-semibold">Ready to close</div>
                  <p>Nothing is holding this round open. You can close it in step 3.</p>
                </div>
              </div>
            )}
            {openRead && showReadiness && blockers.length > 0 && (
              <div className="rounded-md border border-rose-300 bg-rose-50 p-3" data-testid="close-readiness-blocked">
                <div className="font-semibold text-rose-900 flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-rose-700" />This round cannot close yet</div>
                <ul className="mt-2 space-y-2">
                  {blockers.map((b, i) => (
                    <li key={`${b.code}-${i}`} className="text-sm text-rose-900" data-testid={`close-blocker-${b.code}`}>
                      {b.message}
                      {b.fixPath && <> <FixLink path={b.fixPath} /></>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {openRead && !showReadiness && (
              <p className="text-sm text-muted-foreground" data-testid="close-readiness-hidden">
                The readiness check is not shown on this screen. The server still checks the round when you close it and will say what to fix if it is not ready.
              </p>
            )}
            {ctx && !openRead && !closeStateQuery.isError && (
              <p className="text-sm text-muted-foreground" data-testid="close-readiness-loading">Checking the round…</p>
            )}
            {ctx && (
              <div className="mt-3">
                <Button size="sm" variant="outline" disabled={closeStateQuery.isFetching || closeBusy} onClick={() => void closeStateQuery.refetch()} data-testid="button-recheck-readiness">
                  <RefreshCw className={`h-4 w-4 mr-2 ${closeStateQuery.isFetching ? "animate-spin" : ""}`} />Check again
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* v25.48.2 Q13 — pending-commitment warning (shown before finalize when any
          un-confirmed soft-circle exists). Confirmed/wired/committed are preserved. */}
      {readyToClose && !isClosed && (pending.isError || (pending.isSuccess && !pendingReady)) && (
        <Card className="border-amber-300 bg-amber-50" data-testid="close-pending-unavailable">
          <CardContent className="py-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-semibold text-amber-900">Pending commitments could not be checked</div>
              <p className="text-sm text-amber-800 mt-1">The round cannot be closed until Capavate can show which pending commitments a close would lapse.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => void pending.refetch()} data-testid="button-retry-pending">Retry</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {readyToClose && !isClosed && pendingReady && pendingCount > 0 && (
        <Card className="border-amber-300 bg-amber-50" data-testid="close-pending-warning">
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-700 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-semibold text-amber-900">
                  Step 2 — {pendingCount} pending commitment{pendingCount === 1 ? "" : "s"} will be closed out and marked lapsed
                </div>
                <p className="text-sm text-amber-800 mt-1">
                  These are un-confirmed / open soft-circles. Closing the round will mark them
                  <strong> lapsed</strong> (not funded) with an audit-trail entry. Confirmed, wired, and
                  committed commitments are <strong>not</strong> affected.
                </p>
                <label className="flex items-center gap-2 mt-3 text-sm text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ackLapse}
                    onChange={(e) => setAckLapse(e.target.checked)}
                    data-testid="checkbox-ack-lapse"
                  />
                  I understand these {pendingCount} pending commitment{pendingCount === 1 ? "" : "s"} will be lapsed.
                </label>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3 — close */}
      {!isClosed && (
        <Card className="border-[hsl(0_100%_40%)] bg-[hsl(0_100%_40%)]/5">
          <CardContent className="py-4 flex items-center gap-3">
            {accessLocked && <AccessLock companyId={companyId} surface="round-close" variant="mark" />}
            <div className="flex-1">
              <div className="font-semibold">Step 3 — Close the round</div>
              <p className="text-sm text-muted-foreground">
                {readyToClose
                  ? <>Click <strong>Close round</strong>, then type the round's name to confirm. The close is recorded permanently under your signed-in account.</>
                  : "Close round becomes available once the check in step 1 passes."}
              </p>
            </div>
            <Button onClick={() => { setTypedName(""); setConfirmOpen(true); }} disabled={!canClose || accessLocked} className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white" data-testid="button-commit-close">
              {phase === "closing" ? "Closing…" : "Close round"} <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </CardContent>
          {refusal && phase === "refused" && (
            <CardContent className="pt-0 pb-4">
              <p role="alert" className="text-sm text-rose-800" data-testid="close-refused">Round not closed. {refusal}</p>
              {refusalBlockers.length > 0 && (
                <ul className="mt-2 space-y-1" data-testid="close-refused-blockers">
                  {refusalBlockers.map((b, i) => <li key={`${b.code}-${i}`} className="text-sm text-rose-800">{b.message}</li>)}
                </ul>
              )}
            </CardContent>
          )}
          {phase === "not_closed" && (
            <CardContent className="pt-0 pb-4"><p role="status" className="text-sm" data-testid="close-not-closed">Round not closed. The server shows it is still open; you can try again.</p></CardContent>
          )}
          {(phase === "unknown" || phase === "verifying") && (
            <CardContent className="pt-0 pb-4 flex items-center gap-3">
              <p role="status" className="text-sm flex-1" data-testid="close-outcome-unknown">Close outcome unknown. The server response could not be confirmed; closing stays disabled until the round's state is verified.</p>
              <Button size="sm" variant="outline" disabled={phase === "verifying"} onClick={() => void reconcileUnknown()} data-testid="button-verify-close">{phase === "verifying" ? "Verifying…" : "Verify again"}</Button>
            </CardContent>
          )}
        </Card>
      )}

      <Dialog open={confirmOpen && canClose} onOpenChange={(o) => { if (!o) setConfirmOpen(false); }}>
        <DialogContent data-testid="dialog-confirm-close">
          <DialogHeader>
            <DialogTitle>Close this round?</DialogTitle>
            <DialogDescription>
              Closing ends fundraising for this round and cannot be undone from this screen.
              {pendingCount > 0 ? ` ${pendingCount} pending commitment${pendingCount === 1 ? "" : "s"} will be marked lapsed.` : ""}
              {" "}To confirm, type {expectedName ? "the round's name" : "the word"} <strong data-testid="text-confirm-word">{confirmWord}</strong> below.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder={confirmWord}
            aria-label="Type the round name to confirm"
            data-testid="input-confirm-round-name"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} data-testid="button-cancel-close">Cancel</Button>
            <Button onClick={() => void commitClose()} disabled={!typedMatches || !canClose || accessLocked} className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white" data-testid="button-confirm-close">
              Close round
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!ctx && !sessionLoading && (
        <p role="status" className="text-xs text-muted-foreground" data-testid="close-session-unavailable">Your signed-in session or company could not be confirmed, so this round cannot be closed from here.</p>
      )}

      {!isClosed && closeStateQuery.isError && (
        <p role="status" className="text-xs text-muted-foreground" data-testid="close-state-unavailable">The round's close state and readiness could not be read. It is not shown as closed, and it cannot be closed until the check succeeds.</p>
      )}

      {serverClosed && (
        <Card className="border-emerald-300 bg-emerald-50 ">
          <CardContent className="py-5 flex items-start gap-3">
            <Lock className="h-5 w-5 text-emerald-700 mt-0.5" />
            <div>
              <div className="font-semibold text-emerald-900 " data-testid="close-server-closed">Round closed and sealed</div>
              <p className="text-sm text-emerald-800 mt-1">
                The server recorded this round as {closeStateLabel(serverClosed.closeState).toLowerCase()}, in {closeCurrencyLabel(serverClosed.currency)}.
                {" "}Recorded close date: <span data-testid="close-recorded-close-date">{serverClosed.closeDate ? fmtDate(serverClosed.closeDate) : "not recorded"}</span>.
                {" "}<span data-testid="close-execution-time-note">This is the round's stored close date, which can be a scheduled date; the time the close was performed is not shown here.</span>{" "}
                The close was recorded under the signed-in founder account.
              </p>
              {/* WAVE 22 · ITEM 1 — sibling paragraph. States plainly that this
                  screen records no client-side IP or identity hash ("not
                  captured"), so an empty field is never mistaken for a lost value. */}
              <p className="text-xs text-emerald-800/80 mt-2" data-testid="close-audit-capture-note">
                Your browser's IP address and an identity hash are <strong>not captured</strong> on this screen: a browser cannot observe its own
                public address. The address the server actually observed is stamped on the durable audit record.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** In-page fixes (a `#anchor` on the current page) scroll to the section;
 *  other fixes navigate. */
function FixLink({ path }: { path: string }) {
  const hash = path.includes("#") ? path.slice(path.indexOf("#") + 1) : "";
  const base = path.includes("#") ? path.slice(0, path.indexOf("#")) : path;
  const onPage = hash && typeof window !== "undefined" && (base === "" || window.location.pathname === base);
  if (onPage) {
    return (
      <a
        href={`#${hash}`}
        className="underline font-medium"
        data-testid="link-close-blocker-fix"
        onClick={(e) => {
          const el = document.getElementById(hash);
          if (!el) return;
          e.preventDefault();
          el.scrollIntoView({ block: "center" });
          (el as HTMLElement).focus?.();
        }}
      >
        Go to where this is fixed
      </a>
    );
  }
  return <Link href={path} className="underline font-medium" data-testid="link-close-blocker-fix">Go to where this is fixed</Link>;
}
