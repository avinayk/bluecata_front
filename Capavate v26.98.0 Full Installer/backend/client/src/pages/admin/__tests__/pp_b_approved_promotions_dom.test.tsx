// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import ConsortiumApplicationsPage from "../ConsortiumApplicationsPage";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("a moderator approves a row, reloads, and sees its state in the read-only approved view", async () => {
  let approved = false;
  const pending = { id: "p_review", partnerId: "partner_123", companyId: "co_123", chapterId: "chap_123",
    partnerName: "Harbour Capital", companyName: "Northstar Labs", chapterName: "Toronto",
    promotionType: "collective_deal_room", moderationStatus: "pending", promotedAt: "2026-01-01" };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.includes("/p_review/approve") ? (approved = true, { noticeOutcome: "sent" })
      : url.includes("moderation=approved") ? { allChapters: true, rows: approved ? [
          { ...pending, presentationState: "awaiting_company" },
          { ...pending, id: "p_fee", companyId: "co_missing", companyName: null, presentationState: "in_progress:payment_pending" },
          { ...pending, id: "p_admin_fee", presentationState: "in_progress:accepted" },
        ] : [] }
      : url.includes("promotions/queue") ? { rows: approved ? [] : [pending] }
      : url.includes("/api/guidance") ? { ok: true, records: {}, missing: [] }
      : { rows: [], requests: [], pending: [], approved: [] };
    return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <RoleProvider><TooltipProvider><ConsortiumApplicationsPage /></TooltipProvider></RoleProvider></QueryClientProvider>);
  fireEvent.click(await screen.findByTestId("button-promotion-approve-p_review"));
  expect(await screen.findByText("Approved. The company's owner was told to apply and pay the application fee.")).toBeTruthy();
  fireEvent.click(screen.getByTestId("button-reload"));
  fireEvent.click(screen.getByRole("button", { name: "Approved promotions" }));
  const row = await screen.findByTestId("approved-promotion-p_review");
  expect(row.textContent).toContain("Approved by the chapter. The founder must apply and pay the application fee;");
  for (const [visibleName, identifier] of [["Harbour Capital", "partner_123"], ["Northstar Labs", "co_123"], ["Toronto", "chap_123"]]) {
    const cell = within(row).getByText(visibleName).closest("td")!;
    expect(cell.querySelector("code.font-mono")?.textContent).toBe(identifier);
  }
  const feeRow = screen.getByTestId("approved-promotion-p_fee");
  expect(within(feeRow).getByText("Company name unavailable")).toBeTruthy();
  expect(within(feeRow).getByText("Awaiting application fee")).toBeTruthy();
  expect(feeRow.textContent).toContain("The company's application is awaiting the application fee.");
  expect(feeRow.textContent).not.toContain("payment_pending");
  expect(within(screen.getByTestId("approved-promotion-p_admin_fee")).getByText("Approved, awaiting administrative fee")).toBeTruthy();
  expect(within(row).queryAllByRole("button")).toHaveLength(0);
});
