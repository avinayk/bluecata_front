/**
 * Invitation-expiry choices shared by every client dialog.
 *
 * RL2780 W-E (A3 / D-6): "Never expires" is gone. Every invitation has an
 * expiry; the default is 14 days and a founder can pick any whole number of
 * days from 1 to 3650. The authoritative default lives on the server
 * (platform_config key `invitations.expiryDays.default`, code default 14) and
 * is fetched from `/api/config/invitation-expiry`; the constant below is only
 * the value shown for the instant before that answer arrives, and it equals
 * the server's code default.
 */
export const INVITE_EXPIRY_OPTIONS = [7, 14, 30, 60, 90, 180, 365] as const;

export const DEFAULT_INVITE_EXPIRY_DAYS = 14;
export const MIN_INVITE_EXPIRY_DAYS = 1;
export const MAX_INVITE_EXPIRY_DAYS = 3650;

/** Select value that reveals the "number of days" box. */
export const CUSTOM_INVITE_EXPIRY = "custom";

export const INVITE_EXPIRY_HELP =
  `Every invitation has an expiry date. Choose 1 to ${MAX_INVITE_EXPIRY_DAYS} days.`;

/** Whole days 1–3650 from what a person typed or selected; null otherwise. */
export function parseInviteExpiryDays(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  const s = String(text).trim();
  if (!/^[0-9]{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= MIN_INVITE_EXPIRY_DAYS && n <= MAX_INVITE_EXPIRY_DAYS ? n : null;
}

export function isPresetInviteExpiry(text: string): boolean {
  return (INVITE_EXPIRY_OPTIONS as readonly number[]).some((d) => String(d) === text);
}
