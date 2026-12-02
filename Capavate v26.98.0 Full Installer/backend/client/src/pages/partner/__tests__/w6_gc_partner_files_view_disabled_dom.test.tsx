/**
 * Wave 6 · CP-04 (LD-W6-35) · a file recorded before file storage existed cannot be opened, and the page says why.
 * `hasBytes: false` → View is disabled, described by the reason line; `hasBytes: true` → View is enabled, no reason.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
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
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});

const IDENTITY_OK = {
  partnerId: "ac_partner_w6_gc", tier: "builder", subRole: "managing_partner", status: "active",
  identity: { userId: "u_w6_gc_mp", email: "mp@example.com", name: "MP" },
};
const FILES = [
  { id: "f_old", fileName: "old-deck.pdf", mimeType: "application/pdf", sizeBytes: 100, uploadedAt: "2026-01-01T00:00:00Z", hasBytes: false },
  { id: "f_new", fileName: "new-deck.pdf", mimeType: "application/pdf", sizeBytes: 200, uploadedAt: "2026-10-01T00:00:00Z", hasBytes: true },
];
const jsonRes = (status: number, body: unknown) => {
  const text = JSON.stringify(body);
  return { ok: status < 400, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => jsonRes(status, body) } as unknown as Response;
};
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
  const u = String(input);
  if (u === "/api/partner/me") return jsonRes(200, IDENTITY_OK);
  if (u.startsWith("/api/partner/me/files")) return jsonRes(200, { files: FILES });
  return jsonRes(200, { ok: true });
}));

import PartnerFiles from "../PartnerFiles";

afterEach(() => cleanup());

describe("CP-04 · View on a file with no stored copy", () => {
  it("is disabled with the reason when hasBytes is false, and enabled without it when hasBytes is true", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><PartnerFiles /></QueryClientProvider>);
    const oldView = (await screen.findByTestId("file-view-f_old")) as HTMLButtonElement;
    expect(oldView.disabled).toBe(true);
    expect(oldView.getAttribute("aria-describedby")).toBe("file-view-disabled-reason-f_old");
    const reason = screen.getByTestId("file-view-disabled-reason-f_old");
    expect(reason.id).toBe("file-view-disabled-reason-f_old");
    expect(reason.textContent?.trim()).toBe("This file was recorded before file storage was added, so there is no copy to open.");
    expect(screen.getByTestId("file-no-bytes-f_old").textContent?.trim()).toBe("metadata only");

    const newView = screen.getByTestId("file-view-f_new") as HTMLButtonElement;
    expect(newView.disabled).toBe(false);
    expect(newView.hasAttribute("aria-describedby")).toBe(false);
    expect(screen.queryByTestId("file-view-disabled-reason-f_new")).toBeNull();
  });
});
