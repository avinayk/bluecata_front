import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoundRegistrationPaywallDialog } from "../founder/RoundRegistrationPaywallDialog";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("RL2781 paywall referral", () => {
  it.each([true, false])("uses the same server quote and shows only code and benefit (eligible %s)", async eligible => {
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => new Response(JSON.stringify(String(url).startsWith("/api/company-referrals/quote") ? {
      enrolled:true, eligible, code:"WINDOW10", listMinor:84000, discountMinor:8400, netMinor:75600, currency:"USD", reason:eligible ? undefined : "benefit_consumed",
    } : {tiers:[{id:"paid",name:"Annual",annualPriceCents:84000}]}), {status:200})));
    render(<QueryClientProvider client={new QueryClient()}><RoundRegistrationPaywallDialog companyId="co_test" open onOpenChange={() => {}} onContinue={() => {}} roundName="Seed" draftNotKept={false} /></QueryClientProvider>);
    const code = await screen.findByTestId("text-round-paywall-referral-code");
    expect(code.textContent).toContain("WINDOW10");
    const notice = await screen.findByTestId("company-referral-quote");
    expect(notice.textContent).toContain(eligible ? "756.00" : "benefit consumed");
    expect(screen.getByTestId("dialog-round-paywall").textContent).not.toMatch(/partnerId|prt_|remaining|capacity|maxReferrals/);
  });
  it("reports a quote outage honestly and offers retry without inventing a benefit", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => String(url).startsWith("/api/company-referrals/quote")
      ? new Response("unavailable", {status:503})
      : new Response(JSON.stringify({tiers:[{id:"paid",name:"Annual",annualPriceCents:84000}]}), {status:200})));
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><RoundRegistrationPaywallDialog companyId="co_test" open onOpenChange={() => {}} onContinue={() => {}} roundName="Seed" draftNotKept={false} /></QueryClientProvider>);
    expect(await screen.findByRole("button", {name:"Retry quote"})).toBeTruthy();
    expect(screen.queryByTestId("company-referral-quote")).toBeNull();
  });
});
