/**
 * Partner Integration API hub · Wave 3 · the founder route policy for a company's access profile
 * (W3_INTERFACES section 6, AM-API-46). App.tsx places it inside RequireAuth and, where a page has one today,
 * outside RequireActiveSubscription:
 *
 *   <RequireAuth>
 *     <RequireAccessProfile network={<FounderRounds readOnly />}>
 *       <RequireActiveSubscription><FounderRounds /></RequireActiveSubscription>
 *     </RequireAccessProfile>
 *   </RequireAuth>
 *
 * What it renders, by the reading of useAccessProfile for the founder's active company:
 *
 *   session or profile loading   the same skeleton the membership gate shows while it waits.
 *   unavailable                  the "could not be opened" record (partner_intake.access.unavailable) and
 *                                nothing else: no page, no write control, never a redirect to Subscribe.
 *   none, legacy, full           `children`, untouched: the membership gate inside behaves exactly as today.
 *   network                      `network`, the page in its read-only form, without the membership gate.
 *                                A page that is not part of the network offer passes no `network`, and its
 *                                `children` render, so its membership gate redirects exactly as today.
 *
 * No membership status is read, written or imitated here: the network offer is opened by the company's
 * access profile alone.
 *
 * RoundWizardEntryGate is the same policy for the new-round wizard: a network company sees the lock block
 * in place of the wizard.
 *
 * RequireRoundAccessProfile is the same policy for a page addressed by a round id (/founder/rounds/:id): the
 * company asked about is the round's own company, read from the round the page itself reads, not the session's
 * active company (Wave 3 review B-MF-01: a founder who owns two companies may open one company's round while the
 * other is active, and the mode must follow the round).
 */
import type { ReactNode } from "react";
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useEntitlement } from "@/lib/entitlement";
import { useAccessProfile } from "@/lib/accessProfile";
import { useGuidance } from "@/lib/guidance";
import { AccessLock } from "@/components/founder/AccessLock";
import { PARTNER_INTAKE_ACCESS_UNAVAILABLE } from "@shared/partnerIntakeAccessCopy";

const UNAVAILABLE_KEYS = [PARTNER_INTAKE_ACCESS_UNAVAILABLE.key] as const;

/** Shown in place of a page whose company's access profile could not be read. It offers no control. */
export function AccessProfileUnavailable() {
  const g = useGuidance(UNAVAILABLE_KEYS, { audience: "founder" });
  const record = g.records[PARTNER_INTAKE_ACCESS_UNAVAILABLE.key];
  return (
    <div className="p-6" data-testid="access-profile-unavailable">
      <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-900" role="alert" aria-busy={g.status === "loading"}>
        {g.status !== "loading" && (
          <>
            <div className="font-semibold" data-testid="access-profile-unavailable-title">{record?.title ?? PARTNER_INTAKE_ACCESS_UNAVAILABLE.title}</div>
            <p className="mt-1" data-testid="access-profile-unavailable-body">{record?.body || PARTNER_INTAKE_ACCESS_UNAVAILABLE.body}</p>
          </>
        )}
      </div>
    </div>
  );
}

function GateSkeleton({ testId }: { testId: string }) {
  return (
    <div className="p-6" data-testid={testId}>
      <div className="h-4 w-32 bg-muted animate-pulse rounded" />
    </div>
  );
}

function GateByCompany({ companyId, loading, children, network }: { companyId: string; loading: boolean; children: ReactNode; network?: ReactNode }) {
  const reading = useAccessProfile(companyId);
  /* While the session (or the round) is being read there is no company to ask about; hold on the skeleton, as
     the membership gate does, rather than render a page that may turn out to be read-only. Once that read has
     finished, a session with no active company has no access profile to ask about and the children render as
     today. */
  if (loading) return <GateSkeleton testId="access-profile-gate-entitlement-loading" />;
  if (reading.status === "loading") return <GateSkeleton testId="access-profile-gate-loading" />;
  if (reading.status === "unavailable") return <AccessProfileUnavailable />;
  if (reading.status === "network" && network !== undefined) return <>{network}</>;
  return <>{children}</>;
}

export function RequireAccessProfile({ children, network }: { children: ReactNode; network?: ReactNode }) {
  const { data: entCtx, isLoading: entLoading } = useEntitlement();
  const companyId = entCtx?.founder?.activeCompanyId ?? "";
  return <GateByCompany companyId={companyId} loading={entLoading} network={network}>{children}</GateByCompany>;
}

/**
 * The gate of a page addressed by a round id: the company asked about is the round's. It shares the page's own
 * round query (`["/api/rounds", id]`), so no second request is made. A round that cannot be read (404, 403, a
 * failure) leaves the children to render: the page shows its own "not found" state exactly as today.
 */
export function RequireRoundAccessProfile({ children, network }: { children: ReactNode; network?: ReactNode }) {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";
  const round = useQuery<{ companyId?: string | null }>({ queryKey: ["/api/rounds", id], enabled: !!id });
  const companyId = round.isSuccess ? String(round.data?.companyId ?? "") : "";
  return <GateByCompany companyId={companyId} loading={!!id && round.isPending} network={network}>{children}</GateByCompany>;
}

/** The page a network founder sees where the new-round wizard would open. */
export function RoundWizardLocked() {
  const { data: entCtx } = useEntitlement();
  const companyId = entCtx?.founder?.activeCompanyId ?? "";
  return (
    <div className="p-6" data-testid="round-wizard-locked">
      <AccessLock companyId={companyId} surface="round-wizard" />
    </div>
  );
}

/** The entry gate of the new-round wizard: the lock block for a network company, the wizard otherwise. */
export function RoundWizardEntryGate({ children }: { children: ReactNode }) {
  return <RequireAccessProfile network={<RoundWizardLocked />}>{children}</RequireAccessProfile>;
}
