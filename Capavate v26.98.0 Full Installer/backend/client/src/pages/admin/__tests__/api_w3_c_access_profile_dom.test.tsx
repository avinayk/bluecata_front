/**
 * Partner API hub · Wave 3 · Group C — the access profile panel of the Companies tab and the
 * Network fact of the section overview card, mounted in the real page. Every answer is the faked
 * JSON of W3_INTERFACES section 4 (Group A serves the routes; they are absent from this worktree
 * until the merge, so the fetch boundary is faked exactly as the Wave 1 and Wave 2 files fake it).
 * The guidance store answers empty, so every sentence is the seeded wording of its record.
 *
 * What is held: the panel's states (not open, loading, loaded, a record with no company yet, the
 * profile unreadable, a failed read, an answer of the wrong shape), the four sources and the two
 * profiles read from their records and never as the stored word, the direct membership notice,
 * the history, the set dialog with its reason field and reason hint, and a refusal shown in the
 * server's own words.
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

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { PARTNER_INTAKE_ADMIN_SEED } from "@/components/admin/partnerIntegrations/adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "@/components/admin/partnerIntegrations/adminCopy.apiW3.generated";
import { asAccessProfile } from "../partnerIntegrations/AccessProfilePanel";
import { networkCompanies, NETWORK_COUNT_PATH } from "../partnerIntegrations/OverviewCard";
import {
  click, company, fail, handle, harness, INT, json, mount, never, resetHarness, T0, T1, tabUrl, text, type, writes,
} from "./api_w1_c_harness";

const record = (key: string) => {
  const full = `partner_intake.admin.${key}`;
  const found = PARTNER_INTAKE_ADMIN_SEED_W3[full] ?? PARTNER_INTAKE_ADMIN_SEED[full];
  if (!found) throw new Error(`no seeded record ${full}`);
  return found;
};
const fill = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((t, [k, v]) => t.split(`{${k}}`).join(String(v)), s);
const body = (key: string, vars: Record<string, string | number> = {}) => fill(record(key).body, vars);
const title = (key: string) => record(key).title as string;

const PROFILE = `${INT}/companies/lnk_1/access-profile`;
const GET_PROFILE = `GET ${PROFILE}`;
const POST_PROFILE = `POST ${PROFILE}`;

/* ---------- the JSON of W3_INTERFACES section 4 ---------- */
const historyRow = (over: Record<string, unknown> = {}) => ({
  id: "ph_1", fromProfile: null, toProfile: "network", fromVersion: null, toVersion: 1, sourceKind: "partner_plan", planVersionId: "pl_1",
  reason: "set at transfer from the plan the partner named", actorId: "integration:int_1", createdAt: T0, ...over,
});
const profile = (over: Record<string, unknown> = {}) => ({
  ok: true, companyId: "co_1", baseProfile: "network", effectiveProfile: "network", source: "partner_plan", overrideSource: null, version: 1,
  reason: "set at transfer from the plan the partner named", setAt: T0, setBy: "integration:int_1", history: [historyRow()], ...over,
});
/** The answer after an admin moved the company to full access. */
const afterSet = () => profile({
  baseProfile: "full", effectiveProfile: "full", source: "admin", version: 2, reason: "Partner asked to move the company up", setAt: T1, setBy: "u_admin",
  history: [
    historyRow({ id: "ph_2", fromProfile: "network", toProfile: "full", fromVersion: 1, toVersion: 2, sourceKind: "admin", planVersionId: null, reason: "Partner asked to move the company up", actorId: "u_admin", createdAt: T1 }),
    historyRow(),
  ],
});

/** Every stored word of the panel's answers; none of them may be read by an admin. */
const STORED_WORDS = ["partner_plan", "intake_default", "canonical_paid", "legacy", "full", "network", "admin"];
const SERVER_WRITE_REFUSED = "The access profile was not changed. This company's profile is protected from changes, or it was changed by someone else at the same moment. Reload and check the current profile before trying again.";
const SERVER_NOT_LINKED = "This record has no company yet, so it has no access profile. The profile is set when the company is created.";
const SERVER_UNAVAILABLE = "The company's access profile could not be read. Nothing was changed. Try again shortly.";

