/**
 * The words of the notice above a partner's Messages page.
 *
 * The notice is drawn alone, inside a query client of its own. `fetch` answers the two reads it makes: the
 * messaging policy and the partner's stored lines. The stored lines are answered 503 unless a case serves approved
 * records, so the notice shows the bundled words. Nothing is asked of a live server.
 *
 *   • the first block: the firm, the companies it works with, and when a message carries the mark
 *   • the second block: one stored title and one stored sentence, and nothing of the rule itself
 *   • when no block is drawn, and that no line is then requested
 *   • the classes of both blocks at two widths
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MessagingAudienceNotice } from "../MessagingAudienceNotice";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const P = "partner.workspace.messages.";
const WORKS_WITH = `${P}works_with`;
const NO_ENGAGEMENT = `${P}no_engagement`;
const NOT_OFFERED = `${P}company_people_not_offered`;
const THREE_KEYS = [NOT_OFFERED, NO_ENGAGEMENT, WORKS_WITH];
const bundled = (key: string) => (PARTNER_WAVE_H_SEED as Record<string, { title: string | null; body: string }>)[key];

/* The rule as the server lists it, word for word. None of it is drawn. */
const COMPANY_PEOPLE_RULE = {
  ruleKey: "partner_engaged_company_people",
  description: "A Consortium Partner team member may be offered the active members of any company the partner holds an ACTIVE mf_engagement for.",
  recommendedDefault:
    "RECOMMENDED: enable. The engagement is the commercial relationship; a partner who cannot reach their own client company by name has to be given the user id out of band. Scope follows the ENGAGEMENT, so it lapses automatically when the engagement does.",
};
const ANOTHER_RULE = {
  ruleKey: "partner_team_peers",
  description: "A Consortium Partner team member may be offered the other members of the same team.",
  recommendedDefault: "RECOMMENDED: enable.",
};
const firm = (engagements: Array<{ companyId: string; companyName: string | null }>, partnerName: string | null = "Northside Partners") => ({
  partnerId: "ac_consortium_partner_3b7e91c20d4f",
  partnerName,
  engagements: engagements.map((e, i) => ({ engagementId: `mfeng_2d4f6a8c-1b3d-4e5f-9a7b-0c2e4f6a8b1${i}`, ...e })),
});
const TWO = [
  { companyId: "co_6f8b0d24-5e7a-4c9d-b1f3-4a6c8e0b2d5f", companyName: "Acme Robotics" },
  { companyId: "co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e", companyName: null },
];
const policy = (over: { pending?: unknown[]; context?: unknown } = {}) => ({
  viewerRole: "partner",
  rules: [],
  pendingOwnerDecision: over.pending ?? [],
  delegatedContext: over.context === undefined ? null : over.context,
});

type Stored = Record<string, { title: string | null; body: string }>;
let stored: Stored | null = null;
let guidanceUrls: string[] = [];
let policyReads = 0;

function draw(reply: unknown) {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (u.split("?")[0] === "/api/guidance") {
      guidanceUrls.push(u);
      if (stored === null) return json(503, { ok: false });
      const keys = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      for (const k of keys) if (stored[k]) records[k] = { ...stored[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return json(200, { ok: true, records, missing: keys.filter((k) => !stored?.[k]) });
    }
    if (u === "/api/comms/audience-policy") {
      policyReads += 1;
      return json(200, reply);
    }
    throw new Error(`a request the notice does not make: ${u}`);
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MessagingAudienceNotice />
    </QueryClientProvider>,
  );
}
function setWidth(pixels: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: pixels });
  window.dispatchEvent(new Event("resize"));
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
const classes = (el: Element) => el.getAttribute("class") ?? "";
const keysOf = (u: string) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").sort();
const firstBlock = () => screen.findByTestId("audience-delegated-context");
const secondBlock = () => screen.findByTestId("audience-pending-owner-decision");
const medium = (el: Element) => Array.from(el.querySelectorAll("span.font-medium")).map((s) => s.textContent);

