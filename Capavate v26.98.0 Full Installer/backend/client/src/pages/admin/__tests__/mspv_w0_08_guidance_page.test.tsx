/**
 * MSPV Wave 0 · W0-08 · the admin Guidance page: lists the records, opens one
 * with its history and the changes from the version before field by field,
 * edits every content field of a draft, keeps Approve and Retire off until a
 * reason is given, writes the next version from an approved record, saves the
 * approver list, shows the stale report with resolved misses apart, and reads
 * its explanatory paragraphs from admin guidance.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ writes: [] as { method: string; url: string; body: unknown }[], guidanceFails: false }));

const BASE = {
  key: "wizard.deal.help.what",
  audience: "all",
  jurisdictionCode: null,
  language: "en",
  title: null,
  why: null,
  example: null,
  kind: "help",
  ruleReference: null,
  glossaryKeys: null,
  approvedBy: null,
  approvedAt: null,
  approvalReason: null,
  retiredBy: null,
  retiredAt: null,
  retireReason: null,
  counselComment: null,
  sourceRef: "shared/spvWizardCatalogue.ts",
  createdAt: "2026-11-06T00:00:00.000Z",
  createdBy: "migration:0259",
};
const V1 = { ...BASE, id: "g_v1", version: 1, status: "approved", body: "The vehicle holds one company.", approvedBy: "usr_a", approvedAt: "2026-11-06T01:00:00.000Z", approvalReason: "seed" };
const V2 = { ...BASE, id: "g_v2", version: 2, status: "draft", body: "The vehicle holds shares in one company.", createdBy: "usr_b" };
/* same wording as V2, but a different title, example and rule reference */
const V3 = {
  ...BASE,
  id: "g_v3",
  version: 3,
  status: "draft",
  body: V2.body,
  title: "What the vehicle holds",
  example: "One company, one vehicle.",
  ruleReference: "jurisdiction_pack:jp_bvi_1",
};
const HISTORY = [{ id: "h1", seq: 1, status: "draft", version: 2, body: V2.body, changedAt: "2026-11-06T02:00:00.000Z", changedBy: "usr_b", changeReason: "clearer wording" }];
const STALE = {
  ok: true,
  references: [{ recordId: "g_ref", key: "notice.pack", version: 1, status: "approved", ruleReference: "jurisdiction_pack:jp_old", problem: "target_retired" }],
  missingKeys: [{ key: "wizard.unknown.help.what", audience: "partner", language: "en", jurisdictionCode: null, count: 3, firstSeenAt: "2026-11-01T00:00:00.000Z", lastSeenAt: "2026-11-05T00:00:00.000Z" }],
  resolvedMissingKeys: [
    {
      key: "wizard.filled.help.what",
      audience: "partner",
      language: "fr",
      jurisdictionCode: "KY",
      count: 2,
      firstSeenAt: "2026-11-01T00:00:00.000Z",
      lastSeenAt: "2026-11-04T00:00:00.000Z",
      resolvedBy: { recordId: "g_v1", version: 1, audience: "all", language: "en", jurisdictionCode: null },
    },
  ],
};
const GUIDANCE: Record<string, string> = {
  "admin.guidance.page.description": "Page description text.",
  "admin.guidance.draft.intro": "Draft intro text.",
  "admin.guidance.approvers.intro": "Approvers intro text.",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    if (state.guidanceFails) throw new Error("guidance cannot be read");
    const keys = (new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    const records: Record<string, unknown> = {};
    for (const k of keys) if (GUIDANCE[k]) records[k] = { body: GUIDANCE[k], title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: keys.filter((k) => !GUIDANCE[k]) };
  }
  if (url === "/api/admin/guidance" || url.startsWith("/api/admin/guidance?")) return { ok: true, records: [V1, V2, V3], approvers: ["usr_a"] };
  if (url === "/api/admin/guidance/approvers") return { ok: true, approvers: ["usr_a"] };
  if (url === "/api/admin/guidance/stale") return STALE;
  if (url === "/api/admin/guidance/g_v2") return { ok: true, record: V2, history: HISTORY };
  if (url === "/api/admin/guidance/g_v1") return { ok: true, record: V1, history: [] };
  if (url === "/api/admin/guidance/g_v3") return { ok: true, record: V3, history: [] };
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  const queryClient = new QC({ defaultOptions: { queries: { retry: false } } });
  return {
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET") return { json: async () => read(url) };
      state.writes.push({ method, url, body });
      return { json: async () => ({ ok: true, record: { key: (body as { key?: string })?.key ?? "k", version: 3 } }) };
    },
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => (
    <header>
      <h1>{title}</h1>
      <p data-testid="text-page-description">{description}</p>
    </header>
  ),
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));

