/**
 * Release 26.96.0 · the partner Onboarding checklist in plain words, and a name for each tick button (build
 * document 3.4 and 3.11).
 *
 * The real page is rendered. The seam is `window.fetch`, which this page uses for its own reads and writes and
 * which the guidance reader reaches through `apiRequest`. Expected words are read from the bundled seed of the
 * records, not typed here, except where the build document names a phrase the page must or must not hold.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import OnboardingChecklistPage from "../OnboardingChecklistPage";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { FAILURE_COPY } from "@/lib/failureMessage";

const H = vi.hoisted(() => ({ role: {} as Record<string, unknown> }));

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div>{title}</div>,
  TierBadge: () => <span />,
  SubRoleBadge: () => <span />,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => ({
  ...(await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  )),
  useRequirePartnerRole: () => H.role,
}));

/* ── The records this page reads in this release ───────────────────────────── */

const P = "partner.workspace.";
const SUFFIXES = [
  "onboarding.intro",
  "onboarding.progress_saved",
  "onboarding.recorded_source",
  "onboarding.step.team_invites",
  "onboarding.step.team_invites.link",
  "onboarding.step.first_pipeline_deal",
  "onboarding.step.first_client_org",
  "onboarding.step.first_client_org.link",
  "onboarding.tick_label",
] as const;
const KEYS = SUFFIXES.map((s) => `${P}${s}`);
const seed = (suffix: (typeof SUFFIXES)[number]) => PARTNER_WAVE_F_SEED[`${P}${suffix}`];
const isThisWave = (key: string) => Object.prototype.hasOwnProperty.call(PARTNER_WAVE_F_SEED, key);

/** A record for every key, in words that differ from the bundled ones. The two that carry a value keep its place. */
const RECORDS: Record<string, { title: string; body: string }> = Object.fromEntries(
  KEYS.map((k) => [k, { title: `Record title of ${k}`, body: `Record body of ${k}` }]),
);
RECORDS[`${P}onboarding.recorded_source`].body = "Record body of the recorded line, {total} {steps}.";
RECORDS[`${P}onboarding.tick_label`].body = "Record name of the tick: {step}";

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const ALL_KEYS = [
  "kyc_org_doc",
  "kyc_signatory_doc",
  "signed_partner_agreement",
  "billing_contact",
  "team_invites",
  "first_pipeline_deal",
  "first_client_org",
  "sso_configured",
  "data_retention_acked",
  "go_live_review",
];
const RECORDED = ["signed_partner_agreement", "billing_contact"];
const TICKED_BY_A_PERSON = ALL_KEYS.filter((k) => !RECORDED.includes(k));
const LINKS: Record<string, string> = {
  billing_contact: "/collective/partner/settings",
  team_invites: "/collective/partner/team",
  first_pipeline_deal: "/collective/partner/pipeline",
  first_client_org: "/collective/partner/clients",
};
/** The first sentence the route writes when it refuses a save with 409 (`server/consortiumApplyStore.ts:2885`).
 *  The page does not print it: the refusal reaches the page with its code appended, and the page then prints its
 *  own stated sentence for a write that was not explained (`client/src/lib/failureMessage.ts`). That is how the
 *  page behaves before this release, and it is asserted here as it is. */
const REFUSAL_MESSAGE = "This checklist could not be saved, so your tick has not been kept.";

function roleOf(subRole: string) {
  return {
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "p_ux96",
      tier: "nexus",
      subRole,
      identity: { userId: `u_ux96_${subRole}`, email: "ux96@example.com", name: "UX96 Partners" },
    },
  };
}
/* One object per role, so the page's load effect sees a reference that holds still. */
const ROLES = {
  managing_partner: roleOf("managing_partner"),
  bd: roleOf("bd"),
  viewer: roleOf("viewer"),
};
const PENDING = { ready: false, error: null, unavailable: false, retry: () => undefined, identity: null };
const REFUSED = { ready: true, error: "PARTNER_NOT_FOUND", unavailable: false, retry: () => undefined, identity: null };

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    statusText: String(status),
    headers: { get: (k: string) => (k.toLowerCase() === "content-type" ? "application/json" : null) },
    json: async () => body,
    text: async () => JSON.stringify(body),
    clone() {
      return this;
    },
  } as unknown as Response;
}

