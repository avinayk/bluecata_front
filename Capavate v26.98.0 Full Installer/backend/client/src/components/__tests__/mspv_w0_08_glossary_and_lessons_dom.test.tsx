/**
 * MSPV W0-08 phase 2 · the glossary, the guidance box and the SPV detail-tab
 * lessons render from the guidance records.
 *
 * With the read answered from the version-1 seed, every glossary card and the
 * glossary dialog show each entry's term, definition, technical definition
 * and example exactly as ENTRIES states them; the guidance box shows its title
 * and body; an SPV_EDU sentence passed to the lesson box is shown from its
 * record, and the wind-down checklist steps come from their structured
 * record. When the read fails, the unavailable line is shown and none of the
 * source wording.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, waitFor, fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";
import { isGuidanceRead, seedGuidanceRecord, seedGuidanceResponse } from "@/lib/__tests__/_guidanceSeedFixture";
import { ENTRIES, GlossaryDialog, glossaryGuidanceKey } from "../Glossary";
import FounderGlossaryPage from "@/pages/founder/Glossary";
import { CapavateGuidanceBox } from "../CapavateGuidanceBox";
import { SPV_EDU, WIND_DOWN_CHECKLIST } from "@/lib/spvEducation";
import { SpvEduText, SpvWindDownChecklist, spvEduGuidanceKey } from "@/lib/spvEduGuidance";

const read = vi.hoisted(() => ({ fail: false, windDownBody: null as string | null }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (isGuidanceRead(url) && !read.fail && read.windDownBody !== null && url.includes("spv_edu.wind_down_checklist")) {
        const record = { body: read.windDownBody, title: null, why: null, example: null, version: 2 };
        return { json: async () => ({ ok: true, records: { "spv_edu.wind_down_checklist": record }, missing: [] }) };
      }
      if (isGuidanceRead(url) && !read.fail) return seedGuidanceResponse(url);
      throw new Error("503: unavailable");
    },
  };
});

afterEach(() => { cleanup(); read.fail = false; read.windDownBody = null; });

const mount = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const cardOf = (container: HTMLElement, term: string) =>
  container.querySelector(`[data-testid="card-glossary-${term.replace(/\s+/g, "-").toLowerCase()}"]`);

describe("W0-08 · glossary", () => {
  it("every ENTRIES row has a seeded record keyed by its term", () => {
    for (const e of ENTRIES) {
      const r = seedGuidanceRecord(glossaryGuidanceKey(e.term));
      expect(r, e.term).toBeTruthy();
      expect(r!.title).toBe(e.term);
      expect(r!.body).toBe(e.definition);
      expect(r!.why ?? undefined).toBe(e.technicalDefinition);
      expect(r!.example ?? undefined).toBe(e.example);
    }
  });

  it("the founder glossary page shows every entry's words as ENTRIES states them", async () => {
    const { container } = mount(<FounderGlossaryPage />);
    await waitFor(() => expect(container.textContent).toContain(ENTRIES[0].definition));
    for (const e of ENTRIES) {
      const card = cardOf(container, e.term);
      expect(card, e.term).toBeTruthy();
      const text = card!.textContent ?? "";
      expect(text).toContain(e.term);
      expect(text).toContain(e.definition);
      if (e.technicalDefinition) expect(text).toContain(e.technicalDefinition);
      if (e.example) expect(text).toContain(e.example);
    }
    expect(container.textContent).not.toContain(GUIDANCE_UNAVAILABLE_TEXT);
  });

  it("search runs over the shown words", async () => {
    const { container } = mount(<FounderGlossaryPage />);
    await waitFor(() => expect(container.textContent).toContain(ENTRIES[0].definition));
    const irr = ENTRIES.find((e) => e.term === "IRR")!;
    fireEvent.change(screen.getByTestId("input-glossary-search"), { target: { value: "time-weighted counterpart to MOIC" } });
    expect(cardOf(container, irr.term)).toBeTruthy();
    expect(container.textContent).toContain("Showing 1 of");
  });

  it("the dialog shows every definition once opened", async () => {
    mount(<GlossaryDialog trigger={<button>Open glossary</button>} />);
    fireEvent.click(screen.getByText("Open glossary"));
    await waitFor(() => expect(document.body.textContent).toContain(ENTRIES[0].definition));
    for (const e of ENTRIES) expect(document.body.textContent).toContain(e.definition);
  });

  it("when the read fails every term keeps its name and shows the unavailable line, with no source definition", async () => {
    read.fail = true;
    const { container } = mount(<FounderGlossaryPage />);
    await waitFor(() => expect(container.textContent).toContain(GUIDANCE_UNAVAILABLE_TEXT));
    for (const e of ENTRIES) {
      const text = cardOf(container, e.term)?.textContent ?? "";
      expect(text).toContain(e.term);
      expect(text).toContain(GUIDANCE_UNAVAILABLE_TEXT);
      expect(text).not.toContain(e.definition);
    }
  });
});

describe("W0-08 · guidance box", () => {
  it.each(["founder", "investor"] as const)("the %s box shows its title and body records", async (variant) => {
    const title = seedGuidanceRecord(`guidance_box.${variant}.title`)!.body;
    const body = seedGuidanceRecord(`guidance_box.${variant}.body`)!.body;
    const { container } = mount(<CapavateGuidanceBox variant={variant} />);
    await waitFor(() => expect(container.textContent).toContain(title));
    expect(container.textContent).toContain(body);
  });

  it("when the read fails the box shows the unavailable line", async () => {
    read.fail = true;
    const { container } = mount(<CapavateGuidanceBox variant="founder" />);
    await waitFor(() => expect(container.textContent).toContain(GUIDANCE_UNAVAILABLE_TEXT));
    expect(container.textContent).not.toContain(seedGuidanceRecord("guidance_box.founder.title")!.body);
  });
});

describe("W0-08 · SPV detail-tab lessons", () => {
  it("every SPV_EDU sentence names a seeded record equal to it", () => {
    for (const [name, text] of Object.entries(SPV_EDU)) {
      const key = spvEduGuidanceKey(text);
      expect(key, name).toBeTruthy();
      expect(seedGuidanceRecord(key!)?.body, name).toBe(text);
    }
  });

  it("the lesson box shows the record, and anything that is not an SPV_EDU sentence as it is", async () => {
    const { container } = mount(<div><SpvEduText>{SPV_EDU.documents}</SpvEduText><p data-testid="other"><SpvEduText>{"A note of the tab's own"}</SpvEduText></p></div>);
    await waitFor(() => expect(container.textContent).toContain(SPV_EDU.documents));
    expect(screen.getByTestId("other").textContent).toBe("A note of the tab's own");
  });

  it("when the read fails the lesson box shows the unavailable line", async () => {
    read.fail = true;
    const { container } = mount(<SpvEduText>{SPV_EDU.documents}</SpvEduText>);
    await waitFor(() => expect(container.textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
  });
});

describe("W0-08 · wind-down checklist", () => {
  const list = (items: string[]) => (
    <ul data-testid="list-winddown">
      {items.map((i) => <li key={i}>{i}</li>)}
    </ul>
  );
  const shown = () => Array.from(screen.getByTestId("list-winddown").querySelectorAll("li")).map((li) => li.textContent);

  it("shows the steps from the seeded record, equal to the source list", async () => {
    mount(<SpvWindDownChecklist render={list} />);
    await waitFor(() => expect(screen.getByTestId("list-winddown")).toBeTruthy());
    expect(shown()).toEqual([...WIND_DOWN_CHECKLIST]);
  });

  it("an approved change to the record changes the steps shown", async () => {
    read.windDownBody = JSON.stringify(["Tell every investor", "Close the vehicle"]);
    mount(<SpvWindDownChecklist render={list} />);
    await waitFor(() => expect(screen.getByTestId("list-winddown")).toBeTruthy());
    expect(shown()).toEqual(["Tell every investor", "Close the vehicle"]);
  });

  it("when the read fails, or the record is not a list, the unavailable line is shown and no step", async () => {
    read.fail = true;
    mount(<SpvWindDownChecklist render={list} />);
    await waitFor(() => expect(screen.getByTestId("text-spv-winddown-checklist-unavailable").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    expect(screen.queryByTestId("list-winddown")).toBeNull();
    cleanup();
    read.fail = false;
    read.windDownBody = "Not a list";
    mount(<SpvWindDownChecklist render={list} />);
    await waitFor(() => expect(screen.getByTestId("text-spv-winddown-checklist-unavailable")).toBeTruthy());
  });
});
