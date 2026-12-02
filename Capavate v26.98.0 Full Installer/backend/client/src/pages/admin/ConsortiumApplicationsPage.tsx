/**
 * CP Phase B — Admin queue: Consortium-partner applications.
 * v23.4.1 Task D: added "Copy invite link" + "Resend invite" for approved applications.
 *
 * Routes used:
 *   GET   /api/admin/consortium/applications?status=&partner_type=&limit=&offset=
 *   GET   /api/admin/consortium/applications/:id
 *   POST  /api/admin/consortium/applications/:id/review        { status, review_notes? }
 *   POST  /api/admin/consortium/applications/:id/withdraw      { review_notes? }
 *   GET   /api/admin/consortium/applications/:id/invite-link   [v23.4.1]
 *   POST  /api/admin/consortium/applications/:id/resend-invite [v23.4.1]
 *
 * Plus the partner-promotion moderation queue surfaces from
 *   GET   /api/admin/partner/promotions/queue
 *   POST  /api/admin/partner/promotions/:id/{approve|reject|request-changes}
 *
 * Admin-only. No mock data; if the network call fails the page surfaces the
 * error inline.
 */
import { partnerOrganisationTypeLabel } from "@shared/partnerOrganisationType"; /* CP2775 C-09 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { serverRefusalText } from "@/lib/serverRefusalMessage"; /* WAVE 73 · ITEM 1 */
import { PageBody, PageHeader } from "@/components/AppShell";
import { GuidanceText } from "@/lib/guidance";
import { PRESENTATION_FEE_SEED } from "@/lib/presentationFeeCopy.generated";
import { sourcedPresentationLabel, sourcedProgressSentenceState } from "@/lib/sourcedPresentationLabels";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminPageIntro } from "@/components/AdminPageIntro";
import { PartnerApprovalSetup, type ApprovalSetupState } from "@/components/admin/PartnerApprovalSetup";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Inbox,
  Mail,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

/* ----------------------------- types ----------------------------- */

type AppStatus = "submitted" | "under_review" | "approved" | "rejected" | "withdrawn";
type PartnerType = "vc" | "syndicate" | "family_office" | "angel_network" | "other";

interface InvitePayload {
  inviteLink: string;
  inviteEmailStatus: "pending" | "delivered" | "failed";
  inviteEmailError: string | null;
  sentAt: string | null;
}

interface Application {
  id: string;
  contactName: string;
  contactEmail: string;
  orgName: string;
  organizationName?: string;
  partnerType: PartnerType;
  aumRange?: string | null;
  thesisSummary?: string | null;
  expectedChapter?: string | null;
  proposedRoles?: string[] | null;
  refLinks?: string[] | null;
  status: AppStatus;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  /** v23.4.1 — invite payload (present once approved) */
  invitePayload?: InvitePayload | null;
}

interface PromotionRow {
  id: string;
  partnerId: string;
  promotionType: string;
  moderationStatus: "pending" | "approved" | "rejected" | "changes_requested";
  moderationNotes?: string | null;
  moderatedBy?: string | null;
  moderatedAt?: string | null;
  notes?: string | null;
  promotedAt: string;
}

type ApprovedRow = { id: string; companyId: string | null; partnerId: string; chapterId: string; presentationState: string;
  companyName: string | null; partnerName: string | null; chapterName: string | null };

function RecordName({ name, id, missing }: { name: string | null; id: string | null; missing: string }) {
  return <><span>{name?.trim() && name !== id ? name : missing}</span>
    {id && <code className="block font-mono text-xs text-muted-foreground">{id}</code>}</>;
}

function SourcedStatus({ value }: { value: string }) {
  const key = `collective.presentation.sourced.${value.split(":")[0]}`;
  const record = PRESENTATION_FEE_SEED[key];
  return record ? <GuidanceText k={key} audience="admin" fallback={record.body} vars={{ state: sourcedProgressSentenceState(value) }} /> : null;
}

/* ---------------------------- helpers ---------------------------- */

const STATUS_TONES: Record<AppStatus, string> = {
  submitted: "bg-amber-100 text-amber-900",
  under_review: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-rose-100 text-rose-900",
  withdrawn: "bg-zinc-200 text-zinc-700",
};

const MOD_TONES: Record<PromotionRow["moderationStatus"], string> = {
  pending: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-rose-100 text-rose-900",
  changes_requested: "bg-sky-100 text-sky-900",
};

/* PP2666 · WAVE B — PAGE-LOCAL STRUCTURED ERROR.
   `serverRefusalText` (shared, unchanged) reduces a failed response to ONE string. That string is
   still exactly what the banner shows. This class carries, ALONGSIDE it, the typed fields of one
   specific wrapper — `partner_approval_invoice_refused` — so the page can offer guidance without
   re-parsing text. Nothing here changes a request, a route, a payload or the shared formatter. */
const APPROVAL_REFUSAL_WRAPPER = "partner_approval_invoice_refused";

interface ApprovalRefusalFields {
  /** Typed subtype from the server, e.g. PARTNER_APPROVAL_PRICE_UNRESOLVED. `undefined` = not supplied / not a string. */
  code?: string;
  reason?: string;
  /** `null` is a value the server may send; `undefined` means absent or the wrong type. */
  detail?: string | null;
  /** Booleans are kept ONLY when they are real booleans. Absent is `undefined`, never coerced to false. */
  applicationUnchanged?: boolean;
  invoiceRaised?: boolean;
}

class AdminRequestError extends Error {
  readonly method: string;
  readonly url: string;
  readonly refusal: ApprovalRefusalFields | null;
  constructor(
    message: string,
    info: { method: string; url: string; refusal: ApprovalRefusalFields | null },
  ) {
    super(message);
    this.name = "AdminRequestError";
    this.method = info.method;
    this.url = info.url;
    this.refusal = info.refusal;
  }
}

/** Reads a CLONE of a failed response. Returns fields only for the exact wrapper; anything else,
 *  including non-JSON, is `null`, and the caller's previous behaviour is untouched. */
