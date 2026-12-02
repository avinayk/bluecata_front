import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  granted: false, forwards: false, refusePreview: false, refuseEntity: false, draftWording: false, docx: false,
}));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string, body?: unknown) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      return { json: async () => ({ ok: true, records: Object.fromEntries(keys
        .filter(key => !state.draftWording || key !== "consent.report_forwarding.receive.what")
        .map(key => [key, { body: `DISTINCT:${key}`, title: `TITLE:${key}`, version: 1 }])), missing: [] }) };
    }
    const path = url.split("?")[0];
    if (path === "/api/investor/me/entities") return { json: async () => ({ entities: [
      { id: "entity one", legalName: "Authorised entity", status: "active" },
      { id: "closed", legalName: "Closed entity", status: "closed" },
    ] }) };
    if (state.refuseEntity && url.includes("entityId=") && path.startsWith("/api/investor/me/consents")) throw new actual.ApiError(
      403, "no active grant", "ENTITY_SIGNATORY_NOT_AUTHORISED", { guidanceKey: "entity.signatory.not_authorised" });
    if (path === "/api/investor/me/consents" && method === "GET") return { json: async () => ({
      consents: state.granted ? [{ id: "grant_1", granteeKind: "vehicle", granteeId: "vehicle", purpose: "report_forwarding",
        scope: { direction: "receive_issuer_reports" }, grantedAt: "2026-11-01" }] : [],
      marketing: null,
    }) };
    if (path === "/api/investor/me/consents" && method === "POST") { state.granted = true; return { json: async () => ({}) }; }
    if (method === "DELETE") { state.granted = false; return { json: async () => ({ ok: true }) }; }
    if (path.endsWith("/forwards")) return { json: async () => ({ forwards: state.forwards
      ? [{ id: "forward_1", title: "Issuer material", period: "2026-H2" }] : [] }) };
    if (path.endsWith("/forwards/forward_1")) {
      if (state.refusePreview) throw new actual.ApiError(404, "hidden", "REPORT_FORWARD_NOT_FOUND", { guidanceKey: "report.forward.refusal.not_found" });
      return { json: async () => ({ forward: { id: "forward_1", title: "Issuer material", body: {
        sections: [{ id: null, title: "Recorded section", body: "Approved body text." }],
        metricsSnapshot: { raisedToDateUsd: 91, activeRounds: 0, capTableHolders: null },
      }, readReceipts: [{ email: "private-reader@example.test" }] } }) };
    }
    if (path.endsWith("/updates")) return { json: async () => ({ updates: [{
      id: "update_1", period: "2026-H2", as_of: "2026-11-01", status: "issued", render_mode: "summary_fallback",
      body: { narrative: "Vehicle's own issued narrative.", nav: { value: 55123, currency: "CAD", status: "complete", transcriptId: "freeze_1" } },
    }] }) };
    if (path.endsWith("/download")) return {
      headers: new Headers({ "content-type": state.docx ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf" }),
      blob: async () => new Blob(["stored issued bytes"]),
    };
    return { json: async () => ({}) };
  } };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
import VehicleReports from "../VehicleReports";
import Consents from "@/pages/investor/Consents";

const label = (key: string) => `DISTINCT:vehicle_reports.ui.${key}`;
function mount(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
}
afterEach(() => {
  cleanup(); vi.restoreAllMocks(); state.calls = []; state.granted = false; state.forwards = false;
  state.refusePreview = false; state.refuseEntity = false; state.draftWording = false; state.docx = false;
  window.history.replaceState({}, "", "/");
});

it("shows approved receive wording with an unticked permission, and never withholds vehicle updates without it", async () => {
  mount(<VehicleReports spvId="vehicle" />);
  const checkbox = await screen.findByTestId("receive-report-permission");
  expect((checkbox as HTMLInputElement).checked).toBe(false);
  expect((screen.getByRole("button", { name: label("grant") }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("DISTINCT:consent.report_forwarding.receive.what")).toBeTruthy();
  expect(await screen.findByText("Vehicle's own issued narrative.")).toBeTruthy();
  expect(screen.getByText(label("summary_fallback"))).toBeTruthy();
  expect(state.calls.filter(call => call.method === "POST")).toHaveLength(0);
});

it("records only the explicit receive-direction grant for the exact entity query", async () => {
  mount(<VehicleReports spvId="vehicle" entityId="entity one" />);
  fireEvent.click(await screen.findByTestId("receive-report-permission"));
  fireEvent.click(screen.getByRole("button", { name: label("grant") }));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST")?.body).toEqual({
    granteeKind: "vehicle", granteeId: "vehicle", purpose: "report_forwarding", scope: { direction: "receive_issuer_reports" },
  }));
  expect(state.calls.find(call => call.method === "POST")?.url).toBe("/api/investor/me/consents?entityId=entity%20one");
  expect(screen.getByRole("link", { name: label("consents") }).getAttribute("href")).toBe("/investor/consents?entityId=entity%20one");
});

