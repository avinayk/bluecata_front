/**
 * MSPV Wave 5 (release 26.86.0) · W5-B — plain names for the places a price is read from.
 *
 * The Price Source Map reports each price's authoritative source by its storage name.
 * The Pricing & Payments overview shows the owner the plain name instead; the
 * mapping lives here so the page itself never prints a storage name. A source this
 * map does not know is described as such, never dropped.
 */
export const PRICING_SOURCE_PLAIN_LABELS: Readonly<Record<string, string>> = {
  platform_fees: "platform price list",
  pricing_models: "live pricing model",
  admin_packages: "admin package catalogue",
  partner_tier_price: "partner tier catalogue",
};

export function pricingSourcePlainLabel(source: string | null | undefined): string {
  if (!source) return "source not recorded";
  return PRICING_SOURCE_PLAIN_LABELS[source] ?? "another price source";
}
