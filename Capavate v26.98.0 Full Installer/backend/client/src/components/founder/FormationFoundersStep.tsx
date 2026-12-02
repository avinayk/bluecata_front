/**
 * Formation round — who owns the company before any investor (Step 2 of the
 * round wizard for a Formation round).
 *
 * The founder types every figure: names, whole share counts, what each founder
 * paid (a figure, zero, or "I don't know"), an optional nominal price, the issue
 * date and a vesting note. Nothing here is calculated. "I don't know" is sent as
 * an explicit unknown and is shown as "Not on record", never as 0.
 */
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const FORMATION_STEP_INTRO =
  "Your Formation round records who owns the company before any investor. There is no price yet; founders usually pay a nominal amount.";

export type FormationAmountMode = "amount" | "zero" | "unknown" | "";

export type FormationHolderDraft = {
  key: string;
  self: boolean;
  name: string;
  email: string;
  shares: string;
  amountMode: FormationAmountMode;
  amountPaid: string;
  nominalPrice: string;
  effectiveIssueDate: string;
  vesting: string;
};

export type FormationDraft = {
  clientRequestId: string;
  holders: FormationHolderDraft[];
};

function randomId(prefix: string): string {
  try {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (c?.randomUUID) return `${prefix}${c.randomUUID().replace(/-/g, "")}`;
  } catch { /* fall through */ }
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function emptyFormationHolder(self: boolean, name = "", email = ""): FormationHolderDraft {
  return { key: randomId("h_"), self, name, email, shares: "", amountMode: "", amountPaid: "", nominalPrice: "", effectiveIssueDate: "", vesting: "" };
}

export function defaultFormationDraft(selfName = "", selfEmail = ""): FormationDraft {
  return { clientRequestId: randomId("formation_"), holders: [emptyFormationHolder(true, selfName, selfEmail)] };
}

/** Shape check used when a saved wizard draft is restored. */
export function formationDraftLooksValid(d: unknown): d is FormationDraft {
  if (!d || typeof d !== "object" || Array.isArray(d)) return false;
  const x = d as Record<string, unknown>;
  if (typeof x.clientRequestId !== "string" || !/^[A-Za-z0-9_-]{8,100}$/.test(x.clientRequestId)) return false;
  if (!Array.isArray(x.holders) || x.holders.length > 50) return false;
  const strKeys = ["key", "name", "email", "shares", "amountPaid", "nominalPrice", "effectiveIssueDate", "vesting"];
  return x.holders.every((h) => {
    if (!h || typeof h !== "object" || Array.isArray(h)) return false;
    const r = h as Record<string, unknown>;
    if (typeof r.self !== "boolean") return false;
    if (!["amount", "zero", "unknown", ""].includes(String(r.amountMode))) return false;
    return strKeys.every((k) => typeof r[k] === "string");
  });
}

const SHARES_RE = /^[1-9]\d*$/;
const MONEY_RE = /^\d+(\.\d+)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Plain-English problems keyed by holder key (and "_all" for the list). */
export function formationDraftErrors(d: FormationDraft): Record<string, string> {
  const out: Record<string, string> = {};
  if (d.holders.length === 0) {
    out._all = "Add at least one founder and the shares they hold.";
    return out;
  }
  if (d.holders.filter((h) => h.self).length > 1) out._all = "Only one founder can be you.";
  const seen = new Set<string>();
  const today = new Date().toISOString().slice(0, 10);
  d.holders.forEach((h, i) => {
    const label = h.name.trim() || `founder ${i + 1}`;
    const problems: string[] = [];
    if (h.name.trim().length < 2) problems.push(`Enter the full name of ${label}.`);
    if (h.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(h.email.trim())) problems.push(`The e-mail address for ${label} does not look right.`);
    if (!SHARES_RE.test(h.shares.trim().replace(/,/g, ""))) problems.push(`Enter the number of shares ${label} holds as a whole number.`);
    if (h.amountMode === "") problems.push(`Choose what ${label} paid: a figure, nothing, or "I don't know".`);
    if (h.amountMode === "amount" && !MONEY_RE.test(h.amountPaid.trim().replace(/,/g, ""))) problems.push(`Enter the amount ${label} paid as a number.`);
    if (h.nominalPrice.trim() && (!MONEY_RE.test(h.nominalPrice.trim()) || /^0+(\.0+)?$/.test(h.nominalPrice.trim()))) {
      problems.push(`The nominal price per share for ${label} must be a number greater than zero, or left blank.`);
    }
    if (!DATE_RE.test(h.effectiveIssueDate)) problems.push(`Enter the date ${label}'s shares were issued.`);
    else if (h.effectiveIssueDate > today) problems.push(`The issue date for ${label} cannot be in the future.`);
    const id = (h.email.trim() || h.name.trim()).toLowerCase();
    if (id && seen.has(id)) problems.push(`${label} is listed twice. Each founder appears once.`);
    if (id) seen.add(id);
    if (problems.length) out[h.key] = problems.join(" ");
  });
  return out;
}

/** The `formation` object sent with the round. Figures travel as the strings typed. */
export function formationPayload(d: FormationDraft) {
  return {
    clientRequestId: d.clientRequestId,
    holders: d.holders.map((h) => ({
      self: h.self,
      name: h.name.trim(),
      email: h.email.trim() || null,
      shares: h.shares.trim().replace(/,/g, ""),
      amountPaid: h.amountMode === "unknown" ? "unknown" : h.amountMode === "zero" ? "0" : h.amountPaid.trim().replace(/,/g, ""),
      nominalPrice: h.nominalPrice.trim() || null,
      effectiveIssueDate: h.effectiveIssueDate,
      vesting: h.vesting.trim() || null,
    })),
  };
}

export function FormationFoundersStep(props: {
  draft: FormationDraft;
  onChange: (next: FormationDraft) => void;
  currency: string;
  showErrors: boolean;
}) {
  const { draft, onChange, currency, showErrors } = props;
  const errors = formationDraftErrors(draft);
  const update = (key: string, patch: Partial<FormationHolderDraft>) =>
    onChange({ ...draft, holders: draft.holders.map((h) => (h.key === key ? { ...h, ...patch } : h)) });
  const remove = (key: string) => onChange({ ...draft, holders: draft.holders.filter((h) => h.key !== key) });
  const add = () => onChange({ ...draft, holders: [...draft.holders, emptyFormationHolder(false)] });

  return (
    <section className="space-y-4" data-testid="formation-founders-step" aria-labelledby="formation-founders-heading">
      <div>
        <h3 id="formation-founders-heading" className="text-base font-semibold">Founders and their shares</h3>
        <p className="text-sm text-muted-foreground mt-1" data-testid="formation-intro">{FORMATION_STEP_INTRO}</p>
      </div>
      {draft.holders.map((h, i) => {
        const idp = `formation-${i}`;
        return (
          <fieldset key={h.key} className="rounded-md border p-4 space-y-3" data-testid={`formation-holder-${i}`}>
            <legend className="px-1 text-sm font-medium">{h.self ? "You" : `Co-founder ${i}`}</legend>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <Label htmlFor={`${idp}-name`}>Full name</Label>
                <Input id={`${idp}-name`} value={h.name} onChange={(e) => update(h.key, { name: e.target.value })} data-testid={`${idp}-name`} />
              </div>
              <div>
                <Label htmlFor={`${idp}-email`}>E-mail (optional)</Label>
                <Input id={`${idp}-email`} type="email" value={h.email} onChange={(e) => update(h.key, { email: e.target.value })} data-testid={`${idp}-email`} />
              </div>
              <div>
                <Label htmlFor={`${idp}-shares`}>Number of shares</Label>
                <Input id={`${idp}-shares`} inputMode="numeric" value={h.shares} onChange={(e) => update(h.key, { shares: e.target.value })} data-testid={`${idp}-shares`} />
              </div>
              <div>
                <Label htmlFor={`${idp}-date`}>Date the shares were issued</Label>
                <Input id={`${idp}-date`} type="date" value={h.effectiveIssueDate} onChange={(e) => update(h.key, { effectiveIssueDate: e.target.value })} data-testid={`${idp}-date`} />
              </div>
            </div>
            <div role="radiogroup" aria-label={`What ${h.name.trim() || "this founder"} paid for the shares`} className="space-y-2">
              <p className="text-sm font-medium">What they paid for the shares ({currency})</p>
              <div className="flex flex-wrap gap-4 text-sm">
                {([["amount", "An amount"], ["zero", "Nothing"], ["unknown", "I don't know"]] as const).map(([mode, label]) => (
                  <label key={mode} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`${idp}-paid`}
                      checked={h.amountMode === mode}
                      onChange={() => update(h.key, { amountMode: mode })}
                      data-testid={`${idp}-paid-${mode}`}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {h.amountMode === "amount" && (
                <Input
                  aria-label="Amount paid"
                  inputMode="decimal"
                  value={h.amountPaid}
                  onChange={(e) => update(h.key, { amountPaid: e.target.value })}
                  data-testid={`${idp}-paid-figure`}
                />
              )}
              {h.amountMode === "unknown" && (
                <p className="text-xs text-muted-foreground">This is shown as "Not on record" and left out of money totals. The shares still count.</p>
              )}
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <Label htmlFor={`${idp}-price`}>Nominal price per share (optional)</Label>
                <Input id={`${idp}-price`} inputMode="decimal" value={h.nominalPrice} onChange={(e) => update(h.key, { nominalPrice: e.target.value })} data-testid={`${idp}-price`} />
              </div>
              <div>
                <Label htmlFor={`${idp}-vesting`}>Vesting (optional, for your records)</Label>
                <Input id={`${idp}-vesting`} placeholder="e.g. 4 years, 1-year cliff" value={h.vesting} onChange={(e) => update(h.key, { vesting: e.target.value })} data-testid={`${idp}-vesting`} />
              </div>
            </div>
            {showErrors && errors[h.key] && (
              <p className="text-sm text-destructive" role="alert" data-testid={`${idp}-error`}>{errors[h.key]}</p>
            )}
            {!h.self && (
              <Button type="button" variant="ghost" size="sm" onClick={() => remove(h.key)} data-testid={`${idp}-remove`}>
                Remove this co-founder
              </Button>
            )}
          </fieldset>
        );
      })}
      {showErrors && errors._all && <p className="text-sm text-destructive" role="alert">{errors._all}</p>}
      <Button type="button" variant="outline" onClick={add} disabled={draft.holders.length >= 50} data-testid="formation-add-cofounder">
        Add a co-founder
      </Button>
    </section>
  );
}
