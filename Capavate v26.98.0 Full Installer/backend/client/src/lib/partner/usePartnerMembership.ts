/**
 * Wave C (R-C-4): this file used to hold a second, drifting copy of the soft
 * partner-membership probe. The single implementation now lives in
 * `client/src/lib/usePartnerMembership.ts`; this module re-exports it so every
 * existing import (`@/lib/partner/usePartnerMembership`, and the test mocks of
 * that path) keeps working unchanged.
 */
export { usePartnerMembership, PARTNER_ME_SOFT_URL } from "@/lib/usePartnerMembership";
export type { PartnerMembershipState } from "@/lib/usePartnerMembership";
