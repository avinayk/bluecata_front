/**
 * MSPV Wave 5 · GC — the Consortium Partner vehicle page (LD-W5-10 to LD-W5-14):
 * the help control, the group switch over the real tab list, the collapsible
 * lessons, the closing progress and "Fix in" buttons, the Administration rail
 * phases and badge, the collapsed disclosure, the header strip and the empty
 * state on the Fees tab.
 *
 * Every read goes through one mocked `apiRequest`; guidance answers only the
 * records named in `state.approved`, as the server answers approved records only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactElement } from "react";
import { CLOSING_ITEM_KEYS } from "@shared/closingItemKeys";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";

const state = vi.hoisted(() => ({
  approved: {} as Record<string, string>,
  routes: {} as Record<string, unknown>,
  failing: [] as string[],
  calls: [] as string[],
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const rq = await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  const answer = (url: string) => {
    state.calls.push(url);
    if (url.startsWith("/api/guidance")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",").filter(Boolean);
      const records = Object.fromEntries(keys.filter((k) => state.approved[k] !== undefined).map((k) => [k, { body: state.approved[k], title: null, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
      return { ok: true, records, missing: keys.filter((k) => state.approved[k] === undefined) };
    }
    const path = url.split("?")[0];
    if (state.failing.some((f) => path.endsWith(f))) throw new Error("503: unavailable");
    for (const [suffix, body] of Object.entries(state.routes)) if (path.endsWith(suffix)) return body;
    throw new Error("404: not found");
  };
  const apiRequest = async (_m: string, url: string) => {
    const body = answer(url);
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
  };
  /* The default reader joins the key into a URL, as the shipped one does. */
  const queryFn = async ({ queryKey }: { queryKey: readonly unknown[] }) => answer(queryKey.join("/"));
  return { ...actual, apiRequest, queryClient: new rq.QueryClient({ defaultOptions: { queries: { retry: false, queryFn } } }) };
});

import { GuidanceHelp } from "@/components/GuidanceHelp";
import { GuidanceEmptyState } from "@/components/GuidanceEmptyState";
import { SpvDetailTabs } from "@/components/partner/SpvDetailTabs";
import TabGroupSwitch, { deriveTabGroups, TAB_GROUP_CAPTIONS } from "@/components/partner/TabGroupSwitch";
import VehicleHeaderStrip, { STRIP_NO_BLOCKING_ITEM, STRIP_NOT_RECORDED } from "@/components/partner/VehicleHeaderStrip";
import { activateTabTrigger, registerVehicleTabNavigator, useVehicleTabNavigator } from "@/components/partner/vehicleTabNavigation";
import { CLOSING_ITEM_TARGETS, closingItemTarget } from "@/components/partner/managed/closingItemTargets";
import { closingEvaluationOf, closingProgress, closingQueryKey } from "@/components/partner/managed/closingQuery";
import ClosingPanel from "@/components/partner/managed/ClosingPanel";
import AdministrationTabShell, { ADMIN_PANEL_RAIL, buildAdminRailItems } from "@/components/partner/managed/AdministrationTabShell";
import { ADMIN_PANEL_SLOTS } from "@/components/partner/managed/adminPanelSlots";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { SpvEduText, splitFirstSentence } from "@/lib/spvEduGuidance";
import { SPV_EDU } from "@/lib/spvEducation";
import { SPV_TAB_KEYS } from "@/components/partner/SpvDetailTabs";

afterEach(() => {
  cleanup();
  state.approved = {};
  state.routes = {};
  state.failing = [];
  state.calls = [];
});

const defaultQueryFn = async ({ queryKey }: { queryKey: readonly unknown[] }) => {
  const { apiRequest } = await import("@/lib/queryClient");
  return (await apiRequest("GET", queryKey.join("/"))).json();
};
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: defaultQueryFn } } });
const mount = (ui: ReactElement, qc = client()) => ({ qc, ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>) });

/* eslint-disable @typescript-eslint/no-explicit-any */
const spvDetail: any = {
  spv: { name: "Northbridge Lumen SPV I, LP", status: "open", jurisdiction: "delaware", lpVisibility: "own_only", closeDate: null, targetRaiseMinor: null, terms: {}, revisionHash: null, updatedAt: null },
  mandate: null, fees: [], subscriptions: [], register: [], deployments: [], distributions: [],
  documents: [], transfers: [], capitalAccounts: [], closeSummary: undefined, legalForm: null,
};
/* eslint-enable @typescript-eslint/no-explicit-any */

