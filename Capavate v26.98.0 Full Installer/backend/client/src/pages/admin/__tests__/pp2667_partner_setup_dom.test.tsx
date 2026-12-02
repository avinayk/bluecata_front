import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PartnerApprovalSetup } from "@/components/admin/PartnerApprovalSetup";
import AdminConsortiumApplicationsPage from "@/pages/admin/ConsortiumApplicationsPage";
import type React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
let calls: string[];
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.push(String(url));
    if (!String(url).includes("?")) return response({
      options: [
        { slug: "catalyst", label: "Catalyst", state: "active", price: { amountMinor: 84000, currency: "USD", cadence: "annual" }, freeAttested: false },
        { slug: "founding_member", label: "Founding Member", state: "active", price: null, freeAttested: false },
      ],
      excludedTiers: [],
      currencies: [{ code: "USD", minorUnitExponent: 2 }, { code: "JPY", minorUnitExponent: 0 }],
    });
    return response({ ok: true, charge: { amountMinor: 0, currency: "USD", source: "partner_override" }, outcome: "exempt" });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
/* PP2669 · B10 — PartnerApprovalSetup reads the DB-driven price display policy through
   react-query (`usePriceDisplayPolicy`), so it needs a QueryClientProvider like the app. */
function renderSetup(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
async function enable(onChange = vi.fn()) {
  renderSetup(<PartnerApprovalSetup applicationId="app-1" onChange={onChange} />);
  fireEvent.click(screen.getByRole("checkbox"));
  await screen.findByRole("option", { name: /Founding Member — active/ });
  fireEvent.change(screen.getByLabelText("Membership tier"), { target: { value: "founding_member" } });
  fireEvent.change(screen.getByLabelText("Annual arrangement"), { target: { value: "free_exemption" } });
  fireEvent.change(screen.getByLabelText("Annual price currency"), { target: { value: "USD" } });
  fireEvent.change(screen.getByLabelText("Membership setup reason (required)"), { target: { value: "Founding arrangement" } });
  return onChange;
}
describe("approval membership controls", () => {
  it("shows canonical API organisation names in the queue and review while retaining the older alias", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => response(String(url).includes("/consortium/applications") ? {
      rows: [
        { id: "canonical", organizationName: "Synthetic Canonical Organisation", contactName: "Signer", contactEmail: "signer@example.invalid", partnerType: "vc", status: "submitted", createdAt: "2026-10-16T00:00:00Z" },
        { id: "legacy", orgName: "Synthetic Older Alias", contactName: "Other", contactEmail: "other@example.invalid", partnerType: "vc", status: "submitted", createdAt: "2026-10-16T00:00:00Z" },
      ], total: 2,
    } : { rows: [], total: 0 })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><RoleProvider><TooltipProvider>
      <AdminConsortiumApplicationsPage />
    </TooltipProvider></RoleProvider></QueryClientProvider>);
    await screen.findByText("Synthetic Canonical Organisation");
    expect(screen.getByText("Synthetic Older Alias")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-review-canonical"));
    expect(screen.getAllByText("Synthetic Canonical Organisation")).toHaveLength(2);
    client.clear();
  });
  it("leaves legacy behavior untouched until explicitly enabled", () => {
    const change = vi.fn(); renderSetup(<PartnerApprovalSetup applicationId="app-1" onChange={change} />);
    // PP2669 · B10: the only read before enabling is the DB-driven price display policy.
    expect(calls.filter((u) => u !== "/api/price-display-policy")).toEqual([]);
    expect(change).toHaveBeenLastCalledWith({ enabled: false, setup: null });
  });
  it("requires server preview and emits explicit founding/free setup without making a write", async () => {
    const change = await enable();
    expect(change).toHaveBeenLastCalledWith({ enabled: true, setup: null });
    fireEvent.click(screen.getByRole("button", { name: "Preview annual charge" }));
    await screen.findByText("Explicit free exemption: no annual invoice will be raised.");
    await waitFor(() => expect(change).toHaveBeenLastCalledWith({ enabled: true, setup: {
      tier: "founding_member", mode: "free_exemption", currency: "USD", amountMinor: 0, reason: "Founding arrangement",
      expectedCharge: { amountMinor: 0, currency: "USD", source: "partner_override" },
    } }));
    expect(calls.filter((u) => u !== "/api/price-display-policy")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Annual price currency"), { target: { value: "JPY" } });
    expect(screen.queryByRole("status")).toBeNull();
    expect(change).toHaveBeenLastCalledWith({ enabled: true, setup: null });
  });
  it("custom price does not truncate fractional or unsafe minor units", async () => {
    await enable();
    fireEvent.change(screen.getByLabelText("Annual arrangement"), { target: { value: "custom_annual" } });
    const input = screen.getByLabelText(/Annual amount/);
    for (const value of ["", "1.5", "1oops", "0", "-1", "9007199254740992"]) {
      fireEvent.change(input, { target: { value } });
      expect((screen.getByRole("button", { name: "Preview annual charge" }) as HTMLButtonElement).disabled).toBe(true);
    }
    fireEvent.change(input, { target: { value: "12000" } });
    expect((screen.getByRole("button", { name: "Preview annual charge" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("shows a refused preview and cannot emit an approvable setup", async () => {
    const change = await enable();
    vi.stubGlobal("fetch", vi.fn(async () => response({ message: "No positive annual tier price is available." }, 409)));
    fireEvent.click(screen.getByRole("button", { name: "Preview annual charge" }));
    await screen.findByRole("alert");
    expect(change).toHaveBeenLastCalledWith({ enabled: true, setup: null });
  });
  it("PP2669 A2 renders database labels, lifecycle, sold prices and attested free without the static five", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({
      options: [
        { slug: "sixth_tier", label: "Sixth partner tier", state: "active", price: { amountMinor: 98765, currency: "USD", cadence: "annual" }, freeAttested: false },
        { slug: "unpriced_tier", label: "Unpriced tier", state: "active", price: null, freeAttested: false },
        { slug: "free_tier", label: "Attested free tier", state: "active", price: { amountMinor: 0, currency: "JPY", cadence: "annual" }, freeAttested: true },
        { slug: "frozen_tier", label: "Frozen tier", state: "frozen", price: { amountMinor: 9000, currency: "USD", cadence: "annual" }, freeAttested: false },
      ],
      excludedTiers: [
        { slug: "archived_tier", label: "Archived tier", state: "archived" },
        { slug: "frozen_tier", label: "Frozen tier", state: "frozen" },
      ],
      currencies: [{ code: "USD", minorUnitExponent: 2 }, { code: "JPY", minorUnitExponent: 0 }],
    })));
    const change = vi.fn();
    renderSetup(<PartnerApprovalSetup applicationId="app-1" onChange={change} />);
    fireEvent.click(screen.getByRole("checkbox"));
    await screen.findByRole("option", { name: "Sixth partner tier — active — USD 987.65 / annual" });
    expect(screen.getByRole("option", { name: /Unpriced tier — active — Price not attested/ })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Attested free tier — active — JPY 0 / annual (attested free)" })).toBeTruthy();
    const frozen = screen.getByRole("option", { name: /Frozen tier — frozen/ }) as HTMLOptionElement;
    expect(frozen.disabled).toBe(true);
    expect(screen.queryByRole("option", { name: /Archived tier/ })).toBeNull();
    expect(screen.queryByRole("option", { name: /Catalyst/ })).toBeNull();
    expect(screen.getByText(/Archived tier \(archived\)/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Membership tier"), { target: { value: "frozen_tier" } });
    expect((screen.getByRole("button", { name: "Preview annual charge" }) as HTMLButtonElement).disabled).toBe(true);
    expect(change).toHaveBeenLastCalledWith({ enabled: true, setup: null });
  });
  it("PP2669 A2 refuses an old tiers-only response rather than falling back to static choices", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ tiers: ["catalyst"], currencies: [] })));
    renderSetup(<PartnerApprovalSetup applicationId="app-1" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Membership options are incomplete. Refresh before approving.");
    expect(screen.getAllByRole("option").map(o => o.textContent)).not.toContain("catalyst");
    expect((screen.getByRole("button", { name: "Preview annual charge" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
