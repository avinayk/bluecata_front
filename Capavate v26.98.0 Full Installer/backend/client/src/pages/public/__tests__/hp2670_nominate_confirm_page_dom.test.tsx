// @vitest-environment jsdom
/**
 * HP2670 · /nominate/confirm and /nominate/opt-out token pages (preflight D7):
 * inert on mount, token scrubbed from the URL, request only on button press.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import NominateConfirm from "../NominateConfirm";
import { NOMINATION_CONFIRM_PATH, NOMINATION_OPTOUT_PATH } from "@shared/companyNomination";

const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/queryClient", async () => {
  const real = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...real, apiRequest: (...args: unknown[]) => mock.request(...args) };
});
const json = (data: unknown) => ({ json: async () => data }) as Response;

beforeEach(() => { mock.request.mockReset(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); window.history.replaceState(null, "", "/"); });

describe("HP2670 · nominate token pages", () => {
  it("confirm: no request on mount, token removed from the address bar, button posts the token once, outcome rendered", async () => {
    window.history.replaceState(null, "", "/nominate/confirm?token=tok_ABC-123_xyz");
    mock.request.mockResolvedValue(json({ ok: true, outcome: "sent", message: "Thank you. We have emailed the founder of TechCo Ltd an invitation to register." }));
    render(<NominateConfirm mode="confirm" />);
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(window.location.pathname).toBe("/nominate/confirm");
    expect(mock.request).not.toHaveBeenCalled();
    expect(screen.getByText("Confirm your nomination")).toBeTruthy();
    const btn = screen.getByTestId("nominate-page-action") as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(btn.textContent).toBe("Confirm my nomination");
    fireEvent.click(btn);
    await screen.findByTestId("nominate-page-message");
    expect(mock.request).toHaveBeenCalledTimes(1);
    expect(mock.request.mock.calls[0]).toEqual(["POST", NOMINATION_CONFIRM_PATH, { token: "tok_ABC-123_xyz" }]);
    expect(screen.getByTestId("nominate-page-message").getAttribute("data-outcome")).toBe("sent");
    expect(screen.getByTestId("nominate-page-message").textContent).toContain("emailed the founder");
    expect(screen.queryByTestId("nominate-page-action")).toBeNull();
    // the "no position recorded" sentence is on the page
    expect(document.body.textContent).toContain("No position is recorded by this request.");
  });

  it("confirm: missing token → explicit message, button disabled, no request", () => {
    window.history.replaceState(null, "", "/nominate/confirm");
    render(<NominateConfirm mode="confirm" />);
    expect(screen.getByTestId("nominate-page-missing")).toBeTruthy();
    expect((screen.getByTestId("nominate-page-action") as HTMLButtonElement).disabled).toBe(true);
    expect(mock.request).not.toHaveBeenCalled();
  });

  it("opt-out: posts digest + token only on press; invalid token renders the error state", async () => {
    const d = "a".repeat(64);
    window.history.replaceState(null, "", `/nominate/opt-out?d=${d}&token=opt_TOKEN`);
    mock.request.mockResolvedValue(json({ ok: false, message: "This link is not valid." }));
    render(<NominateConfirm mode="opt-out" />);
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(mock.request).not.toHaveBeenCalled();
    const btn = screen.getByTestId("nominate-page-action") as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(btn.textContent).toBe("Stop nomination emails to this address");
    fireEvent.click(btn);
    await screen.findByTestId("nominate-page-message");
    expect(mock.request.mock.calls[0]).toEqual(["POST", NOMINATION_OPTOUT_PATH, { token: "opt_TOKEN", d }]);
    const msg = screen.getByTestId("nominate-page-message");
    expect(msg.getAttribute("role")).toBe("alert");
    expect(msg.textContent).toContain("not valid");
  });
});
