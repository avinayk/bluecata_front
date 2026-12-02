import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReleaseSwitches from "../../pages/admin/ReleaseSwitches";
import { RoleProvider } from "@/lib/role";

const calls = vi.hoisted(() => ({ post: vi.fn(), warning: "" }));
const rows = [
  { key: "ui.close.serverReadiness", group: "v26.78.0", label: "Show the server's close-readiness check", value: true, kind: "boolean" },
  { key: "captable.ledgerProof", group: "v26.78.0", label: "Show cap-table ledger proof", value: true, kind: "boolean" },
  { key: "entitlement.roundRegistration", group: "v26.78.0", label: "Require a subscription to register a round", value: true, kind: "boolean" },
  { key: "rounds.conversion", group: "v26.78.1/v26.79.0", label: "Convert earlier investments when a round closes", value: true, kind: "boolean" },
  { key: "captable.commit.attestation", group: "v26.78.1/v26.79.0", label: "Ask the founder to confirm funds received", value: "off", kind: "enum" },
  { key: "invitations.expiry.defaultDays", group: "v26.78.1/v26.79.0", label: "Days before a new invitation expires", value: 14, kind: "integer" },
].map(row => ({ ...row, description: "Operational release setting.", codeDefault: row.value, allowed: { values: ["off", "warn", "enforce"], min: 7, max: 180 } }));
vi.mock("@/lib/queryClient", () => ({
  queryClient: { invalidateQueries: vi.fn(async () => {}) },
  apiRequest: vi.fn(async (method: string, _url: string, body?: any) => {
    if (method === "POST") { calls.post(body); return { json: async () => ({ ok: true, auditWarning: calls.warning || undefined }) }; }
    return { json: async () => ({ switches: rows }) };
  }),
}));
beforeEach(() => { calls.post.mockReset(); calls.warning = ""; });
afterEach(cleanup);
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { ...render(<QueryClientProvider client={client}><RoleProvider><ReleaseSwitches /></RoleProvider></QueryClientProvider>), client };
}

describe("six release switches mounted UI", () => {
  it("renders the canonical vehicle card and any API group in server order while retaining both existing groups", async () => {
    const { client } = mount();
    await screen.findByText("Show cap-table ledger proof");
    const canonical = {
      ...rows[0], key: "membership.canonical_vehicle_gate", group: "v26.81.0",
      label: "Stored canonical vehicle title", description: "Stored canonical vehicle explanation.",
      impactView: { href: "/admin/fees?tab=capavate-pricing#vehicle-membership-impact", label: "Stored impact link" },
    };
    /* MSPV W1-01 (LD-W1-20): the managed tier switch arrives in its own group first. */
    const managed = {
      ...rows[0], key: "managed_tier.enabled", group: "v26.82.0", value: false, codeDefault: false,
      label: "Stored managed tier title", description: "Stored managed tier explanation.",
    };
    await act(async () => {
      client.setQueryData(["/api/admin/release-switches"], { switches: [
        managed, canonical, ...rows, { ...rows[0], key: "future.fixture", group: "A future API group" },
      ] });
    });
    await screen.findByTestId("release-switch-membership.canonical_vehicle_gate");
    expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent))
      .toEqual(["v26.82.0", "v26.81.0", "v26.78.0", "v26.78.1/v26.79.0", "A future API group"]);
    const managedCard = screen.getByTestId("release-switch-managed_tier.enabled");
    expect(within(managedCard).getByText("Stored managed tier title")).toBeTruthy();
    const card = screen.getByTestId("release-switch-membership.canonical_vehicle_gate");
    expect(within(card).getByText("Stored canonical vehicle title")).toBeTruthy();
    expect(within(card).getByText("Stored canonical vehicle explanation.")).toBeTruthy();
    expect(within(card).getByRole("link", { name: "Stored impact link" }).getAttribute("href"))
      .toBe("/admin/fees?tab=capavate-pricing#vehicle-membership-impact");
    for (const group of ["v26.78.0", "v26.78.1/v26.79.0"]) {
      expect(within(screen.getByRole("region", { name: group })).getAllByRole("button", { name: "Save change" })).toHaveLength(3);
    }
    expect(screen.getByTestId("release-switch-future.fixture")).toBeTruthy();
  });
  it("background server values resynchronise boolean and numeric drafts without losing an audit warning", async () => {
    calls.warning = "The setting changed, but the audit log could not be written.";
    const { client } = mount();
    await screen.findByText("Show cap-table ledger proof");
    const card = screen.getByTestId("release-switch-captable.ledgerProof");
    fireEvent.change(within(card).getByRole("combobox"), { target: { value: "false" } });
    fireEvent.change(within(card).getByLabelText("Reason for the change (required)"), { target: { value: "Temporary proof review" } });
    fireEvent.click(within(card).getByRole("button", { name: "Save change" }));
    expect((await within(card).findByRole("status")).textContent).toContain(calls.warning);
    await act(async () => { client.setQueryData(["/api/admin/release-switches"], { switches: rows.map(s => s.key === "captable.ledgerProof" ? { ...s, value: false } : s) }); });
    await waitFor(() => expect((within(card).getByRole("combobox") as HTMLSelectElement).value).toBe("false"));
    await act(async () => { client.setQueryData(["/api/admin/release-switches"], { switches: rows.map(s => s.key === "invitations.expiry.defaultDays" ? { ...s, value: 30 } : s) }); });
    await waitFor(() => expect((within(card).getByRole("combobox") as HTMLSelectElement).value).toBe("true"));
    const expiry = screen.getByTestId("release-switch-invitations.expiry.defaultDays");
    expect((within(expiry).getByRole("spinbutton") as HTMLInputElement).value).toBe("30");
    expect(within(card).getByRole("status").textContent).toContain(calls.warning);
  });
  it("shows both release groups with three switches each", async () => {
    mount();
    await screen.findByText("Show cap-table ledger proof");
    for (const group of ["v26.78.0", "v26.78.1/v26.79.0"]) {
      expect(within(screen.getByRole("region", { name: group })).getAllByRole("button", { name: "Save change" })).toHaveLength(3);
    }
  });
  for (const warning of ["", "The setting changed, but the audit log could not be written. Record this change outside the system and contact support."]) {
    it(warning ? "surfaces saved-but-audit-failed without claiming clean success" : "shows clean success only when the server records no warning", async () => {
      calls.warning = warning;
      mount();
      await screen.findByText("Show cap-table ledger proof");
      const card = screen.getByTestId("release-switch-captable.ledgerProof");
      fireEvent.change(within(card).getByRole("combobox"), { target: { value: "false" } });
      fireEvent.change(within(card).getByLabelText("Reason for the change (required)"), { target: { value: "Review ledger proof display" } });
      fireEvent.click(within(card).getByRole("button", { name: "Save change" }));
      await waitFor(() => expect(calls.post).toHaveBeenCalledWith({ value: false, reason: "Review ledger proof display" }));
      if (warning) {
        expect((await within(card).findByRole("status")).textContent).toContain(warning);
        expect(screen.queryByText("Saved. The change is in the settings history.")).toBeNull();
      } else expect((await within(card).findByRole("status")).textContent).toContain("Saved. The change is in the settings history.");
    });
  }
});
