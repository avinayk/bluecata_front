/**
 * Collective registration W3 (3.5) — the Collective Settings switch says exactly what it
 * gates (investor membership applications; company applications to present are not read
 * against it — see server/collectiveAppStore.ts vs server/founderCollectiveApplyStore.ts),
 * and the page discloses, from the chapters table, where approval places every member.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/* jsdom has no ResizeObserver; the Radix Switch on this page needs one. */
class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;

let settingsBody: unknown;
let putBody: unknown;
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
  return { ...actual, apiRequest: async (m: string, url: string) => (url.startsWith("/api/admin/collective-settings") ? json(m === "PUT" && putBody !== undefined ? putBody : settingsBody) : json({})) };
});

import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CollectiveSettings from "../CollectiveSettings";

const SETTINGS = { applicationsOpen: true, membershipHeadline: "h", membershipBlurb: "b", supportEmail: "s@example.test", internalNote: "" };
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><CollectiveSettings /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
afterEach(() => { cleanup(); putBody = undefined; });

describe("Collective registration W3 — settings page", () => {
  it("labels the switch as investor membership applications and names the default chapter", async () => {
    settingsBody = { ok: true, settings: SETTINGS, defaultChapter: { id: "chap_keiretsu_canada", name: "Keiretsu Forum Canada", status: "active", readable: true } };
    mount();
    expect(await screen.findByText("Investor membership applications open")).toBeTruthy();
    expect(document.body.textContent).not.toContain("accepting new founder applications");
    expect(document.body.textContent).toContain("Company applications to present are not controlled by this switch");
    const note = screen.getByTestId("text-default-chapter");
    expect(note.textContent).toContain("New members without an existing active chapter are placed in the default chapter, Keiretsu Forum Canada");
    expect(note.textContent).toContain("Existing active chapter placement is retained");
    expect(note.textContent).toContain("approval itself charges nothing");
  });

  it("says when the default chapter row is missing or could not be read, never inventing a name", async () => {
    settingsBody = { ok: true, settings: SETTINGS, defaultChapter: { id: "chap_keiretsu_canada", name: null, status: null, readable: true } };
    mount();
    expect((await screen.findByTestId("text-default-chapter")).textContent).toContain("no chapter row with that id exists — an approval that needs this default chapter cannot complete until its row exists");
    cleanup();
    settingsBody = { ok: true, settings: SETTINGS, defaultChapter: { id: "chap_keiretsu_canada", name: null, status: null, readable: false } };
    mount();
    expect((await screen.findByTestId("text-default-chapter")).textContent).toContain("its name could not be read right now");
  });

  it("after a save the default chapter stays on screen — from the PUT body, or from the GET if an older server omits it", async () => {
    const chapter = { id: "chap_keiretsu_canada", name: "Keiretsu Forum Canada", status: "active", readable: true };
    settingsBody = { ok: true, settings: SETTINGS, defaultChapter: chapter };
    putBody = { ok: true, settings: { ...SETTINGS, membershipHeadline: "changed" }, defaultChapter: chapter };
    mount();
    expect((await screen.findByTestId("text-default-chapter")).textContent).toContain("Keiretsu Forum Canada");
    fireEvent.click(screen.getByTestId("save-collective-settings-btn"));
    await waitFor(() => expect(screen.getByTestId("text-default-chapter").textContent).toContain("Keiretsu Forum Canada"));
    cleanup();
    putBody = { ok: true, settings: SETTINGS };
    mount();
    expect((await screen.findByTestId("text-default-chapter")).textContent).toContain("Keiretsu Forum Canada");
    fireEvent.click(screen.getByTestId("save-collective-settings-btn"));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId("text-default-chapter").textContent).toContain("Keiretsu Forum Canada");
    expect(screen.getByTestId("text-default-chapter").textContent).not.toContain("could not be determined");
  });
});
