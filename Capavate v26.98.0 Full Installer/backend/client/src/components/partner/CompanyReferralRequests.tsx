import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import type { ReferralContactSnapshot, ReferralDisplay, ReferralHelpRequest, ReferralHelpRequestCard, ReferralEngagementConversion } from "@shared/companyReferralRequest";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT, guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { formatMinor } from "@/lib/currency";
import { fmtDayMonthYear, fmtDayMonthYearTime } from "@/lib/format";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

/* W2 G2b: the formation fields the help request view and context carry since 0288 (server HelpRequestView). */
type FormationQuote = { formationFeeMinor: number; currency: string; templatesSha256: string; quotedAt: string };
type RequestView = Omit<ReferralHelpRequest, "terms" | "contactDigest" | "acceptedSeatId" | "acceptedSubRole"> & {
  conversion: ReferralEngagementConversion | null;
  noticeSummary?: { available: boolean; sent?: number; queued?: number; review?: number };
  purposeKey?: string; roundId?: string | null; feeQuote?: FormationQuote | null;
};
type HelpPurpose = { key: string; labelGuidanceKey: string; descriptionGuidanceKey: string; sort: number };
type Context = {
  canManage: boolean;
  referral: { id: string; endsAt: string } | null;
  display: ReferralDisplay;
  contactPreview: ReferralContactSnapshot | null;
  purposes?: HelpPurpose[];
  linkedPartner?: { partnerId: string; partnerName: string | null } | null;
  directoryAccess?: boolean;
  formationQuote?: FormationQuote | null;
  requests: RequestView[];
  engagements: Array<{ id: string; partnerId: string; partnerName: string | null; legalName: string; mode: string }>;
};
/* The round facts on a partner's formation card (server FormationCardFacts). */
type FormationCardFacts = {
  roundId: string | null; roundName: string | null; instrument: string | null;
  targetAmount: number | null; currency: string | null; closeDate: string | null;
};
type PartnerCard = ReferralHelpRequestCard & { formation?: FormationCardFacts };

const FORMATION = "vehicle_formation";
const VR = "founder.vehicle_request";
const FOUNDER_NOTICE_KEY = "managed_vehicle.founder_notice";
const REQUEST_STATES = ["requested", "acknowledged", "accepted", "declined", "cancelled", "expired", "converted", "fulfilled"] as const;
/* Release 26.98.0 · the four stored lines of the founder's panel, read for the founder audience. The list is
   whole string literals. While a line is loading or cannot be read, the generated copy of the same words shows. */
const FOUNDER_REFERRAL_KEYS = [
  "founder.referral_request.reminder_counts",
  "founder.referral_request.reminder_record_note",
  "founder.referral_request.proposed_mode_a",
  "founder.referral_request.proposed_mode_b",
] as const;
const FORMATION_FIELD_KEYS = [
  `${VR}.round`, `${VR}.choose_round`, `${VR}.investor_count`, `${VR}.company_pays`, `${VR}.fee_quote`,
  `${VR}.fee_set_at_creation`, `${VR}.fee_payer`,
] as const;

function gText(g: GuidanceResult, key: string, part: "title" | "body", vars?: Record<string, string | number>): string {
  const r = g.records[key];
  const raw = r ? (part === "title" ? r.title : r.body) : null;
  if (!raw) return GUIDANCE_UNAVAILABLE_TEXT;
  return vars ? interpolate(raw, vars) : raw;
}

/* A refusal names its guidance key; the record's words are shown, or the fallback key's when it is not loaded. */
function refusalText(g: GuidanceResult, e: unknown, fallbackKey: string): string {
  const key = e instanceof ApiError ? (e.payload as { guidanceKey?: string } | null)?.guidanceKey : undefined;
  return key && g.records[key] ? gText(g, key, "body") : gText(g, fallbackKey, "body");
}

export type FormationValue = { roundId: string; investorCount: string; companyPays: boolean; disclosureVersionId: string | null };
export const emptyFormation = (roundId = ""): FormationValue => ({ roundId, investorCount: "", companyPays: false, disclosureVersionId: null });

function formationBody(v: FormationValue) {
  const count = v.investorCount.trim() === "" ? null : Number(v.investorCount);
  return { roundId: v.roundId, intendedInvestorCount: count, companyPaysFormation: v.companyPays, disclosureVersionId: v.disclosureVersionId };
}

const formationReady = (v: FormationValue) => !!v.roundId && v.disclosureVersionId !== null &&
  (v.investorCount.trim() === "" || /^\d+$/.test(v.investorCount.trim()));

/* The round (picked, or fixed on the round page), the expected investor count, who pays the formation fee, the
   fee the request would freeze, and the founder notice the request records as accepted. */