async function openPanel(linkId = "lnk_1") {
  mount(tabUrl("companies"));
  await screen.findByTestId(`api-admin-company-row-${linkId}`);
  click(`api-admin-company-access-profile-${linkId}`);
  return screen.findByTestId("api-admin-access-profile");
}
const profileReads = () => harness.calls.filter((c) => c.method === "GET" && c.url.endsWith("/access-profile")).map((c) => c.url);

beforeEach(() => {
  resetHarness();
  harness.routes[GET_PROFILE] = () => json(profile());
  api.mockReset();
  api.mockImplementation(handle);
});
afterEach(() => cleanup());

describe("the Companies tab opens a company's access profile", () => {
  it("every row has the button with its help; nothing is read and no panel is shown until it is pressed", async () => {
    mount(tabUrl("companies"));
    await screen.findByTestId("api-admin-company-row-lnk_1");
    for (const id of ["lnk_1", "lnk_2"]) {
      expect(text(`api-admin-company-access-profile-${id}`)).toBe(title("access_profile.open"));
      expect(screen.getByTestId(`api-admin-company-access-profile-${id}`).getAttribute("aria-expanded")).toBe("false");
      expect(text(`api-admin-help-company-access-profile-${id}-text`)).toBe(body("access_profile.open"));
    }
    expect(screen.queryByTestId("api-admin-access-profile")).toBeNull();
    expect(profileReads()).toEqual([]);
    /* everything the tab showed before is still there */
    expect(text("api-admin-company-ref-lnk_1")).toBe("NW-0001");
    expect(text("api-admin-company-name-lnk_1")).toBe("Acme Robotics");
    expect(screen.getByTestId("api-admin-company-retry-lnk_2")).toBeTruthy();
    expect(screen.getByTestId("api-admin-select-companies-state")).toBeTruthy();
  });

  it("the Failed sends tab does not offer it", async () => {
    mount(tabUrl("failed_sends"));
    await screen.findByTestId("api-admin-company-row-lnk_2");
    expect(screen.queryByTestId("api-admin-company-access-profile-lnk_2")).toBeNull();
    expect(screen.queryByTestId("api-admin-access-profile")).toBeNull();
  });

  it("opens under the list for the row pressed, names the company, and closes again without a write", async () => {
    const panel = await openPanel();
    expect(panel.getAttribute("data-link-id")).toBe("lnk_1");
    expect(panel.closest("[data-testid='api-admin-companies']")).not.toBeNull();
    expect(screen.getByTestId("api-admin-company-access-profile-lnk_1").getAttribute("aria-expanded")).toBe("true");
    expect(text("api-admin-heading-access-profile-panel")).toBe(title("access_profile.panel"));
    expect(text("api-admin-help-access-profile-panel-text")).toBe(body("access_profile.panel"));
    expect(text("api-admin-access-profile-company-name")).toBe("Acme Robotics");
    expect(text("api-admin-access-profile-company-ref")).toBe("NW-0001");
    expect(profileReads()).toEqual([PROFILE]);
    expect(text("api-admin-access-profile-close")).toBe(title("access_profile.close"));
    click("api-admin-access-profile-close");
    expect(screen.queryByTestId("api-admin-access-profile")).toBeNull();
    expect(screen.getByTestId("api-admin-company-access-profile-lnk_1").getAttribute("aria-expanded")).toBe("false");
    expect(writes()).toEqual([]);
  });

  it("pressing another row shows that row's profile, read from its own address", async () => {
    harness.routes[`GET ${INT}/companies/lnk_2/access-profile`] = () => json(profile({ companyId: "co_2", baseProfile: "full", effectiveProfile: "full", source: "intake_default", history: [] }));
    await openPanel();
    await screen.findByTestId("api-admin-access-profile-effective");
    click("api-admin-company-access-profile-lnk_2");
    await waitFor(() => expect(screen.getByTestId("api-admin-access-profile").getAttribute("data-link-id")).toBe("lnk_2"));
    await waitFor(() => expect(text("api-admin-access-profile-source")).toBe(title("access_profile.source_intake_default")));
    expect(text("api-admin-access-profile-company-ref")).toBe("NW-0002");
    /* a company whose name was not kept says so, as the list does */
    expect(text("api-admin-access-profile-company-name")).toBe(body("companies.name_not_kept"));
    expect(screen.getAllByTestId("api-admin-access-profile")).toHaveLength(1);
  });

  it("closes when the row is no longer in the list shown", async () => {
    await openPanel();
    harness.routes[`GET ${INT}/companies?state=expired`] = () => json({ items: [company({ linkId: "lnk_2", companyId: "co_2", externalRef: "NW-0002", state: "expired" })], total: 1 });
    type("api-admin-select-companies-state", "expired");
    await screen.findByTestId("api-admin-company-row-lnk_2");
    expect(screen.queryByTestId("api-admin-access-profile")).toBeNull();
  });
});

