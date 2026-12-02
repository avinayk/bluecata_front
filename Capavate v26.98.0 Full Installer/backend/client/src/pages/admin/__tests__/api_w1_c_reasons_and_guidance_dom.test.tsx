/**
 * Partner API hub · Wave 1 · Group C — two rules that hold for every view of
 * /admin/partner-integrations, mounted:
 *  - every state-changing dialog refuses an empty or too-short reason and sends nothing;
 *  - every sentence is a guidance record: with an empty guidance store the seeded wording of the
 *    record is shown, and an approved record replaces it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { identity: { name: "Admin" }, isAdmin: true } }) }));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompany: () => ({ data: null }), useActiveCompanyId: () => null }));
vi.mock("@/lib/partner/usePartnerMembership", () => ({ usePartnerMembership: () => ({ ready: true, isPartner: false, identity: null }) }));
vi.mock("@/lib/legalDrawer", () => ({ useLegalDrawer: () => ({ openDrawer: vi.fn() }) }));
vi.mock("@/components/ChapterSelector", () => ({ ChapterSelector: () => null }));
vi.mock("@/components/feeds/MarketTicker", () => ({ MarketTicker: () => null }));
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/CompanySwitcher", () => ({ CompanySwitcher: () => null }));
vi.mock("@/components/CapCollectiveToggle", () => ({ CapCollectiveToggle: () => null }));
vi.mock("@/components/LegalFooterLinks", () => ({ LegalFooterLinks: () => null }));
vi.mock("@/components/ArchivedWorkspaceBanner", () => ({ ArchivedWorkspaceBanner: () => null }));
vi.mock("@/components/AuditChainP0Banner", () => ({ AuditChainP0Banner: () => null }));
vi.mock("@/components/CollectiveMemberGate", () => ({ CollectiveMemberGate: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/wishlist/WishList", () => ({
  WishListProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  WishListLauncher: () => null,
}));

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import {
  click, disabled, environment, guidanceKeysOf, handle, harness, json, mount, PARTNER_URL, resetHarness, seedBody, seedTitle, tabUrl, text, type, writes,
} from "./api_w1_c_harness";
import { PARTNER_INTAKE_ADMIN_SEED } from "@/components/admin/partnerIntegrations/adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "@/components/admin/partnerIntegrations/adminCopy.apiW2.generated";
/* PIN MOVE (Wave 3 Group C): the Wave 3 records live in their own generated file, read by the same copy reader. */
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "@/components/admin/partnerIntegrations/adminCopy.apiW3.generated";
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "@/components/admin/partnerIntegrations/adminCopy.partnerBilling.generated"; /* PIN MOVE (lead, intake partner billing integration, R-N-27): the reader asks for the 0315 records too */
import { PARTNER_INTAKE_ADMIN_SEED_WAVE_C } from "@/components/admin/partnerIntegrations/adminCopy.waveC.generated";

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
});
afterEach(() => cleanup());

const SHA = "cd".repeat(32);
const whenNewIntegrationIsReady = () => waitFor(() => expect(disabled("api-admin-new-integration-open")).toBe(false));