import { queryClient } from "@/lib/queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import AdminGuidance, { wordDiff } from "../Guidance";

function mount() {
  return render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <AdminGuidance />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  state.writes.length = 0;
  state.guidanceFails = false;
  (queryClient as unknown as QueryClient).clear();
});

describe("W0-08 · admin Guidance page", () => {
  it("lists the records and opens a draft with its history and the changes from the version before", async () => {
    mount();
    await screen.findByTestId("row-guidance-g_v2");
    expect(screen.getByTestId("badge-guidance-g_v1").textContent).toBe("Approved");
    fireEvent.click(screen.getByTestId("button-guidance-open-g_v2"));
    expect((await screen.findByTestId("text-guidance-body")).textContent).toBe(V2.body);
    expect((await screen.findByTestId("row-guidance-history-1")).textContent).toContain("clearer wording");
    const diff = await screen.findByTestId("text-guidance-diff-body");
    expect(diff.textContent).toBe(V1.body.replace("holds ", "holds shares in "));
    expect(within(diff).getAllByTestId("diff-added").map((n) => n.textContent).join("")).toBe("shares in ");
    expect(within(diff).queryAllByTestId("diff-removed")).toHaveLength(0);
    expect(screen.getByTestId("text-guidance-unchanged-fields").textContent).toBe(
      "Unchanged: Title, Explanation, Example, Rule reference, Linked glossary entries, Counsel comment",
    );
  });

  it("compares field by field: same wording but a new title, example and rule reference shows those three as changed", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-guidance-open-g_v3"));
    const section = await screen.findByTestId("section-guidance-diff");
    await waitFor(() => expect(within(section).getByText("Changes from version 2")).toBeTruthy());
    const changed = within(section).getAllByTestId(/^diff-field-/).map((n) => n.getAttribute("data-testid"));
    expect(changed).toEqual(["diff-field-title", "diff-field-example", "diff-field-ruleReference"]);
    expect(screen.getByTestId("text-guidance-diff-title").textContent).toBe("What the vehicle holds");
    expect(within(screen.getByTestId("text-guidance-diff-ruleReference")).getByTestId("diff-added").textContent).toBe("jurisdiction_pack:jp_bvi_1");
    expect(screen.queryByTestId("text-guidance-diff-body")).toBeNull();
    expect(screen.getByTestId("text-guidance-unchanged-fields").textContent).toBe("Unchanged: Wording, Explanation, Linked glossary entries, Counsel comment");
  });

  it("edits every content field of a draft and saves them with the reason; the scope stays as it was", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-guidance-open-g_v3"));
    fireEvent.click(await screen.findByTestId("button-guidance-edit"));
    expect((screen.getByTestId("input-guidance-edit-title") as HTMLInputElement).value).toBe(V3.title);
    expect((screen.getByTestId("input-guidance-edit-glossary") as HTMLTextAreaElement).value).toBe("");
    const set = (name: string, value: string) => fireEvent.change(screen.getByTestId(`input-guidance-edit-${name}`), { target: { value } });
    set("title", "New title");
    set("body", "New wording.");
    set("why", "Because it matters.");
    set("example", "");
    set("rule", "disclosure_version:dv_1");
    set("glossary", "glossary.spv\nglossary.carry");
    set("counsel", "Checked by counsel.");
    fireEvent.change(screen.getByTestId("input-guidance-reason"), { target: { value: "full edit" } });
    expect((screen.getByTestId("button-guidance-approve") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-guidance-save"));
    await waitFor(() => expect(state.writes).toHaveLength(1));
    expect(state.writes[0]).toEqual({
      method: "PUT",
      url: "/api/admin/guidance/g_v3",
      body: {
        title: "New title",
        body: "New wording.",
        why: "Because it matters.",
        example: "",
        ruleReference: "disclosure_version:dv_1",
        glossaryKeys: ["glossary.spv", "glossary.carry"],
        counselComment: "Checked by counsel.",
        reason: "full edit",
      },
    });
  });

  it("keeps Approve off until a reason is given, then approves with that reason", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-guidance-open-g_v2"));
    const approve = await screen.findByTestId("button-guidance-approve");
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("button-guidance-retire") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-guidance-reason"), { target: { value: "checked against the catalogue" } });
    fireEvent.click(approve);
    await waitFor(() => expect(state.writes).toContainEqual({ method: "POST", url: "/api/admin/guidance/g_v2/approve", body: { reason: "checked against the catalogue" } }));
  });

  it("the first version says there is nothing before it, and writes the next version from it", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-guidance-open-g_v1"));
    await screen.findByTestId("text-guidance-no-previous");
    fireEvent.click(screen.getByTestId("button-guidance-next-version"));
    const key = (await screen.findByTestId("input-guidance-key")) as HTMLInputElement;
    expect(key.value).toBe(V1.key);
    expect(key.disabled).toBe(true);
    expect((screen.getByTestId("input-guidance-body") as HTMLTextAreaElement).value).toBe(V1.body);
    fireEvent.change(screen.getByTestId("input-guidance-body"), { target: { value: "New wording." } });
    fireEvent.change(screen.getByTestId("input-guidance-new-reason"), { target: { value: "owner asked" } });
    fireEvent.click(screen.getByTestId("button-guidance-create"));
    await waitFor(() => expect(state.writes).toHaveLength(1));
    expect(state.writes[0]).toMatchObject({ method: "POST", url: "/api/admin/guidance", body: { key: V1.key, audience: "all", language: "en", jurisdictionCode: null, body: "New wording.", reason: "owner asked" } });
  });

  it("saves the approver list as a list of user ids", async () => {
    mount();
    const box = (await screen.findByTestId("input-guidance-approvers")) as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toBe("usr_a"));
    expect((screen.getByTestId("button-guidance-approvers-save") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box, { target: { value: "usr_a\nusr_c" } });
    fireEvent.click(screen.getByTestId("button-guidance-approvers-save"));
    await waitFor(() => expect(state.writes).toContainEqual({ method: "PUT", url: "/api/admin/guidance/approvers", body: { userIds: ["usr_a", "usr_c"] } }));
  });

  it("shows the stale references, the keys still without wording, and apart from them the keys answered since", async () => {
    mount();
    expect((await screen.findByTestId("row-guidance-stale-g_ref")).textContent).toContain("The pack or disclosure it names is retired");
    expect(screen.getByTestId("row-guidance-missing-wizard.unknown.help.what").textContent).toContain("3");
    expect(screen.queryByTestId("row-guidance-missing-wizard.filled.help.what")).toBeNull();
    const resolved = screen.getByTestId("row-guidance-resolved-wizard.filled.help.what");
    expect(resolved.textContent).toContain("partner, fr, KY");
    expect(resolved.textContent).toContain("Version 1 (all, en, every jurisdiction)");
  });

  it("reads its explanatory paragraphs from admin guidance, and shows the unavailable literal when the reader fails", async () => {
    mount();
    await waitFor(() => expect(screen.getByTestId("text-page-description").textContent).toBe("Page description text."));
    expect(screen.getByTestId("text-guidance-draft-intro").textContent).toBe("Draft intro text.");
    expect(screen.getByTestId("text-guidance-approvers-intro").textContent).toBe("Approvers intro text.");
    cleanup();
    (queryClient as unknown as QueryClient).clear();
    state.guidanceFails = true;
    mount();
    await waitFor(() => expect(screen.getByTestId("text-page-description").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    expect(screen.getByTestId("text-guidance-draft-intro").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(screen.getByTestId("text-guidance-approvers-intro").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});

describe("W0-08 · wordDiff", () => {
  it("marks removed and added words and keeps the rest", () => {
    expect(wordDiff("a b c", "a x c")).toEqual([
      { kind: "same", text: "a " },
      { kind: "removed", text: "b" },
      { kind: "added", text: "x" },
      { kind: "same", text: " c" },
    ]);
    expect(wordDiff("same", "same")).toEqual([{ kind: "same", text: "same" }]);
  });
});
