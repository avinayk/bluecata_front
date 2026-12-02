/**
 * Partner API hub · Wave 2 · Group C — what the sponsorship and delivery DOM tests share on top of the
 * Wave 1 harness (`api_w1_c_harness.tsx`): the seeded wording of both seeds (0306 and 0308) and the
 * JSON of W2_INTERFACES section 4. The fetch boundary, the mount and the helpers are the Wave 1 ones.
 */
import { PARTNER_INTAKE_ADMIN_SEED } from "@/components/admin/partnerIntegrations/adminCopy.generated";
import { PARTNER_INTAKE_ADMIN_SEED_W2 } from "@/components/admin/partnerIntegrations/adminCopy.apiW2.generated";
/* PIN MOVE (lead, intake partner billing post-build fold, A-14/B-3, R-N-34): the page reads the latest seeded version
   of a record, so where seed 0315 supersedes a Wave 2 record (plans.invoice_policy v2) the harness reads 0315 first. */
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "@/components/admin/partnerIntegrations/adminCopy.partnerBilling.generated";
/* PIN MOVE (Group C, R-C-23): seed 0320 supersedes webhooks.activate and adds the probe records on the Webhooks tab. */
import { PARTNER_INTAKE_ADMIN_SEED_WAVE_C } from "@/components/admin/partnerIntegrations/adminCopy.waveC.generated";
import { T0, T1 } from "./api_w1_c_harness";

const record = (key: string) => {
  const full = `partner_intake.admin.${key}`;
  const found = PARTNER_INTAKE_ADMIN_SEED_WAVE_C[full] ?? PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING[full] ?? PARTNER_INTAKE_ADMIN_SEED_W2[full] ?? PARTNER_INTAKE_ADMIN_SEED[full];
  if (!found) throw new Error(`no seeded record ${full}`);
  return found;
};
/** The seeded body of a record of either seed, with its slots filled as the page fills them. */
export const body = (key: string, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), record(key).body);
/** The seeded title of a record of either seed, with its slots filled. */
export const title = (key: string, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), record(key).title as string);

export const T2 = "2027-05-02T11:30:00.000Z";

/* ---------- the JSON shapes of W2_INTERFACES section 4 ---------- */
export const plan = (over: Record<string, unknown> = {}) => ({
  id: "pl_1", planCode: "NW-ANNUAL", displayName: "Northwind annual membership", version: 2, status: "active", accessProfile: "full",
  sponsoredTermMonths: 12, wholesaleMinor: 120000, currency: "USD", intentionalZeroReason: null, invoicePolicy: "annual_advance",
  postTermShareMode: "none", claimWindowDays: 30, consentGuidanceId: "g_consent_1", consentVersion: 3, effectiveFrom: T1, effectiveTo: null,
  supersedesId: "pl_0", createdAt: T0, activatedAt: T1, retiredAt: null, retireReason: null,
  sponsorships: { pending: 4, active: 9, held: 1, ended: 2, revoked: 3 }, ...over,
});

export const sponsorship = (over: Record<string, unknown> = {}) => ({
  id: "sp_1", companyId: "co_1", companyName: "Acme Robotics", externalRef: "NW-0001", planCode: "NW-ANNUAL", planVersion: 2,
  state: "pending_acceptance", holdReason: null, startsAt: null, endsAt: null, wholesaleMinor: 120000, currency: "USD",
  acceptedAt: null, revokedAt: null, revokeReason: null, createdAt: T0, ...over,
});

export const obligation = (over: Record<string, unknown> = {}) => ({
  id: "ob_1", companyId: "co_1", companyName: "Acme Robotics", externalRef: "NW-0001", planCode: "NW-ANNUAL", amountMinor: 120000,
  currency: "USD", state: "pending", serviceStartAt: T1, serviceEndAt: T2, recordedAt: T1, invoiceReference: null, invoicedAt: null,
  paidReference: null, paidAt: null, writtenOffReason: null, writtenOffAt: null, ...over,
});

export const webhook = (over: Record<string, unknown> = {}) => ({
  id: "wh_1", url: "https://hooks.northwind.example/capavate", status: "pending",
  subscribedEvents: ["founder.invitation_accepted", "sponsorship.activated"], activeSigningVersion: null, pendingSigningVersion: 1,
  verifiedAt: null, createdAt: T0, updatedAt: T1, deliveries: { queued: 3, delivering: 1, delivered: 40, deadLetter: 2 },
  lastTest: null, ...over,
});

export const delivery = (over: Record<string, unknown> = {}) => ({
  id: "dl_1", eventId: "evt_1", eventType: "founder.invitation_accepted", endpointId: "wh_1", status: "queued", attempts: 2,
  nextRetryAt: T2, lastHttpStatus: 503, lastErrorCode: "HTTP_5XX", deliveredAt: null, replayedFromId: null, createdAt: T0, updatedAt: T1, ...over,
});