describe("the access profile panel: what it shows", () => {
  it("says it is loading while the read is out, and shows no profile", async () => {
    harness.routes[GET_PROFILE] = never;
    await openPanel();
    expect(text("api-admin-loading-access-profile")).toBe(body("common.loading"));
    expect(screen.queryByTestId("api-admin-access-profile-effective")).toBeNull();
    expect(screen.queryByTestId("api-admin-access-profile-set")).toBeNull();
  });

  it("a company on the network plan from its partner's plan: every fact is the server's, every name is a record", async () => {
    const panel = await openPanel();
    await screen.findByTestId("api-admin-access-profile-effective");
    expect(text("api-admin-label-access-profile-effective")).toBe("Access now");
    expect(text("api-admin-access-profile-effective")).toBe("Network");
    expect(screen.getByTestId("api-admin-access-profile-effective").getAttribute("data-profile-value")).toBe("network");
    expect(text("api-admin-help-access-profile-effective-value-text")).toBe(body("access_profile.profile_network"));
    expect(text("api-admin-label-access-profile-base")).toBe("Profile on record");
    expect(text("api-admin-access-profile-base")).toBe("Network");
    expect(text("api-admin-label-access-profile-source")).toBe("Where it came from");
    expect(text("api-admin-access-profile-source")).toBe("The partner's plan");
    expect(text("api-admin-access-profile-source-note")).toBe(body("access_profile.source_partner_plan"));
    expect(text("api-admin-access-profile-version")).toBe("1");
    expect(text("api-admin-access-profile-reason")).toBe("set at transfer from the plan the partner named");
    expect(text("api-admin-access-profile-set-by")).toBe("integration:int_1");
    expect(text("api-admin-access-profile-set-at")).not.toBe(body("common.none"));
    expect(screen.queryByTestId("api-admin-access-profile-override")).toBeNull();
    /* each label has its help */
    for (const k of ["effective", "base", "source", "version", "reason", "set_at", "set_by"]) {
      expect(text(`api-admin-help-access-profile-${k.replace("_", "-")}-text`), k).toBe(body(`access_profile.${k}`));
    }
    /* no stored word is read anywhere in the panel */
    const words = (panel.textContent ?? "").split(/[^A-Za-z_]+/);
    for (const stored of ["partner_plan", "intake_default", "canonical_paid", "legacy"]) expect(words, stored).not.toContain(stored);
  });

  it("the four sources read as their records, with the sentence that explains each, and never as the stored word", async () => {
    const cases: Array<[string, string]> = [
      ["partner_plan", "The partner's plan"], ["intake_default", "Sent without a plan"], ["admin", "Set by an admin"], ["legacy", "No profile on record"],
    ];
    for (const [stored, name] of cases) {
      harness.routes[GET_PROFILE] = () => json(profile({ source: stored }));
      await openPanel();
      await screen.findByTestId("api-admin-access-profile-source");
      expect(text("api-admin-access-profile-source"), stored).toBe(name);
      expect(title(`access_profile.source_${stored}`)).toBe(name);
      expect(text("api-admin-access-profile-source-note"), stored).toBe(body(`access_profile.source_${stored}`));
      expect(text("api-admin-access-profile-source"), stored).not.toBe(stored);
      expect(screen.getByTestId("api-admin-access-profile-source").getAttribute("data-source-value")).toBe(stored);
      cleanup();
    }
  });

  it("a source or a profile the page has no record for reads Not recognised; the stored word is not shown", async () => {
    harness.routes[GET_PROFILE] = () => json(profile({
      source: "bulk_import", baseProfile: "premium", effectiveProfile: "premium",
      history: [historyRow({ toProfile: "premium", sourceKind: "bulk_import" }), historyRow({ id: "ph_0", fromProfile: "unknown", toProfile: "network", sourceKind: "unknown" })],
    }));
    const panel = await openPanel();
    await screen.findByTestId("api-admin-access-profile-source");
    expect(text("api-admin-access-profile-source")).toBe("Not recognised");
    expect(text("api-admin-access-profile-source-note")).toBe(body("access_profile.source_unknown"));
    expect(text("api-admin-access-profile-effective")).toBe("Not recognised");
    expect(text("api-admin-access-profile-base")).toBe("Not recognised");
    expect(text("api-admin-access-profile-history-change-ph_1")).toBe("First set to Not recognised");
    expect(text("api-admin-access-profile-history-source-ph_1")).toBe("Not recognised");
    expect(text("api-admin-access-profile-history-change-ph_0")).toBe("Not recognised to Network");
    expect(text("api-admin-access-profile-history-source-ph_0")).toBe("Not recognised");
    expect(panel.textContent).not.toContain("bulk_import");
    expect(panel.textContent).not.toContain("premium");
    /* a word that is not a plain stored word is not looked up as a record name either */
    cleanup();
    harness.routes[GET_PROFILE] = () => json(profile({ source: "Partner Plan", effectiveProfile: "../full" }));
    await openPanel();
    await screen.findByTestId("api-admin-access-profile-source");
    expect(text("api-admin-access-profile-source")).toBe("Not recognised");
    expect(text("api-admin-access-profile-effective")).toBe("Not recognised");
  });

  it("a direct membership: access now is full, the profile on record is still network, and the notice says why", async () => {
    harness.routes[GET_PROFILE] = () => json(profile({ effectiveProfile: "full", overrideSource: "canonical_paid" }));
    const panel = await openPanel();
    await screen.findByTestId("api-admin-access-profile-override");
    expect(text("api-admin-access-profile-effective")).toBe("Full access");
    expect(text("api-admin-access-profile-base")).toBe("Network");
    expect(text("api-admin-access-profile-override-title")).toBe("Direct membership");
    expect(text("api-admin-access-profile-override-body")).toBe(body("access_profile.override"));
    expect(screen.getByTestId("api-admin-access-profile-override").getAttribute("role")).toBe("status");
    expect(panel.textContent).not.toContain("canonical_paid");
  });

  it("a company with no profile on record: says so, has no version, and the history says nothing is recorded", async () => {
    harness.routes[GET_PROFILE] = () => json(profile({ baseProfile: null, effectiveProfile: "full", source: "legacy", version: null, reason: null, setAt: null, setBy: null, history: [] }));
    await openPanel();
    await screen.findByTestId("api-admin-access-profile-base-none");
    expect(text("api-admin-access-profile-effective")).toBe("Full access");
    expect(text("api-admin-access-profile-base-none")).toBe("No profile on record");
    expect(text("api-admin-access-profile-source")).toBe("No profile on record");
    expect(text("api-admin-access-profile-version")).toBe(body("common.none"));
    expect(text("api-admin-access-profile-reason")).toBe(body("common.none"));
    expect(text("api-admin-access-profile-set-at")).toBe(body("common.none"));
    expect(text("api-admin-access-profile-set-by")).toBe(body("common.none"));
    expect(text("api-admin-empty-access-profile-history")).toBe(body("access_profile.history_empty"));
    expect(screen.queryByTestId("api-admin-access-profile-history")).toBeNull();
  });

  it("the history lists every change the server sent, in the server's order, in plain words", async () => {
    harness.routes[GET_PROFILE] = () => json(afterSet());
    await openPanel();
    const table = await screen.findByTestId("api-admin-access-profile-history");
    expect(text("api-admin-heading-access-profile-history")).toBe(title("access_profile.history"));
    expect(table.querySelectorAll("thead th")).toHaveLength(6);
    for (const [k, id] of [["history_when", "history-when"], ["history_change", "history-change"], ["history_version", "history-version"], ["history_source", "history-source"], ["history_reason", "history-reason"], ["history_actor", "history-actor"]]) {
      expect(within(table).getByTestId(`api-admin-help-access-profile-${id}-text`).textContent, k).toBe(body(`access_profile.${k}`));
      expect(table.querySelector("thead")?.textContent, k).toContain(title(`access_profile.${k}`));
    }
    const rows = Array.from(table.querySelectorAll("tbody tr")).map((tr) => tr.getAttribute("data-testid"));
    expect(rows).toEqual(["api-admin-access-profile-history-row-ph_2", "api-admin-access-profile-history-row-ph_1"]);
    expect(text("api-admin-access-profile-history-change-ph_2")).toBe("Network to Full access");
    expect(text("api-admin-access-profile-history-version-ph_2")).toBe("2");
    expect(text("api-admin-access-profile-history-source-ph_2")).toBe("Set by an admin");
    expect(text("api-admin-access-profile-history-reason-ph_2")).toBe("Partner asked to move the company up");
    expect(text("api-admin-access-profile-history-actor-ph_2")).toBe("u_admin");
    expect(text("api-admin-access-profile-history-change-ph_1")).toBe("First set to Network");
    expect(text("api-admin-access-profile-history-version-ph_1")).toBe("1");
    expect(text("api-admin-access-profile-history-source-ph_1")).toBe("The partner's plan");
    expect(text("api-admin-access-profile-history-actor-ph_1")).toBe("integration:int_1");
    const cells = Array.from(table.querySelectorAll("tbody td")).map((td) => td.textContent ?? "");
    for (const stored of STORED_WORDS) expect(cells, stored).not.toContain(stored);
  });
});

