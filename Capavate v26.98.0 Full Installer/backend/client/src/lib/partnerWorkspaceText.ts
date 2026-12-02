/**
 * Release 26.96.0 · the reader for the partner workspace's own wording.
 *
 * usePartnerText(suffixes, enabled) reads the records `partner.workspace.<suffix>` with audience partner, in one
 * request, and returns the title and the body of each as text. A suffix is one of the keys of the generated seed
 * module with its prefix taken off, and the returned functions accept only the suffixes the call listed.
 *
 * While the records are loading, when the read fails and when a key has no approved record, the seeded wording of
 * the same record is returned, so a screen is never blank. An approved record always wins.
 *
 * `enabled` is false until the page knows the partner identity. While it is false no key is requested and the
 * seeded wording is returned.
 */
import { useMemo } from "react";
import { guidanceBody, guidanceTitle, interpolate, useGuidance } from "@/lib/guidance";
import { PARTNER_WAVE_F_SEED, type PartnerWaveFKey } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_G_SEED, type PartnerWaveGKey } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED, type PartnerWaveHKey } from "@/lib/partnerCopy.waveH.generated";

type StripPrefix<K> = K extends `partner.workspace.${infer S}` ? S : never;
export type PartnerTextSuffix = StripPrefix<PartnerWaveFKey | PartnerWaveGKey | PartnerWaveHKey>;
const SEED: Readonly<Record<string, { readonly title: string | null; readonly body: string }>> = { ...PARTNER_WAVE_F_SEED, ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED };

const PREFIX = "partner.workspace.";
const NO_KEYS: readonly string[] = [];

export function usePartnerText<const S extends PartnerTextSuffix>(
  suffixes: readonly S[],
  enabled: boolean,
): {
  title(suffix: S, vars?: Record<string, string | number>): string;
  body(suffix: S, vars?: Record<string, string | number>): string;
} {
  const g = useGuidance(enabled ? suffixes.map((s) => `${PREFIX}${s}`) : NO_KEYS, { audience: "partner" });
  const records = g.status === "ready" ? g.records : null;
  return useMemo(
    () => ({
      title(suffix: S, vars?: Record<string, string | number>): string {
        const key = `${PREFIX}${suffix}`;
        const seed = SEED[key];
        return interpolate(guidanceTitle(g, key, seed?.title ?? seed?.body), vars);
      },
      body(suffix: S, vars?: Record<string, string | number>): string {
        const key = `${PREFIX}${suffix}`;
        return interpolate(guidanceBody(g, key, SEED[key]?.body), vars);
      },
    }),
    // `g` is rebuilt on every render; its status and its record map are what the text depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g.status, records],
  );
}
