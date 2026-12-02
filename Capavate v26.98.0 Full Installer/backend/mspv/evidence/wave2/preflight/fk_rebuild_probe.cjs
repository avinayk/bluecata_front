const Database = require('better-sqlite3');
const fs = require('fs');
const db = new Database(':memory:');
db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE company_referral (id TEXT PRIMARY KEY); CREATE TABLE mf_engagement (id TEXT PRIMARY KEY, status TEXT, company_id TEXT, partner_id TEXT, created_at TEXT, updated_at TEXT);`);
// apply 0239 verbatim
db.exec(fs.readFileSync('migrations/0239_company_referral_requests.sql','utf8').split('\n').slice(0,150).join('\n'));
db.exec(`INSERT INTO company_referral VALUES ('ref1');`);
const cols = db.prepare(`PRAGMA table_info(referral_help_request)`).all().map(c=>c.name);
console.log('parent cols', cols.join(','));
// insert a parent + child row with minimal required values
const row = {};
for (const c of db.prepare(`PRAGMA table_info(referral_help_request)`).all()) {
  if (c.notnull && c.dflt_value === null) row[c.name] = c.type === 'INTEGER' ? 1 : (c.name==='state'?'converted': c.name==='delivery_state'?'pending': c.name==='referral_id'?'ref1': c.name==='id'?'req1':'x');
}
row.purpose = 'A'.repeat(100); row.state='converted'; row.contact_digest='a'.repeat(64); row.terms_version=1; row.version=1;
db.prepare(`INSERT INTO referral_help_request (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map(k=>'@'+k).join(',')})`).run(row);
db.exec(`INSERT INTO referral_engagement_conversion (id, request_id, company_id, partner_id, founder_operation_key, state, created_at, updated_at) VALUES ('cv1','req1','c','p','k','converted','t','t');`);
const sql = `
CREATE TABLE referral_engagement_conversion__w2 AS SELECT * FROM referral_engagement_conversion;
CREATE TABLE referral_help_request__w2 (
${fs.readFileSync('migrations/0239_company_referral_requests.sql','utf8').split('\n').slice(4,40).join('\n').replace('referral_id TEXT NOT NULL REFERENCES','referral_id TEXT REFERENCES')}
  consortium_link_id TEXT,
  purpose_key TEXT NOT NULL DEFAULT 'introduction',
  UNIQUE(requester_user_id, operation_key),
  CHECK ((referral_id IS NOT NULL) + (consortium_link_id IS NOT NULL) = 1)
);
INSERT INTO referral_help_request__w2 (${cols.join(',')}) SELECT ${cols.join(',')} FROM referral_help_request;
DROP TABLE referral_engagement_conversion;
DROP TABLE referral_help_request;
PRAGMA legacy_alter_table = ON;
ALTER TABLE referral_help_request__w2 RENAME TO referral_help_request;
PRAGMA legacy_alter_table = OFF;
CREATE TABLE referral_engagement_conversion (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES referral_help_request(id) ON DELETE RESTRICT,
  company_id TEXT NOT NULL, partner_id TEXT NOT NULL, founder_operation_key TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','converted','review_required')),
  attribution_id TEXT, engagement_id TEXT, failure_code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(company_id, founder_operation_key));
INSERT INTO referral_engagement_conversion SELECT id, request_id, company_id, partner_id, founder_operation_key, state, attribution_id, engagement_id, failure_code, created_at, updated_at FROM referral_engagement_conversion__w2;
DROP TABLE referral_engagement_conversion__w2;
CREATE INDEX IF NOT EXISTS idx_referral_conversion_partner_company ON referral_engagement_conversion(partner_id, company_id, state);
`;
const stmts = sql.split(/;\s*\n/).map(s=>s.trim()).filter(Boolean);
const tx = db.transaction(()=>{ for (const s of stmts) db.exec(s); });
tx();
console.log('fk_check', db.prepare('PRAGMA foreign_key_check').all());
console.log('parent', db.prepare('SELECT id, referral_id, purpose_key, length(purpose) lp FROM referral_help_request').all());
console.log('child', db.prepare('SELECT id, request_id FROM referral_engagement_conversion').all());
console.log('integrity', db.prepare('PRAGMA integrity_check').all());
// non-referral row works
db.exec(`INSERT INTO referral_help_request (${cols.filter(c=>c!=='referral_id').join(',')}, consortium_link_id) SELECT ${cols.filter(c=>c!=='referral_id').map(c=>c==='id'?"'req2'":c==='operation_key'?"'op2'":c).join(',')}, 'link1' FROM referral_help_request WHERE id='req1'`);
console.log('rows', db.prepare('SELECT id, referral_id, consortium_link_id FROM referral_help_request').all());
