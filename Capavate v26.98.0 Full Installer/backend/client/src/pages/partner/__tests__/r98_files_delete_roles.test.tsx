/**
 * Release 26.98.0, wave 4 part A, item S13: the Delete button on Files is shown to the two roles the server
 * accepts a delete from, a managing partner and an associate, and to nobody else.
 *
 * Every request is answered by a stand-in `fetch` with a real `Response`. Nothing is asked of a live server.
 * The server's side of the same rule is held by `server/__tests__/r98_files_delete_server.test.ts`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/files", vi.fn()],
    useRoute: () => [false, {}],
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/role", () => ({ useRole: () => ({ role: null, setRole: vi.fn() }), RoleProvider: ({ children }: { children?: React.ReactNode }) => children }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> };
});

import PartnerFiles from "../PartnerFiles";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const FILES = [
  { id: "f_1", fileName: "deck.pdf", mimeType: "application/pdf", sizeBytes: 200, uploadedAt: "2026-10-01T00:00:00Z", hasBytes: true },
  { id: "f_2", fileName: "terms.pdf", mimeType: "application/pdf", sizeBytes: 300, uploadedAt: "2026-10-02T00:00:00Z", hasBytes: true },
];
/** The roles the delete route accepts: `assertSubRole("managing_partner", "associate")`, server/partnerTasksFilesRoutes.ts. */
const SERVER_ACCEPTS = ["managing_partner", "associate"];

let subRole = "managing_partner";
let listed = FILES;
let filesAnswer: () => Response | Promise<Response>;
let calls: Array<{ url: string; method: string }> = [];
let confirmSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  toastSpy.mockReset();
  calls = [];
  subRole = "managing_partner";
  listed = FILES;
  filesAnswer = () => json(200, { files: listed });
  confirmSpy = vi.fn(() => true);
  vi.stubGlobal("confirm", confirmSpy);
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method });
    if (u.includes("/api/guidance")) return json(200, { ok: true, records: {}, missing: [] });
    if (u.includes("/api/partner/me/agreement")) return json(200, { signedCurrent: true, canSign: false, state: "current" });
    if (u.startsWith("/api/partner/me/files/") && method === "DELETE") {
      const id = u.slice("/api/partner/me/files/".length);
      const file = listed.find((f) => f.id === id);
      listed = listed.filter((f) => f.id !== id);
      return json(200, { file });
    }
    if (u.startsWith("/api/partner/me/files")) return filesAnswer();
    if (u === "/api/partner/me") {
      return json(200, { partnerId: "p_r98", tier: "builder", subRole, status: "active", identity: { userId: "u_r98", email: "pat@example.com", name: "Pat" } });
    }
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerFiles /></QueryClientProvider>);
}
const deletes = () => calls.filter((c) => c.method === "DELETE");

describe("Files: who is shown the Delete button", () => {
  it("an associate sees the button on each file, and a press sends the DELETE after the browser's question is accepted", async () => {
    subRole = "associate";
    draw();
    const button = (await screen.findByTestId("file-delete-f_1")) as HTMLButtonElement;
    expect(button.textContent).toBe("Delete");
    expect(button.disabled).toBe(false);
    expect(screen.getByTestId("file-delete-f_2")).toBeTruthy();

    /* The question is declined: nothing is sent and the file stays. */
    confirmSpy.mockReturnValueOnce(false);
    fireEvent.click(button);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(String(confirmSpy.mock.calls[0][0])).toContain("deck.pdf");
    expect(deletes()).toEqual([]);
    expect(screen.getByTestId("file-delete-f_1")).toBeTruthy();

    /* The question is accepted: one DELETE for that file, and the file leaves the list while the other stays. */
    fireEvent.click(screen.getByTestId("file-delete-f_1"));
    expect(confirmSpy).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(deletes()).toEqual([{ url: "/api/partner/me/files/f_1", method: "DELETE" }]));
    await waitFor(() => expect(screen.queryByTestId("file-delete-f_1")).toBeNull());
    expect(screen.queryByTestId("partner-file-f_1")).toBeNull();
    expect(screen.queryByTestId("file-view-f_1")).toBeNull();
    expect(screen.getByTestId("partner-file-f_2")).toBeTruthy();
    expect(screen.getByTestId("file-delete-f_2")).toBeTruthy();
    expect(screen.getByTestId("file-view-f_2")).toBeTruthy();
  });

  it("a managing partner sees the button, as before", async () => {
    subRole = "managing_partner";
    draw();
    expect(((await screen.findByTestId("file-delete-f_1")) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("file-delete-f_2")).toBeTruthy();
    fireEvent.click(screen.getByTestId("file-delete-f_2"));
    await waitFor(() => expect(deletes()).toEqual([{ url: "/api/partner/me/files/f_2", method: "DELETE" }]));
  });

  for (const role of ["bd", "analyst", "viewer"]) {
    it(`${role === "bd" ? "a business developer" : role === "analyst" ? "an analyst" : "a viewer"} does not see the button, and can still open each file`, async () => {
      expect(SERVER_ACCEPTS).not.toContain(role);
      subRole = role;
      draw();
      const view = (await screen.findByTestId("file-view-f_1")) as HTMLButtonElement;
      expect(view.disabled).toBe(false);
      expect(screen.getByTestId("file-view-f_2")).toBeTruthy();
      expect(screen.queryByTestId("file-delete-f_1")).toBeNull();
      expect(screen.queryByTestId("file-delete-f_2")).toBeNull();
      expect(document.body.textContent ?? "").not.toContain("Delete");
      expect(deletes()).toEqual([]);
    });
  }

  it("when the list cannot be read, the page shows that the read failed and draws no Delete button", async () => {
    subRole = "associate";
    filesAnswer = () => json(500, { error: "INTERNAL" });
    draw();
    expect(await screen.findByTestId("files-error")).toBeTruthy();
    expect(document.querySelector('[data-testid^="file-delete-"]')).toBeNull();
    expect(deletes()).toEqual([]);
  });
});
