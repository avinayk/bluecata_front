/**
 * RL2779 W-9 (owner decision D-7) — keep the founder's round while they pay.
 *
 * "Free to build the Formation round; the paywall hits when the founder wants to
 *  SAVE/REGISTER the Formation round." When POST /api/rounds answers 402
 * SUBSCRIPTION_REQUIRED, the wizard writes everything the founder typed here, sends
 * them to the subscribe page, and restores it when they come back (?resume=1).
 *
 * WHAT IS STORED: the wizard's own state (form, step, initial shareholders, add-on
 * selections, term-sheet choice …) as a JSON payload the wizard owns. WHAT IS NEVER
 * STORED: the attestation (signed name / acceptance). The founder signs again before
 * the round is re-sent — a signature is given for a submission, not carried across
 * a payment.
 *
 * WHERE: sessionStorage AND localStorage under
 *   capavate.roundDraft.<userId>.<companyId>
 * (session survives a same-tab redirect; local survives the payment page opening in
 * a new tab). Plus a marker capavate.resumeAfterBilling that tells the subscribe
 * page / billing return page where to send the founder afterwards.
 *
 * VALIDATION on restore: schemaVersion, companyId and actorUserId must match the
 * session. A mismatch, corrupt JSON or a wrong shape is DISCARDED (both copies) and
 * reported so the wizard can say so — never silently half-restored. A full storage
 * (quota) on save is reported too, so the paywall dialog can warn that the draft
 * will not be kept. The draft is cleared after a successful registration.
 */

export const ROUND_DRAFT_SCHEMA_VERSION = 1;
export const RESUME_MARKER_KEY = "capavate.resumeAfterBilling";
export const RESUME_PATH = "/founder/rounds/new?resume=1";

export function roundDraftKey(userId: string, companyId: string): string {
  return `capavate.roundDraft.${userId}.${companyId}`;
}

export interface RoundDraftEnvelope<P = Record<string, unknown>> {
  schemaVersion: number;
  companyId: string;
  actorUserId: string;
  savedAt: string;
  payload: P;
}

export type SaveResult = { ok: true; stores: Array<"session" | "local"> } | { ok: false; reason: "quota" | "unavailable" };

export type LoadResult<P> =
  | { status: "none" }
  | { status: "ok"; draft: RoundDraftEnvelope<P> }
  | { status: "discarded"; reason: "corrupt" | "schema" | "mismatch" };

type StoreName = "session" | "local";

function store(name: StoreName): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return name === "session" ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function isQuotaError(err: unknown): boolean {
  const e = err as { name?: string; code?: number } | null;
  return !!e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014);
}

function writeBoth(key: string, value: string): SaveResult {
  const ok: StoreName[] = [];
  let quota = false;
  for (const name of ["session", "local"] as const) {
    const s = store(name);
    if (!s) continue;
    try {
      s.setItem(key, value);
      ok.push(name);
    } catch (err) {
      if (isQuotaError(err)) quota = true;
      /* RL2779 integration (Sol post-build SOL-03): a store that refused THIS write must not keep
         an OLDER copy under the same key, or a later read could prefer stale answers over the
         copy that was actually saved. Remove it; the other store carries the current value. */
      try { s.removeItem(key); } catch { /* nothing to do */ }
    }
  }
  if (ok.length) return { ok: true, stores: ok };
  return { ok: false, reason: quota ? "quota" : "unavailable" };
}

function removeBoth(key: string): void {
  for (const name of ["session", "local"] as const) {
    try { store(name)?.removeItem(key); } catch { /* nothing to do */ }
  }
}

function readFirst(key: string): string | null {
  for (const name of ["session", "local"] as const) {
    try {
      const v = store(name)?.getItem(key);
      if (v != null) return v;
    } catch { /* try the next store */ }
  }
  return null;
}

/** RL2779 integration (SOL-03): when BOTH stores hold a parseable envelope, the newer `savedAt`
 *  wins regardless of which store it sits in; an unparseable copy never wins over a parseable one. */
function readNewestEnvelope(key: string): string | null {
  let best: { raw: string; at: number } | null = null;
  let fallback: string | null = null;
  for (const name of ["session", "local"] as const) {
    let raw: string | null | undefined;
    try { raw = store(name)?.getItem(key); } catch { continue; }
    if (raw == null) continue;
    let at = Number.NaN;
    try {
      const parsed = JSON.parse(raw);
      at = parsed && typeof parsed === "object" && typeof parsed.savedAt === "string" ? Date.parse(parsed.savedAt) : Number.NaN;
    } catch { /* unparseable: only a last resort, so the caller can report "corrupt" */ }
    if (Number.isFinite(at)) {
      if (!best || at > best.at) best = { raw, at };
    } else if (fallback == null) {
      fallback = raw;
    }
  }
  return best ? best.raw : fallback;
}

