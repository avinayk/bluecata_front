/**
 * Release 26.94.0, row C5: the toast after a rejection.
 *   - the server left the membership alone and names no request kind: "Application rejected" / "The membership is unchanged.";
 *   - the server names a request kind (a member's syndicate request): the existing wording is kept;
 *   - a plain rejection keeps the title alone.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

let rejectAnswer: unknown = { ok: true };
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_method: string, url: string) => {
      const path = url.split("?")[0];
      let body: unknown = {};
      if (path === "/api/admin/collective/applications") body = { items: [ROW], count: 1 };
      else if (path.endsWith("/reject")) body = rejectAnswer;
      return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
    },
  };
});

import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CollectiveApplications from "../CollectiveApplications";

const ROW = {
  id: "app_inv_1", path: "investor_membership", userId: "u_inv1", status: "submitted", submittedAt: "2026-11-10T12:00:00Z",
  applicantDisplayName: "Priya Investor", applicantEmail: "priya@example.test", memberCategory: "individual", memberCategoryLabel: "Individual investor",
  documents: [], accreditation: null, applicationFee: null, approval: null, membershipPayment: null,
};

async function rejectOnce() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><CollectiveApplications /></TooltipProvider></RoleProvider></QueryClientProvider>);
  fireEvent.click(await screen.findByTestId("row-app_inv_1"));
  fireEvent.click(await screen.findByTestId("button-reject"));
  await waitFor(() => expect(toastSpy).toHaveBeenCalled());
  return toastSpy.mock.calls[0][0] as { title: string; description?: string };
}

beforeEach(() => { toastSpy.mockReset(); rejectAnswer = { ok: true }; });
afterEach(() => cleanup());

describe("reject toast", () => {
  it("membership left alone, no request kind: says the application is rejected and the membership is unchanged", async () => {
    rejectAnswer = { ok: true, membershipUnchanged: true };
    const t = await rejectOnce();
    expect(t.title).toBe("Application rejected");
    expect(t.description).toBe("The membership is unchanged.");
  });

  it("a member's request kind keeps the existing wording", async () => {
    rejectAnswer = { ok: true, membershipUnchanged: true, requestKind: "syndicate" };
    const t = await rejectOnce();
    expect(t.title).toBe("Request declined");
    expect(t.description).toBe("The member's syndicate request was not accepted. Their Collective membership is unchanged.");
  });

  it("a plain rejection keeps the title alone", async () => {
    const t = await rejectOnce();
    expect(t.title).toBe("Application rejected");
    expect(t.description).toBeUndefined();
  });
});