const item = (key: string, st: "satisfied" | "blocked" | "not_applicable") => ({ key, guidanceKey: `closing.item.${key}`, state: st, facts: [] });
const closingView = (states: Record<string, "satisfied" | "blocked" | "not_applicable">) => ({
  ok: true, closings: [], officers: [], registers: [],
  evaluation: { ready: Object.values(states).every((s) => s !== "blocked"), items: CLOSING_ITEM_KEYS.map((k) => item(k, states[k] ?? "blocked")), nextSteps: [] },
});

/* ── GuidanceHelp ─────────────────────────────────────────────────────────── */
describe("GuidanceHelp (LD-W5-14)", () => {
  it("renders nothing at all while its record is missing or not approved", async () => {
    const { container } = mount(<div data-testid="host"><GuidanceHelp k="vehicle.header.about" /></div>);
    await waitFor(() => expect(state.calls.some((c) => c.includes("vehicle.header.about"))).toBe(true));
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(screen.getByTestId("host").innerHTML).toBe("");
    expect(container.textContent).not.toContain(GUIDANCE_UNAVAILABLE_TEXT);
  });

  it("renders a focusable button that toggles the approved body, which stays in the DOM", async () => {
    state.approved["vehicle.header.about"] = "The header shows the vehicle's facts.";
    mount(<GuidanceHelp k="vehicle.header.about" label="About this header" />);
    const toggle = await screen.findByTestId("guidance-help-vehicle-header-about-toggle");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("tabindex")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const text = screen.getByTestId("guidance-help-vehicle-header-about-text");
    expect(text.hidden).toBe(true);
    // Post-release fix (15 Nov): the display class follows `open`; a fixed `block` class outranked `[hidden]` in the browser
    expect(text.className.split(" ")).toContain("hidden");
    expect(text.className.split(" ")).not.toContain("block");
    expect(text.textContent).toBe("The header shows the vehicle's facts.");
    expect(toggle.textContent).toBe("About this header");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(text.hidden).toBe(false);
    expect(text.className.split(" ")).toContain("block");
    expect(toggle.getAttribute("aria-controls")).toBe(text.id);
  });
});