it("does not allow opt-in while the receive wording is unavailable", async () => {
  state.draftWording = true; mount(<VehicleReports spvId="vehicle" />);
  const checkbox = await screen.findByTestId("receive-report-permission");
  expect((checkbox as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(checkbox);
  expect((screen.getByRole("button", { name: label("grant") }) as HTMLButtonElement).disabled).toBe(true);
  expect(state.calls.some(call => call.method === "POST")).toBe(false);
});

it("previews explicit sections and metrics, never receipts, and carries entityId on preview and bytes", async () => {
  state.granted = true; state.forwards = true;
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:fixture") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  mount(<VehicleReports spvId="vehicle" entityId="entity one" />);
  fireEvent.click(await screen.findByRole("button", { name: label("preview") }));
  expect(await screen.findByText("Approved body text.")).toBeTruthy();
  expect(screen.getByText("0")).toBeTruthy();
  expect(screen.queryByText("private-reader@example.test")).toBeNull();
  expect(state.calls.some(call => call.url === "/api/investor/me/spv/vehicle/forwards/forward_1?entityId=entity%20one")).toBe(true);
  fireEvent.click(screen.getAllByRole("button", { name: label("download") })[0]);
  await waitFor(() => expect(state.calls.some(call => call.url === "/api/investor/me/spv/vehicle/forwards/forward_1/download?entityId=entity%20one")).toBe(true));
  await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
});

it("resets unticked opt-in and preview state on an exact-subject change", async () => {
  state.forwards = true;
  const view = mount(<VehicleReports spvId="vehicle" />);
  fireEvent.click(await screen.findByTestId("receive-report-permission"));
  fireEvent.click(screen.getByRole("button", { name: label("preview") }));
  await screen.findByText("Approved body text.");
  view.rerender(<QueryClientProvider client={view.client}><VehicleReports spvId="vehicle" entityId="entity one" /></QueryClientProvider>);
  expect((await screen.findByTestId("receive-report-permission") as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByTestId("vehicle-forward-preview")).toBeNull();
  await waitFor(() => expect(state.calls.some(call => call.url === "/api/investor/me/spv/vehicle/updates?entityId=entity%20one")).toBe(true));
});

it("preserves the server's stored DOCX type instead of renaming a counsel document to PDF", async () => {
  state.docx = true;
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:fixture") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
  mount(<VehicleReports spvId="vehicle" entityId="entity one" />);
  fireEvent.click(await screen.findByRole("button", { name: label("download") }));
  await waitFor(() => expect(names).toEqual(["updates-update_1.docx"]));
  expect(state.calls.some(call => call.url === "/api/investor/me/spv/vehicle/updates/update_1/download?entityId=entity%20one")).toBe(true);
});

it("shows the named read-time refusal instead of retaining a denied preview", async () => {
  state.forwards = true; state.refusePreview = true; mount(<VehicleReports spvId="vehicle" />);
  fireEvent.click(await screen.findByRole("button", { name: label("preview") }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("DISTINCT:report.forward.refusal.not_found"));
  expect(screen.queryByText("Approved body text.")).toBeNull();
});

it("selects canonical consent subjects in the URL, carries entityId on revoke, then returns to personal", async () => {
  state.granted = true; mount(<Consents />);
  const select = await screen.findByTestId("consent-subject");
  await screen.findByText("Authorised entity");
  expect(screen.queryByText("Closed entity")).toBeNull();
  fireEvent.change(select, { target: { value: "entity one" } });
  await waitFor(() => expect(state.calls.some(call => call.url === "/api/investor/me/consents?entityId=entity%20one")).toBe(true));
  expect(new URLSearchParams(window.location.search).get("entityId")).toBe("entity one");
  fireEvent.click(await screen.findByRole("button", { name: "DISTINCT:consent.ui.revoke" }));
  await waitFor(() => expect(state.calls.find(call => call.method === "DELETE")?.url).toBe("/api/investor/me/consents/grant_1?entityId=entity%20one"));
  fireEvent.change(select, { target: { value: "" } });
  expect(new URLSearchParams(window.location.search).has("entityId")).toBe(false);
});

it("honours an entity deep link and displays the active-grant refusal without falling back to personal", async () => {
  window.history.replaceState({}, "", "/investor/consents?entityId=entity%20one");
  state.refuseEntity = true; mount(<Consents />);
  await waitFor(() => expect(screen.getByTestId("consent-refusal").textContent).toBe("DISTINCT:entity.signatory.not_authorised"));
  expect(state.calls.some(call => call.url === "/api/investor/me/consents")).toBe(false);
  expect((screen.getByTestId("consent-subject") as HTMLSelectElement).value).toBe("entity one");
});
