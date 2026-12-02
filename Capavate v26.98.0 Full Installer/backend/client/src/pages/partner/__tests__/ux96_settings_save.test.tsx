/**
 * Release 26.96.0 · the partner Settings page: Save sits directly under the open tab's card, a save that worked
 * says so, the fields say why they are grey, and three field names and one tab name are reworded (build document
 * 3.8, 3.9, 3.10 and the order rule of 9.5).
 *
 * The real `PartnerSettings` is rendered with its real benchmarking, Collective seat and verification cards. Only
 * the transport, the shell frame, the toast and the identity hook are stubbed. Expected words are read from the
 * bundled seed of the records, not typed here, except where the build document names how a word must be drawn.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerSettings from "../PartnerSettings";
import { ApiError } from "@/lib/queryClient";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const H = vi.hoisted(() => ({ role: {} as Record<string, unknown>, toast: vi.fn() }));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: H.toast }) }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return { ...actual, useRequirePartnerRole: () => H.role };
});
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return {
    ...actual,
    PartnerShell: ({ children }: { children: ReactNode }) => <div data-testid="shell-body">{children}</div>,
  };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── The records this page reads in this release ───────────────────────────── */

const P = "partner.workspace.";
const SUFFIXES = [
  "settings.saved",
  "settings.read_only",
  "settings.tab_localization",
  "settings.field.display_name_help",
  "settings.field.legal_name_help",
  "settings.field.bio",
  "settings.field.region",
  "settings.field.payout_currency",
] as const;
const KEYS = SUFFIXES.map((s) => `${P}${s}`);
const seed = (suffix: (typeof SUFFIXES)[number]) => PARTNER_WAVE_F_SEED[`${P}${suffix}`];
const isThisWave = (key: string) => Object.prototype.hasOwnProperty.call(PARTNER_WAVE_F_SEED, key);

/** A record for every key, in words that differ from the bundled ones. */
const RECORDS: Record<string, { title: string; body: string }> = Object.fromEntries(
  KEYS.map((k) => [k, { title: `Record title of ${k}`, body: `Record body of ${k}` }]),
);
const rec = (s: (typeof SUFFIXES)[number]) => RECORDS[`${P}${s}`];

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

function roleOf(subRole: string) {
  return {
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "ac_consortium_partner_ux96",
      tier: "gold",
      subRole,
      identity: { userId: "u_ux96", email: "partner@example.com", name: "UX96 Partner" },
    },
  };
}
const ROLES = { managing_partner: roleOf("managing_partner"), associate: roleOf("associate"), viewer: roleOf("viewer") };
const PENDING = { ready: false, error: null, unavailable: false, retry: () => undefined, identity: null };
const REFUSED = { ready: true, error: "PARTNER_NOT_FOUND", unavailable: false, retry: () => undefined, identity: null };

const FILLED = { displayName: "UX96", legalName: "UX96 Partners Ltd", website: "https://ux96.example", addressLine1: "1 Main St" };
const TABS = ["profile", "localization", "notifications"] as const;

type SaveReply = "throws" | Record<string, unknown>;
let guidanceKeysRequested: string[] = [];
let urlsRequested: string[] = [];
let saveBodies: unknown[] = [];