describe("the access profile panel: when the profile cannot be shown", () => {
  it("a record with no company yet: the server's sentence through its record, as a fact, with nothing to try again and nothing to set", async () => {
    harness.routes[GET_PROFILE] = () => json({ ok: false, error: "PROFILE_NOT_LINKED", message: SERVER_NOT_LINKED }, 404);
    await openPanel();
    const problem = await screen.findByTestId("api-admin-access-profile-problem");
    expect(problem.getAttribute("role")).toBe("status");
    expect(problem.getAttribute("data-problem-code")).toBe("profile_not_linked");
    expect(text("api-admin-access-profile-problem-title")).toBe(title("refusal.profile_not_linked"));
    expect(text("api-admin-access-profile-problem-body")).toBe(SERVER_NOT_LINKED);
    expect(body("refusal.profile_not_linked")).toBe(SERVER_NOT_LINKED);
    expect(screen.queryByTestId("api-admin-retry-access-profile")).toBeNull();
    expect(screen.queryByTestId("api-admin-access-profile-set")).toBeNull();
    expect(screen.queryByTestId("api-admin-access-profile-effective")).toBeNull();
    expect(problem.textContent).not.toContain("PROFILE_NOT_LINKED");
  });

  it("the profile could not be read: the server's sentence, no profile shown, and Try again reads it again", async () => {
    harness.routes[GET_PROFILE] = () => json({ ok: false, error: "ACCESS_PROFILE_UNAVAILABLE", message: SERVER_UNAVAILABLE }, 503);
    await openPanel();
    const problem = await screen.findByTestId("api-admin-access-profile-problem");
    expect(problem.getAttribute("role")).toBe("alert");
    expect(text("api-admin-access-profile-problem-title")).toBe("The access profile could not be read");
    expect(text("api-admin-access-profile-problem-body")).toBe(SERVER_UNAVAILABLE);
    expect(body("refusal.access_profile_unavailable")).toBe(SERVER_UNAVAILABLE);
    expect(screen.queryByTestId("api-admin-access-profile-effective")).toBeNull();
    expect(screen.queryByTestId("api-admin-access-profile-set")).toBeNull();
    expect(problem.textContent).not.toContain("ACCESS_PROFILE_UNAVAILABLE");
    harness.routes[GET_PROFILE] = () => json(profile());
    click("api-admin-retry-access-profile");
    await waitFor(() => expect(text("api-admin-access-profile-effective")).toBe("Network"));
    expect(screen.queryByTestId("api-admin-access-profile-problem")).toBeNull();
    expect(profileReads()).toEqual([PROFILE, PROFILE]);
  });

  it("any other failed read says the server could not be reached, with Try again; it is not shown as a profile or as empty", async () => {
    harness.routes[GET_PROFILE] = fail;
    await openPanel();
    expect((await screen.findByTestId("api-admin-error-access-profile")).textContent).toContain(body("common.error"));
    expect(screen.queryByTestId("api-admin-access-profile-effective")).toBeNull();
    expect(screen.queryByTestId("api-admin-empty-access-profile-history")).toBeNull();
    harness.routes[GET_PROFILE] = () => json(profile());
    click("api-admin-retry-access-profile");
    await waitFor(() => expect(text("api-admin-access-profile-effective")).toBe("Network"));
  });

  it("an answer of the wrong shape is a failed read, never a guessed profile", async () => {
    for (const wrong of [{}, { ok: true }, profile({ effectiveProfile: null }), profile({ history: null }), profile({ version: 0 }), profile({ version: "1" }), profile({ history: [{ id: "x" }] }), profile({ ok: false })]) {
      harness.routes[GET_PROFILE] = () => json(wrong);
      await openPanel();
      await screen.findByTestId("api-admin-error-access-profile");
      expect(screen.queryByTestId("api-admin-access-profile-effective")).toBeNull();
      expect(asAccessProfile(wrong)).toBeNull();
      cleanup();
    }
    expect(asAccessProfile(profile())).toEqual(profile());
    expect(asAccessProfile(afterSet())?.history).toHaveLength(2);
  });
});

