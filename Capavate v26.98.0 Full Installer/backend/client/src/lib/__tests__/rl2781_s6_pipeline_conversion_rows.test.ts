/**
 * RL2781 · S6 (A4, A-D10) — the commit pipeline's COMMITTED count excludes the
 * conversion rows a priced close writes (`conversion`, `conversion_source_closed`);
 * `founder_formation` stays counted; rows without `kind` (Postgres ledger path)
 * are all counted (L-A2). The first case is the smoke round's ledger shape
 * (funding_commit + 2 × conversion + 2 × conversion_source_closed): live "COMMITTED 5".
 */
import { expect, it } from "vitest";
import { roundCommitPipeline } from "../roundCommitPipeline";

const input = { companyId: "co", roundId: "round", invitations: [], softCircles: [], fundedQueue: [] };
const row = (invitationId: string, kind?: string) => ({ companyId: "co", roundId: "round", invitationId, state: "committed", ...(kind ? { kind } : {}) });

it("funding_commit + 2 conversion + 2 conversion_source_closed → committed 1", () => {
  const ledger = [row("inv_n", "funding_commit"), row("noncash:conv:a", "conversion"), row("noncash:closed:a", "conversion_source_closed"),
    row("noncash:conv:b", "conversion"), row("noncash:closed:b", "conversion_source_closed")];
  expect(roundCommitPipeline({ ...input, ledger }).committed).toBe(1);
});
it("founder_formation rows stay counted on the Formation round", () => {
  expect(roundCommitPipeline({ ...input, ledger: [row("noncash:formation:1", "founder_formation"), row("noncash:formation:2", "founder_formation")] }).committed).toBe(2);
});
it("rows without kind (Postgres path) are all counted — L-A2", () => {
  expect(roundCommitPipeline({ ...input, ledger: [row("inv_n"), row("noncash:conv:a"), row("noncash:closed:a")] }).committed).toBe(3);
});
