/**
 * LD2776 — the ONE creation-time control for per-vehicle LP discovery, shared by
 * every door that creates a vehicle (partner wizard, legacy SPV and fund forms,
 * managed-founder "on behalf", admin partner detail).
 *
 * Owner rule (27 Oct 2026, WAIVER-4 reversed): LPs on the same SPV/Fund may
 * discover and message each other through the ordinary cap-table engines unless
 * the sponsor RESTRICTS discovery for that vehicle at creation. Positions,
 * commitments and amounts remain private in both modes (that is `lpVisibility`,
 * fixed to own-only). The choice is creation-only; there is no PATCH.
 */
import { Label } from "@/components/ui/label";

export type LpDiscoveryValue = "open" | "restricted";

export const LP_DISCOVERY_OPTIONS: ReadonlyArray<{ value: LpDiscoveryValue; label: string; help: string }> = [
  {
    value: "open",
    label: "Open — fellow limited partners may discover and message each other",
    help: "Identity and messaging only. Each LP still sees only their own position; amounts are never shared.",
  },
  {
    value: "restricted",
    label: "Restricted — limited partners are invisible to each other in this vehicle",
    help: "Investors cannot discover the other investors of this vehicle through it — no names, no roster, no vehicle channel. Relationships they already have through other cap tables, and the platform's direct-messaging rules, are unchanged.",
  },
];

export function lpDiscoveryLabel(v: string | null | undefined): string {
  return v === "restricted" ? "Restricted — LPs invisible to each other in this vehicle" : "Open — fellow LPs may discover each other";
}

export function LpDiscoveryField(props: {
  value: LpDiscoveryValue;
  onChange: (v: LpDiscoveryValue) => void;
  idPrefix?: string;
  disabled?: boolean;
}) {
  const p = props.idPrefix ?? "lp-discovery";
  return (
    <fieldset className="space-y-2" data-testid={`${p}-field`}>
      <Label asChild><legend className="text-sm font-medium">Investor discovery in this vehicle</legend></Label>
      <p className="text-xs text-[var(--cv-color-text-muted)]" data-testid={`${p}-help`}>
        Set once, at creation. It cannot be changed afterwards.
      </p>
      {LP_DISCOVERY_OPTIONS.map((o) => (
        <label key={o.value} className="flex items-start gap-2 p-2 border rounded cursor-pointer text-sm" data-testid={`${p}-option-${o.value}`}>
          <input
            type="radio"
            name={`${p}-mode`}
            value={o.value}
            checked={props.value === o.value}
            disabled={props.disabled}
            onChange={() => props.onChange(o.value)}
            data-testid={`${p}-radio-${o.value}`}
          />
          <span>
            <span className="font-medium">{o.label}</span>
            <span className="block text-xs text-[var(--cv-color-text-muted)]">{o.help}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
