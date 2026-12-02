/**
 * MSPV Wave 0 · W0-12 — the founder's report list says who a sent report was addressed to,
 * including a vehicle read for by its sponsor's managing partners, and the send picker
 * marks a vehicle row. The reader clause is a guidance record; the counts come from the
 * server's recipientSummary. Without a summary the old wording stays.
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  calls: [] as string[],
  reports: [] as any[],
  holders: [] as any[],
  records: {} as Record<string, unknown>,
  guidanceFails: false,
}));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => "co_x" }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/AppShell", () => ({
  PageBody: ({ children }: { children?: ReactNode }) => <main>{children}</main>,
  PageHeader: ({ title }: { title?: string }) => <h1>{title}</h1>,
}));
vi.mock("@/lib/queryClient", async () => ({
  ...(await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient")),
  apiRequest: async (_m: string, url: string) => {
    state.calls.push(url);
    if (url.startsWith("/api/guidance")) {
      if (state.guidanceFails) throw new Error("503: GUIDANCE_UNAVAILABLE");
      return { json: async () => ({ ok: true, records: state.records, missing: [] }) };
    }
    if (url.endsWith("/recipients")) return { json: async () => state.holders };
    return { json: async () => state.reports };
  },
}));

import Reports, { sentToLine, vehicleReaderClause } from "../Reports";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";
import { fmtDate } from "@/lib/format";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const rec = (body: string) => ({ body, title: null, why: null, example: null, version: 1 });
const SENT = "2026-06-21T10:00:00.000Z";
const mkReport = (over: Record<string, unknown>) => ({
  id: "rpt1", companyId: "co_x", template: "quarterly_update", title: "Q2", period: "2026-Q2", status: "sent", sentAt: SENT,
  recipients: ["u1", "spv1"], recipientsCount: 2, sections: [], readReceipts: [], schedule: null,
  metricsSnapshot: { raisedToDateUsd: 0, capTableHolders: null, softCirclePipelineUsd: 0, activeRounds: 0 }, ...over,
});
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><Reports /></QueryClientProvider>);
}
afterEach(() => { cleanup(); state.calls = []; state.reports = []; state.holders = []; state.records = {}; state.guidanceFails = false; });

const ready = (records: Record<string, any>) => ({ status: "ready" as const, records, missing: [] });
const loading = { status: "loading" as const, records: {}, missing: [] };

describe("W0-12 · sentToLine", () => {
  const g = ready({ "reports.recipient.vehicle": rec("read by its sponsor's managing partners, {readerCount} in all"), "reports.recipient.vehicle_no_reader": rec("read by nobody yet") });
  const when = fmtDate(SENT);

  it("one vehicle with readers: people, vehicle, and the guidance clause with the count", () => {
    expect(sentToLine(SENT, 2, { people: 12, vehicles: [{ vehicleId: "s", name: "V One", readerCount: 3 }] }, g))
      .toBe(`Sent ${when} to 12 people and 1 vehicle (read by its sponsor's managing partners, 3 in all)`);
  });
  it("a vehicle with no active managing partner uses the no-reader sentence", () => {
    expect(sentToLine(SENT, 2, { people: 1, vehicles: [{ vehicleId: "s", name: "V One", readerCount: 0 }] }, g))
      .toBe(`Sent ${when} to 1 person and 1 vehicle (read by nobody yet)`);
  });
  it("several vehicles are named", () => {
    expect(sentToLine(SENT, 3, { people: 2, vehicles: [{ vehicleId: "a", name: "A", readerCount: 1 }, { vehicleId: "b", name: "B", readerCount: 0 }] }, g))
      .toBe(`Sent ${when} to 2 people and 2 vehicles (A: read by its sponsor's managing partners, 1 in all; B: read by nobody yet)`);
  });
  it("no vehicles: just the people", () => {
    expect(sentToLine(SENT, 4, { people: 4, vehicles: [] }, g)).toBe(`Sent ${when} to 4 people`);
  });
  it("no summary: the old wording", () => {
    expect(sentToLine(SENT, 5, null, g)).toBe(`Sent ${when} to 5 recipients`);
    expect(sentToLine(SENT, 5, undefined, g)).toBe(`Sent ${when} to 5 recipients`);
  });
  it("while guidance loads the clause is left out, and an unreadable record shows the one literal", () => {
    const s = { people: 1, vehicles: [{ vehicleId: "s", name: "V", readerCount: 2 }] };
    expect(sentToLine(SENT, 2, s, loading)).toBe(`Sent ${when} to 1 person and 1 vehicle`);
    expect(vehicleReaderClause(ready({}), 2)).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});

describe("W0-12 · the Reports page", () => {
  it("asks for the two vehicle keys as the founder audience and renders the line from recipientSummary", async () => {
    state.records = {
      "reports.recipient.vehicle": rec("read by its sponsor's managing partners, {readerCount} in all"),
      "reports.recipient.vehicle_no_reader": rec("read by nobody yet"),
    };
    state.reports = [mkReport({ recipientSummary: { people: 1, vehicles: [{ vehicleId: "spv1", name: "V One", readerCount: 2 }] } })];
    mount();
    await waitFor(() => expect(screen.getByTestId("text-sent-to-rpt1").textContent)
      .toBe(`Sent ${fmtDate(SENT)} to 1 person and 1 vehicle (read by its sponsor's managing partners, 2 in all)`));
    const g = state.calls.filter((u) => u.startsWith("/api/guidance"));
    const url = new URL(g[0]!, "http://x");
    expect(url.searchParams.get("keys")!.split(",").sort()).toEqual(["reports.recipient.vehicle", "reports.recipient.vehicle_no_reader"]);
    expect(url.searchParams.get("audience")).toBe("founder");
  });

  it("keeps the old wording when the server sent no summary", async () => {
    state.reports = [mkReport({ recipientSummary: null })];
    mount();
    await waitFor(() => expect(screen.getByTestId("text-sent-to-rpt1").textContent).toBe(`Sent ${fmtDate(SENT)} to 2 recipients`));
  });

  it("the send picker marks a vehicle row with its reader clause, and no note on a person", async () => {
    state.records = { "reports.recipient.vehicle": rec("read by its sponsor's managing partners, {readerCount} in all"), "reports.recipient.vehicle_no_reader": rec("read by nobody yet") };
    state.reports = [mkReport({ id: "rpt2", status: "draft", sentAt: null, recipients: [], recipientsCount: 0, recipientSummary: { people: 0, vehicles: [] } })];
    state.holders = [
      { userId: "u1", name: "Hal Holder", email: "hal@example.test", ownershipPct: 1, vehicle: null },
      { userId: "spv1", name: "V One", email: "", ownershipPct: 2, vehicle: { readerCount: 0 } },
      { userId: "spv2", name: "V Two", email: "", ownershipPct: 2, vehicle: { readerCount: 3 } },
    ];
    mount();
    fireEvent.click(await screen.findByTestId("button-send-rpt2"));
    await waitFor(() => expect(screen.getByTestId("note-vehicle-spv1").textContent).toBe("Investment vehicle, read by nobody yet"));
    expect(screen.getByTestId("note-vehicle-spv2").textContent).toBe("Investment vehicle, read by its sponsor's managing partners, 3 in all");
    expect(screen.queryByTestId("note-vehicle-u1")).toBeNull();
  });
});

/* ==========================================================================
 * Drift guard: the page is rendered against the bodies the 0259 migration seeds, read
 * from the migration file itself. A body that asks for a variable the page does not pass
 * (a literal "{vehicleName}" on screen) fails here.
 * ======================================================================== */

