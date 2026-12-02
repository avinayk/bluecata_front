#!/usr/bin/env bash
cd /home/user/workspace/build/capavate
OUT=/tmp/api/w3int/boot; DB=$OUT/smoke.db; PORT=5683; mkdir -p $OUT
export NODE_ENV=production PORT=$PORT SQLITE_PATH=$DB DATABASE_URL="file:$DB" SMTP_MODE=disabled AIRWALLEX_MODE=test
export JWT_SECRET=smoke-test-secret-value-0123456789abcdef SESSION_SECRET=smoke-session-secret-0123456789
export APP_URL="http://localhost:$PORT" PUBLIC_BASE_URL="http://localhost:$PORT" MSPV_SCHEDULERS=off
export NODE_OPTIONS=--max-old-space-size=4096
for p in $(lsof -t -i tcp:$PORT 2>/dev/null); do kill -9 $p; done; rm -f $DB $DB-shm $DB-wal; npx tsx server/db/migrate.ts > $OUT/migrate.log 2>&1; echo "migrate exit $?"; grep -E "Applying (0305|0306|0307|0308|0309|0310)" $OUT/migrate.log
rm -f $OUT/boot.log; setsid nohup npx tsx server/index.ts > $OUT/boot.log 2>&1 9>&- &
echo $! > $OUT/pid
for i in $(seq 1 60); do sleep 2; curl -s -m 2 http://localhost:$PORT/api/healthz > $OUT/healthz.json 2>/dev/null && break; done
echo "healthz: $(cut -c1-300 $OUT/healthz.json)"
P=http://localhost:$PORT/api/v1/partner-integrations
c() { echo "-- $1 $2 $3"; curl -s -m 5 $4 -o /tmp/api/w3int/boot/body.txt -w "%{http_code} " -X "$1" "$2" $3; echo " $(head -c 200 /tmp/api/w3int/boot/body.txt)"; }
c GET $P/status
c GET $P/openapi.json
c POST $P/companies "-H Content-Type:application/json -d {}"
c GET $P/status/ 
c GET "$P/companies/%2e%2e/status" --path-as-is
c POST $P/status "-H Origin:https://evil.example"
c GET http://localhost:$PORT/api/admin/partner-integrations
c GET $P/plans
c PATCH $P/companies/co_x/sponsorship "-H Content-Type:application/json -d {}"
c GET $P/webhook-endpoints
c POST $P/webhook-endpoints "-H Content-Type:application/json -d {}"
c GET http://localhost:$PORT/api/admin/partner-integrations/int_x/sponsorships
c GET http://localhost:$PORT/api/admin/partner-integrations/int_x/webhooks
c GET http://localhost:$PORT/api/admin/partner-integrations/int_x/deliveries
c GET http://localhost:$PORT/api/admin/partner-integrations/int_x/receivables
c GET http://localhost:$PORT/api/admin/partner-integrations/int_x/plans
c GET http://localhost:$PORT/api/companies/co_x/sponsorship-notice
c GET http://localhost:$PORT/api/admin/intake-partners
c GET "http://localhost:$PORT/api/partner-invitation/decline?token=abc"
c GET http://localhost:$PORT/api/companies/co_x/partner-intake-notice
c GET http://localhost:$PORT/api/companies/co_x/profile
c GET http://localhost:$PORT/api/companies/co_x/access-profile
c GET http://localhost:$PORT/api/admin/partner-integrations/int_x/companies/lnk_x/access-profile
c POST http://localhost:$PORT/api/admin/partner-integrations/int_x/companies/lnk_x/access-profile "-H Content-Type:application/json -d {}"
c POST http://localhost:$PORT/api/founder/captable/commit-funded "-H Content-Type:application/json -d {}"
c POST http://localhost:$PORT/api/founder/captable/commit-funded-batch "-H Content-Type:application/json -d {}"
c POST http://localhost:$PORT/api/founder/rounds/r_x/soft-circle/sc_x/wire-funded "-H Content-Type:application/json -d {}"
c GET http://localhost:$PORT/api/pricing-public
c GET http://localhost:$PORT/admin/partner-integrations
c GET http://localhost:$PORT/auth/partner-invitation/decline?token=abc
echo "-- config keys"; sqlite3 $DB "select key from platform_config where key like 'partner_api.%' or key like 'partner_intake.%' order by key" 2>/dev/null | head -20
echo "-- tables"; sqlite3 $DB "select name from sqlite_master where type='table' and (name like 'partner_integration%' or name like 'intake_partner%' or name like 'partner_api%' or name like 'partner_intake%' or name like 'company_access_profile%') order by name"
echo "-- access profile rows (fresh database: 0)"; sqlite3 $DB "select count(*) from company_access_profile"
echo "-- guidance 0306+0308+0310"; sqlite3 $DB "select count(*) from guidance_record where key like 'partner_intake.%'"; echo "-- scheduler jobs"; grep -iE "scheduler|jobs" $OUT/boot.log | head -8
echo "-- boot errors"; grep -ciE "error|unhandled" $OUT/boot.log; grep -iE "partner" $OUT/boot.log | head -5
for p in $(lsof -t -i tcp:$PORT 2>/dev/null); do kill -9 $p; done; sleep 1; echo "left on port: $(lsof -t -i tcp:$PORT 2>/dev/null | wc -l)"; echo done
