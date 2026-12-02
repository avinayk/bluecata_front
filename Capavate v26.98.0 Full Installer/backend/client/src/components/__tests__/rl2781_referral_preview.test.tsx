import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReferralCodeInput } from "../partner/CompanyReferralPanels";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("RL2781 founder referral preview", () => {
  it.each([7, 0])("shows benefit and eligibility without printing capacity (%s)", async remaining => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ok:true, offer:{
      partnerName:"Partner", remaining, version:1,
      terms:{discountKind:"percent",discountBps:1000,discountMinor:null,currency:"USD"},
    }}), {status:200,headers:{"Content-Type":"application/json"}})));
    render(<QueryClientProvider client={new QueryClient()}><ReferralCodeInput value="WINDOW10" onChange={() => {}} /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", {name:"Check code"}));
    const preview = await screen.findByTestId("referral-offer-preview");
    expect(preview.textContent).toContain("10%");
    expect(preview.textContent).not.toMatch(/registrations remaining|allowance|exhausted|capacity/);
    expect(preview.textContent).toContain("Eligibility lasts one year");
    if (!remaining) expect(preview.textContent).toContain("This code's benefit is not available right now. You can register without it.");
  });
});