function FormationFields({ companyId, fixedRound, value, onChange, quote, disabled }: {
  companyId: string; fixedRound: boolean; value: FormationValue; onChange: (v: FormationValue) => void;
  quote: FormationQuote | null; disabled: boolean;
}) {
  const g = useGuidance(FORMATION_FIELD_KEYS);
  const rounds = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ["/api/rounds", { companyId }], enabled: !fixedRound && !!companyId, retry: false,
    queryFn: async () => (await apiRequest("GET", `/api/rounds?companyId=${encodeURIComponent(companyId)}`)).json(),
  });
  return <div className="space-y-3" data-testid="vehicle-formation-fields">
    {!fixedRound && <label className="block text-sm">{gText(g, `${VR}.round`, "title")}
      <select aria-label={gText(g, `${VR}.round`, "title")} value={value.roundId} disabled={disabled}
        onChange={e => onChange({ ...value, roundId: e.target.value })}
        className="mt-1 h-10 w-full rounded-md border bg-background px-3" data-testid="select-formation-round">
        <option value="">{gText(g, `${VR}.choose_round`, "title")}</option>
        {(Array.isArray(rounds.data) ? rounds.data : []).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
    </label>}
    <div className="space-y-1">
      <Label htmlFor="formation-investor-count">{gText(g, `${VR}.investor_count`, "title")}</Label>
      <Input id="formation-investor-count" inputMode="numeric" value={value.investorCount} disabled={disabled}
        onChange={e => onChange({ ...value, investorCount: e.target.value })} data-testid="input-formation-investor-count" />
      <p className="text-xs text-muted-foreground">{gText(g, `${VR}.investor_count`, "body")}</p>
    </div>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={value.companyPays} disabled={disabled}
      onChange={e => onChange({ ...value, companyPays: e.target.checked })} data-testid="checkbox-formation-company-pays" />
      {gText(g, `${VR}.company_pays`, "title")}</label>
    <div className="rounded-md bg-muted p-3 text-sm" data-testid="formation-fee-quote">
      {quote ? <>
        <p className="font-medium">{gText(g, `${VR}.fee_quote`, "title")}: {formatMinor(quote.formationFeeMinor, quote.currency)}</p>
        <p className="text-xs">{gText(g, `${VR}.fee_quote`, "body")}</p>
      </> : <p>{gText(g, `${VR}.fee_set_at_creation`, "body")}</p>}
    </div>
    <DisclosureNotice disclosureKey={FOUNDER_NOTICE_KEY}
      onAccepted={({ versionId }) => { if (value.disclosureVersionId !== versionId) onChange({ ...value, disclosureVersionId: versionId }); }} />
    {value.disclosureVersionId === null && <p className="text-xs text-muted-foreground" data-testid="formation-notice-first">{gText(g, `${VR}.fee_payer`, "body")}</p>}
  </div>;
}
const friendly = (s: string) => s.replaceAll("_", " ");
const at = (s: string) => new Date(s).toLocaleString();
const isOpen = (s: string) => ["requested", "acknowledged", "accepted"].includes(s);
function useDeadlineRefresh(dates: string[], refresh: () => unknown) {
  const signature = dates.join("|");
  useEffect(() => {
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (cancelled) return;
      const now = Date.now();
      const next = dates.map(Date.parse).filter(t => Number.isFinite(t) && t > now).sort((a, b) => a - b)[0];
      if (next === undefined) return;
      timer = setTimeout(() => {
        void Promise.resolve(refresh()).finally(schedule);
      }, Math.min(2_147_483_647, Math.max(50, next - now + 50)));
    };
    schedule();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [signature, refresh]);
}

