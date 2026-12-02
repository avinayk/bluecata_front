import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lightbulb } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useEntitlement } from "@/lib/entitlement";
import {
  WISH_IMPORTANCE_LABELS, WISH_SOURCE_ROUTE_KEYS, normalizeWishText,
  type WishContextLocator, type WishCreatedResponse, type WishImportance,
  type WishProfile, type WishTopicOption, type WishlistConfigResponse,
} from "@shared/wishlist";

type Product = "founder" | "investor" | "admin" | "collective" | "partner";
type Draft = { wish: string; topicCode: string | null; importanceCode: WishImportance | null; moreOpen: boolean };
type FrozenAttempt = {
  key: string;
  body: {
    expected_user_id: string;
    wish: string;
    topic_code: string | null;
    importance_code: WishImportance | null;
    context_locator: WishContextLocator;
    source_route_key: string | null;
    taxonomy_version: number | null;
  };
};
const EMPTY_DRAFT: Draft = { wish: "", topicCode: null, importanceCode: null, moreOpen: false };
const PRIVACY_COPY = "Sent privately to Capavate with your account and workspace context.";

type LauncherContext = {
  open: (beforeOpen?: () => void, returnFocusRef?: RefObject<HTMLElement | null>, opener?: HTMLElement) => void;
};
const LauncherCtx = createContext<LauncherContext | null>(null);

export type WishListProviderProps = {
  locator: WishContextLocator;
  sourceRouteKey: string | null;
  product: Product;
  contextReady?: boolean;
  contextError?: boolean;
  onRetryContext?: () => void;
  children: ReactNode;
};
export type WishListLauncherProps = {
  beforeOpen?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  compact?: boolean;
};

/**
 * Exactly one dialog is owned by the shell-level provider. Only the dialog's
 * ephemeral state subtree is keyed by verified identity and workspace locator;
 * the shell children remain mounted, including unrelated unsaved page forms.
 * A preview/offline entitlement fallback is not authenticated.
 */
export function WishListProvider({ locator, sourceRouteKey, product, contextReady = true, contextError = false, onRetryContext, children }: WishListProviderProps) {
  const entitlement = useEntitlement();
  const userId = entitlement.data?.isAuthed ? entitlement.data.userId : "";
  const identityKey = JSON.stringify([userId, locator.surface, locator.companyId ?? null, locator.partnerId ?? null]);
  const openRef = useRef<LauncherContext["open"]>(() => {});
  const registerOpen = useCallback((handler: LauncherContext["open"]) => {
    openRef.current = handler;
    return () => { if (openRef.current === handler) openRef.current = () => {}; };
  }, []);
  const open = useCallback<LauncherContext["open"]>((...args) => openRef.current(...args), []);
  return (
    <LauncherCtx.Provider value={{ open }}>
      {children}
      <WishListSession key={identityKey} userId={userId} locator={locator} sourceRouteKey={sourceRouteKey}
        product={product} contextReady={contextReady} contextError={contextError} onRetryContext={onRetryContext} registerOpen={registerOpen} />
    </LauncherCtx.Provider>
  );
}

export function WishListLauncher({ beforeOpen, returnFocusRef, compact = false }: WishListLauncherProps) {
  const ctx = useContext(LauncherCtx);
  if (!ctx) throw new Error("WishListLauncher requires WishListProvider");
  return (
    <button
      type="button"
      data-testid="button-wishlist"
      aria-label="Wish List"
      title="Wish List"
      onClick={(e) => ctx.open(beforeOpen, returnFocusRef, e.currentTarget)}
      className="flex min-h-11 min-w-11 w-full items-center justify-center gap-2 rounded-md px-3 py-2 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cv-color-primary)]"
      style={{ backgroundColor: "var(--cv-color-primary)" }}
    >
      <Lightbulb aria-hidden="true" className="h-4 w-4 shrink-0" />
      {!compact && <span>Wish List</span>}
    </button>
  );
}

function errorCode(error: unknown): string {
  return error instanceof ApiError ? error.code ?? "" : "";
}
function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "We couldn't confirm receipt. Retry the same wish safely.";
}
function isWishReceipt(value: unknown): value is WishCreatedResponse {
  if (!value || typeof value !== "object") return false;
  const receipt = value as Record<string, unknown>;
  return typeof receipt.id === "string" && receipt.id.trim().length > 0 &&
    receipt.status === "received" && typeof receipt.replayed === "boolean";
}

