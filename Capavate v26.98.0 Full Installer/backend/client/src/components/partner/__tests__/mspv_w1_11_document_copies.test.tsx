import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/lib/queryClient", () => ({ apiRequest: api.call }));
vi.mock("@/lib/guidance", () => ({ GuidanceText: ({ k }: { k: string }) => <span data-guidance-key={k}>{k}</span> }));
import { WizardDocumentCopies } from "../WizardDocumentCopies";
afterEach(() => { cleanup(); api.call.mockReset(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><WizardDocumentCopies draftId="draft_fixture" /></QueryClientProvider>);
}
describe("W1-11 wizard document slot", () => {
  it("requests guidance keys and shows the empty coverage state", async () => {
    api.call.mockResolvedValue({ json: async () => ({ templates: [], instances: [] }) });
    mount();
    expect(await screen.findByText("admin.templates.coverage.empty")).toBeTruthy();
    expect(screen.getByText("documents.template_copy.what")).toBeTruthy();
  });
  it("uses recorded version/status and offers one generate action before a copy exists", async () => {
    api.call.mockImplementation(async (method: string) => ({ json: async () => method === "GET" ?
      { templates: [{ id: "tpl_fixture", title: "Fixture template", version: 1, status: "draft" }], instances: [] } : { id: "dci_fixture" } }));
    mount();
    expect(await screen.findByText("Fixture template")).toBeTruthy();
    expect(screen.getByText("documents.state.draft")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "documents.generate_copy" }));
    await waitFor(() => expect(api.call).toHaveBeenCalledWith("POST", "/api/partner/me/spv-wizard/drafts/draft_fixture/documents/generate", { templateId: "tpl_fixture" }));
  });
  it("shows a recorded copy and requests the download wording rather than hardcoded text", async () => {
    api.call.mockResolvedValue({ json: async () => ({ templates: [{ id: "tpl_fixture", title: "Fixture template", version: 2, status: "approved" }],
      instances: [{ id: "dci_fixture", templateId: "tpl_fixture", kind: "template_copy", status: "signed_off", missingValues: [] }] }) });
    mount();
    expect(await screen.findByRole("button", { name: "documents.download_copy" })).toBeTruthy();
    expect(screen.getByText("documents.state.signed_off")).toBeTruthy();
  });
  it("renders the guidance-backed failure state", async () => {
    api.call.mockRejectedValue(new Error("fixture network failure"));
    mount();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("documents.action_failed")).toBeTruthy();
  });
});
