/**
 * MSPV Wave 1 · G1 · W1-01a · DOM: the wizard additions around the
 * Administration card, the classic create form's Administration fields and
 * body, and the managed badge and card on the vehicle page.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { queryClient } from "@/lib/queryClient";
import { AdministrationExtras, ManagedCreateSummary, withAdministrationPrefill } from "../spvWizard/AdministrationExtras";
import {
  ClassicAdministrationFields, classicAdministrationBody, CLASSIC_ADMINISTRATION_EMPTY, ManagedVehicleHeader, type ClassicAdministration,
} from "@/components/partner/ManagedAdministration";

const LABELS: Record<string, { title: string | null; body: string }> = {
  "managed.administrator.vs_parties": { title: null, body: "The administrator of record is not one of the parties you name later." },
  "wizard.administration.summary": { title: null, body: "Administration: {choice}." },
  "wizard.administration.option.unmanaged.label": { title: null, body: "Not managed" },
  "wizard.administration.option.sponsor_partner.label": { title: null, body: "Managed by my firm" },
  "wizard.administration.option.capavate_operations.label": { title: null, body: "Managed by Capavate operations" },
  "wizard.administration.option.named_partner.label": { title: null, body: "Managed by a named administrator" },
  "managed.membership.active": { title: null, body: "The company is an active Capavate member." },
  "managed.membership.unavailable": { title: null, body: "The membership could not be read." },
  "managed.card.title": { title: "Administration", body: "x" },
  "managed.card.administrator": { title: "Administrator of record", body: "x" },
  "managed.card.services_agreement": { title: "Services agreement", body: "x" },
  "managed.card.since": { title: "Managed since", body: "x" },
  "managed.badge": { title: "Managed", body: "This vehicle is managed." },
  "managed.administrator.available_soon": { title: "Available soon", body: "x" },
  "wizard.administration.help.what": { title: null, body: "Who runs the vehicle on the platform." },
  "wizard.services_agreement_ref.help.what": { title: null, body: "The reference of the signed agreement." },
};

function json(body: unknown, ok = true) { return { ok, status: ok ? 200 : 500, json: async () => body } as unknown as Response; }

function mock(routes: Record<string, () => Response | Promise<Response>> = {}) {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (url.startsWith("/api/guidance")) {
      const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) if (LABELS[k]) records[k] = { ...LABELS[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json({ ok: true, records, missing: keys.filter((k) => !LABELS[k]) });
    }
    if (url.startsWith("/api/disclosures/") && method === "GET") {
      return json({ disclosure: { id: "dv_partner_1", disclosureKey: "managed_vehicle.partner_responsibilities", version: "1", language: "en", jurisdictionCode: null, body: "Partner notice text.", consentDocumentId: "cd_1" }, accepted: true });
    }
    for (const [prefix, fn] of Object.entries(routes)) if (url.startsWith(prefix)) return fn();
    return json({});
  });
}

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={queryClient as unknown as QueryClient}>{ui}</QueryClientProvider>);

afterEach(() => { cleanup(); (queryClient as unknown as QueryClient).clear(); apiRequestMock.mockReset(); });

describe("W1-01a wizard additions", () => {
  it("pre-fills the operator for my firm only when the operator answer is empty", () => {
    expect(withAdministrationPrefill({ administration: "sponsor_partner" }, {})).toEqual({ administration: "sponsor_partner", operator: "partner" });
    expect(withAdministrationPrefill({ administration: "sponsor_partner" }, { operator: "third_party" })).toEqual({ administration: "sponsor_partner" });
    expect(withAdministrationPrefill({ administration: "capavate_operations" }, {})).toEqual({ administration: "capavate_operations" });
  });

  it("shows the separating sentence and the one-line summary from guidance", async () => {
    mock();
    wrap(<AdministrationExtras values={{ administration: "capavate_operations" }} />);
    const summary = await waitFor(() => screen.getByTestId("wizard-administration-summary"));
    expect(summary.textContent).toBe("Administration: Managed by Capavate operations.");
    expect(screen.getByTestId("wizard-administration-vs-parties").textContent).toBe(LABELS["managed.administrator.vs_parties"].body);
  });

  it("the create screen reads the membership sentence for a managed single-deal vehicle", async () => {
    mock({ "/api/partner/me/companies/co_1/membership-summary": () => json({ companyId: "co_1", state: "active", allowed: true, guidanceKey: "managed.membership.active" }) });
    wrap(<ManagedCreateSummary values={{ administration: "sponsor_partner", deal: "one", company: "co_1" }} />);
    const line = await waitFor(() => { const el = screen.getByTestId("wizard-create-membership"); expect(el.textContent).not.toBe(""); return el; });
    expect(line.textContent).toBe(LABELS["managed.membership.active"].body);
    expect(line.getAttribute("data-state")).toBe("active");
    expect(screen.queryByTestId("wizard-administration-vs-parties")).toBeNull();
  });

  it("an unmanaged choice never asks for the membership", async () => {
    mock();
    wrap(<ManagedCreateSummary values={{ administration: "unmanaged", deal: "one", company: "co_1" }} />);
    await waitFor(() => screen.getByTestId("wizard-administration-summary"));
    expect(screen.queryByTestId("wizard-create-membership")).toBeNull();
    expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("membership-summary"))).toBe(false);
  });
});

describe("W1-01a classic create form", () => {
  it("sends nothing for an unmanaged choice and the administration block with the notice version for a managed one", () => {
    expect(classicAdministrationBody(CLASSIC_ADMINISTRATION_EMPTY)).toEqual({});
    expect(classicAdministrationBody({ administration: "capavate_operations", servicesAgreementRef: " SA-7 ", disclosureVersionId: "dv_1" })).toEqual({
      administration: { administratorOfRecord: "capavate_operations", servicesAgreementRef: "SA-7" }, disclosureVersionId: "dv_1",
    });
  });

  it("a managed choice shows the services agreement field and records the accepted notice version", async () => {
    mock();
    let last: ClassicAdministration = CLASSIC_ADMINISTRATION_EMPTY;
    function Host() {
      const [v, setV] = useState<ClassicAdministration>(CLASSIC_ADMINISTRATION_EMPTY);
      return <ClassicAdministrationFields value={v} onChange={(n) => { last = n; setV(n); }} />;
    }
    wrap(<Host />);
    const radio = await waitFor(() => screen.getByTestId("radio-classic-administration-capavate_operations"));
    /* MSPV W2-12 (G3's catalogue patch, applied by G1): a named administrator is now offered, so its choice is enabled. */
    expect((screen.getByTestId("radio-classic-administration-named_partner") as HTMLInputElement).disabled).toBe(false);
    expect(screen.queryByTestId("input-classic-services-agreement")).toBeNull();
    fireEvent.click(radio);
    await waitFor(() => screen.getByTestId("input-classic-services-agreement"));
    await waitFor(() => expect(last.disclosureVersionId).toBe("dv_partner_1"));
    expect(last.administration).toBe("capavate_operations");
  });
});

