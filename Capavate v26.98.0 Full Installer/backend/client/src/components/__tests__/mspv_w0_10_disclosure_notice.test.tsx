/**
 * MSPV Wave 0 · W0-10 · DisclosureNotice: shows the active version's text and
 * version, records acceptance through POST /api/legal/consent with the
 * disclosure's consent id, version and context, and offers nothing to accept
 * when no version is active. Its own sentences come from guidance records.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  writes: [] as { method: string; url: string; body: unknown }[],
  accepted: false,
  reads: [] as string[],
  guidanceFails: false,
  acceptFails: false,
}));

const GUIDANCE: Record<string, string> = {
  "disclosure.notice.read_failed": "Read failed text.",
  "disclosure.notice.no_approved_text": "No approved text.",
  "disclosure.notice.accept_failed": "Not recorded: {reason}",
};

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  class ApiError extends Error {
    constructor(public status: number, message: string, public code: string | null) {
      super(message);
    }
  }
  const queryClient = new QC({ defaultOptions: { queries: { retry: false } } });
  return {
    ApiError,
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET" && url.startsWith("/api/guidance?")) {
        if (state.guidanceFails) throw new ApiError(503, "Guidance cannot be read right now.", "GUIDANCE_UNAVAILABLE");
        const keys = (new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
        const records: Record<string, unknown> = {};
        for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
        return { json: async () => ({ ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) }) };
      }
      if (method === "GET") {
        state.reads.push(url);
        if (url.startsWith("/api/disclosures/broken")) throw new ApiError(500, "Server error.", null);
        if (url.startsWith("/api/disclosures/none.active")) throw new ApiError(404, "No version.", "DISCLOSURE_UNKNOWN");
        return {
          json: async () => ({
            ok: true,
            disclosure: {
              id: "dv_1",
              disclosureKey: "managed_vehicle.responsibilities",
              version: "3",
              language: "en",
              jurisdictionCode: "cayman",
              body: "Paragraph one.\n\nParagraph two.",
              consentDocumentId: "disclosure:managed_vehicle.responsibilities:en:cayman",
            },
            accepted: state.accepted,
          }),
        };
      }
      state.writes.push({ method, url, body });
      if (state.acceptFails) throw new ApiError(400, "The ledger refused it.", "DISCLOSURE_VERSION_NEVER_ACTIVE");
      state.accepted = true;
      return { json: async () => ({ ok: true, recorded: ["lc_1"], documentVersion: "3" }) };
    },
  };
});

import { queryClient } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import { DisclosureNotice } from "../DisclosureNotice";

function mount(node: React.ReactNode) {
  return render(<QueryClientProvider client={queryClient as unknown as QueryClient}>{node}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
  state.reads = [];
  state.accepted = false;
  state.guidanceFails = false;
  state.acceptFails = false;
});

it("shows the active text and version, and accepting writes one consent for that version", async () => {
  const onAccepted = vi.fn();
  mount(<DisclosureNotice disclosureKey="managed_vehicle.responsibilities" jurisdictionCode="cayman" onAccepted={onAccepted} />);
  const body = await screen.findByTestId("disclosure-body-managed_vehicle.responsibilities");
  expect(body.textContent).toBe("Paragraph one.\n\nParagraph two.");
  expect(state.reads[0]).toBe("/api/disclosures/managed_vehicle.responsibilities?language=en&jurisdiction=cayman");
  expect(screen.getByTestId("disclosure-version-managed_vehicle.responsibilities").textContent).toBe("Version 3");
  expect(onAccepted).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId("button-disclosure-accept-managed_vehicle.responsibilities"));
  await waitFor(() => expect(screen.getByTestId("disclosure-accepted-managed_vehicle.responsibilities")).toBeTruthy());
  expect(state.writes).toEqual([
    {
      method: "POST",
      url: "/api/legal/consent",
      body: { documentIds: ["disclosure:managed_vehicle.responsibilities:en:cayman"], context: "disclosure", documentVersion: "3" },
    },
  ]);
  expect(onAccepted).toHaveBeenCalledTimes(1);
  expect(onAccepted).toHaveBeenCalledWith({ versionId: "dv_1", version: "3" });
});

it("an earlier acceptance is shown and reported without a second write", async () => {
  state.accepted = true;
  const onAccepted = vi.fn();
  mount(<DisclosureNotice disclosureKey="managed_vehicle.responsibilities" onAccepted={onAccepted} />);
  await screen.findByTestId("disclosure-accepted-managed_vehicle.responsibilities");
  expect(screen.queryByTestId("button-disclosure-accept-managed_vehicle.responsibilities")).toBeNull();
  expect(onAccepted).toHaveBeenCalledTimes(1);
  expect(state.writes).toHaveLength(0);
});

it("with no active version there is no text and nothing to accept", async () => {
  mount(<DisclosureNotice disclosureKey="none.active" />);
  await screen.findByTestId("disclosure-unavailable-none.active");
  expect(screen.queryByTestId("button-disclosure-accept-none.active")).toBeNull();
});

it("its own sentences come from guidance: no approved text, a failed read, and a refused acceptance with the reason", async () => {
  mount(<DisclosureNotice disclosureKey="none.active" />);
  await waitFor(() => expect(screen.getByTestId("disclosure-unavailable-none.active").textContent).toBe("No approved text."));
  cleanup();
  mount(<DisclosureNotice disclosureKey="broken" />);
  await waitFor(() => expect(screen.getByTestId("disclosure-error-broken").textContent).toBe("Read failed text."));
  cleanup();
  state.acceptFails = true;
  mount(<DisclosureNotice disclosureKey="managed_vehicle.responsibilities" />);
  fireEvent.click(await screen.findByTestId("button-disclosure-accept-managed_vehicle.responsibilities"));
  await waitFor(() =>
    expect(screen.getByTestId("disclosure-accept-error-managed_vehicle.responsibilities").textContent).toBe("Not recorded: The ledger refused it."),
  );
});

it("shows the unavailable literal in place of its sentences when guidance cannot be read", async () => {
  state.guidanceFails = true;
  mount(<DisclosureNotice disclosureKey="none.active" />);
  await waitFor(() => expect(screen.getByTestId("disclosure-unavailable-none.active").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
});
