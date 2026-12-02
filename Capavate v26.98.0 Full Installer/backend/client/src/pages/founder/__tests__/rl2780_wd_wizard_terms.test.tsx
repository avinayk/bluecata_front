import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RoundNew from "../RoundNew";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { w212SignOff } from "./_w212SignOff";

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_rl2780_wd",
  useActiveCompany: () => ({ isLoading: false, data: {
    company: { id: "co_rl2780_wd", companyName: "W-D company", defaultCurrency: "CAD", billing: { plan: "founder_pro" } },
  } }),
}));
let bodies: Record<string, unknown>[] = [];
let stored: string[] = [];
function response(value: unknown): Response {
  return { ok: true, status: 200, json: async () => value, text: async () => JSON.stringify(value),
    clone: () => response(value) } as unknown as Response;
}
beforeEach(() => {
  bodies = [];
  stored = [];
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.setPointerCapture = () => {};
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const path = String(url);
    if (path === "/api/rounds" && init?.method === "POST") {
      bodies.push(JSON.parse(String(init.body)));
      return response({ id: "rnd_rl2780_wd", termsStored: stored });
    }
    if (path.includes("name-availability")) return response({ available: true });
    if (path.includes("/securities")) return response([]);
    if (path.includes("investor-crm")) return response({ contacts: [] });
    return response({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><RoleProvider><TooltipProvider><RoundNew /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
async function terms(instrument: "safe_post" | "convertible_note", name: string) {
  fireEvent.change(await screen.findByTestId("input-round-name"), { target: { value: name } });
  fireEvent.click(screen.getByTestId("round-category-unpriced"));
  fireEvent.click(screen.getByTestId(`instrument-${instrument}`));
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("input-cap");
}
async function choose(trigger: HTMLElement, label: string) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerId: 1 });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: label }));
}
async function toReviewAndCreate() {
  fireEvent.change(screen.getByTestId("input-target"), { target: { value: "500000" } });
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("input-open");
  fireEvent.change(screen.getByTestId("input-open"), { target: { value: "2026-09-01" } });
  fireEvent.change(screen.getByTestId("input-close"), { target: { value: "2027-12-31" } });
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("step-investors");
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("button-create");
  w212SignOff();
  fireEvent.click(screen.getByTestId("button-create"));
  await waitFor(() => expect(bodies).toHaveLength(1));
}

/* RL2780 · W-D (D-R1) — the five note conversion terms and the SAFE cap variant
   are captured in wizard Step 2 and reach POST /api/rounds. */
describe("RL2780 W-D wizard Step 2 — note conversion terms and the SAFE cap variant", () => {
  it("a note records interest type, compounding, interest treatment, cap basis and 'any equity financing'", async () => {
    mount();
    await terms("convertible_note", "W-D note");
    expect(screen.getByTestId("wizard-note-conversion-terms")).toBeTruthy();
    await choose(screen.getByTestId("select-wizard-interestKind"), "Compounded interest");
    expect(screen.getByTestId("select-wizard-compounding").textContent).toContain("Annually");
    await choose(screen.getByTestId("select-wizard-interestTreatment"), "Interest is paid out in cash");
    await choose(screen.getByTestId("select-wizard-capBasis"), "Post-money (after the new money)");
    fireEvent.click(screen.getByTestId("checkbox-wizard-any-equity-financing"));
    expect(screen.queryByTestId("input-wizard-qualifyingFinancingMinimum")).toBeNull();
    fireEvent.change(screen.getByTestId("input-cap"), { target: { value: "8000000" } });
    fireEvent.change(screen.getByTestId("input-int"), { target: { value: "6" } });
    fireEvent.change(screen.getByTestId("input-maturity"), { target: { value: "24" } });
    await toReviewAndCreate();
    expect(bodies[0]).toMatchObject({
      instrument: "convertible_note", interestKind: "compounded", compounding: "annual",
      interestTreatment: "paid_in_cash", capBasis: "post_money", qualifyingFinancingMinimum: "0",
    });
  }, 60_000);
  it("an uncapped SAFE is recorded as discount-only; the variant is checked against the cap", async () => {
    mount();
    await terms("safe_post", "W-D uncapped SAFE");
    await choose(screen.getByTestId("select-safe-cap-variant"), "Uncapped (discount only)");
    fireEvent.change(screen.getByTestId("input-cap"), { target: { value: "8000000" } });
    expect((await screen.findByTestId("err-valuationCap")).textContent).toContain("uncapped SAFE has no valuation cap");
    fireEvent.change(screen.getByTestId("input-cap"), { target: { value: "" } });
    fireEvent.change(screen.getByTestId("input-disc"), { target: { value: "20" } });
    await toReviewAndCreate();
    expect(bodies[0]).toMatchObject({ instrument: "safe_post", safeCapVariant: "discount_only", valuationCap: null });
  }, 60_000);
});
