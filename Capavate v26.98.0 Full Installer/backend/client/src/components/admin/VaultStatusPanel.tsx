/**
 * MSPV Wave 1 · W1-09 · the tax identifier vault status for an administrator: the state of the vault key, the last
 * cutover run and how many legacy values are still in clear text. It reads GET /api/admin/vault/status, which carries
 * counts and investor ids only, never a value. Every sentence comes from a guidance record.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";

interface CutoverRun {
  id: string;
  started_at: string;
  outcome: string;
  rows_moved: number;
  rows_numeric: number;
  rows_masked: number;
  rows_soft_deleted: number;
  malformed_investor_ids: string[];
  pending_after: number | null;
}

export interface VaultStatus {
  keyState: "present" | "absent" | "invalid" | "mismatch";
  cutoverRuns: CutoverRun[];
}

const KEY_STATES = ["present", "absent", "invalid", "mismatch"] as const;
export const VAULT_PANEL_GUIDANCE_KEYS = [
  "vault.panel.title",
  "vault.panel.error",
  "vault.key_policy.first_seen",
  "vault.run.none",
  "vault.run.last",
  "vault.run.malformed",
  ...KEY_STATES.map((s) => `vault.key_state.${s}`),
] as const;

export function VaultStatusPanel() {
  const guidance = useGuidance(VAULT_PANEL_GUIDANCE_KEYS, { audience: "admin" });
  const status = useQuery<VaultStatus>({ queryKey: ["/api/admin/vault/status"], queryFn: async () => (await apiRequest("GET", "/api/admin/vault/status")).json() });
  const last = status.data?.cutoverRuns[0] ?? null;
  return (
    <section className="space-y-2" data-testid="vault-status-panel">
      <h2 className="font-medium">{guidanceBody(guidance, "vault.panel.title")}</h2>
      <p className="text-sm" data-testid="vault-key-policy">{guidanceBody(guidance, "vault.key_policy.first_seen")}</p>
      {status.isError ? <p role="alert" className="text-sm text-red-700" data-testid="vault-status-error">{guidanceBody(guidance, "vault.panel.error")}</p> : null}
      {status.data ? (
        <>
          <p className="text-sm" data-testid="vault-key-state" data-key-state={status.data.keyState}>{guidanceBody(guidance, `vault.key_state.${status.data.keyState}`)}</p>
          {last ? (
            <p className="text-sm" data-testid="vault-last-run">
              {interpolate(guidanceBody(guidance, "vault.run.last"), {
                date: last.started_at.slice(0, 10),
                outcome: last.outcome,
                moved: last.rows_moved,
                pending: last.pending_after ?? 0,
                numeric: last.rows_numeric,
                deleted: last.rows_soft_deleted,
                masked: last.rows_masked,
              })}
            </p>
          ) : (
            <p className="text-sm" data-testid="vault-no-run">{guidanceBody(guidance, "vault.run.none")}</p>
          )}
          {last && last.malformed_investor_ids.length > 0 ? (
            <p className="text-sm" data-testid="vault-malformed">{interpolate(guidanceBody(guidance, "vault.run.malformed"), { ids: last.malformed_investor_ids.join(", ") })}</p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export default VaultStatusPanel;
