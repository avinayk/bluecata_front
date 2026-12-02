/** Existing Airwallex Components handoff, shared by referral checkout callers. */
let sdkPromise: Promise<void> | null = null;
export function loadCompanyPaymentSDK(): Promise<void> {
  if ((window as any).AirwallexComponentsSDK?.init) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const prior = document.getElementById("airwallex-sdk") as HTMLScriptElement | null;
    const script = prior ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => { sdkPromise = null; script.remove(); reject(new Error("Payment provider could not be loaded.")); }, { once: true });
    if (!prior) {
      script.id = "airwallex-sdk"; script.async = true;
      script.src = "https://static.airwallex.com/components/sdk/v1/index.js";
      document.head.appendChild(script);
    }
  });
  return sdkPromise;
}
export async function redirectCompanyReferralCheckout(data: any): Promise<void> {
  if (data?.paymentPendingReconciliation) {
    if (data.returnUrl) { window.location.href = data.returnUrl; return; }
    throw new Error(data.message ?? "Payment confirmation is pending. Do not start another checkout.");
  }
  const checkout = data?.airwallex;
  if (!checkout?.intent_id || !checkout.client_secret || !["prod", "demo"].includes(checkout.env)) {
    throw new Error("The referral checkout was not ready. No payment has been confirmed.");
  }
  await loadCompanyPaymentSDK();
  const { payments } = await (window as any).AirwallexComponentsSDK.init({
    env: checkout.env, enabledElements: ["payments"],
  });
  await payments.redirectToCheckout({
    env: checkout.env, mode: "payment", currency: checkout.currency,
    intent_id: checkout.intent_id, client_secret: checkout.client_secret, successUrl: checkout.successUrl,
  });
}

/** Wave P (P-8) — the structured handoff a presentation fee's pay or submit response carries. It never holds a URL
 *  with a secret in it: a hosted page is a plain URL, and the Components handoff passes the secret to the SDK only. */
export type PresentationCheckout =
  | { kind: "hosted_url"; url: string }
  | { kind: "sdk"; intentId: string; clientSecret: string; env: "prod" | "demo"; currency: string; successUrl: string };

/** Wave P (P-8) — opens the payment for a presentation fee: redirects to a hosted page, or hands the intent to the
 *  same Airwallex Components checkout the referral caller uses. Throws when the handoff is incomplete, so the caller
 *  can say that no payment was started. */
export async function redirectToPresentationCheckout(checkout: PresentationCheckout): Promise<void> {
  if (checkout.kind === "hosted_url") {
    if (!checkout.url) throw new Error("The payment page was not ready. No payment has been confirmed.");
    window.location.href = checkout.url;
    return;
  }
  if (!checkout.intentId || !checkout.clientSecret || !["prod", "demo"].includes(checkout.env)) {
    throw new Error("The payment page was not ready. No payment has been confirmed.");
  }
  await loadCompanyPaymentSDK();
  const { payments } = await (window as any).AirwallexComponentsSDK.init({ env: checkout.env, enabledElements: ["payments"] });
  await payments.redirectToCheckout({
    env: checkout.env, mode: "payment", currency: checkout.currency,
    intent_id: checkout.intentId, client_secret: checkout.clientSecret, successUrl: checkout.successUrl,
  });
}
