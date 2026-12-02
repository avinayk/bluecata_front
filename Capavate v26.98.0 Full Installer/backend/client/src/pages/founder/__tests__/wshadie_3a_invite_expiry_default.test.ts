/**
 * W-SHADIE 3a (kept) → RL2780 W-E (A3 / D-6): ONE invite-expiry default across every client dialog surface.
 *
 * History: W-SHADIE 3a made the client default 7 days in every dialog while the server defaulted to 14 — two
 * defaults. RL2780 A3 supersedes it: the default is 14 (read from the server's `invitations.expiryDays.default`),
 * any whole number of days from 1 to 3650 is allowed, and "Never" is gone (an invitation always has an expiry date).
 * What 3a protected is still protected here: no stale literal (14 / 30 / 7) in the dialogs, resets restore the
 * shared default, and the shared module is actually imported (not an orphan).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CUSTOM_INVITE_EXPIRY, DEFAULT_INVITE_EXPIRY_DAYS, INVITE_EXPIRY_OPTIONS, MAX_INVITE_EXPIRY_DAYS, MIN_INVITE_EXPIRY_DAYS,
  isPresetInviteExpiry, parseInviteExpiryDays,
} from "../../../lib/inviteExpiry";

const ROUND_NEW_SRC = readFileSync(resolve(__dirname, "../RoundNew.tsx"), "utf8");
const ROUND_DETAIL_SRC = readFileSync(resolve(__dirname, "../RoundDetail.tsx"), "utf8");
const FIELD_SRC = readFileSync(resolve(__dirname, "../../../components/InviteExpiryField.tsx"), "utf8");
const codeOnly = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1");

describe("RL2780 A3 — shared constants module", () => {
  it("the default is 14, the range is 1–3650, and there is no 'never'", () => {
    expect(DEFAULT_INVITE_EXPIRY_DAYS).toBe(14);
    expect(MIN_INVITE_EXPIRY_DAYS).toBe(1);
    expect(MAX_INVITE_EXPIRY_DAYS).toBe(3650);
    expect(INVITE_EXPIRY_OPTIONS).toContain(14);
    expect(INVITE_EXPIRY_OPTIONS).toContain(7);
    expect(INVITE_EXPIRY_OPTIONS.every((d) => d >= 1 && d <= 3650)).toBe(true);
    expect(JSON.stringify(INVITE_EXPIRY_OPTIONS)).not.toMatch(/never/i);
  });
  it("accepts whole days 1–3650 only", () => {
    for (const ok of ["1", "14", "365", "3650", 30]) expect(parseInviteExpiryDays(ok as never)).not.toBeNull();
    for (const bad of ["", "0", "-1", "1.5", "3651", "abc", "never", null, undefined, NaN]) expect(parseInviteExpiryDays(bad as never), String(bad)).toBeNull();
    expect(isPresetInviteExpiry("14")).toBe(true);
    expect(isPresetInviteExpiry("17")).toBe(false);
    expect(CUSTOM_INVITE_EXPIRY).toBeTruthy();
  });
  it("is NOT an orphan — both dialogs use the shared field and constant", () => {
    expect(ROUND_NEW_SRC).toContain('from "@/components/InviteExpiryField"');
    expect(ROUND_DETAIL_SRC).toContain('from "@/components/InviteExpiryField"');
    expect(ROUND_NEW_SRC).toContain("DEFAULT_INVITE_EXPIRY_DAYS");
    expect(ROUND_DETAIL_SRC).toContain("DEFAULT_INVITE_EXPIRY_DAYS");
    expect(FIELD_SRC).toContain("INVITE_EXPIRY_OPTIONS");
  });
});

describe("RL2780 A3 — RoundNew manual-invite dialog", () => {
  const src = codeOnly(ROUND_NEW_SRC);
  it("uses the server default and the shared field; no stale 14/7/30 literal fallback and no 'never'", () => {
    expect(src).toContain("useInviteExpiryDefault()");
    expect(src).toContain('testId="select-manual-expiry"');
    expect(src).not.toMatch(/expiryDays[^\n]*\|\|\s*(14|7|30)\b/);
    expect(src).not.toMatch(/Number\(manualDraft\.expiryDays\)/);
    expect(src).not.toMatch(/value="never"|"never"/);
  });
  it("the submitted payload and the post-add reset use the shared default", () => {
    expect(src).toContain("?? serverInviteExpiryDefault");
    expect(src).toContain("expiryDays: String(serverInviteExpiryDefault)");
  });
  it("CRM-picked contacts (no control of their own) carry the server default explicitly", () => {
    expect(src).toContain("expiryDays: s.expiryDays ?? serverInviteExpiryDefault");
  });
});

describe("RL2780 A3 — RoundDetail invite dialog", () => {
  const src = codeOnly(ROUND_DETAIL_SRC);
  it("state starts at the shared default; the old 30 literal is gone and so is 'never'", () => {
    expect(src).toContain("useState(String(DEFAULT_INVITE_EXPIRY_DAYS))");
    expect(src).not.toContain('setInviteExpiry("30")');
    expect(src).not.toContain('setInviteExpiry("7")');
    expect(src).not.toMatch(/value="never"/);
  });
  it("always sends an explicit numeric expiryDays and cannot send an invalid one", () => {
    expect(src).toContain("const expiryDaysVal = parseInviteExpiryDays(inviteExpiry);");
    expect(src).toContain("if (expiryDaysVal === null) throw new Error(INVITE_EXPIRY_HELP);");
    expect(src).toContain("expiryDays: expiryDaysVal,");
    expect(src).toContain('testId="select-invite-expiry"');
  });
});
