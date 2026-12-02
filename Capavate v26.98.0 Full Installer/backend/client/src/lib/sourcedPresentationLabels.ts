/** A promotion's moderation decision is separate from the company's progress towards presentation. */
const progressLabels: Record<string, string> = {
  payment_pending: "Awaiting application fee", submitted: "Submitted", reviewing: "Under review",
  invited: "Invited", waitlisted: "Waitlisted", accepted: "Approved, awaiting administrative fee",
  listed: "Presented", expired: "Expired", withdrawn: "Withdrawn", rejected: "Rejected",
};
const sourcingLabels: Record<string, string> = {
  not_moderated: "Approved through referral", awaiting_company: "Awaiting company application",
  listed: "Presented", pre_dates_fees: "Presented before fees", not_applicable: "Not applicable",
};
export function sourcedPresentationLabel(value: string): string {
  const [kind, status] = value.split(":");
  return (kind === "in_progress" ? progressLabels[status] : sourcingLabels[kind]) ?? "Status unavailable";
}
export function sourcedProgressSentenceState(value: string): string {
  if (value === "in_progress:payment_pending") return "awaiting the application fee";
  if (value === "in_progress:accepted") return "approved and awaiting the administrative fee";
  return sourcedPresentationLabel(value).toLowerCase();
}