export function FounderReferralProgram({ companyId, legacyBadge }: { companyId: string; legacyBadge?: ReactNode }) {
  const qc = useQueryClient();
  const endpoint = `/api/companies/${encodeURIComponent(companyId)}/referral-help-context`;
  const q = useQuery<Context>({
    queryKey: [endpoint], enabled: !!companyId,
    queryFn: async () => (await apiRequest("GET", endpoint)).json(), retry: false,
    refetchOnWindowFocus: true,
  });
  useDeadlineRefresh([
    ...(q.data?.referral ? [q.data.referral.endsAt] : []),
    ...(q.data?.requests ?? []).flatMap(r => [r.expiresAt, r.responseDueAt]),
  ], q.refetch);
  const [open, setOpen] = useState(false), [purpose, setPurpose] = useState(""), [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [confirmations, setConfirmations] = useState<Record<string, boolean>>({});
  const [designation, setDesignation] = useState("");
  const [formation, setFormation] = useState<FormationValue>(emptyFormation());
  const purposeKeys = (q.data?.purposes ?? []).flatMap(p => [p.labelGuidanceKey, p.descriptionGuidanceKey]);
  const pg = useGuidance([...purposeKeys, `${VR}.ask`]);
  const lines = useGuidance(FOUNDER_REFERRAL_KEYS, { audience: "founder" });
  const requestKey = useRef(crypto.randomUUID()), confirmationKeys = useRef<Record<string, string>>({});
  useEffect(() => { setConsent(false); }, [JSON.stringify(q.data?.contactPreview ?? null)]);
  useEffect(() => { setConfirmations({}); }, [JSON.stringify((q.data?.requests ?? []).map(r =>
    [r.id, r.acceptanceVersion, r.acceptedMode, r.acceptedScope, r.authorityArtifactRef, r.authorityExpiresAt]))]);
  useEffect(() => {
    setOpen(false); setConsent(false); setPurpose(""); setMessage(""); setError(""); setNotice("");
    setConfirmations({}); setDesignation(""); setFormation(emptyFormation()); requestKey.current = crypto.randomUUID(); confirmationKeys.current = {};
  }, [companyId]);
  const mutation = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: unknown }) => (await apiRequest("POST", path, body)).json(),
    onSuccess: async data => {
      setError(""); setConsent(false);
      setNotice(data.conversion?.state === "converted"
        ? "Client relationship confirmed through the existing engagement process."
        : "Saved. Your original referral discount and fee attribution have not been reassigned.");
      await q.refetch();
      qc.invalidateQueries({ queryKey: ["/api/companies", companyId, "attribution"] });
    },
    onError: async e => {
      setError(e instanceof Error ? e.message : "The request could not be completed.");
      await q.refetch();
    },
  });
  const isFormation = purpose === FORMATION;
  function create() {
    if (!q.data?.contactPreview || !consent || !purpose || !message.trim()) return;
    if (isFormation && !formationReady(formation)) return;
    mutation.mutate({ path: `/api/companies/${encodeURIComponent(companyId)}/referral-help-requests`, body: {
      purpose, message: message.trim(), operationKey: requestKey.current,
      shareContactConfirmed: true, contactPreview: q.data.contactPreview,
      ...(isFormation ? formationBody(formation) : {}),
    } });
  }
  if (!companyId) return null;
  if (q.isLoading) return <p className="mt-2 text-xs text-muted-foreground">Checking partner relationship…</p>;
  if (q.isError) return <p role="status" className="mt-2 text-xs">Partner status unavailable. <Button size="sm" variant="ghost" className="underline" onClick={() => q.refetch()}>Retry</Button></p>;
  const data = q.data;
  // W2 G2b: a company with no referral but one active consortium link can send a link-only request (LD-W2-16).
  const linkOnly = !data?.referral && !!data?.linkedPartner;
  if (!data || (!data.referral && !linkOnly)) return <>{legacyBadge}</>;
  const display = data.display;
  const canRequest = data.canManage && (display.kind === "referral" || linkOnly);
  const partnerLabel = display.kind === "referral" ? display.label : (data.linkedPartner?.partnerName ?? "");
  const purposeAlreadyOpen = data.requests.some(r => r.purpose === purpose && isOpen(r.state) &&
    (!isFormation || r.roundId === formation.roundId));
  const chosenPurpose = (data.purposes ?? []).find(p => p.key === purpose);
  return <div className="mt-2" data-testid="founder-referral-program">
    {display.kind === "consortium_link" ? legacyBadge : display.kind === "referral" ? <div className="flex flex-wrap items-center gap-2">
      <Badge className="border-amber-300 bg-amber-50 text-amber-900" data-testid="referral-partner-badge">Referred by {display.label}</Badge>
      {data.canManage && <Button size="sm" variant="ghost" className="underline" onClick={() => setOpen(true)}>Engage with your assigned Consortium Partner</Button>}
    </div> : display.kind === "engagement" ? <Badge className="border-emerald-300 bg-emerald-50 text-emerald-900" data-testid="engaged-partner-badge">
      Working with {display.label}
    </Badge> : display.kind === "review" ? <Badge variant="outline" data-testid="partner-review-badge">Partner relationship requires review</Badge> : null}
    {linkOnly && canRequest && <Button size="sm" variant="ghost" className="underline" data-testid="button-link-help-request" onClick={() => setOpen(true)}>
      {gText(pg, `${VR}.ask`, "title")}</Button>}
    {data.canManage && (data.requests.length > 0 || data.engagements.length > 1) &&
      <Button size="sm" variant="ghost" className="underline" onClick={() => setOpen(true)}>View partner introductions</Button>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Consortium Partner introductions</DialogTitle>
          <DialogDescription>A referral is not a client engagement or access permission. Choose what to share, then separately confirm any partner offer.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {canRequest && <section className="space-y-3 rounded-md border p-4">
          <h3 className="font-semibold">Request help from {partnerLabel}</h3>
          {data.referral && <p className="text-xs text-muted-foreground">Referral badge deadline: {at(data.referral.endsAt)}. A submitted request has its own response and expiry deadlines.</p>}
          <label className="block text-sm">What help do you need?
            <select aria-label="Referral help purpose" value={purpose} disabled={mutation.isPending} onChange={e => {
              setPurpose(e.target.value); requestKey.current = crypto.randomUUID();
            }} className="mt-1 h-10 w-full rounded-md border bg-background px-3">
              <option value="">Choose a purpose</option>
              {(data.purposes ?? []).map(p => <option key={p.key} value={p.key}>{gText(pg, p.labelGuidanceKey, "title")}</option>)}
            </select>
          </label>
          {chosenPurpose && <p className="text-xs text-muted-foreground" data-testid="purpose-description">{gText(pg, chosenPurpose.descriptionGuidanceKey, "body")}</p>}
          {isFormation && <FormationFields companyId={companyId} fixedRound={false} value={formation}
            onChange={v => { setFormation(v); requestKey.current = crypto.randomUUID(); }}
            quote={data.formationQuote ?? null} disabled={mutation.isPending} />}
          <Label htmlFor="referral-help-message">Briefly describe the help you want</Label>
          <Textarea id="referral-help-message" maxLength={2000} value={message} disabled={mutation.isPending} onChange={e => {
            setMessage(e.target.value); requestKey.current = crypto.randomUUID();
          }} />
          {data.contactPreview && <div className="rounded-md bg-muted p-3 text-sm" data-testid="referral-contact-preview">
            <p className="font-medium">Details shared with this partner</p>
            <p>{data.contactPreview.companyName}<br />{data.contactPreview.contactName}<br />{data.contactPreview.contactEmail}</p>
            <p className="mt-2 text-xs">Your selected purpose and message are included. No investor list, financial figures, cap table or documents are shared by this request.</p>
          </div>}
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            I consent to sharing the exact details above with this Consortium Partner.</label>
          {purposeAlreadyOpen && <p className="text-xs">An open request for this purpose already exists. Manage it below.</p>}
          <Button type="button" disabled={!consent || !purpose || !message.trim() || mutation.isPending || purposeAlreadyOpen ||
            (isFormation && !formationReady(formation))} onClick={create}>Send introduction request</Button>
        </section>}
        {data.requests.map(r => <section key={r.id} className="rounded-md border p-4 space-y-2 text-sm">
          <h3 className="font-semibold">{friendly(r.purpose)} · {friendly(r.state)}</h3>
          <p>{r.message}</p><p className="text-xs">Response due {at(r.responseDueAt)} · Request expires {at(r.expiresAt)}{r.overdue ? " · Response overdue" : ""}</p>
          <p className="text-xs">{r.noticeSummary?.available
            ? interpolate(guidanceBody(lines, "founder.referral_request.reminder_counts", FOUNDER_WAVE_H_SEED["founder.referral_request.reminder_counts"].body), { sent: r.noticeSummary.sent ?? 0, queued: r.noticeSummary.queued ?? 0, review: r.noticeSummary.review ?? 0 })
            : "Optional email status is unavailable."} {guidanceBody(lines, "founder.referral_request.reminder_record_note", FOUNDER_WAVE_H_SEED["founder.referral_request.reminder_record_note"].body)}</p>
          {r.declineReason && <p>Partner response: {r.declineReason}. Your discount is unchanged.</p>}
          {r.state === "accepted" && !r.conversion && <div className="space-y-2 rounded-md bg-muted p-3">
            <p>Proposed relationship: {r.acceptedMode === "A"
              ? guidanceBody(lines, "founder.referral_request.proposed_mode_a", FOUNDER_WAVE_H_SEED["founder.referral_request.proposed_mode_a"].body)
              : guidanceBody(lines, "founder.referral_request.proposed_mode_b", FOUNDER_WAVE_H_SEED["founder.referral_request.proposed_mode_b"].body)}</p>
            <p>Agreed scope: {r.acceptedScope.join(", ")}.</p>
            {r.acceptedMode === "A" && <p>Authority record {r.authorityArtifactRef}; expiry {r.authorityExpiresAt ? at(r.authorityExpiresAt) : "not recorded"}.</p>}
            <label className="flex gap-2"><input type="checkbox" checked={confirmations[r.id] === true}
              onChange={e => setConfirmations(old => ({ ...old, [r.id]: e.target.checked }))} />
              I confirm this exact partner offer and authorize the existing client-engagement process. Badge changes alone grant no access.</label>
            <Button type="button" disabled={!confirmations[r.id] || mutation.isPending} onClick={() => {
              const key = confirmationKeys.current[r.id] ??= crypto.randomUUID();
              mutation.mutate({ path: `/api/companies/${encodeURIComponent(companyId)}/referral-engagement-confirmations`, body: {
                requestId: r.id, expectedVersion: r.version, acceptedVersion: r.acceptanceVersion,
                operationKey: key, confirmEngagement: true,
              } });
            }}>Confirm client relationship</Button>
          </div>}
          {r.conversion && r.conversion.state !== "converted" && <div className="space-y-2">
            <p role="status">Relationship pending review: {friendly(r.conversion.failureCode ?? r.conversion.state)}. No successful engagement is being claimed.</p>
            <Button type="button" size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({
              path: `/api/company-referrals/help-requests/${encodeURIComponent(r.id)}/reconcile`, body: {},
            })}>Retry verified completion</Button>
          </div>}
          {isOpen(r.state) && !r.conversion && <Button type="button" size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({
            path: `/api/company-referrals/help-requests/${encodeURIComponent(r.id)}/cancel`, body: { expectedVersion: r.version },
          })}>Cancel request</Button>}
          {r.state === "requested" && <Button type="button" size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({
            path: `/api/company-referrals/help-requests/${encodeURIComponent(r.id)}/notice`, body: {},
          })}>Retry optional email reminder</Button>}
        </section>)}
        {data.engagements.length > 0 && <section className="space-y-2 border-t pt-3 text-sm">
          <h3 className="font-semibold">Display an existing active client relationship</h3>
          <p>This changes the dashboard badge only. It does not transfer your discount, referral fee, permissions or company records.</p>
          <select aria-label="Existing partner engagement" className="h-10 w-full rounded-md border bg-background px-3"
            value={designation} onChange={e => setDesignation(e.target.value)}>
            <option value="">Choose an existing engagement</option>
            {data.engagements.map(e => <option key={e.id} value={e.id}>{e.partnerName || e.legalName} · Mode {e.mode}</option>)}
          </select>
          <Button type="button" variant="outline" disabled={!designation || mutation.isPending} onClick={() => mutation.mutate({
            path: `/api/companies/${encodeURIComponent(companyId)}/referral-engagement-designation`,
            body: { engagementId: designation, expectedReferralId: data.referral!.id, confirmDesignation: true },
          })}>Use this partner badge</Button>
        </section>}
      </DialogContent>
    </Dialog>
  </div>;
}

