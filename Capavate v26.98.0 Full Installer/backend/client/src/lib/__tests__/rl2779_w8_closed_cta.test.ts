import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("every terminal round (closed, closed_funded, closed_aborted, funded) offers a read-only investor CTA — same vocabulary as the close panel", () => {
  const source = readFileSync("client/src/pages/founder/Rounds.tsx", "utf8");
  expect(source).toContain('new Set(["closed", "closed_funded", "closed_aborted", "funded"])');
  const panel = readFileSync("client/src/components/CloseRoundPanel.tsx", "utf8");
  expect(panel).toContain('new Set(["closed", "closed_funded", "closed_aborted", "funded"])');
  expect(source).toContain('CLOSED_STATES.has(r.state) ? "View investors" : "Review investors and confirm funding"');
});
