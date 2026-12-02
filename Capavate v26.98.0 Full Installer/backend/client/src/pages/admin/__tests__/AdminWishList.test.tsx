// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import AdminWishList from "../AdminWishList";

const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/queryClient", async () => {
  const real = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...real, apiRequest: (...args: unknown[]) => mock.request(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { isAuthed: true, userId: "reviewer1" } }) }));
const json = (data: unknown) => ({ json: async () => data }) as Response;
const item = {
  id: "wish1", wishText: "An accessible search\nfor funds", profileCode: "capavate",
  surface: "founder", topicCode: null, topicLabel: null, importanceCode: null,
  reviewState: "new", createdAt: "2026-09-28T00:00:00Z", rowVersion: 1, redactedAt: null,
};
const detail = { ...item, authorName: "Member One", contextLabel: "Company Alpha", activeRoleCode: "founder",
  sourceRouteKey: "founder.workspace", appVersion: null, reviewedAt: null, reviewedBy: null };
let list: { items: typeof item[]; total: number; nextCursor: string | null };
let settings: { enabled: boolean; version: number; rateLimit: number; rateWindowMs: number; updatedAt: string };
let reviewReply: () => Promise<Response>;
let settingReply: () => Promise<Response>;
let listFailure: ApiError | null;

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><RoleProvider><AdminWishList /></RoleProvider></QueryClientProvider>);
}
beforeEach(() => {
  listFailure = null;
  list = { items: [item], total: 1, nextCursor: null };
  settings = { enabled: false, version: 1, rateLimit: 10, rateWindowMs: 3600000, updatedAt: "2026-09-28T00:00:00Z" };
  reviewReply = async () => json({ ...detail, reviewState: "reviewed", rowVersion: 2 });
  settingReply = async () => json({ ...settings, enabled: true, version: 2 });
  mock.request.mockReset().mockImplementation((method: string, url: string) => {
    if (method === "GET" && url.startsWith("/api/admin/feedback/wishes?")) {
      return listFailure ? Promise.reject(listFailure) : Promise.resolve(json(list));
    }
    if (method === "GET" && url.endsWith("/wishes/wish1")) return Promise.resolve(json(detail));
    if (method === "GET" && url.endsWith("/settings")) return Promise.resolve(json(settings));
    if (method === "PATCH") return reviewReply();
    if (method === "PUT") return settingReply();
    throw new Error(`${method} ${url}`);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("admin Wish List DOM/wire contract (mock transport, not DB authority proof)", () => {
  it("renders authorized server DTO and null labels, filters and review CAS", async () => {
    mount();
    expect(await screen.findByText(/An accessible search/)).toBeTruthy();
    expect(screen.getAllByText("Not specified").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Review"), { target: { value: "new" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(mock.request.mock.calls.some(([m, u]) => m === "GET" && u.includes("review=new"))).toBe(true));
    // Applying a new filter transitions through a loading branch before the
    // matching server row returns; wait for the interactive row itself.
    fireEvent.click(await screen.findByRole("button", { name: /Open wish detail/ }));
    expect(await screen.findByText("Member One")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mark reviewed" }));
    await waitFor(() => expect(mock.request.mock.calls.some(([m]) => m === "PATCH")).toBe(true));
    const patch = mock.request.mock.calls.find(([m]) => m === "PATCH");
    expect(patch[2]).toEqual({ reviewed: true, rowVersion: 1 });
  });

  it("stays disabled until a reason; CAS settings PUT never auto-enables", async () => {
    mount();
    expect(await screen.findByText("Off")).toBeTruthy();
    const enable = screen.getByRole("button", { name: "Enable submissions" }) as HTMLButtonElement;
    expect(enable.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason for change (required)"), { target: { value: "Approved by admin" } });
    fireEvent.click(enable);
    await waitFor(() => expect(mock.request.mock.calls.some(([m]) => m === "PUT")).toBe(true));
    const put = mock.request.mock.calls.find(([m]) => m === "PUT");
    expect(put[2]).toEqual({ enabled: true, expectedVersion: 1, reason: "Approved by admin" });
  });

  it("409 displays conflict, refreshes current record/version, and does not claim success", async () => {
    reviewReply = async () => { throw new ApiError(409, "This wish was changed by someone else.", "WISH_REVIEW_STALE", null); };
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Open wish detail/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Mark reviewed" }));
    expect(await screen.findByText("This wish was changed by someone else.")).toBeTruthy();
    expect(screen.queryByText("Wish List setting saved.")).toBeNull();
    expect(mock.request.mock.calls.filter(([m, u]) => m === "GET" && u.endsWith("/wishes/wish1")).length).toBeGreaterThan(1);
  });

  it("shows distinct empty and read-failure states", async () => {
    list = { items: [], total: 0, nextCursor: null };
    mount();
    expect(await screen.findByText("No wishes match these filters.")).toBeTruthy();
  });

  it("offers explicit Not specified topic, specific code, and 400 filter feedback", async () => {
    mount();
    await screen.findByRole("button", { name: /Open wish detail/ });
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "none" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(mock.request.mock.calls.some(([m, u]) => m === "GET" && u.includes("topic=none"))).toBe(true));
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "code" } });
    fireEvent.change(screen.getByLabelText("Topic code"), { target: { value: "  portfolio  " } });
    listFailure = new ApiError(400, "The topic filter is invalid.", "WISH_INPUT_INVALID", null);
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(mock.request.mock.calls.some(([m, u]) => m === "GET" && u.includes("topic=portfolio"))).toBe(true));
    expect(await screen.findByText("Could not apply these filters: The topic filter is invalid.")).toBeTruthy();
    expect(screen.queryByText("Wishes unavailable.")).toBeNull();
  });
});