export function ReferralRoundHelpLink({ companyId }: { companyId: string }) {
  const endpoint = `/api/companies/${encodeURIComponent(companyId)}/referral-help-context`;
  const q = useQuery<Context>({ queryKey: [endpoint], enabled: !!companyId,
    queryFn: async () => (await apiRequest("GET", endpoint)).json(), retry: false });
  if (!q.data?.referral || !q.data.canManage || !["referral", "review"].includes(q.data.display.kind)) return null;
  return <p className="my-3 text-sm"><Link href="/founder/dashboard" className="underline">Need help with your round? Review your Consortium Partner introduction on the dashboard.</Link></p>;
}

const CARD_KEYS = [
  `${VR}.what`, `${VR}.no_creation`, `${VR}.who_administers`, `${VR}.message`, `${VR}.contact_sharing`, `${VR}.contact_consent`,
  `${VR}.send`, `${VR}.sent`, `${VR}.duplicate`, `${VR}.not_eligible`, `${VR}.no_linked_partner`, `${VR}.directory`, `${VR}.status`, `${VR}.cancel`,
  `${VR}.fee_quote`, `${VR}.unavailable`, `${VR}.eligibility`, `${VR}.fee_payer`, ...REQUEST_STATES.map(st => `help_request.state.${st}`),
] as const;

