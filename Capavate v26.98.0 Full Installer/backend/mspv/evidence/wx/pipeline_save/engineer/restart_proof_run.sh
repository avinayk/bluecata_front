#!/usr/bin/env bash
# usage: run.sh <tree root with dist/> <bundle label new|old> <bundle dir holding index.cjs> <scratch folder (new)> <port>
set -uo pipefail
REAL=/home/user/workspace/build/capavate
. "$REAL/mspv/tools/wx_closed_net.sh"; wx_closed_net "$0" "$@"
TREE="$1"; MODE="$2"; BUNDLE="$3"; OUT="$4"; PORT="$5"; MAIL=$((PORT+1)); STANDIN=$((PORT+3))
[ -e "$OUT" ] && { echo "REFUSED: $OUT exists"; exit 2; }
mkdir -p "$OUT/cap" "$OUT/dataroom" "$OUT/uploads"; chmod 700 "$OUT"
hex() { openssl rand -hex "$1"; }
ADMIN_EMAIL="admin@demo-wx.example"; ADMIN_PW="Wx-$(hex 9)-1a"; JWT="demo-$(hex 24)"; SES="demo-$(hex 24)"; SMTPU="u$(hex 6)"; SMTPP="$(hex 16)"; AWK="standin-$(hex 16)"; AWC="standin-$(hex 8)"; AWH="standin-$(hex 16)"
DB="$OUT/wx.db"; PIDS=(); TLS=$((PORT+4)); ORIGIN="https://localhost:$TLS"
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done; sleep 1; for p in "${PIDS[@]}"; do kill -9 "$p" 2>/dev/null; done; }
trap cleanup EXIT
for v in $(env | sed -n 's/^\(AWS_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$v"; done
export STORAGE_BACKEND=fs DATAROOM_STORAGE_DIR="$OUT/dataroom" UPLOADS_DIR="$OUT/uploads"
export NODE_ENV=production PORT="$PORT" SQLITE_PATH="$DB" DATABASE_URL="file:$DB" JWT_SECRET="$JWT" SESSION_SECRET="$SES"
export APP_URL="$ORIGIN" PUBLIC_BASE_URL="$ORIGIN" PUBLIC_APP_URL="$ORIGIN" TRUSTED_PREVIEW_ORIGINS="$ORIGIN" ALLOW_INSECURE_COOKIE=1 TRUSTED_PROXY_HOPS=1
export SMTP_MODE=smtp SMTP_HOST=127.0.0.1 SMTP_PORT="$MAIL" SMTP_SECURE=false SMTP_USER="$SMTPU" SMTP_PASS="$SMTPP" SMTP_FROM="Capavate demo <no-reply@demo-wx.example>"
export AIRWALLEX_MODE=test AIRWALLEX_API_KEY="$AWK" AIRWALLEX_CLIENT_ID="$AWC" AIRWALLEX_API_BASE="http://127.0.0.1:$STANDIN" AIRWALLEX_WEBHOOK_SECRET="$AWH"
export MSPV_SCHEDULERS=off PARTNER_API_JOBS=off COLLECTIVE_ENABLED=1
unset VITEST VITEST_WORKER_ID VITEST_POOL_ID
cd "$TREE" || exit 2
echo "bundle $BUNDLE/index.cjs sha256 $(sha256sum "$BUNDLE/index.cjs" | cut -c1-64)"
echo "late lookups in this bundle, form (\"./lib/storePersistenceShim\"): $(grep -o '("./lib/storePersistenceShim")' "$BUNDLE/index.cjs" | wc -l)"
if [ "$MODE" = old ]; then
  mkdir -p "$OUT/migrations_325"; for f in "$TREE"/migrations/*.sql; do b="$(basename "$f")"; [ "$((10#${b:0:4}))" -le 325 ] && ln -s "$f" "$OUT/migrations_325/$b"; done
  export MIGRATIONS_DIR="$OUT/migrations_325" APP_VERSION=26.97.0; EXPECT_LEDGER=325
else EXPECT_LEDGER=326; fi
echo "== migrate a fresh scratch database"
npx tsx server/db/migrate.ts > "$OUT/migrate.log" 2>&1; echo "migrate exit $?"
echo "== administrator"
npx tsx scripts/create_admin.ts --email="$ADMIN_EMAIL" --password="$ADMIN_PW" --name="Demo Administrator" > "$OUT/create_admin.log" 2>&1; echo "create_admin exit $?"
( exec setsid node "$REAL/mspv/tools/pricing_c/provider_standin.mjs" "$STANDIN" > "$OUT/standin.log" 2>&1 ) & PIDS+=($!)
( exec setsid node "$REAL/mspv/tools/ws/smtp_capture.mjs" "$MAIL" "$OUT/cap" > "$OUT/smtp_capture.log" 2>&1 ) & PIDS+=($!)
SPID=""
start_server() {  # $1 = label of the start
  ( exec setsid ${WX_SERVER_CMD:-node "$BUNDLE/index.cjs"} > "$OUT/server_$1.log" 2>&1 ) & SPID=$!; PIDS+=($SPID)
  for _ in $(seq 1 90); do curl -sf -m 2 "http://localhost:$PORT/api/healthz" > "$OUT/healthz_$1.json" 2>/dev/null && break; kill -0 "$SPID" 2>/dev/null || break; sleep 1; done
  python3 -c 'import json; h=json.load(open("'"$OUT"'/healthz_'"$1"'.json")); print("healthz version", h["version"], "ledger applied", h["migrationLedgerHighestApplied"], "on disk", h.get("migrationLedgerHighestOnDisk"))' || { echo "FAIL: server did not answer"; tail -5 "$OUT/server_$1.log"; exit 1; }
}
stop_server() {
  kill -TERM "$SPID" 2>/dev/null; for _ in $(seq 1 20); do kill -0 "$SPID" 2>/dev/null || break; sleep 1; done
  if kill -0 "$SPID" 2>/dev/null; then echo "server did not stop on TERM, killed"; kill -9 "$SPID"; else echo "server stopped (TERM)"; fi
}
echo "== start 1"; start_server s1
echo "== seed"
WX_WALK_WAVE3=0 WX_WALK_PORT="$PORT" WX_WALK_STANDIN="$STANDIN" WX_WALK_ADMIN_EMAIL="$ADMIN_EMAIL" WX_WALK_ADMIN_PASSWORD="$ADMIN_PW" WX_WALK_COOKIES="$OUT/cookies.json" WX_WALK_REPORT="$OUT/seed_report.json" npx tsx "$REAL/mspv/tools/wx/wx_walkthrough_seed.mts" > "$OUT/seed.log" 2>&1; echo "seed exit $?; last line: $(tail -n 1 "$OUT/seed.log")"
P="python3 /tmp/pipe_proof/proof.py"; RC=0
echo "== phase A (before the first restart)"; $P A "$OUT" "$PORT" "$MODE" || RC=1
echo "== stop 1 and start 2 on the same database"; stop_server; start_server s2
echo "== phase B (after the first restart, the same cookie)"; $P B "$OUT" "$PORT" "$MODE" || RC=1
echo "== phase C (remove the card)"; $P C "$OUT" "$PORT" "$MODE" || RC=1
echo "== stop 2 and start 3 on the same database"; stop_server; start_server s3
echo "== phase D (after the second restart)"; $P D "$OUT" "$PORT" "$MODE" || RC=1
stop_server
echo "== server logs"
for s in s1 s2 s3; do
  f="$OUT/server_$s.log"
  echo "$s: lines $(wc -l < "$f"); 'persist failed': $(grep -ci 'persist failed' "$f"); 'CREATE TABLE failed': $(grep -ci 'CREATE TABLE failed' "$f"); naming storePersistenceShim: $(grep -ci 'storePersistenceShim' "$f"); error lines: $(grep -ciE '"level":"error"|\[error\]|^error|ERROR' "$f")"
done
PF=$(cat "$OUT"/server_s*.log | grep -ci 'persist failed'); CT=$(cat "$OUT"/server_s*.log | grep -ci 'CREATE TABLE failed')
if [ "$MODE" = new ]; then [ "$PF" = 0 ] && [ "$CT" = 0 ] || { echo "FAIL: log lines present"; RC=1; }; fi
echo "PIPE_PROOF_${MODE}_$([ $RC = 0 ] && echo OK || echo FAIL)"
exit $RC
