/**
 * Wave 6 ADM-14 COL (LD-W6-32) — bank status labels never show the raw key:
 * the approved record's title wins, the seeded title is the fallback, and an
 * unknown value reads in plain words. Submitted values stay the machine keys.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { GuidanceResult } from "@/lib/guidance";

const h = vi.hoisted(() => ({ records: {} as Record<string, unknown> }));
vi.mock("@/lib/guidance", async () => {
  const actual = await vi.importActual<typeof import("@/lib/guidance")>("@/lib/guidance");
  return { ...actual, useGuidance: () => ({ status: "ready", records: h.records, missing: [] }) };
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, bankDetails: [] }) }) as unknown as Response };
});

import { BankDetailList } from "../BankDetailList";
import BankDetails from "@/pages/admin/BankDetails";
import { BANK_STATUS_KEYS, bankStatusLabel } from "../bankGuidance";

const rec = (title: string) => ({ body: "b", title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 });
const g = (records: Record<string, unknown>): GuidanceResult => ({ status: "ready", records: records as GuidanceResult["records"], missing: [] });
const row = (status: string) => ({
  id: `bd_${status}`, subjectKind: "partner", subjectId: "ac_1", country: "CA", currency: "CAD", maskedDisplay: "•••• 1234",
  status, createdBy: "u_a", createdAt: "2026-11-01T00:00:00.000Z", confirmedBy: null, confirmedAt: null, supersededAt: null,
});

afterEach(() => { cleanup(); h.records = {}; });

describe("ADM-14 COL bank status labels", () => {
  it("pending_confirmation reads Waiting with no approved record", () => {
    render(<BankDetailList rows={[row("pending_confirmation")]} guidance={g({})} pendingExpiryDays={undefined} />);
    expect(screen.getByTestId("bank-status").textContent).toBe("Waiting");
  });

  it("the approved record's title wins when there is one", () => {
    render(<BankDetailList rows={[row("pending_confirmation")]} guidance={g({ "bank_detail.status.pending_confirmation": rec("Waiting for a second person") })} pendingExpiryDays={undefined} />);
    expect(screen.getByTestId("bank-status").textContent).toBe("Waiting for a second person");
  });

  it("the seeded titles cover all four statuses, and an unknown value reads in plain words", () => {
    expect(BANK_STATUS_KEYS.map((s) => bankStatusLabel(g({}), s))).toEqual(["Waiting", "In use", "Replaced", "Expired"]);
    expect(bankStatusLabel(g({}), "on_hold")).toBe("On hold");
  });

  it("the admin status dropdown shows labels and still submits the machine keys", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><BankDetails /></QueryClientProvider>);
    const select = (await waitFor(() => screen.getByTestId("admin-bank-status"))) as HTMLSelectElement;
    const options = Array.from(select.querySelectorAll("option"));
    expect(options.map((o) => o.textContent)).toEqual(["Waiting", "In use", "Replaced", "Expired"]);
    expect(options.map((o) => o.value)).toEqual([...BANK_STATUS_KEYS]);
    cleanup();
    h.records = { "bank_detail.status.active": rec("Confirmed") };
    render(<QueryClientProvider client={new QueryClient()}><BankDetails /></QueryClientProvider>);
    const select2 = (await waitFor(() => screen.getByTestId("admin-bank-status"))) as HTMLSelectElement;
    expect(Array.from(select2.querySelectorAll("option")).map((o) => o.textContent)).toEqual(["Waiting", "Confirmed", "Replaced", "Expired"]);
  });
});
