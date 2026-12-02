/**
 * Wave 6 ADM-12 COL — the Collective Applications subtitle no longer names the
 * internal bridge, and on Collective Members the approved name is shown and the
 * raw member id is not visible text (Wave C Group B item 7 review ruling: the
 * muted raw-id line was removed; the id stays internal for actions and selectors).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (url.startsWith("/api/admin/collective/members")) {
        return json({ items: [{ userId: "u_w6gb_member", userName: "Dana Lee", userEmail: "dana@example.com", status: "active", tier: "standard", activatedAt: "2026-10-01T00:00:00.000Z", activatedBy: "u_admin", deactivatedAt: null, deactivatedBy: null }], count: 1 });
      }
      if (url.startsWith("/api/admin/collective/applications")) return json({ items: [], count: 0 });
      return json({});
    },
  };
});

import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CollectiveApplications from "../CollectiveApplications";
import CollectiveMembers from "../CollectiveMembers";

function mount(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider>{node}</TooltipProvider></RoleProvider></QueryClientProvider>);
}
afterEach(() => cleanup());

describe("ADM-12 COL", () => {
  it("Collective Applications subtitle is plain", async () => {
    mount(<CollectiveApplications />);
    await waitFor(() => expect(screen.getByTestId("text-page-title").textContent).toBe("Collective Applications"));
    const description = (screen.getByTestId("text-page-title").nextElementSibling as HTMLElement).textContent;
    expect(description).toBe("Review and approve founder + investor applications to the Collective.");
    expect(document.body.textContent).not.toContain("C-009");
    expect(document.body.textContent).not.toContain("reads both stores");
  });

  it("Collective Members shows the name and never the raw member id as text", async () => {
    mount(<CollectiveMembers />);
    const name = await screen.findByTestId("member-name-u_w6gb_member");
    expect(name.textContent).toBe("Dana Lee");
    expect(document.body.textContent).not.toContain("u_w6gb_member");
  });
});
