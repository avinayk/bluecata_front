/**
 * MSPV Wave 1 · W1-15 · the investor Banking page, the partner BankingCard and the admin bank list: masked
 * display only, status labels and the expiry template from the stored number of days, entry sends the
 * fields once, the entity is carried as a query, a second-person confirmation, and a refusal shown from the
 * record its key names.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: any }>,
  rows: [] as any[],
  pending: [] as any[],
  refuse: null as null | string,
}));

vi.mock("@/lib/queryClient", () => {
  class ApiError extends Error {
    status: number;
    code: string | null;
    payload: unknown;
    constructor(status: number, message: string, code: string | null, payload: unknown) {
      super(message);
      this.status = status;
      this.code = code;
      this.payload = payload;
    }
  }
  return {
    ApiError,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      state.calls.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
        const records: Record<string, unknown> = {};
        for (const k of keys) records[k] = { title: `T:${k}`, body: k === "bank_detail.expiry" ? "Open for {days} days" : `B:${k}`, why: null, example: null, version: 1 };
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      if (method === "GET") return { json: async () => ({ bankDetails: state.rows, pendingForInvestors: state.pending, keyState: "present", pendingExpiryDays: 30 }) };
      if (state.refuse) throw new ApiError(403, "no", "X", { error: "X", guidanceKey: state.refuse });
      return { json: async () => ({}) };
    },
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  ),
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import Banking from "../../../pages/investor/Banking";
import BankDetails from "../../../pages/admin/BankDetails";
import { BankingCard } from "../../partner/managed/BankingCard";
import { BANK_GUIDANCE_KEYS } from "../bankGuidance";

const row = (over: Record<string, unknown> = {}) => ({
  id: "bd_1", subjectKind: "investor", subjectId: "inv_1", country: "CA", currency: "CAD", maskedDisplay: "\u2022\u2022\u2022\u2022 1234",
  status: "pending_confirmation", createdBy: "u_1", createdAt: "2026-05-01T00:00:00.000Z", confirmedBy: null, confirmedAt: null, supersededAt: null, ...over,
});

function mount(node: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.rows = [];
  state.pending = [];
  state.refuse = null;
});

it("investor page requests one guidance batch, lists the masked record, its status and the expiry days", async () => {
  state.rows = [row()];
  mount(<Banking />);
  await waitFor(() => expect(screen.getAllByTestId("bank-row")).toHaveLength(1));
  const batch = state.calls.filter((c) => c.url.startsWith("/api/guidance")).find((c) => BANK_GUIDANCE_KEYS.every((k) => decodeURIComponent(c.url).includes(k)));
  expect(batch).toBeTruthy();
  expect(screen.getByTestId("bank-masked").textContent).toBe("\u2022\u2022\u2022\u2022 1234");
  expect(screen.getByTestId("bank-status").textContent).toBe("T:bank_detail.status.pending_confirmation");
  expect(screen.getByTestId("bank-expiry").textContent).toBe("Open for 30 days");
  expect(screen.queryByTestId("bank-confirm")).toBeNull();
});

it("shows the empty text and sends the details once, then clears the account number", async () => {
  mount(<Banking />);
  await waitFor(() => expect(screen.getByTestId("bank-empty").textContent).toBe("B:bank_detail.empty"));
  for (const [id, v] of [["holderName", "Ada"], ["institutionName", "Bank"], ["country", "ca"], ["currency", "cad"], ["accountNumber", "123456789"]] as const) {
    fireEvent.change(screen.getByTestId(`bank-${id}`), { target: { value: v } });
  }
  fireEvent.click(screen.getByTestId("bank-save"));
  await waitFor(() => expect(state.calls.some((c) => c.method === "PUT")).toBe(true));
  const put = state.calls.find((c) => c.method === "PUT")!;
  expect(put.url).toBe("/api/investor/me/bank-details");
  expect(put.body).toMatchObject({ country: "CA", currency: "CAD", holderName: "Ada", institutionName: "Bank", accountNumber: "123456789" });
  await waitFor(() => expect(screen.getByTestId("bank-saved").textContent).toBe("B:bank_detail.second_confirmation"));
  expect((screen.getByTestId("bank-accountNumber") as HTMLInputElement).value).toBe("");
});

it("carries the entity as a query and shows a refusal from its record", async () => {
  state.refuse = "bank_detail.error.invalid";
  mount(<Banking entityId="ent_7" />);
  await waitFor(() => expect(state.calls.some((c) => c.method === "GET" && c.url === "/api/investor/me/bank-details?entityId=ent_7")).toBe(true));
  fireEvent.click(screen.getByTestId("bank-save"));
  await waitFor(() => expect(screen.getByTestId("bank-refusal").textContent).toBe("B:bank_detail.error.invalid"));
  expect(state.calls.find((c) => c.method === "PUT")?.url).toBe("/api/investor/me/bank-details?entityId=ent_7");
});

it("partner card lists the vehicle record and the investors waiting, and confirms one", async () => {
  state.rows = [row({ id: "bd_v", subjectKind: "vehicle", subjectId: "spv_1" })];
  state.pending = [row({ id: "bd_i" })];
  mount(<BankingCard spvId="spv_1" canWrite />);
  await waitFor(() => expect(screen.getByTestId("banking-pending-investors")).toBeTruthy());
  expect(screen.getAllByTestId("bank-row")).toHaveLength(2);
  fireEvent.click(screen.getAllByTestId("bank-confirm")[1]);
  await waitFor(() => expect(state.calls.some((c) => c.method === "POST" && c.url === "/api/partner/me/spv/spv_1/bank-details/bd_i/confirm")).toBe(true));
});

it("partner card shows a confirmation refusal and offers no entry or confirm to a role that cannot write", async () => {
  state.rows = [row({ id: "bd_v", subjectKind: "vehicle", subjectId: "spv_1" })];
  state.refuse = "bank_detail.error.same_actor";
  mount(<BankingCard spvId="spv_1" canWrite />);
  fireEvent.click(await screen.findByTestId("bank-confirm"));
  await waitFor(() => expect(screen.getByTestId("banking-refusal").textContent).toBe("B:bank_detail.error.same_actor"));
  cleanup();
  mount(<BankingCard spvId="spv_1" canWrite={false} />);
  await waitFor(() => expect(screen.getAllByTestId("bank-row")).toHaveLength(1));
  expect(screen.queryByTestId("bank-confirm")).toBeNull();
  expect(screen.queryByTestId("bank-form")).toBeNull();
});

it("admin list reads by status and confirms", async () => {
  state.rows = [row()];
  mount(<BankDetails />);
  await waitFor(() => expect(screen.getAllByTestId("bank-row")).toHaveLength(1));
  expect(state.calls.some((c) => c.url === "/api/admin/bank-details?status=pending_confirmation")).toBe(true);
  fireEvent.change(screen.getByTestId("admin-bank-status"), { target: { value: "active" } });
  await waitFor(() => expect(state.calls.some((c) => c.url === "/api/admin/bank-details?status=active")).toBe(true));
  fireEvent.change(screen.getByTestId("admin-bank-status"), { target: { value: "pending_confirmation" } });
  fireEvent.click(await screen.findByTestId("bank-confirm"));
  await waitFor(() => expect(state.calls.some((c) => c.method === "POST" && c.url === "/api/admin/bank-details/bd_1/confirm")).toBe(true));
});
