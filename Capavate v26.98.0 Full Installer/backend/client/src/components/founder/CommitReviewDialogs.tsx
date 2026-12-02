/**
 * Founder review dialogs for money that reaches the cap table.
 *
 *   CommitReviewDialog — before investments are added to the cap table: the
 *     server's exact figures (from POST /api/founder/captable/commit-preview),
 *     the founder's typed name and "I confirm these figures". The commit carries
 *     the server-issued reference; if the figures change while the dialog is
 *     open the server refuses and the dialog shows the updated figures.
 *   FundsReceivedDialog — "Record funds received": opens BEFORE anything is
 *     written; one request records the funds, the amount actually received and
 *     the date it arrived.
 *
 * Figures are shown exactly as the server sent them. Nothing is calculated here.
 */
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, ApiError } from "@/lib/queryClient";

export const FIGURES_CHANGED_MESSAGE =
  "The figures changed while you were reviewing. Please review the updated figures and confirm again.";

export type CommitPreviewItem = {
  invitationId: string;
  investorId: string;
  amount: string;
  currency: string;
  shares: string;
  queueAmount?: string;
  pricePerShare: string | null;
  fundedAt: string | null;
  lockedShares: string | null;
};

export type CommitPreview = {
  bindingHash: string;
  scope: "single" | "batch";
  roundCurrency: string | null;
  pricePerShare: string | null;
  items: CommitPreviewItem[];
  attestationRequired: boolean;
};

export type CommitAttestation = { signedName: string; accepted: true; bindingHash: string };

export type CommitReviewRequest = {
  companyId: string;
  roundId: string;
  scope: "single" | "batch";
  invitationId?: string;
  amount?: string;
  shares?: string;
};

function sharesText(s: string): string {
  return /^0*$/.test(s) ? "No shares until it converts" : s;
}

function dateText(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "Not recorded";
}

function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message || "Something went wrong. Nothing was changed.";
  return e instanceof Error ? e.message : "Something went wrong. Nothing was changed.";
}

function isFiguresChanged(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  const code = (e.payload as { error?: string; reason?: string } | null)?.error ?? (e.payload as { reason?: string } | null)?.reason;
  return code === "attestation_binding_mismatch" || code === "STALE_AMOUNT" || code === "STATE_CHANGED";
}

function NameAndConfirm(props: {
  idPrefix: string;
  name: string;
  setName: (v: string) => void;
  accepted: boolean;
  setAccepted: (v: boolean) => void;
}) {
  return (
    <div className="space-y-3 pt-2">
      <div>
        <Label htmlFor={`${props.idPrefix}-name`}>Type your full name</Label>
        <Input id={`${props.idPrefix}-name`} value={props.name} onChange={(e) => props.setName(e.target.value)} autoComplete="name" data-testid={`${props.idPrefix}-name`} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={props.accepted} onChange={(e) => props.setAccepted(e.target.checked)} data-testid={`${props.idPrefix}-confirm`} />
        I confirm these figures
      </label>
    </div>
  );
}

