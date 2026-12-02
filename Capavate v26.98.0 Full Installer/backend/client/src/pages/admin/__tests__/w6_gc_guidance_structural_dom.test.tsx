/**
 * Wave 6 · G-01 part 2 · structural guidance sites keep their seeded wording while no approved record can be read.
 *
 * Every guidance read answers `{ records: {} }`, so each slot is "absent". Structural sites (page titles, headings,
 * buttons, links, the switched-off scheduler warning) show the seeded wording of the same field; a value outside a
 * dynamic map keeps the unavailable sentence; help text keeps the unavailable sentence (owner's rule).
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  routes: {} as Record<string, unknown>,
  search: "",
  routeKey: "canadian_lp.ontario_lp.fixture",
}));

function read(url: string): unknown {
  if (url.startsWith("/api/guidance")) {
    const keys = (new URL(url, "http://fixture").searchParams.get("keys") ?? "").split(",");
    return { ok: true, records: {}, missing: keys };
  }
  const hit = state.routes[url];
  if (hit === undefined) throw new Error(`unrouted ${url}`);
  return hit;
}

vi.mock("@/lib/queryClient", async (original) => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (_method: string, url: string) => ({ ok: true, json: async () => read(url) }) };
});
vi.mock("wouter", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
  useSearch: () => state.search,
  useRoute: () => [true, { key: state.routeKey }],
  useLocation: () => ["/admin/templates", () => undefined],
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));
vi.mock("@/components/DisclosureNotice", () => ({ DisclosureNotice: () => null }));

import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import Templates from "@/pages/admin/Templates";
import TemplatesKinds from "@/pages/admin/TemplatesKinds";
import TemplatesDetail from "@/pages/admin/TemplatesDetail";
import TemplatesImport from "@/pages/admin/TemplatesImport";
import AdminReviewQueue from "@/pages/admin/ReviewQueue";
import Schedulers from "@/pages/admin/Schedulers";
import VehicleEvents from "@/pages/admin/VehicleEvents";
import LearningPathView from "@/components/partner/managed/LearningPathView";

const U = GUIDANCE_UNAVAILABLE_TEXT;
const json = (body: unknown) => ({ ok: true, json: async () => body, headers: new Headers(), blob: async () => new Blob([]) });

function mount(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
/** Every h1, button and link on screen, and the text of each. */
const structuralTexts = () => Array.from(document.querySelectorAll("h1, h2, h3, button, a")).map((el) => el.textContent ?? "");

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const path = String(url);
    if (path.endsWith("/imports")) return json({ imports: [{ id: "tim_1", status: "applied", expires_at: "2026-12-01" }] });
    if (path.endsWith("/kinds")) return json({ kinds: [] });
    if (path.endsWith("/versions")) return json({ versions: [] });
    return json({ templates: [], kinds: [{ code: "lpa", label: "Kind lpa", party_scope: "vehicle", founder_downloadable: false, checklist_row: null, closing_item: null, added_at: "2026-11-06", added_by: "fixture" }] });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); state.routes = {}; state.search = ""; });

