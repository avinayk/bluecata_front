/**
 * MSPV Wave 0 · W0-08 (LD-38) · the client reader: one batched request with a
 * sorted key list, text rendering with {name} substitution, and the
 * guidance.unavailable literal for a failed read or a missing key.
 */
import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ calls: [] as string[], fail: false, records: {} as Record<string, unknown>, missing: [] as string[] }));
vi.mock("../queryClient", () => ({
  apiRequest: async (_method: string, url: string) => {
    state.calls.push(url);
    if (state.fail) throw new Error("503: GUIDANCE_UNAVAILABLE");
    return { json: async () => ({ ok: true, records: state.records, missing: state.missing }) };
  },
}));

import { GUIDANCE_UNAVAILABLE_TEXT, GuidanceText, interpolate, useGuidance } from "../guidance";
import { GUIDANCE_UNAVAILABLE_TEXT as SHARED_TEXT } from "@shared/guidanceKeys";

function wrap(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  state.calls = [];
  state.fail = false;
  state.records = {};
  state.missing = [];
});

it("asks once for the sorted keys with the options it was given", async () => {
  state.records = { "b.key": { body: "B", title: null, why: null, example: null, version: 1 } };
  state.missing = ["a.key"];
  function Probe() {
    const g = useGuidance(["b.key", "a.key", "b.key"], { jurisdiction: "cayman", audience: "partner" });
    return <p>{`${g.status}|${Object.keys(g.records).join(",")}|${g.missing.join(",")}`}</p>;
  }
  wrap(<Probe />);
  expect(screen.getByText("loading||")).toBeTruthy();
  await waitFor(() => expect(screen.getByText("ready|b.key|a.key")).toBeTruthy());
  expect(state.calls).toEqual(["/api/guidance?keys=a.key%2Cb.key&jurisdiction=cayman&audience=partner"]);
});

it("renders the body as text with {name} substituted, never as HTML", async () => {
  state.records = { "esign.attribution.on_behalf": { body: "recorded by {name} on behalf of you <b>", title: null, why: null, example: null, version: 1 } };
  const { container } = wrap(<GuidanceText k="esign.attribution.on_behalf" vars={{ name: "Ada Lovelace" }} />);
  await waitFor(() => expect(container.textContent).toBe("recorded by Ada Lovelace on behalf of you <b>"));
  expect(container.querySelector("b")).toBeNull();
});

it("shows the unavailable literal for a missing key and for a failed read", async () => {
  state.missing = ["x.missing"];
  const first = wrap(<GuidanceText k="x.missing" />);
  await waitFor(() => expect(first.container.textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
  cleanup();
  state.fail = true;
  const second = wrap(<GuidanceText k="x.failed" />);
  await waitFor(() => expect(second.container.textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
  expect(GUIDANCE_UNAVAILABLE_TEXT).toBe(SHARED_TEXT);
});

it("asks for nothing when given no keys, and leaves unknown tokens as written", () => {
  function Probe() {
    return <p>{useGuidance([]).status}</p>;
  }
  wrap(<Probe />);
  expect(screen.getByText("ready")).toBeTruthy();
  expect(state.calls).toEqual([]);
  expect(interpolate("{a} and {b}", { a: 1 })).toBe("1 and {b}");
});
