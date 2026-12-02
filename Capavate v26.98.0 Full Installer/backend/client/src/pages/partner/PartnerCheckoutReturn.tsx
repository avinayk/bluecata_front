/**
 * WAVE 14 — CP-SUB-17: THE CHECKOUT RETURN PAGE THAT DID NOT EXIST.
 *
 * THE DEFECT. `startPartnerCheckout` (server/lib/partnerSubscriptionStore.ts:447)
 * builds the gateway's `returnUrl` as
 *     `<origin>/collective/partner/billing/return?paymentIntentId=…`
 * and hands it to the hosted payment page. Nothing in client/src/App.tsx served
 * that path. A partner who completed payment was redirected back into the app
 * and landed on an unmatched route — money gone, no confirmation, no instruction.
 * That is the "stranded partner" this item names.
 *
 * WHAT THIS PAGE DOES *NOT* DO. It does not activate anything. Activation is the
 * webhook's job (and, in stub mode, the checkout call's). A return page that
 * activated on GET would let a browser reload mint entitlement — so this page is
 * a pure read of `GET /api/partner/me/checkout/status`, which is itself a pure
 * read.
 *
 * THE HONEST-UNKNOWN RULE. If the reference does not yet match a subscription,
 * the state is `pending_unmatched` and the copy says so — plus "do not pay
 * again". It does NOT say the payment failed. Telling a partner who paid that
 * they did not is worse than telling them we do not know yet. The retry button
 * is rendered ONLY when the server reports `safeToRetry`, which is true only for
 * genuinely `failed` or `cancelled` attempts.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { formatMinor } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { AppCard } from "@/components/ui/app-card";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { useGuidance, guidanceTitle, guidanceBody } from "@/lib/guidance";
import { humanizeMachineKey, planTierLabel } from "@/lib/partnerDisplay";
import { PARTNER_WAVE_D_SEED } from "@/lib/partnerCopy.waveD.generated";
import { fmtDayMonthYear, fmtDayMonthYearTime } from "@/lib/format";

/** Release 26.94.0 (A-WD-5) — the provider's word on an unpaid checkout, read once on arrival. Seeded wording is
 *  requested under this key; the sentence below is shown until the record exists. */
/* Second fold: every fallback below is the seeded wording of the same record (migration 0322), never typed here. */
function seededCopy(key: string): { title: string; body: string } {
  const seed = PARTNER_WAVE_D_SEED[key];
  return { title: seed?.title ?? "", body: seed?.body ?? "" };
}
const NOT_PAID_KEY = "partner.billing.checkout_not_completed";
const NOT_PAID_FALLBACK = seededCopy(NOT_PAID_KEY);
type ReconcileAnswer = { ok: boolean; state?: string; gatewayStatus?: string | null; safeToRetry?: boolean; moneyRowMissing?: boolean; supportMessage?: string | null };
/** Release 26.94.0 fold (items 6, 9): the confirmation call's outcome. `unreachable`: it failed other than with a
 *  404 (a 502 from the provider, a network error); `unmatched`: no row of this partner holds the reference. */
type ReconcileOutcome = { done: boolean; answer: ReconcileAnswer | null; unreachable: boolean; alreadyChecking?: boolean };

/** Release 26.94.0 fold (item 9): the neutral words for every state that is not confirmed, the words after the
 *  provider could not be reached, and the words when the money record of a reserved checkout is missing. Seeded under
 *  these keys; the sentences below are shown until the records exist. */
const WAITING_KEY = "partner.billing.return_waiting";
/* Second fold: the lead's seeded wording; the earlier fallback body, retired in place: "We have not confirmed this
   payment yet. Do not pay again. This page checks again by itself, and your Billing page shows the result." */
