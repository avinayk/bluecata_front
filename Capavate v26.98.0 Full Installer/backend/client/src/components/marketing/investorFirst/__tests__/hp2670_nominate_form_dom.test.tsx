// @vitest-environment jsdom
/**
 * HP2670 · nomination form (home page #nominate). Mock transport — this proves the
 * DOM/wire contract, not DB authority (hp2670_nomination_http.test.ts does that).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiError } from "@/lib/queryClient";
import IfNominate from "../IfNominate";
import { NOMINATION_PUBLIC_PATH } from "@shared/companyNomination";

const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/queryClient", async () => {
  const real = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...real, apiRequest: (...args: unknown[]) => mock.request(...args) };
});
const json = (data: unknown) => ({ json: async () => data }) as Response;

function fill(consent = true) {
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Jane Investor" } });
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "jane@example.com" } });
  fireEvent.change(screen.getByLabelText("Company you've invested in"), { target: { value: "TechCo Ltd" } });
  fireEvent.change(screen.getByLabelText("Founder's email"), { target: { value: "founder@techco.example" } });
  fireEvent.change(screen.getByTestId("nominate-note"), { target: { value: "Series A, 2024" } });
  if (consent) fireEvent.click(screen.getByTestId("nominate-consent"));
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  mock.request.mockReset().mockResolvedValue(json({ ok: true, receiptId: "nom_abc123", nextStep: "Open the email we sent you and press Confirm." }));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("HP2670 · nominate form", () => {
  it("renders the exact labels, the declaration starts UNCHECKED, the honeypot is hidden from assistive tech", () => {
    const { container } = render(<IfNominate />);
    for (const l of ["Your name", "Your email", "Company you've invested in", "Founder's email", "Note for the Capavate team — not sent to the founder"]) expect(screen.getByLabelText(l)).toBeTruthy();
    const consent = screen.getByTestId("nominate-consent") as HTMLInputElement;
    expect(consent.checked).toBe(false);
    expect(container.querySelector(".nominate__consent")!.textContent).toContain("I declare that I hold a position in this company and that I am an accredited investor. Capavate records this declaration and does not check it.");
    expect(container.textContent).toContain("The founder's address is stored to send the invitation and to honour opt-out.");
    const hp = screen.getByTestId("nominate-honeypot");
    expect(hp.closest("label")!.getAttribute("aria-hidden")).toBe("true");
    expect(hp.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByTestId("nominate-submit").textContent).toBe("Send me the confirmation link");
    expect(container.querySelector("#nominate h2")!.textContent).toContain("Nominate a company");
  });

  it("refuses to submit without the declaration and never calls the server", () => {
    render(<IfNominate />);
    fill(false);
    fireEvent.click(screen.getByTestId("nominate-submit"));
    expect(screen.getByTestId("nominate-error").textContent).toContain("tick the declaration");
    expect(mock.request).not.toHaveBeenCalled();
  });

  it("submits the full body incl. hp_trap and consentDeclared, then shows 'Check your inbox' with the nominator's address — not 'the founder was invited'", async () => {
    render(<IfNominate />);
    fill(true);
    fireEvent.click(screen.getByTestId("nominate-submit"));
    await screen.findByTestId("nominate-success");
    expect(mock.request).toHaveBeenCalledTimes(1);
    const [method, url, body] = mock.request.mock.calls[0]!;
    expect(method).toBe("POST"); expect(url).toBe(NOMINATION_PUBLIC_PATH);
    expect(body).toEqual({ nominatorName: "Jane Investor", nominatorEmail: "jane@example.com", companyName: "TechCo Ltd", founderEmail: "founder@techco.example", note: "Series A, 2024", consentDeclared: true, hp_trap: "" });
    const done = screen.getByTestId("nominate-success");
    expect(done.querySelector("h3")!.textContent).toBe("Check your inbox.");
    expect(done.textContent).toContain("jane@example.com");
    expect(done.textContent).toContain("only after you confirm");
    expect(done.textContent).not.toMatch(/founder (has been|was) (invited|emailed)/i);
    expect(screen.getByTestId("nominate-receipt").textContent).toBe("nom_abc123");
  });

  it("shows the server's message on 429/503 and re-enables the button", async () => {
    mock.request.mockRejectedValueOnce(new ApiError(503, "Nominations are paused while email delivery is unavailable. Please try again later.", "NOMINATIONS_MAIL_UNAVAILABLE", {}));
    render(<IfNominate />);
    fill(true);
    fireEvent.click(screen.getByTestId("nominate-submit"));
    await waitFor(() => expect(screen.getByTestId("nominate-error").textContent).toContain("email delivery is unavailable"));
    expect((screen.getByTestId("nominate-submit") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId("nominate-success")).toBeNull();
  });
});