let serverState: Record<string, boolean> = {};
let patchOutcome: "ok" | "conflict" | "throws" = "ok";
let agreementSigned = false;
let settingsRead: "ok" | "fails" = "ok";
let records: Record<string, { title: string; body: string }> | null = null;
let guidanceKeysRequested: string[] = [];
let urlsRequested: string[] = [];
const patchCalls: unknown[] = [];
const realFetch = globalThis.fetch;

beforeEach(() => {
  serverState = Object.fromEntries(ALL_KEYS.map((k) => [k, false]));
  patchOutcome = "ok";
  agreementSigned = false;
  settingsRead = "ok";
  records = null;
  guidanceKeysRequested = [];
  urlsRequested = [];
  patchCalls.length = 0;
  H.role = ROLES.managing_partner;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = String(init?.method ?? "GET").toUpperCase();
    urlsRequested.push(url);
    if (url.includes("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      guidanceKeysRequested.push(...keys);
      const found: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = records?.[k];
        if (g) found[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records: found, missing });
    }
    if (url.includes("/api/partner/onboarding/state")) {
      if (method === "GET") return jsonResponse({ state: { ...serverState }, savedAt: "2026-09-01T10:00:00.000Z" });
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, boolean>;
      patchCalls.push(body);
      if (patchOutcome === "throws") throw new TypeError("Failed to fetch");
      if (patchOutcome === "conflict") {
        return jsonResponse({ error: "ONBOARDING_STATE_NOT_STORABLE", message: REFUSAL_MESSAGE }, false, 409);
      }
      serverState = { ...serverState, ...body };
      return jsonResponse({ ok: true, state: { ...serverState } });
    }
    if (url.includes("/api/partner/me/agreement")) {
      return jsonResponse({ signed: agreementSigned, signedCurrent: agreementSigned });
    }
    if (url.includes("/api/partner/me/workspace-settings")) {
      if (settingsRead === "fails") return jsonResponse({ error: "INTERNAL", message: "" }, false, 500);
      return jsonResponse({ settings: { contactEmail: "ops@example.com", addressLine1: "1 Main St" } });
    }
    return jsonResponse({});
  }) as typeof globalThis.fetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
});

function mount(): HTMLElement {
  const root = document.createElement("div");
  root.setAttribute("data-product", "partner");
  document.body.appendChild(root);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <RoleProvider>
      <QueryClientProvider client={qc}>
        <OnboardingChecklistPage />
      </QueryClientProvider>
    </RoleProvider>,
    { container: root },
  );
  return root;
}

/** The page has finished its reads when the Reload control is enabled (as `wf_3a_checklist_guidance` settles). */
async function mountReady(): Promise<HTMLElement> {
  const root = mount();
  await waitFor(() => {
    const reload = root.querySelector('[data-testid="button-reload"]') as HTMLButtonElement | null;
    expect(reload, "the checklist never rendered its Reload control").not.toBeNull();
    expect(reload!.hasAttribute("disabled"), "the checklist is still loading").toBe(false);
  });
  return root;
}

const q = (root: HTMLElement, testid: string) => root.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
const textOf = (root: HTMLElement, testid: string) => q(root, testid)?.textContent ?? "";
/** The name and the description a row prints: the first two lines of the row's text column. */
const rowName = (root: HTMLElement, key: string) => q(root, `item-${key}`)!.querySelector(".flex-1")!.children[0].textContent ?? "";
const rowDescription = (root: HTMLElement, key: string) =>
  q(root, `item-${key}`)!.querySelector(".flex-1")!.children[1].textContent ?? "";
const pressed = (root: HTMLElement, key: string) => q(root, `toggle-${key}`)!.getAttribute("aria-pressed");