function WishListSession({
  userId, locator, sourceRouteKey, product, contextReady = true, contextError = false, onRetryContext, registerOpen,
}: Omit<WishListProviderProps, "children"> & {
  userId: string;
  registerOpen: (handler: LauncherContext["open"]) => () => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [attempt, setAttempt] = useState<FrozenAttempt | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<WishCreatedResponse | null>(null);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [sessionChanged, setSessionChanged] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useRef<RefObject<HTMLElement | null> | undefined>(undefined);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const configQ = useQuery<WishlistConfigResponse>({
    queryKey: ["wishlist-config", userId, locator.surface, locator.companyId ?? null, locator.partnerId ?? null],
    enabled: open && !!userId && contextReady,
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      const p = new URLSearchParams({ surface: locator.surface });
      if (locator.companyId) p.set("companyId", locator.companyId);
      if (locator.partnerId) p.set("partnerId", locator.partnerId);
      return (await apiRequest("GET", `/api/feedback/wishlist/config?${p}`)).json();
    },
  });
  const identityMismatch = !!userId && !!configQ.data && configQ.data.context.userId !== userId;
  useEffect(() => {
    if (!identityMismatch) return;
    setDraft(EMPTY_DRAFT);
    setFieldError("");
    // The config's authoritative actor does not match the currently rendered
    // auth/me identity. Never infer a new author from the config; re-read auth.
    void qc.invalidateQueries({ queryKey: ["/api/auth/me"] });
  }, [identityMismatch, qc]);
  useEffect(() => {
    if (open && userId && contextReady && !identityMismatch && !sessionChanged &&
      configQ.data?.enabled && !configQ.data.readOnly && !attempt && !result) {
      textareaRef.current?.focus();
    }
  }, [open, userId, contextReady, identityMismatch, sessionChanged, configQ.data, attempt, result]);
  useEffect(() => () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    generation.current++;
  }, []);

  const requestOpen = useCallback((beforeOpen?: () => void, focusRef?: RefObject<HTMLElement | null>, opener?: HTMLElement) => {
    openerRef.current = opener ?? null;
    returnFocusRef.current = focusRef;
    beforeOpen?.();
    if (openTimer.current) clearTimeout(openTimer.current);
    // The AppShell mobile Sheet animates its close for 300ms; do not stack two
    // Radix modal focus/scroll locks. A desktop opener needs no delay.
    if (beforeOpen) openTimer.current = setTimeout(() => setOpen(true), 330);
    else setOpen(true);
  }, []);
  useLayoutEffect(() => registerOpen(requestOpen), [registerOpen, requestOpen]);

  const setOpenSafely = (value: boolean) => {
    if (!value && openTimer.current) clearTimeout(openTimer.current);
    setOpen(value);
  };

  const sendFrozen = async (frozen: FrozenAttempt) => {
    if (sending) return;
    const atGeneration = generation.current;
    setSending(true);
    setError("");
    try {
      const res = await apiRequest("POST", "/api/feedback/wishes", frozen.body, { "Idempotency-Key": frozen.key });
      const committed: unknown = await res.json();
      if (!isWishReceipt(committed)) throw new Error("Receipt missing or malformed");
      if (atGeneration !== generation.current) return;
      setResult(committed);
      setAttempt(null);
      setDraft(EMPTY_DRAFT);
      setFieldError("");
    } catch (err) {
      if (atGeneration !== generation.current) return;
      const code = errorCode(err);
      const status = err instanceof ApiError ? err.status : 0;
      // An indeterminate transport or 5xx might already have committed. The
      // frozen original payload/key stays separate and cannot be edited.
      if (code === "WISH_SESSION_CHANGED") {
        setAttempt(null);
        setDraft(EMPTY_DRAFT);
        setFieldError("");
        setSessionChanged(true);
        setError("Your session changed. Reopen the Wish List to continue.");
        void qc.invalidateQueries({ queryKey: ["/api/auth/me"] });
      } else if (status > 0 && status < 500) {
        setAttempt(null);
        setError(errorMessage(err));
        if (code === "WISH_TOPIC_INVALID") setDraft((d) => ({ ...d, topicCode: null }));
        if (code === "WISH_TOPIC_INVALID" || code === "WISH_DISABLED") void configQ.refetch();
      } else {
        setAttempt(frozen);
        setError("We couldn't confirm receipt. Retry the same wish safely; it won't be duplicated.");
      }
    } finally {
      if (atGeneration === generation.current) setSending(false);
    }
  };

  const submit = () => {
    if (sending || result || attempt || sessionChanged || identityMismatch ||
      !contextReady || !configQ.data?.enabled || configQ.data.readOnly) return;
    const normalized = normalizeWishText(draft.wish);
    if (!normalized.ok) {
      setFieldError(normalized.code === "WISH_TEXT_TOO_LONG"
        ? "Please keep your wish to 1,000 characters or fewer."
        : normalized.code === "WISH_TEXT_REQUIRED" ? "Please add your wish." : "Your wish contains characters that cannot be sent.");
      textareaRef.current?.focus();
      return;
    }
    if (draft.topicCode && !configQ.data.topics?.some((t) => t.code === draft.topicCode)) {
      setError("This topic is no longer available. Choose another or leave it blank.");
      return;
    }
    const context = configQ.data.context;
    const boundLocator: WishContextLocator = {
      surface: context.surface,
      ...(context.surface === "founder" ? { companyId: context.companyId } : {}),
      ...(context.surface === "partner" ? { partnerId: context.partnerId } : {}),
    };
    const frozen: FrozenAttempt = Object.freeze({
      key: crypto.randomUUID().replace(/-/g, ""),
      body: Object.freeze({
        expected_user_id: context.userId,
        wish: normalized.text,
        topic_code: draft.topicCode,
        importance_code: draft.importanceCode,
        context_locator: Object.freeze(boundLocator),
        source_route_key: sourceRouteKey ?? WISH_SOURCE_ROUTE_KEYS[context.surface],
        taxonomy_version: configQ.data.taxonomyVersion,
      }),
    });
    setAttempt(frozen);
    void sendFrozen(frozen);
  };

  const changeDraft = (next: Draft) => {
    if (attempt || sending) return;
    setDraft(next);
    setError("");
    setFieldError("");
  };
  const resetAfterSuccess = () => {
    generation.current++;
    setResult(null);
    setAttempt(null);
    setError("");
    setFieldError("");
    setDraft(EMPTY_DRAFT);
    textareaRef.current?.focus();
  };
  const profile: WishProfile = configQ.data?.profile ?? (locator.surface === "partner" ? "partner" : "capavate");
  const topicList = configQ.data?.topics ?? [];
  const primary = topicList.filter((t) => t.group === "primary").sort((a, b) => a.order - b.order);
  const extended = topicList.filter((t) => t.group === "extended").sort((a, b) => a.order - b.order);
  const selectedExtended = extended.find((t) => t.code === draft.topicCode);
  const normalized = normalizeWishText(draft.wish);
  const blank = normalized.ok === false && normalized.code === "WISH_TEXT_REQUIRED";
  const overLimit = normalized.ok === false && normalized.code !== "WISH_TEXT_REQUIRED";

  return (
      <Dialog open={open} onOpenChange={setOpenSafely}>
        <DialogContent
          data-product={product}
          className="w-[calc(100vw-1.5rem)] max-w-[460px] max-h-[min(90dvh,780px)] overflow-y-auto rounded-xl p-5 sm:p-6"
          onOpenAutoFocus={(e) => {
            if (configQ.data?.enabled && !configQ.data.readOnly && !identityMismatch && !sessionChanged && !attempt && !result) {
              e.preventDefault();
              textareaRef.current?.focus();
            }
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            const target = returnFocusRef.current?.current ?? openerRef.current;
            if (target?.isConnected) target.focus();
          }}
        >
          <DialogHeader>
            <p className="text-xs font-bold tracking-widest" style={{ color: "var(--cv-color-primary)" }}>
              {profile === "partner" ? "PARTNER WISH LIST" : "CAPAVATE WISH LIST"}
            </p>
            <DialogTitle>{profile === "partner" ? "What would help your team most?" : "What should Capavate do better?"}</DialogTitle>
            <DialogDescription>One idea. A few seconds. Help shape what’s next.</DialogDescription>
          </DialogHeader>

          {!userId ? <p role="alert">Your session has expired. Sign in again to send your wish.</p>
            : result ? (
                <div className="space-y-4" role="status" aria-live="polite">
                  <p>Thank you for the idea.<br />Your wish has been received.</p>
                  <div className="flex gap-2">
                    <Button onClick={() => setOpenSafely(false)}>Done</Button>
                    <Button variant="outline" onClick={resetAfterSuccess}>Send another wish</Button>
                  </div>
                </div>
              ) : attempt ? (
                <div className="space-y-4">
                  <p role="alert">{error || (sending ? "Sending your wish…" : "We couldn’t confirm receipt.")}</p>
                  <p className="text-sm text-muted-foreground">Your original wish is held unchanged for a safe retry.</p>
                  <Button disabled={sending} onClick={() => void sendFrozen(attempt)}>Retry same wish</Button>
                </div>
              ) : sessionChanged || identityMismatch ? (
                <p role="alert">Your session changed. Reopen the Wish List to continue.</p>
              ) : !contextReady ? (
                <div role={contextError ? "alert" : "status"} className="space-y-3">
                  <p>{contextError ? "We couldn't confirm your workspace. Please try again."
                    : "Checking your workspace. Wish submission is unavailable until your workspace can be confirmed."}</p>
                  {contextError && onRetryContext && <Button onClick={onRetryContext}>Retry workspace</Button>}
                </div>
              )
              : configQ.isPending ? <p role="status">Loading Wish List…</p>
              : configQ.isError ? (
                <div role="alert" className="space-y-3">
                  <p>We couldn’t load your workspace context. Please try again.</p>
                  <Button onClick={() => void configQ.refetch()}>Retry</Button>
                </div>
              ) : !configQ.data?.enabled ? (
                <p role="status">Wish List is not yet enabled for submissions.</p>
              ) : configQ.data.readOnly ? (
                <p role="status">Wish submission is unavailable in this read-only session.</p>
              ) : (
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                  <div className="space-y-2">
                    <Label htmlFor="wishlist-wish">Your wish (required)</Label>
                    <Textarea
                      id="wishlist-wish"
                      ref={textareaRef}
                      required
                      rows={3}
                      value={draft.wish}
                      onChange={(e) => changeDraft({ ...draft, wish: e.target.value })}
                      placeholder={profile === "partner" ? "I wish our partner workspace could…" : "I wish Capavate could…"}
                      aria-invalid={Boolean(fieldError || overLimit)}
                      aria-describedby={fieldError ? "wishlist-wish-error" : undefined}
                    />
                    {fieldError && <p id="wishlist-wish-error" role="alert" className="text-sm text-red-700">{fieldError}</p>}
                    {overLimit && !fieldError && <p role="alert" className="text-sm text-red-700">Please keep your wish to 1,000 characters or fewer.</p>}
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">What are you trying to do? <span className="font-normal text-muted-foreground">Optional</span></p>
                    {configQ.data.topicsUnavailable ? (
                      <p className="text-sm text-muted-foreground">Topics unavailable; you can still send your wish.</p>
                    ) : (
                      <>
                        <ChipGroup items={primary} selected={draft.topicCode} onSelect={(code) => changeDraft({ ...draft, topicCode: draft.topicCode === code ? null : code })} />
                        {extended.length > 0 && (
                          <>
                            <button type="button" className="text-sm font-medium underline underline-offset-2 focus-visible:outline" aria-expanded={draft.moreOpen}
                              onClick={() => changeDraft({ ...draft, moreOpen: !draft.moreOpen })}>More topics</button>
                            {draft.moreOpen && <ChipGroup items={extended} selected={draft.topicCode} onSelect={(code) => changeDraft({ ...draft, topicCode: draft.topicCode === code ? null : code })} />}
                            {!draft.moreOpen && selectedExtended && <p className="text-xs text-muted-foreground">Selected: {selectedExtended.label}</p>}
                          </>
                        )}
                      </>
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">How important is it? <span className="font-normal text-muted-foreground">Optional</span></p>
                    <div className="flex flex-wrap gap-2">
                      {configQ.data.importance.map((code) => (
                        <Chip key={code} label={WISH_IMPORTANCE_LABELS[code]} selected={draft.importanceCode === code}
                          onClick={() => changeDraft({ ...draft, importanceCode: draft.importanceCode === code ? null : code })} />
                      ))}
                    </div>
                  </div>
                  {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                  <Button type="submit" disabled={sending || blank || overLimit} className="w-full min-h-11">Send wish</Button>
                  <p className="text-xs text-muted-foreground">Just your idea is enough. Everything else is optional.</p>
                  <p className="text-xs text-muted-foreground">{PRIVACY_COPY}</p>
                </form>
              )}
        </DialogContent>
      </Dialog>
  );
}

function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={selected} onClick={onClick}
    className="min-h-11 rounded-full border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cv-color-primary)]"
    style={selected ? { backgroundColor: "var(--cv-color-primary)", color: "white", borderColor: "var(--cv-color-primary)" } : undefined}
  >{label}</button>;
}
function ChipGroup({ items, selected, onSelect }: { items: WishTopicOption[]; selected: string | null; onSelect: (code: string) => void }) {
  return <div className="flex flex-wrap gap-2">{items.map((topic) =>
    <Chip key={topic.code} label={topic.label} selected={selected === topic.code} onClick={() => onSelect(topic.code)} />)}</div>;
}
