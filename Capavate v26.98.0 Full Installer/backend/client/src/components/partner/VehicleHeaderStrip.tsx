/**
 * MSPV Wave 5 · GC (LD-W5-10, LD-W5-11) — the vehicle header strip.
 *
 * Inserted directly above `SpvDetailTabs` on the partner vehicle page. It reads
 * only facts the page already holds or already reads elsewhere, through the
 * same query keys, so it makes no request of its own that the page does not:
 *   · the selected vehicle's detail payload (`GET /api/partner/me/spv/:id`):
 *     name, status, legal form, currency, subscriptions, target, deployments and
 *     fee rows;
 *   · the managed-tier facts (`useManagedFacts`, the same key as
 *     `ManagedVehicleHeader`), only to decide which next-step rule applies;
 *   · the administration term (`useTermResponse`, the same key as
 *     `TermHeaderLine`);
 *   · the launch sign-offs (`GET …/signoffs`, the same key and default reader
 *     as `SpvAttestationStatusNotice`);
 *   · for a managed vehicle, the closing read (`useClosingRead`, the one key the
 *     Closing panel and the Administration rail badge share).
 * A fact that is absent reads "not recorded"; a read that failed says so; no
 * figure is estimated, defaulted or summed across currencies.
 *
 * The managed facts `ManagedVehicleHeader` prints (administrator, since,
 * services agreement) are not repeated here; that card keeps its place.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { GuidanceHelp } from "@/components/GuidanceHelp";
import { GuidanceText } from "@/lib/guidance";
import { GuidanceTitle } from "@/components/partner/managed/managedApi";
import { useManagedFacts } from "@/components/partner/ManagedAdministration";
import { useTermResponse } from "@/components/partner/managed/termApi";
import { closingEvaluationOf, useClosingRead } from "@/components/partner/managed/closingQuery";
import { closingItemTarget } from "@/components/partner/managed/closingItemTargets";
import { useVehicleTabNavigator } from "@/components/partner/vehicleTabNavigation";
import type { SpvDetail } from "@/components/partner/SpvDetailTabs";
import { spvStatusLabel } from "@/lib/partnerDisplay";
import { displayCompanyMinor } from "@/lib/money/companyMoneyOnRecord";
import { formatMinor } from "@/lib/currency";
import { summariseCommittedCapital } from "@shared/spvCommittedCapital";
import { SPV_LEGAL_FORM_LABELS } from "@shared/spvLegalForm";

export const STRIP_NOT_RECORDED = "not recorded";
export const STRIP_NO_BLOCKING_ITEM = "No blocking item";

interface Props {
  spvId: string;
  detail: SpvDetail;
  currency: string;
  /** Scroll this strip to the top of the scrolling container once, after it first renders. Used when the
   *  page was opened on a vehicle through a deep link (?spv=…), so the console is the first screen
   *  (U8) rather than the introduction and the vehicle list above it. Nothing above is removed. */
  scrollIntoViewOnMount?: boolean;
}

type NextStep =
  | { kind: "pending" }
  | { kind: "unreadable"; text: string }
  | { kind: "none" }
  | { kind: "closing_item"; itemKey: string }
  | { kind: "fact"; text: string; tab?: { value: string; destination: string } };

function Tile({ caption, value, note, testid }: { caption: string; value: ReactNode; note?: ReactNode; testid: string }) {
  return (
    <div className="min-w-0 rounded-md border bg-[var(--cv-color-surface-2,#f8fafc)] px-3 py-2" data-testid={testid}>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--cv-color-text-muted)]">{caption}</div>
      <div className="text-sm font-semibold text-[color:var(--cv-color-navy)]" data-testid={`${testid}-value`}>{value}</div>
      {note ? <div className="text-[11px] text-[var(--cv-color-text-muted)]" data-testid={`${testid}-note`}>{note}</div> : null}
    </div>
  );
}