async function readApprovalRefusal(copy: Response): Promise<ApprovalRefusalFields | null> {
  try {
    const body: unknown = JSON.parse(await copy.text());
    if (!body || typeof body !== "object") return null;
    const b = body as Record<string, unknown>;
    if (b.error !== APPROVAL_REFUSAL_WRAPPER) return null;
    const out: ApprovalRefusalFields = {};
    if (typeof b.code === "string" && b.code.length > 0) out.code = b.code;
    if (typeof b.reason === "string") out.reason = b.reason;
    if (typeof b.detail === "string" || b.detail === null) out.detail = b.detail;
    if (typeof b.applicationUnchanged === "boolean") out.applicationUnchanged = b.applicationUnchanged;
    if (typeof b.invoiceRaised === "boolean") out.invoiceRaised = b.invoiceRaised;
    return out;
  } catch {
    return null;
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!r.ok) {
    /* WAVE 73 · ITEM 1 · R58 — THIS BRANCH USED TO READ `j.error` AND NOTHING ELSE.
       An admin whose partner approval was REFUSED AND ROLLED BACK saw
           HTTP 409: partner_approval_invoice_refused
       while the 393-character explanation the server wrote for exactly this case
       (`server/consortiumApplyStore.ts:2162-2174` — which ruling applies, that
       nothing was half-written, and what to fix) was parsed and discarded one
       line above. `serverRefusalText` reads the server's `message` and keeps the
       enum code appended, and falls back to this function's OWN previous string
       when the body carries no explanation, so nothing is lost either way. Same
       module as Wave 69's `queryClient` fix — one authority, not two. */
    /* PP2666 · WAVE B — clone BEFORE the shared formatter consumes the body. `serverRefusalText` is
       unchanged and still produces the exact banner string; the clone feeds only the typed fields. */
    let copy: Response | null = null;
    try {
      copy = r.clone();
    } catch {
      copy = null;
    }
    const message = await serverRefusalText(r);
    const refusal = copy ? await readApprovalRefusal(copy) : null;
    throw new AdminRequestError(message, {
      method: String(init?.method ?? "GET").toUpperCase(),
      url,
      refusal,
    });
  }
  return (await r.json()) as T;
}

/* ------------------- approval-refusal guidance (page-local) ------------------- */

/** What each KNOWN subtype means, in the words of `server/lib/partnerApprovalInvoice.ts`. No tier, price
 *  or amount appears here, and nothing is inferred beyond the code itself. */
const REFUSAL_CODE_NOTES: Record<string, string> = {
  PARTNER_APPROVAL_PRICE_UNRESOLVED:
    "The effective annual plan for this applicant could not be resolved. A missing price is one possible cause, but this code also covers other resolver failures, so read the reason and detail below before changing any price.",
  PARTNER_APPROVAL_ZERO_WITHOUT_OVERRIDE:
    "The resolved annual amount was zero and did not come from an explicit per-partner zero override, so the approval was refused. An accepted explicit zero override is an exemption that raises no invoice; it is not a zero invoice.",
  PARTNER_APPROVAL_GRANDFATHER_WITHOUT_ZERO_OVERRIDE:
    "A live grandfather grant exists for this partner, but the resolved annual amount is not an explicit zero override.",
  PARTNER_APPROVAL_INVOICE_NOT_RECORDED:
    "The platform could not verify that the required invoice recording was complete, so the approval was refused. Investigate the recording failure first; do not change prices blindly.",
  PARTNER_APPROVAL_NON_INTEGER_MINOR:
    "The resolved annual amount was not a whole number of minor currency units.",
  PARTNER_APPROVAL_NEGATIVE_MINOR: "The resolved annual amount was negative.",
};

type RefusalState = ApprovalRefusalFields & { applicationId: string; message: string };

function flagText(v: boolean | undefined): string {
  return v === undefined ? "Unavailable" : v ? "Yes" : "No";
}

/** Guidance for ONE refused approval. Everything is rendered as React text. It is a sibling of the
 *  banner, never part of the banner's string. It performs no request and no automatic retry. */
