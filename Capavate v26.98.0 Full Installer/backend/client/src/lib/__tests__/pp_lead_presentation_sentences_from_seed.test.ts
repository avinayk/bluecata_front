/**
 * Wave P lead integration (A-WP-14, section 5) — the founder and admin presentation sentences the pages fall back to
 * are the seeded wording of migration 0319 (one source: the item files), never a hand copy that can drift.
 */
import { describe, it, expect } from "vitest";
import { PRESENTATION_FEE_SEED } from "@/lib/presentationFeeCopy.generated";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";
import { PRESENTATION_ADMIN_SENTENCES, PRESENTATION_FOUNDER_SENTENCES } from "@/lib/presentationFees";

describe("presentation sentences come from the generated seed", () => {
  it("every founder sentence is a seeded record with a non-empty body", () => {
    for (const [key, body] of Object.entries(PRESENTATION_FOUNDER_SENTENCES)) {
      expect(PRESENTATION_FEE_SEED[key], key).toBeTruthy();
      /* Moved in release 26.94.0 (C4): the two apply-page review sentences now read version 2 of the record (migration 0322) first. */
      expect(body, key).toBe(COLLECTIVE_WAVE_D_SEED[key]?.body ?? PRESENTATION_FEE_SEED[key].body);
      expect(body.trim().length, key).toBeGreaterThan(0);
    }
    expect(Object.keys(PRESENTATION_FOUNDER_SENTENCES).length).toBeGreaterThanOrEqual(20);
  });

  it("every admin sentence is a seeded record with a non-empty body", () => {
    for (const [key, body] of Object.entries(PRESENTATION_ADMIN_SENTENCES)) {
      expect(PRESENTATION_FEE_SEED[key], key).toBeTruthy();
      expect(body, key).toBe(PRESENTATION_FEE_SEED[key].body);
      expect(body.trim().length, key).toBeGreaterThan(0);
    }
    expect(Object.keys(PRESENTATION_ADMIN_SENTENCES).length).toBeGreaterThanOrEqual(6);
  });
});
