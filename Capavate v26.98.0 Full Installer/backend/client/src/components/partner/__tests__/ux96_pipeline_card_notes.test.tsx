/**
 * Release 26.96.0 · the small notes on a Pipeline company card (build document 4.8).
 *
 * The real `PipelineDealCapavatePresence` is drawn. The guidance request goes through the real `apiRequest`,
 * with `fetch` answering; the two list reads are answered by the test's query client, as the board's are by the
 * application's. Nothing is asked of a live server.
 *
 *   • the five cases, each with the bundled wording and with an approved record whose words differ
 *   • a linked card with one list unread (either one) and with both unread
 *   • which note shows in which case is unchanged, and so are the link, the loading text and the test ids
 *   • the request holds exactly the five keys the component draws
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PipelineDealCapavatePresence, {
  PIPELINE_NO_CAPAVATE_COMPANY,
  PIPELINE_PUBLISHED_WITHOUT_COMPANY,
  PIPELINE_ONLY_BY_DESIGN,
  PIPELINE_COUNTERPART_PRESENT,
  PIPELINE_PRESENCE_UNREADABLE,
  PIPELINE_PRESENCE_LOADING,
  PIPELINE_ADD_COMPANY_LINK_TEXT,
} from "../PipelineDealCapavatePresence";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const P = "partner.workspace.pipeline.card.";
const KEYS = ["no_company", "published_no_company", "linked_not_listed", "linked_listed", "lists_unread"].map((k) => P + k);

/* The five sentences as the build document gives them (6.5, rows 38 to 42). */
const WORDS = {
  no_company: "This card is not linked to a company on Capavate, so it has no cap table or rounds here.",
  published_no_company: "This card has been submitted to the Collective, but is not linked to a company on Capavate.",
  linked_not_listed: "Linked to a company on Capavate. The company is not on your Portfolio or Clients list.",
  linked_listed: "Linked to a company on Capavate. The company is also on your Portfolio or Clients list.",
  lists_unread:
    "Linked to a company on Capavate. We could not check both lists, so this card does not say whether the company is on your Portfolio or Clients list.",
} as const;

/** An approved record's words for a key: never the bundled ones. */
const approved = (key: string) => `Approved words for ${key.slice(P.length)}.`;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

type Sets = { portfolio?: unknown; clients?: unknown; failPortfolio?: boolean; failClients?: boolean; hang?: boolean };
let guidanceMode: "approved" | "unavailable" = "unavailable";
let guidanceUrls: string[] = [];

beforeEach(() => {
  guidanceMode = "unavailable";
  guidanceUrls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (!u.includes("/api/guidance")) return json(404, { error: "not stubbed" });
    guidanceUrls.push(u);
    if (guidanceMode === "unavailable") return json(503, { ok: false });
    const asked = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
    const records: Record<string, unknown> = {};
    for (const k of asked) records[k] = { title: `Title of ${k}`, body: approved(k), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
    return json(200, { ok: true, records, missing: [] });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw(cards: Array<{ companyId: string | null; published: boolean; testid?: string }>, sets: Sets) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        queryFn: async ({ queryKey }) => {
          const key = String(queryKey[0]);
          if (sets.hang) return await new Promise(() => {});
          if (key.endsWith("/portfolio")) {
            if (sets.failPortfolio) throw new Error("portfolio not read");
            return { portfolio: sets.portfolio };
          }
          if (sets.failClients) throw new Error("clients not read");
          return { clients: sets.clients };
        },
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      {cards.map((c, i) => (
        <PipelineDealCapavatePresence key={i} companyId={c.companyId} isPublishedToCollective={c.published} testid={c.testid ?? "card"} />
      ))}
    </QueryClientProvider>,
  );
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
const BOTH_EMPTY: Sets = { portfolio: [], clients: [] };
/** Waits until the guidance request has been answered and drawn. */
async function guidanceSettled() {
  await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 30));
}

