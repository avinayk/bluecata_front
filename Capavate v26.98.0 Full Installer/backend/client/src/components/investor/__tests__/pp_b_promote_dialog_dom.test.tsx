// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PromoteToCollectiveDialog } from "../PromoteToCollectiveDialog";
import { apiRequest } from "@/lib/queryClient";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/lib/queryClient", async (load) => ({ ...(await load<typeof import("@/lib/queryClient")>()), apiRequest: vi.fn() }));
const copy = "Your nomination is recorded at no charge. The company's founder is notified when a founder account exists. To present, the founder applies and pays the presentation fees.";
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><PromoteToCollectiveDialog companyId="co_dialog" companyName="Example Co"
    open onOpenChange={() => {}} /></QueryClientProvider>);
}
// R-C-9: promotion status can be null, but submission needs a separate explicit negative conflict verdict.
beforeEach(() => { vi.clearAllMocks(); vi.mocked(apiRequest).mockImplementation(async (method,url) =>
  new Response(JSON.stringify(url.endsWith("/promotion-eligibility") ? {ownPartnerConflict:false} : method === "GET" ? null : { ok: true }), { status: method === "GET" ? 200 : 201 })); });
afterEach(cleanup);
describe("investor nomination dialog", () => {
  it("requires confirmation, posts it, and uses the truthful explanation in the success toast", async () => {
    mount();
    expect(screen.getByText(copy)).toBeTruthy();
    const submit = screen.getByTestId("button-promote-submit") as HTMLButtonElement;
    fireEvent.change(screen.getByTestId("input-promote-rationale"), { target: { value: "A strong business with audited financials." } });
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);
    expect(vi.mocked(apiRequest).mock.calls.some(c => c[0] === "POST")).toBe(false);
    fireEvent.click(screen.getByTestId("checkbox-promote-confirm")); await waitFor(()=>expect(submit.disabled).toBe(false)); fireEvent.click(submit);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: copy })));
    expect(apiRequest).toHaveBeenCalledWith("POST", "/api/investor/collective/promote", { companyId: "co_dialog", rationale: "A strong business with audited financials.", confirmed: true });
  });
  it("prevents another nomination of a company already nominated by this investor", async () => {
    vi.mocked(apiRequest).mockImplementation(async (_method, url) => new Response(JSON.stringify(
      url.startsWith("/api/guidance?") ? { ok: true, records: {} } : { submittedAt: "2026-01-01" })));
    mount();
    const submit = await screen.findByRole("button", { name: "Already nominated" }) as HTMLButtonElement;
    fireEvent.change(screen.getByTestId("input-promote-rationale"), { target: { value: "A strong business with audited financials." } });
    fireEvent.click(screen.getByTestId("checkbox-promote-confirm")); fireEvent.click(submit);
    expect(submit.disabled).toBe(true);
    expect(vi.mocked(apiRequest).mock.calls.some(c => c[0] === "POST")).toBe(false);
  });
  it("reads investor guidance and uses its approved wording in both the explanation and success toast", async () => {
    const approved = "Your nomination was recorded. It does not charge the company.";
    vi.mocked(apiRequest).mockImplementation(async (method, url) => new Response(JSON.stringify(
      url.startsWith("/api/guidance?") && new URL(url, "https://test.invalid").searchParams.get("audience") === "investor"
        ? { ok: true, records: { "collective.presentation.nomination.recorded": { title: "Nomination recorded", body: approved } } }
        : url.endsWith("/promotion-eligibility") ? {ownPartnerConflict:false} : method === "POST" ? { ok: true } : null)));
    mount();
    expect(await screen.findByText(approved)).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-promote-rationale"), { target: { value: "The company has a strong record." } });
    fireEvent.click(screen.getByTestId("checkbox-promote-confirm"));
    const submit=screen.getByTestId("button-promote-submit") as HTMLButtonElement;
    await waitFor(()=>expect(submit.disabled).toBe(false)); fireEvent.click(submit);
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Nomination recorded", description: approved }));
  });
});
