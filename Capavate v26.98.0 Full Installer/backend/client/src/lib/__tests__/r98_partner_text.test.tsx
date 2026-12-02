/**
 * Release 26.98.0 · the reader for the partner workspace's own wording, widened to the lines this release adds.
 *
 * The reader now knows the keys of three generated seed modules: those of releases 26.96.0 and 26.97.0 and the one
 * of this release, which is merged last. Where two modules hold a key, the words of the later release are the
 * bundled ones. Every request goes through the real `apiRequest`, with `fetch` answering a real `Response`. Nothing
 * is asked of a live server.
 *
 *   • a key of this release is accepted, beside a key of each earlier release, in one request for the partner audience
 *   • the bundled wording of this release while the records are loading and when the read fails with a 503
 *   • an approved record wins over the bundled wording; an absent record leaves the bundled wording of that key only
 *   • nothing is requested while `enabled` is false
 *   • for every key of this release's module, the bundled wording is this release's words; where an earlier module
 *     holds the key too, the earlier words are not shown. This case follows the module and needs no change when a
 *     later commit of the release adds a new version of a line.
 *   • a line stored without a title is drawn as its body, from the bundled wording and from an approved record
 *   • a name in braces of a line of this release is filled, a name with an underscore included
 *   • the mistakes the types refuse (compiled, not run)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { usePartnerText, type PartnerTextSuffix } from "@/lib/partnerWorkspaceText";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_KEYS, PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const P = "partner.workspace.";
type Seed = Readonly<Record<string, { readonly title: string | null; readonly body: string }>>;
const F: Seed = PARTNER_WAVE_F_SEED;
const G: Seed = PARTNER_WAVE_G_SEED;
const H: Seed = PARTNER_WAVE_H_SEED;
const newTitle = (k: string) => H[P + k].title as string;
const newBody = (k: string) => H[P + k].body;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function record(title: string | null, body: string, version = 1) {
  return { title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version };
}
const never = () => new Promise<Response>(() => undefined);

type Answer = () => Response | Promise<Response>;
let guidanceAnswer: Answer;
let guidanceUrls: string[] = [];

beforeEach(() => {
  guidanceUrls = [];
  guidanceAnswer = () => json(503, { ok: false });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(); }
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

/** Two lines of this release, one of release 26.97.0 and one of release 26.96.0, read as a page would read them. */
function Lines({ enabled }: { enabled: boolean }) {
  const t = usePartnerText(["crm.intro", "messages.no_engagement", "firm_tools.intro", "team.intro"], enabled);
  return (
    <div>
      <div data-testid="crm-title">{t.title("crm.intro")}</div>
      <div data-testid="crm-body">{t.body("crm.intro")}</div>
      <div data-testid="messages-title">{t.title("messages.no_engagement")}</div>
      <div data-testid="messages-body">{t.body("messages.no_engagement")}</div>
      <div data-testid="tools-title">{t.title("firm_tools.intro")}</div>
      <div data-testid="tools-body">{t.body("firm_tools.intro")}</div>
      <div data-testid="team-title">{t.title("team.intro")}</div>
      <div data-testid="team-body">{t.body("team.intro")}</div>
    </div>
  );
}
function expectBundledLines() {
  expect(text("crm-title")).toBe(newTitle("crm.intro"));
  expect(text("crm-body")).toBe(newBody("crm.intro"));
  expect(text("messages-title")).toBe(newTitle("messages.no_engagement"));
  expect(text("messages-body")).toBe(newBody("messages.no_engagement"));
  expect(text("tools-title")).toBe(G[`${P}firm_tools.intro`].title);
  expect(text("tools-body")).toBe(G[`${P}firm_tools.intro`].body);
  expect(text("team-title")).toBe(F[`${P}team.intro`].title);
  expect(text("team-body")).toBe(F[`${P}team.intro`].body);
}