function serve(opts: { settings?: Record<string, unknown>; save?: SaveReply; records?: Record<string, { title: string; body: string }> }) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    urlsRequested.push(url);
    if (url === "/api/partner/me/workspace-settings" && method === "GET") return jsonResponse({ settings: opts.settings ?? FILLED });
    if (url === "/api/partner/me/workspace-settings" && method === "PATCH") {
      saveBodies.push(body);
      if (opts.save === "throws") throw new ApiError(500, "", "FAILED", null);
      return jsonResponse(opts.save ?? { settings: { ...FILLED, ...(body as Record<string, unknown>) } });
    }
    if (url === "/api/partner/me/benchmarking-sharing") return jsonResponse({ ok: true, sharingEnabled: false, optOutAt: null });
    if (url === "/api/partner/me/collective-seat") return jsonResponse({ visible: true, seat: null, canNominate: true, activeCompanyCount: 2 });
    if (url === "/api/partner/me/team") return jsonResponse({ members: [] });
    if (url === "/api/partner/me/verification-provider") return jsonResponse({ providers: [], selection: null });
    if (url === "/api/partner/me/referral-notice-settings") return jsonResponse({ enabled: false, initialized: true });
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      guidanceKeysRequested.push(...keys);
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = opts.records?.[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

function renderPage() {
  /* The benchmarking card reads through the application's default query function; the stub transport stands in. */
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => ((await apiRequestMock("GET", String(queryKey[0]))) as Response).json(),
      },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PartnerSettings />
    </QueryClientProvider>,
  );
}

const textOf = (testid: string) => screen.getByTestId(testid).textContent ?? "";
/** The paragraphs of a line block: its title on a line of its own, then the body. */
const parasOf = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent ?? "");
const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const labelsIn = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("label")).map((l) => l.textContent ?? "");
const saveButton = () => screen.getByTestId("partner-settings-save") as HTMLButtonElement;
const doneToasts = (title: string) => H.toast.mock.calls.filter((c) => (c[0] as { title?: string }).title === title);
const failedToasts = () => H.toast.mock.calls.filter((c) => (c[0] as { title?: string }).title === "Settings save failed");

