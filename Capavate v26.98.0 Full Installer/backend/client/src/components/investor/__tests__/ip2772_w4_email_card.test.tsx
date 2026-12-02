/**
 * IP2772 · Wave 4 — the Email card's schedule block is driven by the server's
 * durable schedule and every control writes back through
 * PATCH /api/investor/notification-schedule. In particular the daily digest
 * has a live on/off switch here (the inert "Email digest" switch IP2771
 * removed from the Notifications card is not reintroduced).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { RoleProvider } from "@/lib/role";
import EmailPreferencesCard from "@/components/investor/EmailPreferencesCard";

const apiRequest = vi.fn();
vi.mock("@/lib/queryClient", async (orig) => {
  const mod = (await orig()) as Record<string, unknown>;
  return { ...mod, apiRequest: (...a: unknown[]) => apiRequest(...a) };
});

const schedule = {
  timezone: "Europe/Istanbul", quietEnabled: true, quietStartHour: 22, quietEndHour: 7,
  digestEnabled: true, digestHour: 8, roundNoticeEmail: true, dataroomEmail: false, basis: "row" as const,
};
const prefs = { ok: true, prefs: [
  { key: "investor_report.published", label: "Investor updates", enabled: true },
  { key: "message.received", label: "Direct messages", enabled: true },
] };

function mount(sch = schedule) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: async () => { throw new Error("no network"); } } } });
  qc.setQueryData(["/api/investor/email-prefs"], prefs);
  qc.setQueryData(["/api/investor/notification-schedule"], { ok: true, schedule: sch });
  return render(React.createElement(QueryClientProvider, { client: qc }, React.createElement(Router, null, React.createElement(RoleProvider, null, React.createElement(EmailPreferencesCard)))));
}
afterEach(() => { cleanup(); apiRequest.mockReset(); });

describe("IP2772 W4 — Email card schedule block", () => {
  it("renders the four switches, the timezone and the digest controls from the server's row", () => {
    mount();
    expect(screen.getByTestId("switch-email-round-notice").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("switch-email-dataroom").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByTestId("switch-email-quiet").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("switch-email-digest").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("email-timing-tz").textContent).toBe("Europe/Istanbul");
    expect(screen.getByTestId("select-digest-hour").textContent).toContain("08:00");
    expect(screen.getByTestId("select-quiet-start").textContent).toContain("22:00");
    expect(document.body.textContent).not.toContain("Email digest");
    expect(document.body.textContent).not.toContain("Notifications card");
  });

  it("digest off hides the hour picker; the switch PATCHes digestEnabled", async () => {
    apiRequest.mockResolvedValue({ json: async () => ({ ok: true, schedule: { ...schedule, digestEnabled: false } }) });
    mount({ ...schedule, digestEnabled: false });
    expect(screen.queryByTestId("select-digest-hour")).toBeNull();
    fireEvent.click(screen.getByTestId("switch-email-digest"));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("PATCH", "/api/investor/notification-schedule", { digestEnabled: true }));
  });

  it("round-notice and quiet-hours switches PATCH their own keys only", async () => {
    apiRequest.mockResolvedValue({ json: async () => ({ ok: true, schedule }) });
    mount();
    fireEvent.click(screen.getByTestId("switch-email-round-notice"));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("PATCH", "/api/investor/notification-schedule", { roundNoticeEmail: false }));
    fireEvent.click(screen.getByTestId("switch-email-quiet"));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("PATCH", "/api/investor/notification-schedule", { quietEnabled: false }));
  });
});
