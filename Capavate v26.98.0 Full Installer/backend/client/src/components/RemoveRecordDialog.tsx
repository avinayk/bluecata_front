/**
 * Release 26.96.0 · the shared confirmation window for ending a record (remove a pipeline card, remove a portfolio
 * profile, withdraw a referral, withdraw a subscription, unlink a partner as an administrator) and its outcome
 * messages. Release 26.97.0 adds six actions to it: remove a chapter, end an engagement, reopen an engagement and
 * withdraw a hand-over request as a partner, and end or reopen an engagement as an administrator.
 *
 * The component holds no text of its own. Every string it shows is a field of `RemoveRecordCopy`, read from the
 * guidance records through `useRemoveRecordCopy`, with the seeded wording of the same record as the fallback while
 * no approved record can be read.
 *
 * Outcomes. A reply is treated as the application's own only when its body is JSON with a string `error` field. The
 * status and the code are read from the error's own fields, never from its message, which can be a substituted
 * status sentence. A server sentence is shown only when the reply's own `message` passes the existing
 * `isMachineFacing` test. Only the refusals listed below, each made before any write, say that nothing was changed.
 * Any reply that is not listed says that the change could not be confirmed.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ApiError } from "@/lib/queryClient";
import { isMachineFacing } from "@/lib/failureMessage";
import { useGuidance, guidanceBody, guidanceTitle } from "@/lib/guidance";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { ADMIN_WAVE_E_SEED } from "@/lib/adminCopy.waveE.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { ADMIN_WAVE_H_SEED } from "@/lib/adminCopy.waveH.generated";
import { FOUNDER_WAVE_G_SEED } from "@/lib/founderCopy.waveG.generated";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";

export type ActionKeys =
  "pipeline_card" | "portfolio_profile" | "referral" | "subscription" | "admin_unlink"
  | "chapter" | "engagement_end" | "engagement_reopen" | "handover_withdraw"
  | "admin_engagement_end" | "admin_engagement_reopen"
  | "founder_partner_stop"
  | "team_member" | "billing_cancel" | "note";
type Outcome = { ok: true } | { ok: false; kind: "already_ended" };
/** Thrown by onConfirm when the client itself decides not to send the request. */
export class RemoveRefusal extends Error {
  constructor(public readonly body: string) { super("REMOVE_REFUSED_ON_CLIENT"); }
}
/** Thrown by onConfirm when the record shown changed while the dialog was open. */
export class RemoveSubjectChanged extends Error {
  constructor() { super("REMOVE_SUBJECT_CHANGED"); }
}
export interface RemoveRecordCopy {
  title: string; does: string; stays: string; undo: string;
  which?: string | null;   // e.g. the subscription line, already built from rows
  extra?: string | null;   // the seat line
  otherEffects?: string | null;  // admin only: investor checks and conflict rules
  headingDoes: string; headingStays: string; headingUndo: string;
  confirmLabel: string; cancelLabel: string; workingLabel: string;
  doneTitle: string; doneBody: string;
  notSavedTitle: string; notSavedBody: string;
  unconfirmedTitle: string; unconfirmedBody: string;
  unavailableTitle: string; unavailableBody: string;
  alreadyEndedTitle: string; alreadyEndedBody: string;
  refusedTitle: string; refusedBody: string;
  changedTitle: string; changedBody: string;
  roleRefusedTitle?: string; roleRefusedBody?: string;  // partner only
  /** Set for an action that restores a record (reopen an engagement): the confirm button is the standard one, not red. */
  restores?: true;
}

/** What the window does after an attempt. `stay` outcomes keep the window open and are shown as errors. */
type Settled =
  | { kind: "done"; lines: string[] }
  | { kind: "already_ended" }
  | { kind: "unconfirmed" }
  | { kind: "unavailable" }
  | { kind: "changed" }
  | { kind: "refused_on_client"; body: string }
  | { kind: "not_saved" }
  | { kind: "role_refused" }
  | { kind: "refused"; message: string | null };

/** The replies that mean the record is not available here. */
const NOT_AVAILABLE_CODES: ReadonlySet<string> = new Set([
  "DEAL_NOT_FOUND", "PROMOTION_NOT_FOUND", "SPV_NOT_FOUND", "SUBSCRIPTION_NOT_FOUND", "COMPANY_NOT_FOUND",
  "CHAPTER_NOT_FOUND", "ENGAGEMENT_NOT_FOUND", "HANDOVER_NOT_FOUND",
]);