/** Every line of this release's module, read in one call, as the title and as the body. */
const ALL_SUFFIXES = PARTNER_WAVE_H_KEYS.map((k) => k.slice(P.length)) as PartnerTextSuffix[];
function Every({ enabled }: { enabled: boolean }) {
  const t = usePartnerText(ALL_SUFFIXES, enabled);
  return (
    <div>
      {ALL_SUFFIXES.map((s) => (
        <div key={s}>
          <div data-testid={`title:${s}`}>{t.title(s)}</div>
          <div data-testid={`body:${s}`}>{t.body(s)}</div>
        </div>
      ))}
    </div>
  );
}
function expectEveryBundledLine() {
  expect(ALL_SUFFIXES.length).toBeGreaterThan(0);
  for (const s of ALL_SUFFIXES) {
    const row = H[P + s];
    expect(text(`body:${s}`), s).toBe(row.body);
    /* a line without a title is drawn as its body */
    expect(text(`title:${s}`), s).toBe(row.title ?? row.body);
    /* where an earlier module holds the key with other words, those words are not the ones shown */
    for (const earlier of [F, G]) {
      const old = earlier[P + s];
      if (old && old.body !== row.body) expect(text(`body:${s}`), s).not.toBe(old.body);
    }
  }
}

/** A line of this release that is stored without a title. */
const UNTITLED = "vehicle.reports.download";
function Untitled({ enabled }: { enabled: boolean }) {
  const t = usePartnerText(["vehicle.reports.download"], enabled);
  return (
    <div>
      <div data-testid="untitled-title">{t.title("vehicle.reports.download")}</div>
      <div data-testid="untitled-body">{t.body("vehicle.reports.download")}</div>
    </div>
  );
}

/** Lines of this release whose seeded wording holds names in braces. */
function Named() {
  const t = usePartnerText(["messages.works_with", "vehicle.reports.fees_fiscal_period", "add_company.recipient_warning"], true);
  return (
    <div>
      <div data-testid="works-with">{t.body("messages.works_with", { companies: "Alder Works and Birch Labs" })}</div>
      <div data-testid="period">{t.title("vehicle.reports.fees_fiscal_period", { start: "2025-07-01", end: "2026-06-30", year: 2026 })}</div>
      <div data-testid="warning">{t.body("add_company.recipient_warning", {
        reviewedEmail: "reviewed@example.test", reviewedName: "Reviewed Name", recordedEmail: "recorded@example.test", recordedName: "Recorded Name",
      })}</div>
      <div data-testid="unfilled">{t.body("messages.works_with")}</div>
    </div>
  );
}

/** Compiled by the type check and never drawn: each line under a directive must be an error. */
function TypeChecks(): null {
  const t = usePartnerText(["crm.intro", "messages.works_with", "firm_tools.intro", "team.intro"], true);
  t.title("crm.intro");
  t.body("messages.works_with", { companies: "" });
  t.body("firm_tools.intro");
  t.body("team.intro");
  // @ts-expect-error a misspelt suffix is a key of no seed
  usePartnerText(["crm.intrro"], true);
  // @ts-expect-error a full key is not a suffix
  usePartnerText(["partner.workspace.crm.intro"], true);
  // @ts-expect-error a real suffix of this release that this call did not list
  t.body("messages.no_engagement");
  return null;
}

describe("a key of release 26.98.0", () => {
  it("is a key of the new seed module only, and the reader accepts it beside a key of each earlier release", async () => {
    for (const k of ["crm.intro", "messages.no_engagement"]) {
      expect(H[P + k], k).toBeTruthy();
      expect(G[P + k], k).toBeUndefined();
      expect(F[P + k], k).toBeUndefined();
      expect([...PARTNER_WAVE_H_KEYS]).toContain(P + k);
    }
    expect(G[`${P}firm_tools.intro`]).toBeTruthy();
    expect(F[`${P}team.intro`]).toBeTruthy();
    guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
    wrap(<Lines enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0])).toEqual({
      // one request, its keys in sorted order
      keys: [`${P}crm.intro`, `${P}firm_tools.intro`, `${P}messages.no_engagement`, `${P}team.intro`],
      audience: "partner",
    });
    expectBundledLines();
  });

  it("has a bundled body that is not empty and a bundled title that is either words or absent, for every row", () => {
    expect(Object.keys(H).length).toBeGreaterThan(0);
    for (const [key, row] of Object.entries(H)) {
      expect(key.startsWith(P), key).toBe(true);
      expect(row.body.trim().length, `${key}: body`).toBeGreaterThan(0);
      if (row.title !== null) expect(row.title.trim().length, `${key}: title`).toBeGreaterThan(0);
    }
    expect([...PARTNER_WAVE_H_KEYS]).toEqual(Object.keys(H));
  });
});

