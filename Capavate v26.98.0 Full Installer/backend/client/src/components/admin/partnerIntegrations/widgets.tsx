/**
 * Partner API hub · Wave 1 · Group C — small shared parts of the Partner integrations admin pages:
 * the question-mark help, a labelled field, state chips, the three list states and a time cell.
 * Every word comes from a guidance record through `useAdminCopy`.
 */
import { useId, useState, type ReactNode } from "react";
import { HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtLocaleDateTime } from "@/lib/format";
import { useAdminCopy } from "./copy";

/**
 * The question-mark help of one control: a native button a keyboard user can reach, toggling a text
 * region that stays mounted (hidden while closed). Never placed inside a button, a link or a tab.
 * `label` is the button's accessible name and `body` the help text, both already read from records.
 */
export function HelpToggle({ label, body, testId }: { label: string; body: string; testId: string }) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  if (!body) return null;
  return (
    <span className="inline-flex flex-col align-middle" data-testid={`api-admin-help-${testId}`}>
      <button
        type="button"
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[color:var(--cv-color-primary)] focus-visible:outline focus-visible:outline-2"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((v) => !v)}
        data-testid={`api-admin-help-${testId}-toggle`}
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </button>
      <span
        id={regionId}
        role="note"
        hidden={!open}
        className={`mt-1 ${open ? "block" : "hidden"} max-w-md rounded-md border bg-[var(--cv-color-surface-2,#f6f7f9)] p-2 text-xs font-normal normal-case leading-relaxed tracking-normal text-[color:var(--cv-color-navy)]`}
        data-testid={`api-admin-help-${testId}-text`}
      >
        {body}
      </span>
    </span>
  );
}

/** The help of the record `k`: its body, behind a button named "Help for <title>". */
export function AdminHelp({ k, testId }: { k: string; testId: string }) {
  const c = useAdminCopy();
  return <HelpToggle label={c.b("common.help", { name: c.t(k) })} body={c.b(k)} testId={testId} />;
}

/** A control's label (the record's title) with its help beside it. */
export function AdminLabel({ k, testId, htmlFor }: { k: string; testId: string; htmlFor?: string }) {
  const c = useAdminCopy();
  return (
    <span className="inline-flex items-start gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-foreground" data-testid={`api-admin-label-${testId}`}>
        {c.t(k)}
      </label>
      <AdminHelp k={k} testId={testId} />
    </span>
  );
}

/** A card or list heading (the record's title) with its help beside it. */
export function AdminHeading({ k, testId, vars }: { k: string; testId: string; vars?: Readonly<Record<string, string | number>> }) {
  const c = useAdminCopy();
  return (
    <span className="inline-flex items-start gap-1.5">
      <span className="text-base font-semibold" data-testid={`api-admin-heading-${testId}`}>{c.t(k, vars)}</span>
      <AdminHelp k={k} testId={testId} />
    </span>
  );
}

/** A read-only fact: label, help, value. A null value reads "Not available", never zero. */
export function AdminFact({ k, testId, children }: { k: string; testId: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <AdminLabel k={k} testId={testId} />
      <div className="text-sm" data-testid={`api-admin-fact-${testId}`}>{children}</div>
    </div>
  );
}

export type ChipKind =
  | "partner" | "integration" | "key" | "link" | "send" | "batch" | "mode"
  /* Wave 2: a plan version, a sponsorship, an amount owed, a webhook destination, a delivery. */
  | "plan" | "sponsorship" | "obligation" | "webhook" | "delivery";

const POSITIVE = new Set(["active", "accepted", "handed_off", "complete", "live", "paid", "delivered"]);
const NEGATIVE = new Set(["suspended", "ended", "revoked", "failed", "expired", "declined", "retired", "written_off", "dead_letter"]);

/** A state name read from its guidance record; a state the page has no record for is shown as the server sent it. */
export function StateChip({ kind, value, testId }: { kind: ChipKind; value: string | null | undefined; testId: string }) {
  const c = useAdminCopy();
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground" data-testid={`api-admin-chip-${testId}`}>{c.b("common.not_available")}</span>;
  }
  const key = `state.${kind}_${value}`;
  const text = c.has(key) ? c.b(key) : value;
  const variant = POSITIVE.has(value) ? "default" : NEGATIVE.has(value) ? "destructive" : "secondary";
  return (
    <Badge variant={variant} data-state-value={value} data-testid={`api-admin-chip-${testId}`}>
      {text}
    </Badge>
  );
}

export function LoadingLine({ testId }: { testId: string }) {
  const c = useAdminCopy();
  return <p className="text-sm text-muted-foreground" role="status" data-testid={`api-admin-loading-${testId}`}>{c.b("common.loading")}</p>;
}

/** A failed read is not an empty list: say the server could not be reached and offer to try again. */
export function ErrorLine({ testId, onRetry }: { testId: string; onRetry: () => void }) {
  const c = useAdminCopy();
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-rose-700" role="alert" data-testid={`api-admin-error-${testId}`}>
      <span>
        <span className="font-medium">{c.t("common.error")}. </span>
        {c.b("common.error")}
      </span>
      <Button type="button" size="sm" variant="outline" onClick={onRetry} data-testid={`api-admin-retry-${testId}`}>
        {c.t("common.retry")}
      </Button>
    </div>
  );
}

export function EmptyLine({ k, testId }: { k: string; testId: string }) {
  const c = useAdminCopy();
  return <p className="text-sm text-muted-foreground" data-testid={`api-admin-empty-${testId}`}>{c.b(k)}</p>;
}

/** A sentence from one record. */
export function AdminText({ k, testId, vars, className }: { k: string; testId: string; vars?: Readonly<Record<string, string | number>>; className?: string }) {
  const c = useAdminCopy();
  return <p className={className ?? "text-sm text-muted-foreground"} data-testid={`api-admin-text-${testId}`}>{c.b(k, vars)}</p>;
}

/** A timestamp from the server in the reader's locale; `emptyKey` names the sentence shown when there is none. */
export function WhenText({ value, emptyKey = "common.not_available" }: { value: string | null | undefined; emptyKey?: string }) {
  const c = useAdminCopy();
  const none = c.b(emptyKey);
  return <>{fmtLocaleDateTime(value, undefined, undefined, none)}</>;
}

/** A count from the server; anything that is not a number reads "Not available", never zero. */
export function CountText({ value }: { value: number | null | undefined }) {
  const c = useAdminCopy();
  return <>{typeof value === "number" && Number.isFinite(value) ? String(value) : c.b("common.not_available")}</>;
}

/** A native choice list with its label and help (native so a keyboard and a screen reader get the browser's own control). */
export function AdminSelect({ k, testId, value, onChange, options }: {
  k: string;
  testId: string;
  value: string;
  onChange: (next: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  const selectId = useId();
  return (
    <div className="space-y-1.5">
      <AdminLabel k={k} testId={testId} htmlFor={selectId} />
      <select
        id={selectId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        data-testid={`api-admin-select-${testId}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
