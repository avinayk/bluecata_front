/**
 * Release 26.98.0, wave 4 part A, item S11: on a phone the bottom row of the post box wraps, so that "Draft" and
 * "Post" can be reached. From 640 pixels the row is one row, as before.
 *
 * The row is the parent of the audience box. It is drawn here the three ways the product draws it: on a partner's
 * pages, on an investor's and on a founder's. A test of this kind reads the classes; the widths themselves are
 * measured on the built pages by the release's pictures.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PostsFeed } from "../PostsFeed";
import { RoleProvider } from "@/lib/role";

if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false;
if (!Element.prototype.setPointerCapture) Element.prototype.setPointerCapture = () => {};
if (!Element.prototype.releasePointerCapture) Element.prototype.releasePointerCapture = () => {};

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const entitlementCtx = {
  userId: "u_r98_composer",
  founder: { companies: [], activeCompanyId: "co_r98" },
  investor: { invitedRounds: [], capTablePositions: [], state: "NONE" },
  collective: { status: "none", role: null, expiresAt: null },
  isAdmin: false,
  isAuthed: true,
};
vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return { ...actual, useEntitlement: () => ({ data: entitlementCtx, isLoading: false }) };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && url.startsWith("/api/comms/posts")) return jsonResponse([]);
    if (method === "GET" && url === "/api/comms/me") return jsonResponse({ id: "u_r98_composer", legalName: "Pat Example" });
    throw new Error(`unhandled ${method} ${url}`);
  });
});
afterEach(() => {
  cleanup();
});

function draw(props: { role: "founder" | "investor"; basePath?: string }) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => (await apiRequestMock("GET", (queryKey as [string])[0])).json(),
      },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <PostsFeed role={props.role} basePath={props.basePath} />
      </RoleProvider>
    </QueryClientProvider>,
  );
}

/** The five things of the row, in the order they stand today. */
const IN_ORDER = ["select-post-visibility", "label-post-schedule", "button-post-preview", "button-post-save-draft", "button-post-submit"];

async function row(): Promise<HTMLElement> {
  const box = await screen.findByTestId("select-post-visibility");
  return box.parentElement as HTMLElement;
}
const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

function expectWraps(el: HTMLElement): void {
  const list = classes(el);
  expect(list).toContain("flex-wrap");
  expect(list).toContain("sm:flex-nowrap");
  /* The whole class list, so that nothing else on the row moved. */
  expect(list).toEqual(["flex", "flex-wrap", "items-center", "justify-between", "gap-2", "sm:flex-nowrap"]);
  /* The wrap is for a phone only: no class without a prefix forbids it, and none allows it from 640 pixels. */
  expect(list).not.toContain("flex-nowrap");
  expect(list).not.toContain("sm:flex-wrap");
}

describe("the post box, its bottom row", () => {
  it("as a partner, the parent of the audience box carries flex-wrap and sm:flex-nowrap", async () => {
    draw({ role: "investor", basePath: "/collective/partner" });
    expectWraps(await row());
  });

  it("as an investor, the same", async () => {
    draw({ role: "investor" });
    expectWraps(await row());
  });

  it("as a founder, the same", async () => {
    draw({ role: "founder" });
    expectWraps(await row());
  });

  it("the row's five children are drawn in today's order with their test ids", async () => {
    for (const props of [{ role: "investor" as const, basePath: "/collective/partner" }, { role: "investor" as const }, { role: "founder" as const }]) {
      draw(props);
      const el = await row();
      const ids = Array.from(el.children).map((c) => c.getAttribute("data-testid")).filter((id): id is string => !!id);
      expect(ids).toEqual(IN_ORDER);
      for (const id of IN_ORDER) expect(screen.getByTestId(id).parentElement).toBe(el);
      expect(screen.getByTestId("label-post-schedule").textContent).toContain("Schedule for later (optional)");
      expect(screen.getByTestId("post-schedule-datetime")).toBeTruthy();
      expect(screen.getByTestId("button-post-preview").textContent).toContain("Preview");
      expect(screen.getByTestId("button-post-save-draft").textContent).toContain("Draft");
      expect(screen.getByTestId("button-post-submit").textContent).toContain("Post");
      cleanup();
    }
  });
});
