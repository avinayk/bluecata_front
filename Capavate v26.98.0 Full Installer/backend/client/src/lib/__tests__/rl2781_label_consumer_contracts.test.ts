import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function page(path: string) {
  return readFileSync(new URL(`../../pages/${path}.tsx`, import.meta.url), "utf8");
}
describe("S20 label consumers: retained controls and record provenance", () => {
  it("all wizard amount fields and both invite-check sites use the same resolved currency", () => {
    const src = page("founder/RoundNew");
    for (const label of ["Target raise", "Pre-money valuation", "Valuation cap", "Strike price", "Minimum ticket", "Price per share"]) {
      expect(src).toContain(`amountLabel("${label}", labelCurrency)`);
    }
    expect(src.match(/amountLabel\("Check size", labelCurrency\)/g)).toHaveLength(2);
    expect(src).toContain("readRoundCurrency(form.currency).currency ?? readRoundCurrency(companyDefaultCurrency).currency");
    expect(src).toContain('data-testid="input-target"');
    expect(src).toContain('data-testid="input-pre"');
    expect(src).toContain('data-testid="input-cap"');
    expect(src).toContain('data-testid="input-strike"');
  });
  it("retains dormant add-security dialog without reactivating it, with recorded company currency wired through", () => {
    const src = page("founder/CapTable");
    expect(src).toContain("companyDefaultCurrency={activeCompanyQ.data?.company?.defaultCurrency}");
    expect(src).toContain('amountLabel("Principal / Investment amount", companyDefaultCurrency)');
    expect(src).toContain('data-testid="input-security-principal"');
    expect(src).toContain('setLocation("/founder/rounds")');
    expect(src).not.toContain("setShowAddSecurity(true)");
  });
  it("already-truthful investment label shares helper without moving monetary parsing", () => {
    const src = page("investor/InvitationDetail");
    expect(src).toContain('amountLabel("Investment amount", i.currency)');
    expect(src).toContain('data-testid="input-amount"');
  });
  it("explicit USD-only billing contract remains USD while the helper renders the label", () => {
    expect(page("admin/AdminFeesConsolidated")).toContain('amountLabel("Annual price", "USD")');
  });
});
