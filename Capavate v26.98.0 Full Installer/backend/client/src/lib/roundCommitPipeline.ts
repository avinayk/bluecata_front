type Invitation = { id: string; state: string; viewedAt?: string | null };
type Circle = { id: string; status: string };
type Entry = { id?: string; invitationId?: string; companyId?: string; roundId?: string; state?: string; kind?: string | null };
/* RL2781 S6 (A-D10) — conversion bookkeeping on the ledger: a SAFE/note converting
   at a priced close (`conversion`) and the closed source row (`conversion_source_closed`)
   are not money committed in this round's funnel. `founder_formation` stays counted.
   Rows without `kind` (the Postgres ledger path) are all counted (L-A2). */
const CONVERSION_KINDS = new Set(["conversion", "conversion_source_closed"]);
const INVITATION_STATES = new Set(["pending", "sent", "viewed", "accepted", "declined", "expired", "revoked"]);

/** Display-only counts. Each source proves its stage, never a fabricated invitation state. */
export function roundCommitPipeline(input: {
  companyId: string; roundId: string; invitations: Invitation[]; softCircles: Circle[];
  fundedQueue: Entry[]; ledger: Entry[];
}) {
  const invites = [...new Map(input.invitations.map(row => [row.id, row])).values()];
  const circles = [...new Map(input.softCircles.map(row => [row.id, row])).values()];
  const scoped = (rows: Entry[]) => rows.filter(row => row.companyId === input.companyId && row.roundId === input.roundId);
  const uniqueCount = (rows: Entry[]) => new Set(rows.map(row => row.invitationId ?? row.id)).size;
  return {
    invited: invites.filter(row => INVITATION_STATES.has(row.state)).length,
    viewed: invites.filter(row => INVITATION_STATES.has(row.state) && (row.state === "viewed" || row.state === "accepted" || !!row.viewedAt)).length,
    soft_circle: circles.filter(row => ["intent", "confirmed", "wired", "committed", "lapsed"].includes(row.status)).length,
    signed: circles.filter(row => ["confirmed", "wired", "committed"].includes(row.status)).length,
    funded: uniqueCount(scoped(input.fundedQueue)),
    committed: uniqueCount(scoped(input.ledger).filter(row => row.state === "committed" && !CONVERSION_KINDS.has(row.kind ?? ""))),
  };
}
