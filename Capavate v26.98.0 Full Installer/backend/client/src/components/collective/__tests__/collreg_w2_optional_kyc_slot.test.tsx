/**
 * Collective registration W2 (review A must-fix 1, review C must-fix 1) — the investor
 * Profile page's optional identity upload (`OptionalKycUploadCard`, mounted at
 * client/src/pages/investor/Profile.tsx) must keep working now that the upload route
 * knows document slots. The card names its own slot, `profile_optional`, which is one of
 * the slots the shared policy lists; the server also accepts a request with no slot at
 * all (`server/__tests__/collreg_w2_kyc_upload_gate.test.ts`).
 */
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { COLLECTIVE_KYC_FIELDS } from "@shared/collectiveKycUpload";
import { COLLECTIVE_LEGAL_COPY_SEED } from "@/lib/collectiveLegalCopy.generated";

const calls: Array<{ method: string; url: string; body: unknown }> = [];
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      /* v26.94.0 — the card now also reads its notice and its document list; answer those by URL and record only
         the upload this test is about. The picker waits for the notice (M1), so the notice read answers with the
         built-in words. */
      if (method === "GET") {
        const { COLLECTIVE_LEGAL_COPY_SEED } = await import("@/lib/collectiveLegalCopy.generated");
        const seed = COLLECTIVE_LEGAL_COPY_SEED.profile_kyc_indemnity;
        const notice = { slot: "profile_kyc_indemnity", title: seed.title, body: seed.body, version: String(seed.version), status: "OWNER_ADOPTED", source: "builtin", recordId: null, adoptedAt: seed.adoptedAt };
        const json = url.startsWith("/api/collective/kyc-documents/mine") ? { documents: [] } : { copy: { profile_kyc_indemnity: notice } };
        return new Response(JSON.stringify(json), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      calls.push({ method, url, body });
      return new Response(JSON.stringify({ ok: true, id: "kyc_1", url: "/api/collective/kyc-document/kyc_1", name: "id.pdf", field: "profile_optional" }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    },
  };
});

import { OptionalKycUploadCard } from "../OptionalKycUploadCard";

describe("W2 — the Profile page's optional upload keeps working with document slots", () => {
  beforeEach(() => { calls.length = 0; });

  it("sends multipart `file` plus its own slot `profile_optional`, which the shared policy lists", async () => {
    expect((COLLECTIVE_KYC_FIELDS as readonly string[]).includes("profile_optional")).toBe(true);
    const onUploaded = vi.fn();
    render(<OptionalKycUploadCard onUploaded={onUploaded} />);
    const input = screen.getByTestId("input-optional-kyc-upload") as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(calls.length).toBe(1));
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("/api/collective/kyc-upload");
    const fd = calls[0].body as FormData;
    expect(fd).toBeInstanceOf(FormData);
    expect((fd.get("file") as File).name).toBe("id.pdf");
    expect(fd.get("field")).toBe("profile_optional");
    expect(JSON.parse(String(fd.get("displayedNotices")))).toEqual([{ slot: "profile_kyc_indemnity", version: String(COLLECTIVE_LEGAL_COPY_SEED.profile_kyc_indemnity.version), source: "builtin" }]);
    await waitFor(() => expect(screen.getByTestId("optional-kyc-upload-success")).toBeTruthy());
    expect(onUploaded).toHaveBeenCalledWith({ id: "kyc_1", url: "/api/collective/kyc-document/kyc_1" });
  });
});
