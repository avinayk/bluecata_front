/**
 * MSPV Wave 1 · G1 · W1-19 · DOM: the founder acceptance card shows the
 * current facts with guidance labels, keeps confirm disabled until the founder
 * notice is accepted and a name typed, posts the typed name with the notice
 * version, and once confirmed shows who, when, the reference and the PDF link.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { queryClient } from "@/lib/queryClient";
import { FounderVehicleAcceptanceCard, type VehicleDeploymentView } from "../FounderVehicleAcceptanceCard";

const LABELS: Record<string, { title: string | null; body: string }> = {
  "founder.vehicle_deployment.what": { title: "Investment from a managed vehicle", body: "A managed vehicle wants to invest." },
  "founder.vehicle_deployment.accept.effect": { title: "What confirming does", body: "Type your full name and confirm." },
  "founder.vehicle_deployment.accepted": { title: "Confirmed", body: "You confirmed this investment on {acceptedAt}." },
  "founder.vehicle_deployment.typed_name": { title: "Your full name", body: "Type your name as you would sign it." },
  "founder.vehicle_deployment.accept.action": { title: "Confirm", body: "Confirm these facts." },
  "founder.vehicle_deployment.download": { title: "Download summary", body: "x" },
  "founder.vehicle_deployment.notice_first": { title: "Read the founder notice first", body: "Read and accept the founder notice above before you confirm." },
  "founder.vehicle_deployment.fact.vehicle": { title: "Vehicle", body: "x" },
  "founder.vehicle_deployment.fact.administrator": { title: "Administrator of record", body: "x" },
  "founder.vehicle_deployment.fact.amount": { title: "Amount", body: "x" },
  "founder.vehicle_deployment.fact.round": { title: "Round", body: "x" },
  "founder.vehicle_deployment.fact.instrument": { title: "Instrument", body: "x" },
  "founder.vehicle_deployment.fact.vote_policy": { title: "How the vehicle votes", body: "x" },
  "founder.vehicle_deployment.fact.accepted_by": { title: "Confirmed by", body: "x" },
  "founder.vehicle_deployment.fact.accepted_at": { title: "Confirmed on", body: "x" },
  "founder.vehicle_deployment.fact.hash": { title: "Reference code", body: "x" },
  "founder.vehicle_deployment.administrator.sponsor_partner": { title: "The partner firm", body: "x" },
  "wizard.portfolio_vote.option.proxy_lead_investor.label": { title: null, body: "Proxy to the lead investor" },
};

function json(body: unknown) { return { ok: true, status: 200, json: async () => body } as unknown as Response; }

const dep = (over: Partial<VehicleDeploymentView> = {}): VehicleDeploymentView => ({
  deploymentId: "dep_1", spvId: "spv_1", status: "founder_confirmed",
  facts: { vehicleLegalName: "Acme Fund I LP", administratorOfRecord: "sponsor_partner", amountMinor: 50_000_000, currency: "USD", instrument: "preferred", roundId: "r_1", portfolioVotePolicy: "proxy_lead_investor", disclosureVersionId: null },
  acceptanceSha256: "abcdef0123456789abcdef", acceptance: null, ...over,
});

function mount(deployments: VehicleDeploymentView[], writes: Array<{ url: string; body: unknown }> = [], noticeAccepted = false) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.startsWith("/api/guidance")) {
      const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) if (LABELS[k]) records[k] = { ...LABELS[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json({ ok: true, records, missing: keys.filter((k) => !LABELS[k]) });
    }
    if (url.startsWith("/api/disclosures/")) {
      if (method === "GET") return json({ disclosure: { id: "dv_founder_1", disclosureKey: "managed_vehicle.founder_notice", version: "1", language: "en", jurisdictionCode: null, body: "Founder notice text.", consentDocumentId: "cd_1" }, accepted: noticeAccepted });
      return json({ ok: true });
    }
    if (url.includes("/vehicle-deployments") && method === "GET") return json({ ok: true, deployments, disclosureVersionId: "dv_founder_1" });
    if (url.includes("/accept") && method === "POST") { writes.push({ url, body }); return json({ ok: true }); }
    return json({});
  });
  return render(<QueryClientProvider client={queryClient as unknown as QueryClient}><FounderVehicleAcceptanceCard companyId="co_1" roundId="r_1" roundName="Seed" /></QueryClientProvider>);
}

afterEach(() => { cleanup(); (queryClient as unknown as QueryClient).clear(); apiRequestMock.mockReset(); });

describe("W1-19 founder acceptance card", () => {
  it("shows the facts with guidance labels and confirms with the typed name and notice version", async () => {
    const writes: Array<{ url: string; body: unknown }> = [];
    mount([dep()], writes, true);
    expect((await screen.findByTestId("vehicle-fact-vehicle-dep_1")).textContent).toBe("Acme Fund I LP");
    expect(screen.getByTestId("vehicle-fact-administrator-dep_1").textContent).toBe("The partner firm");
    expect(screen.getByTestId("vehicle-fact-round-dep_1").textContent).toBe("Seed");
    expect(screen.getByTestId("vehicle-fact-vote_policy-dep_1").textContent).toBe("Proxy to the lead investor");
    expect(screen.getByTestId("vehicle-fact-amount-dep_1").textContent).toContain("500,000");
    const confirm = screen.getByTestId("button-confirm-vehicle-dep_1") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-typed-name-dep_1"), { target: { value: "Maya Chen" } });
    await waitFor(() => expect((screen.getByTestId("button-confirm-vehicle-dep_1") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-confirm-vehicle-dep_1"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].url).toBe("/api/founder/me/vehicle-deployments/dep_1/accept");
    expect(writes[0].body).toEqual({ typedName: "Maya Chen", disclosureVersionId: "dv_founder_1" });
  });

  it("keeps confirm disabled while the founder notice is not accepted", async () => {
    mount([dep()], [], false);
    fireEvent.change(await screen.findByTestId("input-typed-name-dep_1"), { target: { value: "Maya Chen" } });
    expect((screen.getByTestId("button-confirm-vehicle-dep_1") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("vehicle-notice-first-dep_1").textContent).toContain("Read and accept the founder notice");
  });

  it("shows the confirmation, reference and PDF link once accepted", async () => {
    mount([dep({ acceptance: { id: "fa_1", acceptedAt: "2026-11-05T12:00:00.000Z", acceptedByUserId: "u_f", typedName: "Maya Chen", delegated: false } })]);
    expect((await screen.findByTestId("vehicle-fact-accepted_by-dep_1")).textContent).toBe("Maya Chen");
    expect(screen.getByTestId("vehicle-fact-hash-dep_1").textContent).toBe("abcdef0123456789");
    expect(screen.getByTestId("link-acceptance-pdf-dep_1").getAttribute("href")).toBe("/api/founder/me/vehicle-deployments/dep_1/acceptance.pdf");
    expect(screen.queryByTestId("button-confirm-vehicle-dep_1")).toBeNull();
  });

  it("renders nothing for another round or no deployments", async () => {
    mount([dep({ facts: { ...dep().facts!, roundId: "r_other" } })]);
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalled());
    expect(screen.queryByTestId("card-vehicle-acceptance")).toBeNull();
  });
});
