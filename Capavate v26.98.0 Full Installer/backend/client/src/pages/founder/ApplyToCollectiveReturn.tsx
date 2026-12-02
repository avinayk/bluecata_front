/**
 * Wave P (P-8, section 4) — where the payment provider sends a founder after paying a presentation fee.
 *
 * The address carries `applicationId` and `purpose`, and `intent_id` when the embedded checkout sent the founder here
 * (no secret). Without an id the attempt's bound intent on the founder's own application is verified (release 26.94.0). The page asks the
 * application-keyed verify for that payment, so a payment whose webhook never arrived is still reconciled, and
 * says where the application now stands: paid (with the application's state), still open at the provider, or not
 * completed. A payment that belongs to another application, or a provider that cannot be reached, is said as such.
 * The application's own company is made the founder's active company before the payment is checked (R-P-42): the
 * page reads the founder's applications across their companies, activates the company of this one, and only then
 * verifies. When the company cannot be opened the payment is not checked and the page says so; it never sends the
 * founder to another company's application. A waived fee is reported as waived, never as a payment (post-build
 * fold B5).
 */
import { useQuery } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { CheckCircle2, Clock, AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiRequest, ApiError, queryClient } from "@/lib/queryClient";
import { useActiveCompany } from "@/lib/useActiveCompany";
import {
  presentationStateKey, usePresentationSentences, type PresentationApplication, type PresentationFeePurpose,
} from "@/lib/presentationFees";

type VerifyResponse = {
  ok: boolean;
  payment: "succeeded" | "waived" | "open" | "failed";
  settlement?: "settled" | "late_payment_received" | "received_after" | null;
  application: PresentationApplication | null;
};

function purposeOf(raw: string | null): PresentationFeePurpose | null {
  return raw === "application" || raw === "administrative" ? raw : null;
}

/** The intent id the address itself names: `intent_id` (the embedded checkout's success address), else the `id` the
 *  provider may append on a hosted redirect. A literal placeholder left by an older address is discarded. Release
 *  26.94.0 (A2): the provider's own return address is plain (applicationId and purpose only), so an empty answer here
 *  is normal; the page then uses the attempt's bound intent from the founder's own application. */
function explicitIntentIdOf(params: URLSearchParams): string {
  /* Release 26.94.0 fold (A2 note): each candidate is trimmed and checked on its own, so a bad one cannot mask a
     usable one. */
  const usable = (v: string | null) => { const t = (v ?? "").trim(); return t && !/[{}\s]/.test(t) ? t : ""; };
  return usable(params.get("intent_id")) || usable(params.get("id"));
}

/** The founder's applications across all their companies (the list route without `companyId`). */
const OWN_APPLICATIONS_KEY = ["/api/founder/collective/applications", "all-companies"] as const;

