/**
 * Partner Integration API hub · Wave 3 · the client reader of a company's access profile
 * (W3_INTERFACES section 2, Group B; route GET /api/companies/:id/access-profile, served by Group A).
 *
 *   useAccessProfile(companyId)   one of six readings of the server answer, each distinct:
 *
 *     loading       the first answer for this company is on its way.
 *     none          there is no company to ask about, or the server says this person is not a live member
 *                   of it (404, exactly as the Wave 1 notice route). Pages render as they do today.
 *     legacy        the company has no partner link and no profile row. Nothing changes anywhere.
 *     full          the company's effective profile is full (by its plan, by an administrator, or because
 *                   it has bought a membership directly). Pages render as they do today.
 *     network       the company's effective profile is network: the network offer of AM-API-46.
 *     unavailable   the profile could not be read: a 503, any other failure, a paused request or an answer
 *                   that is not the documented shape. It is never read as full.
 *
 * The reading is per company: the query key carries the company id, so one company's answer is never shown
 * for another. A failed read is not retried in the background; the founder reloads.
 */
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { PARTNER_INTAKE_ACCESS_SUBSCRIBE_HREF } from "@shared/partnerIntakeAccessCopy";

export type AccessProfileValue = "full" | "network";
export type AccessProfileSource = "partner_plan" | "intake_default" | "admin" | "legacy";

/** The facts of a readable answer. */
export interface AccessProfileFacts {
  baseProfile: AccessProfileValue;
  effectiveProfile: AccessProfileValue;
  source: AccessProfileSource;
  /** `canonical_paid` while a directly bought membership opens a network company; otherwise null. */
  overrideSource: "canonical_paid" | null;
  /** The display name of the partner that set the company up, or null when the answer carries none. */
  partnerName: string | null;
  version: number | null;
  /** Where the first action leads: the membership page. */
  subscribeHref: string;
}

export type AccessProfileReading =
  | { status: "loading" }
  | { status: "none" }
  | { status: "unavailable" }
  | ({ status: "legacy" } & AccessProfileFacts)
  | ({ status: "full" } & AccessProfileFacts)
  | ({ status: "network" } & AccessProfileFacts);

export function accessProfilePath(companyId: string): string {
  return `/api/companies/${encodeURIComponent(companyId)}/access-profile`;
}

export function accessProfileQueryKey(companyId: string): readonly unknown[] {
  return ["/api/companies", companyId, "access-profile"];
}

/**
 * Forget every cached access-profile answer, so the next render asks the server again. Called where a founder's
 * standing has just changed on this device (a membership bought on the Subscribe page or confirmed on the billing
 * return page; Wave 3 review B-MF-02): a network company that has just paid is effectively full on the server's
 * next read, and the locks must follow without a reload. Other changes (an administrator setting the profile, a
 * paid period ending) reach the page at its next mount after the 30-second freshness window; the platform does
 * not poll, and this reader follows that rule.
 */
export function invalidateAccessProfiles(client: { invalidateQueries: (filters: { predicate: (q: { queryKey: readonly unknown[] }) => boolean }) => unknown }): unknown {
  return client.invalidateQueries({ predicate: (q) => q.queryKey[0] === "/api/companies" && q.queryKey[2] === "access-profile" });
}

const PROFILES: readonly string[] = ["full", "network"];
const SOURCES: readonly string[] = ["partner_plan", "intake_default", "admin", "legacy"];

/** An address inside the founder pages of this site, or null: the answer never sends a founder elsewhere. */
function founderPath(value: unknown): string | null {
  return typeof value === "string" && /^\/founder\/[A-Za-z0-9/_-]*$/.test(value) ? value : null;
}

/**
 * The facts of an answer, or null when it is not the documented shape. Every field is checked, because an
 * answer that cannot be read in full is `unavailable` and never `full`.
 */
export function accessProfileFacts(answer: unknown): AccessProfileFacts | null {
  if (typeof answer !== "object" || answer === null) return null;
  const a = answer as Record<string, unknown>;
  if (a.ok !== true) return null;
  if (typeof a.baseProfile !== "string" || !PROFILES.includes(a.baseProfile)) return null;
  if (typeof a.effectiveProfile !== "string" || !PROFILES.includes(a.effectiveProfile)) return null;
  if (typeof a.source !== "string" || !SOURCES.includes(a.source)) return null;
  if (a.overrideSource !== null && a.overrideSource !== "canonical_paid") return null;
  if (a.partnerName !== null && typeof a.partnerName !== "string") return null;
  if (a.version !== null && !(typeof a.version === "number" && Number.isInteger(a.version))) return null;
  if (!Array.isArray(a.actions)) return null;
  /* A full base is always effectively full, and a legacy company is always full: an answer that says
     otherwise contradicts itself and is not acted on. */
  if (a.baseProfile === "full" && a.effectiveProfile !== "full") return null;
  if (a.source === "legacy" && a.effectiveProfile !== "full") return null;
  const subscribe = a.actions.find(
    (x): x is Record<string, unknown> => typeof x === "object" && x !== null && (x as Record<string, unknown>).kind === "subscribe",
  );
  const partner = typeof a.partnerName === "string" ? a.partnerName.trim() : "";
  return {
    baseProfile: a.baseProfile as AccessProfileValue,
    effectiveProfile: a.effectiveProfile as AccessProfileValue,
    source: a.source as AccessProfileSource,
    overrideSource: a.overrideSource as "canonical_paid" | null,
    partnerName: partner || null,
    version: a.version as number | null,
    subscribeHref: founderPath(subscribe?.href) ?? PARTNER_INTAKE_ACCESS_SUBSCRIBE_HREF,
  };
}

/** The reading of a settled answer: `legacy` by its source, otherwise by the effective profile. */
export function accessProfileReading(answer: unknown): AccessProfileReading {
  const facts = accessProfileFacts(answer);
  if (!facts) return { status: "unavailable" };
  if (facts.source === "legacy") return { status: "legacy", ...facts };
  return { status: facts.effectiveProfile, ...facts };
}

/** The access profile of a company. No request is made without a company. */
export function useAccessProfile(companyId: string | null | undefined): AccessProfileReading {
  const id = companyId ?? "";
  const q = useQuery<unknown>({
    queryKey: accessProfileQueryKey(id),
    enabled: !!id,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => (await apiRequest("GET", accessProfilePath(id))).json(),
  });
  if (!id) return { status: "none" };
  /* The failure is read before the data: a refetch that failed must not leave an older answer standing. */
  if (q.isError) {
    return q.error instanceof ApiError && q.error.status === 404 ? { status: "none" } : { status: "unavailable" };
  }
  if (q.isPending) {
    /* A request the browser has paused (offline) is not on its way; the profile is not known. */
    return q.fetchStatus === "paused" ? { status: "unavailable" } : { status: "loading" };
  }
  return accessProfileReading(q.data);
}

/** True only for a company on the network offer. */
export function isNetworkReading(reading: AccessProfileReading): reading is { status: "network" } & AccessProfileFacts {
  return reading.status === "network";
}
