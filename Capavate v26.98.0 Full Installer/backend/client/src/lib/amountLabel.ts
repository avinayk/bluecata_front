import { readRoundCurrency } from "@shared/roundCurrencyOnRecordView";
import { ALL_CURRENCY_CODES } from "./currencyOptions";

/** Labels only: callers resolve round → company from records, never geography.
 * Unsupported recorded codes must not be replaced by a default. No monetary
 * value enters this helper and no conversion or formatting occurs. */
export function amountLabel(label: string, currency: unknown): string {
  const recorded = readRoundCurrency(currency);
  if (!recorded.canDenominate || !recorded.currency) return `${label} (currency not on record)`;
  const code = recorded.currency;
  if (ALL_CURRENCY_CODES.includes(code)) {
    try {
      new Intl.NumberFormat("en-US", { style: "currency", currency: code });
      return `${label} (${code})`;
    } catch {
      // Preserve the recorded code when this runtime cannot denominate it.
    }
  }
  return `${label} (${code} — unsupported recorded code)`;
}
