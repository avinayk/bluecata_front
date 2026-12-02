/**
 * Release 26.94.0, Group A (A2) — the presentation fee return page on the provider's plain address
 * (`applicationId` and `purpose` only). The page reads the founder's own applications; an id the address names wins;
 * otherwise the fee's bound intent is verified; with no bound intent nothing is verified and the page says the link
 * is incomplete; reading the applications is "checking", and a failed read is "not checked", each distinct from the
 * incomplete message.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/lib/useActiveCompany", async () => {
  const actual = await vi.importActual<typeof import("@/lib/useActiveCompany")>("@/lib/useActiveCompany");
  return {
    ...actual,
    useActiveCompanyId: () => "co_wd",
    useActiveCompany: () => ({ data: { activeCompanyId: "co_wd" }, isSuccess: true, isError: false, isPending: false }),
  };
});
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import ApplyToCollectiveReturn from "../ApplyToCollectiveReturn";

const jsonResponse = (body: unknown) =>
  ({ ok: true, status: 200, statusText: "200", json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;

const fee = (intentId: string | null) => ({ chargeId: "cafc_1", amountMinor: 44000, currency: "USD", status: "pending", intentId, receivedAfter: null, state: "due" });
const ACCEPTED = (intentId: string | null) => ({
  id: "fca_wd", companyId: "co_wd", pitchDeckFilename: "deck.pdf", status: "accepted", submittedAt: "2026-11-01T10:00:00.000Z",
  feeRegime: "pre_fees", fees: { application: null, administrative: fee(intentId) }, publication: null, reopenedAfterClose: false,
});

let own: () => Promise<Response>;

beforeEach(() => {
  own = async () => jsonResponse([ACCEPTED("int_bound")]);
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (url.startsWith("/api/guidance")) return jsonResponse({ ok: true, records: {}, missing: [] });
    if (url.endsWith("/fee/verify")) return jsonResponse({ ok: true, payment: "succeeded", application: { ...ACCEPTED("int_bound"), publication: "listed" } });
    if (method === "GET" && url === "/api/founder/collective/applications") return own();
    return jsonResponse({ ok: true });
  });
  window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_wd&purpose=administrative");
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <ApplyToCollectiveReturn />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}
const title = () => screen.getByTestId("text-return-title").textContent;
const verifies = () => apiRequestMock.mock.calls.filter((c) => String(c[1]).endsWith("/fee/verify"));

describe("A2: the plain return address", () => {
  it("verifies the fee's bound intent when the address names none", async () => {
    mount();
    await waitFor(() => expect(title()).toBe("Payment received"));
    expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_wd/fee/verify", { purpose: "administrative", intentId: "int_bound" });
  });

  it("an id the address names wins over the bound one", async () => {
    window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_wd&purpose=administrative&intent_id=int_named");
    mount();
    await waitFor(() => expect(title()).toBe("Payment received"));
    expect(verifies().map((c) => c[2])).toEqual([{ purpose: "administrative", intentId: "int_named" }]);
  });

  it("no bound intent: no verify, the incomplete message", async () => {
    own = async () => jsonResponse([ACCEPTED(null)]);
    mount();
    await waitFor(() => expect(title()).toBe("This payment link is incomplete"));
    expect(screen.getByTestId("card-presentation-return").getAttribute("data-tone")).toBe("problem");
    expect(verifies()).toHaveLength(0);
  });

  it("while the applications are read the page is checking; a failed read is not checked; neither is incomplete", async () => {
    let release: (r: Response) => void = () => {};
    own = () => new Promise<Response>((res) => { release = res; });
    mount();
    await waitFor(() => expect(title()).toBe("Checking your payment"));
    expect(screen.getByTestId("card-presentation-return").getAttribute("data-tone")).toBe("pending");
    release(jsonResponse([ACCEPTED("int_bound")]));
    await waitFor(() => expect(title()).toBe("Payment received"));
    cleanup();
    own = async () => { throw new ApiError(500, "boom", "INTERNAL", { ok: false }); };
    mount();
    await waitFor(() => expect(title()).toBe("Payment not checked"));
    expect(screen.getByTestId("button-check-again")).toBeTruthy();
    expect(verifies()).toHaveLength(1);
  });

  /* Release 26.94.0 fold (A2 note): a named id is trimmed before use; a transient failure of the check offers
     "Try again", which repeats the same verify. */
  it("a named id is trimmed; a bad one falls through to the next candidate", async () => {
    window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_wd&purpose=administrative&intent_id=%7Bx%7D&id=%20int_trim%20");
    mount();
    await waitFor(() => expect(title()).toBe("Payment received"));
    expect(verifies().map((c) => c[2])).toEqual([{ purpose: "administrative", intentId: "int_trim" }]);
  });

  it("a 502 from the check offers Try again, and Try again verifies again", async () => {
    let fail = true;
    apiRequestMock.mockImplementation(async (method: string, url: string) => {
      if (url.startsWith("/api/guidance")) return jsonResponse({ ok: true, records: {}, missing: [] });
      if (url.endsWith("/fee/verify")) {
        if (fail) throw new ApiError(502, "The payment provider could not be reached.", "GATEWAY_RETRIEVE_FAILED", { ok: false });
        return jsonResponse({ ok: true, payment: "succeeded", application: { ...ACCEPTED("int_bound"), publication: "listed" } });
      }
      if (method === "GET" && url === "/api/founder/collective/applications") return own();
      return jsonResponse({ ok: true });
    });
    mount();
    await waitFor(() => expect(title()).toBe("Payment not checked"));
    fail = false;
    fireEvent.click(screen.getByTestId("button-check-again"));
    await waitFor(() => expect(title()).toBe("Payment received"));
    expect(verifies()).toHaveLength(2);
  });
});
