// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import PartnerManagedFounders from "../PartnerManagedFounders";
import type { ReactNode } from "react";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";

const api = vi.fn();
let role = "managing_partner";
let delegated = true;
let classified = true;
let portfolio: { portfolio: Array<{companyId:string; companyName:string|null; onboarding:{state:string}}> } = { portfolio: [] };
let portfolioError = false;
let holdPortfolio: Promise<Response> | null = null;

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title: string }) => <div>{title}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true, identity: { partnerId: "p_s1", tier: "catalyst", subRole: role,
      identity: { userId: "u_s1", email: "partner@example.test", name: "Test Partner" } },
  }),
}));
vi.mock("@/lib/queryClient", async () => {
  const real = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...real, apiRequest: (...args: unknown[]) => api(...args) };
});
const response = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

function mount() {
  window.history.pushState({}, "", "/collective/partner/managed-founders");
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><Router><PartnerManagedFounders /></Router></QueryClientProvider>);
  return qc;
}
async function open() {
  fireEvent.click(await screen.findByTestId("mf-create-open"));
  return screen.getByTestId("mf-create-company") as HTMLInputElement;
}
function selectId(input: HTMLInputElement, value: string) {
  fireEvent.change(input, { target: { value } });
  return screen.getByTestId("mf-create-company-summary");
}

