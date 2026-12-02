/**
 * v26.94.0 (B10 items 1 and 2, B12) — corrected fixed sentences.
 *   - the Privacy settings page says what the export holds and that it holds no uploaded files or list (mounted)
 *   - the investor profile's KYC help text is shown in the mounted page (step 2, help tip opened); the source check
 *     keeps the old words only inside the retired-in-place branch
 *   - the application's storage sentence: mounted in w220_class_a_copy.test.tsx (A2-3, the identity step reached);
 *     here the source check that the old words sit only in the retired branch
 */
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getQueryFn } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import PrivacySettingsPage from "../PrivacyPage";

/* The Profile page derives the investor id from the session hook; only that is stubbed (pattern of
   w227_profile_verified_copy.test.tsx). */
const INVESTOR_ID = "u_wdb_profile_investor";
vi.mock("@/lib/entitlement", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/entitlement")>();
  return { ...actual, useEntitlement: () => ({ data: { userId: INVESTOR_ID }, isLoading: false }) };
});
import Profile from "@/pages/investor/Profile";
import { SEED_INVESTOR_PROFILE } from "@/lib/profile/seed";

const ROOT = resolve(__dirname, "../../../../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");
const squash = (s: string) => s.replace(/\s+/g, " ");

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("B12 — the Privacy settings page", () => {
  it("says the export lists the uploaded documents, not that it contains them", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: getQueryFn({ on401: "returnNull" }) as any } } });
    render(
      <QueryClientProvider client={qc}>
        <RoleProvider>
          <TooltipProvider>
            <PrivacySettingsPage />
          </TooltipProvider>
        </RoleProvider>
      </QueryClientProvider>,
    );
    const text = squash(screen.getByTestId("text-export-scope").textContent ?? "").trim();
    expect(text).toBe(
      "Download the account records available in this export as a JSON file. It does not include your uploaded files or a list of them. For other records, email privacy@capavate.com.",
    );
    expect(squash(document.body.textContent ?? "")).not.toContain("and any documents you uploaded");
    expect(squash(document.body.textContent ?? "")).not.toContain("a list of the documents you uploaded");
    expect(screen.queryByTestId("superseded-export-scope")).toBeNull();
  });
});

describe("B10 items 1 and 2 — the profile help text and the application's storage sentence", () => {
  it("item 1, mounted: the profile help text shows the new sentence and not the old one", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
    qc.setQueryData(["/api/investors", INVESTOR_ID, "profile"], { ...SEED_INVESTOR_PROFILE, id: INVESTOR_ID });
    render(
      <RoleProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider delayDuration={0}>
            <Profile />
          </TooltipProvider>
        </QueryClientProvider>
      </RoleProvider>,
    );
    fireEvent.click(screen.getByTestId("step-button-2"));
    const label = screen.getByText((_, el) => el?.tagName === "LABEL" && /KYC \/ AML Documentation/.test(el.textContent ?? ""));
    fireEvent.focus(within(label).getByRole("button"));
    /* The tooltip's accessible copy (Radix also paints a visual copy beside it). */
    const tip = await screen.findByRole("tooltip");
    expect(squash(tip.textContent ?? "")).toBe(
      "Upload a passport, identity card or proof of address. Capavate records each file's name, size and a hash and keeps the file in private storage. Capavate does not check these documents and does not pass the files to companies or founders.",
    );
    expect(document.body.textContent).not.toContain("KMS-encrypted at rest");
    expect(screen.queryByTestId("superseded-kyc-helptip")).toBeNull();
  });

  it("item 1: the profile help text is the new sentence; the old one is only in the retired branch", () => {
    const src = squash(read("client/src/pages/investor/Profile.tsx"));
    expect(src).toContain(
      "<HelpTip>Upload a passport, identity card or proof of address. Capavate records each file's name, size and a hash and keeps the file in private storage. Capavate does not check these documents and does not pass the files to companies or founders.</HelpTip>",
    );
    expect(src).toContain(
      'RELEASE_2694_RENDER_SUPERSEDED_COPY ? ( <span hidden aria-hidden="true" data-testid="superseded-kyc-helptip">Upload passport, ID, or proof of address. Documents are hashed for integrity. Production: KMS-encrypted at rest, never shared with founders.</span>',
    );
    expect(src).toContain("const RELEASE_2694_RENDER_SUPERSEDED_COPY = false;");
    expect(src).not.toContain("<HelpTip>Upload passport, ID, or proof of address.");
  });

  it("item 2: the application's storage sentence is the new one; the old one is only in the retired branch", () => {
    const src = squash(read("client/src/pages/investor/ApplyToCollective.tsx"));
    expect(src).toContain(
      '<div className="text-xs text-muted-foreground border-t border-border/40 pt-3"> Capavate stores the documents you upload in its own database. Only you and Capavate administrators can open them.',
    );
    const retired = src.indexOf('data-testid="superseded-kyc-storage"');
    expect(retired).toBeGreaterThan(-1);
    expect(src.indexOf("Files are encrypted in transit. Capavate stores documents in an access-controlled vault. ")).toBeGreaterThan(retired);
    expect(src).not.toContain('pt-3"> Files are encrypted in transit.');
  });
});
