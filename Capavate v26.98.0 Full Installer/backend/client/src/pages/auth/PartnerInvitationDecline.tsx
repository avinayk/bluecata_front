/**
 * Partner Integration API hub · Wave 1 · the page a founder reaches from the "I do not want this account" link
 * in the first email (addendum 4.4 item 4).
 *
 *   /auth/partner-invitation/decline?token=…
 *
 * Opening the page declines nothing: it reads the partner's name for the sentence (a read that changes
 * nothing) and shows one button. Only the button sends the request that declines, so a mail scanner that
 * follows the link has no effect. The page needs no sign-in, because the person has no account.
 *
 * Every sentence is a guidance record of addendum 4.7. A person who is not signed in cannot read the records,
 * so every answer of the two requests that is bound to a real token carries the wording (`wording`: the
 * approved record of each key with its version, else the seeded wording with version null). The page shows
 * that text and sends the version of the confirming sentence back (`shownVersion`), so the server records the
 * hash of exactly what was displayed. Only where no answer carried wording (a link that is not recognised, or
 * a read that failed) does the page read the records itself, with the seeded wording of
 * shared/partnerIntakeGuidance.ts as the last fallback.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/pages/auth/AuthShell";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { interpolate, useGuidance } from "@/lib/guidance";
import { intakeWordingOnScreen } from "@/components/partnerIntake/IntakeRedeemBlocks";
import {
  PARTNER_INTAKE_CLAIM_ENDED,
  PARTNER_INTAKE_DECLINE_CONFIRM,
  PARTNER_INTAKE_DECLINE_DONE,
  PARTNER_INTAKE_DECLINE_FAILED,
  PARTNER_INTAKE_DECLINE_NOT_OPEN,
  type PartnerIntakeGuidanceSeed,
} from "@shared/partnerIntakeGuidance";

export const PARTNER_INVITATION_DECLINE_API = "/api/partner-invitation/decline";

const API_BASE = "__PORT_5000__".startsWith("__") ? "" : "__PORT_5000__";

const KEYS = [
  PARTNER_INTAKE_DECLINE_CONFIRM.key,
  PARTNER_INTAKE_DECLINE_DONE.key,
  PARTNER_INTAKE_DECLINE_FAILED.key,
  PARTNER_INTAKE_DECLINE_NOT_OPEN.key,
  PARTNER_INTAKE_CLAIM_ENDED.key,
] as const;

/** What the page is showing. `open` is the only view with the button. */
type View = "open" | "declined" | "ended" | "not_open";

interface DeclineRead { view: View; partner: string; wording: unknown }