describe("the set access profile dialog", () => {
  const D = "api-admin-dialog-access-profile-set";
  async function openDialog() {
    await openPanel();
    await screen.findByTestId("api-admin-access-profile-set");
    click("api-admin-access-profile-set");
    return screen.findByTestId(D);
  }

  it("the button has its help; the dialog states the action, the profile on record, the two choices with what each means, the reason field and the reason hint", async () => {
    await openPanel();
    await screen.findByTestId("api-admin-access-profile-set");
    expect(text("api-admin-access-profile-set")).toBe("Set access profile");
    expect(text("api-admin-help-access-profile-set-text")).toBe(body("access_profile.set"));
    expect(screen.queryByTestId(`${D}-title`)).toBeNull();
    click("api-admin-access-profile-set");
    await screen.findByTestId(D);
    expect(text(`${D}-title`)).toBe("Set access profile");
    expect(text(`${D}-description`)).toBe(body("access_profile.set"));
    expect(text("api-admin-text-access-profile-set-now")).toBe("The profile on record is Network, version 1.");
    expect(text("api-admin-label-access-profile-choice")).toBe("New profile");
    expect(text("api-admin-help-access-profile-choice-text")).toBe(body("access_profile.set_choice"));
    const full = screen.getByTestId("api-admin-access-profile-choice-full");
    const network = screen.getByTestId("api-admin-access-profile-choice-network");
    expect(full.textContent).toBe(`Full access${body("access_profile.profile_full")}`);
    expect(network.textContent).toBe(`Network${body("access_profile.profile_network")}`);
    /* nothing is chosen for the admin */
    expect((screen.getByTestId("api-admin-access-profile-choice-full-input") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("api-admin-access-profile-choice-network-input") as HTMLInputElement).checked).toBe(false);
    /* the reason field, its label and help, and the hint line of AM-API-25, once */
    expect(text("api-admin-label-access-profile-set-reason")).toBe(title("common.reason"));
    expect(screen.getAllByTestId(`${D}-reason-hint`)).toHaveLength(1);
    expect(text(`${D}-reason-hint`)).toBe(body("reason_hint"));
    expect(screen.getByTestId(`${D}-reason`).getAttribute("aria-describedby")).toBe(screen.getByTestId(`${D}-reason-hint`).id);
    expect((screen.getByTestId(`${D}-reason`) as HTMLTextAreaElement).value).toBe("");
  });

  it("a company with no profile on record says so in the dialog", async () => {
    harness.routes[GET_PROFILE] = () => json(profile({ baseProfile: null, effectiveProfile: "full", source: "legacy", version: null, reason: null, setAt: null, setBy: null, history: [] }));
    await openDialog();
    expect(text("api-admin-text-access-profile-set-now")).toBe(body("access_profile.set_now_none"));
  });

  it("sends nothing until a profile is chosen and a reason is given, and says which is missing", async () => {
    harness.routes[POST_PROFILE] = () => json(afterSet());
    await openDialog();
    click(`${D}-submit`);
    expect((await screen.findByTestId(`${D}-problem`)).textContent).toBe("Choose the new profile before you save.");
    type(`${D}-reason`, "Partner asked to move the company up");
    click(`${D}-submit`);
    expect(text(`${D}-problem`)).toBe("Choose the new profile before you save.");
    expect(writes()).toEqual([]);
    type(`${D}-reason`, "");
    click("api-admin-access-profile-choice-full-input");
    click(`${D}-submit`);
    await waitFor(() => expect(text(`${D}-problem`)).toBe(body("common.reason_required")));
    type(`${D}-reason`, "ab");
    click(`${D}-submit`);
    expect(text(`${D}-problem`)).toBe(body("common.reason_required"));
    expect(writes()).toEqual([]);
  });

  it("sends the chosen profile and the reason to the server, closes, and the panel shows what the server holds afterwards", async () => {
    harness.routes[POST_PROFILE] = () => {
      harness.routes[GET_PROFILE] = () => json(afterSet());
      return json(afterSet());
    };
    await openDialog();
    click("api-admin-access-profile-choice-full-input");
    expect((screen.getByTestId("api-admin-access-profile-choice-full-input") as HTMLInputElement).checked).toBe(true);
    type(`${D}-reason`, "  Partner asked to move the company up  ");
    click(`${D}-submit`);
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toEqual({ method: "POST", url: PROFILE, body: { baseProfile: "full", reason: "Partner asked to move the company up" } });
    await waitFor(() => expect(screen.queryByTestId(`${D}-title`)).toBeNull());
    await waitFor(() => expect(text("api-admin-access-profile-base")).toBe("Full access"));
    expect(text("api-admin-access-profile-effective")).toBe("Full access");
    expect(text("api-admin-access-profile-source")).toBe("Set by an admin");
    expect(text("api-admin-access-profile-version")).toBe("2");
    expect(text("api-admin-access-profile-reason")).toBe("Partner asked to move the company up");
    expect(text("api-admin-access-profile-history-change-ph_2")).toBe("Network to Full access");
    /* opened again, nothing of the last change is kept in the form */
    click("api-admin-access-profile-set");
    await screen.findByTestId(`${D}-title`);
    expect((screen.getByTestId(`${D}-reason`) as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByTestId("api-admin-access-profile-choice-full-input") as HTMLInputElement).checked).toBe(false);
    expect(text("api-admin-text-access-profile-set-now")).toBe("The profile on record is Full access, version 2.");
  });

  it("the network choice sends network", async () => {
    harness.routes[GET_PROFILE] = () => json(afterSet());
    harness.routes[POST_PROFILE] = () => json(profile());
    await openDialog();
    click("api-admin-access-profile-choice-network-input");
    type(`${D}-reason`, "Partner asked to move the company back");
    click(`${D}-submit`);
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].body).toEqual({ baseProfile: "network", reason: "Partner asked to move the company back" });
  });

  it("a refusal is shown in the server's own words, the dialog stays open and the panel is unchanged", async () => {
    harness.routes[POST_PROFILE] = () => json({ ok: false, error: "PROFILE_WRITE_REFUSED", message: SERVER_WRITE_REFUSED }, 409);
    await openDialog();
    click("api-admin-access-profile-choice-full-input");
    type(`${D}-reason`, "Partner asked to move the company up");
    click(`${D}-submit`);
    const problem = await screen.findByTestId(`${D}-problem`);
    expect(problem.getAttribute("role")).toBe("alert");
    /* the record carries the server's sentence: its first clause as the title, the rest as the body */
    expect(`${title("refusal.profile_write_refused")}. ${body("refusal.profile_write_refused")}`).toBe(SERVER_WRITE_REFUSED);
    expect(problem.textContent).toBe(`${title("refusal.profile_write_refused")}${body("refusal.profile_write_refused")}`);
    expect(problem.textContent).not.toContain("PROFILE_WRITE_REFUSED");
    expect(screen.getByTestId(`${D}-title`)).toBeTruthy();
    expect((screen.getByTestId(`${D}-reason`) as HTMLTextAreaElement).value).toBe("Partner asked to move the company up");
    expect(text("api-admin-access-profile-base")).toBe("Network");
    expect(writes()).toHaveLength(1);
  });

  it("a refusal the page has no record for shows the message the server sent, under the general sentence", async () => {
    harness.routes[POST_PROFILE] = () => json({ ok: false, error: "SOMETHING_NEW", message: "The server's own explanation of what went wrong." }, 409);
    await openDialog();
    click("api-admin-access-profile-choice-network-input");
    type(`${D}-reason`, "Partner asked to move the company back");
    click(`${D}-submit`);
    const problem = await screen.findByTestId(`${D}-problem`);
    expect(text(`${D}-problem-detail`)).toBe("The server's own explanation of what went wrong.");
    expect(problem.textContent).toContain(body("common.save_failed"));
    expect(problem.textContent).not.toContain("SOMETHING_NEW");
  });

  it("a reason the server will not keep (it holds an email address) is answered in the server's sentence, and nothing is changed", async () => {
    const sentence = "The reason contains an email address. Reasons are kept on record and must not hold one. Remove the address and try again.";
    harness.routes[POST_PROFILE] = () => json({ ok: false, error: "VALIDATION_FAILED", message: sentence, field: "reason" }, 400);
    await openDialog();
    click("api-admin-access-profile-choice-full-input");
    type(`${D}-reason`, "Asked by founder@example.com");
    click(`${D}-submit`);
    await screen.findByTestId(`${D}-problem`);
    expect(text(`${D}-problem-detail`)).toBe(sentence);
    expect(text(`${D}-problem`)).not.toContain("VALIDATION_FAILED");
    expect(screen.getByTestId(`${D}-title`)).toBeTruthy();
    expect(text("api-admin-access-profile-base")).toBe("Network");
    expect(text("api-admin-access-profile-version")).toBe("1");
  });

  it("Cancel closes the dialog without a write", async () => {
    await openDialog();
    click("api-admin-access-profile-choice-full-input");
    type(`${D}-reason`, "Partner asked to move the company up");
    click(`${D}-cancel`);
    await waitFor(() => expect(screen.queryByTestId(`${D}-title`)).toBeNull());
    expect(writes()).toEqual([]);
    expect(text("api-admin-access-profile-base")).toBe("Network");
  });
});

