/**
 * Collective registration W2 (2.6) — the application draft store and the sign-out sweep.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  COLLECTIVE_APPLY_DRAFT_PREFIX, COLLECTIVE_APPLY_DRAFT_VERSION, collectiveApplyDraftKey,
  loadCollectiveApplyDraft, saveCollectiveApplyDraft, clearCollectiveApplyDraft, clearAllCollectiveApplyDrafts,
} from "@/lib/collectiveApplyDraft";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

beforeEach(() => window.localStorage.clear());

describe("collectiveApplyDraft", () => {
  it("saves under a per-user key and restores step + form", () => {
    saveCollectiveApplyDraft("u_1", 3, { thesis: "t" });
    expect(window.localStorage.getItem(collectiveApplyDraftKey("u_1"))).toBeTruthy();
    const d = loadCollectiveApplyDraft<{ thesis: string }>("u_1");
    expect(d?.step).toBe(3);
    expect(d?.form.thesis).toBe("t");
    expect(d?.version).toBe(COLLECTIVE_APPLY_DRAFT_VERSION);
    expect(typeof d?.savedAt).toBe("string");
  });

  it("another user's draft is not visible, and an older version is ignored", () => {
    saveCollectiveApplyDraft("u_1", 2, { thesis: "mine" });
    expect(loadCollectiveApplyDraft("u_2")).toBeNull();
    window.localStorage.setItem(collectiveApplyDraftKey("u_3"), JSON.stringify({ version: 1, savedAt: "x", step: 2, form: { thesis: "old" } }));
    expect(loadCollectiveApplyDraft("u_3")).toBeNull();
    window.localStorage.setItem(collectiveApplyDraftKey("u_4"), "{not json");
    expect(loadCollectiveApplyDraft("u_4")).toBeNull();
  });

  it("clear removes one user's draft; clearAll removes every draft and nothing else", () => {
    saveCollectiveApplyDraft("u_1", 2, { a: 1 });
    saveCollectiveApplyDraft("u_2", 4, { a: 2 });
    window.localStorage.setItem("capavate.other.setting", "keep");
    clearCollectiveApplyDraft("u_1");
    expect(loadCollectiveApplyDraft("u_1")).toBeNull();
    expect(loadCollectiveApplyDraft("u_2")).not.toBeNull();
    clearAllCollectiveApplyDrafts();
    expect(loadCollectiveApplyDraft("u_2")).toBeNull();
    expect(window.localStorage.getItem("capavate.other.setting")).toBe("keep");
    expect(Object.keys(window.localStorage).filter((k) => k.startsWith(COLLECTIVE_APPLY_DRAFT_PREFIX))).toEqual([]);
  });

  it("an empty user id never reads or writes", () => {
    saveCollectiveApplyDraft("", 2, { a: 1 });
    expect(window.localStorage.length).toBe(0);
    expect(loadCollectiveApplyDraft("")).toBeNull();
  });

  it("sign-out in the app shell sweeps every draft (source pin)", () => {
    const src = readFileSync(resolve(__dirname, "../../components/AppShell.tsx"), "utf8");
    expect(src).toMatch(/clearAllCollectiveApplyDrafts\(\)/);
    const idx = src.indexOf("clearAllCollectiveApplyDrafts()");
    const around = src.slice(Math.max(0, idx - 600), idx);
    expect(around).toMatch(/handleSignOut/);
  });
});