function readToken(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

/** The view an answer of either route leads to; null when the answer says nothing certain (try again). */
function viewOf(status: number, body: { state?: unknown; error?: unknown } | null): View | null {
  if (status === 200) return body?.state === "declined" ? "declined" : body?.state === "invited" ? "open" : null;
  if (status === 410 && body?.error === "INVITATION_ENDED") return "ended";
  if (status === 404 || (status === 409 && body?.error === "ALREADY_CLAIMED")) return "not_open";
  return null;
}

/** The wording an answer carried, or null. */
function wordingOf(body: unknown): unknown {
  return (body as { wording?: unknown } | null)?.wording ?? null;
}

function partnerOf(body: unknown): string {
  const name = (body as { partnerDisplayName?: unknown } | null)?.partnerDisplayName;
  return typeof name === "string" ? name : "";
}

export default function PartnerInvitationDecline() {
  const [token] = useState<string>(() => readToken());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /* What the button's request settled; it replaces what the first read said. */
  const [settled, setSettled] = useState<DeclineRead | null>(null);
  /* Read only: the partner's name and whether the invitation is still open. */
  const readQ = useQuery<DeclineRead>({
    queryKey: [PARTNER_INVITATION_DECLINE_API, token],
    enabled: !!token,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`${API_BASE}${PARTNER_INVITATION_DECLINE_API}?token=${encodeURIComponent(token)}`);
      const body = await res.json().catch(() => null);
      const view = viewOf(res.status, body);
      if (!view) throw new Error("decline_read_failed");
      return { view, partner: partnerOf(body), wording: wordingOf(body) };
    },
  });

  /* The newest wording any answer carried. A refusal of the button may carry text that changed since the read. */
  const [askedAgainWording, setAskedAgainWording] = useState<unknown>(null);
  const served: unknown = settled?.wording ?? askedAgainWording ?? readQ.data?.wording ?? null;
  /* No request is made while an answer's wording is on screen or the first read is still running. */
  const g = useGuidance(served || (token && readQ.isLoading) ? [] : KEYS);
  const words = (seed: PartnerIntakeGuidanceSeed) => intakeWordingOnScreen(served, g, seed);

  async function confirm() {
    if (busy || !token) return;
    setBusy(true);
    setFailed(false);
    /* The version of the confirming sentence on screen, or null when the seeded wording is on screen. */
    const shownVersion = words(PARTNER_INTAKE_DECLINE_CONFIRM).version;
    try {
      const res = await apiRequest("POST", PARTNER_INVITATION_DECLINE_API, { token, shownVersion });
      const body = await res.json().catch(() => null);
      const view = viewOf(res.status, body);
      if (view === "declined") setSettled({ view, partner: "", wording: wordingOf(body) ?? served });
      else setFailed(true);
    } catch (err) {
      const payload = err instanceof ApiError ? err.payload : null;
      const view = err instanceof ApiError ? viewOf(err.status, payload as { error?: unknown } | null) : null;
      if (view && view !== "open") setSettled({ view, partner: partnerOf(payload), wording: wordingOf(payload) ?? served });
      else {
        /* The sentence changed since the page loaded: the current text is shown and the button asks again. */
        if (wordingOf(payload)) setAskedAgainWording(wordingOf(payload));
        setFailed(true);
      }
    } finally {
      setBusy(false);
    }
  }

  const title = (seed: PartnerIntakeGuidanceSeed, vars?: Record<string, string>) => interpolate(words(seed).title, vars);
  const body = (seed: PartnerIntakeGuidanceSeed, vars?: Record<string, string>) => interpolate(words(seed).body, vars);

  const current: DeclineRead | null = settled ?? (token ? readQ.data ?? null : { view: "not_open", partner: "", wording: null });
  const partner = current?.partner || readQ.data?.partner || "";

  if (!current && readQ.isLoading) {
    return (
      <AuthShell title={title(PARTNER_INTAKE_DECLINE_CONFIRM)}>
        <div className="space-y-3" data-testid="partner-decline-loading">
          <div className="h-4 w-2/3 bg-muted animate-pulse rounded" data-testid="partner-decline-loading-line-1" />
          <div className="h-4 w-1/2 bg-muted animate-pulse rounded" data-testid="partner-decline-loading-line-2" />
        </div>
      </AuthShell>
    );
  }

  /* The first read failed: nothing is known about the invitation, and nothing has changed. */
  if (!current) {
    return (
      <AuthShell title={title(PARTNER_INTAKE_DECLINE_FAILED)}>
        <p role="alert" className="text-sm text-red-700" data-testid="partner-decline-read-failed">
          {body(PARTNER_INTAKE_DECLINE_FAILED)}
        </p>
      </AuthShell>
    );
  }

  if (current.view === "declined") {
    return (
      <AuthShell title={title(PARTNER_INTAKE_DECLINE_DONE)}>
        <p role="status" className="text-sm text-muted-foreground" data-testid="partner-decline-done">
          {body(PARTNER_INTAKE_DECLINE_DONE)}
        </p>
      </AuthShell>
    );
  }

  if (current.view === "ended") {
    return (
      <AuthShell title={title(PARTNER_INTAKE_CLAIM_ENDED)}>
        <p className="text-sm text-muted-foreground" data-testid="partner-decline-ended">
          {body(PARTNER_INTAKE_CLAIM_ENDED, { partner })}
        </p>
      </AuthShell>
    );
  }

  if (current.view === "not_open") {
    return (
      <AuthShell title={title(PARTNER_INTAKE_DECLINE_NOT_OPEN)}>
        <p className="text-sm text-muted-foreground" data-testid="partner-decline-not-open">
          {body(PARTNER_INTAKE_DECLINE_NOT_OPEN)}
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={title(PARTNER_INTAKE_DECLINE_CONFIRM)}>
      <div className="space-y-4" data-testid="partner-decline-open">
        <p className="text-sm text-muted-foreground" data-testid="partner-decline-explanation">
          {body(PARTNER_INTAKE_DECLINE_CONFIRM, { partner })}
        </p>
        {failed ? (
          <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" data-testid="partner-decline-failed">
            <p className="font-medium" data-testid="partner-decline-failed-title">{title(PARTNER_INTAKE_DECLINE_FAILED)}</p>
            <p data-testid="partner-decline-failed-body">{body(PARTNER_INTAKE_DECLINE_FAILED)}</p>
          </div>
        ) : null}
        <Button
          type="button"
          className="w-full rounded-full font-semibold"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void confirm()}
          data-testid="button-partner-decline-confirm"
        >
          {title(PARTNER_INTAKE_DECLINE_CONFIRM)}
        </Button>
      </div>
    </AuthShell>
  );
}
