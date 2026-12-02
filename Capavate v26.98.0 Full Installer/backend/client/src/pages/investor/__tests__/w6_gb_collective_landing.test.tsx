/**
 * Wave 6 — the Collective landing renders instead of redirecting on mount.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  navigate: [] as unknown[],
  gate: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (url === "/api/collective/gate-state") return { json: async () => h.gate } as unknown as Response;
      throw new Error(`no fixture for ${url}`);
    },
  };
});
vi.mock("wouter", () => ({
  useLocation: () => ["/investor/collective", (...a: unknown[]) => h.navigate.push(a)],
  Link: ({ children, href, ...rest }: { children?: unknown; href: string }) => (
    <a href={href} {...rest}>
      {children as never}
    </a>
  ),
}));

import Collective from "@/pages/investor/Collective";

function mount(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <Collective />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.navigate.length = 0;
});
afterEach(() => cleanup());

describe("Wave 6 — Collective landing", () => {
  it("non-member: title, sentence and Apply link, no membership link, no navigation on mount", async () => {
    h.gate = { ok: true, isMember: false, accessAllowed: false };
    mount();
    expect(screen.getByTestId("collective-landing-title").textContent).toBe("Capavate Collective");
    expect(screen.getByTestId("collective-landing-intro").textContent).toBe(
      "The Collective is Capavate's member network. Apply to join, or open your membership if you are already a member.",
    );
    const apply = screen.getByTestId("link-collective-landing-apply");
    expect(apply.textContent).toBe("Apply to join");
    expect(apply.getAttribute("href")).toBe("/investor/apply-to-collective");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("link-collective-landing-membership")).toBeNull();
    expect(h.navigate).toEqual([]);
  });

  it("confirmed member: both links, no navigation on mount", async () => {
    h.gate = { ok: true, isMember: true, accessAllowed: true };
    mount();
    const link = await waitFor(() => screen.getByTestId("link-collective-landing-membership"));
    expect(link.textContent).toBe("Open my membership");
    expect(link.getAttribute("href")).toBe("/collective/membership");
    expect(screen.getByTestId("link-collective-landing-apply")).toBeTruthy();
    expect(h.navigate).toEqual([]);
  });

  it("the auto-navigate effect is gone from the source", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(__dirname, "../Collective.tsx"), "utf8");
    expect(src).not.toMatch(/useEffect|navigate\(/);
  });
});
