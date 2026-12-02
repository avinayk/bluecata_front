import React from "react";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ terminal: true, request: vi.fn() }));
vi.mock("wouter", () => ({
  useRoute: () => [true, { id: "round" }],
  Link: ({ children, href }: any) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/queryClient", () => ({
  apiRequest: (...args: any[]) => { state.request(...args); return Promise.resolve({ json: async () => ({ ok: true }) }); },
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { id: "round", name: "Historical Seed", state: state.terminal ? "closed" : "open", companyId: "co", mfn: false }, isLoading: false, isError: false }),
  useMutation: (options: any) => ({ isPending: false, isError: false, isSuccess: false, mutate: () => options.mutationFn() }),
}));
import RoundHistoricalTerms from "@/pages/admin/RoundHistoricalTerms";
afterEach(() => { cleanup(); state.terminal = true; state.request.mockClear(); });
it("requires a reason and changed term, then submits only the bounded metadata patch", async () => {
  render(<RoundHistoricalTerms />);
  const save = screen.getByRole("button", { name: "Save audited correction" }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("MFN"), { target: { value: "true" } });
  expect(save.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Correction reason"), { target: { value: "Correct from signed documents" } });
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  await waitFor(() => expect(state.request).toHaveBeenCalledWith("PATCH", "/api/admin/rounds/round/historical-terms", { mfn: true, reason: "Correct from signed documents" }));
  expect(screen.queryByLabelText(/target amount/i)).toBeNull();
});
it("makes active round corrections unavailable in the admin view too", () => {
  state.terminal = false;
  render(<RoundHistoricalTerms />);
  expect(screen.getByRole("alert").textContent).toContain("Only terminal rounds");
  expect((screen.getByLabelText("MFN") as HTMLSelectElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Save audited correction" }) as HTMLButtonElement).disabled).toBe(true);
});
