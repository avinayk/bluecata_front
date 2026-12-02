/**
 * v25.44 Surface 13 — M&A privacy gate consent (Company Profile → Step 4).
 *
 * Self-contained, additive: reads/writes ONLY the new companies.ma_privacy_json
 * column via /api/collective/companies/:id/ma-privacy. Does NOT touch the
 * existing 30 M&A fields. Default is opt-OUT of Collective-wide aggregation.
 *
 * Copy (per brief): "Share my M&A profile across the Collective for benchmarking
 * and matchmaking? (default: chapter-only)".
 */
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ShieldCheck } from "lucide-react";
import { useActiveCompanyId } from "@/lib/useActiveCompany";

interface MaPrivacy {
  shareWithCollective: boolean;
  shareWithChapter: boolean;
  shareWithAdvisors: boolean;
  redactNarrativeFromAggregates: boolean;
}
interface PrivacyResponse {
  companyId: string;
  maPrivacy: MaPrivacy;
}

const DEFAULTS: MaPrivacy = {
  shareWithCollective: false,
  shareWithChapter: true,
  shareWithAdvisors: true,
  redactNarrativeFromAggregates: true,
};

export function MaPrivacyConsent() {
  const companyId = useActiveCompanyId();
  /* Release 26.95.0 — what is shown while a save is in flight, for one company. */
  const [local, setLocal] = useState<{ companyId: string; value: MaPrivacy } | null>(null);
  /* Release 26.95.0 — the last value the server confirmed by a successful
     save, per company, with the time it was confirmed. */
  const [saved, setSaved] = useState<Record<string, { value: MaPrivacy; at: number; seq: number }>>({});
  const saveSeq = useRef(0);
  /* Release 26.95.0 — one save at a time: each save sends the whole object
     and the server stores it as given, so two saves in flight could arrive in
     the other order. The switches are disabled until the save answers. */
  const [saveInFlight, setSaveInFlight] = useState(false);
  const saveInFlightNow = useRef(false);
  const shownCompany = useRef(companyId);
  shownCompany.current = companyId;
  const [saveState, setSaveState] = useState<"idle" | "saving" | "ok" | "error">("idle");

  const q = useQuery<PrivacyResponse>({
    queryKey: ["/api/collective/companies", companyId, "ma-privacy"],
    queryFn: async () =>
      (await apiRequest("GET", `/api/collective/companies/${encodeURIComponent(companyId)}/ma-privacy`)).json(),
    enabled: Boolean(companyId),
    staleTime: 30_000,
  });

  /* Release 26.95.0 — a read the server refused (401 or 403) will not succeed
     on reload, so the card shows the server's sentence instead of promising one. */
  const readRefused = q.error instanceof ApiError && (q.error.status === 401 || q.error.status === 403);
  const readRefusedDetail = readRefused ? (q.error as ApiError).message : "";

  /* Release 26.95.0 — the confirmed value is the newer of the read and the
     last successful save for this company. Until the read has answered there
     is none, and the switches cannot be changed. */
  const savedHere = companyId ? saved[companyId] : undefined;
  const readValue = q.isSuccess && q.data?.maPrivacy ? q.data.maPrivacy : undefined;
  const confirmed: MaPrivacy | undefined =
    savedHere && (!readValue || savedHere.at >= q.dataUpdatedAt) ? savedHere.value : readValue ?? savedHere?.value;
  const ready = confirmed !== undefined;
  const value = (local && local.companyId === companyId ? local.value : undefined) ?? confirmed ?? DEFAULTS;

  /* Release 26.95.0 — the server's sentence when a save is refused or fails. */
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  /* Release 26.95.0 — a change of company clears the save sentence before the
     other company's card is shown. */
  const [sentenceFor, setSentenceFor] = useState(companyId);
  if (sentenceFor !== companyId) {
    setSentenceFor(companyId);
    setSaveState("idle");
    setSaveError(undefined);
  }

  async function update(patch: Partial<MaPrivacy>) {
    if (!ready || !companyId || saveInFlightNow.current) return;
    saveInFlightNow.current = true;
    setSaveInFlight(true);
    const forCompany = companyId;
    const seq = ++saveSeq.current;
    const next = { ...value, ...patch };
    setLocal({ companyId: forCompany, value: next });
    setSaveState("saving");
    setSaveError(undefined);
    // Only the newest change decides what is shown once its save answers.
    const settle = () => {
      if (seq === saveSeq.current) setLocal(null);
    };
    try {
      const res = await apiRequest("PUT", `/api/collective/companies/${encodeURIComponent(forCompany)}/ma-privacy`, next);
      const body = (await res.json().catch(() => null)) as { maPrivacy?: MaPrivacy } | null;
      const confirmedNow = body?.maPrivacy ?? next;
      // A successful save is the new confirmed value; an older save that
      // answers after a newer one does not replace it.
      setSaved((prev) => {
        const cur = prev[forCompany];
        if (cur && cur.seq > seq) return prev;
        return { ...prev, [forCompany]: { value: confirmedNow, at: Date.now(), seq } };
      });
      settle();
      if (seq === saveSeq.current && shownCompany.current === forCompany) setSaveState("ok");
    } catch (err: unknown) {
      // Refused or failed: the switch goes back to the last value the server
      // confirmed and the server's sentence is shown under "Couldn't save."
      settle();
      // Only the newest save, for the company still shown, may say it failed:
      // an older refusal does not replace a newer save's "Saved.", and a save
      // for a company no longer shown says nothing on this one.
      if (seq !== saveSeq.current || shownCompany.current !== forCompany) return;
      setSaveError(err instanceof Error ? err.message : undefined);
      setSaveState("error");
    } finally {
      saveInFlightNow.current = false;
      setSaveInFlight(false);
    }
  }

  if (!companyId) return null;

  return (
    <Card data-testid="card-ma-privacy">
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" /> M&amp;A sharing &amp; privacy
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Label className="text-xs">
            Share my M&amp;A profile across the Collective for benchmarking and matchmaking? (default: chapter-only)
          </Label>
          <Switch
            checked={value.shareWithCollective}
            onCheckedChange={(v) => update({ shareWithCollective: v })}
            disabled={!ready || saveInFlight}
            data-testid="switch-share-collective"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label className="text-xs">Share with my chapter peers</Label>
          <Switch
            checked={value.shareWithChapter}
            onCheckedChange={(v) => update({ shareWithChapter: v })}
            disabled={!ready || saveInFlight}
            data-testid="switch-share-chapter"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label className="text-xs">Share with my advisors</Label>
          <Switch
            checked={value.shareWithAdvisors}
            onCheckedChange={(v) => update({ shareWithAdvisors: v })}
            disabled={!ready || saveInFlight}
            data-testid="switch-share-advisors"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label className="text-xs">Redact my readiness narrative from aggregate views</Label>
          <Switch
            checked={value.redactNarrativeFromAggregates}
            onCheckedChange={(v) => update({ redactNarrativeFromAggregates: v })}
            disabled={!ready || saveInFlight}
            data-testid="switch-redact-narrative"
          />
        </div>
        {/* ══════════════════════════════════════════════════════════════════
            WAVE 213 · draft 05 Part B4 (map row 39) — ONE CONSEQUENCE LINE beside
            the founder sharing switches. THE SWITCHES THEMSELVES ARE ADEQUATE AND
            ARE NOT TOUCHED: their labels, order, testids and handlers are
            unchanged, and no default is altered. This is an APPENDED static
            sibling, so no existing text node is replaced (R143.1).

            Why it is needed: the first switch offers "benchmarking and matchmaking"
            without saying what either does. The comparison is real —
            `server/dscScoringEngine.ts` computes a sector median composite across
            all companies in the sector, and `server/portfolioAnalyticsStore.ts`
            builds cohort benchmarks from platform data — so R190.10's instruction
            holds: the sharing stays open and the WORDS change. Nothing here claims
            a figure the platform did not measure (R-ASSERT): it names what the
            comparison uses and what turning the switch on widens, and no more. */}
        <p className="text-[11px] text-[var(--cv-color-text-secondary)]" data-testid="ma-privacy-consequence">
          What these switches change: your reported figures are compared against other companies to
          place you in sector benchmarks and to suggest matches. Left as they are, that comparison
          and the profile behind it stay within your own chapter. Turning Collective-wide sharing on
          widens it to every Collective member, and a benchmark someone has already seen cannot be
          recalled by switching it back off.
        </p>
        {/* Release 26.95.0 — the switches are locked until a read answers; when the
            read failed, say so instead of leaving them locked without a reason. */}
        {q.isError && !ready && !readRefused && (
          <p className="text-[11px] text-red-700" data-testid="ma-privacy-read-error">
            Your sharing settings could not be loaded, so the switches are locked. Reload the page to try again.
          </p>
        )}
        {q.isError && !ready && readRefused && (
          <p className="text-[11px] text-red-700" data-testid="ma-privacy-read-error">
            Your sharing settings could not be loaded, so the switches are locked.
          </p>
        )}
        {q.isError && !ready && readRefused && readRefusedDetail && (
          <p className="text-[11px] text-red-700" data-testid="ma-privacy-read-error-detail">{readRefusedDetail}</p>
        )}
        {saveState === "ok" && <p className="text-[11px] text-green-700" data-testid="ma-privacy-saved">Saved.</p>}
        {saveState === "error" && <p className="text-[11px] text-red-700" data-testid="ma-privacy-error">Couldn't save.</p>}
        {saveState === "error" && saveError && <p className="text-[11px] text-red-700" data-testid="ma-privacy-error-detail">{saveError}</p>}
      </CardContent>
    </Card>
  );
}

export default MaPrivacyConsent;
