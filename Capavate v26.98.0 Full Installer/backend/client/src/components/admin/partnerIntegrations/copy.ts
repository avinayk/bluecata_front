/**
 * Partner API hub · Wave 1 · Group C — the wording reader of the Partner integrations admin pages.
 *
 * Every sentence on these pages is a guidance record under `partner_intake.admin.<page>.<control>`
 * (addendum 4.7): the record's title is the control's label and its body is the help. The approved
 * record is read through the guidance reader (`GET /api/guidance`); while no approved record can be
 * read (loading, not approved, unreadable) the seeded wording of the same record is shown
 * (`adminCopy.generated.ts`, written by the seed build from the same item files as migration 0306),
 * so no component holds a second copy of a sentence.
 *
 * Wave 2 adds the records of the sponsorship and delivery controls (`adminCopy.apiW2.generated.ts`,
 * migration 0308). They are read by the same reader, in further parts of at most 200 keys each.
 *
 * Wave 3 adds the records of the access profile panel, the Network count and the Network badge
 * (`adminCopy.apiW3.generated.ts`, migration 0310), read the same way; and the intake partner billing records
 * (`adminCopy.partnerBilling.generated.ts`, migration 0315: instalments, weekly statements, the partner referral
 * discount and the plan display figures), read the same way.
 */
