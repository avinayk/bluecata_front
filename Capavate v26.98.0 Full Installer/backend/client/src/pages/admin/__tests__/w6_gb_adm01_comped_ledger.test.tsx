/**
 * Wave 6 ADM-01 CAP — the comped ledger says "no comped membership" only when
 * the read succeeded and returned no grants; a failed read never claims the
 * ledger is empty. The Who cell shows the name with the id muted beneath it.
 * Production page mounted; only the HTTP boundary is faked.
 */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CompedMemberships from "../CompedMemberships";

type Reply = { status: number; body?: unknown };

function mount(reply: Reply): void {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async () => {
          if (reply.status >= 400) throw new Error(String(reply.status));
          return reply.body;
        },
      },
    },
  });
  render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider delayDuration={0}>
          <CompedMemberships />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

const grant = (over: Record<string, unknown>) => ({
  id: "cg_1", subjectKind: "company", subjectId: "co_w6gb_1", subjectLabel: "Northwind Labs", reason: "Pilot customer",
  grantedAt: "2026-10-01T00:00:00.000Z", grantedBy: "Ops Admin", expiresAt: null, revokedAt: null, revokedBy: null,
  revokeReason: null, live: true, isRevenue: false, standingLabel: "Comped by Capavate (no payment taken)", ...over,
});
const list = (grants: unknown[]) => ({ status: 200, body: { ok: true, grants, total: grants.length, liveTotal: grants.length, note: "" } });

afterEach(() => cleanup());

describe("ADM-01 CAP comped ledger", () => {
  it("a failed read does not show the empty text", async () => {
    mount({ status: 500 });
    // AM-W6-19: the error branch names the failure and the remedy; it never reads as an absent fact.
    await waitFor(() =>
      expect(screen.getByTestId("text-comped-empty").textContent).toBe("The ledger could not be read. Refresh the page to try again."),
    );
    expect(screen.queryByText("No comped membership has been given yet.")).toBeNull();
  });

  it("a successful read with no grants shows the empty text", async () => {
    mount(list([]));
    await waitFor(() =>
      expect(screen.getByTestId("text-comped-empty").textContent).toBe("No comped membership has been given yet."),
    );
  });

  it("a successful read with grants keeps the paragraph mounted but empty, and shows the name with the id muted", async () => {
    mount(list([grant({}), grant({ id: "cg_2", subjectKind: "partner", subjectId: "ac_w6gb_2", subjectLabel: "ac_w6gb_2", live: false, revokedAt: "2026-10-05T00:00:00.000Z", revokeReason: "Ended" })]));
    await waitFor(() => expect(screen.getByTestId("row-comped-cg_1")).toBeTruthy());
    const p = screen.getByTestId("text-comped-empty");
    expect(p.textContent).toBe("");
    expect(screen.queryByText("No comped membership has been given yet.")).toBeNull();
    const row1 = screen.getByTestId("row-comped-cg_1");
    expect(row1.textContent).toContain("Northwind Labs");
    const id1 = screen.getByTestId("text-comped-subject-id-cg_1");
    expect(id1.textContent).toBe("co_w6gb_1");
    expect(id1.className).toContain("text-muted-foreground");
    // No name on record: the id stays as the label, muted, and is not repeated.
    expect(screen.getByTestId("row-comped-cg_2")).toBeTruthy();
    expect(screen.queryByTestId("text-comped-subject-id-cg_2")).toBeNull();
    const label2 = screen.getByTestId("row-comped-cg_2").querySelector("td div")!;
    expect(label2.textContent).toBe("ac_w6gb_2");
    expect(label2.className).toContain("text-muted-foreground");
  });
});
