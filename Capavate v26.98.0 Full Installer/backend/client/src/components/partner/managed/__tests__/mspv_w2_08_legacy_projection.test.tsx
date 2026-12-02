import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/lib/queryClient", () => ({ apiRequest: api.call }));
vi.mock("@/lib/guidance", () => ({ GuidanceText: ({ k }: { k: string }) => <span data-guidance-key={k}>{k}</span> }));
import { LegacyExecutionsProjection } from "../LegacyExecutionsProjection";
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); api.call.mockReset(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><LegacyExecutionsProjection spvId="spv_fixture" /></QueryClientProvider>);
}
describe("W2-08 read-only legacy execution projection", () => {
  it("shows only recorded executed-document rows, leaving other source kinds outside the projection", async () => {
    api.call.mockResolvedValue({ json: async () => ({ entries: [
      { id: "mbe_one", kind: "executed_document", title: "Recorded memorandum", effective_at: "2026-11-07", document_instance_id: "dci_one" },
      { id: "mbe_two", kind: "register_entry", title: "Recorded register", effective_at: "2026-11-07" },
      { id: "mbe_three", kind: "resolution", title: "Recorded resolution", effective_at: "2026-11-07" },
    ] }) });
    mount();
    expect(await screen.findByText("Recorded memorandum")).toBeTruthy();
    expect(screen.queryByText("Recorded register")).toBeNull();
    expect(screen.queryByText("Recorded resolution")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(api.call).toHaveBeenCalledWith("GET", "/api/partner/me/spv/spv_fixture/minute-book");
  });
  it("downloads through the existing protected execution route without a write request", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const create = vi.fn(() => "blob:fixture"), revoke = vi.fn();
    /* Defined, not assigned: a suite that ran earlier in the same worker may have left a URL whose statics are read-only, and a plain assignment on the subclass would then throw. */
    const StubUrl = class extends URL {};
    Object.defineProperty(StubUrl, "createObjectURL", { value: create, configurable: true, writable: true });
    Object.defineProperty(StubUrl, "revokeObjectURL", { value: revoke, configurable: true, writable: true });
    vi.stubGlobal("URL", StubUrl);
    api.call.mockImplementation(async (_method: string, url: string) => url.endsWith("/minute-book")
      ? { json: async () => ({ entries: [{ id: "mbe_one", kind: "executed_document", title: "Recorded file", effective_at: "2026-11-07", document_instance_id: "dci_one" }] }) }
      : { blob: async () => new Blob(["original"]), headers: new Headers({ "Content-Disposition": 'attachment; filename="recorded.pdf"' }) });
    mount();
    fireEvent.click(await screen.findByTestId("download-legacy-execution-mbe_one"));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(api.call).toHaveBeenCalledWith("GET", "/api/partner/me/spv/spv_fixture/document-instances/dci_one/execution/download");
    expect(api.call.mock.calls.every(call => call[0] === "GET")).toBe(true);
    expect(revoke).toHaveBeenCalledWith("blob:fixture");
  });
  it("uses guidance records for an empty list and request failure", async () => {
    api.call.mockResolvedValueOnce({ json: async () => ({ entries: [] }) });
    const view = mount();
    expect(await screen.findByText("minute_book.legacy.none")).toBeTruthy();
    view.unmount(); api.call.mockRejectedValue(new Error("fixture"));
    mount();
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "documents.action_failed");
  });
});