describe("W1-01a vehicle page header", () => {
  it("shows the badge and the card for a managed vehicle", async () => {
    mock({ "/api/partner/me/spv/spv_1/managed-tier/preview": () => json({ managed: { administratorOfRecord: "capavate_operations", servicesAgreementRef: "SA-7", managedTierEnabledAt: "2026-10-01T00:00:00.000Z", founderAcceptanceRequired: true } }) });
    wrap(<ManagedVehicleHeader spvId="spv_1" />);
    const badge = await waitFor(() => screen.getByTestId("spv-managed-badge-spv_1"));
    expect(badge.textContent).toBe("Managed");
    expect(screen.getByTestId("spv-managed-administrator-spv_1").textContent).toBe("Managed by Capavate operations");
    expect(screen.getByTestId("spv-managed-services_agreement-spv_1").textContent).toBe("SA-7");
    expect(screen.getByTestId("spv-managed-since-spv_1").textContent).not.toBe("");
    const accepted = await waitFor(() => screen.getByTestId("disclosure-accepted-managed_vehicle.partner_responsibilities"));
    expect(accepted.textContent).toMatch(/version 1/);
  });

  it("renders nothing for an unmanaged vehicle", async () => {
    mock({ "/api/partner/me/spv/spv_2/managed-tier/preview": () => json({ managed: null }) });
    const { container } = wrap(<ManagedVehicleHeader spvId="spv_2" />);
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("spv_2/managed-tier/preview"))).toBe(true));
    expect(container.textContent).toBe("");
  });
});
