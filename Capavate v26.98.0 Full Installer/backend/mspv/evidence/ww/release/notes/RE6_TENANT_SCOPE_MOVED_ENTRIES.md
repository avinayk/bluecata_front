# Ruling RE-6: the seven moved entries of the tenant-scope fence, with the statement of each
This note is not filled into any document. Each entry was read at the old line on the base cce7e3ce and at the new line on the release head; the statement is the same text on both sides. The two statements that run over several lines were compared over seven lines and are identical.
## The seven entries
server/partnerRoutes.ts, function resolveOrCreateConsortiumPartnerId, line 359 on the base and line 361 on this release: .prepare(`SELECT id FROM users WHERE lower(email) = ? AND role = 'consortium_partner' ORDER BY rowid LIMIT 1`).
server/partnerRoutes.ts, function w177OrganizationName, line 1124 and line 1138: .prepare(`SELECT name FROM partner_organizations WHERE id = ? LIMIT 1`).
server/partnerRoutes.ts, function w177Seats, line 1212 and line 1226: .prepare(`SELECT id FROM users WHERE lower(email) = ? AND deleted_at IS NULL LIMIT 1`).
server/partnerRoutes.ts, function body, line 1309 and line 1323: .prepare(`SELECT id, email, name FROM users WHERE lower(email) = ? AND deleted_at IS NULL LIMIT 1`).
server/spvDiscoveryStore.ts, function push, line 111 and line 112: const u = db().prepare(`SELECT email FROM users WHERE id = ? LIMIT 1`).get(userId).
server/spvDiscoveryStore.ts, function invitedSpvIdsFor, line 144 and line 145: `SELECT DISTINCT spv_id, status FROM spv_lp_invite WHERE lower(trim(email)) IN (placeholders) AND deleted_at IS NULL`.
server/spvDiscoveryStore.ts, function reachForSponsoredSpv, line 328 and line 329: `SELECT COUNT(*) AS n FROM spv_lp_invite WHERE spv_id = ? AND deleted_at IS NULL AND status IN ('invited', 'accepted')`.
