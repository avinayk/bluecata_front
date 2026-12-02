import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getQueryFn } from "@/lib/queryClient";
import RoundDetail from "../RoundDetail";
import InvitationDetail from "../../investor/InvitationDetail";

const ID = "rnd_s4c_wire";
const INV = "inv_s4c_wire";
const COMPANY = "co_s4c_wire";
let page: "founder" | "investor" = "founder";
let wireReply: { status: number; body: unknown } = { status: 200, body: {} };
let wireReads = 0;
const posted: unknown[] = [];
const originalWire = {
  roundId: ID, bankName: "Bank A", accountName: "Test Co", accountNumber: "123456",
  routingNumber: null, swift: "  ", reference: null, notes: null, updatedAt: "2026-09-01T00:00:00Z",
};
const founderRound = {
  id: ID, companyId: COMPANY, name: "Fictional Series A", type: "seed",
  instrument: "preferred", state: "active", currency: "USD", targetAmount: 600000,
  raisedAmount: 0, preMoney: 2000000, postMoney: 2600000, pricePerShare: 0.25,
  minTicket: 10000, closeDate: "2027-12-31", termsSummary: "Synthetic",
  pipeline: [], softCommits: [], invitations: [], tranches: [],
  moneyOnRecord: { determined: false, statement: "No book amount recorded.", refusal: "no_rows_on_record" },
};
const investorInvitation = {
  id: INV, state: "confirmed", receivedAt: "2026-09-01T00:00:00Z",
  company: { id: COMPANY, name: "Test Co", sector: "Software", description: "Synthetic." },
  round: { id: ID, name: "Fictional Series A", type: "series_a" },
  targetAmount: 600000, minTicket: 10000, preMoney: 2000000,
  raisedAmount: null, currency: "USD", moneyOnRecord: founderRound.moneyOnRecord,
};

vi.mock("@/lib/realtimeSync", () => ({ useRealtimeSync: () => {}, realtimeSync: { start: () => {}, stop: () => {} } }));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY,
  useActiveCompany: () => ({
    isLoading: false,
    data: { company: { id: COMPANY, companyName: "Test Co", billing: { plan: "founder_pro" } } },
  }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useParams: () => ({ id: page === "founder" ? ID : INV }),
    useSearch: () => page === "investor" ? "?tab=decision" : "",
    useLocation: () => [page === "founder" ? `/founder/rounds/${ID}` : `/investor/invitations/${INV}?tab=decision`, vi.fn()],
  };
});

