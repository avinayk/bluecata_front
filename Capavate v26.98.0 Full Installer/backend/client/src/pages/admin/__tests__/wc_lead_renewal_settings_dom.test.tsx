/**
 * Wave C lead, IR-L11 and IR-L15: the renewal settings editor on /admin/fees has inputs for the lapse grace and the
 * payment list visibility window, says per setting whether the stored database value or a default applies, and
 * words an OUT_OF_RANGE refusal from its guidance key. Mocked-network jsdom DOM.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toasts: Array<{ title?: string; description?: string }> = [];
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: (t: { title?: string; description?: string }) => { toasts.push(t); } }) }));

const puts: unknown[] = [];
let putAnswer: { status: number; body: unknown } = { status: 200, body: { ok: true } };
const config = {
  enabled: true, pollIntervalMs: 60_000, leadWindowSec: 86_400, maxConsecutiveFailures: 3, quietAfterWriteMin: 10,
  lapseGraceDays: 14, listVisibilityWindowSec: 600,
  settingSources: { leadWindowSec: "db_row", lapseGraceDays: "db_row", quietAfterWriteMin: "db_row", listVisibilityWindowSec: "missing_column_default" },
  envOverrideAllowed: false, source: "db_row", updatedAt: null, updatedBy: null,
};
vi.mock("@/lib/queryClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/queryClient")>();
  return {
    ...actual,
    apiRequest: vi.fn(async (method: string, url: string, body?: unknown) => {
      if (url.startsWith("/api/guidance")) {
        return new Response(JSON.stringify({ ok: true, missing: [], records: {
          "collective.admin.renewal_settings.out_of_range": { key: "collective.admin.renewal_settings.out_of_range", title: "Setting out of range", body: "One of the settings is outside the range the database allows." },
          "collective.admin.renewal_settings.visibility_out_of_range": { key: "collective.admin.renewal_settings.visibility_out_of_range", title: "Visibility window out of range", body: "The visibility window must be between 60 and 86,400 seconds." },
        } }), { status: 200 });
      }
      if (url === "/api/admin/collective/renewal-worker-config" && method === "GET") {
        return new Response(JSON.stringify({ ok: true, config, envValue: null, running: false }), { status: 200 });
      }
      if (url === "/api/admin/collective/renewal-worker-config" && method === "PUT") {
        puts.push(body);
        if (putAnswer.status !== 200) throw new actual.ApiError(putAnswer.status, "Request failed", "OUT_OF_RANGE", putAnswer.body);
        return new Response(JSON.stringify(putAnswer.body), { status: 200 });
      }
      throw new Error(`unexpected ${method} ${url}`);
    }),
  };
});

import { RenewalWorkerConfigEditor } from "../AdminFeesConsolidated";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><RenewalWorkerConfigEditor /></QueryClientProvider>);
}

describe("renewal settings editor: lapse grace and visibility window", () => {
  beforeEach(() => { toasts.length = 0; puts.length = 0; putAnswer = { status: 200, body: { ok: true } }; });
  afterEach(() => cleanup());

  it("shows both inputs with their stored values and each setting's source", async () => {
    mount();
    const grace = await screen.findByTestId("input-renewal-lapseGraceDays");
    expect((grace as HTMLInputElement).value).toBe("14");
    expect((screen.getByTestId("input-renewal-listVisibilityWindowSec") as HTMLInputElement).value).toBe("600");
    expect(screen.getByTestId("renewal-lapseGraceDays-source").textContent).toMatch(/database/i);
    expect(screen.getByTestId("renewal-listVisibilityWindowSec-source").textContent).toMatch(/default/i);
    expect(screen.queryByTestId("renewal-pollIntervalMs-source")).toBeNull();
  });

  it("Wave D integration: says truthfully when a setting applies, on the card and in the save toast", async () => {
    const sentence = "The lead window, quiet window, grace and visibility settings apply at once. Turning the worker on or off, or changing the poll interval, takes effect at the next server restart.";
    mount();
    const prov = await screen.findByTestId("renewal-worker-config-provenance");
    expect((prov.textContent ?? "").replace(/\s+/g, " ")).toContain(`· ${sentence}`);
    expect(document.body.textContent).not.toMatch(/no restart/i);
    fireEvent.change(screen.getByTestId("input-renewal-lapseGraceDays"), { target: { value: "15" } });
    fireEvent.click(screen.getByTestId("button-save-renewal-worker-config"));
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts[0].description).toBe(sentence);
  });

  it("explains the lapse grace as the ruled sentence (phase 5a item 9): late payment continues, access still lapses", async () => {
    mount();
    await screen.findByTestId("input-renewal-lapseGraceDays");
    expect(document.body.textContent).toContain("How many days after a paid period ends a late renewal payment still continues the membership from the old period end instead of starting a new period. Member access lapses at the period end regardless.");
    expect(document.body.textContent).not.toContain("is still accepted before the membership lapses");
  });

  it("saves only the edited setting and marks an out-of-range value before saving", async () => {
    mount();
    const vis = await screen.findByTestId("input-renewal-listVisibilityWindowSec");
    fireEvent.change(vis, { target: { value: "30" } });
    expect(screen.getByTestId("renewal-listVisibilityWindowSec-invalid").textContent).toMatch(/60 and 86400/);
    fireEvent.change(vis, { target: { value: "900" } });
    fireEvent.click(screen.getByTestId("button-save-renewal-worker-config"));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ listVisibilityWindowSec: 900 });
  });

  it("words an OUT_OF_RANGE refusal from its guidance key", async () => {
    putAnswer = { status: 400, body: { ok: false, error: "OUT_OF_RANGE", code: "OUT_OF_RANGE", guidanceKey: "collective.admin.renewal_settings.visibility_out_of_range" } };
    mount();
    const vis = await screen.findByTestId("input-renewal-listVisibilityWindowSec");
    fireEvent.change(vis, { target: { value: "900" } });
    fireEvent.click(screen.getByTestId("button-save-renewal-worker-config"));
    await waitFor(() => expect(toasts.length).toBe(1));
    expect(toasts[0]).toMatchObject({ title: "Visibility window out of range", description: "The visibility window must be between 60 and 86,400 seconds." });
  });
});