/**
 * W2 G2b · W2-10 · the founder round page card (LD-W2-24, replacing the Term Sheet consortium stub): asks the
 * company's partner (bound referral or the one active consortium link) to form a managed vehicle for this round,
 * then shows that request, its frozen fee quote and where it stands. A founder with no partner who passes the
 * partner directory's gate is offered a link to it (fix round 1, C-09). Every sentence is a guidance record.
 */
export function FounderVehicleRequestCard({ companyId, roundId }: { companyId: string; roundId: string }) {
  const endpoint = `/api/companies/${encodeURIComponent(companyId)}/referral-help-context`;
  const q = useQuery<Context>({
    queryKey: [endpoint], enabled: !!companyId,
    queryFn: async () => (await apiRequest("GET", endpoint)).json(), retry: false,
  });
  const g = useGuidance(CARD_KEYS);
  const [message, setMessage] = useState(""), [consent, setConsent] = useState(false);
  const [formation, setFormation] = useState<FormationValue>(emptyFormation(roundId));
  const [status, setStatus] = useState<{ role: "status" | "alert"; text: string } | null>(null);
  const operationKey = useRef(crypto.randomUUID());
  useEffect(() => { setFormation(emptyFormation(roundId)); setMessage(""); setConsent(false); setStatus(null); operationKey.current = crypto.randomUUID(); }, [companyId, roundId]);
  useEffect(() => { setConsent(false); }, [JSON.stringify(q.data?.contactPreview ?? null)]);
  const m = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: unknown }) => (await apiRequest("POST", path, body)).json(),
    onSuccess: async (_data, vars) => {
      setStatus(vars.path.endsWith("/cancel") ? null : { role: "status", text: gText(g, `${VR}.sent`, "body") });
      setMessage(""); setConsent(false); operationKey.current = crypto.randomUUID();
      await q.refetch();
    },
    onError: async e => { setStatus({ role: "alert", text: refusalText(g, e, `${VR}.unavailable`) }); await q.refetch(); },
  });
  if (!companyId || !roundId || q.isLoading) return null;
  const data = q.data;
  if (q.isError || !data) return <Card data-testid="founder-vehicle-request-card"><CardContent className="pt-4 text-sm" role="status">{gText(g, `${VR}.unavailable`, "body")}</CardContent></Card>;
  if (!data.canManage || !(data.purposes ?? []).some(p => p.key === FORMATION)) return null;
  const eligible = !!data.referral || !!data.linkedPartner;
  const mine = data.requests.filter(r => (r.purposeKey ?? r.purpose) === FORMATION && r.roundId === roundId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = mine.find(r => isOpen(r.state));
  const latest = open ?? mine[0];
  const ready = !!data.contactPreview && consent && !!message.trim() && formationReady(formation) && !m.isPending;
  const change = (v: FormationValue) => { setFormation(v); operationKey.current = crypto.randomUUID(); };
  return <Card data-testid="founder-vehicle-request-card">
    <CardHeader><CardTitle className="text-base">{gText(g, `${VR}.what`, "title")}</CardTitle></CardHeader>
    <CardContent className="space-y-3 text-sm">
      <p>{gText(g, `${VR}.what`, "body")}</p>
      {status && <p role={status.role} className={status.role === "alert" ? "text-red-700" : undefined} data-testid="vehicle-request-status-line">{status.text}</p>}
      {!eligible && <p data-testid="vehicle-request-not-eligible">{gText(g, `${VR}.no_linked_partner`, "body")}</p>}
      {!eligible && data.directoryAccess && <p className="space-x-1" data-testid="vehicle-request-directory">
        <span>{gText(g, `${VR}.directory`, "body")}</span>
        <Link href="/collective/partners" className="underline" data-testid="link-vehicle-request-directory">{gText(g, `${VR}.directory`, "title")}</Link>
      </p>}
      {latest && <div className="space-y-1 rounded-md border p-3" data-testid={`vehicle-request-${latest.id}`}>
        <p className="font-medium">{gText(g, `${VR}.status`, "title")}: <span data-testid="vehicle-request-state">{gText(g, `help_request.state.${latest.state}`, "title")}</span></p>
        <p className="text-xs">{gText(g, `help_request.state.${latest.state}`, "body")}</p>
        {latest.feeQuote && <p data-testid="vehicle-request-fee">{gText(g, `${VR}.fee_quote`, "title")}: {formatMinor(latest.feeQuote.formationFeeMinor, latest.feeQuote.currency)}</p>}
        {isOpen(latest.state) && <Button type="button" size="sm" variant="outline" disabled={m.isPending} data-testid="button-cancel-vehicle-request"
          onClick={() => m.mutate({ path: `/api/company-referrals/help-requests/${encodeURIComponent(latest.id)}/cancel`, body: { expectedVersion: latest.version } })}>
          {gText(g, `${VR}.cancel`, "title")}</Button>}
      </div>}
      {eligible && !open && <div className="space-y-3" data-testid="vehicle-request-form">
        <p className="text-xs text-muted-foreground">{gText(g, `${VR}.no_creation`, "body")}</p>
        <p className="text-xs text-muted-foreground">{gText(g, `${VR}.who_administers`, "body")}</p>
        <div className="space-y-1">
          <Label htmlFor="vehicle-request-message">{gText(g, `${VR}.message`, "title")}</Label>
          <Textarea id="vehicle-request-message" maxLength={2000} value={message} disabled={m.isPending}
            onChange={e => { setMessage(e.target.value); operationKey.current = crypto.randomUUID(); }} data-testid="input-vehicle-request-message" />
        </div>
        <FormationFields companyId={companyId} fixedRound value={formation} onChange={change} quote={data.formationQuote ?? null} disabled={m.isPending} />
        {data.contactPreview && <div className="rounded-md bg-muted p-3" data-testid="vehicle-request-contact">
          <p className="font-medium">{gText(g, `${VR}.contact_sharing`, "title")}</p>
          <p className="text-xs">{gText(g, `${VR}.contact_sharing`, "body")}</p>
          <p>{data.contactPreview.companyName}<br />{data.contactPreview.contactName}<br />{data.contactPreview.contactEmail}</p>
        </div>}
        <label className="flex gap-2"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} data-testid="checkbox-vehicle-request-consent" />
          {gText(g, `${VR}.contact_consent`, "title")}</label>
        <Button type="button" disabled={!ready} data-testid="button-send-vehicle-request" onClick={() => m.mutate({
          path: `/api/companies/${encodeURIComponent(companyId)}/referral-help-requests`, body: {
            purpose: FORMATION, message: message.trim(), operationKey: operationKey.current,
            shareContactConfirmed: true, contactPreview: data.contactPreview, ...formationBody(formation),
          },
        })}>{gText(g, `${VR}.send`, "title")}</Button>
      </div>}
    </CardContent>
  </Card>;
}