describe("the five sentences", () => {
  it("are the bundled wording of the five records, word for word as the build document gives them", () => {
    expect(PIPELINE_NO_CAPAVATE_COMPANY).toBe(WORDS.no_company);
    expect(PIPELINE_PUBLISHED_WITHOUT_COMPANY).toBe(WORDS.published_no_company);
    expect(PIPELINE_ONLY_BY_DESIGN).toBe(WORDS.linked_not_listed);
    expect(PIPELINE_COUNTERPART_PRESENT).toBe(WORDS.linked_listed);
    expect(PIPELINE_PRESENCE_UNREADABLE).toBe(WORDS.lists_unread);
    for (const [name, words] of Object.entries(WORDS)) expect(PARTNER_WAVE_F_SEED[P + name].body, name).toBe(words);
  });

  it("are five different full sentences with no digit, code or field name in them", () => {
    const all = Object.values(WORDS);
    expect(new Set(all).size).toBe(5);
    expect(all.map((s) => s.length)).toEqual([88, 91, 86, 87, 147]);
    for (const s of all) {
      expect(s.length).toBeGreaterThan(60);
      expect(s.endsWith(".")).toBe(true);
      expect(/\d/.test(s)).toBe(false);
      expect(/\b[A-Z]{3,}_[A-Z_]+\b/.test(s)).toBe(false);
      expect(s).not.toContain("companyId");
    }
  });

  it("the note on a card with no company says nothing about why the card has none", () => {
    expect(WORDS.no_company).not.toMatch(/deliberate|incomplete|on purpose/i);
    expect(WORDS.published_no_company).toContain("submitted to the Collective");
    expect(WORDS.published_no_company).not.toMatch(/published/i);
  });
});

describe("a card with no company", () => {
  it("not submitted: the first note alone, and the link", async () => {
    draw([{ companyId: null, published: false }], BOTH_EMPTY);
    await guidanceSettled();
    expect(text("card-no-company-note")).toBe(WORDS.no_company);
    expect(screen.queryByTestId("card-published-without-company")).toBeNull();
    const link = screen.getByTestId("card-add-company-link");
    expect(link.textContent).toBe(PIPELINE_ADD_COMPANY_LINK_TEXT);
    expect(link.textContent).toBe("Add this company on Capavate");
    expect(link.getAttribute("href")).toBe("/collective/partner/add-portfolio-company");
    expect(screen.queryByTestId("card-with-company")).toBeNull();
  });

  it("submitted: the first note, and the second note directly under it", async () => {
    draw([{ companyId: null, published: true }], BOTH_EMPTY);
    await guidanceSettled();
    const box = screen.getByTestId("card-no-company");
    expect(Array.from(box.children).map((c) => c.getAttribute("data-testid"))).toEqual([
      "card-no-company-note",
      "card-published-without-company",
      "card-add-company-link",
    ]);
    expect(text("card-no-company-note")).toBe(WORDS.no_company);
    expect(text("card-published-without-company")).toBe(WORDS.published_no_company);
  });

  it("an undefined company is a card with no company", async () => {
    draw([{ companyId: undefined as unknown as null, published: false }], BOTH_EMPTY);
    await guidanceSettled();
    expect(text("card-no-company-note")).toBe(WORDS.no_company);
  });
});

