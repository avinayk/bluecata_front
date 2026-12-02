/**
 * Wave 6 · CP-05 (LD-W6-33) · the partner Messages page's empty state speaks to a partner.
 * With `emptyStateAudience="partner"` the empty list says to use New message; founder and investor sentences are
 * unchanged; the partner surface (role "investor" plus the partner audience) still renders the reachability notice.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { MessagesPage } from "../MessagesPage";
import { RoleProvider } from "@/lib/role";

const PARTNER_SENTENCE = "Use New message to start a conversation with someone you work with, or reply when they write to you.";
const CHANNEL = { id: "ch_w6_gc", kind: "dm", displayTitle: "Ada Counterparty", title: "DM with Ada", participantUserIds: ["u_me", "u_ada"], unreadCount: 0, lastMessage: null };

function renderPage(role: "founder" | "investor", audience: "partner" | undefined, channels: unknown[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity }, mutations: { retry: false } } });
  qc.setQueryData(["/api/comms/channels"], channels);
  qc.setQueryData(["/api/comms/me"], { id: "u_me", legalName: "Me" });
  qc.setQueryData(["/api/comms/channels", CHANNEL.id], { channel: CHANNEL, messages: [] });
  qc.setQueryData(["/api/comms/channels", CHANNEL.id, "read-receipts"], { receipts: [] });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <MessagesPage role={role} emptyStateAudience={audience} />
      </RoleProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockResolvedValue({ json: async () => ({}) });
});
afterEach(() => cleanup());

describe("CP-05 · empty conversation list", () => {
  it("the partner audience sees the partner sentence, and the shared first line is unchanged", async () => {
    renderPage("investor", "partner", []);
    const empty = await screen.findByTestId("empty-channels");
    expect(empty.textContent).toContain("No conversations yet.");
    expect(empty.textContent).toContain(PARTNER_SENTENCE);
    expect(empty.textContent).not.toContain("Soft-circle a round");
  });

  it("founder and investor sentences are unchanged", async () => {
    renderPage("founder", undefined, []);
    expect((await screen.findByTestId("empty-channels")).textContent).toContain("Invite investors to a round to start communicating.");
    cleanup();
    renderPage("investor", undefined, []);
    const inv = await screen.findByTestId("empty-channels");
    expect(inv.textContent).toContain("Soft-circle a round or accept an invitation to enter cap-table channels.");
    expect(inv.textContent).not.toContain(PARTNER_SENTENCE);
  });

  it("the partner surface still renders the reachability notice", async () => {
    renderPage("investor", "partner", [CHANNEL]);
    await waitFor(() => expect(screen.getByTestId("investor-reachability-notice")).toBeTruthy());
  });
});
