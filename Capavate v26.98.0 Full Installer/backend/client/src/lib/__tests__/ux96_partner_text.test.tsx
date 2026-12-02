/**
 * Release 26.96.0 · the reader for the partner workspace's own wording, drawn alone.
 *
 * Every request goes through the real `apiRequest`, with `fetch` answering a real `Response`. Nothing is asked of a
 * live server.
 *
 *   • the bundled wording while the records are loading and when the read fails
 *   • an approved record wins over the bundled wording; an absent record leaves the bundled wording of that key only
 *   • every name in braces is filled
 *   • no key is requested before the partner identity is known, or after it is refused; once it is known the
 *     request holds exactly the keys the call listed
 *   • the three mistakes the types refuse (compiled, not run)
 *   • the quiet line block: a title on a line of its own, above a text of one line or of several
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro, PartnerPageLine } from "@/components/partner/PartnerPageNote";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const P = "partner.workspace.";
const seedTitle = (k: string) => PARTNER_WAVE_F_SEED[P + k].title as string;
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[P + k].body;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function record(title: string | null, body: string) {
  return { title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
}
const never = () => new Promise<Response>(() => undefined);

type Answer = () => Response | Promise<Response>;
let guidanceAnswer: Answer;
let identityAnswer: Answer;
let guidanceUrls: string[] = [];

beforeEach(() => {
  guidanceUrls = [];
  guidanceAnswer = () => json(503, { ok: false });
  identityAnswer = never;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(); }
    if (u.includes("/api/partner/me/agreement")) return json(200, { signedCurrent: true, canSign: false, state: "current" });
    if (u.includes("/api/partner/me")) return identityAnswer();
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
/** The keys one guidance request asked for, and its audience. */
function asked(url: string): { keys: string[]; audience: string | null } {
  const q = new URL(url, "http://localhost").searchParams;
  return { keys: (q.get("keys") ?? "").split(",").filter(Boolean), audience: q.get("audience") };
}

/** Three records, read as a page would read them. */
function Three({ enabled }: { enabled: boolean }) {
  const t = usePartnerText(["team.intro", "team.pending_empty", "settings.saved"], enabled);
  return (
    <div>
      <div data-testid="intro-title">{t.title("team.intro")}</div>
      <div data-testid="intro-body">{t.body("team.intro")}</div>
      <div data-testid="empty-body">{t.body("team.pending_empty")}</div>
      <div data-testid="saved-title">{t.title("settings.saved")}</div>
      <div data-testid="saved-body">{t.body("settings.saved")}</div>
    </div>
  );
}
function expectBundledThree() {
  expect(text("intro-title")).toBe(seedTitle("team.intro"));
  expect(text("intro-body")).toBe(seedBody("team.intro"));
  expect(text("empty-body")).toBe(seedBody("team.pending_empty"));
  expect(text("saved-title")).toBe(seedTitle("settings.saved"));
  expect(text("saved-body")).toBe(seedBody("settings.saved"));
}

/* The rows whose seeded wording holds a name in braces, listed as a tuple kept with `as const`. */
const WITH_NAMES = ["team.link_box", "onboarding.recorded_source", "relationships.reconcile_done", "onboarding.tick_label"] as const;
function Named() {
  const t = usePartnerText(WITH_NAMES, true);
  return (
    <div>
      <div data-testid="link-title">{t.title("team.link_box", { email: "pat@example.com" })}</div>
      <div data-testid="link-body">{t.body("team.link_box", { email: "pat@example.com" })}</div>
      <div data-testid="recorded">{t.body("onboarding.recorded_source", { total: 2, steps: "steps" })}</div>
      <div data-testid="reconcile">{t.body("relationships.reconcile_done", { scanned: 0, added: 12 })}</div>
      <div data-testid="tick">{t.body("onboarding.tick_label", { step: "Invite a teammate" })}</div>
      <div data-testid="unfilled">{t.body("onboarding.tick_label")}</div>
    </div>
  );
}

/** The reader behind the page's own test of the partner identity. */
function Gated() {
  const role = useRequirePartnerRole();
  const t = usePartnerText(["dashboard.start_here", "dashboard.start_here_link"], role.ready && !!role.identity);
  return (
    <div>
      <div data-testid="gate">{role.ready ? "known" : role.error ? "refused" : "pending"}</div>
      <div data-testid="start">{t.body("dashboard.start_here")}</div>
      <div data-testid="start-link">{t.body("dashboard.start_here_link")}</div>
    </div>
  );
}

