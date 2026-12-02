/**
 * Release 26.97.0 · the reader for the partner workspace's own wording, with the lines this release adds.
 *
 * The reader now knows the keys of two generated seed modules: the one of release 26.96.0 and the one of this
 * release. Where both hold a key, the words of this release are the bundled ones. Every request goes through the
 * real `apiRequest`, with `fetch` answering a real `Response`. Nothing is asked of a live server.
 *
 *   • a key of this release is accepted, beside a key of release 26.96.0, in one request for the partner audience
 *   • the bundled wording of this release while the records are loading and when the read fails with a 503
 *   • an approved record wins over the bundled wording; an absent record leaves the bundled wording of that key only
 *   • nothing is requested while `enabled` is false
 *   • the one partner line this release revises shows its new bundled words, not the words of release 26.96.0
 *   • a name in braces of a line of this release is filled
 *   • the mistakes the types refuse (compiled, not run)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_G_KEYS, PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const P = "partner.workspace.";
const newTitle = (k: string) => PARTNER_WAVE_G_SEED[P + k].title as string;
const newBody = (k: string) => PARTNER_WAVE_G_SEED[P + k].body;
const oldTitle = (k: string) => PARTNER_WAVE_F_SEED[P + k].title as string;
const oldBody = (k: string) => PARTNER_WAVE_F_SEED[P + k].body;
/* Release 26.98.0 revises this line of release 26.97.0; the reader shows the newest bundled words, which are its own. */
const releasedBody = (k: string) => PARTNER_WAVE_H_SEED[P + k].body;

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

/** Three lines of this release and one of release 26.96.0, read as a page would read them. */
function Lines({ enabled }: { enabled: boolean }) {
  const t = usePartnerText(["firm_tools.intro", "vehicle.listing.closed", "portfolio.hidden_test_data", "team.intro"], enabled);
  return (
    <div>
      <div data-testid="tools-title">{t.title("firm_tools.intro")}</div>
      <div data-testid="tools-body">{t.body("firm_tools.intro")}</div>
      <div data-testid="closed-title">{t.title("vehicle.listing.closed")}</div>
      <div data-testid="closed-body">{t.body("vehicle.listing.closed")}</div>
      <div data-testid="hidden-body">{t.body("portfolio.hidden_test_data")}</div>
      <div data-testid="team-title">{t.title("team.intro")}</div>
      <div data-testid="team-body">{t.body("team.intro")}</div>
    </div>
  );
}
function expectBundledLines() {
  expect(text("tools-title")).toBe(newTitle("firm_tools.intro"));
  expect(text("tools-body")).toBe(newBody("firm_tools.intro"));
  expect(text("closed-title")).toBe(newTitle("vehicle.listing.closed"));
  expect(text("closed-body")).toBe(newBody("vehicle.listing.closed"));
  expect(text("hidden-body")).toBe(releasedBody("portfolio.hidden_test_data"));
  expect(text("team-title")).toBe(oldTitle("team.intro"));
  expect(text("team-body")).toBe(oldBody("team.intro"));
}

/** The one partner line this release revises. Both seed modules hold its key. */
const REVISED = "managed_founders.intro";
function Revised({ enabled }: { enabled: boolean }) {
  const t = usePartnerText(["managed_founders.intro"], enabled);
  return (
    <div>
      <div data-testid="revised-title">{t.title("managed_founders.intro")}</div>
      <div data-testid="revised-body">{t.body("managed_founders.intro")}</div>
    </div>
  );
}

/** Two lines of this release whose seeded wording holds a name in braces. */
function Named() {
  const t = usePartnerText(["client.engagement_line", "remove.chapter.in_use"], true);
  return (
    <div>
      <div data-testid="line">{t.body("client.engagement_line", { status: "Active" })}</div>
      <div data-testid="in-use">{t.body("remove.chapter.in_use", { count: 3 })}</div>
      <div data-testid="unfilled">{t.body("client.engagement_line")}</div>
    </div>
  );
}

