import { validateDirtyPatch, type DraftPatch, type DraftSection, type FieldErrors } from "./validation";

type Entry = { value: unknown; revision: number };
export type SaveResult = { ok: boolean; revision: number };
export interface SaveSnapshot {
  revision: number;
  dirty: boolean;
  saving: boolean;
  failed: boolean;
  errors: FieldErrors;
  savedAt: Date | null;
}
export interface SaveCallbacks {
  send: (companyId: string, patch: DraftPatch & { final?: boolean }) => Promise<unknown>;
  persisted: (companyId: string) => void;
  failed: () => void;
}

/** A per-mounted-company editing queue. SQLite remains canonical; this object
 * holds unsaved field values only, and cannot authorize a different company. */
export class OrderedProfileSave {
  private entries = new Map<string, Entry>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<SaveResult> | null = null;
  private listeners = new Set<() => void>();
  private active = true;
  private generation = 0;
  private serverErrors: FieldErrors = {};
  private failed = false;
  private revision = 0;
  private savedAt: Date | null;
  constructor(readonly companyId: string, savedAt: string, private callbacks: SaveCallbacks) {
    const date = new Date(savedAt);
    this.savedAt = Number.isFinite(date.getTime()) ? date : null;
  }
  updateCallbacks(callbacks: SaveCallbacks) { this.callbacks = callbacks; }
  attach(listener: () => void) {
    this.active = true; this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener); this.active = false; this.generation++;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
    };
  }
  isCurrent(revision: number) { return this.active && this.revision === revision && !this.entries.size && !this.inFlight; }
  getRevision() { return this.revision; }
  isActive() { return this.active; }
  pendingPatch(): DraftPatch {
    const patch: DraftPatch = {};
    for (const [path, entry] of this.entries) {
      const [section, field] = path.split(".") as [DraftSection, string];
      (patch[section] ??= {})[field] = entry.value;
    }
    return patch;
  }
  snapshot(): SaveSnapshot {
    return { revision: this.revision, dirty: this.entries.size > 0, saving: !!this.inFlight,
      failed: this.failed, errors: { ...validateDirtyPatch(this.pendingPatch()), ...this.serverErrors }, savedAt: this.savedAt };
  }
  private publish() { if (this.active) this.listeners.forEach(listener => listener()); }
  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.active && !this.failed && !Object.keys(this.serverErrors).length) void this.flush(false, false);
    }, 800);
  }
  change(patch: DraftPatch) {
    if (!this.active || !Object.values(patch).some(fields => fields && Object.keys(fields).length)) return;
    this.revision++;
    for (const [section, fields] of Object.entries(patch)) for (const [field, value] of Object.entries(fields ?? {})) {
      const path = `${section}.${field}`;
      this.entries.set(path, { value, revision: this.revision });
      delete this.serverErrors[path];
    }
    this.failed = false; this.schedule(); this.publish();
  }
  async flush(final = false, explicit = true): Promise<SaveResult> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    while (this.inFlight) {
      const result = await this.inFlight;
      if (!result.ok || !this.active) return { ok: false, revision: this.revision };
    }
    if (!this.active) return { ok: false, revision: this.revision };
    if (explicit) { this.failed = false; this.serverErrors = {}; }
    const patch = this.pendingPatch();
    if (Object.keys(validateDirtyPatch(patch)).length || Object.keys(this.serverErrors).length) {
      this.publish(); return { ok: false, revision: this.revision };
    }
    if (!this.entries.size && !final) return { ok: true, revision: this.revision };
    const revision = this.revision, generation = this.generation;
    const callbacks = this.callbacks;
    const task = Promise.resolve().then(() => callbacks.send(this.companyId, { ...patch, ...(final ? { final: true } : {}) }))
      .then(() => {
        // Even a late result invalidates only the captured company's queries.
        callbacks.persisted(this.companyId);
        if (!this.active || generation !== this.generation) return { ok: false, revision };
        for (const [path, entry] of this.entries) if (entry.revision <= revision) this.entries.delete(path);
        this.savedAt = new Date(); this.failed = false; this.serverErrors = {};
        return { ok: true, revision };
      }, (error: unknown) => {
        if (this.active && generation === this.generation) {
          const payload = (error as { payload?: { error?: unknown; errors?: unknown } })?.payload;
          const errors = payload?.errors;
          if (payload?.error === "VALIDATION_FAILED" && errors && typeof errors === "object" && !Array.isArray(errors)) {
            this.serverErrors = Object.fromEntries(Object.entries(errors).filter(([, value]) => typeof value === "string")) as FieldErrors;
          } else {
            this.failed = true; callbacks.failed();
          }
        }
        return { ok: false, revision };
      }).finally(() => {
        if (this.inFlight === task) this.inFlight = null;
        this.publish();
        if (this.active && generation === this.generation && this.entries.size &&
          !this.failed && !Object.keys(this.serverErrors).length) this.schedule();
      });
    this.inFlight = task; this.publish();
    return task;
  }
}
