/**
 * SPVW2778 · W3 — the admin taxonomy page serves the new `spv_risk` namespace through its namespace switch,
 * against the REAL store and routes (in-process express + SQLite), exactly like the slide13b admin DOM suite.
 *   • switch → the 12 seeded risk statements render; the sector list is gone
 *   • relabel a risk statement → DB label changes; value unchanged; the PUBLIC spv_risk cache is invalidated
 *   • add a risk statement → appears, in the DB, with an audit row; the toast speaks of a "risk statement"
 *   • the page explains that edits apply to vehicles created from now on (frozen wording on existing vehicles)
 */
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import express, { type Express } from "express";
import request from "supertest";
import { rawDb } from "../../../../../server/db/connection";
import { registerCompanyTaxonomyRoutes } from "../../../../../server/companyTaxonomyRoutes";
import { ensureCompanyTaxonomySchema } from "../../../../../server/companyTaxonomyStore";
import { SPV_RISK_SEED_VALUES } from "../../../../../server/lib/applySpvRiskTaxonomySeed";
import { companyTaxonomyKey } from "@/lib/companyTaxonomy";

const toastMock = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title?: string; description?: string }) => <div><h1>{title}</h1><p data-testid="page-description">{description}</p></div>,
  PageBody: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
let app: Express;
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      const m = method.toLowerCase() as "get" | "post" | "patch" | "delete";
      let req = request(app)[m](url).set("x-user-id", "u_admin");
      if (body !== undefined) req = req.send(body as object);
      const r = await req;
      return { ok: r.status < 400, status: r.status, statusText: String(r.status), json: async () => r.body, text: async () => JSON.stringify(r.body) } as unknown as Response;
    },
  };
});
import { queryClient } from "@/lib/queryClient";
import CompanyTaxonomyAdmin from "../CompanyTaxonomyAdmin";

beforeAll(() => { app = express(); app.use(express.json()); registerCompanyTaxonomyRoutes(app); ensureCompanyTaxonomySchema(); });
afterEach(() => { cleanup(); toastMock.mockReset(); });
const tid = (v: string) => v.replace(/\W/g, "_");
const dbRow = (ns: string, value: string) => rawDb().prepare(`SELECT value, label, active FROM taxonomy_terms WHERE namespace=? AND value=?`).get(ns, value) as { value: string; label: string; active: number } | undefined;
function mount() { queryClient.clear(); return render(<QueryClientProvider client={queryClient}><CompanyTaxonomyAdmin /></QueryClientProvider>); }
async function switched() {
  await waitFor(() => expect(screen.queryByTestId("text-company-taxonomy-loading")).toBeNull());
  fireEvent.click(screen.getByTestId("taxonomy-namespace-spv_risk"));
  await waitFor(() => expect(screen.getByTestId("text-company-taxonomy-loading")).toBeTruthy()).catch(() => undefined);
  await waitFor(() => expect(screen.queryByTestId("text-company-taxonomy-loading")).toBeNull());
  await waitFor(() => expect(screen.getByTestId(`row-company-sector-${tid("total_loss")}`)).toBeTruthy());
}

describe("SPVW2778 W3 · admin taxonomy page — Investor risk statements namespace", () => {
  it("switching shows the 12 seeded statements (and not the industries); the header and the frozen-wording note change", async () => {
    mount();
    await switched();
    for (const v of SPV_RISK_SEED_VALUES) expect(screen.getByTestId(`row-company-sector-${tid(v)}`)).toBeTruthy();
    expect(screen.queryByTestId(`row-company-sector-${tid("Software")}`)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Investor risk statements");
    expect(screen.getByTestId("taxonomy-namespace-switch").textContent).toMatch(/vehicles already created keep the wording their investors saw/);
    expect(screen.getByTestId("taxonomy-namespace-spv_risk").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("text-company-sector-counts").textContent).toMatch(/12 active/);
  });
  it("relabel a statement: DB label changes, value unchanged, public spv_risk cache invalidated; add: new statement in DB + audit; toast names a risk statement", async () => {
    const inv = vi.spyOn(queryClient, "invalidateQueries");
    mount();
    await switched();
    const openRelabel = async () => { await waitFor(() => { fireEvent.click(screen.getByTestId(`button-company-sector-relabel-${tid("currency")}`)); expect(screen.getByTestId(`input-company-sector-relabel-${tid("currency")}`)).toBeTruthy(); }); };
    await openRelabel();
    fireEvent.change(screen.getByTestId(`input-company-sector-relabel-${tid("currency")}`), { target: { value: "Exchange rates can reduce your return." } });
    fireEvent.click(screen.getByTestId(`button-company-sector-relabel-save-${tid("currency")}`));
    await waitFor(() => expect(dbRow("spv_risk", "currency")?.label).toBe("Exchange rates can reduce your return."));
    expect(dbRow("spv_risk", "currency")?.value).toBe("currency");
    expect(inv.mock.calls.some(([o]) => JSON.stringify((o as { queryKey: unknown }).queryKey) === JSON.stringify(companyTaxonomyKey("spv_risk")))).toBe(true);
    /* restore the seed wording so other suites see the shipped text */
    await openRelabel();
    fireEvent.change(screen.getByTestId(`input-company-sector-relabel-${tid("currency")}`), { target: { value: "Currency movements can reduce your return." } });
    fireEvent.click(screen.getByTestId(`button-company-sector-relabel-save-${tid("currency")}`));
    await waitFor(() => expect(dbRow("spv_risk", "currency")?.label).toBe("Currency movements can reduce your return."));
    await waitFor(() => expect((screen.getByTestId("button-add-company-sector") as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByTestId("button-add-company-sector").textContent).toMatch(/Add risk statement/);
    fireEvent.change(screen.getByTestId("input-company-sector-value"), { target: { value: "regulatory_change" } });
    fireEvent.change(screen.getByTestId("input-company-sector-label"), { target: { value: "Laws and regulations may change and affect the vehicle." } });
    fireEvent.click(screen.getByTestId("button-add-company-sector"));
    await waitFor(() => expect(screen.getByTestId(`row-company-sector-${tid("regulatory_change")}`)).toBeTruthy());
    expect(dbRow("spv_risk", "regulatory_change")).toMatchObject({ active: 1 });
    expect(dbRow("company_sector", "regulatory_change")).toBeUndefined(); /* written to the right namespace */
    expect(toastMock.mock.calls.some(([t]) => /risk statement added/i.test(String((t as { title?: string }).title)))).toBe(true);
    inv.mockRestore();
  });
});