/** The two blocks with seeded rows: a one-line text, a text of three lines, and the same three lines without a title. */
function Blocks() {
  const t = usePartnerText(["common.read_only", "registration.help"], false);
  return (
    <div>
      <PartnerPageLine title={t.title("common.read_only")} body={t.body("common.read_only")} testid="one-line" />
      <PartnerPageLine title={t.title("registration.help")} body={t.body("registration.help")} testid="three-lines" />
      <PartnerPageLine body={t.body("registration.help")} testid="no-title" />
      <PartnerPageIntro title={t.title("registration.help")} body={t.body("registration.help")} testid="intro" />
    </div>
  );
}
const paragraphs = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p"));

/** Compiled by the type check and never drawn: each line under a directive must be an error. */
function TypeChecks(): null {
  const t = usePartnerText(["team.intro", "team.link_box"], true);
  t.title("team.intro");
  t.body("team.link_box", { email: "" });
  // @ts-expect-error a misspelt suffix is not a key of the seed
  usePartnerText(["team.intrro"], true);
  // @ts-expect-error a full key is not a suffix
  usePartnerText(["partner.workspace.team.intro"], true);
  // @ts-expect-error a real suffix that this call did not list
  t.body("team.pending_empty");
  return null;
}

describe("the bundled wording", () => {
  it("is shown while the records are loading", async () => {
    guidanceAnswer = never;
    wrap(<Three enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    expectBundledThree();
  });

  it("is shown when the read fails with a 503", async () => {
    wrap(<Three enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expectBundledThree();
    expect(guidanceUrls.length).toBe(1);
  });

  it("is not empty for any row", () => {
    for (const [key, row] of Object.entries(PARTNER_WAVE_F_SEED)) {
      expect((row.title ?? "").trim().length, `${key}: title`).toBeGreaterThan(0);
      expect(row.body.trim().length, `${key}: body`).toBeGreaterThan(0);
    }
  });
});

describe("an approved record", () => {
  it("wins over the bundled wording", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [`${P}team.intro`]: record("Edited title", "Edited opening line."),
        [`${P}team.pending_empty`]: record("Edited name", "Edited empty line."),
        [`${P}settings.saved`]: record("Edited done", "Edited done sentence."),
      },
      missing: [],
    });
    wrap(<Three enabled />);
    await waitFor(() => expect(text("intro-title")).toBe("Edited title"));
    expect(text("intro-body")).toBe("Edited opening line.");
    expect(text("empty-body")).toBe("Edited empty line.");
    expect(text("saved-title")).toBe("Edited done");
    expect(text("saved-body")).toBe("Edited done sentence.");
    for (const words of ["Edited title", "Edited opening line.", "Edited empty line.", "Edited done", "Edited done sentence."]) {
      expect(Object.values(PARTNER_WAVE_F_SEED).some((row) => row.title === words || row.body === words)).toBe(false);
    }
  });

  it("that is absent leaves the bundled wording of its own key, and the others show their records", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [`${P}team.intro`]: record("Edited title", "Edited opening line."),
        [`${P}settings.saved`]: record("Edited done", "Edited done sentence."),
      },
      missing: [`${P}team.pending_empty`],
    });
    wrap(<Three enabled />);
    await waitFor(() => expect(text("intro-title")).toBe("Edited title"));
    expect(text("intro-body")).toBe("Edited opening line.");
    expect(text("empty-body")).toBe(seedBody("team.pending_empty"));
    expect(text("saved-title")).toBe("Edited done");
    expect(text("saved-body")).toBe("Edited done sentence.");
  });
});

describe("names in braces", () => {
  it("are six, in the four rows this file draws", () => {
    const found = new Map<string, Set<string>>();
    for (const [key, row] of Object.entries(PARTNER_WAVE_F_SEED)) {
      for (const m of `${row.title ?? ""}\n${row.body}`.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)) {
        found.set(key, (found.get(key) ?? new Set<string>()).add(m[1]));
      }
    }
    expect([...found.keys()].sort()).toEqual(WITH_NAMES.map((s) => P + s).sort());
    expect([...new Set([...found.values()].flatMap((s) => [...s]))].sort()).toEqual(["added", "email", "scanned", "step", "steps", "total"]);
  });

  it("are all filled in the bundled wording", async () => {
    wrap(<Named />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{([a-z]+)\}/g, (_, n: string) => String(vars[n]));
    expect(text("link-title")).toBe(fill(seedTitle("team.link_box"), { email: "pat@example.com" }));
    expect(text("link-title")).toContain("pat@example.com");
    expect(text("link-body")).toBe(seedBody("team.link_box"));
    /* Release 26.98.0 revises this line; the reader shows the newest bundled words, which are its own. */
    expect(text("recorded")).toBe(fill(PARTNER_WAVE_H_SEED[P + "onboarding.recorded_source"].body, { total: 2, steps: "steps" }));
    expect(text("recorded")).toContain("2 steps");
    expect(text("reconcile")).toBe(fill(seedBody("relationships.reconcile_done"), { scanned: 0, added: 12 }));
    expect(text("reconcile")).toContain("0");
    expect(text("reconcile")).toContain("12");
    expect(text("tick")).toBe(fill(seedBody("onboarding.tick_label"), { step: "Invite a teammate" }));
    for (const id of ["link-title", "link-body", "recorded", "reconcile", "tick"]) expect(text(id)).not.toMatch(/[{}]/);
    /* a name with no value passed stays as typed, as for every guidance record */
    expect(text("unfilled")).toBe(seedBody("onboarding.tick_label"));
  });

  it("are filled in an approved record too", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: { [`${P}relationships.reconcile_done`]: record("Edited", "Checked {scanned}, added {added}.") },
      missing: [],
    });
    wrap(<Named />);
    await waitFor(() => expect(text("reconcile")).toBe("Checked 0, added 12."));
  });
});