describe("the section overview card states Network", () => {
  const KPIS = `GET ${NETWORK_COUNT_PATH}`;

  it("shows the figure of the dashboard's own answer beside the three Wave 1 facts, labelled by its record", async () => {
    harness.routes[KPIS] = () => json({ summary: { totalCompanies: 12, companiesNetwork: 6 } });
    mount();
    await waitFor(() => expect(text("api-admin-overview-network")).toBe("6"));
    expect(text("api-admin-label-overview-network")).toBe("Network");
    expect(text("api-admin-help-overview-network-text")).toBe(body("count.network"));
    const card = screen.getByTestId("api-admin-overview-card");
    expect(within(card).getByTestId("api-admin-overview-network")).toBeTruthy();
    /* the Wave 1 facts are still there, and Network comes after Awaiting first sign-in and before the held operations line */
    expect(text("api-admin-overview-partners")).toBe("2");
    expect(text("api-admin-overview-integrations")).toBe("1");
    expect(text("api-admin-overview-awaiting")).toBe("4");
    const order = (a: string, b: string) => screen.getByTestId(a).compareDocumentPosition(screen.getByTestId(b)) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(order("api-admin-overview-awaiting", "api-admin-overview-network")).toBeTruthy();
    expect(order("api-admin-overview-network", "api-admin-overview-held-row")).toBeTruthy();
    expect(harness.calls.filter((c) => c.url === NETWORK_COUNT_PATH)).toHaveLength(1);
  });

  it("a counted zero is 0; loading says so; a null, a missing field, a failed read and a value that is not a count read Not available, never 0", async () => {
    harness.routes[KPIS] = () => json({ summary: { companiesNetwork: 0 } });
    mount();
    await waitFor(() => expect(text("api-admin-overview-network")).toBe("0"));
    cleanup();
    harness.routes[KPIS] = never;
    mount();
    expect(text("api-admin-overview-network")).toBe(body("common.loading"));
    cleanup();
    for (const answer of [json({ summary: { companiesNetwork: null } }), json({ summary: {} }), json({}), json({ summary: { companiesNetwork: "3" } }), json({ summary: { companiesNetwork: -1 } }), json({ summary: { companiesNetwork: 1.5 } }), json({ error: "KPI_DB_ERROR" }, 503)]) {
      harness.routes[KPIS] = () => answer;
      mount();
      await waitFor(() => expect(text("api-admin-overview-network")).toBe(body("common.not_available")));
      /* the other facts are not affected */
      await waitFor(() => expect(text("api-admin-overview-partners")).toBe("2"));
      cleanup();
    }
    expect(networkCompanies({ summary: { companiesNetwork: 4 } })).toBe(4);
    expect(networkCompanies({ summary: { companiesNetwork: 0 } })).toBe(0);
    for (const wrong of [null, undefined, "x", {}, { summary: null }, { summary: { companiesNetwork: null } }, { summary: { companiesNetwork: Number.NaN } }]) {
      expect(networkCompanies(wrong)).toBeNull();
    }
  });
});