const FORMATION_CARD_KEYS = [
  `${VR}.card.round_name`, `${VR}.card.instrument`, `${VR}.card.target`, `${VR}.card.close_date`, `${VR}.card.not_set`,
  `${VR}.form_vehicle`, `${VR}.draft_created`, `${VR}.already_fulfilled`, `${VR}.card.unavailable`,
  `${VR}.card.decline`, `${VR}.card.decline_reason`, `${VR}.card.declined`, `${VR}.card.decline_unavailable`,
  ...REQUEST_STATES.map(st => `help_request.state.${st}`),
] as const;

function roundTarget(amount: number | null, currency: string | null): string | null {
  if (amount === null) return null;
  if (!currency) return new Intl.NumberFormat().format(amount);
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount); } catch { return `${currency} ${new Intl.NumberFormat().format(amount)}`; }
}

/* The partner's formation card: the company the request came from, the round's name, instrument, target and
   close date (Part C line 942, A-W2-10-7), the form-vehicle action and the decline action with its optional
   reason (the declined path of LD-W2-16). No other request field is rendered. */
function PartnerFormationCard({ card, facts, onDone, onNotice }: {
  card: PartnerCard; facts: FormationCardFacts; onDone: () => Promise<unknown>; onNotice: (text: string) => void;
}) {
  const g = useGuidance(FORMATION_CARD_KEYS);
  const [result, setResult] = useState<{ role: "alert"; text: string } | null>(null);
  const m = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/company-referrals/help-requests/${encodeURIComponent(card.id)}/form-vehicle`,
      { expectedVersion: card.version })).json(),
    // A fulfilled request leaves the open view, so the queue keeps the confirmation.
    onSuccess: async () => { setResult(null); onNotice(gText(g, `${VR}.draft_created`, "body")); await onDone(); },
    onError: async e => { setResult({ role: "alert", text: refusalText(g, e, `${VR}.card.unavailable`) }); await onDone(); },
  });
  const [reason, setReason] = useState("");
  const decline = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/company-referrals/help-requests/${encodeURIComponent(card.id)}/respond`,
      { action: "decline", reason, expectedVersion: card.version })).json(),
    // A declined request leaves the open view, so the queue keeps the confirmation.
    onSuccess: async () => { setResult(null); onNotice(gText(g, `${VR}.card.declined`, "body")); await onDone(); },
    onError: async e => { setResult({ role: "alert", text: refusalText(g, e, `${VR}.card.decline_unavailable`) }); await onDone(); },
  });
  const busy = m.isPending || decline.isPending;
  const notSet = gText(g, `${VR}.card.not_set`, "title");
  const rows: Array<[string, string, string]> = [
    ["round_name", gText(g, `${VR}.card.round_name`, "title"), facts.roundName ?? notSet],
    ["instrument", gText(g, `${VR}.card.instrument`, "title"), facts.instrument ?? notSet],
    ["target", gText(g, `${VR}.card.target`, "title"), roundTarget(facts.targetAmount, facts.currency) ?? notSet],
    ["close_date", gText(g, `${VR}.card.close_date`, "title"), facts.closeDate ? fmtDayMonthYear(facts.closeDate) : notSet],
  ];
  return <section className="rounded-md border p-4 space-y-2 text-sm" data-testid={`partner-formation-card-${card.id}`}>
    <h3 className="font-semibold">{card.companyName} · {gText(g, `help_request.state.${card.state}`, "title")}</h3>
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
      {rows.map(([k, label, value]) => <div key={k} className="contents">
        <dt className="text-muted-foreground">{label}</dt><dd data-testid={`formation-fact-${k}-${card.id}`}>{value}</dd>
      </div>)}
      {card.declineReason && <div className="contents">
        <dt className="text-muted-foreground">{gText(g, `${VR}.card.decline_reason`, "title")}</dt>
        <dd data-testid={`formation-decline-reason-${card.id}`}>{card.declineReason}</dd>
      </div>}
    </dl>
    {result && <p role={result.role} className="text-red-700">{result.text}</p>}
    {["requested", "acknowledged"].includes(card.state) && <div className="space-y-3">
      <div className="space-y-1">
        <Button type="button" size="sm" disabled={busy} data-testid={`button-form-vehicle-${card.id}`} onClick={() => m.mutate()}>
          {gText(g, `${VR}.form_vehicle`, "title")}</Button>
        <p className="text-xs text-muted-foreground">{gText(g, `${VR}.form_vehicle`, "body")}</p>
      </div>
      <div className="space-y-1">
        <label className="block">{gText(g, `${VR}.card.decline_reason`, "title")}
          <Input aria-label={gText(g, `${VR}.card.decline_reason`, "title")} maxLength={1000} value={reason}
            data-testid={`input-formation-decline-reason-${card.id}`} onChange={e => setReason(e.target.value)} /></label>
        <p className="text-xs text-muted-foreground">{gText(g, `${VR}.card.decline_reason`, "body")}</p>
        <Button type="button" size="sm" variant="outline" disabled={busy} data-testid={`button-formation-decline-${card.id}`}
          onClick={() => decline.mutate()}>{gText(g, `${VR}.card.decline`, "title")}</Button>
        <p className="text-xs text-muted-foreground">{gText(g, `${VR}.card.decline`, "body")}</p>
      </div>
    </div>}
  </section>;
}

