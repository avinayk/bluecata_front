/**
 * v26.94.0 (B14, B-WD-8) — admin labels and the legal notices link, mounted.
 *   - the legal section and the disclosures page no longer call every text "counsel-approved"
 *   - the attestation catalogue explains the stored marker "pre-existing"
 *   - the disclosures page shows the built-in description when no record can be read
 *   - the Collective settings page links to the guidance page filtered to the legal notices; the guidance page reads
 *     the filter from the address and says when a legal notice text in the environment is ignored
 */
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ADMIN_SECTIONS, ADMIN_PAGE_META } from "@/lib/adminSections";
import { ADMIN_WAVE_D_SEED } from "@/lib/adminCopy.waveD.generated";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import AdminAttestationCatalogue from "../AttestationCatalogue";
import AdminDisclosures from "../Disclosures";
import AdminGuidance from "../Guidance";
import CollectiveSettings from "../CollectiveSettings";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let urls: string[] = [];
let environmentCopyIgnored = false;

function attestation(counselReference: string | null, key: string) {
  return {
    key, version: 1, jurisdictionCode: "HK", regimeCode: "PI", investorKind: "any", title: key, body: "b", bodySha256: "x",
    criteria: { channel: "c", categories: [] }, validityDays: null, status: "approved", counselReference,
    approvedAt: null, approvedBy: null, retiredAt: null, retiredBy: null, createdAt: "2026-01-01T00:00:00.000Z", createdBy: "u",
  };
}

beforeEach(() => {
  urls = [];
  environmentCopyIgnored = false;
  vi.stubGlobal("fetch", vi.fn(async (input: any) => {
    const url = typeof input === "string" ? input : String(input?.url ?? "");
    urls.push(url);
    if (url.startsWith("/api/admin/attestation-types")) {
      return json({ ok: true, types: [attestation("pre-existing", "att_old"), attestation(null, "att_none"), attestation("CNS-7", "att_ref")] });
    }
    if (url.startsWith("/api/guidance")) return json({ ok: false }, 503);
    if (url.startsWith("/api/collective/legal-copy")) {
      return json({ ok: true, copy: { collective_gate_indemnity: { environmentCopyIgnored } } });
    }
    if (url.startsWith("/api/admin/guidance")) return json({ ok: true, records: [], approvers: [] });
    return json({ ok: true, versions: [], profiles: [] });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function withQuery(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) as any } } });
  return (
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>{node}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>
  );
}

describe("B14 — admin labels", () => {
  it("the legal section and the disclosures purpose no longer say counsel-approved", () => {
    expect(ADMIN_SECTIONS.legal.description).toBe(
      "The content and rules the platform applies, each with its own status and approval record: jurisdictions, filing and tax rules, templates, requirements, attestations, disclosures and guidance wording.",
    );
    expect(ADMIN_PAGE_META["/admin/disclosures"].purpose).toBe(
      "Disclosure texts and their versions, with the status and counsel reference of each.",
    );
    /* The superseded labels are kept in place behind the retired-in-place flag, never used. */
    const src = readFileSync(resolve(__dirname, "../../../lib/adminSections.ts"), "utf8").replace(/\s+/g, " ");
    expect(src).toContain("const RELEASE_2694_RENDER_SUPERSEDED_COPY = false;");
    expect(src).toContain('description: RELEASE_2694_RENDER_SUPERSEDED_COPY ? "The counsel-approved content and rules the platform applies: jurisdictions, filing and tax rules, templates, requirements, attestations, disclosures and guidance wording."');
    expect(src).toContain('purpose: RELEASE_2694_RENDER_SUPERSEDED_COPY ? "Counsel-approved disclosure texts and their versions."');
  });

  it("the attestation catalogue explains the stored marker pre-existing and keeps the other values", async () => {
    render(withQuery(<AdminAttestationCatalogue />));
    const old = await screen.findByTestId("row-attestation-att_old-1");
    expect(old.textContent).toContain("None recorded (wording predates this catalogue)");
    expect(old.textContent).not.toContain("pre-existing");
    expect(screen.getByTestId("row-attestation-att_none-1").textContent).toContain("None");
    expect(screen.getByTestId("row-attestation-att_ref-1").textContent).toContain("CNS-7");
  });

  it("the disclosures page shows the built-in description when no record can be read", async () => {
    render(withQuery(<AdminDisclosures />));
    await waitFor(() => expect(document.body.textContent).toContain(ADMIN_WAVE_D_SEED["admin.disclosures.page.description"].body));
  });
});

describe("B-WD-8 — the legal notices link and the guidance page", () => {
  it("the Collective settings page links to the guidance page filtered to the legal notices", () => {
    render(withQuery(<CollectiveSettings />));
    const link = screen.getByTestId("link-collective-legal-notices");
    expect(link.textContent).toBe("Legal notices");
    expect(link.getAttribute("href")).toBe("/admin/guidance?key=collective.legal.");
  });

  it("the guidance page reads the key filter from the address", async () => {
    window.history.replaceState(null, "", "/admin/guidance?key=collective.legal.");
    render(withQuery(<AdminGuidance />));
    await waitFor(() => expect(urls.some((u) => u.startsWith("/api/admin/guidance") && u.includes("key=collective.legal."))).toBe(true));
    expect(screen.queryByTestId("text-guidance-environment-copy-ignored")).toBeNull();
  });

  it("the guidance page says when a legal notice text in the environment is ignored", async () => {
    environmentCopyIgnored = true;
    render(withQuery(<AdminGuidance />));
    const line = await screen.findByTestId("text-guidance-environment-copy-ignored");
    expect(line.textContent).toBe(ADMIN_WAVE_D_SEED["admin.guidance.environment_copy_ignored"].body);
  });
});