describe("every reason dialog refuses an empty or too-short reason and sends nothing", () => {
  const REQUIRED = seedBody("common.reason_required");
  const REASON_HINT = seedBody("reason_hint");
  const fillPartner = (prefix: string) => {
    type(`api-admin-input-${prefix}-legal-name`, "Borealis Fund LP");
    type(`api-admin-input-${prefix}-display-name`, "Borealis");
    type(`api-admin-input-${prefix}-billing-email`, "ap@borealis.example");
    type(`api-admin-input-${prefix}-billing-contact`, "Sam Ortiz");
  };
  /* Each dialog is opened with the rest of its form complete, so the reason is the only thing missing. */
  const DIALOGS: Array<{ name: string; url: string; ready: string; id: string; open: () => void | Promise<void> }> = [
    { name: "New partner", url: "/admin/partner-integrations", ready: "api-admin-partner-row-ip_1", id: "partner-new", open: () => { click("api-admin-partners-new"); fillPartner("partner-new"); } },
    { name: "Edit details", url: PARTNER_URL, ready: "api-admin-partner", id: "partner-edit", open: () => click("api-admin-partner-edit") },
    { name: "Make active", url: PARTNER_URL, ready: "api-admin-partner", id: "partner-status", open: () => click("api-admin-partner-status-active") },
    { name: "End", url: PARTNER_URL, ready: "api-admin-partner", id: "partner-status", open: () => click("api-admin-partner-status-ended") },
    {
      name: "Record agreement", url: PARTNER_URL, ready: "api-admin-partner", id: "partner-agreement",
      open: () => {
        click("api-admin-partner-record-agreement");
        type("api-admin-input-agreement-version", "2026-11");
        type("api-admin-input-agreement-sha256", SHA);
        type("api-admin-input-agreement-signed-by-name", "Dana Reyes");
        type("api-admin-input-agreement-signed-at", "2026-11-10");
      },
    },
    {
      name: "Confirm environment", url: PARTNER_URL, ready: "api-admin-partner", id: "environment",
      open: async () => {
        await whenNewIntegrationIsReady();
        click("api-admin-new-integration-open");
        type("api-admin-input-environment-word", "test");
      },
    },
    {
      name: "New integration", url: PARTNER_URL, ready: "api-admin-partner", id: "integration-new",
      open: async () => {
        await whenNewIntegrationIsReady();
        click("api-admin-new-integration-open");
        await screen.findByTestId("api-admin-select-integration-new-notice");
        type("api-admin-select-integration-new-notice", "g_notice_1");
        for (const [field, value] of [["read-limit", "600"], ["write-limit", "120"], ["rate-window", "60"], ["invitations-per-day", "200"], ["open-batches", "2"], ["claim-window", "60"]]) {
          type(`api-admin-input-integration-new-${field}`, value);
        }
      },
    },
    { name: "Switch on", url: tabUrl("overview"), ready: "api-admin-integration-limits", id: "integration-status", open: () => click("api-admin-integration-status-active") },
    { name: "Edit limits", url: tabUrl("overview"), ready: "api-admin-integration-limits", id: "integration-limits", open: () => click("api-admin-integration-edit-limits") },
    {
      name: "Issue key", url: tabUrl("keys"), ready: "api-admin-key-row-pk_1", id: "key-issue",
      open: () => { click("api-admin-keys-issue"); type("api-admin-input-key-label", "Importer"); click("api-admin-scope-companies:read"); },
    },
    { name: "Activate key", url: tabUrl("keys"), ready: "api-admin-key-row-pk_1", id: "key-action", open: () => click("api-admin-key-activate-pk_1") },
    { name: "Revoke key", url: tabUrl("keys"), ready: "api-admin-key-row-pk_1", id: "key-action", open: () => click("api-admin-key-revoke-pk_1") },
    { name: "Send again (Companies)", url: tabUrl("companies"), ready: "api-admin-company-row-lnk_2", id: "company-retry", open: () => click("api-admin-company-retry-lnk_2") },
    { name: "Send again (Failed sends)", url: tabUrl("failed_sends"), ready: "api-admin-company-row-lnk_2", id: "company-retry", open: () => click("api-admin-company-retry-lnk_2") },
    /* PIN MOVE (Wave 3 Group C): the set access profile dialog of the Companies tab, opened with its profile chosen. */
    {
      name: "Set access profile", url: tabUrl("companies"), ready: "api-admin-company-row-lnk_1", id: "access-profile-set",
      open: async () => {
        harness.routes["GET /api/admin/partner-integrations/int_1/companies/lnk_1/access-profile"] = () => json({
          ok: true, companyId: "co_1", baseProfile: "network", effectiveProfile: "network", source: "partner_plan", overrideSource: null, version: 1,
          reason: "set at transfer from the plan the partner named", setAt: "2026-11-01T10:00:00.000Z", setBy: "integration:int_1", history: [],
        });
        click("api-admin-company-access-profile-lnk_1");
        await screen.findByTestId("api-admin-access-profile-set");
        click("api-admin-access-profile-set");
        click("api-admin-access-profile-choice-full-input");
      },
    },
    { name: "Reconcile", url: tabUrl("held"), ready: "api-admin-held-row-op_1", id: "held-action", open: () => click("api-admin-held-reconcile-op_1") },
    { name: "Refuse", url: tabUrl("held"), ready: "api-admin-held-row-op_1", id: "held-action", open: () => click("api-admin-held-refuse-op_1") },
  ];

  it.each(DIALOGS.map((d) => [d.name, d] as const))("%s", async (name, d) => {
    if (name === "Confirm environment") harness.routes["GET /api/admin/partner-api/environment"] = () => json(environment({ lock: null }));
    mount(d.url);
    await screen.findByTestId(d.ready);
    await d.open();
    const tid = `api-admin-dialog-${d.id}`;
    expect(text(`api-admin-label-${d.id}-reason`)).toBe(seedTitle("common.reason"));
    /* one guidance line beneath the reason field, read out with the field */
    const hint = screen.getByTestId(`${tid}-reason-hint`);
    expect(hint.textContent).toBe(REASON_HINT);
    expect(hint.id).not.toBe("");
    expect(screen.getByTestId(`${tid}-reason`).getAttribute("aria-describedby")).toBe(hint.id);
    expect(screen.getByTestId(`${tid}-reason`).compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByTestId(`${tid}-reason-hint`)).toHaveLength(1);
    for (const reason of ["", "   ", "ab", " ab  "]) {
      type(`${tid}-reason`, reason);
      click(`${tid}-submit`);
      expect(text(`${tid}-problem`)).toBe(REQUIRED);
    }
    expect(REQUIRED).toBe("Enter a reason of 3 to 500 characters before you save.");
    expect(writes()).toEqual([]);
    expect((screen.getByTestId(`${tid}-reason`) as HTMLTextAreaElement).maxLength).toBe(500);
    click(`${tid}-cancel`);
    await waitFor(() => expect(screen.queryByTestId(`${tid}-title`)).toBeNull());
    expect(writes()).toEqual([]);
  });

  it("covers every reason dialog the page has", async () => {
    /* The dialog ids the page files declare, read from the source, are exactly the ids opened above. */
    const sources = import.meta.glob("../partnerIntegrations/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const declared = new Set<string>();
    for (const source of Object.values(sources)) {
      const dialogs = source.split("<ReasonDialog").slice(1);
      for (const d of dialogs) declared.add((/^\s*id="([a-z-]+)"/.exec(d) ?? [])[1] as string);
    }
    expect(declared.size).toBeGreaterThan(0);
    expect([...declared].sort()).toEqual([...new Set(DIALOGS.map((d) => d.id))].sort());
  });

  it("the line beneath the reason field tells the admin to keep personal details out, and an approved record replaces it", async () => {
    expect(REASON_HINT).toBe("Write the operational reason only. Do not type a founder's name, email address or any other personal detail; reasons are kept on the record and shown in Activity.");
    expect(PARTNER_INTAKE_ADMIN_SEED["partner_intake.admin.reason_hint"].title).toBeNull();
    harness.approvedGuidance = { "partner_intake.admin.reason_hint": { title: null, body: "Approved line about reasons." } };
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    click("api-admin-partner-status-ended");
    await waitFor(() => expect(text("api-admin-dialog-partner-status-reason-hint")).toBe("Approved line about reasons."));
  });

  it("a reason of exactly 3 characters is sent, trimmed", async () => {
    harness.routes["POST /api/admin/intake-partners/ip_1/status"] = () => json({ ok: true });
    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner");
    click("api-admin-partner-status-ended");
    type("api-admin-dialog-partner-status-reason", "  end ");
    click("api-admin-dialog-partner-status-submit");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].body).toEqual({ status: "ended", reason: "end" });
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-partner-status-title")).toBeNull());
  });
});

