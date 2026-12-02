/**
 * WAVE 33 · CP-MSG-01 — the messaging audience notice.
 *
 * WHY THIS COMPONENT EXISTS
 *   `GET /api/comms/users` returns an ARRAY. When it is empty, every Messages
 *   surface on the platform renders the same nothing — and an empty recipient
 *   picker has at least three completely different causes:
 *
 *     1. the viewer genuinely has no peers yet (a new investor, no cap table);
 *     2. the platform owner has switched an audience rule OFF;
 *     3. the owner HAS NOT YET DECIDED whether the rule should exist at all —
 *        which is the live state for the two Consortium Partner rules.
 *
 *   Cause 3 is not a bug and must not be rendered as one, and it is certainly
 *   not something this build may decide on the owner's behalf. So the rule set
 *   is read from `GET /api/comms/audience-policy` and the open question is
 *   stated on screen, with the recommendation that was put to the owner.
 *
 *   The same component mounts on the partner, investor and founder Messages
 *   pages, because the empty audience is one SHARED PLATFORM rule and not a
 *   partner-specific defect.
 *
 * NOTHING IS INVENTED HERE. Every string below is either fixed UI copy or a
 * value the server read out of `comms_audience_rules`. If the endpoint fails,
 * the component renders a stated read-failure rather than a reassuring blank.
 *
 * WHAT THE TWO BLOCKS SAY NOW
 *   The first block names the firm and the companies it works with, and says when a message is marked as sent
 *   on a company's behalf. The second block is drawn for the one rule about the people of a firm's companies,
 *   while that rule is recorded as undecided, and says in one sentence that those people are not added to the
 *   contacts offered. Both read their words from the partner's stored lines. No rule key, description or
 *   recommended setting is drawn.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Info, AlertTriangle, Briefcase } from "lucide-react";
import { usePartnerText } from "@/lib/partnerWorkspaceText";

export interface AudiencePolicy {
  viewerRole: string;
  rules: Array<{
    ruleKey: string;
    appliesToViewerRole: string;
    enabled: boolean;
    requiresOwnerDecision: boolean;
    description: string;
    recommendedDefault: string | null;
  }>;
  pendingOwnerDecision: Array<{
    ruleKey: string;
    description: string;
    recommendedDefault: string | null;
  }>;
  delegatedContext: {
    partnerId: string;
    partnerName: string | null;
    engagements: Array<{ engagementId: string; companyId: string; companyName: string | null }>;
  } | null;
}

/* The one undecided rule the second block speaks about. */
const COMPANY_PEOPLE_RULE = "partner_engaged_company_people";
/* Stands where the company names go while the stored sentence is read, so that the names can be drawn in their
   own element. It is a character no stored line holds, and it is never drawn. */
const NAMES_GO_HERE = "\u001f";

export function MessagingAudienceNotice({ className }: { className?: string }) {
  const q = useQuery<AudiencePolicy>({
    queryKey: ["/api/comms/audience-policy"],
    queryFn: async () => (await apiRequest("GET", "/api/comms/audience-policy")).json(),
  });

  /* WAVE 37 — A MALFORMED 200 IS A READ FAILURE, NOT A CRASH.
   *
   * The header above promises that a failing endpoint "renders a stated
   * read-failure rather than a reassuring blank". That held for a thrown
   * request and for `!q.data`, but NOT for the case that actually occurs: a
   * 200 whose body is missing the arrays. `pendingOwnerDecision.length` on
   * `undefined` throws a TypeError out of render, and because this component
   * sits inside every Messages surface with no error boundary above it, React
   * unmounts the ENTIRE root. The page does not degrade — it disappears,
   * leaving `<div></div>` and taking the conversation list, the refusal banner
   * and its retry button with it.
   *
   * That is strictly worse than the blank this component was written to
   * prevent, and it is how a partner would have experienced any payload skew
   * from `/api/comms/audience-policy`. So an unusable payload is routed into
   * the SAME stated refusal as a failed request. Nothing is invented and
   * nothing is hidden: if the policy cannot be read as a policy, the page says
   * so. The shape check is deliberately narrow — only the two fields this
   * component dereferences — so a genuinely valid payload can never be
   * downgraded into a false refusal. */
  const usable =
    !!q.data &&
    Array.isArray((q.data as AudiencePolicy).pendingOwnerDecision) &&
    Array.isArray((q.data as AudiencePolicy).rules);

  /* The stored lines are requested only when one of the two blocks is drawn, so nothing is asked for a person
     with no firm and no undecided rule, while the policy loads, or when it could not be read. */
  const firm = usable && !q.isError ? (q.data as AudiencePolicy).delegatedContext : null;
  const contactsRule =
    usable && !q.isError && (q.data as AudiencePolicy).pendingOwnerDecision.some((r) => r?.ruleKey === COMPANY_PEOPLE_RULE);
  const text = usePartnerText(
    ["messages.works_with", "messages.no_engagement", "messages.company_people_not_offered"],
    !!firm || contactsRule,
  );

  if (q.isLoading) return null;

  if (q.isError || !q.data || !usable) {
    return (
      <div
        data-testid="audience-policy-unavailable"
        className={`rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive ${className ?? ""}`}
      >
        <AlertTriangle className="inline h-3.5 w-3.5 mr-1.5 -mt-0.5" />
        The messaging audience policy could not be read, so this page cannot say
        who you are able to message. Nothing has been hidden — this is a read
        failure, not an empty audience.
      </div>
    );
  }

  const { delegatedContext } = q.data;
  if (!delegatedContext && !contactsRule) return null;

  /* The stored sentence is split once where the names go. A sentence that does not name the companies is shown
     as written; one that names them a second time shows them once. */
  const worksWith = text.body("messages.works_with", { companies: NAMES_GO_HERE });
  const namesAt = worksWith.indexOf(NAMES_GO_HERE);
  const beforeNames = namesAt < 0 ? worksWith : worksWith.slice(0, namesAt);
  const afterNames = namesAt < 0 ? "" : worksWith.slice(namesAt + NAMES_GO_HERE.length).split(NAMES_GO_HERE).join("");

  return (
    <div className={`space-y-2 ${className ?? ""}`} data-testid="audience-policy-notice">
      {delegatedContext && (
        <div
          data-testid="audience-delegated-context"
          className="rounded-md border border-border bg-muted/40 p-3 text-xs"
        >
          <Briefcase className="inline h-3.5 w-3.5 mr-1.5 -mt-0.5" />
          You are messaging as a member of{" "}
          <span className="font-medium">
            {delegatedContext.partnerName ??
              "your Consortium Partner organisation (name not on file)"}
          </span>
          .{" "}
          {delegatedContext.engagements.length > 0 ? (
            <>
              {beforeNames}
              {namesAt >= 0 && (
                <span className="font-medium">
                  {delegatedContext.engagements
                    .map((e) => e.companyName ?? e.companyId)
                    .join(", ")}
                </span>
              )}
              {afterNames}
            </>
          ) : (
            <>{text.body("messages.no_engagement")}</>
          )}
        </div>
      )}

      {contactsRule && (
        <div
          data-testid="audience-pending-owner-decision"
          className="rounded-md border border-border bg-muted/40 p-3 text-xs"
        >
          <Info className="inline h-3.5 w-3.5 mr-1.5 -mt-0.5" />
          <span className="font-medium">
            {text.title("messages.company_people_not_offered")}
          </span>
          <p className="mt-1">
            {text.body("messages.company_people_not_offered")}
          </p>
        </div>
      )}
    </div>
  );
}

export default MessagingAudienceNotice;