export default function ApplyToCollectiveReturn() {
  const params = new URLSearchParams(useSearch());
  const applicationId = params.get("applicationId") ?? "";
  const purpose = purposeOf(params.get("purpose"));
  const explicitIntentId = explicitIntentIdOf(params);
  /* The address names an application and a fee: enough to read the founder's own applications. */
  const addressed = Boolean(applicationId && purpose);
  const say = usePresentationSentences();
  const [, navigate] = useLocation();

  /* Step 1: which of the founder's companies this application belongs to. */
  const ownQ = useQuery<PresentationApplication[]>({
    queryKey: OWN_APPLICATIONS_KEY,
    enabled: addressed,
    retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/founder/collective/applications")).json(),
  });
  const owned = Array.isArray(ownQ.data) ? ownQ.data.find((a) => a.id === applicationId) ?? null : null;
  const companyId = owned?.companyId ?? null;
  /* The intent to verify: the one the address names, else the one bound to this fee's current attempt on the
     founder's own application (never inferred from anything else). With neither, nothing is verified. */
  const boundIntentId = (purpose && owned?.fees?.[purpose]?.intentId) || "";
  const intentId = explicitIntentId || boundIntentId;
  const complete = Boolean(addressed && intentId);

  /* Step 2: make that company the active one when the server says another one is. An application the founder does
     not own has no company to open; the verify below then answers that it was not found. */
  const activeQ = useActiveCompany();
  const activeKnown = activeQ.isSuccess || activeQ.isError;
  const needsActivation = Boolean(companyId) && activeKnown && activeQ.data?.activeCompanyId !== companyId;
  const activateQ = useQuery<{ ok: boolean }>({
    queryKey: ["/api/founder/companies/activate", companyId],
    enabled: complete && needsActivation,
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const res = await apiRequest("POST", `/api/founder/companies/${encodeURIComponent(companyId!)}/activate`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/founder/active-company"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/founder/companies"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] }),
      ]);
      return res.json();
    },
  });
  const companyReady = ownQ.isSuccess && (!companyId || (activeKnown && (!needsActivation || activateQ.isSuccess)));

  /* Step 3: the provider's word on the intent, only once the application's company is active. */
  const verifyQ = useQuery<VerifyResponse>({
    queryKey: ["/api/founder/collective/applications/fee/verify", applicationId, purpose, intentId],
    enabled: complete && companyReady,
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const res = await apiRequest("POST", `/api/founder/collective/applications/${encodeURIComponent(applicationId)}/fee/verify`, { purpose, intentId });
      const body = (await res.json()) as VerifyResponse;
      if (body.application) queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/applications", body.application.companyId] });
      return body;
    },
  });

  const application = verifyQ.data?.application ?? null;
  const applyHref = `/founder/apply-to-collective${applicationId ? `?applicationId=${encodeURIComponent(applicationId)}` : ""}`;

  let tone: "success" | "pending" | "problem" = "problem";
  let title = say("collective.presentation.fee.title.incomplete");
  let body = say("collective.presentation.fee.return_incomplete");
  let checkAgain: (() => void) | null = null;
  /* Reading the founder's applications is "checking", distinct from an address with no payment to check. */
  const waiting = addressed && !ownQ.isError && !activateQ.isError && (ownQ.isPending || (complete && (!companyReady || verifyQ.isPending)));

  if (waiting) {
    tone = "pending";
    title = say("collective.presentation.fee.title.checking");
    body = "";
  } else if (addressed && ownQ.isError) {
    title = say("collective.presentation.fee.title.not_checked");
    body = say("collective.presentation.fee.return_not_checked");
    checkAgain = () => { void ownQ.refetch(); };
  } else if (complete && activateQ.isError) {
    title = say("collective.presentation.fee.title.not_checked");
    body = say("collective.presentation.fee.company_switch_failed");
    checkAgain = () => { void activateQ.refetch(); };
  } else if (complete && verifyQ.isError) {
    const err = verifyQ.error;
    const status = err instanceof ApiError ? err.status : 0;
    if (err instanceof ApiError && err.code === "PRESENTATION_FEE_INTENT_MISMATCH") {
      title = say("collective.presentation.fee.title.not_matched");
      body = say("collective.presentation.fee.intent_mismatch");
    } else if (status === 503) {
      title = say("collective.presentation.fee.title.not_checked");
      body = say("collective.presentation.fee.provider_unavailable");
      checkAgain = () => { void verifyQ.refetch(); };
    } else {
      title = say("collective.presentation.fee.title.not_checked");
      body = (err instanceof Error && err.message.trim()) || say("collective.presentation.fee.return_not_checked");
      /* The provider confirmed but the local write failed: checking again records it (P-12).
         Release 26.94.0 fold (A2 note): a transient failure (a provider or server error, or no answer at all) is
         checked again the same way; it is never read as an unpaid fee. */
      const transient = status === 0 || status >= 500;
      if ((err instanceof ApiError && err.code === "PRESENTATION_FEE_SETTLEMENT_FAILED") || transient) checkAgain = () => { void verifyQ.refetch(); };
    }
  } else if (complete && verifyQ.data) {
    const stateSentence = application ? say(presentationStateKey(application)) : "";
    if (verifyQ.data.payment === "waived") {
      tone = "success";
      title = say("collective.presentation.fee.title.waived");
      body = verifyQ.data.settlement === "received_after"
        ? say("collective.presentation.fee.payment_after_waiver")
        : say("collective.presentation.fee.waived");
    } else if (verifyQ.data.payment === "succeeded") {
      tone = "success";
      title = say("collective.presentation.fee.title.received");
      body = stateSentence;
    } else if (verifyQ.data.payment === "open") {
      tone = "pending";
      title = say("collective.presentation.fee.title.unconfirmed");
      body = say("collective.presentation.fee.payment_unconfirmed");
      checkAgain = () => { void verifyQ.refetch(); };
    } else {
      title = say("collective.presentation.fee.title.not_completed");
      body = stateSentence;
    }
  }

  const Icon = waiting ? Loader2 : tone === "success" ? CheckCircle2 : tone === "pending" ? Clock : AlertTriangle;

  return (
    <>
      <PageHeader
        title="Presentation fee payment"
        breadcrumbs={[{ href: "/founder/dashboard", label: "Workspace" }, { href: "/founder/apply-to-collective", label: "Apply to Collective" }, { label: "Payment" }]}
      />
      <PageBody>
        <Card data-testid="card-presentation-return" data-tone={tone}>
          <CardContent className="p-8 text-center space-y-4">
            <Icon
              className={`h-10 w-10 mx-auto ${waiting ? "animate-spin text-muted-foreground" : tone === "success" ? "text-emerald-700" : tone === "pending" ? "text-amber-700" : "text-[hsl(0_100%_40%)]"}`}
            />
            <div>
              <h2 className="text-lg font-semibold" data-testid="text-return-title">{title}</h2>
              {body && <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto" data-testid="text-return-body">{body}</p>}
            </div>
            <div className="flex justify-center gap-2">
              {checkAgain && (
                <Button variant="outline" onClick={checkAgain} disabled={ownQ.isFetching || activateQ.isFetching || verifyQ.isFetching} data-testid="button-check-again">
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Try again
                </Button>
              )}
              <Button
                className="bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
                onClick={() => navigate(applyHref)}
                disabled={waiting}
                data-testid="button-go-to-application"
              >
                Go to your application
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageBody>
    </>
  );
}
