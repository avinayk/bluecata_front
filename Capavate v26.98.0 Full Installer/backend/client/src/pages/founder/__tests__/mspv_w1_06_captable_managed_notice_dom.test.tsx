/**
 * MSPV Wave 1 · G1 · W1-06 · DOM: the founder cap-table vehicle badge carries
 * the active founder notice in its tooltip for a managed vehicle, read-only,
 * and asks for nothing extra for an unmanaged one.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: unknown[]) => apiRequestMock(...a) };
});

import { VehicleHolderBadge } from "@/pages/founder/CapTable";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as unknown as Response;
const NOTICE = "Stored founder notice for managed vehicles.";

function setup(disclosure: "ok" | "fail" = "ok") {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url.startsWith("/api/guidance")) {
      return json({ ok: true, records: { "captable.holder.vehicle": { title: "Vehicle", body: "Held through {sponsorName}.", why: "Sponsor not recorded.", example: null, ruleReference: null, glossaryKeys: null, version: 1 } }, missing: [] });
    }
    if (url.startsWith("/api/disclosures/managed_vehicle.founder_notice")) {
      if (disclosure === "fail") throw new Error("read failed");
      return json({ disclosure: { id: "dv_f", disclosureKey: "managed_vehicle.founder_notice", version: "1", language: "en", jurisdictionCode: null, body: NOTICE, consentDocumentId: "cd" }, accepted: false });
    }
    return json({});
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (ui: React.ReactElement) => render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("W1-06 founder cap-table managed notice", () => {
  it("a managed vehicle's badge tooltip carries the active founder notice with no accept control", async () => {
    setup()(<VehicleHolderBadge sponsorName="Northwind" managed />);
    const badge = await screen.findByTestId("vehicle-holder-badge");
    await waitFor(() => expect(badge.title).toContain(NOTICE));
    expect(badge.title.startsWith("Held through Northwind.")).toBe(true);
    expect(badge.getAttribute("data-managed")).toBe("true");
    expect(document.querySelector("button")).toBeNull();
    expect(apiRequestMock.mock.calls.some(([m]) => m === "POST")).toBe(false);
  });

  it("an unmanaged vehicle's badge is unchanged and never reads the notice", async () => {
    setup()(<VehicleHolderBadge sponsorName="Northwind" />);
    const badge = await screen.findByTestId("vehicle-holder-badge");
    expect(badge.title).toBe("Held through Northwind.");
    expect(badge.getAttribute("data-managed")).toBe("false");
    expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("/api/disclosures/"))).toBe(false);
  });

  it("when the notice cannot be read the tooltip says so instead of dropping it", async () => {
    setup("fail")(<VehicleHolderBadge sponsorName="Northwind" managed />);
    const badge = await screen.findByTestId("vehicle-holder-badge");
    await waitFor(() => expect(badge.title).toContain(GUIDANCE_UNAVAILABLE_TEXT));
  });
});
