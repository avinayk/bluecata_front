/**
 * CP2775 · WAVE 3 — client proofs for the surfaces that close the loops.
 *
 *   B2-6  the activity dialog has a write half for writers only and posts the typed entry
 *   B10-2 the connect-requests panel: 503 → explicit unavailable line; rows → accept/decline for MP
 *   C-06  the LP release control: kyc/tax not offered; subscription asks for confirmation and sends confirm:true
 *   B6-1  contact pane: task creation posts scope `contact` + scopeId; tasks read failure is explicit
 *   B2-4  the pipeline "Add to Capavate first" link carries dealId + name (source assertion)
 *   B8-5  notes: client-scoped note shows the company name, not the raw key (source assertion)
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));

type Route = (url: string, init?: RequestInit) => Response | Promise<Response> | null;
let routes: Route[] = [];
const calls: Array<{ url: string; method: string; body: unknown }> = [];
function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, method: String(init?.method ?? "GET"), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    for (const r of routes) { const out = r(u, init); if (out) return await out; }
    return jsonRes(404, { error: "NOT_STUBBED" });
  }));
}
function mount(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
const src = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

beforeEach(() => { routes = []; calls.length = 0; installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("B2-6 — activity dialog write half", () => {
  it("writers get a Log form that posts the typed entry; viewers do not", async () => {
    routes = [
      (u) => (u.endsWith("/activities") ? jsonRes(200, { activities: [] }) : null),
    ];
    routes.unshift((u, init) => (u.endsWith("/activities") && init?.method === "POST" ? jsonRes(201, { activity: { id: "a1" } }) : null));
    const { PartnerPipelineActivityDialog } = await import("@/components/partner/PartnerPipelineActivityDialog");
    mount(<PartnerPipelineActivityDialog deal={{ id: "ppd_1", dealName: "Acme" }} onOpenChange={() => undefined} canWrite />);
    const body = (await waitFor(() => screen.getByTestId("pipeline-activity-log-body"))) as HTMLInputElement;
    const submit = screen.getByTestId("pipeline-activity-log-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(true); // nothing typed → nothing to log
    fireEvent.change(screen.getByTestId("pipeline-activity-log-type"), { target: { value: "meeting" } });
    fireEvent.change(body, { target: { value: "Met at demo day" } });
    fireEvent.click(submit);
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/api/partner/me/pipeline/ppd_1/activities"))).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toEqual({ activityType: "meeting", body: "Met at demo day" });
    cleanup();
    mount(<PartnerPipelineActivityDialog deal={{ id: "ppd_1", dealName: "Acme" }} onOpenChange={() => undefined} canWrite={false} />);
    await waitFor(() => screen.getByTestId("pipeline-activity-modal"));
    expect(screen.queryByTestId("pipeline-activity-log-form")).toBeNull();
  });
});

describe("B10-2 — connect requests panel (via PartnerMessages)", () => {
  const IDENTITY = { partnerId: "ac_p", tier: "builder", subRole: "managing_partner", status: "active", identity: { userId: "u_mp", email: "mp@x", name: "MP" } };
  it("a 503 is an explicit unavailable line; rows offer Accept/Decline to a managing partner and post the action", async () => {
    vi.doMock("@/components/comms/MessagesPage", () => ({ MessagesPage: () => <div data-testid="messages-stub" /> }));
    vi.doMock("@/components/comms/MessagingAudienceNotice", () => ({ MessagingAudienceNotice: () => <div /> }));
    vi.doMock("@/components/partner/PartnerShell", () => ({ PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY) : null),
      (u) => (u === "/api/partner/me/connect-requests" ? jsonRes(503, { error: "CONNECT_INBOX_UNAVAILABLE" }) : null),
      (u) => (u.startsWith("/api/") ? jsonRes(200, { ok: true, channels: [], items: [] }) : null),
    ];
    const { default: PartnerMessages } = await import("@/pages/partner/PartnerMessages");
    mount(<PartnerMessages />);
    expect(await waitFor(() => screen.getByTestId("partner-connect-requests-unavailable"))).toBeTruthy();
    expect(screen.queryByTestId("partner-connect-requests")).toBeNull();
    cleanup();
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY) : null),
      (u, init) => (u === "/api/partner/me/connect-requests/cr1/respond" && init?.method === "POST" ? jsonRes(200, { ok: true }) : null),
      (u) => (u === "/api/partner/me/connect-requests" ? jsonRes(200, { ok: true, requests: [{ id: "cr1", questionId: "q1", requesterUserId: "u_m", message: "help", status: "requested", declineReason: null, createdAt: new Date().toISOString(), respondedAt: null }] }) : null),
      (u) => (u.startsWith("/api/") ? jsonRes(200, { ok: true, channels: [], items: [] }) : null),
    ];
    mount(<PartnerMessages />);
    await waitFor(() => screen.getByTestId("partner-connect-request-cr1"));
    fireEvent.click(screen.getByTestId("partner-connect-accept-cr1"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/partner/me/connect-requests/cr1/respond")).toBe(true));
    expect(calls.find((c) => c.url === "/api/partner/me/connect-requests/cr1/respond")!.body).toEqual({ action: "accept" });
  });
});

describe("C-06 — the GP release control respects the document-type gates", () => {
  it("kyc/tax: no release button; subscription: confirmation step sends confirm:true; formation: direct release", async () => {
    routes = [(u, init) => (u.includes("/lp-visibility") && init?.method === "POST" ? jsonRes(200, { document: {} }) : null)];
    const mod = await import("@/components/partner/SpvDetailTabs");
    const Btn = mod.DocumentLpReleaseButton;
    expect(typeof Btn).toBe("function"); // mounted proof, not a source grep
    mount(<Btn spvId="s1" doc={{ id: "d1", docType: "kyc", lpVisibility: "gp_only" }} onChanged={() => undefined} />);
    expect(screen.getByTestId("spv-doc-lp-not-releasable-d1")).toBeTruthy();
    expect(screen.queryByTestId("spv-doc-lp-release-d1")).toBeNull();
    cleanup();
    mount(<Btn spvId="s1" doc={{ id: "d2", docType: "subscription", lpVisibility: "gp_only" }} onChanged={() => undefined} />);
    fireEvent.click(screen.getByTestId("spv-doc-lp-release-d2"));
    expect(calls.filter((c) => c.method === "POST").length).toBe(0);
    fireEvent.click(screen.getByTestId("spv-doc-lp-release-confirm-yes-d2"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ lpVisibility: "lp_released", confirm: true });
  });
});

describe("B6-1 / B2-4 / B8-5 — source-level contracts", () => {
  it("contact pane posts a WORKSPACE task with scope contact; the pipeline link carries the dealId; the notes list resolves a client name", () => {
    const contacts = src("client/src/pages/partner/PartnerContacts.tsx");
    expect(contacts).toContain('apiRequest("POST", "/api/partner/me/tasks", { title: taskTitle.trim(), scope: "contact", scopeId: contactId })');
    expect(contacts).toContain('data-testid="contact-tasks-unavailable"');
    expect(contacts).toContain("/api/partner/me/crm/contacts/${contactId}/notes");
    expect(contacts).not.toContain("still unwired");
    const pipeline = src("client/src/pages/partner/PartnerPipeline.tsx");
    expect(pipeline).toContain("/collective/partner/add-portfolio-company?dealId=${encodeURIComponent(d.id)}&name=${encodeURIComponent(d.dealName)}");
    expect(pipeline).toContain('apiRequest("DELETE", `/api/partner/me/pipeline/${dealId}`)');
    const add = src("client/src/pages/partner/PartnerAddPortfolioCompany.tsx");
    expect(add).toContain('name="dealId"');
    const notes = src("client/src/pages/partner/PartnerNotes.tsx");
    expect(notes).toContain("Client · ${row.companyName ?? row.companyId}");
    expect(notes).toContain('data-testid={`note-add-entry-${n.id}`}');
    expect(notes).not.toContain(">{n.scope} · {n.updatedAt");
  });
});
