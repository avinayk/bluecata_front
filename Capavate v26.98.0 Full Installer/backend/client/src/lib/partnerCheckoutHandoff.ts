/**
 * Release 26.94.0 (A6) — opens the partner subscription payment the checkout answered: the embedded checkout block
 * (handed to the same provider checkout the company referral and presentation flows use), else an absolute page
 * (the provider's own, or the return page in stub mode). A $0 activation opens nothing. Anything else throws, so the
 * caller shows that checkout could not be started; it never navigates to a relative address.
 */
import { redirectCompanyReferralCheckout } from "@/lib/companyReferralCheckout";

export type PartnerCheckoutHandoff = { intent_id: string; client_secret: string; env: "prod" | "demo"; currency: string | null; successUrl: string };
export type PartnerCheckoutAnswer = {
  activatedFree?: boolean;
  hostedPaymentPageUrl?: string | null;
  airwallex?: PartnerCheckoutHandoff | null;
};

/** The sentence both partner pages already show when checkout cannot be started. */
export const PARTNER_CHECKOUT_NOT_STARTED = "Checkout could not be started.";

export function isAbsolutePage(url: string | null | undefined): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

export async function openPartnerCheckout(answer: PartnerCheckoutAnswer): Promise<void> {
  if (answer.activatedFree) return;
  if (answer.airwallex) {
    try {
      await redirectCompanyReferralCheckout({ airwallex: answer.airwallex });
      return;
    } catch {
      throw new Error(PARTNER_CHECKOUT_NOT_STARTED);
    }
  }
  if (isAbsolutePage(answer.hostedPaymentPageUrl)) {
    window.location.assign(answer.hostedPaymentPageUrl);
    return;
  }
  throw new Error(PARTNER_CHECKOUT_NOT_STARTED);
}
