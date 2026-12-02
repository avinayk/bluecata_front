/**
 * IP2771 — client pages render (jsdom, real components, seeded query cache) and
 * dump static HTML for visual QA. Also asserts the DOM contracts the wave adds:
 * the "Email digest" switch is gone, the Email card and IdentityGate render with
 * the server's answer, Reports list/detail render without any recipient data.
 */
import { describe, it, expect, afterEach } from "vitest";
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { RoleProvider } from "@/lib/role";
import InvestorReportsPage from "@/pages/investor/Reports";
import InvestorReportDetailPage from "@/pages/investor/ReportDetail";
import EmailPreferencesCard from "@/components/investor/EmailPreferencesCard";
import IdentityGate from "@/components/investor/IdentityGate";
import CompanyReportsPanel from "@/components/investor/CompanyReportsPanel";

const OUT = process.env.IP2771_RENDER_OUT; // set to dump HTML for visual QA
const reports = [
  { id: "rpt_a1b2c3d4", companyId: "co_1", companyName: "NovaPay Ltd", template: "quarterly_update", title: "Q3 2026 investor update — ARR crosses $4.2M", period: "2026-Q3", sentAt: "2026-10-20T09:00:00Z", sectionCount: 4, commentCount: 3 },
  { id: "rpt_b2c3d4e5", companyId: "co_2", companyName: "Arboreal Robotics", template: "monthly_kpi", title: "September KPIs", period: "2026-09", sentAt: "2026-10-03T12:00:00Z", sectionCount: 3, commentCount: 0 },
  { id: "rpt_c3d4e5f6", companyId: "co_1", companyName: "NovaPay Ltd", template: "round_close", title: "Seed extension closed — $1.8M", period: "2026-08", sentAt: "2026-08-15T16:30:00Z", sectionCount: 2, commentCount: 1 },
];
const detail = {
  ok: true, receiptRecorded: true,
  report: { ...reports[0], metricsSnapshot: { arr: 4200000, mrrGrowthPct: 7.4, runwayMonths: 19, headcount: 42 },
    sections: [
      { id: "s1", kind: "summary", title: "Summary", body: "A strong quarter. ARR crossed $4.2M, net revenue retention held at 118% and we closed two enterprise logos in the DACH region.\n\nWe remain on plan for a Series A process beginning in Q1 2027.", comments: [
        { id: "c1", ts: "2026-10-21T10:00:00Z", authorLabel: "Maya Chen", isOwn: false, isFounder: true, text: "Happy to take questions on the DACH pipeline here.", reactions: {} },
        { id: "c2", ts: "2026-10-21T11:12:00Z", authorLabel: "Private Investor", isOwn: false, isFounder: false, text: "What drove the NRR improvement versus Q2?", reactions: {} },
        { id: "c3", ts: "2026-10-21T12:40:00Z", authorLabel: "You", isOwn: true, isFounder: false, text: "Congratulations on the quarter.", reactions: {} },
      ] },
      { id: "s2", kind: "kpis", title: "Key metrics", body: "ARR $4.2M (+21% QoQ) · Gross margin 74% · CAC payback 11 months · Logo churn 1.1%", comments: [] },
      { id: "s3", kind: "asks", title: "Asks", body: "Introductions to CFOs at mid-market logistics companies in Benelux.", comments: [] },
    ] },
};

