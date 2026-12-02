#!/usr/bin/env bash
# Release 26.98.0, ruling L-78, first half: a kept tree is started either from source or from its compiled bundle, on a scratch database in the closed network,
# and the same steps are made through the addresses (source_form_steps.py). It records; it decides nothing.
# usage: run_source_form.sh <tree root> <form: source|bundle> <scratch folder (new)> <port>
# The form is set through WX_SERVER_CMD: source is "node_modules/.bin/tsx server/index.ts", bundle is "node dist/index.cjs". Run it through mspv/tools/slot.sh.
set -uo pipefail
REAL=/home/user/workspace/build/capavate
. "$REAL/mspv/tools/wx_closed_net.sh"; wx_closed_net "$0" "$@"
TREE="$1"; FORM="$2"; OUT="$3"; PORT="$4"; MAIL=$((PORT+1)); STANDIN=$((PORT+3))
case "$FORM" in source) export WX_SERVER_CMD="node_modules/.bin/tsx server/index.ts";; bundle) export WX_SERVER_CMD="node dist/index.cjs";; *) echo "REFUSED: form"; exit 2;; esac
[ -e "$OUT" ] && { echo "REFUSED: $OUT exists"; exit 2; }
mkdir -p "$OUT/cap" "$OUT/dataroom" "$OUT/uploads" "$OUT/tmp"; chmod 700 "$OUT"
HERE="$REAL/mspv/evidence/wx/source_form"
hex() { openssl rand -hex "$1"; }
ADMIN_EMAIL="admin@demo-wx.example"; ADMIN_PW="Wx-$(hex 9)-1a"; JWT="demo-$(hex 24)"; SES="demo-$(hex 24)"; SMTPU="u$(hex 6)"; SMTPP="$(hex 16)"; AWK="standin-$(hex 16)"; AWC="standin-$(hex 8)"; AWH="standin-$(hex 16)"
DB="$OUT/wx.db"; PIDS=(); ORIGIN="https://localhost:$((PORT+4))"
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done; sleep 1; for p in "${PIDS[@]}"; do kill -9 "$p" 2>/dev/null; done; }
trap cleanup EXIT
for v in $(env | sed -n 's/^\(AWS_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$v"; done
export STORAGE_BACKEND=fs DATAROOM_STORAGE_DIR="$OUT/dataroom" UPLOADS_DIR="$OUT/uploads"
export NODE_ENV=production PORT="$PORT" SQLITE_PATH="$DB" DATABASE_URL="file:$DB" JWT_SECRET="$JWT" SESSION_SECRET="$SES"
export APP_URL="$ORIGIN" PUBLIC_BASE_URL="$ORIGIN" PUBLIC_APP_URL="$ORIGIN" TRUSTED_PREVIEW_ORIGINS="$ORIGIN" ALLOW_INSECURE_COOKIE=1 TRUSTED_PROXY_HOPS=1
export SMTP_MODE=smtp SMTP_HOST=127.0.0.1 SMTP_PORT="$MAIL" SMTP_SECURE=false SMTP_USER="$SMTPU" SMTP_PASS="$SMTPP" SMTP_FROM="Capavate demo <no-reply@demo-wx.example>"
export AIRWALLEX_MODE=test AIRWALLEX_API_KEY="$AWK" AIRWALLEX_CLIENT_ID="$AWC" AIRWALLEX_API_BASE="http://127.0.0.1:$STANDIN" AIRWALLEX_WEBHOOK_SECRET="$AWH"
export MSPV_SCHEDULERS=off PARTNER_API_JOBS=off COLLECTIVE_ENABLED=1
# the compile cache of the source launcher goes under the scratch folder, so that its size is measured and nothing else's is touched
[ "$FORM" = source ] && export TMPDIR="$OUT/tmp"
unset VITEST VITEST_WORKER_ID VITEST_POOL_ID
cd "$TREE" || exit 2
echo "form $FORM; launcher: $WX_SERVER_CMD; tree $TREE; version $(node -p "require('./package.json').version"); node $(node -v); closed network: $WX_NET"
echo "disk before: $(df -m /tmp | awk 'NR==2{print $4}') MB free"
echo "== migrate a fresh scratch database"
npx tsx server/db/migrate.ts > "$OUT/migrate.log" 2>&1; echo "migrate exit $?; $(grep -E 'Driver=' "$OUT/migrate.log" | tail -1)"
echo "== administrator"
npx tsx scripts/create_admin.ts --email="$ADMIN_EMAIL" --password="$ADMIN_PW" --name="Demo Administrator" > "$OUT/create_admin.log" 2>&1; echo "create_admin exit $?"
( exec setsid node "$REAL/mspv/tools/pricing_c/provider_standin.mjs" "$STANDIN" > "$OUT/standin.log" 2>&1 9>&- ) & PIDS+=($!)
( exec setsid node "$REAL/mspv/tools/ws/smtp_capture.mjs" "$MAIL" "$OUT/cap" > "$OUT/smtp_capture.log" 2>&1 9>&- ) & PIDS+=($!)
SPID=""
now() { date +%s.%N; }
start_server() {  # $1 = label of the start
  local t0 t1 t2; t0=$(now)
  ( exec setsid $WX_SERVER_CMD > "$OUT/server_$1.log" 2>&1 9>&- ) & SPID=$!; PIDS+=($SPID)
  for _ in $(seq 1 600); do
    curl -sf -m 2 "http://localhost:$PORT/api/healthz" > "$OUT/healthz_$1.json" 2>/dev/null && break; kill -0 "$SPID" 2>/dev/null || break
    if [ "$(df -m /tmp | awk 'NR==2{print $4}')" -lt 600 ]; then echo "STOPPED: free disk fell below 600 MB during the start; the server is stopped"; kill -9 "$SPID" 2>/dev/null; return 1; fi
    sleep 0.5
  done
  t1=$(now)
  if ! python3 -c 'import json; h=json.load(open("'"$OUT"'/healthz_'"$1"'.json")); print("healthz version", h["version"], "ledger applied", h["migrationLedgerHighestApplied"], "on disk", h.get("migrationLedgerHighestOnDisk"), "build", h.get("buildSha"))'; then echo "FAIL: server did not answer"; tail -8 "$OUT/server_$1.log"; return 1; fi
  python3 - "$t0" "$t1" "$1" <<'PY'
import sys; print(f"start {sys.argv[3]}: first answer of healthz after {float(sys.argv[2])-float(sys.argv[1]):.1f} seconds")
PY
  echo "processes of the server after start $1:"; ps -o pid,ppid,rss,etime,args --forest -g "$(ps -o sid= -p "$SPID" | tr -d ' ')" 2>/dev/null | cut -c1-170 | tee "$OUT/ps_$1.txt"
  echo "  total rss of those processes: $(ps -o rss= -g "$(ps -o sid= -p "$SPID" | tr -d ' ')" 2>/dev/null | awk '{s+=$1} END{print int(s/1024)" MB"}')"
}
stop_server() {
  local t0; t0=$(now)
  kill -TERM "$SPID" 2>/dev/null; for _ in $(seq 1 60); do kill -0 "$SPID" 2>/dev/null || break; sleep 0.5; done
  if kill -0 "$SPID" 2>/dev/null; then echo "server did not stop on TERM, killed"; kill -9 "$SPID"; else echo "server stopped on TERM after $(python3 -c "print(round($(now)-$t0,1))") seconds"; fi
  sleep 1; echo "  processes left of that server: $(ps -o pid= -g "$(ps -o sid= -p "$SPID" 2>/dev/null | tr -d ' ')" 2>/dev/null | wc -l)"
}
echo "== start 1 (cold: nothing compiled yet in the scratch cache)"; start_server s1 || exit 1
echo "disk after start 1: $(df -m /tmp | awk 'NR==2{print $4}') MB free; compile cache under the scratch folder: $(du -sm "$OUT/tmp" | cut -f1) MB"
echo "== seed"
WX_WALK_WAVE3=0 WX_WALK_PORT="$PORT" WX_WALK_STANDIN="$STANDIN" WX_WALK_ADMIN_EMAIL="$ADMIN_EMAIL" WX_WALK_ADMIN_PASSWORD="$ADMIN_PW" WX_WALK_COOKIES="$OUT/cookies.json" WX_WALK_REPORT="$OUT/seed_report.json" npx tsx "$REAL/mspv/tools/wx/wx_walkthrough_seed.mts" > "$OUT/seed.log" 2>&1; SRC=$?; echo "seed exit $SRC; last line: $(tail -n 1 "$OUT/seed.log")"
[ -f "$OUT/cookies.json" ] || { echo "no cookies written; the steps cannot run"; tail -15 "$OUT/seed.log"; exit 1; }
P="python3 $HERE/source_form_steps.py"
echo "== phase A (before the first restart)"; $P A "$OUT" "$PORT"
echo "== stop 1 and start 2 on the same database"; stop_server; start_server s2 || exit 1
echo "== phase B (after the first restart, the same cookies)"; $P B "$OUT" "$PORT"
echo "== phase C (remove the first card)"; $P C "$OUT" "$PORT"
echo "== stop 2 and start 3 on the same database"; stop_server; start_server s3 || exit 1
echo "== phase D (after the second restart)"; $P D "$OUT" "$PORT"
stop_server
echo "== server logs"
for s in s1 s2 s3; do f="$OUT/server_$s.log"; echo "$s: lines $(wc -l < "$f"); 'persist failed': $(grep -ci 'persist failed' "$f"); 'CREATE TABLE failed': $(grep -ci 'CREATE TABLE failed' "$f"); error-level lines: $(grep -ciE '"level":"error"' "$f")"; done
echo "== what the database holds at the end (tables whose name holds Pipeline, Deletion or TaxRequest)"
python3 - "$DB" <<'PY'
import sqlite3,sys
c=sqlite3.connect(f"file:{sys.argv[1]}?mode=ro",uri=True)
for (t,) in c.execute("select name from sqlite_master where type='table' and (name like '%ipeline%' or name like '%eletion%' or name like '%axRequest%') order by 1"):
    print(" ",t,c.execute(f"select count(*) from {t}").fetchone()[0],"rows")
PY
echo "disk at the end: $(df -m /tmp | awk 'NR==2{print $4}') MB free; scratch folder $(du -sm "$OUT" | cut -f1) MB, database $(du -m "$DB" | cut -f1) MB, compile cache $(du -sm "$OUT/tmp" | cut -f1) MB"
echo "SOURCE_FORM_RUN_DONE $FORM"
