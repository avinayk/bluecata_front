import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { ApiError, queryClient } from "@/lib/queryClient";

const active = vi.hoisted(() => ({ companyId: "co_s2b1" }));
const toast = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => active.companyId,
  useActiveCompany: () => ({ data: { activeCompanyId: active.companyId }, isLoading: false, isError: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return { ...actual, useLocation: () => ["/founder/dataroom", () => {}], Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> };
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
import Dataroom from "../Dataroom";

const FOLDER = "folder_s2b1";
const INVESTOR = "u_s2b1";
const permission = { investorId: INVESTOR, folderId: FOLDER, view: true, download: false };
function response(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as Response;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
function wire(post: (body: unknown) => Promise<unknown>, permRows: unknown[] = []) {
  api.mockReset();
  api.mockImplementation(async (...args: unknown[]) => {
    const method = args[0];
    const url = args.find(a => typeof a === "string" && a.startsWith("/api/")) as string | undefined;
    if (url?.startsWith("/api/founder/dataroom/permissions") && method === "POST")
      return response(await post(args[2]));
    if (url?.startsWith("/api/founder/dataroom/permissions")) return response(permRows);
    if (url?.startsWith("/api/founder/dataroom/folders"))
      return response([{ id: FOLDER, companyId: active.companyId, name: "Legal", parentId: null }]);
    if (url?.startsWith("/api/founder/investor-crm"))
      return response([{ investorId: INVESTOR, name: "Casey", firmName: "Casey Capital" }]);
    if (url?.startsWith("/api/founder/dataroom/events")) return response([]);
    if (url?.startsWith("/api/founder/dataroom/engagement"))
      return response({ topDocs: [], allDocs: [], investors: [] });
    return response([]);
  });
}
function mount(qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  return { qc, ...render(<QueryClientProvider client={qc}><RoleProvider><Dataroom /></RoleProvider></QueryClientProvider>) };
}
async function permissionSwitch(container: HTMLElement) {
  const tab = await waitFor(() => {
    const el = container.querySelector('[data-testid="tab-permissions"]') as HTMLElement;
    expect(el).toBeTruthy();
    return el;
  });
  fireEvent.pointerDown(tab, { button: 0, ctrlKey: false });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
  return await waitFor(() => {
    const el = container.querySelector(`[data-testid="switch-view-${INVESTOR}-${FOLDER}"]`) as HTMLElement;
    expect(el).toBeTruthy();
    return el;
  });
}
function click(el: HTMLElement) {
  fireEvent.pointerDown(el, { button: 0, ctrlKey: false });
  fireEvent.mouseDown(el, { button: 0, ctrlKey: false });
  fireEvent.click(el);
}
beforeEach(() => { active.companyId = "co_s2b1"; toast.mockReset(); });
afterEach(() => { cleanup(); queryClient.clear(); vi.restoreAllMocks(); });

describe("S2B-1 founder permission acknowledgement", () => {
  it("accepts exact durable success without inventing an audit warning or optimistic grant", async () => {
    wire(async body => ({ ...body as object, audit: "recorded", platformAudit: "recorded" }));
    const m = mount();
    const sw = await permissionSwitch(m.container);
    click(sw);
    await waitFor(() => expect(api.mock.calls.filter(c => c[0] === "POST" && String(c[1]).includes("/permissions")).length).toBe(1));
    await waitFor(() => expect(sw.hasAttribute("disabled")).toBe(false));
    expect(m.container.querySelector('[data-testid="permission-save-feedback"]')).toBeNull();
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(api.mock.calls.find(c => c[0] === "POST" && String(c[1]).includes("/permissions"))?.[2]).toEqual(permission);
  });

  for (const failed of ["audit", "platformAudit"] as const) {
    it(`shows persistent warning and accessible toast for ${failed} failure without declaring write failure`, async () => {
      wire(async body => ({ ...body as object, audit: "recorded", platformAudit: "recorded", [failed]: "failed" }), [
        { ...permission, view: true },
      ]);
      const m = mount();
      const sw = await permissionSwitch(m.container);
      click(sw);
      const warning = await waitFor(() => {
        const el = m.container.querySelector('[data-testid="permission-save-feedback"]');
        expect(el).toBeTruthy();
        return el!;
      });
      expect(warning.getAttribute("role")).toBe("alert");
      expect(warning.textContent).toContain("Permission saved; audit recording incomplete");
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Permission saved; audit recording incomplete" }));
      expect(sw.getAttribute("aria-checked")).toBe("true");
    });
  }

  for (const variant of ["missing_audit", "wrong_echo", "network", "server"] as const) {
    it(`marks ${variant} unknown, does not automatically repost, and retains server state`, async () => {
      wire(async body => {
        if (variant === "network") throw new Error("private network details");
        if (variant === "server") throw new ApiError(503, "private SQL details", null, { ok: false });
        return variant === "wrong_echo"
          ? { ...body as object, folderId: "wrong_folder", audit: "recorded", platformAudit: "recorded" }
          : { ...body as object, platformAudit: "not_attempted" };
      });
      const m = mount();
      const sw = await permissionSwitch(m.container);
      click(sw);
      const warning = await waitFor(() => {
        const el = m.container.querySelector('[data-testid="permission-save-feedback"]');
        expect(el).toBeTruthy();
        return el!;
      });
      expect(warning.textContent).toContain("outcome could not be confirmed");
      expect(warning.textContent).not.toMatch(/private|not saved/i);
      expect(sw.getAttribute("aria-checked")).toBe("false");
      expect(api.mock.calls.filter(c => c[0] === "POST" && String(c[1]).includes("/permissions"))).toHaveLength(1);
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Permission outcome unknown" }));
    });
  }

  it("distinguishes known refusal without leaking server details", async () => {
    wire(async () => { throw new ApiError(409, "sensitive SQL conflict", null, { ok: false }); });
    const m = mount();
    click(await permissionSwitch(m.container));
    await waitFor(() => expect(m.container.querySelector('[data-testid="permission-save-feedback"]')).toBeTruthy());
    expect(m.container.textContent).toContain("permission change was refused");
    expect(m.container.textContent).not.toContain("sensitive SQL");
  });

  it("blocks same-tick repeated toggles while pending; late response does not warn a different company", async () => {
    const pending = deferred<unknown>();
    wire(async () => pending.promise);
    const m = mount();
    const sw = await permissionSwitch(m.container);
    click(sw);
    click(sw);
    await waitFor(() => expect(sw.hasAttribute("disabled")).toBe(true));
    expect(api.mock.calls.filter(c => c[0] === "POST" && String(c[1]).includes("/permissions"))).toHaveLength(1);
    active.companyId = "co_other";
    m.rerender(<QueryClientProvider client={m.qc}><RoleProvider><Dataroom /></RoleProvider></QueryClientProvider>);
    pending.resolve({ ...permission, audit: "failed", platformAudit: "failed" });
    await waitFor(() => expect(m.container.querySelector('[data-testid="permission-save-feedback"]')).toBeNull());
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Permission saved; audit recording incomplete" }));
  });

  it("uses the actual shared query client: no second write before DB refresh, then download posts paired flags", async () => {
    queryClient.clear();
    const fresh = deferred<unknown[]>();
    wire(async body => ({ ...body as object, audit: "recorded", platformAudit: "recorded" }));
    const original = api.getMockImplementation()!;
    let permissionReads = 0;
    api.mockImplementation(async (...args: unknown[]) => {
      if (args[0] === "GET" && String(args[1]).startsWith("/api/founder/dataroom/permissions")) {
        permissionReads += 1;
        if (permissionReads === 2) return response(await fresh.promise);
      }
      return original(...args);
    });
    const m = mount(queryClient);
    const sw = await permissionSwitch(m.container);
    click(sw);
    await waitFor(() => expect(permissionReads).toBeGreaterThanOrEqual(2));
    expect(sw.hasAttribute("disabled")).toBe(true);
    click(sw);
    expect(api.mock.calls.filter(c => c[0] === "POST" && String(c[1]).includes("/permissions"))).toHaveLength(1);
    fresh.resolve([{ ...permission }]);
    await waitFor(() => {
      expect(sw.hasAttribute("disabled")).toBe(false);
      expect(sw.getAttribute("aria-checked")).toBe("true");
    });
    const download = m.container.querySelector(`[data-testid="switch-download-${INVESTOR}-${FOLDER}"]`) as HTMLElement;
    expect(download.hasAttribute("disabled")).toBe(false);
    click(download);
    await waitFor(() => expect(api.mock.calls.filter(c => c[0] === "POST" && String(c[1]).includes("/permissions"))).toHaveLength(2));
    const second = api.mock.calls.filter(c => c[0] === "POST" && String(c[1]).includes("/permissions"))[1];
    expect(second[2]).toEqual({ ...permission, view: true, download: true });
  });
});
