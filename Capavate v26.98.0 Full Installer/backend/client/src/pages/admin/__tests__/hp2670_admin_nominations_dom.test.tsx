// @vitest-environment jsdom
/**
 * HP2670 · admin Nominations page. Mock transport (DOM/wire contract only).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import AdminNominations from "../AdminNominations";
import { NOMINATION_ADMIN_PATH, NOMINATION_STATUS_LABELS, type NominationAdminRow } from "@shared/companyNomination";

const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/queryClient", async () => {
  const real = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...real, apiRequest: (...args: unknown[]) => mock.request(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { isAuthed: true, userId: "u_admin" } }) }));
const json = (data: unknown) => ({ json: async () => data }) as Response;

const base: NominationAdminRow = {
  id: "nom_1", createdAt: "2026-10-23T12:00:00Z", updatedAt: "2026-10-23T12:05:00Z", nominatorName: "Jane Investor", nominatorEmail: "jane@example.com",
  companyName: "TechCo Ltd", founderEmail: "founder@techco.example", note: "Series A", status: "queued", confirmedAt: "2026-10-23T12:04:00Z",
  confirmHandoff: { mode: "smtp", result: "accepted", error: null }, handoff: { mode: "smtp", result: "failed", error: "relay refused" },
  sentAt: null, resendCount: 0, founderResendable: true, confirmResendable: false,
  sends: [{ id: "s1", kind: "confirm", claimedAt: "2026-10-23T12:00:00Z", finishedAt: "2026-10-23T12:00:01Z", mode: "smtp", result: "accepted", error: null, actor: "system" }, { id: "s2", kind: "founder", claimedAt: "2026-10-23T12:04:00Z", finishedAt: "2026-10-23T12:04:01Z", mode: "smtp", result: "failed", error: "relay refused", actor: "system" }],
  registeredCompanyId: null, registeredCompanyName: null, registeredAt: null, founderAccountSeenAt: "2026-10-23T13:00:00Z", candidateCompanyId: "co_9", candidateCompanyName: "Different Name Inc",
  cancelledAt: null, cancelReason: null, consentDeclaredAt: "2026-10-23T12:00:00Z",
};
const sentRow: NominationAdminRow = { ...base, id: "nom_2", status: "sent", handoff: { mode: "smtp", result: "accepted", error: null }, sentAt: "2026-10-23T12:04:01Z", founderResendable: false, founderAccountSeenAt: null, candidateCompanyId: null, candidateCompanyName: null };
const pendingRow: NominationAdminRow = { ...base, id: "nom_3", status: "pending_confirmation", confirmedAt: null, confirmHandoff: { mode: "smtp", result: "failed", error: "boom" }, handoff: { mode: null, result: "unknown", error: null }, founderResendable: false, confirmResendable: true, sends: [base.sends[0]!], founderAccountSeenAt: null, candidateCompanyId: null, candidateCompanyName: null };
const counts = { pending_confirmation: 1, sent: 1, queued: 1, duplicate: 0, suppressed: 0, registered: 0, cancelled: 0, expired: 0 };

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><RoleProvider><AdminNominations /></RoleProvider></QueryClientProvider>);
}

beforeEach(() => {
  mock.request.mockReset().mockImplementation((method: string, url: string) => {
    if (method === "GET" && url.startsWith(`${NOMINATION_ADMIN_PATH}?`)) return Promise.resolve(json({ ok: true, rows: [base, sentRow, pendingRow], nextCursor: null, counts }));
    if (method === "POST" && url.endsWith("/resend")) return Promise.resolve(json({ ok: true, row: { ...base, status: "sent", founderResendable: false }, handoff: { mode: "smtp", result: "accepted", error: null }, auditRecorded: true }));
    if (method === "POST" && url.endsWith("/cancel")) return Promise.resolve(json({ ok: true, row: { ...base, status: "cancelled", cancelReason: "Nominator withdrew" }, auditRecorded: true }));
    throw new Error(`${method} ${url}`);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("HP2670 · admin nominations", () => {
  it("lists rows with status labels, send history, the name-mismatch note, and shows resend buttons only where the server says so", async () => {
    mount();
    await screen.findByTestId("nominations-table");
    expect(screen.getByTestId("nomination-status-nom_1").textContent).toBe(NOMINATION_STATUS_LABELS.queued);
    expect(screen.getByTestId("nomination-status-nom_2").textContent).toBe(NOMINATION_STATUS_LABELS.sent);
    expect(screen.getByTestId("nomination-status-nom_3").textContent).toBe(NOMINATION_STATUS_LABELS.pending_confirmation);
    expect(screen.getByTestId("nomination-name-mismatch-nom_1").textContent).toContain("Different Name Inc");
    expect(screen.getByTestId("nomination-resend-nom_1")).toBeTruthy();
    expect(screen.queryByTestId("nomination-resend-nom_2")).toBeNull();
    expect(screen.queryByTestId("nomination-resend-confirm-nom_1")).toBeNull();
    expect(screen.getByTestId("nomination-resend-confirm-nom_3")).toBeTruthy();
    expect(screen.getByTestId("nomination-row-nom_2").textContent).toContain("one per address per 30 days");
    expect(screen.getByTestId("nominations-counts").textContent).toContain(`${NOMINATION_STATUS_LABELS.queued} 1`);
    // no token material is ever part of the DTO rendered
    // (design-system attributes such as `data-cap-token` are not token material; the links carry `?token=`)
    expect(document.body.innerHTML).not.toMatch(/[?&]token=|confirm_token|confirmToken/);
  });

  it("resend posts to /:id/resend and surfaces the handoff; cancel requires a reason (≥3 chars) and posts it", async () => {
    mount();
    await screen.findByTestId("nominations-table");
    fireEvent.click(screen.getByTestId("nomination-resend-nom_1"));
    await waitFor(() => expect(mock.request.mock.calls.some(([m, u]) => m === "POST" && u === `${NOMINATION_ADMIN_PATH}/nom_1/resend`)).toBe(true));
    await screen.findByTestId("nominations-action-notice");
    expect(screen.getByTestId("nominations-action-notice").textContent).toMatch(/accepted/i);

    fireEvent.click(screen.getByTestId("nomination-cancel-nom_1"));
    expect(screen.getByTestId("nominations-action-error").textContent).toContain("cancellation reason");
    expect(mock.request.mock.calls.some(([m, u]) => m === "POST" && String(u).endsWith("/cancel"))).toBe(false);
    const reasonInput = screen.getByTestId("nomination-row-nom_1").querySelector<HTMLInputElement>('input[aria-label="Cancellation reason for TechCo Ltd"]')!;
    fireEvent.change(reasonInput, { target: { value: "Nominator withdrew" } });
    fireEvent.click(screen.getByTestId("nomination-cancel-nom_1"));
    await waitFor(() => expect(mock.request.mock.calls.some(([m, u, b]) => m === "POST" && u === `${NOMINATION_ADMIN_PATH}/nom_1/cancel` && (b as { reason: string }).reason === "Nominator withdrew")).toBe(true));
    await waitFor(() => expect(screen.getByTestId("nominations-action-notice").textContent).toContain("cancelled"));
  });
});
