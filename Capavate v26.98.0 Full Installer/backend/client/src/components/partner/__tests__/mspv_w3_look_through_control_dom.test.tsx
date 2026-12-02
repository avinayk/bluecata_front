/**
 * MSPV Wave 3 · G3 · W3-06 · the sponsor's look-through control.
 *
 * The control shows the vehicle's rule and, per holding, whether investors see it. The rule is saved only when it differs from
 * the current one. A holding of a company on the platform has no control (the company decides); a holding of a company that is
 * not on the platform takes a recorded agreement with evidence. A refusal is stated from the record the server names.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isGuidanceRead } from "@/lib/__tests__/_guidanceSeedFixture";
import { g3GuidanceResponse, g3Text } from "@/lib/__tests__/_g3GuidanceFixture";

const api = vi.hoisted(() => ({ view: null as unknown, posts: [] as Array<{ url: string; body: unknown }>, refuseKey: null as string | null }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as unknown as Response;
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (isGuidanceRead(url)) return g3GuidanceResponse(url);
      if (method === "GET" && url === "/api/partner/me/spv/spv_a/look-through") return json(api.view);
      if (method === "POST") {
        api.posts.push({ url, body });
        if (api.refuseKey) throw new actual.ApiError(400, "refused", "COUNTERPARTY_EVIDENCE_REQUIRED", { guidanceKey: api.refuseKey });
        return json({ ok: true });
      }
      throw new Error(`404: ${url}`);
    },
  };
});
import { LookThroughControl, type LookThroughAnswer } from "../LookThroughControl";

afterEach(() => { cleanup(); api.view = null; api.posts = []; api.refuseKey = null; });
const view = (over: Partial<LookThroughAnswer> = {}): LookThroughAnswer => ({
  ok: true, policy: "none",
  holdings: [
    { holdingIndex: 0, holdingId: "dep_1", lineageId: "dep_1", companyName: "Acme Ltd", governedBy: "founder", permission: null, state: "withheld" },
    { holdingIndex: 1, holdingId: "vmh_1", lineageId: "mh_1", companyName: "Northwind Robotics", governedBy: "counterparty_evidence", permission: null, state: "withheld" },
  ], ...over,
});
const mount = (canWrite = true) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LookThroughControl spvId="spv_a" canWrite={canWrite} /></QueryClientProvider>);

describe("sponsor look-through control", () => {
  it("shows the current rule and each holding's state, and saves a different rule only", async () => {
    api.view = view();
    mount();
    await waitFor(() => expect(screen.getByTestId("look-through-current").textContent).toBe(
      g3Text("holding.look_through.ui.policy_current", { policy: g3Text("wizard.look_through.option.none.label") }),
    ));
    expect((screen.getByTestId("look-through-policy-save") as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(within(screen.getByTestId("look-through-holding-0")).getByTestId("look-through-holding-line").textContent).toBe(
      g3Text("holding.look_through.ui.holding_line", { company: "Acme Ltd", state: g3Text("holding.look_through.ui.state.withheld") }),
    ));
    fireEvent.click(screen.getByTestId("look-through-policy-names_only"));
    fireEvent.click(screen.getByTestId("look-through-policy-save"));
    await waitFor(() => expect(api.posts).toEqual([{ url: "/api/partner/me/spv/spv_a/look-through-policy", body: { policy: "names_only" } }]));
  });

  it("offers no control for a company on the platform and records an agreement with evidence for one that is not", async () => {
    api.view = view();
    mount();
    const founderGoverned = await screen.findByTestId("look-through-holding-0");
    expect(founderGoverned.querySelector("[data-testid^='look-through-counterparty-']")).toBeNull();
    const manual = await screen.findByTestId("look-through-counterparty-mh_1");
    fireEvent.change(within(manual).getByTestId("look-through-evidence"), { target: { value: "Email from the company secretary, 4 Nov" } });
    fireEvent.click(within(manual).getByTestId("look-through-grant-marks"));
    await waitFor(() => expect(api.posts).toEqual([{
      url: "/api/partner/me/spv/spv_a/manual-holdings/mh_1/counterparty-permission",
      body: { status: "active", scope: "names_and_marks", evidenceRef: "Email from the company secretary, 4 Nov" },
    }]));
  });

  it("states a refusal from its record, and shows an active permission with a withdraw button", async () => {
    api.view = view({ holdings: [{ holdingIndex: 0, holdingId: "vmh_1", lineageId: "mh_1", companyName: "Northwind Robotics", governedBy: "counterparty_evidence", permission: { status: "active", scope: "names_only" }, state: "withheld" }] });
    api.refuseKey = "holding.look_through.counterparty_evidence";
    mount();
    const manual = await screen.findByTestId("look-through-counterparty-mh_1");
    await waitFor(() => expect(within(manual).getByTestId("look-through-permission").textContent).toBe(
      g3Text("holding.look_through.ui.permission_line", { status: g3Text("holding.look_through.ui.status.active"), scope: `, ${g3Text("holding.look_through.ui.scope.names_only")}` }),
    ));
    fireEvent.click(within(manual).getByTestId("look-through-counterparty-revoke"));
    await waitFor(() => expect(within(manual).getByTestId("look-through-counterparty-refusal").textContent).toBe(g3Text("holding.look_through.counterparty_evidence")));
    expect(api.posts[0]!.body).toMatchObject({ status: "revoked", scope: "names_only" });
  });

  it("without the write flag it reads only: the rule, each holding's state and permission are shown and no form is offered (fix round 3, review C6)", async () => {
    api.view = view({ policy: "names_only", holdings: [
      { holdingIndex: 0, holdingId: "dep_1", lineageId: "dep_1", companyName: "Acme Ltd", governedBy: "founder", permission: null, state: "withheld" },
      { holdingIndex: 1, holdingId: "vmh_1", lineageId: "mh_1", companyName: "Northwind Robotics", governedBy: "counterparty_evidence", permission: { status: "active", scope: "names_only" }, state: "shown" },
    ] });
    mount(false);
    await waitFor(() => expect(screen.getByTestId("look-through-current").textContent).toBe(
      g3Text("holding.look_through.ui.policy_current", { policy: g3Text("wizard.look_through.option.names_only.label") }),
    ));
    await waitFor(() => expect(within(screen.getByTestId("look-through-holding-1")).getByTestId("look-through-holding-line").textContent).toBe(
      g3Text("holding.look_through.ui.holding_line", { company: "Northwind Robotics", state: g3Text("holding.look_through.ui.state.shown") }),
    ));
    const manual = screen.getByTestId("look-through-counterparty-mh_1");
    await waitFor(() => expect(within(manual).getByTestId("look-through-permission").textContent).toBe(
      g3Text("holding.look_through.ui.permission_line", { status: g3Text("holding.look_through.ui.status.active"), scope: `, ${g3Text("holding.look_through.ui.scope.names_only")}` }),
    ));
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByTestId("look-through-policy-save")).toBeNull();
    expect(screen.queryByTestId("look-through-evidence")).toBeNull();
    expect(screen.queryByTestId("look-through-grant-names")).toBeNull();
    expect(screen.queryByTestId("look-through-grant-marks")).toBeNull();
    expect(screen.queryByTestId("look-through-counterparty-revoke")).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(api.posts).toEqual([]);
  });

  it("is mounted by the vehicle page with the managed write flag (managing partner or associate, D-W3-FR3-1) combined with the look_through_policy capability (fix round 3, review C6)", () => {
    // A source assertion, not a render: the vehicle page is too large to mount here, and the claim under review is the exact expression it passes.
    const { readFileSync } = require("node:fs") as typeof import("node:fs");
    const { resolve } = require("node:path") as typeof import("node:path");
    const page = readFileSync(resolve(process.cwd(), "client/src/components/partner/SpvDetailTabs.tsx"), "utf8");
    const mounts = page.match(/<LookThroughControl [^>]*\/>/g) ?? [];
    expect(mounts).toEqual(['<LookThroughControl spvId={spvId} canWrite={canManagedWrite && capabilities.can("look_through_policy")} />']);
  });
});