/** Compiled by the type check and never drawn: each line under a directive must be an error. */
function TypeChecks(): null {
  const t = usePartnerText(["firm_tools.intro", "client.engagement_line", "team.intro"], true);
  t.title("firm_tools.intro");
  t.body("client.engagement_line", { status: "" });
  t.body("team.intro");
  // @ts-expect-error a misspelt suffix is a key of neither seed
  usePartnerText(["firm_tools.intrro"], true);
  // @ts-expect-error a full key is not a suffix
  usePartnerText(["partner.workspace.firm_tools.intro"], true);
  // @ts-expect-error a real suffix of this release that this call did not list
  t.body("vehicle.listing.closed");
  return null;
}

describe("a key of release 26.97.0", () => {
  it("is a key of the new seed module only, and the reader accepts it beside a key of release 26.96.0", async () => {
    for (const k of ["firm_tools.intro", "vehicle.listing.closed", "portfolio.hidden_test_data"]) {
      expect(PARTNER_WAVE_G_SEED[P + k], k).toBeTruthy();
      expect(PARTNER_WAVE_F_SEED[P + k], k).toBeUndefined();
      expect([...PARTNER_WAVE_G_KEYS]).toContain(P + k);
    }
    expect(PARTNER_WAVE_F_SEED[`${P}team.intro`]).toBeTruthy();
    expect(PARTNER_WAVE_G_SEED[`${P}team.intro`]).toBeUndefined();
    guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
    wrap(<Lines enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0])).toEqual({
      // one request, its keys in sorted order
      keys: [`${P}firm_tools.intro`, `${P}portfolio.hidden_test_data`, `${P}team.intro`, `${P}vehicle.listing.closed`],
      audience: "partner",
    });
    expectBundledLines();
  });

  it("has a bundled title and a bundled body that are not empty, for every row", () => {
    expect(Object.keys(PARTNER_WAVE_G_SEED).length).toBeGreaterThan(0);
    for (const [key, row] of Object.entries(PARTNER_WAVE_G_SEED)) {
      expect((row.title ?? "").trim().length, `${key}: title`).toBeGreaterThan(0);
      expect(row.body.trim().length, `${key}: body`).toBeGreaterThan(0);
    }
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
        [`${P}firm_tools.intro`]: record("Edited title", "Edited opening line."),
        [`${P}vehicle.listing.closed`]: record("Edited name", "Edited closed line."),
        [`${P}portfolio.hidden_test_data`]: record("Edited hidden", "Edited hidden line."),
        [`${P}team.intro`]: record("Edited team", "Edited team line."),
      },
      missing: [],
    });
    wrap(<Lines enabled />);
    await waitFor(() => expect(text("tools-title")).toBe("Edited title"));
    expect(text("tools-body")).toBe("Edited opening line.");
    expect(text("closed-title")).toBe("Edited name");
    expect(text("closed-body")).toBe("Edited closed line.");
    expect(text("hidden-body")).toBe("Edited hidden line.");
    expect(text("team-title")).toBe("Edited team");
    expect(text("team-body")).toBe("Edited team line.");
    for (const words of ["Edited title", "Edited opening line.", "Edited name", "Edited closed line.", "Edited hidden line.", "Edited team", "Edited team line."]) {
      for (const seed of [PARTNER_WAVE_F_SEED, PARTNER_WAVE_G_SEED]) {
        expect(Object.values(seed).some((row) => row.title === words || row.body === words)).toBe(false);
      }
    }
  });

  it("that is absent leaves the bundled wording of its own key, and the others show their records", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [`${P}firm_tools.intro`]: record("Edited title", "Edited opening line."),
        [`${P}team.intro`]: record("Edited team", "Edited team line."),
      },
      missing: [`${P}vehicle.listing.closed`, `${P}portfolio.hidden_test_data`],
    });
    wrap(<Lines enabled />);
    await waitFor(() => expect(text("tools-title")).toBe("Edited title"));
    expect(text("tools-body")).toBe("Edited opening line.");
    expect(text("closed-title")).toBe(newTitle("vehicle.listing.closed"));
    expect(text("closed-body")).toBe(newBody("vehicle.listing.closed"));
    expect(text("hidden-body")).toBe(releasedBody("portfolio.hidden_test_data"));
    expect(text("team-body")).toBe("Edited team line.");
  });
});