describe("the partner identity", () => {
  it("while it is pending, no guidance request is made and the bundled wording is shown", async () => {
    wrap(<Gated />);
    await new Promise((r) => setTimeout(r, 50));
    expect(text("gate")).toBe("pending");
    expect(guidanceUrls).toEqual([]);
    expect(text("start")).toBe(seedBody("dashboard.start_here"));
    expect(text("start-link")).toBe(seedBody("dashboard.start_here_link"));
  });

  it("after it is refused, no guidance request is made", async () => {
    identityAnswer = () => json(403, { error: "not a partner" });
    wrap(<Gated />);
    await waitFor(() => expect(text("gate")).toBe("refused"));
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceUrls).toEqual([]);
    expect(text("start")).toBe(seedBody("dashboard.start_here"));
  });

  it("once it is known, one request holds exactly the keys the call listed, for the partner audience", async () => {
    identityAnswer = () => json(200, {
      partnerId: "p1", tier: "builder", subRole: "viewer",
      identity: { userId: "u1", email: "pat@example.com", name: "Pat" },
    });
    guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
    wrap(<Gated />);
    await waitFor(() => expect(text("gate")).toBe("known"));
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0])).toEqual({
      keys: [`${P}dashboard.start_here`, `${P}dashboard.start_here_link`],
      audience: "partner",
    });
  });

  it("with the flag false, the reader alone asks for nothing", async () => {
    wrap(<Three enabled={false} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceUrls).toEqual([]);
    expectBundledThree();
  });
});

describe("the quiet line block", () => {
  it("draws the title on a line of its own above a one-line text", () => {
    wrap(<Blocks />);
    const ps = paragraphs("one-line");
    expect(ps.map((p) => p.textContent)).toEqual([seedTitle("common.read_only"), seedBody("common.read_only")]);
    expect(ps[0].className).toBe("font-medium");
    expect(ps[1].className).toBe("");
    expect(screen.getByTestId("one-line").children.length).toBe(2);
    expect(screen.getByTestId("one-line").querySelector("span")).toBeNull();
  });

  it("draws the title on a line of its own above a text of several lines", () => {
    wrap(<Blocks />);
    const bodyLines = seedBody("registration.help").split("\n");
    expect(bodyLines.length).toBe(3);
    const ps = paragraphs("three-lines");
    expect(ps.map((p) => p.textContent)).toEqual([seedTitle("registration.help"), ...bodyLines]);
    expect(ps[0].className).toBe("font-medium");
    expect(ps.slice(1).every((p) => p.className === "")).toBe(true);
    expect(screen.getByTestId("three-lines").children.length).toBe(4);
    expect(screen.getByTestId("three-lines").querySelector("span")).toBeNull();
    // Size and colour are set on the block, not on the title.
    expect(screen.getByTestId("three-lines").className).toBe(screen.getByTestId("one-line").className);
    expect(screen.getByTestId("three-lines").className).toBe("mb-3 text-xs text-[var(--cv-color-text-muted)]");
  });

  it("draws a text without a title one line per paragraph and nothing in medium weight", () => {
    wrap(<Blocks />);
    const ps = paragraphs("no-title");
    expect(ps.map((p) => p.textContent)).toEqual(seedBody("registration.help").split("\n"));
    expect(screen.getByTestId("no-title").querySelector(".font-medium")).toBeNull();
  });

  it("leaves the opening block as it was: a title in medium weight, then one paragraph per line", () => {
    wrap(<Blocks />);
    const intro = screen.getByTestId("intro");
    expect(intro.children.length).toBe(2);
    expect(intro.children[0].textContent).toBe(seedTitle("registration.help"));
    expect(intro.children[0].className).toBe("text-sm font-medium");
    expect(paragraphs("intro").map((p) => p.textContent)).toEqual(seedBody("registration.help").split("\n"));
  });
});

describe("the types", () => {
  it("are checked by the type check, in a component that is never drawn", () => {
    expect(typeof TypeChecks).toBe("function");
  });
});
