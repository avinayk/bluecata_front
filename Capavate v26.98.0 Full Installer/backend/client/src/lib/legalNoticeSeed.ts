/**
 * v26.94.0 — the seeded words of a Collective legal or admin Guidance record of this release (migration 0322), from
 * the generated build output of the same item files. Used only while no approved record can be read.
 */
import { COLLECTIVE_WAVE_D_SEED } from "./collectiveCopy.waveD.generated";
import { ADMIN_WAVE_D_SEED } from "./adminCopy.waveD.generated";

export function waveDSeedWords(key: string): { readonly title: string | null; readonly body: string } | undefined {
  return (COLLECTIVE_WAVE_D_SEED as Record<string, { title: string | null; body: string }>)[key]
    ?? (ADMIN_WAVE_D_SEED as Record<string, { title: string | null; body: string }>)[key];
}