describe("every sentence is a guidance record", () => {
  const guidanceCalls = () => harness.calls.filter((c) => c.url.startsWith("/api/guidance?"));

  it("with an empty guidance store the page shows the seeded wording of each record, and asks the guidance reader for every record", async () => {
    mount();
    await screen.findByTestId("api-admin-partner-row-ip_1");
    const asked = guidanceCalls().flatMap((c) => guidanceKeysOf(c.url));
    expect(new Set(asked)).toEqual(new Set([...Object.keys(PARTNER_INTAKE_ADMIN_SEED), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_W2), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_W3), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING), ...Object.keys(PARTNER_INTAKE_ADMIN_SEED_WAVE_C)])); /* PIN MOVE (lead, phase 4): the Wave C admin keys (R-C-23 webhook probe) are asked for too. */
    for (const c of guidanceCalls()) expect(guidanceKeysOf(c.url).length).toBeLessThanOrEqual(200); /* the reader's limit per read */
    expect(asked.every((k) => k.startsWith("partner_intake.admin."))).toBe(true);
    expect(text("api-admin-heading-partners-list")).toBe(seedTitle("partners.list"));
    expect(text("api-admin-heading-overview-card")).toBe(seedTitle("overview.card"));
    expect(text("api-admin-partners-new")).toBe(seedTitle("partners.new"));
    expect(document.body.textContent).toContain(seedTitle("common.page"));
    expect(document.body.textContent).toContain(seedBody("common.page"));
  });

  it("an approved record replaces the seeded wording, title and body; a record that is not approved keeps its seeded wording", async () => {
    harness.approvedGuidance = {
      "partner_intake.admin.partners.list": { title: "Sending firms", body: "Approved help for the list." },
      "partner_intake.admin.overview.partners": { title: "Firms", body: "Approved help for the count." },
      "partner_intake.admin.common.not_available": { title: null, body: "No figure" },
    };
    harness.routes["GET /api/admin/partner-integrations"] = () => json({ error: "INTERNAL" }, 500);
    mount();
    await waitFor(() => expect(text("api-admin-heading-partners-list")).toBe("Sending firms"));
    expect(text("api-admin-label-overview-partners")).toBe("Firms");
    expect(text("api-admin-help-partners-list-text")).toBe("Approved help for the list.");
    await waitFor(() => expect(text("api-admin-overview-integrations")).toBe("No figure"));
    expect(text("api-admin-label-overview-integrations")).toBe(seedTitle("overview.integrations"));
    expect(text("api-admin-help-overview-integrations-text")).toBe(seedBody("overview.integrations"));
  });

  it("an unreadable guidance store leaves the seeded wording on screen and shows no error of its own", async () => {
    harness.guidanceUnreadable = true;
    mount();
    await screen.findByTestId("api-admin-partner-row-ip_1");
    await waitFor(() => expect(guidanceCalls().length).toBeGreaterThan(0));
    expect(text("api-admin-heading-partners-list")).toBe(seedTitle("partners.list"));
    expect(text("api-admin-partner-agreement-ip_1")).toBe(seedBody("partners.agreement_none"));
    expect(document.body.textContent).not.toContain("guidance unreadable");
  });

  it("the question-mark help of a control is a button that opens and closes a text that stays mounted, and names its control", async () => {
    mount();
    await screen.findByTestId("api-admin-partner-row-ip_1");
    const toggle = screen.getByTestId("api-admin-help-partners-new-toggle");
    const region = screen.getByTestId("api-admin-help-partners-new-text");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("type")).toBe("button");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(region.hasAttribute("hidden")).toBe(true);
    // Post-release fix (15 Nov): the display class follows `open`. A fixed `block` class outranks the
    // `[hidden]` rule of the stylesheet, which showed every help text at once in a real browser.
    expect(region.className.split(" ")).toContain("hidden");
    expect(region.className.split(" ")).not.toContain("block");
    expect(region.textContent).toBe(seedBody("partners.new"));
    expect(toggle.textContent).toBe("Help for New partner");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(region.hasAttribute("hidden")).toBe(false);
    expect(region.className.split(" ")).toContain("block");
    expect(region.className.split(" ")).not.toContain("hidden");
    expect(toggle.getAttribute("aria-controls")).toBe(region.id);
    fireEvent.click(toggle);
    expect(region.hasAttribute("hidden")).toBe(true);
  });

  it("no help button sits inside another button, a link or a tab, on any view", async () => {
    for (const url of ["/admin/partner-integrations", PARTNER_URL, ...["overview", "keys", "companies", "batches", "held", "activity", "failed_sends"].map(tabUrl)]) {
      mount(url);
      await screen.findByTestId(url.includes("integration=") ? "api-admin-integration" : url.includes("partner=") ? "api-admin-partner" : "api-admin-partner-row-ip_1");
      const toggles = Array.from(document.querySelectorAll("[data-testid^='api-admin-help-'][data-testid$='-toggle']"));
      expect(toggles.length).toBeGreaterThan(0);
      for (const t of toggles) expect(t.parentElement?.closest("button, a, [role='tab']")).toBeNull();
      /* and every element a test can read is named with the page's own prefix */
      for (const el of Array.from(document.querySelectorAll("[data-testid^='api-admin']"))) {
        expect(el.getAttribute("data-testid")).toMatch(/^api-admin-[A-Za-z0-9_:-]+$/);
      }
      cleanup();
    }
  });
});
