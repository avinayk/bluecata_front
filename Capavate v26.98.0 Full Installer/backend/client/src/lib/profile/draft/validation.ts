import { companyProfilePatchSchema } from "../types";

export type DraftSection = "contact" | "address" | "legal" | "ma";
export type DraftPatch = Partial<Record<DraftSection, Record<string, unknown>>>;
export type FieldErrors = Record<string, string>;

/** Normalization is an explicit blur/save action, never a keystroke transform.
 * This stricter browser policy does not redefine the frozen server schema. */
export function normalizeWebsite(value: string): { value: string; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return { value: "" };
  const invalid = { value: trimmed, error: "Enter a valid HTTP or HTTPS website without spaces or sign-in details." };
  if (/\s/.test(trimmed) || trimmed.includes("@") || trimmed.includes("\\")) return invalid;
  if (trimmed.startsWith("/") || /^https?:\/\/\//i.test(trimmed)) return invalid;
  const hasHttpScheme = /^https?:\/\//i.test(trimmed);
  const looksLikeScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  // A bare dotted hostname followed by a numeric port is not a URL scheme.
  const hasBareHostPort = /^[^:/?#]+\.[^:/?#]+:\d+(?:[/?#]|$)/.test(trimmed);
  if (looksLikeScheme && !hasHttpScheme && !hasBareHostPort) return invalid;
  try {
    const url = new URL(hasHttpScheme ? trimmed : `https://${trimmed}`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return invalid;
    const ipv6 = /^\[[0-9a-f:]+\]$/i.test(url.hostname);
    // URL parses international names to ASCII; validate the resulting DNS labels.
    const validDomain = url.hostname.length <= 253 && url.hostname.includes(".") &&
      url.hostname.split(".").every(label =>
        label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label));
    if (!ipv6 && !validDomain) return invalid;
    return { value: hasHttpScheme ? trimmed : `https://${trimmed}` };
  } catch { return invalid; }
}

export function validateDirtyPatch(patch: DraftPatch): FieldErrors {
  const errors: FieldErrors = {};
  const result = companyProfilePatchSchema.safeParse(patch);
  if (!result.success) for (const issue of result.error.issues) {
    const path = issue.path.join(".") || "_root";
    if (!(path in errors)) errors[path] = issue.message;
  }
  const website = patch.contact?.companyWebsiteUrl;
  if (typeof website === "string" && website) {
    const normalized = normalizeWebsite(website);
    if (normalized.error || normalized.value !== website) {
      errors["contact.companyWebsiteUrl"] = normalized.error ?? "Finish editing the website, then leave the field to use its HTTPS address.";
    }
  }
  return errors;
}

export function changedFields(previous: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !Object.is(previous[key], value)));
}
