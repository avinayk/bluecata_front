/**
 * MSPV Wave 2 · G2b · W2-05 · the founder's round verification settings and the checks they produced.
 *
 * Reads GET /api/founder/me/rounds/:roundId/verification-optin?checks=... (the current settings version, the
 * checks the provider supports, the quote for the checks selected on the card, the partner firms that may review
 * and the active founder disclosure) and GET /api/founder/me/rounds/:roundId/verification-costs (each check, its
 * status and quoted cost). The quote is asked for again whenever the selected checks change, and saving sends the
 * hash of the quote on screen: when the server's quote differs it refuses with VERIFICATION_QUOTE_STALE, the card
 * shows the new quote and the founder saves again to confirm it (fix round 1, C-01). Turning verification on
 * needs the founder notice accepted first (W1-06 DisclosureNotice). The reviewer is the founder's team or any
 * partner firm with a current consortium link, and a saved partner reviewer stays selected (C-08). Every sentence
 * shown is a guidance record.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { formatMinor } from "@/lib/currency";
import { fmtLocaleDate } from "@/lib/format";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const P = "founder.verification_optin";
const FOUNDER_NOTICE_KEY = "managed_vehicle.founder_notice";
const STATUSES = ["queued", "running", "decided", "not_configured", "failed", "cancelled"] as const;
/* running is the provider's check in progress and not_configured the missing-cost state; both already have records.
   A not_configured check whose quote stopped holding has its own record (fix round 1, A-05). */
const STATUS_KEY: Record<string, string> = {
  queued: `${P}.status.queued`, running: `${P}.pending`, decided: `${P}.status.decided`,
  not_configured: `${P}.cost_not_configured`, failed: `${P}.status.failed`, cancelled: `${P}.status.cancelled`,
};
const QUOTE_CHANGED_KEY = `${P}.status.quote_changed`;
/* A held check while no current quote can be shown: the founder has nothing to review yet (fix round 3, C-R01). */
const QUOTE_UNAVAILABLE_KEY = `${P}.status.quote_unavailable`;
const CHECK_KINDS = ["identity", "screening_sanctions", "screening_pep"] as const;
const KEYS = [
  `${P}.what`, `${P}.cost`, `${P}.who_reviews`, `${P}.disclosure`, `${P}.unavailable`, `${P}.cost_not_configured`,
  `${P}.settings_saved`, `${P}.checks_run`, `${P}.reviewer_not_eligible`, `${P}.enable`, `${P}.unit_cost`, `${P}.save`, `${P}.requests`, `${P}.no_requests`,
  `${P}.reviewer.founder_team`, `${P}.reviewer.partner`, `${P}.quote_stale`, `${P}.quote_provider`, QUOTE_CHANGED_KEY, QUOTE_UNAVAILABLE_KEY, ...CHECK_KINDS.map((k) => `${P}.check.${k}`),
  ...STATUSES.map((st) => STATUS_KEY[st]),
  "verification.provider.frozen_on_request",
  "verification.provider.not_available_for_founder", "verification.provider.not_selected_by_partner", `${P}.reviewer_unlinked`,
] as const;

type ReviewerKind = "founder_team" | "partner";
interface OptinView {
  version: number; enabled: boolean; reviewerKind: ReviewerKind; reviewerPartnerId: string | null;
  checks: string[]; enabledAt: string | null; quoteSnapshot: unknown;
}
interface OptinPayload {
  optin: OptinView | null;
  checksSupported: string[];
  quote: { checks: string[]; providerKey: string | null; providerName: string | null; currency: string | null; costMinor: number | null; quoteHash: string } |
    { state: "provider_unavailable" | "reviewer_unlinked"; code: string; guidanceKey: string };
  reviewers: Array<{ partnerId: string; partnerName: string | null }>;
  disclosureVersionId: string | null;
}
interface CostRow {
  id: string; investorId: string; status: string; costState: string;
  quoteCostMinor: number | null; quoteCurrency: string | null; createdAt: string;
}

function read(g: GuidanceResult, key: string, part: "title" | "body", vars?: Record<string, string | number>): string {
  const r = g.records[key];
  const raw = r ? (part === "title" ? r.title : r.body) : null;
  if (!raw) return GUIDANCE_UNAVAILABLE_TEXT;
  return vars ? interpolate(raw, vars) : raw;
}

