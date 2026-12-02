import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RoundNew from "../RoundNew";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { w212SignOff } from "./_w212SignOff";

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_rl2779_w3",
  useActiveCompany: () => ({ isLoading: false, data: {
    company: { id: "co_rl2779_w3", companyName: "W3 company", defaultCurrency: "CAD", billing: { plan: "founder_pro" } },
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
      return response({ id: "rnd_rl2779_w3", termsStored: stored });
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
async function safeTerms() {
  fireEvent.change(await screen.findByTestId("input-round-name"), { target: { value: "W3 SAFE" } });
  fireEvent.click(screen.getByTestId("round-category-unpriced"));
  fireEvent.click(screen.getByTestId("instrument-safe_post"));
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("input-cap");
}
async function choose(trigger: HTMLElement, label: string) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerId: 1 });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: label }));
}
async function review() {
  fireEvent.change(screen.getByTestId("input-cap"), { target: { value: "8000000" } });
  fireEvent.change(screen.getByTestId("input-target"), { target: { value: "500000" } });
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("input-open");
  fireEvent.change(screen.getByTestId("input-open"), { target: { value: "2026-09-01" } });
  fireEvent.change(screen.getByTestId("input-close"), { target: { value: "2027-12-31" } });
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("step-investors");
  fireEvent.click(screen.getByTestId("button-next"));
  await screen.findByTestId("button-create");
}
describe("RL2779 W3 actual wizard controls and request body", () => {
  it("starts MFN unanswered and emits null, while deriving cap convention from the card", async () => {
    mount();
    await safeTerms();
    expect(screen.getByTestId("select-mfn").textContent).toContain("Not recorded");
    expect(screen.getByTestId("select-prorata-recorded").textContent).toContain("Not recorded");
    expect(screen.queryByTestId("switch-prorata")).toBeNull();
    await review();
    const reviewText = screen.getByTestId("review-all-instrument-terms").textContent;
    expect(reviewText).toContain("Most-favoured-nation protection");
    expect(reviewText).toContain("SAFE cap convention");
    expect(reviewText).toContain("Pro-rata rights");
    w212SignOff();
    fireEvent.click(screen.getByTestId("button-create"));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ safeType: "post_money_cap", mfn: null, proRata: null, minTicket: null });
  });
  it("sends explicit false and zero, shows a durable save-gap banner, and cannot create twice", async () => {
    mount();
    await safeTerms();
    await choose(screen.getByTestId("select-mfn"), "Not granted");
    await choose(screen.getByTestId("select-prorata-recorded"), "Record an explicit choice");
    expect((screen.getByTestId("switch-prorata") as HTMLButtonElement).getAttribute("aria-checked")).toBe("false");
    fireEvent.change(screen.getByTestId("input-min"), { target: { value: "0" } });
    await review();
    w212SignOff();
    fireEvent.click(screen.getByTestId("button-create"));
    await screen.findByTestId("created-terms-not-stored");
    expect(bodies[0]).toMatchObject({ mfn: false, proRata: false, minTicket: "0" });
    const button = screen.getByTestId("button-create") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByTestId("created-terms-not-stored").textContent).toContain("Round created");
    expect(screen.getByTestId("created-terms-not-stored").textContent).toContain("Most-favoured-nation protection");
    fireEvent.click(button);
    expect(bodies).toHaveLength(1);
  });
});