beforeEach(() => {
  stored = null;
  guidanceUrls = [];
  policyReads = 0;
  setWidth(1280);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the first block: the firm and the companies it works with", () => {
  it("with engagements: the unchanged first sentence, then the three sentences of the stored line with the company names in their own span", async () => {
    draw(policy({ context: firm(TWO) }));
    const el = await firstBlock();
    expect(el.textContent).toBe(
      "You are messaging as a member of Northside Partners. Your firm works with Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e. " +
        "A message is marked as sent on a company's behalf only where your firm acts for the company (Acting for the founder, Mode A) under a signed letter that has not ended. " +
        "Where a message carries the mark, the people in the conversation see it on the message.",
    );
    expect(el.textContent).toBe(
      `You are messaging as a member of Northside Partners. ${bundled(WORKS_WITH).body.replace("{companies}", "Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e")}`,
    );
    /* Two spans: the firm, then the companies. */
    expect(medium(el)).toEqual(["Northside Partners", "Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e"]);
    for (const gone of ["labelled as such for everyone", "delegated authority", "the founder has confirmed", "{companies}", "\u001f"]) {
      expect(el.textContent).not.toContain(gone);
    }
    expect(el.querySelector("svg")).not.toBeNull();
    /* One request for the three lines, for the partner audience. */
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    for (const u of guidanceUrls) {
      expect(keysOf(u)).toEqual(THREE_KEYS);
      expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
    }
    /* No second block: no rule is listed. */
    expect(screen.queryByTestId("audience-pending-owner-decision")).toBeNull();
  });

  it("a firm whose name is not on file keeps the words it had, and the stored line follows them", async () => {
    draw(policy({ context: firm([TWO[0]], null) }));
    const el = await firstBlock();
    expect(el.textContent).toBe(
      `You are messaging as a member of your Consortium Partner organisation (name not on file). ${bundled(WORKS_WITH).body.replace("{companies}", "Acme Robotics")}`,
    );
    expect(medium(el)).toEqual(["your Consortium Partner organisation (name not on file)", "Acme Robotics"]);
  });

  it("with approved records the block shows the stored sentence, the names where the sentence puts them", async () => {
    stored = { [WORKS_WITH]: { title: "A stored title", body: "The companies of your firm are {companies}; this is the stored sentence." } };
    draw(policy({ context: firm(TWO) }));
    const el = await firstBlock();
    await waitFor(() =>
      expect(el.textContent).toBe(
        "You are messaging as a member of Northside Partners. The companies of your firm are Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e; this is the stored sentence.",
      ),
    );
    expect(medium(el)).toEqual(["Northside Partners", "Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e"]);
    expect(el.textContent).not.toContain("A stored title");
  });

  it("with no engagement: the sentence of the stored line for that, bundled and then approved", async () => {
    draw(policy({ context: firm([]) }));
    const el = await firstBlock();
    expect(el.textContent).toBe("You are messaging as a member of Northside Partners. Your firm has no active engagement with a company.");
    expect(el.textContent).toBe(`You are messaging as a member of Northside Partners. ${bundled(NO_ENGAGEMENT).body}`);
    expect(medium(el)).toEqual(["Northside Partners"]);
    for (const gone of ["Your firm works with", "delegated authority", "live client engagements"]) expect(el.textContent).not.toContain(gone);

    cleanup();
    stored = { [NO_ENGAGEMENT]: { title: null, body: "A stored sentence for a firm with no company." } };
    draw(policy({ context: firm([]) }));
    const again = await firstBlock();
    await waitFor(() => expect(again.textContent).toBe("You are messaging as a member of Northside Partners. A stored sentence for a firm with no company."));
  });

  it("a stored sentence that does not name the companies is shown as written, with no span for the names", async () => {
    stored = { [WORKS_WITH]: { title: null, body: "A message is marked as sent on a company's behalf only under a signed letter." } };
    draw(policy({ context: firm(TWO) }));
    const el = await firstBlock();
    await waitFor(() =>
      expect(el.textContent).toBe("You are messaging as a member of Northside Partners. A message is marked as sent on a company's behalf only under a signed letter."),
    );
    expect(medium(el)).toEqual(["Northside Partners"]);
    expect(el.textContent).not.toContain("Acme Robotics");
  });

  it("a stored sentence that names the companies twice shows them once, where it first names them, and no stray character", async () => {
    stored = { [WORKS_WITH]: { title: null, body: "Your firm works with {companies}. Messages to {companies} are not marked. And once more: {companies}" } };
    draw(policy({ context: firm(TWO) }));
    const el = await firstBlock();
    await waitFor(() =>
      expect(el.textContent).toBe(
        "You are messaging as a member of Northside Partners. Your firm works with Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e. Messages to  are not marked. And once more: ",
      ),
    );
    expect(medium(el)).toEqual(["Northside Partners", "Acme Robotics, co_1a3c5e7f-9b2d-4f6a-8c0e-2b4d6f8a0c1e"]);
    expect(el.textContent).not.toContain("{companies}");
    /* Nothing that is not a letter, a figure, a space or plain punctuation is drawn. */
    expect(el.textContent).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(el.innerHTML).not.toMatch(/[\u0000-\u001f\u007f]/);
  });
});