/** Read the column list and the VALUES tuple of the 0259 INSERT for `key`. */
function seededRecord(key: string): Record<string, string | null> {
  const sql = readFileSync(resolve(process.cwd(), "server/db/migrations/0259_mspv_w0_guidance_seed.sql"), "utf8");
  const lines = sql.split("\n").filter((l) => l.startsWith("INSERT OR IGNORE INTO guidance_record") && l.includes(`, '${key}', `));
  if (lines.length !== 1) throw new Error(`expected one 0259 row for ${key}, found ${lines.length}`);
  const line = lines[0]!;
  const cols = /\(([^)]*)\) VALUES \(/.exec(line)![1]!.split(",").map((c) => c.trim());
  const rest = line.slice(line.indexOf(") VALUES (") + ") VALUES (".length);
  const vals: Array<string | null> = [];
  let i = 0;
  while (i < rest.length) {
    while (rest[i] === " ") i++;
    if (rest[i] === "'") {
      let out = ""; i++;
      for (;;) {
        if (rest[i] === "'" && rest[i + 1] === "'") { out += "'"; i += 2; continue; }
        if (rest[i] === "'") { i++; break; }
        out += rest[i++];
      }
      vals.push(out);
    } else {
      let tok = "";
      while (i < rest.length && rest[i] !== "," && rest[i] !== ")") tok += rest[i++];
      vals.push(tok.trim() === "NULL" ? null : tok.trim());
    }
    while (rest[i] === " ") i++;
    if (rest[i] === ",") { i++; continue; }
    break;
  }
  expect(vals.length).toBe(cols.length);
  return Object.fromEntries(cols.map((c, n) => [c, vals[n]!]));
}

describe("W0-12 · the page against the seeded 0259 bodies", () => {
  it("the two seeded records are founder-audience, approved, and ask only for {readerCount}", () => {
    for (const key of ["reports.recipient.vehicle", "reports.recipient.vehicle_no_reader"]) {
      const r = seededRecord(key);
      expect(r.status).toBe("approved");
      expect(r.audience).toBe("founder");
      const tokens = Array.from(String(r.body).matchAll(/\{(\w+)\}/g)).map((m) => m[1]);
      for (const t of tokens) expect(t).toBe("readerCount");
    }
  });

  it("renders the count line with the seeded bodies: no unresolved token, no vehicle name token", async () => {
    state.records = {
      "reports.recipient.vehicle": rec(String(seededRecord("reports.recipient.vehicle").body)),
      "reports.recipient.vehicle_no_reader": rec(String(seededRecord("reports.recipient.vehicle_no_reader").body)),
    };
    state.reports = [
      mkReport({ id: "rptA", recipientSummary: { people: 3, vehicles: [{ vehicleId: "spv1", name: "V One", readerCount: 2 }] } }),
      mkReport({ id: "rptB", recipientSummary: { people: 3, vehicles: [{ vehicleId: "spv2", name: "V Two", readerCount: 0 }] } }),
    ];
    mount();
    await waitFor(() => expect(screen.getByTestId("text-sent-to-rptA").textContent).toContain("read by"));
    for (const id of ["rptA", "rptB"]) {
      const t = screen.getByTestId(`text-sent-to-${id}`).textContent!;
      expect(t).not.toMatch(/\{[^}]*\}/);
      expect(t).not.toContain("V One");
      expect(t).not.toContain("V Two");
    }
    expect(screen.getByTestId("text-sent-to-rptA").textContent).toContain("2 in all");
    expect(screen.getByTestId("text-sent-to-rptB").textContent).toContain("read by nobody yet");
  });
});