describe("3.4 the checklist in plain words", () => {
  it("no step description holds a page address, \"magic-link\" or \"New deal\"", async () => {
    const root = await mountReady();
    for (const k of ALL_KEYS) {
      const d = rowDescription(root, k);
      expect(d.length, `step ${k} prints no description`).toBeGreaterThan(0);
      expect(d, k).not.toContain("/collective/");
      expect(d, k).not.toContain("magic-link");
      expect(d, k).not.toContain("New deal");
    }
    expect(root.textContent).not.toContain("approved → live");
    expect(root.textContent).toContain(seed("onboarding.intro").body);
  });

  it("the three reworded steps print their records, and the Pipeline description is row 10 word for word", async () => {
    const root = await mountReady();
    expect(rowDescription(root, "team_invites")).toBe(seed("onboarding.step.team_invites").body);
    expect(rowDescription(root, "first_pipeline_deal")).toBe(seed("onboarding.step.first_pipeline_deal").body);
    expect(rowDescription(root, "first_pipeline_deal")).toBe(
      "If you see Add company on the Pipeline page, enter the company's name and select Add company to start a card. If you see Publish to Collective on a card, start from that button.",
    );
    expect(rowDescription(root, "first_pipeline_deal")).toContain("If you see Publish to Collective on a card");
    expect(rowDescription(root, "first_pipeline_deal")).not.toContain("submit");
    expect(rowName(root, "first_client_org")).toBe(seed("onboarding.step.first_client_org").title);
    expect(rowDescription(root, "first_client_org")).toBe(seed("onboarding.step.first_client_org").body);
    expect(root.textContent).not.toContain("Add your first client org");
    /* The other names are the ones the page had. */
    expect(rowName(root, "team_invites")).toBe("Invite at least one partner-team member");
    expect(rowName(root, "first_pipeline_deal")).toBe("Log your first pipeline deal");
  });

  it("the recorded line starts as before, names its two sources, and keeps its tail", async () => {
    agreementSigned = true;
    const root = await mountReady();
    const line = textOf(root, "text-progress-provenance-recorded");
    expect(line.startsWith("Recorded by Capavate — 2 steps:")).toBe(true);
    expect(line).toContain("your firm's signed agreement");
    expect(line).toContain("the contact email and address in Settings");
    expect(line).toContain("They have no checkbox here.");
    expect(line).not.toContain("durable signature");
    expect(line.endsWith(" 2 of 2 on record.")).toBe(true);
    expect(line).toBe(
      `${PARTNER_WAVE_H_SEED[`${P}onboarding.recorded_source`].body.replace("{total}", "2").replace("{steps}", "steps")} 2 of 2 on record.`,
    );
    /* The three honesty lines beside it are as they were. */
    expect(textOf(root, "text-progress-provenance-lead")).toContain("not steps Capavate has checked");
    expect(textOf(root, "text-progress-provenance-self")).toContain("Capavate does not check them.");
    expect(textOf(root, "text-progress-provenance-unsupported")).toContain("Capavate cannot do at all");
  });

  /* Release 26.98.0: the first sentence no longer ends "when Capavate confirms a save". Those words describe how the
     record is kept, which the wording rule of 29 November 2026 forbids in a line a customer reads. */
  it("the saved-progress note begins with the seven words, and its first sentence is \"Your progress is saved against your organisation\"", async () => {
    const root = await mountReady();
    const note = PARTNER_WAVE_H_SEED[`${P}onboarding.progress_saved`].body;
    expect(root.textContent).toContain(note);
    expect(note.startsWith("Your progress is saved against your organisation")).toBe(true);
    expect(note.split(". ")[0]).toBe("Your progress is saved against your organisation");
    expect(root.textContent).not.toContain("Checkboxes are optimistic");
  });

  it("a tick whose save fails is put back, and a message is shown", async () => {
    patchOutcome = "throws";
    const root = await mountReady();
    expect(pressed(root, "team_invites")).toBe("false");
    const badge = textOf(root, "badge-progress");
    fireEvent.click(q(root, "toggle-team_invites")!);
    await waitFor(() => expect(q(root, "error-banner")).not.toBeNull());
    expect(patchCalls.length).toBe(1);
    expect(pressed(root, "team_invites")).toBe("false");
    expect(textOf(root, "badge-progress")).toBe(badge);
    expect(textOf(root, "error-banner")).toBe(FAILURE_COPY.unreachableWrite);
  });

  it("a save the server refuses with 409 puts the tick back and shows a message", async () => {
    patchOutcome = "conflict";
    const root = await mountReady();
    const badge = textOf(root, "badge-progress");
    fireEvent.click(q(root, "toggle-team_invites")!);
    await waitFor(() => expect(q(root, "error-banner")).not.toBeNull());
    expect(patchCalls.length).toBe(1);
    expect(textOf(root, "error-banner")).toBe(FAILURE_COPY.unstatedWrite);
    expect(pressed(root, "team_invites")).toBe("false");
    expect(textOf(root, "badge-progress")).toBe(badge);
  });

  it("with the agreement read answering and the Settings read failing, the recorded line, its tail and the step's own line are as today", async () => {
    agreementSigned = true;
    settingsRead = "fails";
    const root = await mountReady();
    const line = textOf(root, "text-progress-provenance-recorded");
    expect(line.startsWith("Recorded by Capavate — 2 steps:")).toBe(true);
    expect(line.endsWith(" 1 of 2 on record.")).toBe(true);
    expect(line).not.toContain("Not established");
    expect(textOf(root, "contact-step-unreadable")).toBe(
      "Your Settings contact details could not be read, so this step is not shown as done.",
    );
    expect(q(root, "error-banner")).toBeNull();
  });

  for (const subRole of ["viewer", "bd", "managing_partner"] as const) {
    it(`${subRole}: the same ten steps, the same four links, and the same words`, async () => {
      H.role = ROLES[subRole];
      const root = await mountReady();
      const items = Array.from(root.querySelectorAll('[data-testid^="item-"]')).map((el) => el.getAttribute("data-testid"));
      expect(items).toEqual(ALL_KEYS.map((k) => `item-${k}`));
      const links = Array.from(root.querySelectorAll('[data-testid^="link-"]'))
        .map((el) => el.getAttribute("data-testid") as string)
        .filter((id) => Object.keys(LINKS).includes(id.slice("link-".length)));
      expect(links).toEqual(Object.keys(LINKS).map((k) => `link-${k}`));
      for (const [k, href] of Object.entries(LINKS)) {
        const a = q(root, `link-${k}`)!;
        expect(a.getAttribute("href")).toBe(href);
        expect((a.textContent ?? "").startsWith("Open ")).toBe(true);
        expect(a.textContent).not.toContain("/collective/");
      }
      expect(textOf(root, "link-team_invites")).toBe(seed("onboarding.step.team_invites.link").body);
      expect(textOf(root, "link-first_client_org")).toBe(seed("onboarding.step.first_client_org.link").body);
      /* The two links that are not records of this release stay as they are. */
      expect(textOf(root, "link-first_pipeline_deal")).toBe("Open Pipeline to log your first deal →");
      expect(textOf(root, "link-billing_contact")).toBe("Open Settings to add your contact email and address →");
      expect(rowDescription(root, "first_pipeline_deal")).toBe(seed("onboarding.step.first_pipeline_deal").body);
      expect(rowDescription(root, "first_pipeline_deal")).toContain("If you see Publish to Collective on a card");
      expect(rowDescription(root, "first_pipeline_deal")).not.toContain("submit");
    });
  }
});

