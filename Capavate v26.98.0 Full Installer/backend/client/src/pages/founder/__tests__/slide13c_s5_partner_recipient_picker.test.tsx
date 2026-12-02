// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const io = vi.hoisted(() => ({ request: vi.fn(), navigate: vi.fn() }));
vi.mock("@/lib/queryClient", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/queryClient")>(), apiRequest: io.request,
}));
vi.mock("wouter", async importOriginal => ({
  ...await importOriginal<typeof import("wouter")>(), useLocation: () => ["/founder", io.navigate],
}));
import { PartnerRecipientPicker } from "../Dashboard";

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const response = (value: unknown) => ({ json: async () => value });
const contacts = { recipients: [
  { userId: "u_s5_a", displayName: "Alias A" }, { userId: "u_s5_b", displayName: "Partner contact" },
] };
const open = () => fireEvent.click(screen.getByRole("button", { name: "View contacts for Synthetic partner" }));
const start = () => screen.getByRole("button", { name: "Start conversation" }) as HTMLButtonElement;
const mount = (companyId = "co_a") => render(<PartnerRecipientPicker companyId={companyId} partnerName="Synthetic partner" />);
beforeEach(() => { io.request.mockReset(); io.navigate.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("S5 mounted explicit partner recipient picker", () => {
  it("does not fetch on mount or create on open; preserves badge and requires explicit person selection", async () => {
    io.request.mockResolvedValueOnce(response(contacts));
    mount(); expect(io.request).not.toHaveBeenCalled();
    expect(screen.getByTestId("badge-led-by-partner").textContent).toBe("Led by Synthetic partner");
    open();
    await screen.findByText("Alias A");
    expect(io.request.mock.calls).toEqual([["GET", "/api/founder/companies/co_a/partner-message/recipients"]]);
    expect(start().disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Alias A" }));
    expect(start().disabled).toBe(false);
    expect(io.navigate).not.toHaveBeenCalled();
  });
  it("single-flights an explicit selected-person POST and navigates only by the actual returned channel", async () => {
    const pending = deferred<ReturnType<typeof response>>();
    io.request.mockResolvedValueOnce(response(contacts)).mockReturnValueOnce(pending.promise);
    mount(); open(); await screen.findByText("Alias A");
    fireEvent.click(screen.getByRole("radio", { name: "Partner contact" }));
    const button = start();
    fireEvent.click(button); fireEvent.click(button);
    expect(io.request.mock.calls).toEqual([
      ["GET", "/api/founder/companies/co_a/partner-message/recipients"],
      ["POST", "/api/founder/companies/co_a/partner-message/start", { targetUserId: "u_s5_b" }],
    ]);
    await act(async () => { pending.resolve(response({ channelId: "dm__u_founder__u_s5_b" })); });
    expect(io.navigate).toHaveBeenCalledTimes(1);
    expect(io.navigate).toHaveBeenCalledWith("/founder/messages?thread=dm__u_founder__u_s5_b&channel=dm__u_founder__u_s5_b");
    expect(io.request).toHaveBeenCalledTimes(2); // no generic second DM POST or send
  });
  it.each([{}, { channelId: "partner_org" }, { channelId: "../admin" }, { channelId: null }])(
    "does not navigate for an invalid acknowledgement %j", async body => {
      io.request.mockResolvedValueOnce(response(contacts)).mockResolvedValueOnce(response(body));
      mount(); open(); await screen.findByText("Alias A");
      fireEvent.click(screen.getByRole("radio", { name: "Alias A" })); fireEvent.click(start());
      await screen.findByText("Conversation could not be started. Please try again.");
      expect(io.navigate).not.toHaveBeenCalled();
    },
  );
  it.each([403, 404, 429, 503])("keeps the picker honest after HTTP %s", async status => {
    io.request.mockResolvedValueOnce(response(contacts)).mockRejectedValueOnce(new Error(String(status)));
    mount(); open(); await screen.findByText("Alias A");
    fireEvent.click(screen.getByRole("radio", { name: "Alias A" })); fireEvent.click(start());
    await screen.findByText("Conversation could not be started. Please try again.");
    expect(io.navigate).not.toHaveBeenCalled(); expect(start().disabled).toBe(false);
  });
  it.each([
    { recipients: null }, { recipients: [{ userId: "u", displayName: "" }] },
    { recipients: [{ userId: " u", displayName: "Alias" }] },
    { recipients: [{ userId: "u", displayName: "A" }, { userId: "u", displayName: "B" }] },
  ])("refuses malformed contact responses %j", async body => {
    io.request.mockResolvedValueOnce(response(body));
    mount(); open(); await screen.findByText("Partner contacts are unavailable right now.");
    expect(start().disabled).toBe(true); expect(io.navigate).not.toHaveBeenCalled();
  });
  it("distinguishes empty from unavailable and leaves the informational badge visible", async () => {
    io.request.mockResolvedValueOnce(response({ recipients: [] }));
    const view = mount(); open(); await screen.findByText("No eligible partner contact is available.");
    expect(start().disabled).toBe(true);
    view.rerender(<PartnerRecipientPicker companyId="co_b" partnerName="Synthetic partner" />);
    io.request.mockRejectedValueOnce(new Error("PRIVATE TRANSPORT DETAIL"));
    open(); await screen.findByText("Partner contacts are unavailable right now.");
    expect(document.body.textContent).not.toContain("PRIVATE TRANSPORT DETAIL");
    expect(screen.getByTestId("badge-led-by-partner")).toBeTruthy();
  });
  it("rejects an old GET even across company A → B → A and resets selection", async () => {
    const old = deferred<ReturnType<typeof response>>();
    io.request.mockReturnValueOnce(old.promise).mockResolvedValueOnce(response(contacts));
    const view = mount(); open();
    view.rerender(<PartnerRecipientPicker companyId="co_b" partnerName="Synthetic partner" />);
    view.rerender(<PartnerRecipientPicker companyId="co_a" partnerName="Synthetic partner" />);
    open(); await screen.findByText("Alias A");
    await act(async () => { old.resolve(response({ recipients: [{ userId: "stale", displayName: "STALE" }] })); });
    expect(screen.queryByText("STALE")).toBeNull(); expect(start().disabled).toBe(true);
    expect(io.navigate).not.toHaveBeenCalled();
  });
  it("rejects late POST navigation after company switch and prevents another POST while it remains pending", async () => {
    const old = deferred<ReturnType<typeof response>>();
    io.request.mockResolvedValueOnce(response(contacts)).mockReturnValueOnce(old.promise).mockResolvedValueOnce(response(contacts));
    const view = mount(); open(); await screen.findByText("Alias A");
    fireEvent.click(screen.getByRole("radio", { name: "Alias A" })); fireEvent.click(start());
    view.rerender(<PartnerRecipientPicker companyId="co_b" partnerName="Synthetic partner" />);
    open(); await screen.findByText("Alias A");
    expect((screen.getByRole("radio", { name: "Alias A" }) as HTMLInputElement).disabled).toBe(true);
    await act(async () => { old.resolve(response({ channelId: "dm__old__old" })); });
    expect(io.navigate).not.toHaveBeenCalled(); expect(start().disabled).toBe(true);
    expect(io.request.mock.calls.filter(call => call[0] === "POST")).toHaveLength(1);
  });
  it("does not navigate after unmount, and a late GET rejection cannot mutate a new company view", async () => {
    const pending = deferred<ReturnType<typeof response>>();
    io.request.mockResolvedValueOnce(response(contacts)).mockReturnValueOnce(pending.promise);
    const view = mount(); open(); await screen.findByText("Alias A");
    fireEvent.click(screen.getByRole("radio", { name: "Alias A" })); fireEvent.click(start());
    view.unmount();
    await act(async () => { pending.resolve(response({ channelId: "dm__old__old" })); });
    expect(io.navigate).not.toHaveBeenCalled();
    const get = deferred<ReturnType<typeof response>>();
    io.request.mockReturnValueOnce(get.promise).mockResolvedValueOnce(response(contacts));
    const next = mount(); open();
    next.rerender(<PartnerRecipientPicker companyId="co_b" partnerName="Synthetic partner" />);
    open(); await screen.findByText("Alias A");
    await act(async () => { get.reject(new Error("late GET")); });
    await waitFor(() => expect(screen.queryByText("Partner contacts are unavailable right now.")).toBeNull());
  });
});