/**
 * Every refusal the requests can send that is made before any write: status, code, whether the code carries a
 * detail after a colon (matched on the part before it), and whether the server's own sentence may be shown.
 */
const REFUSED_BEFORE_ANY_WRITE: ReadonlyArray<{ status: number; code: string; prefix?: true; hideMessage?: true }> = [
  // every request: the write origin check. Its sentence is about the request, not about the person's action.
  { status: 403, code: "origin_not_allowed", hideMessage: true },
  // every partner request: sign-in, the limiter, the partner and agreement gates
  { status: 401, code: "PARTNER_AUTH_REQUIRED" },
  { status: 429, code: "rate_limited" },
  { status: 503, code: "PARTNER_STATE_UNAVAILABLE" },
  { status: 503, code: "AGREEMENT_STATE_UNAVAILABLE" },
  { status: 403, code: "PARTNER_NOT_FOUND" },
  { status: 403, code: "PARTNER_NOT_ACTIVE" },
  { status: 403, code: "AGREEMENT_RESIGN_REQUIRED" },
  { status: 403, code: "AGREEMENT_NOT_SIGNED" },
  { status: 403, code: "PARTNER_SUB_ROLE_INSUFFICIENT" },
  // referral: the sentence sent with this code is an exception's own text, never written for a person
  { status: 400, code: "WITHDRAW_FAILED", hideMessage: true },
  // subscription: the status and amount checks, and the store's refusals thrown before its write
  { status: 400, code: "SUBSCRIPTION_STATUS_REQUIRED" },
  { status: 400, code: "INVALID_SUBSCRIPTION_STATUS", prefix: true },
  { status: 400, code: "INVALID_WIRED_MINOR", prefix: true },
  { status: 409, code: "ILLEGAL_SUBSCRIPTION_TRANSITION", prefix: true },
  // administrator unlink
  { status: 401, code: "UNAUTHORIZED" },
  { status: 403, code: "ADMIN_REQUIRED" },
  { status: 403, code: "ACCOUNT_SUSPENDED" },
  { status: 503, code: "ACCOUNT_STATUS_UNAVAILABLE" },
  { status: 400, code: "EXPECTED_LINK_REQUIRED" },
  // reopen of an engagement that is not ended: refused on the status check, before the first write
  { status: 409, code: "ENGAGEMENT_NOT_ENDED" },
  // remove a chapter: both are refused before the one write. The page shows its own approved sentence for them.
  { status: 403, code: "CHAPTER_SCOPING_REQUIRED", hideMessage: true },
  { status: 409, code: "CHAPTER_IN_USE", hideMessage: true },
];

/** The reply's own sentence, when it has one a person can read. */
function readableMessage(payload: Record<string, unknown>): string | null {
  const message = payload.message;
  return typeof message === "string" && !isMachineFacing(message) ? message.trim() : null;
}

/** Reads a failed attempt. Anything that is not a listed outcome is "could not confirm". */
function readFailure(
  err: unknown,
  mapRefusal: ((status: number, code: string | null) => "not_linked" | "already_ended" | "changed" | "refused" | null) | undefined,
): Settled {
  if (err instanceof RemoveRefusal) return { kind: "refused_on_client", body: err.body };
  if (err instanceof RemoveSubjectChanged) return { kind: "changed" };
  if (!(err instanceof ApiError)) return { kind: "unconfirmed" };
  const payload = err.payload;
  if (typeof payload !== "object" || payload === null || typeof (payload as Record<string, unknown>).error !== "string") {
    return { kind: "unconfirmed" };
  }
  const reply = payload as Record<string, unknown>;
  const status = err.status;
  const code = err.code;
  if (code === null) return { kind: "unconfirmed" };

  const mapped = mapRefusal ? mapRefusal(status, code) : null;
  if (mapped === "not_linked" || mapped === "already_ended") return { kind: "already_ended" };
  if (mapped === "changed") return { kind: "changed" };
  if (mapped === "refused") return { kind: "refused", message: readableMessage(reply) };

  if (status === 503 && code === "WRITE_NOT_DURABLE") return { kind: "not_saved" };
  if (status === 404 && NOT_AVAILABLE_CODES.has(code)) return { kind: "unavailable" };
  const head = code.split(":")[0];
  const listed = REFUSED_BEFORE_ANY_WRITE.find((r) => r.status === status && (r.prefix ? r.code === head : r.code === code));
  if (!listed) return { kind: "unconfirmed" };
  if (listed.code === "PARTNER_SUB_ROLE_INSUFFICIENT") return { kind: "role_refused" };
  return { kind: "refused", message: listed.hideMessage ? null : readableMessage(reply) };
}

