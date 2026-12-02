/**
 * MSPV Wave 1 · G5 · W1-18 · the Administration tab shell: the nine-panel rail,
 * the slot mount contract, the empty state from a guidance record, the tab
 * key and its mount in SpvDetailTabs.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";
import AdministrationTabShell, { ADMIN_INTRO_KEY, ADMIN_PANEL_LATER_KEY, ADMIN_PANEL_RAIL } from "../AdministrationTabShell";
import { ADMIN_PANEL_SLOTS, PANEL_WRITE_CAPABILITY, panelCan, type AdminPanelProps } from "../adminPanelSlots";

const read = vi.hoisted(() => ({ fail: false, capabilities: null as string[] | null, capabilitiesFail: false }));
const INTRO = "Intro words from the record.";
const LATER = "Later words from the record.";
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (url.includes("/capabilities")) {
        if (read.capabilitiesFail) throw new Error("404: not found");
        return { json: async () => ({ role: "sponsor", appointmentId: null, capabilities: read.capabilities ?? [], sponsorOnly: [] }) };
      }
      if (read.fail) throw new Error("503: unavailable");
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const all: Record<string, string> = { "managed.admin.intro": INTRO, "managed.admin.panel_later": LATER };
      const records = Object.fromEntries(
        keys.filter((k) => all[k]).map((k) => [k, { body: all[k], title: null, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]),
      );
      return { json: async () => ({ ok: true, records, missing: keys.filter((k) => !all[k]) }) };
    },
  };
});

afterEach(() => { cleanup(); read.fail = false; read.capabilities = null; read.capabilitiesFail = false; });

const mount = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const Probe = ({ spvId, canWrite }: AdminPanelProps) => <div data-testid="probe">{`${spvId}:${canWrite}`}</div>;
const Other = () => <div data-testid="other">other panel</div>;

describe("rail", () => {
  it("lists the twelve panels in lifecycle order as named buttons (Wave 3 adds Distributions and Wind-down before Operations)", () => {
    mount(<AdministrationTabShell spvId="s1" canWrite slots={{}} />);
    expect(ADMIN_PANEL_RAIL.map((p) => p.key)).toEqual(["checklist", "documents", "closing", "fees", "reports", "filings", "minute_book", "ledger", "tax", "distributions", "wind_down", "operations"]);
    const labels = Array.from(screen.getByTestId("admin-rail").querySelectorAll("button")).map((b) => b.textContent);
    expect(labels).toEqual(["Checklist", "Documents", "Closing", "Fees", "Reports", "Filings", "Minute book", "Ledger", "Tax", "Distributions", "Wind-down", "Operations"]);
    expect(screen.getByRole("navigation", { name: "Administration panels" })).toBeTruthy();
  });

  it("names only slots that are on the rail", () => {
    for (const key of Object.keys(ADMIN_PANEL_SLOTS)) expect(ADMIN_PANEL_RAIL.map((p) => p.key)).toContain(key);
  });
});

describe("panels and the empty state", () => {
  it("shows the first mounted panel, passes it the vehicle, write right and refresh, and switches on click", async () => {
    mount(<AdministrationTabShell spvId="spv_9" canWrite={false} slots={{ closing: Probe, fees: Other }} />);
    expect(screen.getByTestId("probe").textContent).toBe("spv_9:false");
    expect(screen.getByTestId("admin-rail-closing").getAttribute("aria-current")).toBe("page");
    expect(screen.getByTestId("admin-rail-fees").getAttribute("aria-current")).toBeNull();
    fireEvent.click(screen.getByTestId("admin-rail-fees"));
    expect(screen.getByTestId("other")).toBeTruthy();
    expect(screen.queryByTestId("probe")).toBeNull();
    expect(screen.getByTestId("admin-rail-fees").getAttribute("aria-current")).toBe("page");
  });

  it("shows the intro and the later-release line from their records", async () => {
    mount(<AdministrationTabShell spvId="s1" canWrite slots={{ closing: Probe }} />);
    await waitFor(() => expect(screen.getByTestId("admin-intro").textContent).toBe(INTRO));
    fireEvent.click(screen.getByTestId("admin-rail-ledger"));
    await waitFor(() => expect(screen.getByTestId("admin-panel-later").textContent).toBe(LATER));
    expect(screen.queryByTestId("probe")).toBeNull();
  });

  it("shows the unavailable line, and none of its own wording, when the records cannot be read", async () => {
    read.fail = true;
    mount(<AdministrationTabShell spvId="s1" canWrite slots={{}} />);
    await waitFor(() => expect(screen.getByTestId("admin-intro").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    expect(screen.getByTestId("admin-panel-later").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});

describe("write right from the capabilities route", () => {
  const Writes = (p: AdminPanelProps) => <div data-testid="writes">{`${p.canWrite}:${panelCan(p, "marks_approve")}:${panelCan(p, "marks_propose")}`}</div>;

  it("is true only when the presentation flag is true and the panel's capability is held; other capabilities answer through can", async () => {
    read.capabilities = ["closing", "marks_approve"];
    mount(<AdministrationTabShell spvId="s1" canWrite slots={{ closing: Writes }} />);
    await waitFor(() => expect(screen.getByTestId("writes").textContent).toBe("true:true:false"));
  });

  it("is false when the capability is not held, even with the presentation flag true", async () => {
    read.capabilities = ["fees_read"];
    mount(<AdministrationTabShell spvId="s1" canWrite slots={{ closing: Writes }} />);
    await waitFor(() => expect(screen.getByTestId("writes").textContent).toBe("false:false:false"));
  });

  it("is false when the presentation flag is false, even with the capability held", async () => {
    read.capabilities = ["closing"];
    mount(<AdministrationTabShell spvId="s1" canWrite={false} slots={{ closing: Writes }} />);
    await waitFor(() => expect(screen.getByTestId("writes").textContent).toBe("false:false:false"));
  });

  it("the predicate handed to a panel is seat-aware: a read-only seat with every capability cached answers false through can (LD-W4-B35)", async () => {
    read.capabilities = ["closing", "marks_approve", "marks_propose"];
    mount(<AdministrationTabShell spvId="s1" canWrite={false} slots={{ closing: Writes }} />);
    await waitFor(() => expect(screen.getByTestId("writes").textContent).toBe("false:false:false"));
    const shell = readFileSync(resolve(__dirname, "../AdministrationTabShell.tsx"), "utf8");
    expect(shell).toContain("const can = (capability: string): boolean => canWrite && firmCan(capability);");
    expect(shell).toContain("onNavigate={setSelected} can={can} />");
  });

  it("is false when the capabilities read fails", async () => {
    read.capabilitiesFail = true;
    mount(<AdministrationTabShell spvId="s1" canWrite slots={{ closing: Writes }} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId("writes").textContent).toBe("false:false:false");
  });

  it("names a write capability for every rail panel, and panelCan falls back to canWrite outside the shell", () => {
    expect(Object.keys(PANEL_WRITE_CAPABILITY).sort()).toEqual(ADMIN_PANEL_RAIL.map((p) => p.key).sort());
    expect(panelCan({ canWrite: true }, "anything")).toBe(true);
    expect(panelCan({ canWrite: false }, "anything")).toBe(false);
  });
});

describe("tab key, mount and wording", () => {
  const src = (p: string) => readFileSync(resolve(__dirname, "../../../../../..", p), "utf8");

  it("is the managed key before config, mounted once with the vehicle, write right and refresh", () => {
    const tabs = src("client/src/components/partner/SpvDetailTabs.tsx");
    expect(tabs).toMatch(/^\s*"managed",/m);
    expect(tabs.indexOf('"managed",')).toBeLessThan(tabs.indexOf('"config",'));
    expect(tabs).toMatch(/data-testid="spv-tab-managed" data-spv-tab-group="lifecycle">Administration<\/TabsTrigger>/);
    expect(tabs.indexOf('data-testid="spv-tab-managed"')).toBeLessThan(tabs.indexOf('data-testid="spv-tab-config"'));
    /* MSPV D-W3-FR3-1 (Wave 4): the shell receives the managed write flag (managing partner or associate), not the page's wider flag. */
    expect(tabs).toContain("<AdministrationTabShell spvId={spvId} canWrite={canManagedWrite} onChanged={onChanged} vehicleWoundDown={isSpvWoundDown(spv)} />");
  });

  it("has an input record for each key the shell reads, and no exclamation mark or emoji in them", () => {
    const items = JSON.parse(src("scripts/guidance/seed_inputs/wave1/items/W1-18.json")) as Array<{ key: string; body: string; title: string | null; why: string | null }>;
    const keys = items.map((i) => i.key);
    expect(keys).toContain(ADMIN_INTRO_KEY);
    expect(keys).toContain(ADMIN_PANEL_LATER_KEY);
    for (const i of items) for (const t of [i.title, i.body, i.why]) expect(t ?? "").not.toMatch(/!|[\u{1F300}-\u{1FAFF}]/u);
  });
});
