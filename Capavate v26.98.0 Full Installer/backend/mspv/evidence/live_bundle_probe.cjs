// Read-only string inventory of the reused, anonymous live entry bundle.
const fs = require("node:fs");
const crypto = require("node:crypto");
const bytes = fs.readFileSync(__dirname + "/live_bundle.js");
const body = bytes.toString("utf8");
const groups = {
  "W0-01": ["/collective/partner/spvs/:id", "/collective/partner/funds/:id", "spv-nav-panel", "spv-nav-total", "Fund value as of", "NAV by limited partner", "/holdings", "/nav", "/reports"],
  "W0-02": ["/api/reporting/vehicles/:kind/:id/mark/override", "/api/reporting/vehicles/", "/mark/override", "Overrides take effect only once approved.", "GP override"],
  "W0-03": ["/api/partner/me/spv/:spvId/deployments/:depId/commit", "/deployments/", "/commit", "Committed", "Funding confirmed"],
  "W0-04": ["Confirm as committed capital", "gp_offline_confirmation_received", "Commitment recorded"],
  "W0-05": ["/admin/partner-billing-ops", "Self-Serve", "self_serve", "managedTier", "management_model"],
  "W0-06": ["/collective/partner/spv-engine/new", "single_deal", "multi_deal_closed", "multi_deal_evergreen", "Single-deal SPV", "Closed-end fund", "Evergreen fund"],
  "W0-07": ["/admin/jurisdictions", "/api/admin/jurisdictions", "Jurisdictions", "jurisdiction-disabled"],
  "W0-08": ["/api/guidance?keys=", "/api/guidance", "/admin/guidance", "/founder/glossary", "/investor/glossary", "What it means", "Why we ask", "What happens next"],
  "W0-09": ["us_exempt", "us_adviser", "ca_class", "ca_resident", "ca_dealer", "finder_registration", 'Public switches the questionnaire to the verification route and allows the Network scope.', 'Needs a confirmation from counsel attached; "pending" blocks opening.', 'The questionnaire rejects non-residents unless relaxed.', "Blocks investor invitations until the lawyer clears it.", "A named administrator is recorded as a provider with read access to the vehicle (no approvals)."],
  "W0-10": ["/api/admin/disclosures/:id/activate", "/api/disclosures/:key", "/api/admin/disclosures/", "/api/disclosures/", "/admin/disclosures", "Disclosure"],
  "W0-11": ["/admin/partner-billing-ops", "/collective/partner/billing", "/founder/billing", "/admin/billing", "Billing", "/fee-statement"],
  "W0-12": ["/collective/partner/spvs/:id", "/collective/partner/spv-engine/new", "/api/partner/me/compliance/", "/esignature", "/lps", "Register the signed subscription doc to unlock LP invites.", "Internal checks passed.", "Will a fund administrator be used?"],
  "W0-13": ["/admin/email", "Confirm as committed capital", "gp_offline_confirmation_received", "lp_commitment_recorded"],
  "W0-14": ["/api/partner/me/esignature/:envelopeId/sign", "/api/partner/me/esignature/", "/sign", "external", "Signed PDF", "signed-upload"],
  "W0-15": ["spvw-audit-events", "spvw2777_launch_signoff_recorded", "/audit", "Audit trail"],
  "W0-16": ["/api/healthz", "/api/health", "/admin/bridge", "/admin/spv-launch-gate", "/collective/partner/spv-templates", "/admin/company-standings", "/api/admin/company-standings", "/collective/partner/funds/:id"],
  "W0-17": ["/api/founder/subscription", "/founder/billing", "/admin/partner-billing-ops", "/collective/partner/billing", "Upgrade"],
};
console.log(JSON.stringify({
  asset: "/assets/index-Bv46sAgd.js",
  bytes: bytes.length,
  sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  method: "Exact, case-sensitive UTF-8 substring search, not DOM or endpoint verification",
  groups: Object.fromEntries(Object.entries(groups).map(([item, strings]) => [
    item, strings.map((text) => ({ text, present: body.includes(text) }))
  ]))
}, null, 2));