describe("the bundled wording", () => {
  it("is shown while the records are loading", async () => {
    guidanceAnswer = never;
    wrap(<Lines enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    expectBundledLines();
  });

  it("is shown when the read fails with a 503", async () => {
    wrap(<Lines enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expectBundledLines();
    expect(guidanceUrls.length).toBe(1);
  });
});

describe("an approved record", () => {
  it("wins over the bundled wording", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [`${P}crm.intro`]: record("Edited title", "Edited opening line."),
        [`${P}messages.no_engagement`]: record("Edited name", "Edited messages line."),
        [`${P}firm_tools.intro`]: record("Edited tools", "Edited tools line."),
        [`${P}team.intro`]: record("Edited team", "Edited team line."),
      },
      missing: [],
    });
    wrap(<Lines enabled />);
    await waitFor(() => expect(text("crm-title")).toBe("Edited title"));
    expect(text("crm-body")).toBe("Edited opening line.");
    expect(text("messages-title")).toBe("Edited name");
    expect(text("messages-body")).toBe("Edited messages line.");
    expect(text("tools-title")).toBe("Edited tools");
    expect(text("tools-body")).toBe("Edited tools line.");
    expect(text("team-title")).toBe("Edited team");
    expect(text("team-body")).toBe("Edited team line.");
    for (const words of ["Edited title", "Edited opening line.", "Edited name", "Edited messages line.", "Edited tools", "Edited tools line.", "Edited team", "Edited team line."]) {
      for (const seed of [F, G, H]) {
        expect(Object.values(seed).some((row) => row.title === words || row.body === words)).toBe(false);
      }
    }
  });

  it("that is absent leaves the bundled wording of its own key, and the others show their records", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [`${P}crm.intro`]: record("Edited title", "Edited opening line."),
        [`${P}team.intro`]: record("Edited team", "Edited team line."),
      },
      missing: [`${P}messages.no_engagement`, `${P}firm_tools.intro`],
    });
    wrap(<Lines enabled />);
    await waitFor(() => expect(text("crm-title")).toBe("Edited title"));
    expect(text("crm-body")).toBe("Edited opening line.");
    expect(text("messages-title")).toBe(newTitle("messages.no_engagement"));
    expect(text("messages-body")).toBe(newBody("messages.no_engagement"));
    expect(text("tools-body")).toBe(G[`${P}firm_tools.intro`].body);
    expect(text("team-body")).toBe("Edited team line.");
  });
});

describe("while the reader is not enabled", () => {
  it("nothing is requested, and the bundled wording is shown", async () => {
    wrap(<Lines enabled={false} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceUrls).toEqual([]);
    expectBundledLines();
  });
});

describe("every line of this release's module", () => {
  it("shows this release's bundled words while the reader is not enabled", async () => {
    wrap(<Every enabled={false} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceUrls).toEqual([]);
    expectEveryBundledLine();
  });

  it("shows this release's bundled words when the read fails with a 503, and when every record is absent", async () => {
    wrap(<Every enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(asked(guidanceUrls[0])).toEqual({ keys: [...PARTNER_WAVE_H_KEYS].sort(), audience: "partner" });
    expectEveryBundledLine();
    cleanup();
    guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [...PARTNER_WAVE_H_KEYS] });
    wrap(<Every enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(2));
    await new Promise((r) => setTimeout(r, 30));
    expectEveryBundledLine();
  });

  it("is the later wording wherever an earlier module holds the same key", () => {
    /* the merge puts this release's module last: a key held twice is read from this module */
    const shared = Object.keys(H).filter((k) => k in G || k in F);
    for (const k of shared) {
      const earlier = (G[k] ?? F[k]);
      expect(`${H[k].title ?? ""}|${H[k].body}`, k).not.toBe(`${earlier.title ?? ""}|${earlier.body}`);
    }
  });
});