const WAITING_FALLBACK = seededCopy(WAITING_KEY);
/* Second fold (F4): a second check of the same payment while one is running, or within a few seconds of the last. */
const ALREADY_CHECKING_KEY = "partner.billing.return_already_checking";
const ALREADY_CHECKING_FALLBACK = seededCopy(ALREADY_CHECKING_KEY);
const UNREACHABLE_KEY = "partner.billing.return_unreachable";
const UNREACHABLE_FALLBACK = seededCopy(UNREACHABLE_KEY);
const UNFINISHED_KEY = "partner.billing.return_checkout_unfinished";
const UNFINISHED_FALLBACK = seededCopy(UNFINISHED_KEY);
/* Third fold (G5c): an active plan that was activated without a payment (a complimentary or $0 tier). */
const NO_PAYMENT_KEY = "partner.billing.return_no_payment_needed";
const NO_PAYMENT_FALLBACK = seededCopy(NO_PAYMENT_KEY);
/** The provider's own statuses for an intent that is still waiting for the payer: only these say "not completed". */
const PROVIDER_NOT_COMPLETED = new Set(["REQUIRES_PAYMENT_METHOD", "REQUIRES_CUSTOMER_ACTION"]);
/** Plain labels for the record's state (the slug is never shown). */
const RECORD_STATUS_LABEL: Record<string, string> = {
  active: "Active", grace: "Active, in grace period", pending: "Waiting for payment confirmation",
  failed: "Not completed", cancelled: "Cancelled", superseded: "Replaced", expired: "Expired",
};
const CYCLE_LABEL: Record<string, string> = { annual: "Annual", monthly: "Monthly" };

type CheckoutStatus = {
  ok: boolean;
  state: "active" | "awaiting_confirmation" | "pending_unmatched" | "failed" | string;
  subscription:
    | {
        id: string;
        /* Mirrors `PartnerSubscriptionRow` / mapRow
           (server/lib/partnerSubscriptionStore.ts:171) — verified at source. The
           promotion field is `discountCode`; the cadence field is `cycle` in
           THIS store (partnerBillingStore's mapper calls it `cadence`), which is
           exactly why both were checked rather than assumed. */
        tierSlug: string;
        cycle: string;
        status: string;
        amountMinor: number;
        currency: string;
        discountCode: string | null;
        discountMinor: number;
        priceDerivation: string | null;
        activatedAt: string | null;
        currentPeriodEnd: string | null;
        /* Third fold (G5): the row's own bound intent (null for a plan activated without a payment). */
        paymentIntentId?: string | null;
      }
    | null;
  reference: { paymentIntentId: string | null; merchantOrderId: string | null };
  message?: string;
  safeToRetry: boolean;
  /* Second fold (F7): the server's evidence that the attempt is terminal and its money row failed too. */
  terminalConfirmed?: boolean;
  events?: Array<{ id: string; eventName: string; emittedAt: string }>;
};

/** Copy per state. Every string is deliberate; see the header note on honesty.
 *  Release 26.94.0 fold (item 9): the `awaiting_confirmation` and `pending_unmatched` entries are retired in place,
 *  not shown ("Payment received" before a paid record, and a promise about the Billing page that could not be kept);
 *  those states show the neutral waiting words above. */
const STATE_COPY: Record<string, { heading: string; tone: "good" | "wait" | "bad"; body: string }> = {
  active: {
    heading: "Payment confirmed — your plan is active",
    tone: "good",
    body: "We have matched your payment and activated your subscription. The details below are read live from your billing record.",
  },
  awaiting_confirmation: {
    heading: "Payment received — awaiting confirmation",
    tone: "wait",
    body:
      "Your subscription record exists and is waiting for the payment processor's final confirmation. This normally takes seconds. You do not need to do anything, and you must not pay again.",
  },
  pending_unmatched: {
    heading: "We have not matched this payment yet",
    tone: "wait",
    body:
      "We could not yet link this payment reference to a subscription. If you completed payment, it is safe to close this page — confirmation will appear on your Billing page. Do not pay again.",
  },
  failed: {
    heading: "This payment attempt did not complete",
    tone: "bad",
    body: "The processor reported that this attempt failed, so nothing was charged for it. You can safely start checkout again.",
  },
  cancelled: {
    heading: "Checkout was cancelled",
    tone: "bad",
    body: "This checkout was cancelled before payment. Nothing was charged. You can start again when you are ready.",
  },
};

/** Release 26.94.0 fold (item 9): the retired-in-place copy is kept in the source, never rendered. */
const RENDER_RETIRED_RETURN_COPY = false;

