/**
 * "Expires in" control for investor invitations (RL2780 W-E, A3).
 * Presets plus a custom number of days (1–3650). No "never" option.
 * The value is the number of days as a string; "" means the typed number is not valid yet.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import {
  CUSTOM_INVITE_EXPIRY,
  DEFAULT_INVITE_EXPIRY_DAYS,
  INVITE_EXPIRY_HELP,
  INVITE_EXPIRY_OPTIONS,
  MAX_INVITE_EXPIRY_DAYS,
  MIN_INVITE_EXPIRY_DAYS,
  isPresetInviteExpiry,
  parseInviteExpiryDays,
} from "@/lib/inviteExpiry";

/** The server's configured default (falls back to the code default until it answers). */
export function useInviteExpiryDefault(): number {
  const q = useQuery<{ ok: boolean; defaultDays: number }>({
    queryKey: ["/api/config/invitation-expiry"],
    staleTime: 5 * 60_000,
  });
  const n = q.data?.defaultDays;
  return parseInviteExpiryDays(n) ?? DEFAULT_INVITE_EXPIRY_DAYS;
}

export interface InviteExpiryFieldProps {
  value: string;
  onChange: (days: string) => void;
  /** data-testid of the select (kept stable for existing tests). */
  testId: string;
  className?: string;
}

export function InviteExpiryField({ value, onChange, testId, className }: InviteExpiryFieldProps) {
  const [custom, setCustom] = useState<boolean>(() => value !== "" && !isPresetInviteExpiry(value));
  // A value set from outside (the server default arriving, a form reset) that is not a preset opens the box.
  useEffect(() => {
    if (value !== "" && !isPresetInviteExpiry(value)) setCustom(true);
  }, [value]);
  const selectValue = custom ? CUSTOM_INVITE_EXPIRY : value;
  const typed = parseInviteExpiryDays(value);
  const invalid = custom && typed === null;
  return (
    <div className={className}>
      <select
        className="mt-1 w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
        data-testid={testId}
        value={selectValue}
        onChange={(e) => {
          if (e.target.value === CUSTOM_INVITE_EXPIRY) {
            setCustom(true);
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
      >
        {INVITE_EXPIRY_OPTIONS.map((d) => (
          <option key={d} value={String(d)}>{d} days</option>
        ))}
        <option value={CUSTOM_INVITE_EXPIRY}>Other number of days…</option>
      </select>
      {custom && (
        <div className="mt-2">
          <Input
            type="number"
            inputMode="numeric"
            min={MIN_INVITE_EXPIRY_DAYS}
            max={MAX_INVITE_EXPIRY_DAYS}
            step={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={invalid}
            aria-label="Number of days until the invitation expires"
            data-testid={`${testId}-custom`}
            placeholder={`1 to ${MAX_INVITE_EXPIRY_DAYS}`}
          />
          {invalid && (
            <p className="text-[11px] text-destructive mt-1" data-testid={`${testId}-error`}>
              {INVITE_EXPIRY_HELP}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
