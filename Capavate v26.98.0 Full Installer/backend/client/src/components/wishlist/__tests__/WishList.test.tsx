// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/queryClient";
import { WishListLauncher, WishListProvider } from "../WishList";
import type { WishContextLocator, WishlistConfigResponse } from "@shared/wishlist";
import { useEffect } from "react";

const mocks = vi.hoisted(() => ({ request: vi.fn(), identity: { userId: "u1", isAuthed: true } }));
vi.mock("@/lib/queryClient", async () => {
  const real = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...real, apiRequest: (...args: unknown[]) => mocks.request(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: mocks.identity }) }));

const response = (data: unknown) => ({ json: async () => data }) as Response;
const config = (surface: WishContextLocator["surface"], enabled = true): WishlistConfigResponse => ({
  enabled, readOnly: false,
  context: {
    userId: mocks.identity.userId, surface, profileCode: surface === "partner" ? "partner" : "capavate",
    activeRoleCode: surface, scopeType: surface === "founder" ? "company" : surface === "partner" ? "partner" : "user",
    companyId: surface === "founder" ? "coA" : null, partnerId: surface === "partner" ? "pa1" : null,
    submissionKind: "user",
  },
  profile: surface === "partner" ? "partner" : "capavate",
  taxonomyVersion: 1, topicsUnavailable: false,
  topics: [{ code: "primary", label: "Build my portfolio", group: "primary", order: 1 },
    { code: "extended", label: "Invite my team", group: "extended", order: 2 }],
  importance: ["nice_to_have", "important", "essential"],
});
let currentConfig = config("founder");
let post: (body: unknown) => Promise<Response>;
let client: QueryClient;
let unrelatedMounts = 0;
const path = { surface: "founder", companyId: "coA" } as WishContextLocator;
function UnrelatedForm() {
  useEffect(() => { unrelatedMounts++; }, []);
  return <label>Unrelated unsaved form<input aria-label="Unrelated unsaved form" defaultValue="" /></label>;
}

function mount(locator = path, contextReady = true, recovery: { contextError?: boolean; onRetryContext?: () => void } = {}) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const body = (loc: WishContextLocator, ready: boolean) => (
    <QueryClientProvider client={client}>
      <WishListProvider locator={loc} sourceRouteKey={`${loc.surface}.workspace`} product={loc.surface === "partner" ? "partner" : "founder"} contextReady={ready} {...recovery}>
        <WishListLauncher /><WishListLauncher /><UnrelatedForm />
      </WishListProvider>
    </QueryClientProvider>
  );
  const mounted = render(body(locator, contextReady));
  return { ...mounted, rerenderAt: (loc: WishContextLocator, ready = true) => mounted.rerender(body(loc, ready)) };
}

