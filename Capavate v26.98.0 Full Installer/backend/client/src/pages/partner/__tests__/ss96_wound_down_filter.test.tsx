/**
 * Release 26.96.0 · the vehicle list leaves wound-down vehicles out by default.
 *
 * The real `PartnerSpvEngine` and the real `PartnerSpvSwitcher` are rendered. Only
 * the transport is stubbed. The rows are fixed here and do not depend on any
 * database: three active vehicles and two wound-down ones, one with only the
 * wind-down date set and one with only the status set, so both halves of the
 * shared definition are exercised.
 *
 * A wound-down vehicle is never unreachable: the switcher lists every vehicle,
 * a link opens it, and the control shows it again.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerSpvEngine from "../PartnerSpvEngine";
import { ApiError } from "@/lib/queryClient";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "ac_consortium_partner_test_partner_inc",
      tier: "builder",
      subRole: "managing_partner",
      identity: { userId: "u_avi_managing", email: "avi@example.com", name: "Test Partner Inc" },
    },
  }),
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});

vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

/* The open vehicle's tabs are not what this file is about; the container the
   page puts them in (`spv-detail-<id>`) is the page's own and is real. */
vi.mock("@/components/partner/SpvDetailTabs", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/SpvDetailTabs")>(
    "@/components/partner/SpvDetailTabs",
  );
  return { ...actual, SpvDetailTabs: ({ spvId }: { spvId: string }) => <div data-testid={`stub-tabs-${spvId}`} /> };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── The fixed rows ────────────────────────────────────────────────────────── */

function row(id: string, name: string, status: string, archivedAt: string | null) {
  return {
    id,
    sponsorPartnerId: "ac_consortium_partner_test_partner_inc",
    gpUserId: null,
    name,
    spvType: "spv",
    jurisdiction: "US-DE",
    status,
    distributionScope: "private",
    targetRaiseMinor: 100_000_00,
    minCheckMinor: null,
    capMinor: null,
    currency: "USD",
    carryBasis: "whole_spv",
    lpVisibility: "own_only",
    targetCompanyId: null,
    closeDate: null,
    terms: null,
    migratedFrom: null,
    createdAt: "2026-01-05T10:00:00.000Z",
    createdBy: null,
    updatedAt: "2026-01-05T10:00:00.000Z",
    updatedBy: null,
    archivedAt,
    revisionHash: "",
  };
}

const ACTIVE = [
  row("spv_a1", "Alder Vehicle", "open", null),
  row("spv_a2", "Birch Vehicle", "open", null),
  row("spv_a3", "Cedar Vehicle", "closed", null),
];
/* Only the wind-down date is set: the stored status still reads "open". */
const WD_DATE_ONLY = row("spv_d1", "Dogwood Vehicle", "open", "2026-03-01T09:00:00.000Z");
/* Only the status is set: no wind-down date. */
const WD_STATUS_ONLY = row("spv_d2", "Elm Vehicle", "wound_down", null);
const WOUND_DOWN = [WD_DATE_ONLY, WD_STATUS_ONLY];
const ALL = [...ACTIVE, ...WOUND_DOWN];

const K = "partner.workspace.vehicle_list.";
const SEED = (key: string) => PARTNER_WAVE_E_SEED[`${K}${key}`];

type Rows = ReturnType<typeof row>[];

