/**
 * Fix release v26.87.0 · CAP-05 — the M&A readiness card states what the server
 * answered: a null score is a sentence, a failed read is an error line, an empty
 * history is "No trend is on record." and no delta chip is drawn without a delta.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MnaReadinessCard } from "../MnaReadinessCard";

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return { ...actual, Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a> };
});

const companyId = "co_w6_ga_card";

function answer(status: number, body: unknown) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
}

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MnaReadinessCard companyId={companyId} />
    </QueryClientProvider>,
  );
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("CAP-05 — M&A readiness card", () => {
  it("a null score prints the profile sentence and never a number; the Apply control stays", async () => {
    answer(200, { companyId, score: null, unavailableReason: "no_profile_on_record", history: [], dimensions: [] });
    mount();
    await waitFor(() => expect(screen.getByTestId("text-mna-score-missing")).toBeTruthy());
    expect(screen.getByTestId("text-mna-score-missing").textContent).toBe("Complete the company profile to see a readiness score.");
    expect(screen.queryByTestId("text-mna-score")).toBeNull();
    expect(screen.queryByTestId("text-mna-error")).toBeNull();
    expect(screen.getByTestId("button-mna-apply")).toBeTruthy();
    expect(screen.getByTestId("card-mna-readiness-empty").textContent ?? "").not.toMatch(/\d+\s*\/\s*100/);
  });

  it("an HTTP failure renders the error line, not the unreviewed card alone", async () => {
    answer(503, { ok: false, error: "MA_READINESS_UNAVAILABLE" });
    mount();
    await waitFor(() => expect(screen.getByTestId("text-mna-error")).toBeTruthy());
    expect(screen.getByTestId("text-mna-error").textContent).toBe("We could not read the readiness score. Refresh the page to try again.");
    expect(screen.queryByTestId("text-mna-score-missing")).toBeNull();
    expect(screen.getByTestId("button-mna-apply")).toBeTruthy();
  });

  it("an empty history renders the empty-trend line, hides the subtitle by class and draws no chips", async () => {
    answer(200, { companyId, score: 62, history: [], dimensions: [{ name: "Governance", score: 72 }] });
    const { container } = mount();
    await waitFor(() => expect(screen.getByTestId("text-mna-score")).toBeTruthy());
    expect(screen.getByTestId("text-mna-score").textContent).toContain("62");
    expect(screen.getByTestId("text-mna-trend-empty").textContent).toBe("No trend is on record.");
    const subtitle = Array.from(container.querySelectorAll("p")).find((p) => p.textContent === "30-day trend across all 5 dimensions");
    expect(subtitle).toBeTruthy();
    expect(subtitle!.className.split(/\s+/)).toContain("hidden");
    expect(container.textContent ?? "").not.toMatch(/Improving|Declining/);
  });

  it("two or more history points show the subtitle and no empty-trend line", async () => {
    answer(200, {
      companyId, score: 70,
      history: [{ ts: "2026-11-01", score: 60 }, { ts: "2026-11-02", score: 70 }],
      dimensions: [{ name: "Governance", score: 72, deltaPct: 4 }],
    });
    const { container } = mount();
    await waitFor(() => expect(screen.getByTestId("text-mna-score")).toBeTruthy());
    expect(screen.queryByTestId("text-mna-trend-empty")).toBeNull();
    const subtitle = Array.from(container.querySelectorAll("p")).find((p) => p.textContent === "30-day trend across all 5 dimensions");
    expect(subtitle!.className.split(/\s+/)).not.toContain("hidden");
    expect(container.textContent ?? "").toMatch(/Improving/);
  });
});
