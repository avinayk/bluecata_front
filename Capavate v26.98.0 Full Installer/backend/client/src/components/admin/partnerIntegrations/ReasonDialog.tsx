/**
 * Partner API hub · Wave 1 · Group C — the reason dialog every state-changing action on the Partner
 * integrations pages goes through. The server requires a reason of 3 to 500 characters on every
 * change (W1_INTERFACES section 3); the dialog refuses to send anything until the reason is that
 * long, shows the server's refusal in plain words, and keeps nothing after it closes.
 */
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { reasonIsValid, refusalText, REASON_MAX } from "./api";
import { useAdminCopy } from "./copy";
import { AdminLabel } from "./widgets";

type Vars = Readonly<Record<string, string | number>>;

export interface ReasonDialogProps {
  /** The part of every data-testid in this dialog: `api-admin-dialog-<id>`. */
  id: string;
  open: boolean;
  onClose: () => void;
  /** The record whose title heads the dialog and whose body explains the action. */
  titleKey: string;
  vars?: Vars;
  /** The record whose title is on the confirm button. */
  submitKey?: string;
  /** Checked before the reason; answers the record of the sentence to show, or null when the form is complete. */
  validate?: () => string | null;
  validateVars?: Vars;
  /** Sends the change. A thrown error is shown in the dialog and the dialog stays open. */
  onSubmit: (reason: string) => Promise<void>;
  children?: ReactNode;
}

function ReasonForm({ id, onClose, titleKey, vars, submitKey = "common.save", validate, validateVars, onSubmit, children }: Omit<ReasonDialogProps, "open">) {
  const c = useAdminCopy();
  const { toast } = useToast();
  const reasonId = useId();
  const reasonHintId = useId();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<{ title: string | null; body: string; detail: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const tid = `api-admin-dialog-${id}`;

  async function submit() {
    const missing = validate ? validate() : null;
    if (missing) {
      setProblem({ title: null, body: c.b(missing, validateVars), detail: null });
      return;
    }
    if (!reasonIsValid(reason)) {
      setProblem({ title: null, body: c.b("common.reason_required"), detail: null });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await onSubmit(reason.trim());
      toast({ title: c.t("common.saved"), description: c.b("common.saved") });
      onClose();
    } catch (err) {
      setProblem(refusalText(c, err));
      setBusy(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle data-testid={`${tid}-title`}>{c.t(titleKey, vars)}</DialogTitle>
        <DialogDescription data-testid={`${tid}-description`}>{c.b(titleKey, vars)}</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {children}
        <div className="space-y-1.5">
          <AdminLabel k="common.reason" testId={`${id}-reason`} htmlFor={reasonId} />
          <Textarea
            id={reasonId}
            value={reason}
            maxLength={REASON_MAX}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            data-testid={`${tid}-reason`}
            aria-describedby={reasonHintId}
          />
          <p id={reasonHintId} className="text-xs text-muted-foreground" data-testid={`${tid}-reason-hint`}>{c.b("reason_hint")}</p>
        </div>
        {problem && (
          <div className="rounded-md border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800" role="alert" data-testid={`${tid}-problem`}>
            {problem.title && <p className="font-medium">{problem.title}</p>}
            <p>{problem.body}</p>
            {problem.detail && <p className="mt-1" data-testid={`${tid}-problem-detail`}>{problem.detail}</p>}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} data-testid={`${tid}-cancel`}>
            {c.t("common.cancel")}
          </Button>
          <Button type="submit" disabled={busy} data-testid={`${tid}-submit`}>
            {c.t(submitKey)}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function ReasonDialog({ open, onClose, id, ...rest }: ReasonDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" data-testid={`api-admin-dialog-${id}`}>
        {open && <ReasonForm id={id} onClose={onClose} {...rest} />}
      </DialogContent>
    </Dialog>
  );
}

/** One text, date or number input with its label and help. */
export function FieldInput({ k, testId, value, onChange, type = "text", inputMode, min, max }: {
  k: string;
  testId: string;
  value: string;
  onChange: (next: string) => void;
  type?: "text" | "email" | "url" | "date" | "number";
  inputMode?: "numeric";
  min?: number;
  max?: number;
}) {
  const inputId = useId();
  return (
    <div className="space-y-1.5">
      <AdminLabel k={k} testId={testId} htmlFor={inputId} />
      <Input
        id={inputId}
        type={type}
        inputMode={inputMode}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={`api-admin-input-${testId}`}
      />
    </div>
  );
}