describe("3.11 the tick buttons have a name", () => {
  it("every tick button's name ends with the step name printed on its row; the two recorded steps have no button", async () => {
    const root = await mountReady();
    const toggles = Array.from(root.querySelectorAll('[data-testid^="toggle-"]')).map((el) => el.getAttribute("data-testid"));
    expect(toggles).toEqual(TICKED_BY_A_PERSON.map((k) => `toggle-${k}`));
    for (const k of TICKED_BY_A_PERSON) {
      const name = rowName(root, k);
      expect(name.length).toBeGreaterThan(0);
      const label = q(root, `toggle-${k}`)!.getAttribute("aria-label") ?? "";
      expect(label.endsWith(name), `${k}: "${label}" does not end with "${name}"`).toBe(true);
      expect(label).toBe(seed("onboarding.tick_label").body.replace("{step}", name));
    }
    /* The renamed step carries its new name. */
    expect(q(root, "toggle-first_client_org")!.getAttribute("aria-label")).toBe(
      `Completion: ${seed("onboarding.step.first_client_org").title}`,
    );
    for (const k of RECORDED) {
      expect(q(root, `toggle-${k}`)).toBeNull();
      expect(q(root, `item-${k}`)!.querySelector("button")).toBeNull();
      expect(q(root, `status-${k}`)!.getAttribute("aria-hidden")).toBe("true");
      expect(q(root, `status-${k}`)!.hasAttribute("aria-label")).toBe(false);
    }
    /* The name is read out, not printed. */
    expect(root.textContent).not.toContain("Completion:");
  });

  it("pressing a tick changes aria-pressed and leaves the name as it was, both ways", async () => {
    const root = await mountReady();
    const label = q(root, "toggle-team_invites")!.getAttribute("aria-label");
    expect(pressed(root, "team_invites")).toBe("false");
    fireEvent.click(q(root, "toggle-team_invites")!);
    await waitFor(() => expect(patchCalls.length).toBe(1));
    await waitFor(() => expect(q(root, "toggle-team_invites")!.hasAttribute("disabled")).toBe(false));
    expect(pressed(root, "team_invites")).toBe("true");
    expect(q(root, "toggle-team_invites")!.getAttribute("aria-label")).toBe(label);
    expect(q(root, "toggle-team_invites")!.getAttribute("type")).toBe("button");
    fireEvent.click(q(root, "toggle-team_invites")!);
    await waitFor(() => expect(patchCalls.length).toBe(2));
    await waitFor(() => expect(q(root, "toggle-team_invites")!.hasAttribute("disabled")).toBe(false));
    expect(pressed(root, "team_invites")).toBe("false");
    expect(q(root, "toggle-team_invites")!.getAttribute("aria-label")).toBe(label);
  });
});