function ApprovalRefusalGuidance({
  refusal,
  selected,
}: {
  refusal: RefusalState;
  selected: Application;
}) {
  /* Own-property lookup only: a server-supplied code such as "constructor" or "__proto__" must
     never resolve to an inherited Object member. */
  const known =
    refusal.code !== undefined && Object.prototype.hasOwnProperty.call(REFUSAL_CODE_NOTES, refusal.code)
      ? REFUSAL_CODE_NOTES[refusal.code]
      : undefined;
  return (
    <div
      className="mb-4 rounded-md border border-rose-200 bg-card px-4 py-3 text-sm text-card-foreground space-y-2 min-w-0"
      data-testid="approval-refusal-guidance"
    >
      <p className="font-medium">About this refusal</p>
      <p data-testid="approval-refusal-subtype-note">
        {refusal.code === undefined
          ? "The server did not supply a specific code for this refusal, so no cause is offered here."
          : known !== undefined
            ? known
            : "This code is not one this page recognises. The details are shown exactly as the server supplied them."}
      </p>
      <details data-testid="approval-refusal-diagnostics">
        <summary className="cursor-pointer text-muted-foreground">Admin diagnostics, as supplied by the server</summary>
        <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-y-1">
          <dt className="text-muted-foreground mt-1 sm:mt-0">Code</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]" data-testid="approval-refusal-code">{refusal.code ?? "Unavailable"}</dd>
          <dt className="text-muted-foreground mt-1 sm:mt-0">Reason</dt>
          <dd className="whitespace-pre-wrap min-w-0 [overflow-wrap:anywhere]" data-testid="approval-refusal-reason">
            {refusal.reason ?? "Unavailable"}
          </dd>
          <dt className="text-muted-foreground mt-1 sm:mt-0">Detail</dt>
          <dd className="whitespace-pre-wrap min-w-0 [overflow-wrap:anywhere]" data-testid="approval-refusal-detail">
            {refusal.detail === undefined ? "Unavailable" : refusal.detail === null ? "None supplied" : refusal.detail}
          </dd>
          <dt className="text-muted-foreground mt-1 sm:mt-0">Application left unchanged</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]" data-testid="approval-refusal-application-unchanged">{flagText(refusal.applicationUnchanged)}</dd>
          <dt className="text-muted-foreground mt-1 sm:mt-0">Invoice raised</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]" data-testid="approval-refusal-invoice-raised">{flagText(refusal.invoiceRaised)}</dd>
          <dt className="text-muted-foreground mt-1 sm:mt-0">Application</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]" data-testid="approval-refusal-application">
            {selected.orgName} ({selected.id})
          </dd>
        </dl>
      </details>
      <p data-testid="approval-refusal-catalogue-note">
        The annual catalogue price for a tier and cadence is edited in{" "}
        <a
          href="/admin/fees?tab=tier-prices"
          className="underline"
          data-testid="approval-refusal-tier-prices-link"
        >
          Pricing &amp; Payments, Partner Tier Prices &amp; Billing Ops, Tier Prices
        </a>
        . That is the annual subscription catalogue, not a per-partner override for this application. Fee
        schedules, invoices and the diagnostic tabs are separate tools. Opening the editor changes nothing.
      </p>
      <p data-testid="approval-refusal-no-exemption-note">
        An annual per-partner exemption is not the same as a tier&apos;s free-price attestation. For a
        genuinely new partner whose creation was rolled back, there is no partner record to edit. This
        application screen now offers explicit membership setup below. The Arrangement editor is not a
        remedy for an invoice-recording failure.
      </p>
      <p data-testid="approval-refusal-persistence-note">
        Investigate invoice recording and the supplied detail. Do not use price edits or repeated retries
        as a substitute for diagnosis. The approval is not retried automatically.
      </p>
    </div>
  );
}

/* ----------------------------- page ----------------------------- */

/* CP2775 B2-7 — a pending SPV Collective listing request (`GET /api/admin/spv-listing-requests`). */
type ListingRequestRow = {
  id: string; spvId: string; requestedScope: "collective_only" | "network"; requestedAt: string;
  spvName: string | null; spvStatus: string | null; currentScope: string | null; partnerName: string | null;
};

/* CP2775 B2-1 — the admin referral queue row (`GET /api/admin/partner-referrals`). */
type CapavateReferralRow = {
  id: string;
  partnerId: string;
  companyId: string | null;
  targetEmail: string | null;
  status: string;
  promotedAt: string;
  notes: string | null;
  queueState?: "enrolment_failed" | "delivery_incomplete";
  partnerName?: string | null;
  companyName?: string | null;
};

