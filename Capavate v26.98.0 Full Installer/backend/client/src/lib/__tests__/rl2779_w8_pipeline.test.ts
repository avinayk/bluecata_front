import { expect, it } from "vitest";
import { roundCommitPipeline } from "../roundCommitPipeline";
const input = { companyId: "co", roundId: "round", invitations: [], softCircles: [], fundedQueue: [], ledger: [] };
it("combines all four sources without requiring ledger rows for earlier stages", () => {
  const result = roundCommitPipeline({ ...input,
    invitations: ["pending", "sent", "viewed", "accepted", "declined", "expired", "revoked"].map((state, n) => ({ id: String(n), state })),
    softCircles: [{ id: "sc", status: "confirmed" }],
    fundedQueue: [{ companyId: "co", roundId: "round", invitationId: "i" }],
    ledger: [{ companyId: "co", roundId: "round", invitationId: "j", state: "committed" }],
  });
  expect(result).toEqual({ invited: 7, viewed: 2, soft_circle: 1, signed: 1, funded: 1, committed: 1 });
});
it("does not invent signed/funded invitation states and scopes committed and queued evidence", () => {
  expect(roundCommitPipeline({ ...input,
    invitations: [{ id: "bad", state: "signed" }],
    fundedQueue: [{ companyId: "other", roundId: "round", invitationId: "i" }],
    ledger: [{ companyId: "co", roundId: "other", invitationId: "j", state: "committed" }],
  })).toEqual({ invited: 0, viewed: 0, soft_circle: 0, signed: 0, funded: 0, committed: 0 });
});