beforeEach(() => {
  role = "managing_partner"; delegated = true; classified = true; portfolioError = false; holdPortfolio = null;
  portfolio = { portfolio: [
    { companyId: "co_nova", companyName: "NOVA Robotics Inc.", onboarding: { state: "registered" } },
    { companyId: "co_pending", companyName: "Pending Labs", onboarding: { state: "pending" } },
    { companyId: "co_null", companyName: null, onboarding: { state: "registered" } },
    { companyId: "co_blank", companyName: "   ", onboarding: { state: "indeterminate" } },
  ] };
  api.mockReset();
  api.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url === "/api/partner/me/mfcrm/capability") return response({ capability: { classified, delegatedAgency: delegated, partnerType: "angel_network", advisoryCoseat: true } });
    if (url === "/api/partner/me/mfcrm/dashboard") return response({ classified, partnerType: "angel_network", engagements: {total:0, active:0, modeA:0, modeB:0, lapsed:0}, openCrossoverFlags:0, queuedPushes:0 });
    if (url === "/api/partner/me/mfcrm/engagements" && method === "GET") return response({ engagements: [] });
    if (url === "/api/partner/me/portfolio") {
      if (holdPortfolio) return holdPortfolio;
      if (portfolioError) throw new Error("unavailable");
      return response(portfolio);
    }
    if (url === "/api/partner/me/mfcrm/engagements" && method === "POST") {
      return response({ engagement: { id:"mfe_s1", companyId:(body as {companyId:string}).companyId, mode:"B", status:"active" } });
    }
    throw new Error(`unexpected ${method} ${url}`);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("S1 partner create-engagement company identity", () => {
  it("keeps exact ID as input and POST payload while displaying name + reference; never calls a per-ID lookup", async () => {
    await mount();
    const input = await open();
    await screen.findByText(/NOVA Robotics Inc. · Reference NOVA/);
    const summary = selectId(input, "co_nova");
    expect(input.value).toBe("co_nova");
    expect(summary.textContent).toContain("NOVA Robotics Inc.");
    expect(summary.textContent).toContain("Reference NOVA");
    expect(summary.textContent).toContain("Founder registration complete.");
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    await waitFor(() => expect(api.mock.calls.some(([method, url]) => method === "POST" && url === "/api/partner/me/mfcrm/engagements")).toBe(true));
    const post = api.mock.calls.find(([method, url]) => method === "POST" && url === "/api/partner/me/mfcrm/engagements")!;
    expect(post[2]).toEqual({ companyId: "co_nova", chapterId: null, matterId: null });
    expect(api.mock.calls.filter(([method, url]) => method === "GET" && String(url).includes("co_nova"))).toEqual([]);
  });

  it("shows pending/null/blank/unknown states without guessing a name or silently changing eligibility", async () => {
    mount();
    const input = await open();
    await screen.findByText(/NOVA Robotics Inc. · Reference NOVA/);
    expect((document.querySelector('#mf-company-options option[value="co_pending"]'))).toBeNull();
    let summary = selectId(input, "co_pending");
    expect(summary.textContent).toContain("Pending Labs");
    expect(summary.textContent).toContain("Founder registration pending.");
    expect(summary.textContent).toContain("An engagement cannot be started until");
    expect(screen.getByTestId("mf-create-submit").hasAttribute("disabled")).toBe(false);
    // Server, not a datalist or text label, remains the actual eligibility authority.
    summary = selectId(input, "co_null");
    expect(summary.textContent).toContain("Name not on record");
    expect(summary.textContent).toContain("Reference NULL");
    summary = selectId(input, "co_blank");
    expect(summary.textContent).toContain("Name not on record");
    expect(summary.textContent).toContain("Founder registration not confirmed.");
    summary = selectId(input, "co_unknown");
    expect(summary.textContent).toContain("Name unavailable from this list");
    expect(summary.textContent).toContain("Reference UNKNOWN");
    expect(summary.textContent).not.toContain("NOVA Robotics");
    expect(api.mock.calls.filter(([method, url]) => method === "GET" && String(url).includes("co_unknown"))).toEqual([]);
  });

  it("reports loading and error, then refreshes the existing portfolio query rather than per-ID GET", async () => {
    let release!: (value: Response) => void;
    holdPortfolio = new Promise<Response>((resolve) => { release = resolve; });
    const qc = mount();
    const input = await open();
    let summary = selectId(input, "co_nova");
    expect(summary.textContent).toContain("Loading company names.");
    release(response(portfolio));
    await waitFor(() => expect(screen.getByTestId("mf-create-company-summary").textContent).toContain("NOVA Robotics Inc."));
    portfolio = { portfolio: [{ companyId:"co_nova", companyName:"NOVA Robotics Renewed", onboarding:{state:"registered"} }] };
    holdPortfolio = null;
    await qc.invalidateQueries({ queryKey: ["/api/partner/me/portfolio"] });
    await waitFor(() => expect(screen.getByTestId("mf-create-company-summary").textContent).toContain("NOVA Robotics Renewed"));
    expect(input.value).toBe("co_nova");
    expect(api.mock.calls.filter(([method, url]) => method === "GET" && String(url).includes("co_nova"))).toEqual([]);
  });

  it("does not hide portfolio failure behind a fabricated name", async () => {
    portfolioError = true;
    mount();
    const input = await open();
    selectId(input, "co_nova");
    await waitFor(() => expect(screen.getByTestId("mf-create-company-summary").textContent).toContain("Company names could not be loaded"));
    expect(screen.getByTestId("mf-create-company-summary").textContent).toContain("Name unavailable from this list");
  });

  it("mode help grants nothing: read-only/classification gates and Mode A authority/capability gate remain", async () => {
    role = "viewer";
    mount();
    const blocked = await screen.findByTestId("mf-create-open");
    expect((blocked as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    role = "managing_partner"; classified = false;
    mount();
    await waitFor(() => expect((screen.getByTestId("mf-create-open") as HTMLButtonElement).disabled).toBe(true));
    cleanup();
    classified = true; delegated = false;
    mount();
    await open();
    expect(screen.getByTestId("mf-create-mode-help").textContent).toBe(PARTNER_WAVE_G_SEED["partner.workspace.managed_founders.mode_help"].body);
    expect((screen.getByTestId("mf-create-submit") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: "co_nova" } });
    expect((screen.getByTestId("mf-create-submit") as HTMLButtonElement).disabled).toBe(false);
    expect(api.mock.calls.filter(([method]) => method !== "GET")).toEqual([]);
  });
});