function mount(node: React.ReactNode, seed: Array<[unknown[], unknown]>, url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: async () => { throw new Error("no network in render test"); } } } });
  for (const [k, v] of seed) qc.setQueryData(k as any, v);
  window.history.pushState({}, "", url);
  return render(React.createElement(QueryClientProvider, { client: qc }, React.createElement(Router, null, React.createElement(RoleProvider, null, node))));
}
function dump(name: string) {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  const css = fs.readFileSync(path.resolve(process.cwd(), process.env.IP2771_RENDER_CSS ?? "server/public/assets/index-C5JgNEzO.css"), "utf8");
  fs.writeFileSync(path.join(OUT, `${name}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>IP2771 · ${name}</title><style>${css}</style></head><body class="bg-background text-foreground">${document.body.innerHTML}</body></html>`);
}
afterEach(cleanup);

describe("IP2771 client renders", () => {
  it("Reports list renders rows with company, template, period; never recipient data", () => {
    mount(React.createElement(InvestorReportsPage), [[["/api/investor/reports"], { ok: true, reports }]], "/investor/reports");
    expect(screen.getByTestId("report-row-rpt_a1b2c3d4").textContent).toContain("NovaPay Ltd");
    expect(screen.getByTestId("report-row-rpt_a1b2c3d4").textContent).toContain("Quarterly update");
    expect(document.body.innerHTML).not.toMatch(/recipient/i);
    dump("reports-list");
  });
  it("Reports list empty state", () => {
    mount(React.createElement(InvestorReportsPage), [[["/api/investor/reports"], { ok: true, reports: [] }]], "/investor/reports");
    expect(screen.getByTestId("reports-empty").textContent).toContain("No investor updates yet");
    dump("reports-empty");
  });
  it("Report detail renders metrics, sections, privacy-resolved comment labels and the comment composer", () => {
    mount(React.createElement(Route, { path: "/investor/reports/:id" }, React.createElement(InvestorReportDetailPage)), [[["/api/investor/reports", "rpt_a1b2c3d4"], detail]], "/investor/reports/rpt_a1b2c3d4");
    expect(screen.getByTestId("report-metrics").textContent).toContain("4,200,000");
    expect(screen.getByTestId("report-section-s1").textContent).toContain("Private Investor");
    expect(screen.getByTestId("comment-submit-s1")).toBeTruthy();
    expect(screen.queryByTestId("receipt-not-recorded")).toBeNull();
    dump("report-detail");
  });
  it("Email card shows the two switches with the server's values", () => {
    mount(React.createElement("div", { className: "px-6 py-6 max-w-[720px] mx-auto" }, React.createElement(EmailPreferencesCard)), [[["/api/investor/email-prefs"], { ok: true, prefs: [{ key: "investor_report.published", label: "Investor report published", enabled: true }, { key: "message.received", label: "New message received", enabled: false }] }]], "/investor/settings");
    expect(screen.getByTestId("switch-email-investor_report.published").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("switch-email-message.received").getAttribute("aria-checked")).toBe("false");
    expect(document.body.textContent).not.toContain("Email digest");
    dump("settings-email");
  });
  it("IdentityGate renders only while the server says the name is a placeholder", () => {
    mount(React.createElement("div", { className: "px-6 pt-6 max-w-[1400px] mx-auto" }, React.createElement(IdentityGate)), [[["/api/me/identity-status"], { ok: true, complete: false, missing: ["name"], name: "New contact" }]], "/investor/dashboard");
    expect(screen.getByTestId("identity-gate")).toBeTruthy();
    expect((screen.getByTestId("identity-save") as HTMLButtonElement).disabled).toBe(true);
    dump("identity-gate");
    cleanup();
    mount(React.createElement(IdentityGate), [[["/api/me/identity-status"], { ok: true, complete: true, missing: [], name: "Nora Named" }]], "/investor/dashboard");
    expect(screen.queryByTestId("identity-gate")).toBeNull();
  });
  it("Company Reports tab panel lists that company's updates", () => {
    mount(React.createElement("div", { className: "px-6 py-6 max-w-[900px] mx-auto" }, React.createElement(CompanyReportsPanel, { companyId: "co_1" })), [[["/api/investor/reports", { companyId: "co_1" }], { ok: true, reports: reports.filter((r) => r.companyId === "co_1") }]], "/investor/companies/co_1");
    expect(screen.getByTestId("company-report-rpt_a1b2c3d4")).toBeTruthy();
    expect(screen.queryByTestId("company-report-rpt_b2c3d4e5")).toBeNull();
    dump("company-reports-tab");
  });
  it("Settings page no longer offers the inert Email digest switch (source assertion)", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "client/src/pages/investor/Settings.tsx"), "utf8");
    expect(src).not.toMatch(/\["emailDigest", "Email digest"\]/);
    expect(src).toContain("<EmailPreferencesCard />");
  });
  it("IP2773 · F8 — the inert Push alerts / In-app toasts switches are gone; the card points to the Email card's Timing; Email card unchanged", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "client/src/pages/investor/Settings.tsx"), "utf8");
    expect(src).not.toMatch(/\["pushAlerts", "Push alerts"\]/);
    expect(src).not.toMatch(/\["inAppToasts", "In-app toasts"\]/);
    expect(src).not.toMatch(/switch-notif-/);
    expect(src).toContain('data-testid="notifications-card-pointer"');
    expect(src).toMatch(/Email\s+card below \(Timing\)/);
    expect(src).toContain("<EmailPreferencesCard />");
  });
  it("IP2773 · E4 — the Privacy card links to the existing own-data export page (no new page)", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "client/src/pages/investor/Settings.tsx"), "utf8");
    expect(src).toContain('data-testid="button-download-my-data"');
    expect(src).toContain('<Link href="/settings/privacy">Download my data</Link>');
  });
});