describe("GuidanceEmptyState", () => {
  it("renders the literal headline, reason and action over the shipped EmptyState", () => {
    const onClick = vi.fn();
    mount(<GuidanceEmptyState testId="e" headline="Nothing yet" reason="Because." action={{ label: "Add", onClick, testId: "e-add" }} />);
    expect(screen.getByTestId("empty-state-title").textContent).toBe("Nothing yet");
    expect(screen.getByTestId("empty-state-description").textContent).toBe("Because.");
    fireEvent.click(screen.getByTestId("e-add"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

/* ── The group switch over the real tab list ──────────────────────────────── */
describe("TabGroupSwitch inside SpvDetailTabs (LD-W5-10)", () => {
  const mountTabs = (initialTab?: string) => mount(<SpvDetailTabs spvId="spv_c" detail={spvDetail} currency="USD" canWrite onChanged={() => {}} initialTab={initialTab} />);

  it("derives four groups from the triggers' attributes, keeps all 18 triggers mounted and selects the active tab's group", async () => {
    mountTabs();
    const list = screen.getByRole("tablist");
    const triggers = Array.from(list.querySelectorAll('[role="tab"]'));
    expect(triggers.length).toBe(SPV_TAB_KEYS.length);
    expect(triggers.length).toBe(18);
    await waitFor(() => expect(list.getAttribute("data-spv-selected-group")).toBe("vehicle"));
    const groups = deriveTabGroups(list);
    expect(groups.map((g) => g.group)).toEqual(["vehicle", "money", "paperwork", "lifecycle"]);
    expect(groups.map((g) => g.tabs.map((t) => t.value))).toEqual([
      ["overview", "mandate", "fees", "compliance", "config"],
      ["lps", "deployments", "distributions", "transfers"],
      ["documents", "esignature", "k1", "sideletters"],
      ["close", "winddown", "nav", "reach", "managed"],
    ]);
    expect(screen.getByTestId("spv-tab-group-switch-vehicle").textContent).toBe(`${TAB_GROUP_CAPTIONS.vehicle}Overview · Mandate · Fees · Compliance · Configuration`);
    expect(screen.getByTestId("spv-tab-group-switch-vehicle").getAttribute("aria-pressed")).toBe("true");
    /* not tabs: the tablist's tabs are the triggers alone */
    expect(screen.getByTestId("spv-tab-group-switch").querySelectorAll('[role="tab"]').length).toBe(0);
    /* the legend stays mounted, with its role and its text, and is hidden by a class */
    const legend = screen.getByTestId("spv-tab-group-legend");
    expect(legend.getAttribute("role")).toBe("presentation");
    expect(legend.textContent).toBe("The vehicleThe moneyThe paperworkLifecycle");
    expect(legend.className).toContain("spv-tab-group-legend--switched");
  });

  it("choosing a group selects its first trigger; every trigger is still in the DOM", async () => {
    mountTabs();
    await waitFor(() => expect(screen.getByRole("tablist").getAttribute("data-spv-selected-group")).toBe("vehicle"));
    fireEvent.click(screen.getByTestId("spv-tab-group-switch-money"));
    await waitFor(() => expect(screen.getByTestId("spv-tab-lps").getAttribute("aria-selected")).toBe("true"));
    expect(screen.getByRole("tablist").getAttribute("data-spv-selected-group")).toBe("money");
    expect(screen.getByRole("tablist").querySelectorAll('[role="tab"]').length).toBe(18);
  });

  it("opens on the requested initial tab and its group", async () => {
    mountTabs("documents");
    await waitFor(() => expect(screen.getByRole("tablist").getAttribute("data-spv-selected-group")).toBe("paperwork"));
    expect(screen.getByTestId("spv-tab-documents").getAttribute("aria-selected")).toBe("true");
  });

  it("registers its tab selector for the vehicle, so a panel can switch tabs", async () => {
    let nav: ((t: string) => void) | undefined;
    const Probe = () => { nav = useVehicleTabNavigator("spv_c"); return null; };
    mount(<><SpvDetailTabs spvId="spv_c" detail={spvDetail} currency="USD" canWrite onChanged={() => {}} /><Probe /></>);
    await waitFor(() => expect(nav).toBeTypeOf("function"));
    act(() => nav!("config"));
    await waitFor(() => expect(screen.getByTestId("spv-tab-config").getAttribute("aria-selected")).toBe("true"));
    act(() => nav!("not_a_tab"));
    expect(screen.getByTestId("spv-tab-config").getAttribute("aria-selected")).toBe("true");
  });

  it("keeps the vehicle tabs uncontrolled (SPV-BUG-3): tabs are selected through their triggers", () => {
    const src = readFileSync(resolve(process.cwd(), "client/src/components/partner/SpvDetailTabs.tsx"), "utf8");
    expect(src).toMatch(/<Tabs\s+defaultValue=\{initialTab/);
    expect(src).not.toContain("onValueChange");
    expect(activateTabTrigger(null)).toBe(false);
    const disabled = document.createElement("button");
    disabled.setAttribute("data-disabled", "");
    expect(activateTabTrigger(disabled)).toBe(false);
  });

  it("a stylesheet rule in the new file hides the other groups and the legend; the shipped stylesheet is untouched", () => {
    const css = readFileSync(resolve(process.cwd(), "client/src/styles/wave5-vehicle-console.css"), "utf8");
    for (const g of ["vehicle", "money", "paperwork", "lifecycle"]) {
      expect(css).toContain(`[data-spv-selected-group="${g}"] > [data-spv-tab-group]:not([data-spv-tab-group="${g}"])`);
    }
    expect(css).toContain(".spv-tab-group-legend.spv-tab-group-legend--switched { display: none; }");
    expect(readFileSync(resolve(process.cwd(), "client/src/styles/wave-e-partner-colour.css"), "utf8")).not.toContain("data-spv-selected-group");
    expect(readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8")).toContain('@import "./styles/wave5-vehicle-console.css";');
  });

  it("deriveTabGroups lists an uncaptioned group under its own key rather than dropping it", () => {
    const host = document.createElement("div");
    host.innerHTML = '<button role="tab" data-spv-tab-group="other" data-testid="spv-tab-x">X</button>';
    expect(deriveTabGroups(host)).toEqual([{ group: "other", caption: "other", tabs: [{ value: "x", label: "X" }] }]);
    expect(deriveTabGroups(null)).toEqual([]);
  });

  it("renders nothing visible and reports no group when there is no tab list after it", async () => {
    const onGroup = vi.fn();
    mount(<TabGroupSwitch onSelectedGroup={onGroup} />);
    expect(screen.getByTestId("spv-tab-group-switch").children.length).toBe(0);
    expect(onGroup).toHaveBeenLastCalledWith(null);
  });
});

/* ── The Fees tab ─────────────────────────────────────────────────────────── */
describe("Fees tab empty state and help (LD-W5-14)", () => {
  it("shows the empty state with its action beside the shipped 'none' line, and the action opens the fee form", async () => {
    mount(<SpvDetailTabs spvId="spv_f" detail={spvDetail} currency="USD" canWrite onChanged={() => {}} initialTab="fees" />);
    const fees = await screen.findByTestId("spv-detail-fees");
    expect(fees.textContent).toContain("none");
    expect(screen.getByTestId("spv-detail-fees-empty").textContent).toContain("No fee schedule recorded yet");
    expect(screen.queryByTestId("spv-fee-add-panel")).toBeNull();
    fireEvent.click(screen.getByTestId("spv-detail-fees-empty-add"));
    await waitFor(() => expect(screen.getByTestId("spv-fee-add-panel")).toBeTruthy());
    expect(screen.queryByTestId("spv-detail-annual-vehicle-fee-help")).toBeNull();
  });

  it("offers no action to a read-only seat and no empty state when the schedule could not be read", async () => {
    mount(<SpvDetailTabs spvId="spv_g" detail={{ ...spvDetail, feeSummary: { feesUnknown: true } }} currency="USD" canWrite={false} onChanged={() => {}} initialTab="fees" />);
    await screen.findByTestId("spv-detail-fees");
    expect(screen.queryByTestId("spv-detail-fees-empty")).toBeNull();
    cleanup();
    mount(<SpvDetailTabs spvId="spv_h" detail={spvDetail} currency="USD" canWrite={false} onChanged={() => {}} initialTab="fees" />);
    await screen.findByTestId("spv-detail-fees-empty");
    expect(screen.queryByTestId("spv-detail-fees-empty-add")).toBeNull();
  });

  it("shows the annual vehicle fee help once its record is approved", async () => {
    state.approved["fees.platform.annual_vehicle"] = "Each vehicle also owes an annual platform fee.";
    mount(<SpvDetailTabs spvId="spv_i" detail={spvDetail} currency="USD" canWrite onChanged={() => {}} initialTab="fees" />);
    expect((await screen.findByTestId("spv-detail-annual-vehicle-fee-help-text")).textContent).toBe("Each vehicle also owes an annual platform fee.");
  });
});

/* ── Edu as a disclosure ──────────────────────────────────────────────────── */
describe("Edu lessons are collapsible (LD-W5-10)", () => {
  it("splits on the first sentence so the two parts are exactly the body", () => {
    const body = "Fees are set here, e.g. carry. Investors see them. The ledger follows.";
    const parts = splitFirstSentence(body)!;
    expect(parts.first).toBe("Fees are set here, e.g. carry.");
    expect(parts.first + parts.rest).toBe(body);
    expect(splitFirstSentence("One sentence only.")).toBeNull();
  });

  it("renders the first sentence in summary and the full body inside details", async () => {
    state.approved["spv_edu.fees"] = "Fees are what you charge. Carry and management fees are set here.";
    const { container } = mount(<SpvEduText collapsible>{SPV_EDU.fees}</SpvEduText>);
    const details = await screen.findByTestId("spv-edu-details");
    expect(details.tagName).toBe("DETAILS");
    expect(screen.getByTestId("spv-edu-summary").textContent).toBe("Fees are what you charge.");
    expect(details.textContent).toBe("Fees are what you charge. Carry and management fees are set here.");
    expect(container.textContent).toBe("Fees are what you charge. Carry and management fees are set here.");
  });

  it("keeps the unavailable text unchanged and the non-collapsible form unchanged", async () => {
    const { container } = mount(<SpvEduText collapsible>{SPV_EDU.fees}</SpvEduText>);
    await waitFor(() => expect(container.textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    cleanup();
    state.approved["spv_edu.fees"] = "Fees are what you charge. Carry and management fees are set here.";
    const second = mount(<SpvEduText>{SPV_EDU.fees}</SpvEduText>);
    await waitFor(() => expect(second.container.textContent).toBe("Fees are what you charge. Carry and management fees are set here."));
    expect(second.container.querySelector("details")).toBeNull();
  });
});

/* ── Closing: progress, Re-check now, Fix in ──────────────────────────────── */
describe("closing destinations (LD-W5-13)", () => {
  it("every closing item key has a destination, and every destination is mounted", () => {
    expect(Object.keys(CLOSING_ITEM_TARGETS).sort()).toEqual([...CLOSING_ITEM_KEYS].sort());
    for (const key of CLOSING_ITEM_KEYS) {
      const t = closingItemTarget(key)!;
      if (t.kind === "vehicle_tab") expect(SPV_TAB_KEYS).toContain(t.tab);
      if (t.kind === "admin_panel") {
        expect(ADMIN_PANEL_RAIL.map((p) => p.key)).toContain(t.panel);
        expect(ADMIN_PANEL_SLOTS[t.panel]).toBeTruthy();
      }
    }
    /* the administration documents slot is a placeholder and is never a destination */
    expect(Object.values(CLOSING_ITEM_TARGETS).some((t) => t.kind === "admin_panel" && (t.panel as string) === "documents")).toBe(false);
    expect(closingItemTarget("unknown")).toBeNull();
    expect(closingItemTarget("toString")).toBeNull();
  });

  it("the shared read accepts only an evaluation shape, and counts satisfied of applicable", () => {
    expect(closingEvaluationOf({ ok: true, records: {}, missing: [] })).toBeNull();
    expect(closingEvaluationOf(null)).toBeNull();
    expect(closingEvaluationOf({ evaluation: { ready: true, items: [{ key: "a", state: "unavailable" }] } })).toBeNull();
    const ev = closingEvaluationOf(closingView({ subscriptions_resolved: "satisfied", minimum_raise: "not_applicable", ca_classification: "not_applicable" }))!;
    expect(closingProgress(ev)).toEqual({ satisfied: 1, applicable: 9, notApplicable: 2, blocked: 8 });
    expect(closingQueryKey("s")).toEqual(["/api/partner/me/spv", "s", "closing"]);
  });
});

describe("ClosingPanel progress and Fix in buttons", () => {
  const states = { subscriptions_resolved: "satisfied", minimum_raise: "not_applicable", ca_classification: "not_applicable" } as const;

  it("shows satisfied of applicable from the evaluation's item states and a Fix in button on every blocked item only", async () => {
    state.routes["/spv/s1/closing"] = closingView(states);
    const onNavigate = vi.fn();
    const onTab = vi.fn();
    mount(<ClosingPanel spvId="s1" canWrite onNavigate={onNavigate} onNavigateVehicleTab={onTab} />);
    expect((await screen.findByTestId("closing-progress-count")).textContent).toBe("Ready to close: 1 of 9 checks satisfied");
    expect(screen.getByTestId("closing-progress-not-applicable").textContent).toBe("2 not applicable");
    for (const key of CLOSING_ITEM_KEYS) {
      const blocked = !(key in states);
      expect(!!screen.queryByTestId(`closing-fix-${key}`), key).toBe(blocked);
    }
    expect(screen.getByTestId("closing-fix-subscription_agreement").textContent).toBe("Fix in Documents");
    fireEvent.click(screen.getByTestId("closing-fix-funds_confirmed"));
    expect(onTab).toHaveBeenLastCalledWith("lps");
    fireEvent.click(screen.getByTestId("closing-fix-fund_requirements"));
    expect(onTab).toHaveBeenLastCalledWith("lps");
    fireEvent.click(screen.getByTestId("closing-fix-fee_plan_acknowledged"));
    expect(onNavigate).toHaveBeenLastCalledWith("fees");
    const officers = screen.getByTestId("closing-officers");
    const scroll = vi.fn();
    officers.scrollIntoView = scroll;
    fireEvent.click(screen.getByTestId("closing-fix-secretary"));
    expect(scroll).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByTestId("officer-role"));
  });

  it("does not offer a vehicle-tab button outside the vehicle page", async () => {
    state.routes["/spv/s2/closing"] = closingView({});
    mount(<ClosingPanel spvId="s2" canWrite />);
    await screen.findByTestId("closing-progress");
    expect(screen.queryByTestId("closing-fix-subscription_agreement")).toBeNull();
    expect(screen.queryByTestId("closing-fix-fee_plan_acknowledged")).toBeNull();
    expect(screen.getByTestId("closing-fix-secretary")).toBeTruthy();
  });

  it("a closing read with no closings list shows the shipped error text instead of crashing", async () => {
    state.routes["/spv/s9/closing"] = {};
    mount(<ClosingPanel spvId="s9" canWrite />);
    await screen.findByTestId("managed-error");
    expect(screen.queryByTestId("closing-progress")).toBeNull();
  });

  it("Re-check now reads the closing again, and the rail badge on the same key follows", async () => {
    state.routes["/spv/s3/closing"] = closingView({});
    const qc = client();
    mount(<><ClosingPanel spvId="s3" canWrite /></>, qc);
    await screen.findByTestId("closing-progress");
    const before = state.calls.filter((c) => c.endsWith("/spv/s3/closing")).length;
    state.routes["/spv/s3/closing"] = closingView({ subscriptions_resolved: "satisfied" });
    fireEvent.click(screen.getByTestId("closing-recheck-now"));
    await waitFor(() => expect(screen.getByTestId("closing-progress-count").textContent).toBe("Ready to close: 1 of 11 checks satisfied"));
    expect(state.calls.filter((c) => c.endsWith("/spv/s3/closing")).length).toBe(before + 1);
  });
});

/* ── The Administration rail ──────────────────────────────────────────────── */
describe("Administration rail phases and badge (LD-W5-12)", () => {
  it("keeps twelve buttons in shipped order with three non-button phase headings", () => {
    mount(<AdministrationTabShell spvId="s4" canWrite slots={{}} />);
    const rail = screen.getByTestId("admin-rail");
    expect(Array.from(rail.querySelectorAll("button")).map((b) => b.textContent)).toEqual(ADMIN_PANEL_RAIL.map((p) => p.label));
    expect(Array.from(rail.children).map((c) => c.textContent)).toEqual([
      "Prepare", "Checklist", "Documents", "Closing", "Run", "Fees", "Reports", "Filings", "Minute book", "Ledger", "Tax", "Distributions", "End", "Wind-down", "Operations",
    ]);
    expect(buildAdminRailItems().filter((i) => i.kind === "panel").map((i) => (i.kind === "panel" ? i.panel.key : ""))).toEqual(ADMIN_PANEL_RAIL.map((p) => p.key));
  });

  it("shows the Closing readiness badge from the shared read, and nothing when the read fails", async () => {
    state.routes["/spv/s5/closing"] = closingView({ subscriptions_resolved: "satisfied", ca_classification: "not_applicable" });
    mount(<AdministrationTabShell spvId="s5" canWrite slots={{}} />);
    expect((await screen.findByTestId("admin-rail-closing-badge")).textContent).toBe("1 of 10 satisfied");
    expect(screen.getByTestId("admin-rail-closing-badge").tagName).toBe("SPAN");
    cleanup();
    state.failing = ["/spv/s6/closing"];
    mount(<AdministrationTabShell spvId="s6" canWrite slots={{}} />);
    await waitFor(() => expect(state.calls.some((c) => c.endsWith("/spv/s6/closing"))).toBe(true));
    expect(screen.queryByTestId("admin-rail-closing-badge")).toBeNull();
  });

  it("threads the vehicle page's tab selector to the mounted panel", async () => {
    const seen: Array<unknown> = [];
    const Probe = ({ onNavigateVehicleTab }: { onNavigateVehicleTab?: (t: string) => void }) => { seen.push(onNavigateVehicleTab); return <div data-testid="probe" />; };
    const nav = vi.fn();
    const off = registerVehicleTabNavigator("s7", nav);
    mount(<AdministrationTabShell spvId="s7" canWrite slots={{ checklist: Probe }} />);
    await screen.findByTestId("probe");
    const last = seen[seen.length - 1] as (t: string) => void;
    last("documents");
    expect(nav).toHaveBeenCalledWith("documents");
    off();
  });
});

/* ── The collapsed disclosure ─────────────────────────────────────────────── */
describe("DisclosureNotice collapses only after acceptance (LD-W5-10)", () => {
  const payload = (accepted: boolean) => ({ disclosure: { id: "dv1", disclosureKey: "k.x", version: "3", language: "en", jurisdictionCode: null, body: "Full disclosure text.", consentDocumentId: "c1" }, accepted });

  it("an unaccepted version is shown in full with no summary line", async () => {
    state.routes["/api/disclosures/k.x"] = payload(false);
    mount(<DisclosureNotice disclosureKey="k.x" />);
    const root = await screen.findByTestId("disclosure-k.x");
    expect(root.className).not.toContain("disclosure-notice--collapsed");
    expect(screen.queryByTestId("disclosure-summary-k.x")).toBeNull();
  });

  it("an accepted version is collapsed by class with every child still in the DOM, and Show opens it", async () => {
    state.routes["/api/disclosures/k.x"] = payload(true);
    mount(<DisclosureNotice disclosureKey="k.x" />);
    const root = await screen.findByTestId("disclosure-k.x");
    expect(root.className).toContain("disclosure-notice--collapsed");
    expect(root.firstElementChild?.getAttribute("data-testid")).toBe("disclosure-summary-k.x");
    expect(screen.getByTestId("disclosure-summary-k.x").textContent).toBe("Disclosure version 3 accepted.Show");
    expect(screen.getByTestId("disclosure-body-k.x").textContent).toBe("Full disclosure text.");
    expect(screen.getByTestId("disclosure-version-k.x")).toBeTruthy();
    expect(screen.getByTestId("disclosure-accepted-k.x").textContent).toBe("You accepted version 3 of this disclosure.");
    const toggle = screen.getByTestId("disclosure-summary-toggle-k.x");
    fireEvent.click(toggle);
    expect(root.className).not.toContain("disclosure-notice--collapsed");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toBe("Hide");
  });
});

/* ── The header strip ─────────────────────────────────────────────────────── */
describe("VehicleHeaderStrip (LD-W5-10, LD-W5-11)", () => {
  it("renders the vehicle's facts and 'not recorded' for absent ones", async () => {
    state.routes["/managed-tier/preview"] = { managed: null };
    state.routes["/spv/v1/signoffs"] = { signoffs: [{ id: "so1" }] };
    const detail = {
      ...spvDetail,
      spv: { ...spvDetail.spv, targetRaiseMinor: 200_000_000 },
      legalForm: null,
      subscriptions: [{ investorId: "a", commitmentMinor: 500_000, status: "committed" }, { investorId: "b", commitmentMinor: 100, status: "review" }],
      deployments: [{ companyId: "c", amountMinor: 250_000, status: "deployed" }, { companyId: "d", amountMinor: 1, status: "pending" }],
      fees: [{ layer: "gp", feeType: "management", carryPct: null, fixedAmountMinor: 100 }],
    };
    mount(<VehicleHeaderStrip spvId="v1" detail={detail} currency="USD" />);
    expect(screen.getByTestId("vehicle-strip-name").textContent).toBe("Northbridge Lumen SPV I, LP");
    expect(screen.getByTestId("vehicle-strip-legal-form").textContent).toBe(`Legal form ${STRIP_NOT_RECORDED}`);
    expect(screen.getByTestId("vehicle-strip-committed-value").textContent).toContain("5,000.00");
    expect(screen.getByTestId("vehicle-strip-committed-note").textContent).toContain("2,000,000.00");
    expect(screen.getByTestId("vehicle-strip-investors-value").textContent).toBe("1");
    expect(screen.getByTestId("vehicle-strip-investors-note").textContent).toBe("1 committed, 1 at a pre-commitment stage");
    expect(screen.getByTestId("vehicle-strip-deployed-value").textContent).toContain("2,500.00");
    expect(screen.getByTestId("vehicle-strip-deployed-note").textContent).toBe("1 deployed of 2 recorded");
    await waitFor(() => expect(screen.getByTestId("vehicle-strip-attestation-value").textContent).toBe("on record"));
    expect(screen.getByTestId("vehicle-strip-term-value").textContent).toBe(STRIP_NOT_RECORDED);
    await waitFor(() => expect(screen.getByTestId("vehicle-strip-next-step-text").textContent).toBe(STRIP_NO_BLOCKING_ITEM));
  });

  it("for an unmanaged vehicle, names the first false fact: attestation, then fee schedule", async () => {
    state.routes["/managed-tier/preview"] = { managed: null };
    state.routes["/spv/v2/signoffs"] = { signoffs: [] };
    mount(<VehicleHeaderStrip spvId="v2" detail={spvDetail} currency="USD" />);
    await waitFor(() => expect(screen.getByTestId("vehicle-strip-next-step-text").textContent).toBe("No launch attestation is on record for this vehicle."));
    cleanup();
    state.routes["/spv/v3/signoffs"] = { signoffs: [{ id: "x" }] };
    const nav = vi.fn();
    const off = registerVehicleTabNavigator("v3", nav);
    mount(<VehicleHeaderStrip spvId="v3" detail={spvDetail} currency="USD" />);
    await waitFor(() => expect(screen.getByTestId("vehicle-strip-next-step-text").textContent).toBe("No fee schedule is recorded for this vehicle."));
    fireEvent.click(screen.getByTestId("vehicle-strip-next-step-fix"));
    expect(nav).toHaveBeenCalledWith("fees");
    off();
  });

  it("for a managed vehicle, names the first blocked closing item from the shared closing read", async () => {
    state.routes["/managed-tier/preview"] = { managed: { administratorOfRecord: "capavate", managedTierEnabledAt: "2026-01-01", servicesAgreementRef: null } };
    state.routes["/spv/v4/signoffs"] = { signoffs: [] };
    state.routes["/spv/v4/closing"] = closingView({ subscriptions_resolved: "satisfied" });
    state.approved["closing.item.subscription_agreement"] = "Subscription agreements executed";
    mount(<VehicleHeaderStrip spvId="v4" detail={spvDetail} currency="USD" />);
    await waitFor(() => expect(screen.getByTestId("vehicle-strip-next-step-text").textContent).toBe("Subscription agreements executed"));
  });

  it("says a read failed rather than inventing a next step", async () => {
    state.routes["/managed-tier/preview"] = { managed: null };
    state.failing = ["/spv/v5/signoffs"];
    mount(<VehicleHeaderStrip spvId="v5" detail={spvDetail} currency="USD" />);
    await waitFor(() => expect(screen.getByTestId("vehicle-strip-next-step-text").textContent).toBe("The launch attestation could not be read."));
    expect(screen.getByTestId("vehicle-strip-attestation-value").textContent).toBe("could not be read");
  });
});

/* ── Source checks for the page mounts ────────────────────────────────────── */
describe("page mounts", () => {
  const src = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");
  it("the strip is inserted directly above SpvDetailTabs, after ManagedVehicleHeader", () => {
    const page = src("client/src/pages/partner/PartnerSpvEngine.tsx");
    const a = page.indexOf("<ManagedVehicleHeader spvId={s.id} />");
    const b = page.indexOf("<VehicleHeaderStrip spvId={s.id}");
    const c = page.indexOf("<SpvDetailTabs\n");
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(page).toContain('"Show vehicle details"');
  });
  it("the group switch is inserted immediately before TabsList, and the shell mount line is unchanged", () => {
    const tabs = src("client/src/components/partner/SpvDetailTabs.tsx");
    expect(tabs).toMatch(/<TabGroupSwitch [^\n]*\/>\n\s*<TabsList /);
    expect(tabs).toContain("<AdministrationTabShell spvId={spvId} canWrite={canManagedWrite} onChanged={onChanged} vehicleWoundDown={isSpvWoundDown(spv)} />");
    expect(src("client/src/components/partner/managed/AdministrationTabShell.tsx")).toContain("onNavigate={setSelected} can={can} />");
  });
});