describe("while the reader is not enabled", () => {
  it("nothing is requested, and the bundled wording of this release is shown", async () => {
    wrap(<Lines enabled={false} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceUrls).toEqual([]);
    expectBundledLines();
  });

  it("nothing is requested for the revised line either, and it shows its new bundled words", async () => {
    wrap(<Revised enabled={false} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(guidanceUrls).toEqual([]);
    expect(text("revised-body")).toBe(newBody(REVISED));
  });
});

describe("the line this release revises", () => {
  it("is held by both seed modules, with different words", () => {
    expect(PARTNER_WAVE_F_SEED[P + REVISED]).toBeTruthy();
    expect(PARTNER_WAVE_G_SEED[P + REVISED]).toBeTruthy();
    expect(newBody(REVISED)).not.toBe(oldBody(REVISED));
    /* it is the only key the two modules share */
    expect(Object.keys(PARTNER_WAVE_G_SEED).filter((k) => k in PARTNER_WAVE_F_SEED)).toEqual([P + REVISED]);
  });

  it("shows the new bundled words, not the words of release 26.96.0, while loading", async () => {
    guidanceAnswer = never;
    wrap(<Revised enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    expect(text("revised-title")).toBe(newTitle(REVISED));
    expect(text("revised-body")).toBe(newBody(REVISED));
    expect(text("revised-body")).not.toBe(oldBody(REVISED));
    expect(text("revised-body")).not.toContain(oldBody(REVISED));
  });

  it("shows the new bundled words when the read fails with a 503, and when the record is absent", async () => {
    wrap(<Revised enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(text("revised-body")).toBe(newBody(REVISED));
    expect(text("revised-body")).not.toBe(oldBody(REVISED));
    cleanup();
    guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [P + REVISED] });
    wrap(<Revised enabled />);
    await waitFor(() => expect(guidanceUrls.length).toBe(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(text("revised-title")).toBe(newTitle(REVISED));
    expect(text("revised-body")).toBe(newBody(REVISED));
  });

  it("shows an approved record in the place of both", async () => {
    guidanceAnswer = () => json(200, { ok: true, records: { [P + REVISED]: record("Edited heading", "Edited words for this page.", 3) }, missing: [] });
    wrap(<Revised enabled />);
    await waitFor(() => expect(text("revised-title")).toBe("Edited heading"));
    expect(text("revised-body")).toBe("Edited words for this page.");
  });
});

describe("names in braces", () => {
  it("are filled in the bundled wording of this release", async () => {
    wrap(<Named />);
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{([a-z]+)\}/g, (_, n: string) => String(vars[n]));
    expect(newBody("client.engagement_line")).toContain("{status}");
    expect(newBody("remove.chapter.in_use")).toContain("{count}");
    expect(text("line")).toBe(fill(newBody("client.engagement_line"), { status: "Active" }));
    expect(text("line")).toContain("Active");
    expect(text("in-use")).toBe(fill(newBody("remove.chapter.in_use"), { count: 3 }));
    expect(text("in-use")).toContain("3");
    for (const id of ["line", "in-use"]) expect(text(id)).not.toMatch(/[{}]/);
    /* a name with no value passed stays as typed, as for every guidance record */
    expect(text("unfilled")).toBe(newBody("client.engagement_line"));
  });

  it("are filled in an approved record too", async () => {
    guidanceAnswer = () => json(200, {
      ok: true,
      records: { [`${P}client.engagement_line`]: record("Edited", "Engagement: {status}.") },
      missing: [],
    });
    wrap(<Named />);
    await waitFor(() => expect(text("line")).toBe("Engagement: Active."));
  });
});

describe("the types", () => {
  it("refuse a misspelt suffix, a full key and a suffix the call did not list", () => {
    /* the three directives above fail the type check if any of the three lines stops being an error */
    expect(typeof TypeChecks).toBe("function");
  });
});
