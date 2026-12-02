/** Admin demonstration only. Never combine placeholder holders with live securities. */
import type { ComputeOptions } from "@capavate/cap-table-engine";
export function buildDemoComputeOpts(_selectedCompanyId: string): ComputeOptions {
  return {
    companyId: "demonstration-not-your-company",
    asOf: new Date().toISOString(), view: "fully_diluted", formulaRegion: "US",
    holders: [
      { id: "founder1", name: "Demo founder A", type: "founder" },
      { id: "founder2", name: "Demo founder B", type: "founder" },
      { id: "yc-safe", name: "Demo SAFE investor", type: "investor" },
      { id: "investors-A", name: "Demo Series A lead", type: "investor" },
      { id: "pool", name: "Demo option pool", type: "pool" },
    ],
    transactions: [
      { type: "issue", date: "2024-01-15", security: { id: "s-f1", holderId: "founder1", kind: "common", series: "Common", shares: 5000000n } },
      { type: "issue", date: "2024-01-15", security: { id: "s-f2", holderId: "founder2", kind: "common", series: "Common", shares: 3000000n } },
      { type: "issue", date: "2024-06-01", security: { id: "s-safe-1", holderId: "yc-safe", kind: "safe", investmentAmount: "500000", currency: "USD", safe: { type: "post_money_cap", cap: "10000000" } } },
      { type: "issue_preferred_round", date: "2025-09-01", round: { id: "A", series: "Series A", preMoneyValuation: "30000000", investmentAmount: "8000000", pricePerShare: "3.50", currency: "USD", liquidationPreferenceMultiple: 1, participating: false, antiDilution: "broad_based" } },
    ],
  };
}