export function PartnerReferralRequests({ compact = false }: { compact?: boolean }) {
  const endpoint = "/api/partner/me/referral-help-requests";
  const q = useQuery<{ requests: PartnerCard[] }>({ queryKey: [endpoint],
    queryFn: async () => (await apiRequest("GET", endpoint)).json(), refetchOnWindowFocus: true, retry: false });
  useDeadlineRefresh((q.data?.requests ?? []).flatMap(r => [r.expiresAt, r.responseDueAt]), q.refetch);
  const [filter, setFilter] = useState("open"), [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState(""), [scope, setScope] = useState(""), [artifact, setArtifact] = useState(""), [expiry, setExpiry] = useState("");
  const [reason, setReason] = useState(""), [error, setError] = useState(""), [notice, setNotice] = useState("");
  /* Release 26.98.0 · the two options of the mode and the note on scope are stored lines of the partner workspace. */
  const text = usePartnerText(["managed_founders.mode_a", "managed_founders.mode_b", "referral_requests.scope_note"], true);
  const m = useMutation({
    mutationFn: async ({ id, action, body }: { id: string; action: string; body: unknown }) =>
      (await apiRequest("POST", `/api/company-referrals/help-requests/${encodeURIComponent(id)}/${action}`, body)).json(),
    onSuccess: async () => { setSelected(null); setError(""); await q.refetch(); },
    onError: async e => { setError(e instanceof Error ? e.message : "Could not update this request."); await q.refetch(); },
  });
  const rows = (q.data?.requests ?? []).filter(r => filter === "all" || (filter === "open" ? isOpen(r.state) : r.overdue));
  return <Card data-testid="partner-referral-help-queue"><CardHeader><CardTitle>Founder introduction requests</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">These founders explicitly shared the details below. Acknowledging or accepting a request grants no company access; the founder must separately confirm your offer.</p>
      <label className="block text-sm">Request view<select aria-label="Referral request view" className="ml-2 rounded-md border bg-background p-2" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="open">Open requests</option><option value="overdue">Overdue responses</option><option value="all">All request history</option>
      </select></label>
      {q.isLoading && <p>Loading introduction requests…</p>}
      {q.isError && <p role="alert">Requests could not be loaded for your role. <Button type="button" variant="outline" onClick={() => q.refetch()}>Retry</Button></p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm" data-testid="partner-referral-notice">{notice}</p>}
      {q.data && !rows.length && <p className="text-sm">No requests in this view.</p>}
      {compact && rows.length > 5 && <p className="text-xs">Showing 5 of {rows.length} requests. <Link className="underline" href="/partner/clients">Open all requests</Link></p>}
      {(compact ? rows.slice(0, 5) : rows).map(r => r.formation ? <PartnerFormationCard key={r.id} card={r} facts={r.formation} onDone={q.refetch} onNotice={setNotice} /> :
        <section key={r.id} className="rounded-md border p-4 space-y-2 text-sm">
        <h3 className="font-semibold">{r.companyName} · {friendly(r.state)}</h3>
        <p>{r.contact.contactName} · {r.contact.contactEmail}</p>
        <p>{friendly(r.purpose)}: {r.message}</p>
        <p className="text-xs">Respond by {fmtDayMonthYearTime(r.responseDueAt)} · Expires {fmtDayMonthYearTime(r.expiresAt)}{r.overdue ? " · Overdue" : ""}</p>
        {r.declineReason && <p>Declined: {r.declineReason}</p>}
        {["requested", "acknowledged"].includes(r.state) && <div className="flex flex-wrap gap-2">
          {r.state === "requested" && <Button type="button" size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({
            id: r.id, action: "respond", body: { action: "acknowledge", expectedVersion: r.version },
          })}>Acknowledge</Button>}
          <Button type="button" size="sm" disabled={m.isPending} onClick={() => {
            setSelected(r.id); setMode(""); setScope(""); setArtifact(""); setExpiry(""); setReason("");
          }}>Propose relationship or decline</Button>
        </div>}
        {selected === r.id && <div className="space-y-3 rounded-md bg-muted p-3">
          <label className="block">Relationship mode<select aria-label="Proposed engagement mode" className="mt-1 w-full rounded-md border bg-background p-2" value={mode} onChange={e => setMode(e.target.value)}>
            <option value="">Choose explicitly</option><option value="B">{text.body("managed_founders.mode_b")}</option>
            <option value="A">{text.body("managed_founders.mode_a")}</option>
          </select></label>
          <label className="block">Agreed scope (comma-separated scope names)<Input aria-label="Proposed engagement scope" value={scope} onChange={e => setScope(e.target.value)} /></label>
          <p className="text-xs">{text.body("referral_requests.scope_note")}</p>
          {mode === "A" && <>
            <label className="block">Existing verified authority artifact reference<Input aria-label="Authority artifact reference" value={artifact} onChange={e => setArtifact(e.target.value)} /></label>
            <label className="block">Exact authority expiry (ISO timestamp)<Input aria-label="Authority expiry" value={expiry} onChange={e => setExpiry(e.target.value)} /></label>
          </>}
          <Button type="button" size="sm" disabled={m.isPending || !mode || !scope.trim() || (mode === "A" && (!artifact || !expiry))} onClick={() => m.mutate({
            id: r.id, action: "accept", body: { expectedVersion: r.version, mode,
              scope: scope.split(",").map(s => s.trim()).filter(Boolean),
              ...(mode === "A" ? { authorityArtifactRef: artifact, authorityExpiresAt: expiry } : {}),
            },
          })}>Send offer for founder confirmation</Button>
          <label className="block">Optional decline reason<Input aria-label="Decline reason" maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <Button type="button" size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({
            id: r.id, action: "respond", body: { action: "decline", reason, expectedVersion: r.version },
          })}>Decline request</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(null)}>Close proposal</Button>
        </div>}
      </section>)}
    </CardContent>
  </Card>;
}