export function saveRoundDraft<P>(input: { userId: string; companyId: string; payload: P; now?: Date }): SaveResult {
  if (!input.userId || !input.companyId) return { ok: false, reason: "unavailable" };
  const env: RoundDraftEnvelope<P> = {
    schemaVersion: ROUND_DRAFT_SCHEMA_VERSION,
    companyId: input.companyId,
    actorUserId: input.userId,
    savedAt: (input.now ?? new Date()).toISOString(),
    payload: input.payload,
  };
  let json: string;
  try {
    json = JSON.stringify(env);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  const key = roundDraftKey(input.userId, input.companyId);
  const res = writeBoth(key, json);
  /* A half-written pair (one store full) is fine: the refusing store's stale copy is removed
     by writeBoth and restore reads the newest valid copy. A total failure leaves nothing
     behind that could be restored later by mistake. */
  if (!res.ok) removeBoth(key);
  return res;
}

export function loadRoundDraft<P = Record<string, unknown>>(input: { userId: string; companyId: string }): LoadResult<P> {
  if (!input.userId || !input.companyId) return { status: "none" };
  const key = roundDraftKey(input.userId, input.companyId);
  const raw = readNewestEnvelope(key);
  if (raw == null) return { status: "none" };
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    removeBoth(key);
    return { status: "discarded", reason: "corrupt" };
  }
  if (!parsed || typeof parsed !== "object" || typeof parsed.payload !== "object" || parsed.payload === null || Array.isArray(parsed.payload)) {
    removeBoth(key);
    return { status: "discarded", reason: "corrupt" };
  }
  if (parsed.schemaVersion !== ROUND_DRAFT_SCHEMA_VERSION) {
    removeBoth(key);
    return { status: "discarded", reason: "schema" };
  }
  if (parsed.companyId !== input.companyId || parsed.actorUserId !== input.userId) {
    removeBoth(key);
    return { status: "discarded", reason: "mismatch" };
  }
  return { status: "ok", draft: parsed as RoundDraftEnvelope<P> };
}

export function clearRoundDraft(input: { userId: string; companyId: string }): void {
  if (!input.userId || !input.companyId) return;
  removeBoth(roundDraftKey(input.userId, input.companyId));
}

/* ───────────────────────── resume marker ───────────────────────── */

export interface ResumeMarker {
  path: string;
  companyId: string;
  actorUserId: string;
}

export function writeResumeMarker(input: { userId: string; companyId: string; path?: string }): SaveResult {
  const m: ResumeMarker = { path: input.path ?? RESUME_PATH, companyId: input.companyId, actorUserId: input.userId };
  return writeBoth(RESUME_MARKER_KEY, JSON.stringify(m));
}

export function clearResumeMarker(): void {
  removeBoth(RESUME_MARKER_KEY);
}

/** Is this a same-origin path under /founder/? Rejects absolute URLs, protocol-
 *  relative `//host`, backslash tricks and anything outside the founder area. */
export function isSafeFounderPath(path: unknown, origin?: string): path is string {
  if (typeof path !== "string" || !path.startsWith("/founder/")) return false;
  if (path.startsWith("//") || path.includes("\\")) return false;
  try {
    const base = origin ?? (typeof window !== "undefined" ? window.location.origin : "http://localhost");
    const u = new URL(path, base);
    return u.origin === new URL(base).origin && u.pathname.startsWith("/founder/");
  } catch {
    return false;
  }
}

/**
 * Where to go after billing succeeds. Returns the marker path ONLY when it is a safe
 * same-origin /founder/ path AND the marker's company and user match the session;
 * otherwise null (the caller keeps today's destination). Once the session is known
 * the marker is consumed either way so it cannot redirect a later, unrelated payment.
 */
export function consumeResumeTarget(session: { userId: string | null | undefined; companyId: string | null | undefined }): string | null {
  const raw = readFirst(RESUME_MARKER_KEY);
  if (raw == null) return null;
  /* Session not known yet → leave the marker for a later call. */
  if (!session.userId || !session.companyId) return null;
  clearResumeMarker();
  let m: any;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  if (m.companyId !== session.companyId || m.actorUserId !== session.userId) return null;
  if (!isSafeFounderPath(m.path)) return null;
  return m.path;
}