function response(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300, status, statusText: String(status),
    text: async () => text, json: async () => JSON.parse(text), clone: () => response(status, body),
  } as unknown as Response;
}
function mount(surface: "founder" | "investor") {
  page = surface;
  const qc = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  const view = render(
    <QueryClientProvider client={qc}>
      <RoleProvider><TooltipProvider>
        {surface === "founder" ? <RoundDetail /> : <InvitationDetail />}
      </TooltipProvider></RoleProvider>
    </QueryClientProvider>,
  );
  return { ...view, qc };
}
async function founderWire() {
  const tab = await screen.findByTestId("tab-soft");
  fireEvent.pointerDown(tab, { button: 0, ctrlKey: false });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
  return screen.findByTestId("card-wire-instructions-founder");
}
async function investorWire() {
  return screen.findByTestId("card-wire-instructions-investor");
}
beforeEach(() => {
  page = "founder";
  wireReads = 0;
  posted.length = 0;
  wireReply = { status: 200, body: { ok: true, wireInstructions: originalWire } };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/wire-instructions")) {
      if (init?.method === "POST") {
        posted.push(JSON.parse(String(init.body ?? "{}")));
        return response(200, { ok: true, wireInstructions: originalWire });
      }
      wireReads++;
      return response(wireReply.status, wireReply.body);
    }
    if (u === `/api/investor/invitations/${INV}`) return response(200, investorInvitation);
    if (u.includes(`/api/rounds/${ID}/invitations/${INV}/decision`)) return response(200, { record: { state: "confirmed", currency: "USD", amount: 10000 } });
    if (u.includes(`/api/rounds/${ID}/invitations`)) return response(200, []);
    if (u.includes(`/api/rounds/${ID}/soft-circles`)) return response(200, []);
    if (u.includes("/api/founder/captable/ledger")) return response(200, { entries: [], commits: [], counts: {} });
    if (u.includes(`/api/rounds/${ID}`)) return response(200, founderRound);
    if (u.startsWith("/api/rounds?")) return response(200, [founderRound]);
    if (u.includes("/api/auth/me")) return response(200, { id: "u_s4c", role: page, displayName: "Test Reader" });
    if (u.includes("/securities") || u.includes("/crm/contacts")) return response(200, []);
    if (u.includes("/investor-crm")) return response(200, { contacts: [] });
    if (u.includes("/compliance/accreditation")) return response(200, { accredited: true });
    return response(200, []);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("S4c W256 wire instructions — real reader panels", () => {
  for (const surface of ["founder", "investor"] as const) {
    it(`${surface}: authorized row shows present and three absent optional facts`, async () => {
      mount(surface);
      const card = surface === "founder" ? await founderWire() : await investorWire();
      await waitFor(() => expect(card.querySelector(`[data-testid="${surface}-wire-display"]`)).toBeTruthy());
      expect(card.textContent).toContain("Bank A");
      expect(card.textContent).toMatch(/Routing.*Not on record.*SWIFT\/BIC.*Not on record.*Reference.*Not on record/s);
      expect(wireReads).toBeGreaterThan(0);
    }, 90000);

    it.each([
      ["named 404", 404, { error: "wire_instructions_not_set" }, "empty"],
      ["other 404", 404, { error: "round_not_found" }, "unavailable"],
      ["denial", 403, { error: "not_entitled", message: "Private details" }, "unavailable"],
      ["server failure", 503, { error: "private_fault", message: "Private details" }, "unavailable"],
      ["malformed 200", 200, { ok: true, wireInstructions: null }, "unavailable"],
      ["malformed JSON-shaped response", 200, "not a wire envelope", "unavailable"],
      ["malformed optional", 200, { ok: true, wireInstructions: { ...originalWire, swift: { secret: true } } }, "unavailable"],
    ])(`${surface}: %s is %s, without leaking bank values`, async (_name, status, body, state) => {
      wireReply = { status, body };
      mount(surface);
      const card = surface === "founder" ? await founderWire() : await investorWire();
      await waitFor(() => expect(card.querySelector(`[data-testid="${surface}-wire-${state}"]`)).toBeTruthy());
      expect(card.textContent).not.toContain("123456");
      expect(card.textContent).not.toContain("Bank A");
      expect(card.textContent).not.toContain("Private details");
      if (surface === "founder" && state === "unavailable") {
        expect((screen.getByTestId("button-edit-wire-instructions") as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByTestId("button-edit-wire-instructions"));
        expect(screen.queryByTestId("dialog-wire-instructions")).toBeNull();
        expect(posted).toHaveLength(0);
      }
    }, 90000);
  }

  it("founder: a successful edit prefill uses only the fresh authorized row", async () => {
    mount("founder");
    await founderWire();
    await waitFor(() => expect(screen.getByTestId("founder-wire-display")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-edit-wire-instructions"));
    expect((screen.getByTestId("input-wire-accountNumber") as HTMLInputElement).value).toBe("123456");
    expect(posted).toHaveLength(0);
  }, 90000);

  for (const surface of ["founder", "investor"] as const) {
    it(`${surface}: a failed refetch masks previously cached banking data and retry recovers`, async () => {
      const { qc } = mount(surface);
      const card = surface === "founder" ? await founderWire() : await investorWire();
      await waitFor(() => expect(card.textContent).toContain("123456"));
      wireReply = { status: 503, body: { error: "private_fault", message: "Private details" } };
      const key = surface === "founder"
        ? `/api/founder/rounds/${ID}/wire-instructions`
        : `/api/investor/rounds/${ID}/wire-instructions`;
      await qc.refetchQueries({ queryKey: [key] });
      await waitFor(() => expect(card.querySelector(`[data-testid="${surface}-wire-unavailable"]`)).toBeTruthy());
      expect(card.textContent).not.toContain("123456");
      expect(card.textContent).not.toContain("Bank A");
      expect(card.textContent).not.toContain("Private details");
      if (surface === "founder") {
        expect((screen.getByTestId("button-edit-wire-instructions") as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByTestId("button-edit-wire-instructions"));
        expect(screen.queryByTestId("dialog-wire-instructions")).toBeNull();
      } else {
        expect(screen.queryByTestId("button-copy-account-number")).toBeNull();
      }
      wireReply = { status: 200, body: { ok: true, wireInstructions: { ...originalWire, accountNumber: "987654" } } };
      fireEvent.click(screen.getByTestId(`button-retry-${surface}-wire`));
      await waitFor(() => expect(card.textContent).toContain("987654"));
      expect(card.textContent).not.toContain("123456");
      if (surface === "founder") {
        fireEvent.click(screen.getByTestId("button-edit-wire-instructions"));
        expect((screen.getByTestId("input-wire-accountNumber") as HTMLInputElement).value).toBe("987654");
      }
      expect(posted).toHaveLength(0);
    }, 90000);
  }

  it("founder: only the named not-set 404 enables a blank Set dialog", async () => {
    wireReply = { status: 404, body: { error: "wire_instructions_not_set" } };
    mount("founder");
    await founderWire();
    await waitFor(() => expect(screen.getByTestId("founder-wire-empty")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-edit-wire-instructions"));
    expect((screen.getByTestId("input-wire-accountNumber") as HTMLInputElement).value).toBe("");
    expect(posted).toHaveLength(0);
  }, 90000);
});