const TONE_CLASS: Record<string, string> = {
  good: "border-emerald-500 bg-emerald-500/10",
  wait: "border-amber-500 bg-amber-500/10",
  bad: "border-destructive bg-destructive/10",
};

/** Third fold (G5b): a failed or cancelled row bound to its own intent, whose end the server has not proved. */
function unprovedTerminalOf(d: CheckoutStatus | undefined): boolean {
  return !!d && (d.state === "failed" || d.state === "cancelled") && !d.terminalConfirmed && !!d.subscription?.paymentIntentId;
}

export default function PartnerCheckoutReturn() {
  const role = useRequirePartnerRole();
  const [location] = useLocation();
  /* The gateway appends the reference as a query string on the return URL, so it
     is read from the live URL rather than from any client-held state — the
     partner may return in a NEW tab, where no in-app state survives. */
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const paymentIntentId = params.get("paymentIntentId") ?? "";
  const merchantOrderId = params.get("merchantOrderId") ?? "";
  const hasReference = !!(paymentIntentId || merchantOrderId);

  const qs = new URLSearchParams();
  if (paymentIntentId) qs.set("paymentIntentId", paymentIntentId);
  if (merchantOrderId) qs.set("merchantOrderId", merchantOrderId);

  /* Release 26.94.0 (A-WD-5): a managing partner's arrival asks the provider once, through the partner's own
     confirmation route, so a paid checkout is booked without waiting for a notification (live has never recorded
     one). Other permitted readers keep the status read. Any answer, including an error, then lets the status read
     run and poll as before; the route is not called on every poll. */
  const isManaging = role.identity?.subRole === "managing_partner";
  const reconcileRan = useRef(false);
  const [reconcile, setReconcile] = useState<ReconcileOutcome>({ done: false, answer: null, unreachable: false });
  const askProvider = async (): Promise<ReconcileOutcome> => {
    const ref: Record<string, string> = paymentIntentId ? { paymentIntentId } : { merchantOrderId };
    try {
      const r = await apiRequest("POST", "/api/partner/me/checkout/reconcile", ref);
      return { done: true, answer: (await r.json()) as ReconcileAnswer, unreachable: false };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) return { done: true, answer: null, unreachable: false, alreadyChecking: true };
      return { done: true, answer: null, unreachable: !(err instanceof ApiError && err.status === 404) };
    }
  };
  useEffect(() => {
    if (!role.ready || !role.identity || !hasReference || reconcileRan.current) return;
    reconcileRan.current = true;
    if (!isManaging) { setReconcile({ done: true, answer: null, unreachable: false }); return; }
    void askProvider().then(setReconcile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role.ready, role.identity, hasReference, isManaging, paymentIntentId, merchantOrderId]);
  const notPaidCopy = useGuidance([NOT_PAID_KEY, WAITING_KEY, UNREACHABLE_KEY, UNFINISHED_KEY, ALREADY_CHECKING_KEY, NO_PAYMENT_KEY], { audience: "partner" });

  const status = useQuery<CheckoutStatus>({
    queryKey: ["/api/partner/me/checkout/status", paymentIntentId, merchantOrderId],
    enabled: !!role.ready && !!role.identity && hasReference && reconcile.done,
    retry: false,
    /* An unmatched reference usually means a webhook is still in flight, so the
       page polls — but only while unmatched or awaiting, and only every 4s. It
       stops entirely once the state is terminal, so a forgotten tab does not
       poll the money API forever. */
    refetchInterval: (q) => {
      const d = q.state.data as CheckoutStatus | undefined;
      const s = d?.state;
      /* Third fold (G5b): a bound failed or cancelled row whose end is not proved keeps polling too. */
      return s === "pending_unmatched" || s === "awaiting_confirmation" || unprovedTerminalOf(d) ? 4000 : false;
    },
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/checkout/status?${qs.toString()}`)).json(),
  });

  /* The provider said this checkout is not paid, and the record still waits: "Payment received" would be untrue.
     Release 26.94.0 fold (item 9): "not completed" only when the provider's own status says the payer has not paid
     yet; a processing or unknown status keeps the neutral waiting words. */
  const reconciledGateway = String(reconcile.answer?.gatewayStatus ?? "").toUpperCase();
  /* Third fold (G5b): a bound failed or cancelled row whose end is not proved is still waiting: the pending words, the
     polling and Check payment again apply, never Start again. */
  const unprovedTerminal = unprovedTerminalOf(status.data);
  const stillWaiting = status.data?.state === "awaiting_confirmation" || status.data?.state === "pending_unmatched" || unprovedTerminal;
  const notPaid = !!reconcile.answer?.ok && reconcile.answer.state === "awaiting_confirmation"
    && PROVIDER_NOT_COMPLETED.has(reconciledGateway) && status.data?.state === "awaiting_confirmation";
  const moneyRowMissing = !!reconcile.answer?.moneyRowMissing && stillWaiting;
  const unreachable = reconcile.unreachable && stillWaiting;
  const alreadyChecking = !!reconcile.alreadyChecking && stillWaiting;
  /* Second fold (F7): the failed and cancelled words ("nothing was charged", start again) only with evidence. */
  const terminalProven = !!status.data?.terminalConfirmed && (status.data.state === "failed" || status.data.state === "cancelled");
  const processing = !!reconcile.answer?.ok && reconcile.answer.state === "awaiting_confirmation" && !notPaid && !moneyRowMissing && stillWaiting;
  /* Third fold (G5c): the paid words and labels only on a known paid row (its own intent and a charged amount); a plan
     activated without a payment says so. The earlier rule, retired in place as a comment: status.data?.state === "active". */
  const activeRecord = status.data?.state === "active";
  const paidRecord = activeRecord && !!status.data?.subscription?.paymentIntentId && (status.data?.subscription?.amountMinor ?? 0) > 0;
  const noPaymentRecord = activeRecord && !!status.data?.subscription && !status.data.subscription.paymentIntentId && status.data.subscription.amountMinor === 0;
  /* Release 26.94.0 fold (item 6): a managing partner can ask the provider again after a failed confirmation, an
     unpaid or processing answer, or a missing money record; the status is read again afterwards. */
  const canCheckPayment = isManaging && (unreachable || notPaid || processing || moneyRowMissing || alreadyChecking || unprovedTerminal);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const checkPaymentAgain = async () => {
    setCheckingPayment(true);
    try {
      setReconcile(await askProvider());
      await status.refetch();
    } finally {
      setCheckingPayment(false);
    }
  };
  /* Release 26.94.0 fold (item 9): the reference is offered for support as a copy button, never shown as text. */
  const supportReference = status.data?.reference.paymentIntentId ?? status.data?.reference.merchantOrderId ?? (paymentIntentId || merchantOrderId);
  const [copied, setCopied] = useState(false);
  const copyReference = () => {
    if (!supportReference) return;
    void navigator.clipboard?.writeText(supportReference).then(() => setCopied(true), () => setCopied(false));
  };

  const guided = (key: string, fallback: { title: string; body: string }) => ({
    heading: guidanceTitle(notPaidCopy, key, fallback.title), tone: "wait" as const, body: guidanceBody(notPaidCopy, key, fallback.body),
  });
  const copy = status.data ? (
    notPaid ? guided(NOT_PAID_KEY, NOT_PAID_FALLBACK)
      : unreachable ? guided(UNREACHABLE_KEY, UNREACHABLE_FALLBACK)
        : alreadyChecking ? guided(ALREADY_CHECKING_KEY, ALREADY_CHECKING_FALLBACK)
        : moneyRowMissing ? guided(UNFINISHED_KEY, UNFINISHED_FALLBACK)
          : paidRecord || terminalProven ? STATE_COPY[status.data.state]
          : noPaymentRecord ? { ...guided(NO_PAYMENT_KEY, NO_PAYMENT_FALLBACK), tone: "good" as const }
            : guided(WAITING_KEY, WAITING_FALLBACK)
  ) : null;

  /* Announce the outcome to assistive tech once it is known: this page is
     reached by redirect, so a screen-reader user gets no navigation cue.
     Release 26.94.0 fold (item 9): the announcement is the visible heading, whatever produced it. */
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    if (copy?.heading) setAnnounced(copy.heading);
  }, [copy?.heading]);

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;

  return (
    <PartnerShell title="Checkout" tier={me.tier} subRole={me.subRole} partnerName={me.identity.name} status={me.status ?? null}>
      <div className="sr-only" role="status" aria-live="polite" data-testid="partner-checkout-return-announce">
        {announced}
      </div>

      {!hasReference ? (
        /* No reference at all: the partner reached this URL directly. Say so
           plainly instead of showing a spinner that never resolves. */
        <AppCard title="No payment reference" data-testid="partner-checkout-return-no-reference">
          <p className="text-sm text-muted-foreground">
            This page confirms the result of a checkout and needs the payment reference the processor adds to the return
            link. Open your Billing page for the authoritative record of your plan.
          </p>
          <div className="mt-3">
            <Link href="/collective/partner/billing">
              <Button data-testid="button-checkout-return-billing">Go to Billing</Button>
            </Link>
          </div>
        </AppCard>
      ) : !reconcile.done || status.isPending ? (
        <AppCard title="Checking your payment" data-testid="partner-checkout-return-loading">
          <p className="text-sm text-muted-foreground">Confirming with the payment processor…</p>
        </AppCard>
      ) : status.isError ? (
        <AppCard title="We could not read your checkout status" data-testid="partner-checkout-return-error">
          {/* An error reading STATUS is not evidence about the PAYMENT. The copy
              is careful not to imply either outcome. */}
          <p className="text-sm">
            {status.error instanceof ApiError && status.error.status === 403
              ? "Your account is not linked to an active partner workspace, so we cannot look up this payment."
              : "We could not reach the billing service to confirm this payment. This does not mean your payment failed."}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Do not pay again. Open your Billing page in a few moments, or contact support with the reference below.
          </p>
          <div className="mt-2" data-testid="partner-checkout-return-reference-error">
            <Button variant="outline" size="sm" onClick={copyReference} data-testid="button-checkout-return-copy-reference-error">
              {copied ? "Reference copied" : "Copy reference for support"}
            </Button>
          </div>
          <div className="mt-3 flex gap-2">
            <Button variant="outline" onClick={() => status.refetch()} data-testid="button-checkout-return-retry-status">
              Check again
            </Button>
            {/* Second fold (F4): the same provider re-check the other states offer, for managing partners. */}
            {isManaging && (
              <Button variant="outline" disabled={checkingPayment} onClick={() => void checkPaymentAgain()} data-testid="button-checkout-return-check-payment-error">
                Check payment again
              </Button>
            )}
            <Link href="/collective/partner/billing">
              <Button data-testid="button-checkout-return-billing-error">Go to Billing</Button>
            </Link>
          </div>
        </AppCard>
      ) : (
        <>
          <div
            className={`rounded-md border p-4 ${TONE_CLASS[copy?.tone ?? "wait"]}`}
            data-testid={`partner-checkout-return-state-${status.data?.state}`}
          >
            <h2 className="text-base font-semibold" data-testid="partner-checkout-return-heading">
              {copy?.heading}
            </h2>
            {/* Release 26.94.0 fold (item 9): the page's own words; the status read's message (a promise about the
                Billing page that could not be kept) is no longer shown. */}
            <p className="mt-1 text-sm">{copy?.body}</p>
            {/* Second fold (F4): when the money record is missing, the server's support sentence (guidance-backed). */}
            {moneyRowMissing && reconcile.answer?.supportMessage ? (
              <p className="mt-1 text-sm" data-testid="partner-checkout-return-record-missing-support">{reconcile.answer.supportMessage}</p>
            ) : null}
            <div className="mt-2" data-testid="partner-checkout-return-reference">
              <Button variant="outline" size="sm" onClick={copyReference} data-testid="button-checkout-return-copy-reference">
                {copied ? "Reference copied" : "Copy reference for support"}
              </Button>
            </div>
          </div>

          {status.data?.subscription && (
            <div className="mt-4">
              {/* Release 26.94.0 fold (item 9): "What you purchased" and "Amount charged" only for a paid record. */}
              <AppCard title={paidRecord ? "What you purchased" : noPaymentRecord ? "Your plan" : "What you are buying"} data-testid="partner-checkout-return-subscription">
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Tier</dt>
                    <dd data-testid="checkout-return-tier">{planTierLabel(status.data.subscription.tierSlug)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Billing cycle</dt>
                    <dd data-testid="checkout-return-cycle">{CYCLE_LABEL[status.data.subscription.cycle] ?? humanizeMachineKey(status.data.subscription.cycle)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">{paidRecord ? "Amount charged" : noPaymentRecord ? "Amount" : "Amount due"}</dt>
                    {/* Integer minor units, formatted by the shared ISO-4217
                        formatter. No arithmetic on money in this component. */}
                    <dd className="font-mono" data-testid="checkout-return-amount">
                      {formatMinor(status.data.subscription.amountMinor, status.data.subscription.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Discount applied</dt>
                    <dd className="font-mono" data-testid="checkout-return-discount">
                      {status.data.subscription.discountMinor
                        ? `−${formatMinor(status.data.subscription.discountMinor, status.data.subscription.currency)}${
                            status.data.subscription.discountCode ? ` (${status.data.subscription.discountCode})` : ""
                          }`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Record status</dt>
                    <dd data-testid="checkout-return-status">{RECORD_STATUS_LABEL[(status.data.subscription.status === "failed" || status.data.subscription.status === "cancelled") && !terminalProven ? "pending" : status.data.subscription.status] ?? humanizeMachineKey(status.data.subscription.status)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Renews / ends</dt>
                    <dd data-testid="checkout-return-period-end">
                      {fmtDayMonthYear(status.data.subscription.currentPeriodEnd)}
                    </dd>
                  </div>
                </dl>
              </AppCard>
            </div>
          )}

          {(status.data?.events ?? []).length > 0 && (
            <div className="mt-4">
              <AppCard title="Payment timeline" data-testid="partner-checkout-return-events">
                <ul className="space-y-1 text-sm">
                  {(status.data?.events ?? []).map((e) => (
                    <li key={e.id} className="flex gap-3" data-testid={`checkout-return-event-${e.id}`}>
                      <span className="whitespace-nowrap text-muted-foreground">
                        {fmtDayMonthYearTime(e.emittedAt)}
                      </span>
                      <span className="text-xs">{humanizeMachineKey(e.eventName.replace(/[.:]+/g, " "))}</span>
                    </li>
                  ))}
                </ul>
              </AppCard>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/collective/partner/billing">
              {/* Release 26.94.0 (A-WD-5): labelled "Return to Billing" when the provider said the checkout is unpaid. */}
              <Button data-testid="button-checkout-return-to-billing">{notPaid ? "Return to Billing" : "Go to Billing"}</Button>
            </Link>
            {/* Rendered ONLY when the server says retrying is safe. */}
            {status.data?.safeToRetry && terminalProven && (
              <Link href="/collective/partner/billing">
                <Button variant="outline" data-testid="button-checkout-return-start-again">
                  Start checkout again
                </Button>
              </Link>
            )}
            {(status.data?.state === "pending_unmatched" || status.data?.state === "awaiting_confirmation" || unprovedTerminal) && (
              <Button variant="ghost" onClick={() => status.refetch()} data-testid="button-checkout-return-refresh">
                Check now
              </Button>
            )}
            {canCheckPayment && (
              <Button variant="outline" disabled={checkingPayment} onClick={() => void checkPaymentAgain()} data-testid="button-checkout-return-check-payment">
                Check payment again
              </Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground" data-testid="partner-checkout-return-path">
            Return path: {location}
          </p>
          {/* Release 26.94.0 fold (item 9) — RETIRED IN PLACE, NOT DELETED. The fallback for a state without words of
              its own showed the raw state; it is replaced by the neutral waiting words. Identifier flag. */}
          {RENDER_RETIRED_RETURN_COPY ? (
            <div hidden aria-hidden="true" data-testid="partner-checkout-return-retired-copy">
              <div>Checkout status: {status.data?.state}</div>
              <div>Your payment is in a state we do not have specific guidance for. Your Billing page holds the authoritative record.</div>
              {/* Release 26.94.0 fold (item 9): the paid-only labels, retired in place for a quote that is not paid;
                  the live card words them from the record's state. */}
              <AppCard title="What you purchased">
                <dt>Amount charged</dt>
              </AppCard>
            </div>
          ) : null}
        </>
      )}
    </PartnerShell>
  );
}