export default function VehicleHeaderStrip({ spvId, detail, currency, scrollIntoViewOnMount = false }: Props) {
  const spv = detail.spv ?? {};
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (!scrollIntoViewOnMount || scrolledRef.current || !sectionRef.current) return;
    scrolledRef.current = true;
    if (typeof sectionRef.current.scrollIntoView === "function") {
      sectionRef.current.scrollIntoView({ block: "start" });
    }
  }, [scrollIntoViewOnMount]);
  const managedQ = useManagedFacts(spvId);
  const managedKnown = managedQ.isSuccess;
  const isManaged = managedKnown && Boolean(managedQ.data?.managed);
  const termQ = useTermResponse(spvId);
  const signoffsQ = useQuery<{ signoffs?: unknown[] }>({
    queryKey: ["/api/partner/me/spv", spvId, "signoffs"],
    enabled: Boolean(spvId),
  });
  const closingQ = useClosingRead<unknown>(spvId, { enabled: isManaged });
  const navigate = useVehicleTabNavigator(spvId);

  /* Committed and investors: the shared committed-capital summary, the same one the Overview reads. */
  const subs = Array.isArray(detail.subscriptions) ? detail.subscriptions : null;
  const committed = subs ? summariseCommittedCapital(subs) : null;
  const pendingRows = committed ? committed.pendingByStatus.reduce((n, p) => n + p.rows, 0) : 0;
  const target = typeof spv.targetRaiseMinor === "number" && spv.targetRaiseMinor > 0
    ? formatMinor(spv.targetRaiseMinor, currency, { locale: "en-US", currencyDisplay: "code" })
    : null;

  /* Deployed: deployments in the deployed state, in the vehicle's own currency only. */
  const deployments = Array.isArray(detail.deployments) ? detail.deployments : null;
  const deployed = deployments
    ? deployments.filter((d) => d.status === "deployed")
    : null;
  const otherCurrency = deployed
    ? deployed.some((d) => typeof (d as { currency?: unknown }).currency === "string" && (d as { currency?: string }).currency !== currency)
    : false;
  const deployedUsable = deployed ? deployed.every((d) => Number.isInteger(d.amountMinor)) : false;
  const deployedMinor = deployed && deployedUsable && !otherCurrency
    ? deployed.reduce((sum, d) => sum + BigInt(d.amountMinor), BigInt(0))
    : null;

  /* Term: the administration term of a managed vehicle. */
  const term = termQ.isSuccess ? termQ.data?.term ?? null : null;

  /* Attestation: whether a launch sign-off is on record. */
  const signoffs = signoffsQ.isSuccess && Array.isArray(signoffsQ.data?.signoffs) ? signoffsQ.data!.signoffs! : null;

  /* Fee schedule: the detail payload's fee rows, as the Fees tab reads them. */
  const feesUnknown = detail.feeSummary?.feesUnknown === true;
  const feeRows = Array.isArray(detail.fees) ? detail.fees : null;

  const nextStep: NextStep = (() => {
    if (!managedKnown) return managedQ.isError ? { kind: "unreadable", text: "The next step could not be read." } : { kind: "pending" };
    if (isManaged) {
      if (closingQ.isPending) return { kind: "pending" };
      const ev = closingQ.isError ? null : closingEvaluationOf(closingQ.data);
      if (!ev) return { kind: "unreadable", text: "The closing checks could not be read." };
      const blocked = ev.items.find((i) => i.state === "blocked");
      return blocked ? { kind: "closing_item", itemKey: blocked.key } : { kind: "none" };
    }
    if (signoffsQ.isPending) return { kind: "pending" };
    if (!signoffs) return { kind: "unreadable", text: "The launch attestation could not be read." };
    if (signoffs.length === 0) return { kind: "fact", text: "No launch attestation is on record for this vehicle." };
    if (feesUnknown || !feeRows) return { kind: "unreadable", text: "The fee schedule could not be read." };
    if (feeRows.length === 0) return { kind: "fact", text: "No fee schedule is recorded for this vehicle.", tab: { value: "fees", destination: "Fees" } };
    return { kind: "none" };
  })();

  const closingTarget = nextStep.kind === "closing_item" ? closingItemTarget(nextStep.itemKey) : null;
  const legalFormLabel = typeof detail.legalForm === "string" && Object.prototype.hasOwnProperty.call(SPV_LEGAL_FORM_LABELS, detail.legalForm)
    ? SPV_LEGAL_FORM_LABELS[detail.legalForm as keyof typeof SPV_LEGAL_FORM_LABELS]
    : null;

  return (
    <section ref={sectionRef} className="mb-3 rounded-md border bg-white p-3" aria-label="Vehicle summary" data-testid={`vehicle-header-strip-${spvId}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-[color:var(--cv-color-navy)]" data-testid="vehicle-strip-name">{spv.name || STRIP_NOT_RECORDED}</h3>
        <span className="rounded-full border px-2 py-0.5 text-xs" data-testid="vehicle-strip-status">{spv.status ? spvStatusLabel(spv.status) : `Status ${STRIP_NOT_RECORDED}`}</span>
        <span className="text-xs text-[var(--cv-color-text-muted)]" data-testid="vehicle-strip-legal-form">{legalFormLabel ?? `Legal form ${STRIP_NOT_RECORDED}`}</span>
        <span className="text-xs text-[var(--cv-color-text-muted)]" data-testid="vehicle-strip-currency">{currency}</span>
        <GuidanceHelp k="vehicle.header.about" label="About this header" audience="partner" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-5">
        <Tile
          caption="Committed"
          testid="vehicle-strip-committed"
          value={committed ? displayCompanyMinor(committed.committedMinor, currency, { currencyDisplay: "code" }) : STRIP_NOT_RECORDED}
          note={target ? `target raise ${target}` : `target raise ${STRIP_NOT_RECORDED}`}
        />
        <Tile
          caption="Investors"
          testid="vehicle-strip-investors"
          value={committed ? String(committed.committedRows) : STRIP_NOT_RECORDED}
          note={committed ? `${committed.committedRows} committed, ${pendingRows} at a pre-commitment stage` : undefined}
        />
        <Tile
          caption="Deployed"
          testid="vehicle-strip-deployed"
          value={deployedMinor !== null ? displayCompanyMinor(deployedMinor, currency, { currencyDisplay: "code" }) : deployed && otherCurrency ? "in more than one currency, see the Deployments tab" : STRIP_NOT_RECORDED}
          note={deployments ? `${deployed!.length} deployed of ${deployments.length} recorded` : undefined}
        />
        <Tile
          caption="Term"
          testid="vehicle-strip-term"
          value={term ? <GuidanceText k={term.guidanceKey} audience="partner" /> : isManaged && termQ.isError ? "could not be read" : STRIP_NOT_RECORDED}
          note={term?.termEnd ? `ends ${term.termEnd}` : undefined}
        />
        <Tile
          caption="Attestation"
          testid="vehicle-strip-attestation"
          value={signoffs ? (signoffs.length > 0 ? "on record" : "not on record") : signoffsQ.isError ? "could not be read" : signoffsQ.isPending ? "" : STRIP_NOT_RECORDED}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm" data-testid="vehicle-strip-next-step" data-next-kind={nextStep.kind}>
        <span className="font-semibold">Next step</span>
        <span data-testid="vehicle-strip-next-step-text">
          {nextStep.kind === "none" ? STRIP_NO_BLOCKING_ITEM
            : nextStep.kind === "closing_item" ? <GuidanceTitle k={`closing.item.${nextStep.itemKey}`} />
            : nextStep.kind === "fact" || nextStep.kind === "unreadable" ? nextStep.text
            : null}
        </span>
        {navigate && nextStep.kind === "fact" && nextStep.tab ? (
          <button type="button" className="ml-auto rounded-md border px-2 py-1 text-xs font-medium" onClick={() => navigate(nextStep.tab!.value)} data-testid="vehicle-strip-next-step-fix">
            {`Fix in ${nextStep.tab.destination}`}
          </button>
        ) : null}
        {navigate && closingTarget ? (
          <button
            type="button"
            className="ml-auto rounded-md border px-2 py-1 text-xs font-medium"
            onClick={() => navigate(closingTarget.kind === "vehicle_tab" ? closingTarget.tab : "managed")}
            data-testid="vehicle-strip-next-step-fix"
          >
            {`Fix in ${closingTarget.kind === "vehicle_tab" ? closingTarget.destination : "Administration"}`}
          </button>
        ) : null}
      </div>
    </section>
  );
}