/** One sentence per line of the given text. */
function Lines({ text, firstIsHeading }: { text: string; firstIsHeading?: boolean }) {
  const lines = text.split("\n").filter((line) => line.trim().length > 0);
  return (
    <>
      {lines.map((line, i) => (
        <p key={i} className={firstIsHeading && i === 0 && lines.length > 1 ? "font-medium text-foreground" : undefined}>{line}</p>
      ))}
    </>
  );
}

export function RemoveRecordDialog<T>(props: {
  open: boolean; onOpenChange: (o: boolean) => void;
  copy: RemoveRecordCopy;
  onConfirm: () => Promise<T>;           // the request; apiRequest throws on non-2xx
  confirmReply: (reply: T) => Outcome | null; // null = reply does not confirm the captured id and status
  onSettled: (reply: T | null) => void;  // refresh the authoritative view, on every outcome
  renderDone?: (reply: T) => string[];   // admin: extra lines, each one a full guidance body
  mapRefusal?: (status: number, code: string | null) => "not_linked" | "already_ended" | "changed" | "refused" | null; // administrator unlink: 404 and 409 code split
  testid: string;
}): JSX.Element {
  const { open, onOpenChange, copy, onConfirm, confirmReply, onSettled, renderDone, mapRefusal, testid } = props;
  const { toast } = useToast();
  const [working, setWorking] = useState(false);
  const running = useRef(false);

  async function run() {
    if (running.current) return;
    running.current = true;
    setWorking(true);
    let reply: T | null = null;
    let settled: Settled;
    try {
      const got = await onConfirm();
      reply = got;
      let outcome: Outcome | null = null;
      try { outcome = confirmReply(got); } catch { outcome = null; }
      if (outcome === null) settled = { kind: "unconfirmed" };
      else if (outcome.ok) {
        let lines: string[] = [];
        try { lines = renderDone ? renderDone(got) : []; } catch { lines = []; }
        settled = { kind: "done", lines };
      } else settled = { kind: "already_ended" };
    } catch (err) {
      settled = readFailure(err, mapRefusal);
    }
    running.current = false;
    setWorking(false);

    let stay = false;
    let title: string;
    let body: ReactNode;
    switch (settled.kind) {
      case "done":
        title = copy.doneTitle;
        body = settled.lines.length === 0 ? copy.doneBody : (
          <div className="space-y-1">
            <p>{copy.doneBody}</p>
            {settled.lines.map((line, i) => <p key={i}>{line}</p>)}
          </div>
        );
        break;
      case "already_ended": title = copy.alreadyEndedTitle; body = copy.alreadyEndedBody; break;
      case "unavailable": title = copy.unavailableTitle; body = copy.unavailableBody; break;
      case "changed": title = copy.changedTitle; body = copy.changedBody; break;
      case "refused_on_client": title = copy.refusedTitle; body = settled.body; break;
      case "not_saved": stay = true; title = copy.notSavedTitle; body = copy.notSavedBody; break;
      case "role_refused":
        stay = true;
        // The role sentence is a partner record. Without it, the refusal still says only what is true.
        title = copy.roleRefusedTitle ?? copy.refusedTitle;
        body = copy.roleRefusedBody ?? copy.refusedBody;
        break;
      case "refused": stay = true; title = copy.refusedTitle; body = settled.message ?? copy.refusedBody; break;
      default: title = copy.unconfirmedTitle; body = copy.unconfirmedBody; break;
    }
    toast(stay ? { variant: "destructive", title, description: body } : { title, description: body });
    if (!stay) onOpenChange(false);
    try { onSettled(reply); } catch { /* the outcome above stands whatever the refresh does */ }
  }

  // The window is never taller than the screen: a long text (the administrator unlink) scrolls inside it.
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (working && !next) return; onOpenChange(next); }}>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" data-testid={`${testid}-dialog`}>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              {copy.which ? <p className="font-medium text-foreground" data-testid={`${testid}-which`}>{copy.which}</p> : null}
              <div>
                <p className="font-medium text-foreground">{copy.headingDoes}</p>
                <p data-testid={`${testid}-does`}>{copy.does}</p>
              </div>
              <div>
                <p className="font-medium text-foreground">{copy.headingStays}</p>
                <p data-testid={`${testid}-stays`}>{copy.stays}</p>
              </div>
              <div>
                <p className="font-medium text-foreground">{copy.headingUndo}</p>
                <p data-testid={`${testid}-undo`}>{copy.undo}</p>
              </div>
              {copy.extra ? (
                <div className="space-y-2 rounded-md bg-muted p-3" data-testid={`${testid}-extra`}>
                  <Lines text={copy.extra} />
                </div>
              ) : null}
              {copy.otherEffects ? (
                <div className="space-y-2 rounded-md bg-muted p-3" data-testid={`${testid}-other-effects`}>
                  <Lines text={copy.otherEffects} firstIsHeading />
                </div>
              ) : null}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={working} data-testid={`${testid}-cancel`}>{copy.cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: copy.restores ? "default" : "destructive" })}
            disabled={working}
            data-testid={`${testid}-confirm`}
            onClick={(event) => { event.preventDefault(); void run(); }}
          >
            {working ? copy.workingLabel : copy.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The one guidance key behind each slot of the window, per action. */
export function slotKeys(action: ActionKeys) {
  if (action === "admin_engagement_end" || action === "admin_engagement_reopen") {
    // the administrator's two engagement windows: five keys of their own, three result lines of their own, and the
    // shared lines of the unlink window, whose words fit any record
    const a = "admin.company.unlink_partner.";
    const m = "admin.partner.managed_founders.";
    const own = action === "admin_engagement_end" ? `${m}end.` : `${m}reopen.`;
    return {
      dialog: `${own}dialog`, stays: `${own}stays`, undo: `${own}undo`, button: `${own}button`, done: `${own}done`,
      headingDoes: `${a}heading_does`, headingStays: `${a}heading_stays`, headingUndo: `${a}heading_undo`,
      cancel: `${a}cancel`, working: `${a}working`,
      notSaved: `${a}not_saved`, unconfirmed: `${a}unconfirmed`, unavailable: `${m}engagement.unavailable`,
      alreadyEnded: `${m}engagement.already_ended`, refused: `${a}refused`, changed: `${m}engagement.changed`,
      roleRefused: null, extra: [] as string[], otherEffects: null,
    };
  }
  if (action === "founder_partner_stop") {
    // the founder's window for stopping a partner: every line is the founder's own, because a founder is not served
    // the partner's lines
    const f = "founder.partner_stop.";
    return {
      dialog: `${f}dialog`, stays: `${f}stays`, undo: `${f}undo`, button: `${f}button`, done: `${f}done`,
      headingDoes: `${f}heading_does`, headingStays: `${f}heading_stays`, headingUndo: `${f}heading_undo`,
      cancel: `${f}cancel`, working: `${f}working`,
      notSaved: `${f}not_saved`, unconfirmed: `${f}unconfirmed`, unavailable: `${f}unavailable`,
      alreadyEnded: `${f}already_ended`, refused: `${f}refused`, changed: `${f}changed`,
      roleRefused: null, extra: [] as string[], otherEffects: null,
    };
  }
  if (action === "admin_unlink") {
    const a = "admin.company.unlink_partner.";
    return {
      dialog: `${a}dialog`, stays: `${a}stays`, undo: `${a}undo`, button: `${a}button`, done: `${a}done`,
      headingDoes: `${a}heading_does`, headingStays: `${a}heading_stays`, headingUndo: `${a}heading_undo`,
      cancel: `${a}cancel`, working: `${a}working`,
      notSaved: `${a}not_saved`, unconfirmed: `${a}unconfirmed`, unavailable: `${a}unavailable`,
      alreadyEnded: `${a}not_linked`, refused: `${a}refused`, changed: `${a}link_changed`,
      roleRefused: null, extra: [`${a}extra`], otherEffects: `${a}other_effects`,
    };
  }
  const p = "partner.workspace.remove.";
  return {
    dialog: `${p}${action}.dialog`, stays: `${p}${action}.stays`, undo: `${p}${action}.undo`,
    button: `${p}${action}.button`, done: `${p}${action}.done`,
    headingDoes: `${p}heading_does`, headingStays: `${p}heading_stays`, headingUndo: `${p}heading_undo`,
    cancel: `${p}cancel`, working: `${p}working`,
    notSaved: `${p}not_saved`, unconfirmed: `${p}unconfirmed`, unavailable: `${p}unavailable`,
    // a request the founder has answered is no longer waiting; it has not ended, so it has a line of its own
    alreadyEnded: action === "handover_withdraw" ? `${p}handover_withdraw.not_waiting` : `${p}already_ended`,
    refused: `${p}refused`, changed: `${p}changed`,
    roleRefused: `${p}role_refused`,
    // the seat lines: for a card, a profile or a referral. The screen leaves them out for a record with no company.
    extra: action === "pipeline_card" || action === "portfolio_profile" || action === "referral"
      ? [`${p}seat_line`, `${p}seat_zero`] : [],
    otherEffects: null,
  };
}

/**
 * The window's text for one action. The partner window reads `partner.workspace.*` records only and the
 * administrator window `admin.company.unlink_partner.*` and `admin.partner.managed_founders.*` records only. The
 * founder's window reads `founder.partner_stop.*` records only. `which` is left for the screen to build, and the
 * screen sets `extra` to null for a record with no company.
 */
export function useRemoveRecordCopy(action: ActionKeys, audience: "partner" | "admin" | "founder"): RemoveRecordCopy {
  const keys = useMemo(() => {
    const k = slotKeys(action);
    const all = [
      k.dialog, k.stays, k.undo, k.button, k.done, k.headingDoes, k.headingStays, k.headingUndo, k.cancel, k.working,
      k.notSaved, k.unconfirmed, k.unavailable, k.alreadyEnded, k.refused, k.changed, ...k.extra,
      ...(k.roleRefused ? [k.roleRefused] : []), ...(k.otherEffects ? [k.otherEffects] : []),
    ];
    return { k, all };
  }, [action]);
  const g = useGuidance(keys.all, { audience });
  const records = g.status === "ready" ? g.records : null;
  return useMemo(() => {
    const k = keys.k;
    // the seeded wording of every release that seeded a line of this window, a later one winning over an earlier, chosen by audience
    const seed = audience === "admin"
      ? { ...ADMIN_WAVE_E_SEED, ...ADMIN_WAVE_G_SEED, ...ADMIN_WAVE_H_SEED }
      : audience === "founder"
        ? { ...FOUNDER_WAVE_G_SEED, ...FOUNDER_WAVE_H_SEED }
        : { ...PARTNER_WAVE_E_SEED, ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED };
    const title = (key: string) => guidanceTitle(g, key, seed[key]?.title ?? seed[key]?.body);
    const body = (key: string) => guidanceBody(g, key, seed[key]?.body);
    const copy: RemoveRecordCopy = {
      title: title(k.dialog), does: body(k.dialog), stays: body(k.stays), undo: body(k.undo),
      which: null,
      extra: k.extra.length > 0 ? k.extra.map(body).join("\n") : null,
      otherEffects: k.otherEffects ? `${title(k.otherEffects)}\n${body(k.otherEffects)}` : null,
      headingDoes: body(k.headingDoes), headingStays: body(k.headingStays), headingUndo: body(k.headingUndo),
      confirmLabel: body(k.button), cancelLabel: body(k.cancel), workingLabel: body(k.working),
      doneTitle: title(k.done), doneBody: body(k.done),
      notSavedTitle: title(k.notSaved), notSavedBody: body(k.notSaved),
      unconfirmedTitle: title(k.unconfirmed), unconfirmedBody: body(k.unconfirmed),
      unavailableTitle: title(k.unavailable), unavailableBody: body(k.unavailable),
      alreadyEndedTitle: title(k.alreadyEnded), alreadyEndedBody: body(k.alreadyEnded),
      refusedTitle: title(k.refused), refusedBody: body(k.refused),
      changedTitle: title(k.changed), changedBody: body(k.changed),
    };
    if (k.roleRefused) {
      copy.roleRefusedTitle = title(k.roleRefused);
      copy.roleRefusedBody = body(k.roleRefused);
    }
    // reopening restores a record, so its confirm button is not the red one; every other action keeps red
    if (action === "engagement_reopen" || action === "admin_engagement_reopen") copy.restores = true;
    return copy;
    // `g` is rebuilt on every render; its status and its record map are what the text depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, action, audience, g.status, records]);
}
