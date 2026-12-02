/**
 * RL2780 · W-B (WB-R1) — the real round wizard creates a Formation round with
 * founders' shares and NO price per share: the step does not demand a price, and
 * the create request carries no price and the founders' unknown amount as typed.
 * A price that is typed must still be greater than 0.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { w212SignOff } from "./_w212SignOff";

vi.mock("wouter", async () => {
  const actual = await vi.importActual<typeof import("wouter")>("wouter");
  return { ...actual, useLocation: () => [window.location.pathname, vi.fn()] };
});
const CO = "co_wb_wizard";
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => CO,
  useActiveCompany: () => ({
    isLoading: false,
    data: { company: { id: CO, companyName: "WB Co", defaultCurrency: "USD", billing: { plan: "founder_pro" } } },
  }),
}));

import RoundNew from "../RoundNew";

let posts: Array<Record<string, any>> = [];
function res(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => res(status, body) } as unknown as Response;
}
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u === "/api/rounds" && method === "POST") {
      posts.push(JSON.parse(String(init?.body ?? "{}")));
      return res(200, { id: "rnd_wb_wizard" });
    }
    if (u === "/api/auth/me") return res(200, { isAuthed: true, userId: "u_wb_wizard" });
    if (u.startsWith("/api/founder/companies/") && u.endsWith("/billing")) return res(200, { standing: { hasAccess: true, state: "active_annual" } });
    if (u.startsWith("/api/rounds/name-availability")) return res(200, { available: true });
    if (u.includes("/securities")) return res(200, []);
    if (u.includes("investor-crm")) return res(200, { contacts: [] });
    return res(200, {});
  }));
}
function renderWizard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider><RoundNew /><Toaster /></TooltipProvider></RoleProvider></QueryClientProvider>,
  );
}

async function toFormationTerms() {
  window.history.replaceState({}, "", "/founder/rounds/new?type=foundation");
  renderWizard();
  fireEvent.change(await screen.findByTestId("input-round-name"), { target: { value: "WB Formation" } });
  const priced = screen.queryByTestId("round-category-priced");
  if (priced) fireEvent.click(priced);
  const common = screen.queryByTestId("instrument-common");
  if (common) fireEvent.click(common);
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("formation-founders-step");
  fireEvent.change(screen.getByTestId("input-shares"), { target: { value: "1000" } });
  fireEvent.change(screen.getByTestId("formation-0-name"), { target: { value: "Ada Founder" } });
  fireEvent.change(screen.getByTestId("formation-0-email"), { target: { value: "ada@example.com" } });
  fireEvent.change(screen.getByTestId("formation-0-shares"), { target: { value: "1000" } });
  fireEvent.change(screen.getByTestId("formation-0-date"), { target: { value: "2024-01-01" } });
  fireEvent.click(screen.getByTestId("formation-0-paid-unknown"));
}

describe("RL2780 W-B — Formation round without a price per share (WB-R1)", () => {
  beforeEach(() => { posts = []; window.sessionStorage.clear(); window.localStorage.clear(); installFetch(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

  it("the founders step advances with no price, and the create request carries no price and the unknown amount", async () => {
    await toFormationTerms();
    expect(screen.getByTestId("pps-optional-formation").textContent).toBe("Optional on a Formation round");
    expect(screen.queryByTestId("err-pricePerShare")).toBeNull();
    fireEvent.click(screen.getByTestId("button-next"));
    fireEvent.change(await screen.findByTestId("input-open"), { target: { value: "2024-01-01" } });
    fireEvent.change(screen.getByTestId("input-close"), { target: { value: "2026-12-31" } });
    fireEvent.click(screen.getByTestId("button-next"));
    await screen.findByTestId("step-investors");
    fireEvent.click(screen.getByTestId("button-next"));
    const create = await screen.findByTestId("button-create");
    w212SignOff();
    fireEvent.click(create);
    await waitFor(() => expect(posts.length).toBe(1));
    const body = posts[0];
    expect(body.type).toBe("foundation");
    expect(body.pricePerShare ?? null).toBeNull();
    expect(body.formation.holders).toEqual([expect.objectContaining({ name: "Ada Founder", shares: "1000", amountPaid: "unknown", nominalPrice: null })]);
  });

  it("a typed price that is not greater than 0 is still refused on the step", async () => {
    await toFormationTerms();
    const override = screen.queryByTestId("button-pps-override") ?? screen.queryByRole("button", { name: /override/i });
    if (override) fireEvent.click(override);
    fireEvent.change(screen.getByTestId("input-pps"), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("button-next"));
    expect((await screen.findByTestId("err-pricePerShare")).textContent).toBe("Price per share, if you enter one, must be greater than 0.");
  });
});