export default function AdminConsortiumApplicationsPage() {
  const [apps, setApps] = useState<Application[]>([]);
  const [promotions, setPromotions] = useState<PromotionRow[]>([]);
  const [approvedView, setApprovedView] = useState(false);
  const [approvedRows, setApprovedRows] = useState<ApprovedRow[]>([]);
  const [allChapters, setAllChapters] = useState(false);
  const [noticeOutcome, setNoticeOutcome] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | AppStatus>("submitted");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  /* PP2666 · WAVE B — structured details for the CURRENT banner only. Set together with the banner and
     cleared with it, so no earlier refusal's metadata can sit beside a newer message. */
  const [refusal, setRefusal] = useState<RefusalState | null>(null);
  const [selected, setSelected] = useState<Application | null>(null);
  const [notes, setNotes] = useState<string>("");
  const [approvalSetup, setApprovalSetup] = useState<ApprovalSetupState>({ enabled: false, setup: null });
  /* v25.16 NM4 — dedicated state for promotion-moderation notes so they
     don't bleed in from the application-review textarea. */
  const [promoNotes, setPromoNotes] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  // v23.4.1 Task D — invite status feedback
  const [inviteMsg, setInviteMsg] = useState<{ id: string; msg: string; ok: boolean } | null>(null);

  /* Selection change or close drops the structured details. The render below ALSO requires
     `selected?.id === refusal.applicationId`, so a response that arrives after the selection moved
     can never show guidance for the wrong application. */
  useEffect(() => {
    setRefusal(null);
    setApprovalSetup({ enabled: false, setup: null });
  }, [selected?.id]);

  const showError = useCallback((message: string, details: RefusalState | null = null) => {
    setError(message);
    setRefusal(details);
  }, []);

  /* CP2775 B2-1 (owner Q7 a) — Capavate referral queue: a partner's "refer this
     company to Capavate" request (`partner_deal_promotions.promotion_type =
     'capavate_referral'`, status pending) is approved or rejected HERE over the
     existing admin routes. Read separately from the moderation queue so a
     failed read is an explicit unavailable state, not an empty table. */
  const [referrals, setReferrals] = useState<CapavateReferralRow[]>([]);
  const [referralsError, setReferralsError] = useState<string | null>(null);
  const [referralReason, setReferralReason] = useState<Record<string, string>>({}); /* (W3 review Opus L4) per row */
  const loadReferrals = useCallback(async () => {
    setReferralsError(null);
    try {
      const r = await fetchJson<{ referrals: CapavateReferralRow[] }>("/api/admin/partner-referrals");
      setReferrals(r.referrals ?? []);
    } catch (e) {
      setReferrals([]);
      setReferralsError((e as Error).message || "Could not load Capavate referrals.");
    }
  }, []);
  useEffect(() => { void loadReferrals(); }, [loadReferrals]);
  async function decideReferral(id: string, action: "approve" | "reject"): Promise<void> {
    setBusy(`ref:${id}:${action}`);
    setRefusal(null);
    try {
      await fetchJson(`/api/admin/partner-referrals/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "reject" ? { reason: (referralReason[id] ?? "").trim() || "Not accepted" } : {}),
      });
      setReferralReason((m) => ({ ...m, [id]: "" }));
      await loadReferrals();
    } catch (e) {
      showError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /* CP2775 B2-7 (owner Q8 a) — SPV Collective listing requests awaiting the
     chapter admin. Approve applies the requested scope; reject needs a reason. */
  const [listings, setListings] = useState<ListingRequestRow[]>([]);
  const [listingsError, setListingsError] = useState<string | null>(null);
  const [listingReason, setListingReason] = useState<Record<string, string>>({});
  const loadListings = useCallback(async () => {
    setListingsError(null);
    try {
      const r = await fetchJson<{ requests: ListingRequestRow[] }>("/api/admin/spv-listing-requests");
      setListings(r.requests ?? []);
    } catch (e) {
      setListings([]);
      setListingsError((e as Error).message || "Could not load listing requests.");
    }
  }, []);
  useEffect(() => { void loadListings(); }, [loadListings]);
  async function decideListing(id: string, action: "approve" | "reject"): Promise<void> {
    setBusy(`lst:${id}:${action}`);
    setRefusal(null);
    try {
      await fetchJson(`/api/admin/spv-listing-requests/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "reject" ? { reason: (listingReason[id] ?? "").trim() } : {}),
      });
      setListingReason((m) => ({ ...m, [id]: "" }));
      await loadListings();
    } catch (e) {
      showError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRefusal(null);
    try {
      const qs =
        statusFilter === "all" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
      const [appRes, promRes] = await Promise.all([
        fetchJson<{ rows: Application[]; total: number }>(
          `/api/admin/consortium/applications${qs}`,
        ),
        fetchJson<{ rows: PromotionRow[]; total: number }>(
          `/api/admin/partner/promotions/queue?status=pending`,
        ).catch(() => ({ rows: [], total: 0 })),
      ]);
      // The canonical application API returns organizationName. Retain the
      // older orgName alias for callers still using that response shape.
      setApps((appRes.rows ?? []).map(a => ({ ...a, orgName: a.organizationName ?? a.orgName })));
      setPromotions(promRes.rows ?? []);
      if (approvedView) {
        const approved = await fetchJson<{ rows: ApprovedRow[]; allChapters: boolean }>("/api/admin/partner/promotions?moderation=approved");
        setApprovedRows(approved.rows);
        setAllChapters(approved.allChapters);
      }
    } catch (e) {
      showError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showError, approvedView]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const counts = useMemo(() => {
    const c: Record<AppStatus, number> = {
      submitted: 0,
      under_review: 0,
      approved: 0,
      rejected: 0,
      withdrawn: 0,
    };
    for (const a of apps) c[a.status] = (c[a.status] ?? 0) + 1;
    return c;
  }, [apps]);

  async function doReview(
    id: string,
    decision: "approved" | "rejected",
  ): Promise<void> {
    setBusy(`${id}:${decision}`);
    setRefusal(null);
    try {
      if (decision === "approved" && approvalSetup.enabled && !approvalSetup.setup) {
        throw new Error("Complete membership setup and preview the annual charge before approving.");
      }
      const body = JSON.stringify({
        status: decision,
        review_notes: notes.trim() || undefined,
        ...(decision === "approved" && approvalSetup.enabled ? { setup: approvalSetup.setup } : {}),
      });
      await fetchJson(
        `/api/admin/consortium/applications/${encodeURIComponent(id)}/review`,
        { method: "POST", body },
      );
      setNotes("");
      setSelected(null);
      await reload();
    } catch (e) {
      /* Guidance only for an actual APPROVED decision POST that came back with the exact wrapper.
         A rejection, a withdrawal, a GET or any other failure keeps its prior behaviour. */
      const typed =
        decision === "approved" &&
        e instanceof AdminRequestError &&
        e.method === "POST" &&
        e.url === `/api/admin/consortium/applications/${encodeURIComponent(id)}/review` &&
        e.refusal !== null
          ? e
          : null;
      showError(
        (e as Error).message,
        typed && typed.refusal ? { ...typed.refusal, applicationId: id, message: typed.message } : null,
      );
    } finally {
      setBusy(null);
    }
  }

  async function doWithdraw(id: string): Promise<void> {
    setBusy(`${id}:withdraw`);
    setRefusal(null);
    try {
      const body = JSON.stringify({
        review_notes: notes.trim() || undefined,
      });
      await fetchJson(
        `/api/admin/consortium/applications/${encodeURIComponent(id)}/withdraw`,
        { method: "POST", body },
      );
      setNotes("");
      setSelected(null);
      await reload();
    } catch (e) {
      showError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // v23.4.1 Task D: Copy invite link
  async function copyInviteLink(id: string): Promise<void> {
    setBusy(`${id}:invite-link`);
    setInviteMsg(null);
    try {
      const data = await fetchJson<{ inviteLink: string; inviteEmailStatus: string }>(
        `/api/admin/consortium/applications/${encodeURIComponent(id)}/invite-link`,
      );
      await navigator.clipboard.writeText(data.inviteLink);
      setInviteMsg({ id, msg: "Link copied to clipboard.", ok: true });
    } catch (e) {
      setInviteMsg({ id, msg: `Copy failed: ${(e as Error).message}`, ok: false });
    } finally {
      setBusy(null);
    }
  }

  // v23.4.1 Task D: Resend invite email
  async function resendInvite(id: string): Promise<void> {
    setBusy(`${id}:resend`);
    setInviteMsg(null);
    try {
      const data = await fetchJson<{ ok: boolean; inviteEmailStatus: string; inviteLink: string }>(
        `/api/admin/consortium/applications/${encodeURIComponent(id)}/resend-invite`,
        { method: "POST", body: JSON.stringify({}) },
      );
      setInviteMsg({
        id,
        msg: data.inviteEmailStatus === "delivered"
          ? "Invite email sent."
          : `Email not delivered — link available. Status: ${data.inviteEmailStatus}`,
        ok: data.inviteEmailStatus === "delivered",
      });
      await reload();
    } catch (e) {
      setInviteMsg({ id, msg: `Resend failed: ${(e as Error).message}`, ok: false });
    } finally {
      setBusy(null);
    }
  }

  async function moderatePromotion(
    id: string,
    action: "approve" | "reject" | "request-changes",
  ): Promise<void> {
    setBusy(`prom:${id}:${action}`);
    setRefusal(null);
    try {
      /* v25.16 NM4 — use the dedicated promoNotes state so the application
         review textarea cannot leak its content into promotion moderation. */
      const decision = await fetchJson<{ noticeOutcome?: string }>(
        `/api/admin/partner/promotions/${encodeURIComponent(id)}/${action}`,
        {
          method: "POST",
          body: JSON.stringify({ notes: promoNotes.trim() || undefined }),
        },
      );
      setPromoNotes("");
      setNoticeOutcome(decision.noticeOutcome ?? null);
      await reload();
    } catch (e) {
      showError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Consortium applications"
        description="Inbound applications to join the consortium-partner program and pending promotion moderations. Hash-chained admin actions; SSE-broadcast decisions."
        breadcrumbs={[{ label: "Admin" }, { label: "Consortium applications" }]}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => void reload()}
            disabled={loading}
            data-testid="button-reload"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            Reload
          </Button>
        }
      />
      <PageBody>
        <AdminPageIntro
          guidance={{
            eyebrow: "Partner onboarding",
            title: "Inbound consortium-partner queue",
            description:
              /* WAVE 117 · FINDING 4 — was "Approval auto-provisions a
                 partner_organizations row + tenant + magic-link invite ... emitted
                 on the SSE 'consortium-apply' topic": a storage table, a tenanting
                 term and a transport topic, all named to a human. Every CONSEQUENCE
                 of approving is kept — the partner organisation is created, it gets
                 its own workspace, an invitation goes out, and the decision is
                 recorded in the tamper-evident audit log. */
              "Each submission from the public consortium application form lands here as a new application. Review the org, contact, AUM range and thesis, then approve or reject. Approving creates the partner organisation and its own isolated workspace, and emails the contact a single-use sign-in link. The decision is written into the tamper-evident admin audit log and appears on other admins' screens without a refresh.",
            warning:
              /* WAVE 117 · FINDING 4 — was "...via the 'public:apply' bucket": the
                 internal name of a rate-limit bucket, which is deployment
                 configuration and means nothing to the admin reading it. The LIMIT,
                 the wait and the no-override rule are unchanged, because those are
                 what the admin has to act on. */
              "Public submissions are rate-limited to 5 per hour from one IP address. If a legitimate applicant gets blocked they can retry after 60 minutes — there is NO admin override (rate-limit bypass would violate the SOC 2 brute-force control).",
            positive:
              "Promotion moderation (pending collective deal-room deals) is also surfaced below so the chapter admin has one inbox. Approvals here gate deal visibility for non-partner LPs.",
          }}
          stats={[
            { label: "Submitted", value: counts.submitted, hint: "Awaiting review", tone: counts.submitted > 0 ? "warning" : undefined },
            { label: "Approved", value: counts.approved, tone: "positive" },
            { label: "Rejected", value: counts.rejected, tone: "critical" },
            { label: "Pending promotions", value: promotions.length, hint: "Deal-room moderation" },
          ]}
        />

        {error && (
          <Card className="mb-4 border-rose-200 bg-rose-50">
            <CardContent className="py-3 text-sm text-rose-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              <span data-testid="error-banner">{error}</span>
            </CardContent>
          </Card>
        )}
        {/* PP2666 · WAVE B — a SIBLING of the banner, never part of its text. Shown only while the
            structured details still belong to the message on screen. */}
        {error && refusal && refusal.message === error && selected && selected.id === refusal.applicationId ? (
          <ApprovalRefusalGuidance refusal={refusal} selected={selected} />
        ) : null}

        {/* Filter chips */}
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-xs text-muted-foreground mr-1">Status:</span>
          {(["submitted", "under_review", "approved", "rejected", "withdrawn", "all"] as const).map(
            (f) => (
              <Button
                key={f}
                size="sm"
                variant={statusFilter === f ? "default" : "outline"}
                className={statusFilter === f ? "bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] h-7" : "h-7"}
                onClick={() => setStatusFilter(f)}
                data-testid={`filter-${f}`}
              >
                {f.replace("_", " ")}
              </Button>
            ),
          )}
          <span className="text-xs text-muted-foreground ml-auto">{apps.length} applications</span>
        </div>

        {/* Applications table */}
        <Card className="mb-6">
          <CardContent className="px-0 max-h-[55vh] overflow-y-auto">
            <table className="w-full text-sm" data-testid="table-applications">
              <thead>
                <tr className="text-xs uppercase text-muted-foreground border-b border-border">
                  <th className="text-left font-medium px-6 py-2.5">Submitted</th>
                  <th className="text-left font-medium px-3 py-2.5">Org</th>
                  <th className="text-left font-medium px-3 py-2.5">Contact</th>
                  <th className="text-left font-medium px-3 py-2.5">Type</th>
                  <th className="text-left font-medium px-3 py-2.5">AUM</th>
                  <th className="text-left font-medium px-3 py-2.5">Status</th>
                  <th className="text-left font-medium px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {apps.length === 0 && !loading && (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-muted-foreground text-sm">
                      <Inbox className="h-5 w-5 mx-auto mb-2 opacity-60" />
                      No applications match this filter.
                    </td>
                  </tr>
                )}
                {apps.map((a) => (
                  <tr
                    key={a.id}
                    className="border-b border-border/60 hover:bg-secondary/40"
                    data-testid={`row-application-${a.id}`}
                  >
                    <td className="px-6 py-3 text-xs text-muted-foreground">
                      {new Date(a.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-3">{a.orgName}</td>
                    <td className="px-3 py-3 text-xs">
                      {a.contactName}
                      <div className="text-muted-foreground">{a.contactEmail}</div>
                    </td>
                    <td className="px-3 py-3 text-xs">{partnerOrganisationTypeLabel(a.partnerType) ?? "—"}</td>
                    <td className="px-3 py-3 text-xs">{a.aumRange ?? "—"}</td>
                    <td className="px-3 py-3">
                      <Badge className={`${STATUS_TONES[a.status]} border-0`}>{a.status}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7"
                        onClick={() => {
                          setSelected(a);
                          setNotes(a.reviewNotes ?? "");
                          /* v25.16 NM3 — clear stale invite-msg when the admin
                             switches to a different application row. */
                          setInviteMsg(null);
                        }}
                        data-testid={`button-review-${a.id}`}
                      >
                        Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Selected application detail */}
        {selected && (
          <Card className="mb-6">
            <CardContent className="py-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="text-base font-medium">{selected.orgName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{selected.id}</div>
                </div>
                <Badge className={`${STATUS_TONES[selected.status]} border-0`}>
                  {selected.status}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs mb-3">
                <div>
                  <div className="text-muted-foreground">Contact</div>
                  <div>{selected.contactName} · {selected.contactEmail}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Partner type</div>
                  <div>{partnerOrganisationTypeLabel(selected.partnerType) ?? "Type not provided"} · {selected.aumRange ?? "AUM not provided"}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-muted-foreground">Thesis</div>
                  <div className="whitespace-pre-wrap">{selected.thesisSummary ?? "—"}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Expected chapter</div>
                  <div>{selected.expectedChapter ?? "—"}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Proposed roles</div>
                  <div>{(selected.proposedRoles ?? []).join(", ") || "—"}</div>
                </div>
                {selected.refLinks && selected.refLinks.length > 0 && (
                  <div className="col-span-2">
                    <div className="text-muted-foreground">References</div>
                    <ul className="list-disc pl-4">
                      {/* v25.16 NC1 — sanitize applicant-supplied URLs to
                         http(s) only. Previously a javascript:/data: URL would
                         render as a clickable anchor and execute in the admin
                         session on click (stored-XSS / session theft). */}
                      {selected.refLinks.map((u) => {
                        const safe = /^https?:\/\//i.test(u);
                        return (
                          <li key={u}>
                            {safe ? (
                              <a
                                className="underline text-[hsl(0_100%_40%)]"
                                href={u}
                                target="_blank"
                                rel="noreferrer noopener"
                                data-testid={`ref-link-${u}`}
                              >
                                {u}
                              </a>
                            ) : (
                              <span
                                className="text-muted-foreground line-through"
                                title="Reference URL is not http(s); rendered inert."
                                data-testid={`ref-link-blocked-${u}`}
                              >
                                {u} (invalid URL)
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {selected.reviewedAt && (
                  <div className="col-span-2 text-muted-foreground">
                    Previously reviewed by {selected.reviewedBy ?? "—"} on{" "}
                    {new Date(selected.reviewedAt).toLocaleString()}.
                  </div>
                )}
              </div>
              {(selected.status === "submitted" || selected.status === "under_review") &&
                <PartnerApprovalSetup key={selected.id} applicationId={selected.id} disabled={!!busy} onChange={setApprovalSetup} />}
              <label className="block text-xs text-muted-foreground mb-1">Review notes (optional)</label>
              <textarea
                className="w-full text-sm border border-border rounded p-2 mb-3"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason, follow-ups, conditions…"
                data-testid="textarea-review-notes"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  size="sm"
                  className="bg-emerald-700 hover:bg-emerald-800 h-8"
                  disabled={!!busy || (approvalSetup.enabled && !approvalSetup.setup) || (selected.status !== "submitted" && selected.status !== "under_review")}
                  onClick={() => void doReview(selected.id, "approved")}
                  data-testid="button-approve"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-8"
                  disabled={!!busy || (selected.status !== "submitted" && selected.status !== "under_review")}
                  onClick={() => void doReview(selected.id, "rejected")}
                  data-testid="button-reject"
                >
                  <XCircle className="h-3.5 w-3.5 mr-1" />
                  Reject
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  disabled={!!busy || (selected.status === "withdrawn" || selected.status === "approved" || selected.status === "rejected")}
                  onClick={() => void doWithdraw(selected.id)}
                  data-testid="button-withdraw"
                >
                  Withdraw
                </Button>
                {/* v23.4.1 Task D — invite controls for approved applications */}
                {selected.status === "approved" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      disabled={!!busy}
                      onClick={() => void copyInviteLink(selected.id)}
                      data-testid="button-copy-invite-link"
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      Copy invite link
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      disabled={!!busy}
                      onClick={() => void resendInvite(selected.id)}
                      data-testid="button-resend-invite"
                    >
                      <Mail className="h-3.5 w-3.5 mr-1" />
                      Resend invite
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 ml-auto"
                  onClick={() => {
                    setSelected(null);
                    setNotes("");
                    setInviteMsg(null);
                  }}
                >
                  Close
                </Button>
              </div>

              {/* Invite status/feedback message */}
              {inviteMsg && inviteMsg.id === selected.id && (
                <div
                  className={`mt-2 text-xs px-3 py-2 rounded ${inviteMsg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}
                  data-testid="invite-feedback"
                >
                  {inviteMsg.msg}
                </div>
              )}

              {/* Invite email status badge for approved applications */}
              {selected.status === "approved" && selected.invitePayload && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Invite email:</span>
                  <Badge
                    className={[
                      selected.invitePayload.inviteEmailStatus === "delivered" ? "bg-emerald-100 text-emerald-900" : "",
                      selected.invitePayload.inviteEmailStatus === "failed" ? "bg-rose-100 text-rose-900" : "",
                      selected.invitePayload.inviteEmailStatus === "pending" ? "bg-amber-100 text-amber-900" : "",
                      "border-0",
                    ].filter(Boolean).join(" ")}
                    data-testid="badge-invite-status"
                  >
                    {selected.invitePayload.inviteEmailStatus}
                  </Badge>
                  {selected.invitePayload.inviteEmailStatus === "failed" && selected.invitePayload.inviteEmailError && (
                    <span className="text-xs text-rose-700">{selected.invitePayload.inviteEmailError}</span>
                  )}
                  {selected.invitePayload.sentAt && (
                    <span className="text-xs text-muted-foreground">
                      sent {new Date(selected.invitePayload.sentAt).toLocaleString()}
                    </span>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* CP2775 B2-7 — SPV Collective listing review */}
        <div className="mb-2 mt-6 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[hsl(0_100%_40%)]" />
          <h2 className="text-sm font-medium">SPV Collective listing requests</h2>
          <Badge variant="outline" className="text-xs" data-testid="badge-listings-count">{listingsError ? "unavailable" : `${listings.length} pending`}</Badge>
        </div>
        <Card className="mb-6" data-testid="card-spv-listing-requests">
          <CardContent className="px-0 max-h-[40vh] overflow-y-auto">
            {listingsError ? (
              <div className="px-6 py-6 text-sm text-rose-700 flex items-center gap-3" data-testid="text-listings-unavailable">
                Listing requests could not be read. Nothing is shown.
                <Button size="sm" variant="outline" onClick={() => void loadListings()}>Retry</Button>
              </div>
            ) : (
              <table className="w-full text-sm" data-testid="table-spv-listing-requests">
                <thead>
                  <tr className="text-xs uppercase text-muted-foreground border-b border-border">
                    <th className="text-left font-medium px-6 py-2.5">Requested</th>
                    <th className="text-left font-medium px-3 py-2.5">Vehicle</th>
                    <th className="text-left font-medium px-3 py-2.5">Partner</th>
                    <th className="text-left font-medium px-3 py-2.5">Visibility asked</th>
                    <th className="text-left font-medium px-3 py-2.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {listings.length === 0 && (
                    <tr><td colSpan={5} className="px-6 py-6 text-center text-muted-foreground text-sm" data-testid="text-listings-empty">No listing requests are waiting.</td></tr>
                  )}
                  {listings.map((r) => (
                    <tr key={r.id} className="border-b border-border/60" data-testid={`row-listing-${r.id}`}>
                      <td className="px-6 py-3 text-xs text-muted-foreground">{new Date(r.requestedAt).toLocaleString()}</td>
                      <td className="px-3 py-3 text-xs">{r.spvName ?? "Vehicle name unavailable"}{r.spvStatus ? ` · ${r.spvStatus.replace(/_/g, " ")}` : ""}</td>
                      <td className="px-3 py-3 text-xs">{r.partnerName ?? "Firm name unavailable"}</td>
                      <td className="px-3 py-3 text-xs">{r.requestedScope === "network" ? "Network-wide" : "Collective members"}{r.currentScope ? ` (now: ${r.currentScope.replace(/_/g, " ")})` : ""}</td>
                      <td className="px-3 py-3 text-right">
                        <div className="flex items-center gap-1 justify-end">
                          <input className="h-7 w-40 rounded border border-border bg-background px-2 text-xs" placeholder="Reason (for reject)" value={listingReason[r.id] ?? ""} onChange={(e) => setListingReason((m) => ({ ...m, [r.id]: e.target.value }))} data-testid={`input-listing-reason-${r.id}`} />
                          <Button size="sm" variant="outline" className="h-7" disabled={!!busy} onClick={() => void decideListing(r.id, "approve")} data-testid={`button-listing-approve-${r.id}`}>Approve</Button>
                          <Button size="sm" variant="destructive" className="h-7" disabled={!!busy || !(listingReason[r.id] ?? "").trim()} onClick={() => void decideListing(r.id, "reject")} data-testid={`button-listing-reject-${r.id}`}>Reject</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* CP2775 B2-1 — Capavate referral queue */}
        {/* MSPV W5-B — a static pointer to the second mount of this queue; it makes no request. */}
        <p className="mt-6 text-xs text-muted-foreground" data-testid="text-referrals-pricing-link">
          <a className="underline" href="/admin/fees?tab=discounts-referrals" data-testid="link-referrals-pricing">
            Discount codes and referral earnings live in Pricing &amp; Payments → Discount codes &amp; referrals
          </a>
        </p>
        <div className="mb-2 mt-6 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[hsl(0_100%_40%)]" />
          <h2 className="text-sm font-medium">Capavate referrals from partners</h2>
          <Badge variant="outline" className="text-xs" data-testid="badge-referrals-count">{referralsError ? "unavailable" : `${referrals.filter((r) => r.status === "pending").length} pending${referrals.some((r) => r.queueState) ? ` · ${referrals.filter((r) => r.queueState).length} to retry` : ""}`}</Badge>
        </div>
        <Card className="mb-6" data-testid="card-capavate-referrals">
          <CardContent className="px-0 max-h-[40vh] overflow-y-auto">
            {referralsError ? (
              <div className="px-6 py-6 text-sm text-rose-700 flex items-center gap-3" data-testid="text-referrals-unavailable">
                Capavate referrals could not be read. Nothing is shown.
                <Button size="sm" variant="outline" onClick={() => void loadReferrals()}>Retry</Button>
              </div>
            ) : (
              <table className="w-full text-sm" data-testid="table-capavate-referrals">
                <thead>
                  <tr className="text-xs uppercase text-muted-foreground border-b border-border">
                    <th className="text-left font-medium px-6 py-2.5">Referred</th>
                    <th className="text-left font-medium px-3 py-2.5">Partner</th>
                    <th className="text-left font-medium px-3 py-2.5">Company</th>
                    <th className="text-left font-medium px-3 py-2.5">State</th>
                    <th className="text-left font-medium px-3 py-2.5">Notes</th>
                    <th className="text-left font-medium px-3 py-2.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {referrals.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-6 text-center text-muted-foreground text-sm" data-testid="text-referrals-empty">
                        No partner referrals are waiting.
                      </td>
                    </tr>
                  )}
                  {referrals.map((r) => (
                    <tr key={r.id} className="border-b border-border/60" data-testid={`row-referral-${r.id}`}>
                      <td className="px-6 py-3 text-xs text-muted-foreground">{new Date(r.promotedAt).toLocaleString()}</td>
                      <td className="px-3 py-3 text-xs">{r.partnerName ?? "Firm name unavailable"}</td>
                      <td className="px-3 py-3 text-xs">{r.companyName ?? r.targetEmail ?? "Company name unavailable"}</td>
                      <td className="px-3 py-3 text-xs">{r.queueState ? r.queueState.replace(/_/g, " ") : r.status === "pending" ? "Awaiting decision" : r.status.replace(/_/g, " ")}</td>
                      <td className="px-3 py-3 text-xs text-muted-foreground">{r.notes ?? "—"}</td>
                      <td className="px-3 py-3 text-right">
                        <div className="flex items-center gap-1 justify-end">
                          <input
                            className="h-7 w-40 rounded border border-border bg-background px-2 text-xs"
                            placeholder="Reason (for reject)"
                            value={referralReason[r.id] ?? ""}
                            onChange={(e) => setReferralReason((m) => ({ ...m, [r.id]: e.target.value }))}
                            data-testid={`input-referral-reason-${r.id}`}
                          />
                          <Button size="sm" variant="outline" className="h-7" disabled={!!busy} onClick={() => void decideReferral(r.id, "approve")} data-testid={`button-referral-approve-${r.id}`}>
                            {r.queueState === "enrolment_failed" || r.queueState === "delivery_incomplete" ? "Retry approval" : "Approve"}
                          </Button>
                          <Button size="sm" variant="destructive" className="h-7" disabled={!!busy || r.status !== "pending"} onClick={() => void decideReferral(r.id, "reject")} data-testid={`button-referral-reject-${r.id}`}>
                            Reject
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Promotion moderation queue */}
        {noticeOutcome && <p role="status" className="mb-3 text-sm"><SourcedStatus value={`notice_${noticeOutcome}`} /></p>}
        <Button variant="outline" size="sm" className="mb-3" aria-expanded={approvedView}
          onClick={() => setApprovedView(open => !open)}>{approvedView ? "Show pending promotions" : "Approved promotions"}</Button>
        {approvedView ? <section aria-label="Approved promotions">
          <h2 className="mb-2 text-sm font-medium">Approved promotions</h2>
          <table className="w-full text-left text-sm"><thead><tr><th>Company</th><th>Partner</th>{allChapters && <th>Chapter</th>}<th>Presentation</th></tr></thead>
            <tbody>{approvedRows.map(p => <tr key={p.id} className="border-t" data-testid={`approved-promotion-${p.id}`}>
              <td><RecordName name={p.companyName} id={p.companyId} missing={p.companyId ? "Company name unavailable" : "No company on record"} /></td>
              <td><RecordName name={p.partnerName} id={p.partnerId} missing="Partner name unavailable" /></td>
              {allChapters && <td><RecordName name={p.chapterName} id={p.chapterId} missing="Chapter name unavailable" /></td>}
              <td className="py-2"><Badge variant="outline">{sourcedPresentationLabel(p.presentationState)}</Badge><div><SourcedStatus value={p.presentationState} /></div></td>
            </tr>)}</tbody></table>
          {!loading && !error && !approvedRows.length && <p>No approved promotions.</p>}
        </section> : <>
        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[hsl(0_100%_40%)]" />
          <h2 className="text-sm font-medium">Promotion moderation queue</h2>
          <Badge variant="outline" className="text-xs">{promotions.length} pending</Badge>
        </div>
        <Card>
          <CardContent className="px-0 max-h-[40vh] overflow-y-auto">
            <table className="w-full text-sm" data-testid="table-promotions">
              <thead>
                <tr className="text-xs uppercase text-muted-foreground border-b border-border">
                  <th className="text-left font-medium px-6 py-2.5">Promoted</th>
                  <th className="text-left font-medium px-3 py-2.5">Partner</th>
                  <th className="text-left font-medium px-3 py-2.5">Type</th>
                  <th className="text-left font-medium px-3 py-2.5">Status</th>
                  <th className="text-left font-medium px-3 py-2.5">Notes</th>
                  <th className="text-left font-medium px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {promotions.length === 0 && !loading && (
                  <tr>
                    <td colSpan={6} className="px-6 py-6 text-center text-muted-foreground text-sm">
                      <Clock className="h-5 w-5 mx-auto mb-2 opacity-60" />
                      Nothing pending moderation.
                    </td>
                  </tr>
                )}
                {promotions.map((p) => (
                  <tr key={p.id} className="border-b border-border/60" data-testid={`row-promotion-${p.id}`}>
                    <td className="px-6 py-3 text-xs text-muted-foreground">{new Date(p.promotedAt).toLocaleString()}</td>
                    <td className="px-3 py-3 text-xs font-mono">{p.partnerId}</td>
                    <td className="px-3 py-3 text-xs">{p.promotionType}</td>
                    <td className="px-3 py-3">
                      <Badge className={`${MOD_TONES[p.moderationStatus]} border-0`}>{p.moderationStatus.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">{p.notes ?? "—"}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex items-center gap-1 justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7"
                          disabled={!!busy}
                          onClick={() => void moderatePromotion(p.id, "approve")}
                          data-testid={`button-promotion-approve-${p.id}`}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7"
                          disabled={!!busy}
                          onClick={() => void moderatePromotion(p.id, "request-changes")}
                          data-testid={`button-promotion-changes-${p.id}`}
                        >
                          Changes
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7"
                          disabled={!!busy}
                          onClick={() => void moderatePromotion(p.id, "reject")}
                          data-testid={`button-promotion-reject-${p.id}`}
                        >
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        </>}
      </PageBody>
    </>
  );
}
