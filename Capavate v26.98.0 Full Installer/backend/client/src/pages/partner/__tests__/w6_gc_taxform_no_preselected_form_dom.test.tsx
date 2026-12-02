/**
 * Wave 6 · CP-07 (LD-W6-35) · the tax form does not preselect a US W-9 for every partner.
 * On load the country and form type are empty and submit is disabled with the reason line; choosing both plus a
 * tax id enables submit, and the POST body carries the chosen values.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div data-testid="empty-state">{title}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

/* Radix Select mounts its options only in an open popover; this flat stand-in renders every option as a button
   that calls the page's own onValueChange, so the page's state and handlers are exercised unchanged. */
vi.mock("@/components/ui/select", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  const Ctx = react.createContext<{ value: string; onValueChange: (v: string) => void } | null>(null);
  return {
    Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children?: ReactNode }) =>
      react.createElement(Ctx.Provider, { value: { value, onValueChange } }, react.createElement("div", { "data-select-value": value }, children)),
    SelectTrigger: ({ children, ...rest }: { children?: ReactNode }) => react.createElement("div", rest, children),
    SelectValue: ({ placeholder }: { placeholder?: string }) => {
      const c = react.useContext(Ctx);
      return react.createElement("span", { "data-testid": "select-shown" }, c?.value ? c.value : placeholder ?? "");
    },
    SelectContent: ({ children }: { children?: ReactNode }) => react.createElement("div", null, children),
    SelectItem: ({ value, children }: { value: string; children?: ReactNode }) => {
      const c = react.useContext(Ctx);
      return react.createElement("button", { type: "button", "data-option": value, onClick: () => c?.onValueChange(value) }, children);
    },
  };
});
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: { partnerId: "p_w6_gc", tier: "builder", subRole: "managing_partner", identity: { userId: "u_w6_gc", email: "w6@example.com", name: "W6 Partner" } },
  }),
}));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import PartnerTaxForm from "../PartnerTaxForm";

const jsonResponse = (status: number, body: unknown) =>
  ({ ok: status < 400, status, statusText: String(status), text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async () => jsonResponse(200, { ok: true, forms: [] }));
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerTaxForm /></QueryClientProvider>);
}

const REASON = "Choose a country and a form type to submit.";

describe("CP-07 · no preselected form", () => {
  it("on load both selects are empty and submit is disabled with the reason", async () => {
    mount();
    const submit = (await screen.findByTestId("button-submit-taxform")) as HTMLButtonElement;
    expect(within(screen.getByTestId("select-taxform-jurisdiction")).getByTestId("select-shown").textContent).toBe("Select country");
    expect(within(screen.getByTestId("select-taxform-type")).getByTestId("select-shown").textContent).toBe("Select form");
    fireEvent.change(screen.getByTestId("input-taxform-taxid"), { target: { value: "123-456-789" } });
    expect(submit.disabled).toBe(true);
    expect(screen.getByTestId("text-taxform-submit-needs").textContent).toBe(REASON);
  });

  it("choosing a country and a form type plus a tax id enables submit, and the POST carries the chosen values", async () => {
    mount();
    const submit = (await screen.findByTestId("button-submit-taxform")) as HTMLButtonElement;
    fireEvent.click(document.querySelector('[data-option="CA"]') as HTMLElement);
    expect(submit.disabled).toBe(true);
    expect(screen.getByTestId("text-taxform-submit-needs").textContent).toBe(REASON);
    fireEvent.click(document.querySelector('[data-option="W-8BEN"]') as HTMLElement);
    fireEvent.change(screen.getByTestId("input-taxform-taxid"), { target: { value: "123-456-789" } });
    expect(screen.queryByTestId("text-taxform-submit-needs")).toBeNull();
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(apiRequestMock.mock.calls.some((c) => c[0] === "POST")).toBe(true));
    const post = apiRequestMock.mock.calls.find((c) => c[0] === "POST")!;
    expect(post[1]).toBe("/api/partner/me/tax-form");
    expect(post[2]).toMatchObject({ formType: "W-8BEN", jurisdiction: "CA", taxId: "123-456-789" });
  });
});