describe("no block, and no line requested", () => {
  it("a person with no firm and no undecided rule: nothing is drawn and the partner's lines are not requested", async () => {
    const { container } = draw(policy());
    await waitFor(() => expect(policyReads).toBe(1));
    await settled();
    expect(container.querySelector("[data-testid]")).toBeNull();
    expect(container.textContent).toBe("");
    expect(guidanceUrls).toEqual([]);
  });

  it("a person with no firm and only a rule of another key: nothing is drawn and the partner's lines are not requested", async () => {
    const { container } = draw(policy({ pending: [ANOTHER_RULE] }));
    await waitFor(() => expect(policyReads).toBe(1));
    await settled();
    expect(container.querySelector("[data-testid]")).toBeNull();
    expect(container.textContent).toBe("");
    expect(guidanceUrls).toEqual([]);
  });

  it("a policy that cannot be read keeps its own notice, and the partner's lines are not requested", async () => {
    draw({ viewerRole: "partner", rules: [], delegatedContext: firm(TWO) });
    const failed = await screen.findByTestId("audience-policy-unavailable");
    await settled();
    expect(failed.textContent).toContain("read failure");
    expect(classes(failed).trim()).toBe("rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive");
    expect(guidanceUrls).toEqual([]);
  });
});

describe("the second block: the contacts a partner is offered", () => {
  it("with the rule in the list: the stored title and the stored sentence, and nothing of the rule", async () => {
    draw(policy({ pending: [COMPANY_PEOPLE_RULE], context: firm(TWO) }));
    const el = await secondBlock();
    expect(el.textContent).toBe("Contacts from your companiesWorking with a company does not add its people to the contacts you are offered when you start a message.");
    expect(el.textContent).toBe(`${bundled(NOT_OFFERED).title}${bundled(NOT_OFFERED).body}`);
    expect(medium(el)).toEqual(["Contacts from your companies"]);
    const paragraphs = Array.from(el.querySelectorAll("p"));
    expect(paragraphs.map((p) => p.textContent)).toEqual([bundled(NOT_OFFERED).body]);
    expect(classes(paragraphs[0])).toBe("mt-1");
    /* The block's children are the sign, the title and the sentence, and no more. */
    expect(Array.from(el.children).map((c) => c.tagName.toLowerCase())).toEqual(["svg", "span", "p"]);
    for (const gone of [
      COMPANY_PEOPLE_RULE.ruleKey, COMPANY_PEOPLE_RULE.description, COMPANY_PEOPLE_RULE.recommendedDefault,
      "RECOMMENDED", "decision", "not an error", "mf_engagement", "platform owner", "switched off",
    ]) {
      expect(el.textContent).not.toContain(gone);
    }
    expect(el.querySelector("ul, ol, li")).toBeNull();
    const notice = screen.getByTestId("audience-policy-notice");
    expect(notice.querySelector("ul, ol, li")).toBeNull();
    expect(notice.querySelector("[class~='italic'], [class*='font-mono']")).toBeNull();
    expect(notice.querySelector("[data-testid^='audience-pending-partner']")).toBeNull();
    expect(notice.textContent).not.toContain("RECOMMENDED");
    /* The first block stands above it, with its own words. */
    expect(Array.from(notice.children).map((c) => c.getAttribute("data-testid"))).toEqual(["audience-delegated-context", "audience-pending-owner-decision"]);
  });

  it("with approved records the block shows the stored title and the stored sentence", async () => {
    stored = { [NOT_OFFERED]: { title: "A stored title for the contacts", body: "A stored sentence about the contacts a partner is offered." } };
    draw(policy({ pending: [ANOTHER_RULE, COMPANY_PEOPLE_RULE] }));
    const el = await secondBlock();
    await waitFor(() => expect(el.textContent).toBe("A stored title for the contactsA stored sentence about the contacts a partner is offered."));
    expect(medium(el)).toEqual(["A stored title for the contacts"]);
    /* No firm: the second block alone. */
    expect(screen.queryByTestId("audience-delegated-context")).toBeNull();
    for (const u of guidanceUrls) expect(keysOf(u)).toEqual(THREE_KEYS);
    expect(el.textContent).not.toContain(ANOTHER_RULE.ruleKey);
    expect(el.textContent).not.toContain(ANOTHER_RULE.description);
  });

  it("with only a rule of another key in the list, and with an empty list: no second block", async () => {
    for (const pending of [[ANOTHER_RULE], []]) {
      cleanup();
      draw(policy({ pending, context: firm(TWO) }));
      const el = await firstBlock();
      await settled();
      expect(screen.queryByTestId("audience-pending-owner-decision")).toBeNull();
      const notice = screen.getByTestId("audience-policy-notice");
      expect(Array.from(notice.children)).toEqual([el]);
      expect(notice.textContent).not.toContain(ANOTHER_RULE.ruleKey);
      expect(notice.textContent).not.toContain("RECOMMENDED");
      expect(notice.querySelector("[data-testid^='audience-pending-partner']")).toBeNull();
    }
  });
});