beforeEach(() => {
  unrelatedMounts = 0;
  mocks.identity.userId = "u1";
  currentConfig = config("founder");
  post = async () => response({ id: "w1", status: "received", created_at: "2026-09-28T00:00:00Z", replayed: false });
  mocks.request.mockReset().mockImplementation((method: string, url: string, body: unknown) => {
    if (method === "GET" && url.startsWith("/api/feedback/wishlist/config")) return Promise.resolve(response(currentConfig));
    if (method === "POST") return post(body);
    throw new Error(`Unexpected ${method} ${url}`);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Wish List shell dialog (DOM/network mocks, not DB authorization proof)", () => {
  it("two launchers share only one dialog; OFF has no form or POST", async () => {
    currentConfig = config("founder", false);
    mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    expect(await screen.findByText("Wish List is not yet enabled for submissions.")).toBeTruthy();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Send wish" })).toBeNull();
    expect(mocks.request.mock.calls.filter(([m]) => m === "POST")).toHaveLength(0);
  });

  it("partner copy and optional selection: deselect, extended summary, text-only send", async () => {
    currentConfig = config("partner");
    mount({ surface: "partner" });
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    expect(await screen.findByText("What would help your team most?")).toBeTruthy();
    // The heading is present while the guarded config request is still pending.
    // Wait for the actual DB-option fixture rather than assuming heading = form ready.
    await screen.findByRole("button", { name: "Build my portfolio" });
    fireEvent.click(screen.getByRole("button", { name: "Build my portfolio" }));
    expect(screen.getByRole("button", { name: "Build my portfolio" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Build my portfolio" }));
    fireEvent.click(screen.getByRole("button", { name: "More topics" }));
    fireEvent.click(screen.getByRole("button", { name: "Invite my team" }));
    fireEvent.click(screen.getByRole("button", { name: "More topics" }));
    expect(screen.getByText("Selected: Invite my team")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "More topics" }));
    fireEvent.click(screen.getByRole("button", { name: "Invite my team" }));
    fireEvent.change(screen.getByLabelText("Your wish (required)"), { target: { value: "  Better search 🔎  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    await waitFor(() => expect(mocks.request.mock.calls.some(([m]) => m === "POST")).toBe(true));
    const call = mocks.request.mock.calls.find(([m]) => m === "POST");
    expect(call[2]).toMatchObject({ expected_user_id: "u1", wish: "Better search 🔎", topic_code: null, importance_code: null,
      context_locator: { surface: "partner", partnerId: "pa1" } });
    expect(screen.getByText(/Your wish has been received/)).toBeTruthy();
  });

  it("ambiguous 5xx retains exact key/body even when configuration switches OFF", async () => {
    const view = mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.change(await screen.findByLabelText("Your wish (required)"), { target: { value: "immutable wish" } });
    post = async () => { throw new ApiError(503, "Unavailable", "WISH_UNAVAILABLE", null); };
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    const retry = await screen.findByRole("button", { name: "Retry same wish" });
    const first = mocks.request.mock.calls.find(([m]) => m === "POST");
    expect(first[3]["Idempotency-Key"]).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
    currentConfig = config("founder", false);
    await client.invalidateQueries({ queryKey: ["wishlist-config"] });
    view.rerenderAt(path, false);
    expect(screen.getByRole("button", { name: "Retry same wish" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send wish" })).toBeNull();
    post = async () => response({ id: "w1", status: "received", created_at: "2026-09-28T00:00:00Z", replayed: true });
    fireEvent.click(retry);
    await waitFor(() => expect(mocks.request.mock.calls.filter(([m]) => m === "POST")).toHaveLength(2));
    const second = mocks.request.mock.calls.filter(([m]) => m === "POST")[1];
    expect(second[2]).toEqual(first[2]);
    expect(second[3]).toEqual(first[3]);
  });

  it("rejects a config for user B while auth/me still identifies user A, with no POST", async () => {
    currentConfig = { ...config("founder"), context: { ...config("founder").context, userId: "uB" } };
    mount();
    const refresh = vi.spyOn(client, "invalidateQueries");
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    expect(await screen.findByText("Your session changed. Reopen the Wish List to continue.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send wish" })).toBeNull();
    await waitFor(() => expect(refresh).toHaveBeenCalledWith({ queryKey: ["/api/auth/me"] }));
    expect(mocks.request.mock.calls.filter(([m]) => m === "POST")).toHaveLength(0);
  });

  it("clears an existing draft when config starts identifying another user", async () => {
    mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.change(await screen.findByLabelText("Your wish (required)"), { target: { value: "uA private draft" } });
    currentConfig = { ...config("founder"), context: { ...config("founder").context, userId: "uB" } };
    await client.invalidateQueries({ queryKey: ["wishlist-config"] });
    expect(await screen.findByText("Your session changed. Reopen the Wish List to continue.")).toBeTruthy();
    currentConfig = config("founder");
    await client.invalidateQueries({ queryKey: ["wishlist-config"] });
    await waitFor(() => expect((screen.getByLabelText("Your wish (required)") as HTMLTextAreaElement).value).toBe(""));
    expect(mocks.request.mock.calls.filter(([m]) => m === "POST")).toHaveLength(0);
  });

  it("a stale-session 403 on frozen retry clears the attempt and prevents any new send", async () => {
    mount();
    const refresh = vi.spyOn(client, "invalidateQueries");
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.change(await screen.findByLabelText("Your wish (required)"), { target: { value: "Old session wish" } });
    post = async () => { throw new ApiError(503, "Unavailable", "WISH_UNAVAILABLE", null); };
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    const retry = await screen.findByRole("button", { name: "Retry same wish" });
    const original = mocks.request.mock.calls.find(([m]) => m === "POST");
    post = async () => { throw new ApiError(403, "Your session changed.", "WISH_SESSION_CHANGED", null); };
    fireEvent.click(retry);
    expect(await screen.findByText("Your session changed. Reopen the Wish List to continue.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry same wish" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Send wish" })).toBeNull();
    const posts = mocks.request.mock.calls.filter(([m]) => m === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[1][2]).toEqual(original[2]);
    expect(posts[1][3]).toEqual(original[3]);
    await waitFor(() => expect(refresh).toHaveBeenCalledWith({ queryKey: ["/api/auth/me"] }));
  });

  it("a malformed HTTP-200 receipt is uncertain, not a success confirmation", async () => {
    mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.change(await screen.findByLabelText("Your wish (required)"), { target: { value: "Require genuine acknowledgement" } });
    post = async () => response({ status: "received", replayed: false });
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    expect(await screen.findByRole("button", { name: "Retry same wish" })).toBeTruthy();
    expect(screen.queryByText(/Your wish has been received/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Send wish" })).toBeNull();
  });

  it("definitive 4xx releases the frozen attempt so an edited wish gets a new key", async () => {
    mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.change(await screen.findByLabelText("Your wish (required)"), { target: { value: "First wish" } });
    post = async () => { throw new ApiError(429, "Please wait a moment before sending another wish.", "WISH_RATE_LIMITED", null); };
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    expect(await screen.findByText("Please wait a moment before sending another wish.")).toBeTruthy();
    const first = mocks.request.mock.calls.find(([m]) => m === "POST");
    fireEvent.change(screen.getByLabelText("Your wish (required)"), { target: { value: "Revised wish" } });
    post = async () => response({ id: "w2", status: "received", created_at: "2026-09-28T00:00:00Z", replayed: false });
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    await waitFor(() => expect(mocks.request.mock.calls.filter(([m]) => m === "POST")).toHaveLength(2));
    const second = mocks.request.mock.calls.filter(([m]) => m === "POST")[1];
    expect(second[2].wish).toBe("Revised wish");
    expect(second[3]["Idempotency-Key"]).not.toBe(first[3]["Idempotency-Key"]);
  });

  it("topics outage allows text-only", async () => {
    currentConfig = { ...config("founder"), topics: null, topicsUnavailable: true };
    mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    expect(await screen.findByText("Topics unavailable; you can still send your wish.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Your wish (required)"), { target: { value: "Plain text" } });
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    await waitFor(() => expect(mocks.request.mock.calls.find(([m]) => m === "POST")?.[2].topic_code).toBeNull());
  });

  it("switches verified identity/company without showing the old draft or old completion", async () => {
    const view = mount();
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.change(await screen.findByLabelText("Your wish (required)"), { target: { value: "Company A wish" } });
    let settle!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => { settle = resolve; });
    post = () => pending;
    fireEvent.click(screen.getByRole("button", { name: "Send wish" }));
    const oldBody = mocks.request.mock.calls.find(([m]) => m === "POST")[2];
    expect(oldBody.context_locator.companyId).toBe("coA");
    currentConfig = { ...config("founder"), context: { ...config("founder").context, companyId: "coB" } };
    view.rerenderAt({ surface: "founder", companyId: "coB" });
    expect(unrelatedMounts).toBe(1);
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    expect((await screen.findByLabelText("Your wish (required)") as HTMLTextAreaElement).value).toBe("");
    settle(response({ id: "old", status: "received", created_at: "2026-09-28T00:00:00Z", replayed: false }));
    await Promise.resolve();
    expect(screen.queryByText(/Your wish has been received/)).toBeNull();
    view.rerenderAt({ surface: "founder", companyId: "coB" }, false);
    expect(await screen.findByText(/Checking your workspace/)).toBeTruthy();
  });

  it("keeps unrelated unsaved shell controls mounted on a company switch", async () => {
    const view = mount();
    const input = screen.getByLabelText("Unrelated unsaved form") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "keep this draft" } });
    view.rerenderAt({ surface: "founder", companyId: "coB" });
    expect(screen.getByLabelText("Unrelated unsaved form")).toBe(input);
    expect(input.value).toBe("keep this draft");
    expect(unrelatedMounts).toBe(1);
  });

  it("fails closed while company context is unconfirmed", async () => {
    mount(path, false);
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    expect(await screen.findByText(/Checking your workspace/)).toBeTruthy();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("offers workspace recovery on a failed lookup without allowing a submission", async () => {
    const retry = vi.fn();
    mount(path, false, { contextError: true, onRetryContext: retry });
    fireEvent.click(screen.getAllByRole("button", { name: "Wish List" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Retry workspace" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Your wish (required)")).toBeNull();
    expect(mocks.request).not.toHaveBeenCalled();
  });
});
