/**
 * IP2773 · E2 — the Dashboard time-zone prompt: shown while `/api/auth/me.timezoneBasis`
 * is "default", hidden on "row", writes through the existing durable PATCH, and is
 * keyed on the RE-READ basis (a failed write keeps the card).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { TimezonePromptCard } from "@/components/investor/TimezonePromptCard";
import { INVESTOR_TIMEZONES } from "@/lib/timezones";

const apiRequest = vi.fn();
vi.mock("@/lib/queryClient", async (orig) => {
  const mod = (await orig()) as Record<string, unknown>;
  return { ...mod, apiRequest: (...a: unknown[]) => apiRequest(...a) };
});
const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: (...a: unknown[]) => toastSpy(...a) }) }));
const realDTF = Intl.DateTimeFormat;
(Intl as any).DateTimeFormat = function (...a: unknown[]) { const f = new (realDTF as any)(...a); return { ...f, resolvedOptions: () => ({ ...f.resolvedOptions(), timeZone: "Europe/Istanbul" }) }; } as any;

function mount(me: Record<string, unknown>, refetchTo?: Record<string, unknown>) {
  let served = me;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0, queryFn: async () => served } } });
  qc.setQueryData(["/api/auth/me"], me);
  const setNext = (n: Record<string, unknown>) => { served = n; };
  if (refetchTo) setNext(refetchTo);
  render(React.createElement(QueryClientProvider, { client: qc }, React.createElement(Router, null, React.createElement(TimezonePromptCard))));
  return { qc, setNext };
}
afterEach(() => { cleanup(); apiRequest.mockReset(); toastSpy.mockReset(); });

describe("IP2773 · E2 — time-zone prompt", () => {
  it("shown on basis 'default' with the browser zone preselected from the shared list; hidden on 'row'", () => {
    mount({ timezone: "UTC", timezoneBasis: "default" });
    expect(screen.getByTestId("timezone-prompt-card").textContent).toContain("Set your time zone — quiet hours and your daily digest run on it");
    expect(screen.getByTestId("timezone-prompt-select").textContent).toContain("Europe/Istanbul");
    expect(INVESTOR_TIMEZONES).toContain("Europe/Istanbul");
    cleanup();
    mount({ timezone: "Europe/Istanbul", timezoneBasis: "row" });
    expect(screen.queryByTestId("timezone-prompt-card")).toBeNull();
    cleanup();
    mount({ timezone: "UTC", timezoneBasis: "unreadable" });
    expect(screen.queryByTestId("timezone-prompt-card")).toBeNull();
  });

  it("Save PATCHes /api/auth/me { timezone } (the existing durable writer) and the card goes when the re-read basis is 'row'", async () => {
    apiRequest.mockResolvedValue({ json: async () => ({ ok: true }) });
    mount({ timezone: "UTC", timezoneBasis: "default" }, { timezone: "Europe/Istanbul", timezoneBasis: "row" });
    fireEvent.click(screen.getByTestId("timezone-prompt-save"));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("PATCH", "/api/auth/me", { timezone: "Europe/Istanbul" }));
    await waitFor(() => expect(screen.queryByTestId("timezone-prompt-card")).toBeNull());
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: "Time zone saved" })));
  });

  it("a failed durable write (503 SCHEDULE_WRITE_FAILED) keeps the card — nothing is claimed that was not written", async () => {
    apiRequest.mockRejectedValue(new Error("SCHEDULE_WRITE_FAILED"));
    mount({ timezone: "UTC", timezoneBasis: "default" });
    fireEvent.click(screen.getByTestId("timezone-prompt-save"));
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByTestId("timezone-prompt-card")).toBeTruthy();
  });

  it("the write succeeding but the re-read still saying 'default' keeps the card (re-read basis governs)", async () => {
    apiRequest.mockResolvedValue({ json: async () => ({ ok: true }) });
    mount({ timezone: "UTC", timezoneBasis: "default" }, { timezone: "UTC", timezoneBasis: "default" });
    fireEvent.click(screen.getByTestId("timezone-prompt-save"));
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: "Time zone not confirmed" }))); // the toast is keyed on the re-read too (SOL-W2-03)
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Time zone saved" }));
    expect(screen.getByTestId("timezone-prompt-card")).toBeTruthy();
  });
});
