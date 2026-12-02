/**
 * MSPV Wave 2 · G3 · W2-12 · the Administrator section, the incoming appointments panel and card, and the
 * administered vehicles section. Guidance is mocked so that a record's body is its own key (or a template for the
 * card), which makes a sentence on screen proof that it came from a guidance record.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import AdministratorSection from "../AdministratorSection";
import IncomingAppointmentsPanel, { IncomingOfferCard } from "../IncomingAppointmentsPanel";
import AdministeredVehiclesSection from "../AdministeredVehiclesSection";

const calls = vi.hoisted(() => ({ list: [] as Array<{ method: string; url: string; body: unknown }>, routes: {} as Record<string, unknown> }));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      calls.list.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
        const records = Object.fromEntries(keys.map((k) => [k, { body: k.endsWith("incoming.card") ? "ask {vehicle} {sponsor} {expires}" : `[${k}]`, title: `<${k}>`, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      const hit = calls.routes[`${method} ${url.split("?")[0]}`];
      if (hit === undefined) throw new Error(`unrouted ${method} ${url}`);
      if (hit instanceof actual.ApiError) throw hit;
      return { json: async () => hit };
    },
  };
});
vi.mock("wouter", () => ({ Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

afterEach(() => { cleanup(); calls.list = []; calls.routes = {}; });
const mount = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const SPV = "spv_1";
const BASE = `/api/partner/me/spv/${SPV}/administrator-appointments`;
const CAPS = `/api/partner/me/spv/${SPV}/capabilities`;
const sponsorView = { ok: true, role: "sponsor", appointmentId: null, capabilities: ["launch", "appoint_administrator", "closing", "fees_read", "term_read"], sponsorOnly: ["launch", "appoint_administrator"] };
const adminView = { ok: true, role: "administrator", appointmentId: "a1", capabilities: ["closing", "term_read"], sponsorOnly: ["launch", "appoint_administrator"] };
const row = (over: Record<string, unknown>) => ({ id: "a1", appointedPartnerId: "ac_q", appointedPartnerName: "Firm Q", capabilities: ["closing"], status: "pending", expiresAt: "2026-12-01T00:00:00.000Z", reason: "Appoint", ...over });
const posts = (suffix: string) => calls.list.filter((c) => c.method === "POST" && c.url.endsWith(suffix));

describe("Administrator section", () => {
  it("the sponsor offers with the firm picker and the delegable tasks, then sees the token once with a copy control", async () => {
    calls.routes[`GET ${CAPS}`] = sponsorView;
    calls.routes[`GET ${BASE}`] = { ok: true, appointments: [] };
    calls.routes[`GET ${BASE}/candidate-firms`] = { ok: true, firms: [{ partnerId: "ac_q", name: "Firm Q" }] };
    calls.routes[`POST ${BASE}`] = { ok: true, appointment: row({}), token: "tok_abc" };
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    mount(<AdministratorSection spvId={SPV} canWrite />);
    await screen.findByTestId("administrator-offer-form");
    expect((await screen.findByTestId("administrator-none")).textContent).toContain("managed.administrator.section.none");
    expect(screen.queryByTestId("administrator-scope-launch")).toBeNull();
    expect(screen.queryByTestId("administrator-scope-appoint_administrator")).toBeNull();
    const send = screen.getByTestId("administrator-offer") as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await waitFor(() => expect(screen.getByTestId("administrator-firm").querySelectorAll("option").length).toBe(2));
    fireEvent.change(screen.getByTestId("administrator-firm"), { target: { value: "ac_q" } });
    fireEvent.click(screen.getByTestId("administrator-scope-closing"));
    fireEvent.change(screen.getByTestId("administrator-reason"), { target: { value: " Appoint the firm " } });
    fireEvent.click(send);
    await waitFor(() => expect(posts(`/administrator-appointments`)).toHaveLength(1));
    expect(posts(`/administrator-appointments`)[0].body).toEqual({ appointedPartnerId: "ac_q", capabilities: ["closing"], reason: "Appoint the firm" });
    expect((await screen.findByTestId("administrator-token-value")).textContent).toBe("tok_abc");
    fireEvent.click(screen.getByTestId("administrator-token-copy"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("tok_abc"));
    await screen.findByTestId("administrator-token-copied");
    fireEvent.click(screen.getByTestId("administrator-token-hide"));
    expect(screen.queryByTestId("administrator-token-value")).toBeNull();
  });

  it("a waiting offer offers a new token and a cancel; the new token replaces the one on screen", async () => {
    calls.routes[`GET ${CAPS}`] = sponsorView;
    calls.routes[`GET ${BASE}`] = { ok: true, appointments: [row({})] };
    calls.routes[`GET ${BASE}/candidate-firms`] = { ok: true, firms: [] };
    calls.routes[`POST ${BASE}/a1/regenerate-token`] = { ok: true, appointment: row({}), token: "tok_new" };
    calls.routes[`POST ${BASE}/a1/revoke`] = { ok: true };
    mount(<AdministratorSection spvId={SPV} canWrite />);
    await screen.findByTestId("administrator-pending");
    expect(screen.queryByTestId("administrator-offer-form")).toBeNull();
    fireEvent.click(await screen.findByTestId("administrator-regenerate"));
    expect((await screen.findByTestId("administrator-token-value")).textContent).toBe("tok_new");
    fireEvent.change(screen.getByTestId("administrator-cancel-reason"), { target: { value: "Changed my mind" } });
    fireEvent.click(screen.getByTestId("administrator-cancel"));
    await waitFor(() => expect(posts("/a1/revoke")).toHaveLength(1));
    expect(posts("/a1/revoke")[0].body).toEqual({ reason: "Changed my mind" });
    await waitFor(() => expect(screen.queryByTestId("administrator-token-value")).toBeNull());
  });

  it("an accepted administrator is shown with its scope and the sponsor may revoke it with a reason", async () => {
    calls.routes[`GET ${CAPS}`] = sponsorView;
    calls.routes[`GET ${BASE}`] = { ok: true, appointments: [row({ status: "accepted", capabilities: ["closing", "fees_read"] }), row({ id: "a0", status: "revoked", appointedPartnerName: null, appointedPartnerId: "ac_old" })] };
    calls.routes[`GET ${BASE}/candidate-firms`] = { ok: true, firms: [] };
    calls.routes[`POST ${BASE}/a1/revoke`] = { ok: true };
    mount(<AdministratorSection spvId={SPV} canWrite />);
    expect((await screen.findByTestId("administrator-accepted-scope")).textContent).toBe("closing, fees read");
    expect(screen.getByTestId("administrator-history-a0").textContent).toContain("ac_old");
    fireEvent.change(screen.getByTestId("administrator-revoke-reason"), { target: { value: "Ended" } });
    fireEvent.click(screen.getByTestId("administrator-revoke"));
    await waitFor(() => expect(posts("/a1/revoke")).toHaveLength(1));
    expect(posts("/a1/revoke")[0].body).toEqual({ reason: "Ended" });
  });

  it("an administrator and a read-only sponsor see the status and the sponsor-only sentence, with no controls", async () => {
    calls.routes[`GET ${CAPS}`] = adminView;
    calls.routes[`GET ${BASE}`] = { ok: true, appointments: [row({ status: "accepted" })] };
    mount(<AdministratorSection spvId={SPV} canWrite />);
    expect((await screen.findByTestId("administrator-sponsor-only")).textContent).toContain("managed.administrator.section.sponsor_only");
    expect(screen.queryByTestId("administrator-revoke")).toBeNull();
    expect(screen.queryByTestId("administrator-offer-form")).toBeNull();
    expect(calls.list.some((c) => c.url.endsWith("/candidate-firms"))).toBe(false);
    cleanup();
    calls.routes[`GET ${CAPS}`] = sponsorView;
    mount(<AdministratorSection spvId={SPV} canWrite={false} />);
    await screen.findByTestId("administrator-sponsor-only");
    expect(screen.queryByTestId("administrator-revoke")).toBeNull();
  });

  it("a refusal shows the guidance record the server named", async () => {
    const { ApiError } = await import("@/lib/queryClient");
    calls.routes[`GET ${CAPS}`] = sponsorView;
    calls.routes[`GET ${BASE}`] = { ok: true, appointments: [row({ status: "accepted" })] };
    calls.routes[`GET ${BASE}/candidate-firms`] = { ok: true, firms: [] };
    calls.routes[`POST ${BASE}/a1/revoke`] = new ApiError(400, "x", "APPOINTMENT_REASON_REQUIRED", { error: "APPOINTMENT_REASON_REQUIRED", guidanceKey: "managed.administrator.appointment.revoke_rule" });
    mount(<AdministratorSection spvId={SPV} canWrite />);
    fireEvent.click(await screen.findByTestId("administrator-revoke"));
    await waitFor(() => expect(screen.getByTestId("appointment-error").textContent).toContain("managed.administrator.appointment.revoke_rule"));
  });
});

describe("incoming appointments", () => {
  const INCOMING = "/api/partner/me/administrator-appointments/incoming";
  const offer = { id: "a1", spvId: SPV, vehicleName: "Fund One", appointingPartnerId: "ac_s", appointingPartnerName: "Sponsor Firm", capabilities: ["closing", "fees_read"], expiresAt: "2026-12-01T00:00:00.000Z", reason: "Appoint" };

  it("lists the offers; accept and decline need a token and send it with the offer id", async () => {
    calls.routes[`GET ${INCOMING}`] = { ok: true, appointments: [offer] };
    calls.routes["POST /api/partner/me/administrator-appointments/tok_1/accept"] = { ok: true };
    calls.routes["POST /api/partner/me/administrator-appointments/tok_1/decline"] = { ok: true };
    mount(<IncomingAppointmentsPanel />);
    await screen.findByTestId("incoming-offer-a1");
    expect(screen.getByTestId("incoming-scope-a1").textContent).toBe("closing, fees read");
    const accept = screen.getByTestId("incoming-accept-a1") as HTMLButtonElement;
    expect(accept.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("incoming-token-a1"), { target: { value: " tok_1 " } });
    fireEvent.click(accept);
    await waitFor(() => expect(posts("/tok_1/accept")).toHaveLength(1));
    expect(posts("/tok_1/accept")[0].body).toEqual({ appointmentId: "a1" });
    fireEvent.change(screen.getByTestId("incoming-token-a1"), { target: { value: "tok_1" } });
    fireEvent.click(screen.getByTestId("incoming-decline-a1"));
    await waitFor(() => expect(posts("/tok_1/decline")).toHaveLength(1));
  });

  it("a wrong token shows the record the server named; an empty list and a non-managing partner show their records", async () => {
    const { ApiError } = await import("@/lib/queryClient");
    calls.routes[`GET ${INCOMING}`] = { ok: true, appointments: [offer] };
    calls.routes["POST /api/partner/me/administrator-appointments/bad/accept"] = new ApiError(404, "x", "APPOINTMENT_TOKEN_INVALID", { guidanceKey: "managed.administrator.appointment.expired" });
    mount(<IncomingAppointmentsPanel />);
    fireEvent.change(await screen.findByTestId("incoming-token-a1"), { target: { value: "bad" } });
    fireEvent.click(screen.getByTestId("incoming-accept-a1"));
    await waitFor(() => expect(screen.getByTestId("incoming-error").textContent).toContain("managed.administrator.appointment.expired"));
    cleanup();
    calls.routes[`GET ${INCOMING}`] = { ok: true, appointments: [] };
    mount(<IncomingAppointmentsPanel />);
    expect((await screen.findByTestId("incoming-empty")).textContent).toContain("managed.administrator.incoming.empty");
    cleanup();
    calls.routes[`GET ${INCOMING}`] = new ApiError(403, "x", "FORBIDDEN", {});
    mount(<IncomingAppointmentsPanel />);
    expect((await screen.findByTestId("incoming-manager-only")).textContent).toContain("managed.administrator.incoming.manager_only");
  });

  it("the card names the vehicle from the record and links to the page; it is absent with no offer or on a refusal", async () => {
    const { ApiError } = await import("@/lib/queryClient");
    calls.routes[`GET ${INCOMING}`] = { ok: true, appointments: [offer] };
    mount(<IncomingOfferCard />);
    expect((await screen.findByTestId("incoming-card-a1")).textContent).toContain("ask Fund One Sponsor Firm 2026-12-01");
    expect(screen.getByTestId("incoming-card-link").getAttribute("href")).toBe("/collective/partner/incoming-appointments");
    cleanup();
    calls.routes[`GET ${INCOMING}`] = { ok: true, appointments: [] };
    const empty = mount(<IncomingOfferCard />);
    await waitFor(() => expect(calls.list.some((c) => c.url === INCOMING)).toBe(true));
    expect(empty.container.querySelector("[data-testid=incoming-offer-card]")).toBeNull();
    cleanup();
    calls.routes[`GET ${INCOMING}`] = new ApiError(403, "x", "FORBIDDEN", {});
    const refused = mount(<IncomingOfferCard />);
    await waitFor(() => expect(calls.list.filter((c) => c.url === INCOMING).length).toBeGreaterThan(2));
    expect(refused.container.querySelector("[data-testid=incoming-offer-card]")).toBeNull();
  });
});

describe("administered vehicles", () => {
  it("lists the vehicles the firm administers with a link to each, and renders nothing when there are none", async () => {
    calls.routes["GET /api/partner/me/administered-vehicles"] = { ok: true, vehicles: [{ spvId: SPV, vehicleName: "Fund One", sponsorPartnerId: "ac_s", sponsorPartnerName: "Sponsor Firm", capabilities: ["closing", "fees_read"] }] };
    mount(<AdministeredVehiclesSection />);
    const card = await screen.findByTestId(`administered-vehicle-${SPV}`);
    expect(card.textContent).toContain("Fund One");
    expect(card.textContent).toContain("closing, fees read");
    expect(card.querySelector("a")?.getAttribute("href")).toBe(`/collective/partner/spvs/${SPV}`);
    cleanup();
    calls.routes["GET /api/partner/me/administered-vehicles"] = { ok: true, vehicles: [] };
    const none = mount(<AdministeredVehiclesSection />);
    await waitFor(() => expect(calls.list.filter((c) => c.url === "/api/partner/me/administered-vehicles").length).toBeGreaterThan(1));
    expect(none.container.querySelector("[data-testid=administered-vehicles]")).toBeNull();
  });
});

describe("guidance coverage", () => {
  it("every literal key the new files use has a seed record, and no sentence is added in the new files", () => {
    const root = resolve(__dirname, "../../../../../..");
    const seedKeys = new Set<string>();
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : n.endsWith(".json") ? [join(dir, n)] : []));
    for (const f of walk(join(root, "scripts/guidance/seed_inputs"))) for (const m of readFileSync(f, "utf8").matchAll(/"key":\s*"([^"]+)"/g)) seedKeys.add(m[1]);
    const files = [
      "client/src/components/partner/managed/AdministratorSection.tsx", "client/src/components/partner/managed/IncomingAppointmentsPanel.tsx",
      "client/src/components/partner/managed/AdministeredVehiclesSection.tsx", "client/src/pages/partner/IncomingAppointments.tsx",
    ];
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(join(root, f), "utf8");
      for (const m of src.matchAll(/["'`](managed(?:_error)?\.[a-z0-9_.]+)["'`]/g)) if (!seedKeys.has(m[1])) missing.push(`${f}: ${m[1]}`);
      for (const m of src.matchAll(/k=[\"']([a-z0-9_.]+)[\"']/g)) if (!seedKeys.has(m[1])) missing.push(`${f}: ${m[1]}`);
      expect(src, f).not.toMatch(/!\s*<|!["'`]/);
    }
    expect(missing).toEqual([]);
  });
});
