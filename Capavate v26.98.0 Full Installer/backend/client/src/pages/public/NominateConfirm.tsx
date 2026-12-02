import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppCard } from "@/components/ui/app-card";
import { PageHeader } from "@/components/ui/page-header";
import { apiRequest, ApiError } from "@/lib/queryClient";
import {
  NOMINATION_CONFIRM_PATH,
  NOMINATION_OPTOUT_PATH,
  type NominationConfirmResponse,
  type NominationOptOutResponse,
} from "@shared/companyNomination";

/**
 * HP2670 · Public token pages reached from the two nomination emails.
 *
 *   /nominate/confirm?token=T1          nominator confirms their own address →
 *                                       the founder's registration invitation is sent
 *   /nominate/opt-out?d=<digest>&token=T2   founder asks never to be emailed again
 *
 * Rules (preflight D7): render INERT — no request on mount; the token is read
 * from the URL once and removed with `history.replaceState`; the request is
 * made only when the visitor presses the button (mail scanners that follow
 * links must not confirm or opt out). Repeated presses are idempotent.
 * Rendered without the app shell (bare path in App.tsx).
 */
type Mode = "confirm" | "opt-out";
type Phase = "idle" | "busy" | "done" | "error";

function readParams(): { token: string; digest: string } {
  if (typeof window === "undefined") return { token: "", digest: "" };
  const url = new URL(window.location.href);
  return { token: url.searchParams.get("token") ?? "", digest: url.searchParams.get("d") ?? "" };
}

/** Remove token material from the address bar (history, referrer, screenshots). Idempotent. */
function scrubParams(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("token") && !url.searchParams.has("d")) return;
  url.searchParams.delete("token");
  url.searchParams.delete("d");
  window.history.replaceState(null, "", url.pathname + (url.search ? url.search : ""));
}

export default function NominateConfirm({ mode }: { mode: Mode }) {
  /* Read once in the state initializer (StrictMode runs effects twice in dev; a
     second read after the scrub would see an empty URL). The scrub itself is a
     side effect and stays in the mount effect — idempotent on a second run. */
  const [creds] = useState<{ token: string; digest: string }>(() => readParams());
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string>("");
  const [outcome, setOutcome] = useState<string>("");

  useEffect(() => { scrubParams(); }, []);

  const missing = !creds.token || (mode === "opt-out" && !creds.digest);

  async function act() {
    if (phase === "busy" || missing) return;
    setPhase("busy"); setMessage("");
    try {
      if (mode === "confirm") {
        const res = await apiRequest("POST", NOMINATION_CONFIRM_PATH, { token: creds.token });
        const body = (await res.json()) as NominationConfirmResponse;
        setOutcome(body.outcome);
        setMessage(body.message);
        setPhase(body.ok ? "done" : "error");
      } else {
        const res = await apiRequest("POST", NOMINATION_OPTOUT_PATH, { token: creds.token, d: creds.digest });
        const body = (await res.json()) as NominationOptOutResponse;
        setOutcome(body.ok ? "opted_out" : "invalid");
        setMessage(body.message);
        setPhase(body.ok ? "done" : "error");
      }
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "The request could not be completed. Please retry.");
      setPhase("error");
    }
  }

  const title = mode === "confirm" ? "Confirm your nomination" : "Stop nomination emails";
  const intro = mode === "confirm"
    ? "You asked Capavate to invite a company you hold a position in to register. Press the button to confirm. Only after you confirm do we email the founder."
    : "Press the button to stop Capavate sending nomination emails to this address. This cannot be undone from here; contact Capavate if you change your mind.";
  const button = mode === "confirm" ? "Confirm my nomination" : "Stop nomination emails to this address";

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-xl px-4 py-12" data-testid={`nominate-page-${mode}`}>
        <PageHeader title={title} subtitle={intro} />
        <AppCard className="mt-6 space-y-4 p-6">
          {missing && phase === "idle" ? (
            <p role="alert" className="text-sm text-red-700" data-testid="nominate-page-missing">
              This link is incomplete. Open the link from your email again.
            </p>
          ) : null}
          {phase !== "done" ? (
            <Button type="button" disabled={missing || phase === "busy"} onClick={act} data-testid="nominate-page-action">
              {phase === "busy" ? "Working…" : button}
            </Button>
          ) : null}
          {message ? (
            <p role={phase === "error" ? "alert" : "status"} className={`text-sm ${phase === "error" ? "text-red-700" : ""}`} data-testid="nominate-page-message" data-outcome={outcome}>
              {message}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {mode === "confirm"
              ? "No position is recorded by this request. Your seat appears on Capavate only when the company puts you on its register and invites you."
              : "Capavate keeps a record of this request so the address is never emailed again."}
          </p>
        </AppCard>
      </div>
    </div>
  );
}