describe("the classes of the two blocks", () => {
  it("are the same at 1280 pixels and at 360 pixels: both blocks have the plain class list, and no element of the notice has an amber class", async () => {
    for (const pixels of [1280, 360]) {
      cleanup();
      setWidth(pixels);
      draw(policy({ pending: [COMPANY_PEOPLE_RULE], context: firm(TWO) }));
      const first = await firstBlock();
      const second = await secondBlock();
      expect(classes(first), `${pixels}`).toBe("rounded-md border border-border bg-muted/40 p-3 text-xs");
      expect(classes(second), `${pixels}`).toBe("rounded-md border border-border bg-muted/40 p-3 text-xs");
      expect(classes(second), `${pixels}`).toBe(classes(first));
      const notice = screen.getByTestId("audience-policy-notice");
      expect(classes(notice).trim(), `${pixels}`).toBe("space-y-2");
      for (const el of [notice, ...Array.from(notice.querySelectorAll("*"))]) expect(classes(el), `${pixels}`).not.toContain("amber");
      /* The sign of each block has the size and the place of the other's. */
      const signs = [first, second].map((b) => classes(b.querySelector("svg") as Element).split(/\s+/).filter((c) => !c.startsWith("lucide")).join(" "));
      expect(signs, `${pixels}`).toEqual(["inline h-3.5 w-3.5 mr-1.5 -mt-0.5", "inline h-3.5 w-3.5 mr-1.5 -mt-0.5"]);
      expect(medium(first), `${pixels}`).toHaveLength(2);
      expect(medium(second), `${pixels}`).toHaveLength(1);
    }
  });
});