describe("the records: what the page requests is what it draws", () => {
  it("the page requests exactly its nine keys, and each is drawn from its record", async () => {
    records = RECORDS;
    agreementSigned = true;
    const root = await mountReady();
    await waitFor(() => expect(root.textContent).toContain(RECORDS[`${P}onboarding.intro`].body));
    expect(Array.from(new Set(guidanceKeysRequested)).sort()).toEqual([...KEYS].sort());

    const drawn: string[] = [];
    const rec = (s: (typeof SUFFIXES)[number]) => RECORDS[`${P}${s}`];
    if ((root.textContent ?? "").includes(rec("onboarding.intro").body)) drawn.push("onboarding.intro");
    if ((root.textContent ?? "").includes(rec("onboarding.progress_saved").body)) drawn.push("onboarding.progress_saved");
    if (textOf(root, "text-progress-provenance-recorded") === "Record body of the recorded line, 2 steps. 2 of 2 on record.") {
      drawn.push("onboarding.recorded_source");
    }
    if (rowDescription(root, "team_invites") === rec("onboarding.step.team_invites").body) drawn.push("onboarding.step.team_invites");
    if (textOf(root, "link-team_invites") === rec("onboarding.step.team_invites.link").body) drawn.push("onboarding.step.team_invites.link");
    if (rowDescription(root, "first_pipeline_deal") === rec("onboarding.step.first_pipeline_deal").body) {
      drawn.push("onboarding.step.first_pipeline_deal");
    }
    if (
      rowName(root, "first_client_org") === rec("onboarding.step.first_client_org").title &&
      rowDescription(root, "first_client_org") === rec("onboarding.step.first_client_org").body
    ) {
      drawn.push("onboarding.step.first_client_org");
    }
    if (textOf(root, "link-first_client_org") === rec("onboarding.step.first_client_org.link").body) {
      drawn.push("onboarding.step.first_client_org.link");
    }
    if (
      q(root, "toggle-first_client_org")!.getAttribute("aria-label") ===
      `Record name of the tick: ${rec("onboarding.step.first_client_org").title}`
    ) {
      drawn.push("onboarding.tick_label");
    }
    expect(drawn.sort()).toEqual([...SUFFIXES].sort());
    /* A record's words win over the bundled ones. */
    expect(root.textContent).not.toContain(seed("onboarding.intro").body);
    expect(root.textContent).not.toContain(seed("onboarding.step.team_invites").body);
  });

  it("with no record answered, the bundled words are drawn", async () => {
    const root = await mountReady();
    expect(Array.from(new Set(guidanceKeysRequested.filter(isThisWave))).sort()).toEqual([...KEYS].sort());
    expect(root.textContent).toContain(seed("onboarding.intro").body);
  });

  it("while the identity is pending, no key of this release is requested and the page draws nothing", async () => {
    H.role = PENDING;
    records = RECORDS;
    const root = mount();
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(urlsRequested.some((u) => u.includes("/api/guidance"))).toBe(false);
    expect(q(root, "badge-progress")).toBeNull();
  });

  it("after the identity is refused, no key of this release is requested and the page draws nothing", async () => {
    H.role = REFUSED;
    records = RECORDS;
    const root = mount();
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(urlsRequested.some((u) => u.includes("/api/guidance"))).toBe(false);
    expect(q(root, "badge-progress")).toBeNull();
  });
});