describe("a line stored without a title", () => {
  it("is held by the module with a title that is absent", () => {
    /* each failure names the line */
    expect(H[P + UNTITLED], P + UNTITLED).toBeTruthy();
    expect(H[P + UNTITLED].title, `${P}${UNTITLED}: title`).toBeNull();
    expect(H[P + UNTITLED].body.trim().length, `${P}${UNTITLED}: body`).toBeGreaterThan(0);
  });

  it("is drawn as its body from the bundled wording, while loading and when the read fails", async () => {
    guidanceAnswer = never;
    wrap(<Untitled enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    expect(text("untitled-title"), `${P}${UNTITLED}: drawn as the title`).toBe(newBody(UNTITLED));
    expect(text("untitled-body"), `${P}${UNTITLED}: drawn as the body`).toBe(newBody(UNTITLED));
    cleanup();
    guidanceAnswer = () => json(503, { ok: false });
    wrap(<Untitled enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(text("untitled-title"), `${P}${UNTITLED}: drawn as the title`).toBe(newBody(UNTITLED));
    expect(text("untitled-body"), `${P}${UNTITLED}: drawn as the body`).toBe(newBody(UNTITLED));
  });

  it("is drawn as the record's body when the approved record has no title, and as the record's title when it has one", async () => {
    guidanceAnswer = () => json(200, { ok: true, records: { [P + UNTITLED]: record(null, "Edited words for the button.") }, missing: [] });
    wrap(<Untitled enabled />);
    await waitFor(() => expect(text("untitled-body")).toBe("Edited words for the button."));
    expect(text("untitled-title")).toBe("Edited words for the button.");
    cleanup();
    guidanceAnswer = () => json(200, { ok: true, records: { [P + UNTITLED]: record("Edited heading", "Edited words for the button.", 2) }, missing: [] });
    wrap(<Untitled enabled />);
    await waitFor(() => expect(text("untitled-title")).toBe("Edited heading"));
    expect(text("untitled-body")).toBe("Edited words for the button.");
  });
});

describe("names in braces", () => {
  it("are filled in the bundled wording of this release", async () => {
    wrap(<Named />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    /* the names are read with the pattern of the reader itself (`interpolateGuidance`), so a name of two words joined with a capital is filled */
    const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (_, n: string) => String(vars[n]));
    expect(newBody("messages.works_with")).toContain("{companies}");
    for (const name of ["{start}", "{end}", "{year}"]) expect(newBody("vehicle.reports.fees_fiscal_period")).toContain(name);
    for (const name of ["{reviewedEmail}", "{reviewedName}", "{recordedEmail}", "{recordedName}"]) expect(newBody("add_company.recipient_warning")).toContain(name);
    expect(text("works-with")).toBe(fill(newBody("messages.works_with"), { companies: "Alder Works and Birch Labs" }));
    expect(text("works-with")).toContain("Alder Works and Birch Labs");
    /* a line without a title, read as a title, is its body with the names filled */
    expect(text("period")).toBe(fill(newBody("vehicle.reports.fees_fiscal_period"), { start: "2025-07-01", end: "2026-06-30", year: 2026 }));
    expect(text("warning")).toBe(fill(newBody("add_company.recipient_warning"), {
      reviewedEmail: "reviewed@example.test", reviewedName: "Reviewed Name", recordedEmail: "recorded@example.test", recordedName: "Recorded Name",
    }));
    for (const id of ["works-with", "period", "warning"]) expect(text(id)).not.toMatch(/[{}]/);
    /* a name with no value passed stays as typed, as for every guidance record */
    expect(text("unfilled")).toBe(newBody("messages.works_with"));
  });

  it("are filled in an approved record too", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: { [`${P}messages.works_with`]: record("Edited", "Works with: {companies}.") },
      missing: [],
    });
    wrap(<Named />);
    await waitFor(() => expect(text("works-with")).toBe("Works with: Alder Works and Birch Labs."));
  });
});

describe("the types", () => {
  it("refuse a misspelt suffix, a full key and a suffix the call did not list", () => {
    /* the three directives above fail the type check if any of the three lines stops being an error */
    expect(typeof TypeChecks).toBe("function");
  });
});
