/**
 * Collective registration W2 (2.6) — the application draft.
 *
 * The wizard autosaves to `localStorage` under a key that carries the signed-in
 * user's id, restores it with a "Resume where you left off" notice, clears it on a
 * successful submission, and every draft is cleared on sign-out so a shared
 * device never shows one person's answers to the next. Uploaded documents are
 * already stored server-side; the draft only holds their links and names.
 */
export const COLLECTIVE_APPLY_DRAFT_PREFIX = "capavate.collective.apply.";
export const COLLECTIVE_APPLY_DRAFT_VERSION = 2;

export type CollectiveApplyDraft<T> = {
  version: number;
  savedAt: string;
  step: number;
  form: T;
};

export function collectiveApplyDraftKey(userId: string): string {
  return `${COLLECTIVE_APPLY_DRAFT_PREFIX}${userId}`;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCollectiveApplyDraft<T>(userId: string): CollectiveApplyDraft<T> | null {
  const s = storage();
  if (!s || !userId) return null;
  try {
    const raw = s.getItem(collectiveApplyDraftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CollectiveApplyDraft<T>;
    if (!parsed || typeof parsed !== "object" || parsed.version !== COLLECTIVE_APPLY_DRAFT_VERSION || !parsed.form) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCollectiveApplyDraft<T>(userId: string, step: number, form: T): void {
  const s = storage();
  if (!s || !userId) return;
  try {
    const draft: CollectiveApplyDraft<T> = { version: COLLECTIVE_APPLY_DRAFT_VERSION, savedAt: new Date().toISOString(), step, form };
    s.setItem(collectiveApplyDraftKey(userId), JSON.stringify(draft));
  } catch {
    /* quota or privacy mode: the draft is a convenience, never a requirement */
  }
}

export function clearCollectiveApplyDraft(userId: string): void {
  const s = storage();
  if (!s || !userId) return;
  try { s.removeItem(collectiveApplyDraftKey(userId)); } catch { /* ignore */ }
}

/** Sign-out: every draft on this device goes, whoever it belonged to. */
export function clearAllCollectiveApplyDrafts(): void {
  const s = storage();
  if (!s) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i += 1) {
      const k = s.key(i);
      if (k && k.startsWith(COLLECTIVE_APPLY_DRAFT_PREFIX)) keys.push(k);
    }
    for (const k of keys) s.removeItem(k);
  } catch { /* ignore */ }
}