export function PartnerReferralNoticeSettings({ canWrite }: { canWrite: boolean }) {
  const endpoint = "/api/partner/me/referral-notice-settings";
  const q = useQuery<{ enabled: boolean; initialized: boolean }>({
    queryKey: [endpoint], queryFn: async () => (await apiRequest("GET", endpoint)).json(), retry: false,
  });
  const [error, setError] = useState("");
  /* Release 26.98.0 · the note under the setting is a stored line of the partner workspace. */
  const text = usePartnerText(["referral_requests.reminder_setting_note"], true);
  const m = useMutation({
    mutationFn: async (enabled: boolean) => (await apiRequest("POST", endpoint, { enabled })).json(),
    onSuccess: async () => { setError(""); await q.refetch(); },
    onError: e => setError(e instanceof Error ? e.message : "The notification preference was not saved."),
  });
  return <section className="border-t pt-3 space-y-2" data-testid="partner-referral-notice-settings">
    <label className="flex items-start gap-2 text-sm"><input type="checkbox"
      checked={q.data?.enabled === true} disabled={!canWrite || !q.data?.initialized || q.isError || m.isPending}
      onChange={e => m.mutate(e.target.checked)} />Optional email reminders for founder referral requests</label>
    <p className="text-xs text-muted-foreground">{text.body("referral_requests.reminder_setting_note")}</p>
    {q.isLoading && <p className="text-xs">Loading saved preference…</p>}
    {q.isError && <p role="alert" className="text-xs">Could not read the saved preference. <Button size="sm" variant="ghost" className="underline" onClick={() => q.refetch()}>Retry</Button></p>}
    {q.data && !q.data.initialized && <p className="text-xs">Save your existing workspace settings before enabling this optional reminder.</p>}
    {m.isPending && <p role="status" className="text-xs">Saving preference…</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