/** Serves the vehicle list; everything else, guidance included, answers `{}`. */
function serve(rows: Rows, guidance?: Record<string, { title: string | null; body: string }>) {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url === "/api/partner/me/spv") return jsonResponse({ spvs: rows });
    if (url.startsWith("/api/partner/me/spv/")) {
      const id = url.slice("/api/partner/me/spv/".length).split(/[/?]/)[0];
      const spv = rows.find((r) => r.id === id);
      return jsonResponse({ spv, subscriptions: [], register: [], documents: [] });
    }
    if (guidance && url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = guidance[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

function renderPage(qc?: QueryClient) {
  const client = qc ?? new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return { qc: client, ...render(<QueryClientProvider client={client}><PartnerSpvEngine /></QueryClientProvider>) };
}

/** The vehicle ids that have a card in the list. */
function cardIds(): string[] {
  const out: string[] = [];
  document.querySelectorAll("[data-testid]").forEach((el) => {
    const m = /^spv-row-(spv_[0-9a-z]+)$/.exec(el.getAttribute("data-testid") ?? "");
    if (m) out.push(m[1]);
  });
  return out.sort();
}

function switcherOptions(): { value: string; text: string }[] {
  return Array.from(document.querySelectorAll('[data-testid="spv-switcher-select"] option')).map((o) => ({
    value: (o as HTMLOptionElement).value,
    text: o.textContent ?? "",
  }));
}

function chooseInSwitcher(value: string) {
  fireEvent.change(screen.getByTestId("spv-switcher-select"), { target: { value } });
}

const ids = (rows: Rows) => rows.map((r) => r.id).sort();

describe("the vehicle list leaves wound-down vehicles out by default", () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    window.history.replaceState(null, "", "/collective/partner/spv-engine");
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState(null, "", "/");
  });

  it("default hides wound-down vehicles", async () => {
    serve(ALL);
    renderPage();
    await screen.findByTestId("spv-engine-list");
    expect(cardIds()).toEqual(ids(ACTIVE));
    for (const r of WOUND_DOWN) expect(screen.queryByTestId(`spv-row-${r.id}`)).toBeNull();
  });

  it("the toggle says how many are not shown", async () => {
    serve(ALL);
    renderPage();
    const toggle = await screen.findByTestId("spv-engine-wound-down-toggle");
    expect(toggle.textContent).toBe(`${SEED("show").body} (2)`);
    expect(toggle.textContent).toBe("Show wound-down vehicles (2)");
    expect(screen.getByTestId("spv-engine-wound-down-line").textContent).toBe(SEED("hidden_line").body);
  });

  it("the toggle shows them, and hides them again", async () => {
    serve(ALL);
    renderPage();
    const toggle = await screen.findByTestId("spv-engine-wound-down-toggle");
    fireEvent.click(toggle);
    expect(cardIds()).toEqual(ids(ALL));
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe(SEED("hide").body);
    /* While shown, the "not shown" line would be untrue, so it is not there. */
    expect(screen.queryByTestId("spv-engine-wound-down-line")).toBeNull();
    fireEvent.click(screen.getByTestId("spv-engine-wound-down-toggle"));
    expect(cardIds()).toEqual(ids(ACTIVE));
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe(`${SEED("show").body} (2)`);
  });

  it("closing after Show keeps Show", async () => {
    serve(ALL);
    renderPage();
    fireEvent.click(await screen.findByTestId("spv-engine-wound-down-toggle"));
    expect(cardIds()).toEqual(ids(ALL));
    /* Open one vehicle: only its card is listed and the control is not offered. */
    chooseInSwitcher("spv_a2");
    expect(cardIds()).toEqual(["spv_a2"]);
    expect(screen.queryByTestId("spv-engine-wound-down-toggle")).toBeNull();
    /* Close it through the switcher's list option. */
    chooseInSwitcher("");
    expect(cardIds()).toEqual(ids(ALL));
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe(SEED("hide").body);
  });

  it("a direct link to a wound-down vehicle opens it", async () => {
    window.history.replaceState(null, "", `/collective/partner/spv-engine?spv=${WD_DATE_ONLY.id}`);
    serve(ALL);
    renderPage();
    await screen.findByTestId(`spv-row-${WD_DATE_ONLY.id}`);
    expect(cardIds()).toEqual([WD_DATE_ONLY.id]);
    await screen.findByTestId(`spv-detail-${WD_DATE_ONLY.id}`);
    expect(screen.queryByTestId("spv-deeplink-not-found")).toBeNull();
    expect(screen.queryByTestId("spv-engine-wound-down-toggle")).toBeNull();
    expect(screen.queryByTestId("spv-engine-wound-down-line")).toBeNull();
  });

  it("choosing a wound-down vehicle in the switcher opens it", async () => {
    serve(ALL);
    renderPage();
    await screen.findByTestId("spv-engine-list");
    /* The switcher lists all five, whatever the list below shows. */
    const options = switcherOptions().filter((o) => o.value !== "");
    expect(options.map((o) => o.value).sort()).toEqual(ids(ALL));
    for (const r of WOUND_DOWN) {
      expect(options.find((o) => o.value === r.id)?.text, `${r.id} in the switcher`).toContain("· Wound-down ·");
    }
    for (const r of ACTIVE) {
      expect(options.find((o) => o.value === r.id)?.text).not.toContain("Wound-down");
    }
    /* The date-only row's stored status is "open"; its label must not say so. */
    expect(options.find((o) => o.value === WD_DATE_ONLY.id)?.text).not.toContain("· Open ·");

    chooseInSwitcher(WD_STATUS_ONLY.id);
    expect(cardIds()).toEqual([WD_STATUS_ONLY.id]);
    await screen.findByTestId(`spv-detail-${WD_STATUS_ONLY.id}`);

    /* Back to the list, shown: both wound-down cards carry the same label. */
    chooseInSwitcher("");
    fireEvent.click(screen.getByTestId("spv-engine-wound-down-toggle"));
    for (const r of WOUND_DOWN) {
      expect(screen.getByTestId(`spv-row-${r.id}`).textContent, `${r.id} card`).toContain("· Wound-down ·");
    }
    expect(screen.getByTestId(`spv-row-${WD_DATE_ONLY.id}`).textContent).not.toContain("· Open ·");
    for (const r of ACTIVE) {
      expect(screen.getByTestId(`spv-row-${r.id}`).textContent).not.toContain("Wound-down");
    }
  });

  it("the switcher in list mode", async () => {
    serve(ALL);
    renderPage();
    const count = await screen.findByTestId("spv-switcher-count");
    expect(count.textContent).toBe("Every one of your vehicles is listed here.");
    expect(count.textContent).not.toContain("Only the vehicle chosen above is shown below.");
    chooseInSwitcher("spv_a1");
    expect(screen.getByTestId("spv-switcher-count").textContent).toBe(
      "Every one of your vehicles is listed here. Only the vehicle chosen above is shown below.",
    );
  });

  it("every vehicle wound down", async () => {
    serve(WOUND_DOWN);
    renderPage();
    const toggle = await screen.findByTestId("spv-engine-wound-down-toggle");
    expect(screen.getByText("All your vehicles are wound down")).toBeTruthy();
    expect(screen.getByText(SEED("all_wound_down").title as string)).toBeTruthy();
    expect(screen.getByText(SEED("all_wound_down").body)).toBeTruthy();
    expect(toggle.textContent).toBe(`${SEED("show").body} (2)`);
    expect(screen.queryByText("No SPVs yet")).toBeNull();
    /* The empty state already says it, so the line is left out. */
    expect(screen.queryByTestId("spv-engine-wound-down-line")).toBeNull();
    expect(cardIds()).toEqual([]);
    /* Nothing is unreachable: the switcher lists both, and Show brings them back. */
    expect(switcherOptions().filter((o) => o.value !== "").map((o) => o.value).sort()).toEqual(ids(WOUND_DOWN));
    fireEvent.click(toggle);
    expect(cardIds()).toEqual(ids(WOUND_DOWN));
    expect(screen.queryByText("All your vehicles are wound down")).toBeNull();
  });

  it("no vehicles at all", async () => {
    serve([]);
    renderPage();
    expect(await screen.findByText("No SPVs yet")).toBeTruthy();
    expect(screen.getByText("Create your first SPV with the 5-step wizard.")).toBeTruthy();
    expect(screen.queryByTestId("spv-engine-wound-down-toggle")).toBeNull();
    expect(screen.queryByTestId("spv-engine-wound-down-line")).toBeNull();
    expect(screen.queryByText("All your vehicles are wound down")).toBeNull();
  });

  it("a failed refetch with cached rows", async () => {
    let fail = false;
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url === "/api/partner/me/spv") {
        if (fail) throw new ApiError(500, "boom", null, { ok: false });
        return jsonResponse({ spvs: WOUND_DOWN });
      }
      return jsonResponse({});
    });
    const { qc } = renderPage();
    /* First read succeeds: the all-wound-down state and its count. */
    await screen.findByTestId("spv-engine-wound-down-toggle");
    fireEvent.click(screen.getByTestId("spv-engine-wound-down-toggle"));
    expect(cardIds()).toEqual(ids(WOUND_DOWN));
    fail = true;
    await act(async () => {
      await qc.refetchQueries({ queryKey: ["/api/partner/me/spv"], exact: true });
    });
    /* The error box, and no claim about the whole list. */
    expect(await screen.findByTestId("spv-engine-error")).toBeTruthy();
    expect(screen.queryByTestId("spv-engine-wound-down-toggle")).toBeNull();
    expect(screen.queryByTestId("spv-engine-wound-down-line")).toBeNull();
    expect(screen.queryByText("All your vehicles are wound down")).toBeNull();
    expect(document.body.textContent).not.toContain("(2)");
    expect(screen.queryByText("No SPVs yet")).toBeNull();
    /* The cached cards stay, as before this release. */
    expect(cardIds()).toEqual(ids(WOUND_DOWN));
  });

  it("a failed refetch with cached active rows keeps those cards and shows no count", async () => {
    let fail = false;
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url === "/api/partner/me/spv") {
        if (fail) throw new ApiError(500, "boom", null, { ok: false });
        return jsonResponse({ spvs: ALL });
      }
      return jsonResponse({});
    });
    const { qc } = renderPage();
    await screen.findByTestId("spv-engine-wound-down-toggle");
    fail = true;
    await act(async () => {
      await qc.refetchQueries({ queryKey: ["/api/partner/me/spv"], exact: true });
    });
    expect(await screen.findByTestId("spv-engine-error")).toBeTruthy();
    expect(cardIds()).toEqual(ids(ACTIVE));
    expect(screen.queryByTestId("spv-engine-wound-down-toggle")).toBeNull();
    expect(document.body.textContent).not.toContain("(2)");
  });

  it("the list option label", async () => {
    serve(ALL);
    renderPage();
    await screen.findByTestId("spv-engine-list");
    const listOption = switcherOptions().find((o) => o.value === "");
    expect(listOption?.text).toBe("Show the vehicle list");
    expect(listOption?.text).toBe(SEED("all_option").body);
    expect(document.body.textContent).not.toContain("show the full list");
  });

  it("a link to an unknown vehicle", async () => {
    window.history.replaceState(null, "", "/collective/partner/spv-engine?spv=spv_ffff");
    serve(ALL);
    renderPage();
    const notice = await screen.findByTestId("spv-deeplink-not-found");
    expect(notice.textContent).toBe(SEED("deeplink_not_found").body);
    expect((notice.textContent ?? "").endsWith("Your vehicle list is below.")).toBe(true);
    expect(notice.textContent).not.toContain("Your vehicles are shown below.");
    /* An unknown id is no vehicle open: the default list and its control. */
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe(`${SEED("show").body} (2)`);
    expect(cardIds()).toEqual(ids(ACTIVE));
  });

  it("guidance unavailable", async () => {
    /* `serve` answers `{}` to the guidance read, which is not a usable reply. */
    serve(ALL);
    renderPage();
    await screen.findByTestId("spv-engine-wound-down-toggle");
    await waitFor(() => expect(apiRequestMock.mock.calls.some((c) => String(c[1]).startsWith("/api/guidance?"))).toBe(true));
    /* 1 all_option · 2 hidden_line · 3 show */
    expect(switcherOptions().find((o) => o.value === "")?.text).toBe(SEED("all_option").body);
    expect(screen.getByTestId("spv-engine-wound-down-line").textContent).toBe(SEED("hidden_line").body);
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe(`${SEED("show").body} (2)`);
    /* 4 hide */
    fireEvent.click(screen.getByTestId("spv-engine-wound-down-toggle"));
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe(SEED("hide").body);
    cleanup();

    /* 5 deeplink_not_found */
    window.history.replaceState(null, "", "/collective/partner/spv-engine?spv=spv_ffff");
    renderPage();
    expect((await screen.findByTestId("spv-deeplink-not-found")).textContent).toBe(SEED("deeplink_not_found").body);
    cleanup();

    /* 6 all_wound_down, title and body */
    window.history.replaceState(null, "", "/collective/partner/spv-engine");
    serve(WOUND_DOWN);
    renderPage();
    await screen.findByTestId("spv-engine-wound-down-toggle");
    expect(screen.getByText(SEED("all_wound_down").title as string)).toBeTruthy();
    expect(screen.getByText(SEED("all_wound_down").body)).toBeTruthy();
    /* The page never shows the "not available" literal in place of a line. */
    expect(document.body.textContent).not.toContain(GUIDANCE_UNAVAILABLE_TEXT);
    for (const key of ["all_option", "hidden_line", "show", "hide", "deeplink_not_found", "all_wound_down"]) {
      expect(SEED(key).body.trim().length, key).toBeGreaterThan(0);
    }
  });

  it("an approved guidance record wins over the bundled text", async () => {
    const approved = {
      [`${K}all_option`]: { title: null, body: "Approved list option" },
      [`${K}hidden_line`]: { title: null, body: "Approved hidden line." },
      [`${K}show`]: { title: null, body: "Approved show" },
      [`${K}hide`]: { title: null, body: "Approved hide" },
    };
    serve(ALL, approved);
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe("Approved show (2)"),
    );
    expect(screen.getByTestId("spv-engine-wound-down-line").textContent).toBe("Approved hidden line.");
    expect(switcherOptions().find((o) => o.value === "")?.text).toBe("Approved list option");
    fireEvent.click(screen.getByTestId("spv-engine-wound-down-toggle"));
    expect(screen.getByTestId("spv-engine-wound-down-toggle").textContent).toBe("Approved hide");
  });
});