import { useMemo } from "react";
import { interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { PARTNER_INTAKE_ADMIN_SEED } from "./adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "./adminCopy.apiW2.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "./adminCopy.apiW3.generated";
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "./adminCopy.partnerBilling.generated";
import { PARTNER_INTAKE_ADMIN_SEED_WAVE_C } from "./adminCopy.waveC.generated";

export const ADMIN_COPY_PREFIX = "partner_intake.admin.";

type Vars = Readonly<Record<string, string | number>>;

/** The guidance reader answers at most 200 keys per read, so the page's keys are read in three fixed parts. */
const ALL_KEYS: readonly string[] = Object.keys(PARTNER_INTAKE_ADMIN_SEED).sort();
const PART = Math.ceil(ALL_KEYS.length / 3);
const KEYS_A = ALL_KEYS.slice(0, PART);
const KEYS_B = ALL_KEYS.slice(PART, PART * 2);
const KEYS_C = ALL_KEYS.slice(PART * 2);

/** The reader's limit of keys per read. */
const READ_MAX = 200;
/** The Wave 2 records, in as many parts as the limit needs; the list is fixed when the module loads. */
const W2_KEYS: readonly string[] = Object.keys(PARTNER_INTAKE_ADMIN_SEED_W2).filter(key => !(key in PARTNER_INTAKE_ADMIN_SEED_WAVE_C)).sort();
const W2_PARTS: ReadonlyArray<readonly string[]> = Array.from(
  { length: Math.ceil(W2_KEYS.length / READ_MAX) },
  (_, i) => W2_KEYS.slice(i * READ_MAX, (i + 1) * READ_MAX),
);
/** The Wave 3 records, in parts of the same size; fixed when the module loads. */
const W3_KEYS: readonly string[] = Object.keys(PARTNER_INTAKE_ADMIN_SEED_W3).sort();
const W3_PARTS: ReadonlyArray<readonly string[]> = Array.from(
  { length: Math.ceil(W3_KEYS.length / READ_MAX) },
  (_, i) => W3_KEYS.slice(i * READ_MAX, (i + 1) * READ_MAX),
);
/** The intake partner billing records (0315), in parts of the same size; fixed when the module loads. */
const PB_KEYS: readonly string[] = Object.keys(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING).sort();
const PB_PARTS: ReadonlyArray<readonly string[]> = Array.from(
  { length: Math.ceil(PB_KEYS.length / READ_MAX) },
  (_, i) => PB_KEYS.slice(i * READ_MAX, (i + 1) * READ_MAX),
);
/** Every part read after the three Wave 1 parts, in a fixed order. */
const WC_KEYS = Object.keys(PARTNER_INTAKE_ADMIN_SEED_WAVE_C).sort();
const LATER_PARTS: ReadonlyArray<readonly string[]> = [...W2_PARTS, ...W3_PARTS, ...PB_PARTS, WC_KEYS];

export interface AdminCopy {
  /** The record's title: a control's label. A record without a title answers its body. */
  t: (key: string, vars?: Vars) => string;
  /** The record's body: the help text, or the sentence itself. */
  b: (key: string, vars?: Vars) => string;
  /** True when the record exists (seeded or approved), so a caller can pick a specific sentence over a general one. */
  has: (key: string) => boolean;
}

function approved(parts: readonly GuidanceResult[], full: string) {
  for (const g of parts) {
    if (g.status !== "ready") continue;
    const r = g.records[full];
    if (r) return r;
  }
  return undefined;
}

/** The reader over one or more guidance reads: an approved record first, the seeded wording of the same record otherwise.
 *  The seeded wording is looked up in the LATEST wave first, because a later wave may seed a new version of an earlier
 *  record (intake partner billing seeds version 2 of `plans.invoice_policy`, A-WN-10), and the newer words are the ones
 *  the page must show until the approved record is readable (post-build review A-14). */
function copyOver(parts: readonly GuidanceResult[]): AdminCopy {
  const seeded = (full: string) =>
    Object.prototype.hasOwnProperty.call(PARTNER_INTAKE_ADMIN_SEED_WAVE_C, full) ? PARTNER_INTAKE_ADMIN_SEED_WAVE_C[full]
      : Object.prototype.hasOwnProperty.call(PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING, full) ? PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING[full]
      : Object.prototype.hasOwnProperty.call(PARTNER_INTAKE_ADMIN_SEED_W3, full) ? PARTNER_INTAKE_ADMIN_SEED_W3[full]
        : Object.prototype.hasOwnProperty.call(PARTNER_INTAKE_ADMIN_SEED_W2, full) ? PARTNER_INTAKE_ADMIN_SEED_W2[full]
          : Object.prototype.hasOwnProperty.call(PARTNER_INTAKE_ADMIN_SEED, full) ? PARTNER_INTAKE_ADMIN_SEED[full]
            : undefined;
  const body = (key: string, vars?: Vars) => {
    const full = ADMIN_COPY_PREFIX + key;
    return interpolate(approved(parts, full)?.body ?? seeded(full)?.body ?? "", vars);
  };
  const title = (key: string, vars?: Vars) => {
    const full = ADMIN_COPY_PREFIX + key;
    const rec = approved(parts, full);
    if (rec) return interpolate(rec.title ?? rec.body, vars);
    const seed = seeded(full);
    return interpolate(seed ? (seed.title ?? seed.body) : "", vars);
  };
  const has = (key: string) => {
    const full = ADMIN_COPY_PREFIX + key;
    return approved(parts, full) !== undefined || seeded(full) !== undefined;
  };
  return { t: title, b: body, has };
}

export function useAdminCopy(): AdminCopy {
  const a = useGuidance(KEYS_A);
  const b = useGuidance(KEYS_B);
  const c = useGuidance(KEYS_C);
  // The Wave 2, Wave 3 and intake partner billing parts: the same number of reads on every render, because the list is a module constant.
  const more = LATER_PARTS.map((keys) => useGuidance(keys)); // eslint-disable-line react-hooks/rules-of-hooks
  const moreSignature = more.flatMap((g) => [g.status, g.records]);
  // The reads change identity only when their status or records change.
  return useMemo<AdminCopy>(() => copyOver([a, b, c, ...more]), [a.status, a.records, b.status, b.records, c.status, c.records, ...moreSignature]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * The same reader for a part of another admin page (the dashboard's two intake figures, the
 * company list's Intake badge and filter): one read of the few records that part names, so an
 * existing page does not read this page tree's whole set. `fullKeys` is a module-level list.
 */
export function useAdminCopyOf(fullKeys: readonly string[]): AdminCopy {
  const g = useGuidance(fullKeys);
  return useMemo<AdminCopy>(() => copyOver([g]), [g.status, g.records]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * The part of a record name a stored value becomes: lower case, with every run of other characters as
 * one underscore. `intake_partner.create` is `intake_partner_create`; `POST /companies` is `post_companies`.
 */
export function storedPart(stored: string): string {
  return stored.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/**
 * The plain name of a value the server stored (an action, an operation, a hold reason, a mail mode):
 * the body of the record `key`. A value that has no record is shown as it was stored, so nothing is hidden.
 */
export function storedName(c: AdminCopy, key: string, stored: string): string {
  return c.has(key) ? c.b(key) : stored;
}
