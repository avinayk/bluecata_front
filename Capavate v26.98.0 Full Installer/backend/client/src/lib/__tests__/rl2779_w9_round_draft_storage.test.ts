// @vitest-environment jsdom
/**
 * RL2779 W-9 — the round draft kept while the founder subscribes, and the resume
 * marker read by the subscribe / billing-return pages.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  saveRoundDraft,
  loadRoundDraft,
  clearRoundDraft,
  roundDraftKey,
  writeResumeMarker,
  consumeResumeTarget,
  isSafeFounderPath,
  RESUME_MARKER_KEY,
  RESUME_PATH,
  ROUND_DRAFT_SCHEMA_VERSION,
} from "../roundDraftStorage";
import { destinationForCompany, FORMATION_WIZARD_PATH, FORMATION_FREE_BANNER, companyHasAccess } from "../formationEntry";

const U = "u_w9";
const C = "co_w9";

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("round draft — save / load / clear", () => {
  it("writes BOTH stores under capavate.roundDraft.<userId>.<companyId> with the envelope", () => {
    const r = saveRoundDraft({ userId: U, companyId: C, payload: { step: 5, form: { name: "Formation" } } });
    expect(r).toEqual({ ok: true, stores: ["session", "local"] });
    expect(roundDraftKey(U, C)).toBe("capavate.roundDraft.u_w9.co_w9");
    for (const s of [window.sessionStorage, window.localStorage]) {
      const env = JSON.parse(s.getItem(roundDraftKey(U, C))!);
      expect(env).toMatchObject({ schemaVersion: ROUND_DRAFT_SCHEMA_VERSION, companyId: C, actorUserId: U, payload: { step: 5 } });
      expect(typeof env.savedAt).toBe("string");
    }
    const l = loadRoundDraft({ userId: U, companyId: C });
    expect(l.status).toBe("ok");
    clearRoundDraft({ userId: U, companyId: C });
    expect(loadRoundDraft({ userId: U, companyId: C })).toEqual({ status: "none" });
  });

  it("restores from localStorage when the tab's sessionStorage is gone (payment opened a new tab)", () => {
    saveRoundDraft({ userId: U, companyId: C, payload: { step: 2 } });
    window.sessionStorage.clear();
    expect(loadRoundDraft({ userId: U, companyId: C })).toMatchObject({ status: "ok", draft: { payload: { step: 2 } } });
  });

  it("corrupt JSON → discarded (both copies) with reason corrupt", () => {
    window.sessionStorage.setItem(roundDraftKey(U, C), "{not json");
    window.localStorage.setItem(roundDraftKey(U, C), "{not json");
    expect(loadRoundDraft({ userId: U, companyId: C })).toEqual({ status: "discarded", reason: "corrupt" });
    expect(window.sessionStorage.getItem(roundDraftKey(U, C))).toBeNull();
    expect(window.localStorage.getItem(roundDraftKey(U, C))).toBeNull();
  });

  it("wrong schemaVersion → discarded (schema); envelope for another company/user → discarded (mismatch)", () => {
    window.localStorage.setItem(roundDraftKey(U, C), JSON.stringify({ schemaVersion: 99, companyId: C, actorUserId: U, savedAt: "x", payload: {} }));
    expect(loadRoundDraft({ userId: U, companyId: C })).toEqual({ status: "discarded", reason: "schema" });
    window.localStorage.setItem(roundDraftKey(U, C), JSON.stringify({ schemaVersion: 1, companyId: "co_other", actorUserId: U, savedAt: "x", payload: {} }));
    expect(loadRoundDraft({ userId: U, companyId: C })).toEqual({ status: "discarded", reason: "mismatch" });
    window.localStorage.setItem(roundDraftKey(U, C), JSON.stringify({ schemaVersion: 1, companyId: C, actorUserId: "u_other", savedAt: "x", payload: {} }));
    expect(loadRoundDraft({ userId: U, companyId: C })).toEqual({ status: "discarded", reason: "mismatch" });
  });

  it("company switch: a draft saved for company A is not visible from company B", () => {
    saveRoundDraft({ userId: U, companyId: "co_A", payload: { step: 3 } });
    expect(loadRoundDraft({ userId: U, companyId: "co_B" })).toEqual({ status: "none" });
    expect(loadRoundDraft({ userId: U, companyId: "co_A" }).status).toBe("ok");
  });

  it("quota exceeded in both stores → { ok:false, reason:'quota' } and nothing is left behind", () => {
    const quota = Object.assign(new Error("full"), { name: "QuotaExceededError" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw quota; });
    expect(saveRoundDraft({ userId: U, companyId: C, payload: { step: 1 } })).toEqual({ ok: false, reason: "quota" });
    vi.restoreAllMocks();
    expect(loadRoundDraft({ userId: U, companyId: C })).toEqual({ status: "none" });
  });

  it("SOL-03 (integration): one store refuses the NEW write while the other accepts it → restore returns the new answers, never the stale copy", () => {
    expect(saveRoundDraft({ userId: U, companyId: C, payload: { minTicket: "10" }, now: new Date("2026-11-03T10:00:00Z") }).ok).toBe(true);
    const quota = Object.assign(new Error("full"), { name: "QuotaExceededError" });
    const realSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (this === window.sessionStorage) throw quota;
      return realSet.call(this, k, v);
    });
    expect(saveRoundDraft({ userId: U, companyId: C, payload: { minTicket: "20" }, now: new Date("2026-11-03T10:05:00Z") })).toEqual({ ok: true, stores: ["local"] });
    vi.restoreAllMocks();
    expect(window.sessionStorage.getItem(roundDraftKey(U, C))).toBeNull();
    const r = loadRoundDraft<{ minTicket: string }>({ userId: U, companyId: C });
    expect(r.status).toBe("ok");
    expect((r as any).draft.payload.minTicket).toBe("20");
  });

  it("SOL-03 (integration): when both stores hold a valid envelope the newer savedAt wins, whichever store it is in", () => {
    const env = (at: string, v: string) => JSON.stringify({ schemaVersion: ROUND_DRAFT_SCHEMA_VERSION, companyId: C, actorUserId: U, savedAt: at, payload: { v } });
    window.sessionStorage.setItem(roundDraftKey(U, C), env("2026-11-03T09:00:00Z", "old"));
    window.localStorage.setItem(roundDraftKey(U, C), env("2026-11-03T09:30:00Z", "new"));
    expect((loadRoundDraft<{ v: string }>({ userId: U, companyId: C }) as any).draft.payload.v).toBe("new");
    window.sessionStorage.setItem(roundDraftKey(U, C), "{not json");
    expect((loadRoundDraft<{ v: string }>({ userId: U, companyId: C }) as any).draft.payload.v).toBe("new");
  });

  it("no user or company → nothing saved", () => {
    expect(saveRoundDraft({ userId: "", companyId: C, payload: {} })).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("resume marker", () => {
  it("returns the path when user + company match and it is a safe /founder/ path; consumes it", () => {
    writeResumeMarker({ userId: U, companyId: C });
    expect(JSON.parse(window.localStorage.getItem(RESUME_MARKER_KEY)!)).toEqual({ path: RESUME_PATH, companyId: C, actorUserId: U });
    expect(consumeResumeTarget({ userId: U, companyId: C })).toBe("/founder/rounds/new?resume=1");
    expect(consumeResumeTarget({ userId: U, companyId: C })).toBeNull();
  });

  it("keeps the marker while the session is still unknown", () => {
    writeResumeMarker({ userId: U, companyId: C });
    expect(consumeResumeTarget({ userId: undefined, companyId: C })).toBeNull();
    expect(consumeResumeTarget({ userId: U, companyId: C })).toBe(RESUME_PATH);
  });

  it("another company or user → null (dashboard as today), and the marker is consumed", () => {
    writeResumeMarker({ userId: U, companyId: C });
    expect(consumeResumeTarget({ userId: U, companyId: "co_switched" })).toBeNull();
    expect(window.localStorage.getItem(RESUME_MARKER_KEY)).toBeNull();
    writeResumeMarker({ userId: U, companyId: C });
    expect(consumeResumeTarget({ userId: "u_someone_else", companyId: C })).toBeNull();
  });

  it("rejects off-origin, protocol-relative, backslash and non-founder paths", () => {
    for (const bad of ["https://evil.example/founder/x", "//evil.example/founder/x", "/founder\\..\\admin", "/admin/users", "founder/rounds", "/founderx/a", 42]) {
      expect(isSafeFounderPath(bad)).toBe(false);
    }
    expect(isSafeFounderPath("/founder/rounds/new?resume=1")).toBe(true);
    window.localStorage.setItem(RESUME_MARKER_KEY, JSON.stringify({ path: "//evil.example/founder/x", companyId: C, actorUserId: U }));
    expect(consumeResumeTarget({ userId: U, companyId: C })).toBeNull();
    window.localStorage.setItem(RESUME_MARKER_KEY, "{corrupt");
    expect(consumeResumeTarget({ userId: U, companyId: C })).toBeNull();
  });
});

describe("fresh company lands in the Formation wizard", () => {
  it("no access → the free Formation wizard; access → dashboard", () => {
    expect(destinationForCompany(false)).toBe("/founder/rounds/new?type=foundation");
    expect(FORMATION_WIZARD_PATH).toBe("/founder/rounds/new?type=foundation");
    expect(destinationForCompany(true)).toBe("/founder/dashboard");
    expect(FORMATION_FREE_BANNER).toBe("Build your Formation round for free; you pay when you register it.");
  });

  it("companyHasAccess reads standing.hasAccess; any failure is 'no access'", async () => {
    const mk = (status: number, body: unknown) => ({ ok: status < 300, status, statusText: String(status), text: async () => JSON.stringify(body), json: async () => body, clone() { return this; } });
    vi.stubGlobal("fetch", vi.fn(async () => mk(200, { standing: { hasAccess: true } })));
    expect(await companyHasAccess("co_1")).toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => mk(200, { standing: { hasAccess: false }, subscriptionStatus: "active" })));
    expect(await companyHasAccess("co_1")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => mk(500, { ok: false })));
    expect(await companyHasAccess("co_1")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await companyHasAccess("co_1")).toBe(false);
  });
});