export function CommitReviewDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: CommitReviewRequest | null;
  title?: string;
  investorLabel?: (item: CommitPreviewItem) => string;
  /** Sends the commit. Single: `shares` is the figure the server reviewed (send it). */
  onCommit: (attestation: CommitAttestation, preview: CommitPreview) => Promise<void>;
}) {
  const { open, request } = props;
  const [preview, setPreview] = useState<CommitPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load(keepNotice = false) {
    if (!request) return;
    setLoading(true);
    setError(null);
    if (!keepNotice) setNotice(null);
    setAccepted(false);
    try {
      const body = await (await apiRequest("POST", "/api/founder/captable/commit-preview", request)).json();
      setPreview(body as CommitPreview);
    } catch (e) {
      setPreview(null);
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) { setName(""); void load(); } else { setPreview(null); setError(null); setNotice(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request?.companyId, request?.roundId, request?.scope, request?.invitationId]);

  const canCommit = !!preview && preview.items.length > 0 && name.trim().length >= 2 && accepted && !busy && !loading;

  async function commit() {
    if (!preview || !canCommit) return;
    setBusy(true);
    setError(null);
    try {
      await props.onCommit({ signedName: name.trim(), accepted: true, bindingHash: preview.bindingHash }, preview);
      props.onOpenChange(false);
    } catch (e) {
      if (isFiguresChanged(e)) {
        setNotice(FIGURES_CHANGED_MESSAGE);
        await load(true);
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) props.onOpenChange(o); }}>
      <DialogContent className="max-w-2xl" data-testid="commit-review-dialog">
        <DialogHeader>
          <DialogTitle>{props.title ?? "Review before adding to the cap table"}</DialogTitle>
          <DialogDescription>
            These are the exact figures that will be recorded. Check them, type your name and confirm.
          </DialogDescription>
        </DialogHeader>
        {notice && <p role="alert" className="text-sm text-amber-700" data-testid="commit-review-changed">{notice}</p>}
        {loading && <p className="text-sm text-muted-foreground">Loading the figures…</p>}
        {preview && preview.items.length === 0 && !loading && (
          <p className="text-sm text-muted-foreground">There is nothing waiting to be added to the cap table.</p>
        )}
        {preview && preview.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="commit-review-figures">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 pr-3 font-medium">Investor</th>
                  <th className="py-1 pr-3 font-medium">Amount</th>
                  <th className="py-1 pr-3 font-medium">Shares</th>
                  <th className="py-1 pr-3 font-medium">Price per share</th>
                  <th className="py-1 font-medium">Funds received</th>
                </tr>
              </thead>
              <tbody>
                {preview.items.map((it) => (
                  <tr key={it.invitationId} className="border-t" data-testid={`commit-review-row-${it.invitationId}`}>
                    <td className="py-1 pr-3">{props.investorLabel ? props.investorLabel(it) : it.investorId}</td>
                    <td className="py-1 pr-3 tabular-nums">{it.amount} {it.currency || preview.roundCurrency || ""}</td>
                    <td className="py-1 pr-3 tabular-nums">{sharesText(it.shares)}</td>
                    <td className="py-1 pr-3 tabular-nums">{it.pricePerShare ?? "Not set"}</td>
                    <td className="py-1 tabular-nums">{dateText(it.fundedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {preview && preview.items.length > 0 && (
          <NameAndConfirm idPrefix="commit-review" name={name} setName={setName} accepted={accepted} setAccepted={setAccepted} />
        )}
        {error && <p role="alert" className="text-sm text-destructive" data-testid="commit-review-error">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={() => void commit()} disabled={!canCommit} data-testid="commit-review-submit">
            {busy ? "Adding…" : "Add to the cap table"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type FundsReceivedTarget = {
  roundId: string;
  softCircleId: string;
  investorName: string;
  /** The committed amount exactly as the server sent it. */
  indicatedAmount: string;
  currency: string;
};

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export type FundsReceivedBody = {
  receivedAmount: string;
  currency: string;
  receivedDate: string;
  expectedCurrentAmount: string;
  acknowledgeDifference: boolean;
  attestation: { signedName: string; accepted: true };
};

export function fundsReceivedUrl(t: Pick<FundsReceivedTarget, "roundId" | "softCircleId">): string {
  return `/api/founder/rounds/${encodeURIComponent(t.roundId)}/soft-circle/${encodeURIComponent(t.softCircleId)}/funds-received`;
}

export function FundsReceivedDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: FundsReceivedTarget | null;
  onRecorded: (body: unknown) => void | Promise<void>;
  /** Optional: the parent sends the request itself (so it can check the
   *  receipt and show its own messages). Receives the exact request body. */
  submit?: (url: string, body: FundsReceivedBody) => Promise<unknown>;
}) {
  const { open, target } = props;
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [date, setDate] = useState(todayUtc());
  const [ack, setAck] = useState(false);
  const [name, setName] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && target) {
      setAmount(target.indicatedAmount);
      setCurrency(target.currency);
      setDate(todayUtc());
      setAck(false);
      setName("");
      setAccepted(false);
      setError(null);
    }
  }, [open, target?.softCircleId]);

  const amountValid = /^\d+(\.\d+)?$/.test(amount.trim()) && !/^0+(\.0+)?$/.test(amount.trim());
  const differs = !!target && amount.trim() !== target.indicatedAmount;
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= todayUtc();
  const canSubmit = !!target && amountValid && dateValid && currency.trim().length > 0 && (!differs || ack) && name.trim().length >= 2 && accepted && !busy;

  async function submit() {
    if (!target || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const request: FundsReceivedBody = {
        receivedAmount: amount.trim(),
        currency: currency.trim().toUpperCase(),
        receivedDate: date,
        expectedCurrentAmount: target.indicatedAmount,
        acknowledgeDifference: differs && ack,
        attestation: { signedName: name.trim(), accepted: true },
      };
      const url = fundsReceivedUrl(target);
      const body = props.submit
        ? await props.submit(url, request)
        : await (await apiRequest("POST", url, request)).json();
      await props.onRecorded(body);
      props.onOpenChange(false);
    } catch (e) {
      setError(isFiguresChanged(e) ? FIGURES_CHANGED_MESSAGE : errorMessage(e));
      setAccepted(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) props.onOpenChange(o); }}>
      <DialogContent className="max-w-lg" data-testid="funds-received-dialog">
        <DialogHeader>
          <DialogTitle>Record funds received</DialogTitle>
          <DialogDescription>
            {target ? `${target.investorName} committed ${target.indicatedAmount} ${target.currency}. Enter what actually arrived and when.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Label htmlFor="funds-received-amount">Amount received</Label>
              <Input id="funds-received-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="funds-received-amount" />
            </div>
            <div>
              <Label htmlFor="funds-received-currency">Currency</Label>
              <Input id="funds-received-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} data-testid="funds-received-currency" />
            </div>
          </div>
          {!amountValid && amount.trim() !== "" && <p className="text-sm text-destructive">Enter a positive amount, digits and an optional decimal point only.</p>}
          <div>
            <Label htmlFor="funds-received-date">Date the funds arrived</Label>
            <Input id="funds-received-date" type="date" max={todayUtc()} value={date} onChange={(e) => setDate(e.target.value)} data-testid="funds-received-date" />
          </div>
          {differs && amountValid && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="funds-received-ack" />
              The amount received differs from the amount committed, and that is correct
            </label>
          )}
          <NameAndConfirm idPrefix="funds-received" name={name} setName={setName} accepted={accepted} setAccepted={setAccepted} />
          {error && <p role="alert" className="text-sm text-destructive" data-testid="funds-received-error">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} data-testid="funds-received-submit">
            {busy ? "Recording…" : "Record funds received"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