describe("TemplateFrame titleFallback from its four callers", () => {
  it("Templates page: title, navigation links, the two start links, the coverage cell and the resume heading", async () => {
    mount(<Templates />);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveProperty("textContent", "Templates");
    expect(await screen.findByText("Import template package")).toBeTruthy();
    expect(screen.getByText("Add single template")).toBeTruthy();
    expect(screen.getAllByText("Document kinds").length).toBeGreaterThan(0);
    const cells = await screen.findAllByTestId("coverage-missing");
    expect(cells[0].textContent).toBe("No template yet");
    expect(await screen.findByText("Resume an import")).toBeTruthy();
    expect(screen.getByText("Review imported versions")).toBeTruthy();
    for (const t of structuralTexts()) expect(t).not.toContain(U);
    /* help text keeps the owner's rule */
    expect(screen.getAllByText(U).length).toBeGreaterThan(0);
  });
  it("Document kinds page title", async () => {
    mount(<TemplatesKinds />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Document kinds"));
  });
  it("Template detail page title", async () => {
    mount(<TemplatesDetail />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Template detail"));
  });
  it("Import page title, both for a package and for a single template", async () => {
    const first = mount(<TemplatesImport />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Import template package"));
    first.unmount();
    state.search = "single=1";
    mount(<TemplatesImport />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Add single template"));
  });
});

describe("Review queue", () => {
  const item = (id: string, kind: string) => ({
    id, ownerParty: "platform", dueAt: null, spvId: "spv_1", spvName: "Fund One", investorId: "usr_inv", investorEntityId: null,
    kind, status: "open", resolutionReason: null, resolvedBy: null, resolvedAt: null, createdAt: "2026-11-01T00:00:00.000Z",
    requirement: null, reminders: [],
  });
  it("page title, filter buttons and each item title use the seeded wording; an unknown kind keeps the unavailable sentence", async () => {
    state.routes["/api/admin/review-queue?status=open"] = { ok: true, items: [
      item("i1", "requirement_expired"), item("i2", "requirement_expiring"), item("i3", "screening_match"),
      item("i4", "verification_inconclusive"), item("i5", "kind_not_in_the_map"),
    ] };
    mount(<AdminReviewQueue />);
    await screen.findByTestId("admin-review-queue-item-i5");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Review queue"));
    const title = (id: string) => within(screen.getByTestId(`admin-review-queue-item-${id}`)).getAllByText(/./)[0].textContent;
    expect(title("i1")).toBe("A requirement the investor met earlier has passed the end of its accepted period.");
    expect(title("i2")).toBe("A requirement the investor met earlier will reach the end of its accepted period soon.");
    expect(title("i3")).toBe("A screening result needs a person to compare it with the investor's details.");
    expect(title("i4")).toBe("A verification check did not give a clear answer and needs a person to review it.");
    expect(title("i5")).toBe(U);
    expect(screen.getByTestId("admin-review-queue-filter-open").textContent).toBe("Open");
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toContain(U);
    for (const b of screen.getAllByRole("button")) expect(b.textContent).not.toContain(U);
  });
});

describe("Scheduled jobs", () => {
  it("the switched-off warning keeps its seeded wording; no h1 or button shows the unavailable sentence", async () => {
    state.routes["/api/admin/mspv/schedulers"] = { ok: true, schedulers: { off: true, jobs: [
      { job: "j1", intervalMinutes: 60, instrumented: true, lastInProcess: { at: null, summary: null, error: null }, lastRun: { state: "available", value: null } },
    ], recentRuns: { state: "available", value: [] } } };
    mount(<Schedulers />);
    const off = await screen.findByTestId("schedulers-off");
    await waitFor(() => expect(off.textContent).toBe("Scheduled runs are switched off in this environment. A job runs only when an administrator starts it here."));
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toContain(U);
    for (const b of screen.getAllByRole("button")) expect(b.textContent).not.toContain(U);
  });
});

describe("Vehicle events heading map", () => {
  it("a known event type shows its seeded heading; an unknown type keeps the unavailable sentence", async () => {
    const ev = (id: string, type: string) => ({ id, event_type: type, issuer_company_id: "issuer_1", created_at: "2026-11-01", delivery_id: `d_${id}`,
      consumer_key: "issuer_activity_v1", vehicle_id: "vehicle_1", delivery_status: "pending", attempts: 0, last_error: null, payload_json: "{}" });
    state.routes["/api/admin/vehicle-events"] = { jobsDisabled: false, skippedCollectiveOnly: 0, events: [
      ev("e1", "round_priced"), ev("e2", "cap_table_changed"), ev("e3", "type_not_in_the_map"),
    ] };
    mount(<VehicleEvents />);
    const heading = async (id: string) => within(await screen.findByTestId(`vehicle-event-d_${id}`)).getByRole("heading").textContent;
    expect(await heading("e1")).toBe("Round priced");
    expect(await heading("e2")).toBe("Cap table changed");
    expect(await heading("e3")).toBe(U);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Vehicle events"));
  });
});

describe("Learning path title and step map", () => {
  it("a known path and steps show their seeded titles and the Mark done button; an unknown path keeps the unavailable sentence", async () => {
    state.routes["/api/partner/me/learning/first_managed_vehicle"] = { ok: true, pathKey: "first_managed_vehicle", complete: false, completedAt: null,
      steps: [{ stepKey: "wizard", completedAt: null }, { stepKey: "step_not_in_the_map", completedAt: null }] };
    const view = mount(<LearningPathView pathKey="first_managed_vehicle" apiBase="/api/partner/me/learning" />);
    expect((await screen.findByRole("heading", { level: 2 })).textContent).toBe("Your first managed vehicle");
    expect(within(screen.getByTestId("learning-step-wizard")).getAllByText(/./)[0].textContent).toBe("Set up the vehicle");
    expect(within(screen.getByTestId("learning-step-step_not_in_the_map")).getAllByText(/./)[0].textContent).toBe(U);
    expect(screen.getByTestId("learning-mark-wizard").textContent).toBe("Mark done");
    view.unmount();
    state.routes["/api/partner/me/learning/path_not_in_the_map"] = { ok: true, pathKey: "path_not_in_the_map", complete: false, completedAt: null, steps: [{ stepKey: "wizard", completedAt: null }] };
    mount(<LearningPathView pathKey="path_not_in_the_map" apiBase="/api/partner/me/learning" />);
    expect((await screen.findByRole("heading", { level: 2 })).textContent).toBe(U);
    expect(within(screen.getByTestId("learning-step-wizard")).getAllByText(/./)[0].textContent).toBe(U);
  });
  it("the first vehicle subscription path uses its own map entries", async () => {
    state.routes["/api/investor/me/learning/first_vehicle_subscription"] = { ok: true, pathKey: "first_vehicle_subscription", complete: false, completedAt: null,
      steps: [{ stepKey: "funding", completedAt: null }] };
    mount(<LearningPathView pathKey="first_vehicle_subscription" apiBase="/api/investor/me/learning" />);
    expect((await screen.findByRole("heading", { level: 2 })).textContent).toBe("Your first vehicle subscription");
    expect(within(screen.getByTestId("learning-step-funding")).getAllByText(/./)[0].textContent).toBe("Send your funds");
  });
});