/** The settings read has answered: the Display Name box holds the stored value. */
async function settingsRead(displayName = FILLED.displayName) {
  await waitFor(() => expect((screen.getByTestId("partner-settings-display-name") as HTMLInputElement).value).toBe(displayName));
}
async function openTab(tab: (typeof TABS)[number]) {
  fireEvent.click(screen.getByTestId(`partner-settings-tab-${tab}`));
  await screen.findByTestId(`partner-settings-${tab}`);
}
/** Edits one field and chooses Save; resolves when the save has settled and the button reads "Save Changes" again. */
async function editAndSave() {
  fireEvent.change(screen.getByTestId("partner-settings-display-name"), { target: { value: "UX96 renamed" } });
  await waitFor(() => expect(saveButton().disabled).toBe(false));
  fireEvent.click(saveButton());
  await waitFor(() => expect(saveBodies.length).toBe(1));
  await waitFor(() => expect(saveButton().textContent).toBe("Save Changes"));
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  apiRequestMock.mockReset();
  H.toast.mockReset();
  guidanceKeysRequested = [];
  urlsRequested = [];
  saveBodies = [];
  H.role = ROLES.managing_partner;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("3.8 Save sits directly under the open tab's card", () => {
  for (const tab of TABS) {
    it(`${tab}: Save comes after the tab's card and before the benchmarking card; the three cards keep their order`, async () => {
      serve({});
      renderPage();
      await settingsRead();
      await screen.findByTestId("collective-seat-card");
      await screen.findByTestId("verification-provider-card");
      if (tab !== "profile") await openTab(tab);
      const card = screen.getByTestId(`partner-settings-${tab}`);
      const save = saveButton();
      const benchmarking = screen.getByTestId("w221-benchmarking-sharing");
      const seat = screen.getByTestId("collective-seat-card");
      const verification = screen.getByTestId("verification-provider-card");
      expect(isBefore(card, save)).toBe(true);
      expect(isBefore(save, benchmarking)).toBe(true);
      expect(isBefore(benchmarking, seat)).toBe(true);
      expect(isBefore(seat, verification)).toBe(true);
      /* Directly: the Save block is the card's next sibling and the benchmarking card is the block's next sibling. */
      const block = card.nextElementSibling as HTMLElement;
      expect(block.contains(save)).toBe(true);
      expect(block.parentElement).toBe(screen.getByTestId("shell-body"));
      expect(block.nextElementSibling).toBe(benchmarking);
      /* The block is as it was. */
      expect(block.className).toBe("mt-4");
      expect(save.textContent).toBe("Save Changes");
      expect(save.disabled).toBe(true);
      /* Only one of the three tab cards is open. */
      for (const other of TABS) if (other !== tab) expect(screen.queryByTestId(`partner-settings-${other}`)).toBeNull();
    });
  }

  it("a role that cannot save has no Save button, and the cards that are drawn for it keep their order", async () => {
    H.role = ROLES.associate;
    serve({});
    renderPage();
    await settingsRead();
    expect(screen.queryByTestId("partner-settings-save")).toBeNull();
    expect(screen.getByTestId("partner-settings-profile").nextElementSibling).toBe(screen.getByTestId("w221-benchmarking-sharing"));
    expect(screen.queryByTestId("collective-seat-card")).toBeNull();
    expect(screen.queryByTestId("verification-provider-card")).toBeNull();
  });
});

describe("3.9 a save that worked says so, and why fields are grey", () => {
  it("a reply that holds a settings object shows the done message once", async () => {
    serve({});
    renderPage();
    await settingsRead();
    await editAndSave();
    expect(saveBodies).toEqual([{ displayName: "UX96 renamed" }]);
    expect(doneToasts(seed("settings.saved").title as string).length).toBe(1);
    expect(doneToasts(seed("settings.saved").title as string)[0][0]).toEqual({
      title: seed("settings.saved").title,
      description: seed("settings.saved").body,
    });
    expect(failedToasts().length).toBe(0);
    /* The form was reset, as before: nothing is left to save. */
    expect(saveButton().disabled).toBe(true);
  });

  it("a reply without settings shows no done message; the form is still reset", async () => {
    serve({ save: { ok: true } });
    renderPage();
    await settingsRead();
    await editAndSave();
    expect(H.toast).not.toHaveBeenCalled();
    expect(saveButton().disabled).toBe(true);
  });

  it("a reply with settings: null shows no done message; the form is still reset", async () => {
    serve({ save: { settings: null } });
    renderPage();
    await settingsRead();
    await editAndSave();
    expect(H.toast).not.toHaveBeenCalled();
    expect(saveButton().disabled).toBe(true);
  });

  /* A reply whose settings field is not an object is not the saved settings: no done message. The reset and the
     fresh read of the settings happen as before. */
  const MALFORMED: Array<[string, unknown]> = [
    ["false", false],
    ["a number", 42],
    ["a string", "ok"],
    ["an empty list", []],
    ["a list that holds an object", [{ displayName: "UX96 renamed" }]],
  ];
  for (const [name, value] of MALFORMED) {
    it(`a reply with settings: ${name} shows no done message; the form is still reset and the settings are read again`, async () => {
      serve({ save: { settings: value } });
      renderPage();
      await settingsRead();
      const readsBefore = urlsRequested.filter((u) => u === "/api/partner/me/workspace-settings").length;
      await editAndSave();
      expect(saveBodies).toEqual([{ displayName: "UX96 renamed" }]);
      expect(H.toast).not.toHaveBeenCalled();
      expect(saveButton().disabled).toBe(true);
      /* One more request is the save itself; the one after it is the read the save asks for. */
      await waitFor(() =>
        expect(urlsRequested.filter((u) => u === "/api/partner/me/workspace-settings").length).toBe(readsBefore + 2),
      );
      expect(H.toast).not.toHaveBeenCalled();
    });
  }

  it("a failed save shows the existing failure message and no done message", async () => {
    serve({ save: "throws" });
    renderPage();
    await settingsRead();
    await editAndSave();
    await waitFor(() => expect(failedToasts().length).toBe(1));
    expect((failedToasts()[0][0] as { variant?: string }).variant).toBe("destructive");
    expect(doneToasts(seed("settings.saved").title as string).length).toBe(0);
    expect(H.toast).toHaveBeenCalledTimes(1);
    /* The edit is kept, so the person can try again. */
    expect(saveButton().disabled).toBe(false);
  });

  for (const subRole of ["associate", "viewer"] as const) {
    it(`${subRole}: the line is directly under the tab bar on the first two tabs, and not on Notifications`, async () => {
      H.role = ROLES[subRole];
      serve({});
      renderPage();
      await settingsRead();
      const tabBar = screen.getByTestId("partner-settings-tab-profile").parentElement as HTMLElement;
      for (const tab of ["profile", "localization"] as const) {
        if (tab !== "profile") await openTab(tab);
        const line = screen.getByTestId("settings-read-only");
        expect(tabBar.nextElementSibling).toBe(line);
        expect(parasOf("settings-read-only")).toEqual([seed("settings.read_only").title, seed("settings.read_only").body]);
      }
      await openTab("notifications");
      expect(screen.queryByTestId("settings-read-only")).toBeNull();
      /* The fields it speaks of are grey for this role. */
      await openTab("profile");
      expect((screen.getByTestId("partner-settings-display-name") as HTMLInputElement).disabled).toBe(true);
    });
  }

  it("a managing partner never sees the line", async () => {
    serve({});
    renderPage();
    await settingsRead();
    for (const tab of TABS) {
      if (tab !== "profile") await openTab(tab);
      expect(screen.queryByTestId("settings-read-only")).toBeNull();
    }
    await openTab("profile");
    expect((screen.getByTestId("partner-settings-display-name") as HTMLInputElement).disabled).toBe(false);
  });
});

describe("3.10 field names a person can answer", () => {
  it("the second tab is drawn \"Country and currency\"; the other two print their keys; the first tab opens first", async () => {
    serve({});
    renderPage();
    await settingsRead();
    const tab = screen.getByTestId("partner-settings-tab-localization");
    expect(tab.textContent).toBe("Country and currency");
    expect(tab.textContent).toBe(seed("settings.tab_localization").body);
    /* The button capitalises what it prints; the span takes the new name out of that, so it is drawn as written. */
    expect(tab.className.split(" ")).toContain("capitalize");
    expect(tab.children.length).toBe(1);
    expect(tab.children[0].tagName).toBe("SPAN");
    expect(tab.children[0].className).toBe("normal-case");
    expect(tab.children[0].textContent).toBe("Country and currency");
    expect(textOf("partner-settings-tab-profile")).toBe("profile");
    expect(textOf("partner-settings-tab-notifications")).toBe("notifications");
    expect(screen.getByTestId("partner-settings-tab-profile").children.length).toBe(0);
    expect(screen.getByTestId("partner-settings-profile")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/localization/i);
  });

  it("the three labels, and the two that stay", async () => {
    serve({});
    renderPage();
    await settingsRead();
    const profile = labelsIn("partner-settings-profile");
    expect(profile).toContain(seed("settings.field.bio").body);
    expect(profile).not.toContain("Bio");
    expect(profile).toContain("Display Name");
    expect(profile).toContain("Legal Company Name");
    /* The address still has its own Country field; the second tab's field has a different name. */
    expect(profile).toContain("Country");
    await openTab("localization");
    expect(labelsIn("partner-settings-localization")).toEqual([
      seed("settings.field.region").body,
      seed("settings.field.payout_currency").body,
    ]);
    expect(labelsIn("partner-settings-localization")).toEqual(["Country for this workspace", "Preferred payout currency"]);
    expect(document.body.textContent).not.toContain("ISO 3166");
    expect(document.body.textContent).not.toContain("ISO 4217");
  });

  it("one help line under the Display Name box and one under the Legal Company Name box", async () => {
    serve({});
    renderPage();
    await settingsRead();
    for (const [box, help, suffix] of [
      ["partner-settings-display-name", "partner-settings-display-name-help", "settings.field.display_name_help"],
      ["partner-settings-legal-name", "partner-settings-legal-name-help", "settings.field.legal_name_help"],
    ] as const) {
      const input = screen.getByTestId(box);
      const line = screen.getByTestId(help);
      expect(line.textContent).toBe(seed(suffix).body);
      expect(input.parentElement).toBe(line.parentElement);
      expect(input.parentElement?.lastElementChild).toBe(line);
      expect(isBefore(input, line)).toBe(true);
    }
  });

  it("the reminder still names the unchanged labels of the fields that are blank", async () => {
    serve({ settings: {} });
    renderPage();
    await settingsRead("");
    /* The reminder lists three fields, as before; of the two labels this release leaves alone it names the one it
       always named, Legal Company Name. Display Name was never in its list. */
    expect(textOf("partner-settings-onboarding-nudge")).toContain("Legal Company Name, Website, Address");
    expect(labelsIn("partner-settings-profile")).toContain("Display Name");
    expect(labelsIn("partner-settings-profile")).toContain("Legal Company Name");
  });
});

describe("the records: what the page requests is what it draws", () => {
  it("the page requests exactly its eight keys, and each is drawn from its record", async () => {
    const drawn = new Set<string>();
    const requested = new Set<string>();

    /* A managing partner: the tab name, the labels, the help lines and the done message. */
    serve({ records: RECORDS });
    renderPage();
    await settingsRead();
    await waitFor(() => expect(textOf("partner-settings-tab-localization")).toBe(rec("settings.tab_localization").body));
    drawn.add("settings.tab_localization");
    if (textOf("partner-settings-display-name-help") === rec("settings.field.display_name_help").body) drawn.add("settings.field.display_name_help");
    if (textOf("partner-settings-legal-name-help") === rec("settings.field.legal_name_help").body) drawn.add("settings.field.legal_name_help");
    if (labelsIn("partner-settings-profile").includes(rec("settings.field.bio").body)) drawn.add("settings.field.bio");
    await editAndSave();
    if (doneToasts(rec("settings.saved").title).some((c) => (c[0] as { description?: string }).description === rec("settings.saved").body)) {
      drawn.add("settings.saved");
    }
    await openTab("localization");
    const labels = labelsIn("partner-settings-localization");
    if (labels[0] === rec("settings.field.region").body) drawn.add("settings.field.region");
    if (labels[1] === rec("settings.field.payout_currency").body) drawn.add("settings.field.payout_currency");
    /* A record's words win over the bundled ones. */
    expect(document.body.textContent).not.toContain(seed("settings.tab_localization").body);
    for (const k of guidanceKeysRequested.filter(isThisWave)) requested.add(k);
    cleanup();

    /* A role that cannot save: the line that says why the fields are grey. */
    guidanceKeysRequested = [];
    H.role = ROLES.associate;
    serve({ records: RECORDS });
    renderPage();
    await settingsRead();
    await waitFor(() =>
      expect(parasOf("settings-read-only")).toEqual([rec("settings.read_only").title, rec("settings.read_only").body]),
    );
    drawn.add("settings.read_only");
    for (const k of guidanceKeysRequested.filter(isThisWave)) requested.add(k);
    expect(Array.from(new Set(guidanceKeysRequested.filter(isThisWave))).sort()).toEqual([...KEYS].sort());

    expect(Array.from(requested).sort()).toEqual([...KEYS].sort());
    expect(Array.from(drawn).sort()).toEqual([...SUFFIXES].sort());
  });

  it("while the identity is pending, no key of this release is requested and the page draws nothing", async () => {
    H.role = PENDING;
    serve({ records: RECORDS });
    renderPage();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(urlsRequested).not.toContain("/api/partner/me/workspace-settings");
    expect(screen.queryByTestId("partner-settings-tab-profile")).toBeNull();
  });

  it("after the identity is refused, no key of this release is requested and the page draws nothing", async () => {
    H.role = REFUSED;
    serve({ records: RECORDS });
    renderPage();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(urlsRequested).not.toContain("/api/partner/me/workspace-settings");
    expect(screen.queryByTestId("partner-settings-tab-profile")).toBeNull();
  });
});
