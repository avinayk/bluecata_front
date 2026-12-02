/**
 * RL2779 W-9 (owner decision D-7) — the educational paywall shown when the founder
 * presses "Register" and the server answers 402 SUBSCRIPTION_REQUIRED.
 *
 * Plain English: what is happening, why, and what the fee covers — the plan name,
 * price and description come from GET /api/billing/tiers (admin-edited pricing
 * model), never from a literal here. The price string is the server's
 * `annualDisplay.line` (no arithmetic in this file).
 *
 * The founder learns three things before leaving the wizard:
 *   1. nothing has been registered yet, and their round is kept;
 *   2. the next screen accepts referral and discount codes;
 *   3. if a payment comes back unsuccessful, a discount code has to be entered again.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCompanyReferralQuote, CompanyReferralQuoteNotice } from "@/components/partner/CompanyReferralQuote";

interface PaywallTier {
  id: string;
  name: string;
  description?: string;
  status?: string;
  annualPriceCents?: number;
  features?: unknown;
  annualDisplay?: { line?: string; headline?: string } | null;
}

export interface RoundRegistrationPaywallDialogProps {
  companyId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
  /** The round name the founder typed, used in the worked example. */
  roundName: string;
  /** Saving the draft failed (storage full / unavailable): say so honestly. */
  draftNotKept: boolean;
  /** The draft is kept but the automatic return marker could not be written (SOL-07):
   *  the founder reopens New round → the draft is restored; no "straight back" promise. */
  returnMarkerKept?: boolean;
  /** Add-on case: the parent round is already registered; only add-ons are waiting. */
  parentRegistered?: boolean;
}

export function RoundRegistrationPaywallDialog(props: RoundRegistrationPaywallDialogProps) {
  const tiersQ = useQuery<PaywallTier[] | { tiers?: PaywallTier[] }>({
    queryKey: ["/api/billing/tiers"],
    queryFn: async () => (await apiRequest("GET", "/api/billing/tiers")).json(),
    enabled: props.open,
    staleTime: 60_000,
  });
  const tiers: PaywallTier[] = Array.isArray(tiersQ.data) ? tiersQ.data : (tiersQ.data?.tiers ?? []);
  /* The paid plan the founder will be offered: the first live tier with a price. */
  const paid = tiers.find((t) => (t.status ?? "live") === "live" && typeof t.annualPriceCents === "number" && t.annualPriceCents > 0) ?? null;
  const priceLine = paid?.annualDisplay?.line ?? paid?.annualDisplay?.headline ?? null;
  const referralQuote = useCompanyReferralQuote(props.companyId, paid?.id, "annual", props.open && !!paid);
  const features = Array.isArray(paid?.features)
    ? (paid!.features as unknown[]).map((f) => (typeof f === "string" ? f : (f as any)?.label ?? (f as any)?.name ?? null)).filter((f): f is string => typeof f === "string" && f.length > 0)
    : [];
  const roundLabel = (typeof props.roundName === "string" ? props.roundName.trim() : "") || "your round";
  const kept = !props.draftNotKept;
  const back = props.returnMarkerKept !== false;

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="dialog-round-paywall">
        <DialogHeader>
          <DialogTitle data-testid="text-round-paywall-title">
            {props.parentRegistered ? "Subscribe to add the rest of this round" : "Subscribe to register this round"}
          </DialogTitle>
          <DialogDescription data-testid="text-round-paywall-what">
            {props.parentRegistered
              ? (kept
                ? `${roundLabel} is registered, but the add-ons you selected are not yet. They are kept in this browser while you subscribe${back ? ", and you will come straight back to them." : ". After subscribing, open New round to pick them up."}`
                : `${roundLabel} is registered, but the add-ons you selected are not yet. This browser could not keep a copy of them (see below).`)
              : (kept
                ? `Nothing has been registered yet. ${roundLabel} is kept in this browser while you subscribe${back ? ", and you will come straight back to it." : ". After subscribing, open New round to pick it up where you left off."}`
                : `Nothing has been registered yet. This browser could not keep a copy of ${roundLabel} (see below).`)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <p data-testid="text-round-paywall-why">
            Building a round on Capavate is free; registering it is part of the company subscription, because a
            registered round becomes the official record your shareholders and investors rely on.
          </p>

          {tiersQ.isLoading ? (
            <p className="text-muted-foreground" data-testid="text-round-paywall-plan-loading">Loading plan details…</p>
          ) : paid ? (
            <div className="rounded-md border p-3 space-y-1" data-testid="card-round-paywall-plan">
              <div className="font-medium" data-testid="text-round-paywall-plan-name">
                {paid.name}
                {priceLine ? <span className="font-normal text-muted-foreground"> · {priceLine}</span> : null}
              </div>
              {paid.description ? (
                <p className="text-muted-foreground" data-testid="text-round-paywall-plan-description">{paid.description}</p>
              ) : null}
              {features.length > 0 ? (
                <ul className="list-disc pl-5 text-muted-foreground" data-testid="list-round-paywall-plan-features">
                  {features.map((f) => <li key={f}>{f}</li>)}
                </ul>
              ) : null}
            </div>
          ) : (
            <p className="text-muted-foreground" data-testid="text-round-paywall-plan-unavailable">
              The plan details could not be loaded here; the next screen shows the plan and its price.
            </p>
          )}

          <p data-testid="text-round-paywall-codes">
            The next screen accepts referral codes and discount codes; they are applied when you pay. If a payment
            comes back unsuccessful, enter your discount code again before you retry.
          </p>
          {props.companyId && paid && <>
            {referralQuote.data?.enrolled && referralQuote.data.code && <p data-testid="text-round-paywall-referral-code">Referral code: {referralQuote.data.code}</p>}
            <CompanyReferralQuoteNotice quote={referralQuote} />
          </>}

          {props.draftNotKept ? (
            <p className="text-destructive" role="alert" data-testid="text-round-paywall-draft-not-kept">
              This browser would not let us keep a copy of your round (its storage is full or switched off), so you
              will need to enter it again after subscribing.
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} data-testid="button-round-paywall-stay">
            Keep editing
          </Button>
          <Button onClick={props.onContinue} data-testid="button-round-paywall-continue">
            Continue to subscribe
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
