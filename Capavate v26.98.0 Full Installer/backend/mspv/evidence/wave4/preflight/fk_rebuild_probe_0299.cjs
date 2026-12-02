const Database = require('better-sqlite3'); const fs = require('fs');
const db = new Database(':memory:'); db.pragma('foreign_keys = ON');
db.exec("CREATE TABLE filing_rule_set (id TEXT PRIMARY KEY, status TEXT) STRICT;");
// 0284 filing_rule and filing_obligation shapes (lines 26-74 of the file)
const m284 = fs.readFileSync('migrations/0284_mspv_w2_filings.sql','utf8').split('\n').slice(25,74).join('\n');
db.exec(m284);
db.exec("INSERT INTO filing_rule_set VALUES ('frs_on','approved')");
const ins = db.prepare("INSERT INTO filing_rule (id,rule_set_id,filing_key,conditional,title,trigger,offset_days,offset_months,authority,guidance_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
ins.run('fr_1','frs_on','annual_return',0,'Annual return','fiscal_year_end',null,6,'Ontario','filing.on.annual','2026-01-01T00:00:00.000Z');
ins.run('fr_2','frs_on','initial',1,'Initial return','incorporation',60,null,'Ontario','filing.on.initial','2026-01-01T00:00:00.000Z');
const oins = db.prepare("INSERT INTO filing_obligation (id,spv_id,rule_set_id,filing_rule_id,period_key,due_at,status,prepared_json,filed_reference,registry_company_key,filed_by,filed_at,reason,generated_from_fact_id,superseded_by_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
const T='2026-02-01T00:00:00.000Z';
oins.run('fo_1','spv_a','frs_on','fr_1','2026','2026-06-30','upcoming',null,null,null,null,null,null,'fact_1',null,T,T);
oins.run('fo_2','spv_a','frs_on','fr_2','once','2026-03-01','prepared','{"a":1}',null,null,null,null,null,'fact_1',null,T,T);
oins.run('fo_3','spv_a','frs_on','fr_1','2025','2025-06-30','filed_offline',null,'REF-1','ON123','u_x',T,'filed','fact_1',null,T,T);
oins.run('fo_4','spv_b','frs_on','fr_1','2026','2026-06-30','superseded',null,null,null,null,null,'replaced','fact_0','fo_5',T,T);
oins.run('fo_5','spv_b','frs_on','fr_1','2026','2026-07-15','overdue',null,null,null,null,null,null,'fact_2',null,T,T);
oins.run('fo_6','spv_b','frs_on','fr_2','once','2026-03-01','waived',null,null,null,null,null,'waived','fact_2',null,T,T);
const before = { rules: db.prepare("SELECT * FROM filing_rule ORDER BY id").all(), obligations: db.prepare("SELECT * FROM filing_obligation ORDER BY id").all() };
// partial unique index must refuse a second live row for the same period before and after
const dup = () => { try { oins.run('fo_dup','spv_a','frs_on','fr_1','2026','2026-06-30','upcoming',null,null,null,null,null,null,'fact_9',null,T,T); return 'accepted'; } catch (e) { return e.code; } };
console.log('dup live period before:', dup());
const sql299 = fs.readFileSync('migrations/0299_mspv_w4_filing_anchors.sql','utf8');
db.transaction(() => db.exec(sql299))();
const after = { rules: db.prepare("SELECT id,rule_set_id,filing_key,conditional,title,trigger,offset_days,offset_months,authority,guidance_key,created_at FROM filing_rule ORDER BY id").all(), obligations: db.prepare("SELECT * FROM filing_obligation ORDER BY id").all() };
console.log('rules identical:', JSON.stringify(before.rules)===JSON.stringify(after.rules), 'obligations identical:', JSON.stringify(before.obligations)===JSON.stringify(after.obligations));
console.log('new columns:', db.prepare("SELECT name FROM pragma_table_info('filing_rule') WHERE name IN ('fixed_month','fixed_day','business_day_policy','holiday_calendar_key','period_kind')").all().map(r=>r.name).join(','));
console.log('fk check:', JSON.stringify(db.pragma('foreign_key_check')));
console.log('dup live period after:', dup());
console.log('indexes:', db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='filing_obligation' AND name LIKE 'idx%' OR name LIKE 'ux_flo%'").all().map(r=>r.name).join(','));
console.log('triggers:', db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name IN ('filing_rule','filing_obligation') ORDER BY name").all().map(r=>r.name).join(','));
try { db.prepare("UPDATE filing_obligation SET status='upcoming' WHERE id='fo_3'").run(); console.log('terminal trigger: MISSING'); } catch (e) { console.log('terminal trigger:', e.message); }
try { db.prepare("DELETE FROM filing_rule WHERE id='fr_1'").run(); console.log('no-delete: MISSING'); } catch (e) { console.log('no-delete:', e.message); }
// new rule shapes
const ins2 = db.prepare("INSERT INTO filing_rule (id,rule_set_id,filing_key,conditional,title,trigger,offset_days,offset_months,authority,guidance_key,created_at,fixed_month,fixed_day,business_day_policy,holiday_calendar_key,period_kind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
ins2.run('fr_de1','frs_on','annual_tax',0,'Annual tax','fixed_date',null,null,'Delaware','filing.delaware.annual_tax',T,6,1,'next_business_day','us_federal','calendar_year');
ins2.run('fr_de2','frs_on','form_d',0,'Form D','first_sale',15,null,'SEC','filing.delaware.form_d',T,null,null,'next_business_day','us_federal','once');
for (const bad of [['fixed_date no month',['fr_b1','frs_on','x1',0,'t','fixed_date',null,null,'a','g',T,null,1,'none',null,'calendar_year']],['fixed_date once',['fr_b2','frs_on','x2',0,'t','fixed_date',null,null,'a','g',T,6,1,'none',null,'once']],['policy without calendar',['fr_b3','frs_on','x3',0,'t','first_sale',15,null,'a','g',T,null,null,'next_business_day',null,'once']]]) {
  try { ins2.run(...bad[1]); console.log(bad[0]+': ACCEPTED (bad)'); } catch (e) { console.log(bad[0]+': refused', e.code); }
}
// repeat guard: a second raw application is not supported; the harness guard is the column presence
console.log('guard column present:', db.prepare("SELECT count(*) AS n FROM pragma_table_info('filing_rule') WHERE name='business_day_policy'").get().n);
// new tables
console.log('new tables:', db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('vehicle_filing_anchor_fact','filing_holiday_calendar','filing_holiday','filing_fee_schedule') ORDER BY name").all().map(r=>r.name).join(','));