describe("a linked card", () => {
  it("company on neither list", async () => {
    draw([{ companyId: "co_a", published: false }], { portfolio: [{ companyId: "co_x" }], clients: [{ companyId: "co_y" }] });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(WORDS.linked_not_listed));
    expect(screen.queryByTestId("card-no-company")).toBeNull();
  });

  it("company on the Portfolio list only, on the Clients list only, and on both", async () => {
    for (const sets of [
      { portfolio: [{ companyId: "co_a" }], clients: [] },
      { portfolio: [], clients: [{ companyId: "co_a" }] },
      { portfolio: [{ companyId: "co_a" }], clients: [{ companyId: "co_a" }] },
    ]) {
      cleanup();
      draw([{ companyId: "co_a", published: true }], sets);
      await waitFor(() => expect(text("card-presence-verdict")).toBe(WORDS.linked_listed));
    }
  });

  it("one list unread: the Portfolio list, although the company is on the Clients list", async () => {
    draw([{ companyId: "co_a", published: false }], { failPortfolio: true, clients: [{ companyId: "co_a" }] });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(WORDS.lists_unread));
    expect(text("card-presence-verdict")).not.toContain("not on your Portfolio or Clients list");
    expect(text("card-presence-verdict")).not.toContain("also on your Portfolio or Clients list");
  });

  it("one list unread: the Clients list, although the company is on the Portfolio list", async () => {
    draw([{ companyId: "co_a", published: false }], { portfolio: [{ companyId: "co_a" }], failClients: true });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(WORDS.lists_unread));
  });

  it("both lists unread", async () => {
    draw([{ companyId: "co_a", published: false }], { failPortfolio: true, failClients: true });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(WORDS.lists_unread));
    expect(screen.getByTestId("card-presence-verdict").getAttribute("aria-busy")).toBeNull();
  });

  it("a list that is read but is not a list counts as unread", async () => {
    draw([{ companyId: "co_a", published: false }], { portfolio: { rows: [] }, clients: [] });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(WORDS.lists_unread));
  });

  it("while the lists load: the loading text, unchanged, and no note", async () => {
    draw([{ companyId: "co_a", published: false }], { hang: true });
    await guidanceSettled();
    expect(text("card-presence-verdict")).toBe(PIPELINE_PRESENCE_LOADING);
    expect(PIPELINE_PRESENCE_LOADING).toBe("Checking your Portfolio and Clients for this company…");
    expect(screen.getByTestId("card-presence-verdict").getAttribute("aria-busy")).toBe("true");
  });
});

describe("an approved record wins over the bundled wording", () => {
  it("all five notes, each in its own case", async () => {
    guidanceMode = "approved";
    draw([{ companyId: null, published: true }], BOTH_EMPTY);
    await waitFor(() => expect(text("card-no-company-note")).toBe(approved(P + "no_company")));
    expect(text("card-published-without-company")).toBe(approved(P + "published_no_company"));
    expect(text("card-add-company-link")).toBe("Add this company on Capavate");

    cleanup();
    draw([{ companyId: "co_a", published: false }], BOTH_EMPTY);
    await waitFor(() => expect(text("card-presence-verdict")).toBe(approved(P + "linked_not_listed")));

    cleanup();
    draw([{ companyId: "co_a", published: false }], { portfolio: [{ companyId: "co_a" }], clients: [] });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(approved(P + "linked_listed")));

    cleanup();
    draw([{ companyId: "co_a", published: false }], { failPortfolio: true, clients: [] });
    await waitFor(() => expect(text("card-presence-verdict")).toBe(approved(P + "lists_unread")));
    for (const words of Object.values(WORDS)) expect(document.body.textContent).not.toContain(words);
  });

  it("the loading text is not a record and stays as it is", async () => {
    guidanceMode = "approved";
    draw([{ companyId: "co_a", published: false }], { hang: true });
    await guidanceSettled();
    expect(text("card-presence-verdict")).toBe(PIPELINE_PRESENCE_LOADING);
  });
});

describe("what the component asks for", () => {
  it("exactly the five keys it draws, for the partner audience, once for a whole board", async () => {
    guidanceMode = "approved";
    draw(
      [
        { companyId: null, published: true, testid: "one" },
        { companyId: "co_a", published: false, testid: "two" },
        { companyId: "co_b", published: false, testid: "three" },
      ],
      { portfolio: [{ companyId: "co_a" }], clients: [] },
    );
    await waitFor(() => expect(text("two-presence-verdict")).toBe(approved(P + "linked_listed")));
    await waitFor(() => expect(text("three-presence-verdict")).toBe(approved(P + "linked_not_listed")));
    expect(guidanceUrls.length).toBe(1);
    const q = new URL(guidanceUrls[0], "http://localhost").searchParams;
    expect((q.get("keys") ?? "").split(",").sort()).toEqual([...KEYS].sort());
    expect(q.get("audience")).toBe("partner");
  });
});
