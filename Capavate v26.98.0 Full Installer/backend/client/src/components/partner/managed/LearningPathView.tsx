/**
 * MSPV Wave 1 · G5 · W1-18 · the shared body of a learning path page. Each step
 * shows its title and body from guidance records named
 * learning.<path>.<step>.title and .body, the person marks a step done with a button, and
 * the record of completed steps is kept on the server.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useGuidance, GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import { GuidanceBlock, ManagedErrorText, managedJson } from "./managedApi";

/** Seeded path titles (0278:475, :485), keyed by path. Map keys deliberately do not start with a guidance namespace. */
const LEARNING_PATH_TITLE_FALLBACK: Readonly<Partial<Record<string, string>>> = {
  first_managed_vehicle: "Your first managed vehicle",
  first_vehicle_subscription: "Your first vehicle subscription",
};
/** Seeded step titles (0278:468-489), keyed "<path>.<step>". A step outside this map keeps the unavailable sentence. */
const LEARNING_STEP_TITLE_FALLBACK: Readonly<Partial<Record<string, string>>> = {
  "first_managed_vehicle.closing": "Complete a closing",
  "first_managed_vehicle.documents": "Issue and execute documents",
  "first_managed_vehicle.fees": "Read the fee statement",
  "first_managed_vehicle.investors": "Bring in investors",
  "first_managed_vehicle.wizard": "Set up the vehicle",
  "first_vehicle_subscription.funding": "Send your funds",
  "first_vehicle_subscription.signature": "Sign",
  "first_vehicle_subscription.subscription_pack": "Review the subscription pack",
  "first_vehicle_subscription.vehicle_terms": "Read the vehicle terms",
  "first_vehicle_subscription.your_details": "Confirm your details",
};

interface LearningState {
  ok: boolean;
  pathKey: string;
  steps: Array<{ stepKey: string; completedAt: string | null }>;
  complete: boolean;
  completedAt: string | null;
}

export default function LearningPathView({ pathKey, apiBase }: { pathKey: string; apiBase: "/api/partner/me/learning" | "/api/investor/me/learning" }) {
  const qc = useQueryClient();
  const url = `${apiBase}/${pathKey}`;
  const state = useQuery<LearningState>({ queryKey: [url], queryFn: () => managedJson<LearningState>("GET", url) });
  const mark = useMutation({
    mutationFn: (stepKey: string) => managedJson<LearningState>("POST", url, { stepKey }),
    onSuccess: (data) => { qc.setQueryData([url], data); },
  });
  const stepKeys = state.data?.steps.map((s) => s.stepKey) ?? [];
  const keys = stepKeys.flatMap((s) => [`learning.${pathKey}.${s}.title`, `learning.${pathKey}.${s}.body`]);
  const g = useGuidance([`learning.${pathKey}.title`, `learning.${pathKey}.body`, "learning.step.done", "learning.step.mark_done", "learning.progress.what", ...keys]);

  if (state.isError) return <ManagedErrorText error={state.error} />;
  if (state.isPending || g.status === "loading" || !state.data) return null;
  const doneCount = state.data.steps.filter((s) => s.completedAt).length;
  const text = (k: string, field: "title" | "body", fallback?: string) => (g.records[k] ? (g.records[k][field] ?? "") : fallback ?? GUIDANCE_UNAVAILABLE_TEXT);

  return (
    <div className="space-y-4" data-testid={`learning-${pathKey}`}>
      <div>
        <h2 className="text-lg font-semibold">{text(`learning.${pathKey}.title`, "title", LEARNING_PATH_TITLE_FALLBACK[pathKey]) || text(`learning.${pathKey}.title`, "body")}</h2>
        <p className="text-sm">{text(`learning.${pathKey}.body`, "body")}</p>
      </div>
      <div data-testid="learning-progress">
        <div role="progressbar" aria-valuemin={0} aria-valuemax={state.data.steps.length} aria-valuenow={doneCount} aria-label={text("learning.progress.what", "body")} className="h-2 w-full rounded bg-muted">
          <div className="h-2 rounded bg-primary" style={{ width: `${(doneCount / state.data.steps.length) * 100}%` }} />
        </div>
      </div>
      <ol className="space-y-3">
        {state.data.steps.map((s) => {
          const tk = `learning.${pathKey}.${s.stepKey}.title`;
          const bk = `learning.${pathKey}.${s.stepKey}.body`;
          return (
            <li key={s.stepKey} className="rounded-md border p-3" data-testid={`learning-step-${s.stepKey}`}>
              <p className="text-sm font-semibold">{text(tk, "title", LEARNING_STEP_TITLE_FALLBACK[`${pathKey}.${s.stepKey}`]) || text(tk, "body")}</p>
              <p className="text-sm">{text(bk, "body")}</p>
              <div className="mt-2">
                {s.completedAt ? (
                  <p className="text-sm" data-testid={`learning-done-${s.stepKey}`}>{text("learning.step.done", "body")} {s.completedAt.slice(0, 10)}</p>
                ) : (
                  <Button size="sm" variant="outline" disabled={mark.isPending} onClick={() => mark.mutate(s.stepKey)} data-testid={`learning-mark-${s.stepKey}`}>
                    {text("learning.step.mark_done", "title", "Mark done") || text("learning.step.mark_done", "body")}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {mark.isError ? <ManagedErrorText error={mark.error} /> : null}
      <GuidanceBlock k="learning.progress.what" />
    </div>
  );
}
