/**
 * Wave 6 · G-01 part 2 · the structural fallback of guidanceBody, guidanceTitle and GuidanceText.
 *
 * Without a fallback the loading and absent behaviour is unchanged (empty or nothing while loading, the
 * unavailable sentence when no record is read). With a fallback, loading and absent both show the fallback
 * (interpolated for GuidanceText). An approved record always wins, and guidanceTitle keeps its title-to-body
 * precedence.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  records: {} as Record<string, { body: string; title: string | null; version: number }>,
  hold: false,
}));
vi.mock("@/lib/queryClient", async (original) => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return {
    ...actual,
    apiRequest: async (_method: string, url: string) => {
      if (state.hold) return new Promise(() => undefined);
      const keys = (new URL(url, "http://fixture").searchParams.get("keys") ?? "").split(",");
      const records = Object.fromEntries(keys.filter((k) => state.records[k]).map((k) => [k, state.records[k]]));
      return { json: async () => ({ ok: true, records, missing: keys.filter((k) => !state.records[k]) }) };
    },
  };
});

import { GUIDANCE_UNAVAILABLE_TEXT, GuidanceText, guidanceBody, guidanceTitle, type GuidanceResult } from "@/lib/guidance";

const loading = { status: "loading", records: {} } as unknown as GuidanceResult;
const ready = (records: Record<string, { body: string; title: string | null }>) => ({ status: "ready", records } as unknown as GuidanceResult);

afterEach(() => { cleanup(); state.records = {}; state.hold = false; });

function mount(node: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
}

describe("guidanceBody and guidanceTitle", () => {
  it("without a fallback: empty while loading, the unavailable sentence when absent", () => {
    expect(guidanceBody(loading, "a.b")).toBe("");
    expect(guidanceTitle(loading, "a.b")).toBe("");
    expect(guidanceBody(ready({}), "a.b")).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(guidanceTitle(ready({}), "a.b")).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
  it("with a fallback: the fallback while loading and when absent", () => {
    expect(guidanceBody(loading, "a.b", "Save")).toBe("Save");
    expect(guidanceTitle(loading, "a.b", "Save")).toBe("Save");
    expect(guidanceBody(ready({}), "a.b", "Save")).toBe("Save");
    expect(guidanceTitle(ready({}), "a.b", "Save")).toBe("Save");
    const failed = { status: "unavailable", records: {}, missing: ["a.b"] } as unknown as GuidanceResult;
    expect(guidanceBody(failed, "a.b", "Save")).toBe("Save");
    expect(guidanceBody(failed, "a.b")).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
  it("an approved record always wins, and the title falls back to the body", () => {
    const g = ready({ "a.b": { body: "Approved body", title: "Approved title" }, "c.d": { body: "Body only", title: null } });
    expect(guidanceBody(g, "a.b", "Save")).toBe("Approved body");
    expect(guidanceTitle(g, "a.b", "Save")).toBe("Approved title");
    expect(guidanceTitle(g, "c.d", "Save")).toBe("Body only");
  });
});

describe("GuidanceText", () => {
  it("renders nothing while loading without a fallback, and the interpolated fallback with one", () => {
    state.hold = true;
    mount(<><span data-testid="plain"><GuidanceText k="x.y" /></span><span data-testid="fb"><GuidanceText k="x.y" fallback="Version {version}" vars={{ version: 3 }} /></span></>);
    expect(screen.getByTestId("plain").textContent).toBe("");
    expect(screen.getByTestId("fb").textContent).toBe("Version 3");
  });
  it("shows the unavailable sentence when absent without a fallback, and the fallback with one", async () => {
    mount(<><span data-testid="plain"><GuidanceText k="x.y" /></span><span data-testid="fb"><GuidanceText k="x.z" fallback="Save {what}" vars={{ what: "it" }} /></span></>);
    expect(await screen.findByText(GUIDANCE_UNAVAILABLE_TEXT)).toBeTruthy();
    expect(screen.getByTestId("plain").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(screen.getByTestId("fb").textContent).toBe("Save it");
  });
  it("shows the approved record over the fallback", async () => {
    state.records = { "x.y": { body: "Approved {n}", title: null, version: 1 } };
    mount(<span data-testid="fb"><GuidanceText k="x.y" fallback="Seeded {n}" vars={{ n: 2 }} /></span>);
    expect(await screen.findByText("Approved 2")).toBeTruthy();
  });
});