export function VerificationOptInCard({ roundId }: { roundId: string }) {
  const base = `/api/founder/me/rounds/${encodeURIComponent(roundId)}`;
  const g = useGuidance(KEYS);
  const [checks, setChecks] = useState<string[] | null>(null);
  const [reviewerKind, setReviewerKind] = useState<ReviewerKind>("founder_team");
  const [reviewerPartnerId, setReviewerPartnerId] = useState<string | null>(null);
  const asked = checks ? [...checks].sort().join(",") : null;
  const reviewerForQuote = reviewerKind === "partner" ? reviewerPartnerId : reviewerPartnerId !== null ? "" : null;
  const params = new URLSearchParams();
  if (asked !== null) params.set("checks", asked);
  if (reviewerForQuote !== null) params.set("reviewerPartnerId", reviewerForQuote);
  const query = params.toString();
  const optin = useQuery<OptinPayload>({
    queryKey: [base, "verification-optin", asked, reviewerForQuote], enabled: !!roundId, retry: false, placeholderData: (prev) => prev,
    queryFn: async () => (await apiRequest("GET", `${base}/verification-optin${query ? `?${query}` : ""}`)).json(),
  });
  const costs = useQuery<{ requests: CostRow[] }>({
    queryKey: [base, "verification-costs"], enabled: !!roundId, retry: false,
    queryFn: async () => (await apiRequest("GET", `${base}/verification-costs`)).json(),
  });
  const [enabled, setEnabled] = useState(false);
  const [noticeVersion, setNoticeVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<{ role: "status" | "alert"; text: string } | null>(null);
  const current = optin.data?.optin ?? null;
  useEffect(() => {
    setEnabled(current?.enabled ?? false);
    setReviewerKind(current?.reviewerKind ?? "founder_team");
    setReviewerPartnerId(current?.reviewerPartnerId ?? null);
    setChecks(current?.checks ?? ["identity"]);
  }, [current?.version]);
  const reviewers = optin.data?.reviewers ?? [];
  const quoteState = optin.data?.quote ?? null;
  const quoteUnavailable = quoteState && "state" in quoteState ? quoteState : null;
  const quote = quoteState && !("state" in quoteState) ? quoteState : null;
  const quoteShown = !!quote && quote.costMinor !== null && !!quote.currency;
  // The quote on screen is the one for the checks selected now; while it is being asked for, nothing is saved.
  const quoteCurrent = !!quote && asked !== null && quote.checks.join(",") === asked && !optin.isFetching;
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", `${base}/verification-optin`, {
      enabled, reviewerKind, reviewerPartnerId: reviewerKind === "partner" ? reviewerPartnerId : null,
      checks, disclosureVersionId: noticeVersion, quoteHash: quote?.quoteHash ?? "",
    })).json(),
    onSuccess: async () => {
      setStatus({ role: "status", text: read(g, `${P}.settings_saved`, "body") });
      await Promise.all([optin.refetch(), costs.refetch()]);
    },
    onError: async (e: unknown) => {
      const key = e instanceof ApiError ? (e.payload as { guidanceKey?: string } | null)?.guidanceKey : undefined;
      setStatus({ role: "alert", text: key && g.records[key] ? read(g, key, "body") : read(g, `${P}.unavailable`, "body") });
      // A stale quote is replaced by the server's current one; the founder confirms it by saving again.
      if (key === `${P}.quote_stale`) await optin.refetch();
    },
  });
  if (!roundId) return null;
  if (optin.isLoading) return null;
  if (optin.isError || !optin.data) {
    return <Card data-testid="verification-optin-card"><CardContent className="pt-4 text-sm" role="status">{read(g, `${P}.unavailable`, "body")}</CardContent></Card>;
  }
  const supported = optin.data.checksSupported.filter((k) => (CHECK_KINDS as readonly string[]).includes(k));
  const selected = checks ?? [];
  // Turning verification on, or keeping it on, records the notice the founder accepts here.
  const needsNotice = enabled && noticeVersion === null;
  // Saving "off" needs an earlier version to turn off; a first version is always an opt-in.
  const canSave = (enabled || current !== null) && selected.length > 0 && !needsNotice && !save.isPending &&
    (!enabled || quoteCurrent) && (!enabled || reviewerKind === "founder_team" || reviewers.some((r) => r.partnerId === reviewerPartnerId));
  const toggleCheck = (k: string, on: boolean) => setChecks((old) => {
    const now = old ?? [];
    return on ? Array.from(new Set([...now, k])) : now.filter((c) => c !== k);
  });
  const rows = costs.data?.requests ?? [];
  return (
    <Card data-testid="verification-optin-card">
      <CardHeader><CardTitle className="text-base">{read(g, `${P}.what`, "title")}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>{read(g, `${P}.what`, "body")}</p>
        <label className="flex gap-2 font-medium">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} data-testid="checkbox-verification-enabled" />
          {read(g, `${P}.enable`, "title")}
        </label>
        <div className="space-y-1">
          <p className="font-medium">{read(g, `${P}.checks_run`, "title")}</p>
          <p className="text-xs text-muted-foreground">{read(g, `${P}.checks_run`, "body")}</p>
          {supported.map((k) => (
            <label key={k} className="flex gap-2">
              <input type="checkbox" checked={selected.includes(k)} onChange={(e) => toggleCheck(k, e.target.checked)} data-testid={`checkbox-verification-check-${k}`} />
              {read(g, `${P}.check.${k}`, "title")}
            </label>
          ))}
        </div>
        <fieldset className="space-y-1">
          <legend className="font-medium">{read(g, `${P}.who_reviews`, "title")}</legend>
          <p className="text-xs text-muted-foreground">{read(g, `${P}.who_reviews`, "body")}</p>
          <label className="flex gap-2">
            <input type="radio" name={`reviewer-${roundId}`} checked={reviewerKind === "founder_team"} onChange={() => setReviewerKind("founder_team")} data-testid="radio-reviewer-founder_team" />
            {read(g, `${P}.reviewer.founder_team`, "title")}
          </label>
          {reviewers.map((r) => (
            <label key={r.partnerId} className="flex gap-2">
              <input type="radio" name={`reviewer-${roundId}`} checked={reviewerKind === "partner" && reviewerPartnerId === r.partnerId}
                onChange={() => { setReviewerKind("partner"); setReviewerPartnerId(r.partnerId); }} data-testid={`radio-reviewer-partner-${r.partnerId}`} />
              {read(g, `${P}.reviewer.partner`, "title")}: {r.partnerName ?? ""}
            </label>
          ))}
        </fieldset>
        <div className="rounded-md bg-muted p-3" data-testid="verification-cost">
          <p className="font-medium">{read(g, `${P}.cost`, "title")}</p>
          {quoteUnavailable ? <p role="alert" data-testid="verification-quote-unavailable">{read(g, quoteUnavailable.guidanceKey, "body")}</p>
            : quote && quote.costMinor !== null && quote.currency ? <>
            <p data-testid="verification-quote-cost">{read(g, `${P}.unit_cost`, "body", { amount: formatMinor(quote.costMinor, quote.currency) })}</p>
            <p data-testid="verification-quote-provider">{read(g, `${P}.quote_provider`, "body", { provider: quote.providerName ?? quote.providerKey ?? "" })}</p>
          </> : <p>{read(g, `${P}.cost_not_configured`, "body")}</p>}
          <p className="text-xs">{read(g, `${P}.cost`, "body")}</p>
          <p className="text-xs">{read(g, "verification.provider.frozen_on_request", "body")}</p>
        </div>
        {enabled && (
          <div className="space-y-1">
            <DisclosureNotice disclosureKey={FOUNDER_NOTICE_KEY} onAccepted={({ versionId }) => setNoticeVersion(versionId)} />
            {needsNotice && <p className="text-xs text-muted-foreground" data-testid="verification-notice-first">{read(g, `${P}.disclosure`, "body")}</p>}
          </div>
        )}
        {status && <p role={status.role} className={status.role === "alert" ? "text-red-700" : undefined} data-testid="verification-optin-status">{status.text}</p>}
        <Button type="button" disabled={!canSave} onClick={() => save.mutate()} data-testid="button-save-verification">{read(g, `${P}.save`, "title")}</Button>
        <div className="space-y-1 border-t pt-3" data-testid="verification-requests">
          <p className="font-medium">{read(g, `${P}.requests`, "title")}</p>
          {costs.isError && <p role="status">{read(g, `${P}.unavailable`, "body")}</p>}
          {costs.data && rows.length === 0 && <p className="text-muted-foreground">{read(g, `${P}.no_requests`, "body")}</p>}
          {rows.map((r) => {
            const key = r.status === "not_configured" && r.costState === "quote_exceeds_disclosure"
              ? (quoteShown ? QUOTE_CHANGED_KEY : QUOTE_UNAVAILABLE_KEY)
              : STATUS_KEY[r.status] ?? `${P}.unavailable`;
            return (
              <div key={r.id} className="rounded-md border p-2" data-testid={`verification-request-${r.id}`}>
                <p>{fmtLocaleDate(r.createdAt)} · <span data-testid={`verification-request-status-${r.id}`}>{read(g, key, "title")}</span>
                  {r.quoteCostMinor !== null && r.quoteCurrency ? ` · ${formatMinor(r.quoteCostMinor, r.quoteCurrency)}` : ""}</p>
                <p className="text-xs text-muted-foreground">{read(g, key, "body")}</p>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
