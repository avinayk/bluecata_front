import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  payload: {} as Record<string, unknown>,
  writes: [] as Array<{ method: string; url: string; body: unknown }>,
}));
vi.mock("../queryClient", async importOriginal => {
  const actual = await importOriginal<typeof import("../queryClient")>();
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "PATCH") {
        state.writes.push({ method, url, body });
        throw new actual.ApiError(402, "Something went wrong. Please try again.", "SPV_COMPANY_MEMBERSHIP_REQUIRED", state.payload);
      }
      expect(method).toBe("GET");
      if (url.startsWith("/api/guidance?")) return { json: async () => ({ ok: true, records: {}, missing: ["deployment.commit.retry"] }) };
      expect(url).toContain("/share-derivation?");
      return { json: async () => ({ derivation: {
        wholeShares: null, residualMinor: null, exact: false, refusal: null, copy: "Stored derivation fixture.", currency: "USD",
      } }) };
    },
  };
});

import { SpvDeploymentLifecyclePanel, opsErrorMessage } from "@/components/partner/SpvOperationsPanels";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { GUIDANCE_UNAVAILABLE_TEXT } from "../guidance";
import { RoleProvider } from "../role";

const storedMembership = [
  "Stored membership guidance for this company: its paid period ended on 2026-01-01.",
  "New deployment steps need current membership or a comped grant.",
  "Money already wired can still be committed through the normal checks.",
  "Ask the company administrator to review its membership before trying this advance again.",
].join(" ");
let client: QueryClient | undefined;
beforeEach(() => {
  state.payload = { error: "SPV_COMPANY_MEMBERSHIP_REQUIRED", guidanceKey: "membership.lapsed.what", message: storedMembership };
  state.writes = [];
});
afterEach(() => {
  const hook = renderHook(() => useToast());
  act(() => hook.result.current.dismiss());
  hook.unmount();
  cleanup();
  client?.clear();
});

function mount() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const changed = vi.fn();
  render(<QueryClientProvider client={client}><RoleProvider><TooltipProvider>
    <SpvDeploymentLifecyclePanel spvId="spv_fixture" deployments={[{
      id: "dep_fixture", companyId: "co_fixture", amountMinor: 10000, status: "created",
    }]} currency="USD" canWrite onChanged={changed} />
    <Toaster />
  </TooltipProvider></RoleProvider></QueryClientProvider>);
  return changed;
}

describe("W0-17 lifecycle membership refusal", () => {
  it("renders the full stored 402 payload message when advancing, even after the transport message was replaced", async () => {
    expect(storedMembership.length).toBeGreaterThanOrEqual(240);
    const changed = mount();
    fireEvent.click(screen.getByTestId("spv-deployment-confirm-dep_fixture"));
    expect(await screen.findByText(storedMembership)).toBeTruthy();
    expect(screen.queryByText("Something went wrong. Please try again.")).toBeNull();
    expect(screen.queryByText("Deployment advanced")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(state.writes).toEqual([{
      method: "PATCH", url: "/api/partner/me/spv/spv_fixture/deployments/dep_fixture", body: { to: "founder_confirmed" },
    }]);
  });

  it("renders the unavailable literal rather than a generic transport message when the membership body is missing", async () => {
    state.payload = { error: "SPV_COMPANY_MEMBERSHIP_REQUIRED", guidanceKey: "membership.lapsed.what" };
    const changed = mount();
    fireEvent.click(screen.getByTestId("spv-deployment-confirm-dep_fixture"));
    expect(await screen.findByText(GUIDANCE_UNAVAILABLE_TEXT)).toBeTruthy();
    expect(screen.queryByText("Something went wrong. Please try again.")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it("retains unrelated error handling and rejects an empty or code-only membership body", () => {
    expect(opsErrorMessage({ code: "INVALID_SHARES", payload: { message: storedMembership } })).toBe("Enter a whole number of shares.");
    expect(opsErrorMessage({ code: "UNLISTED_FAILURE", message: "Existing server sentence.", payload: { message: storedMembership } })).toBe("Existing server sentence.");
    for (const message of ["", "   ", "SPV_COMPANY_MEMBERSHIP_REQUIRED"]) {
      expect(opsErrorMessage({ code: "SPV_COMPANY_MEMBERSHIP_REQUIRED", payload: { message } })).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    }
  });
});
