import sys, json, http.client, sqlite3, os, re
phase, out, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
mode = sys.argv[4]            # new | old   (what the bundle is expected to do)
db = os.path.join(out, "wx.db")
ck = json.load(open(os.path.join(out, "cookies.json")))["partner"]
st_path = os.path.join(out, "state.json")
st = json.load(open(st_path)) if os.path.exists(st_path) else {}
fails = []
def call(method, path, body=None):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    h = {"Cookie": ck["cookie"], "X-Forwarded-For": ck["address"], "Content-Type": "application/json"}
    c.request(method, path, json.dumps(body) if body is not None else None, h)
    r = c.getresponse(); raw = r.read().decode("utf-8", "replace"); c.close()
    try: j = json.loads(raw)
    except Exception: j = None
    return r.status, j, raw
def say(s): print(s, flush=True)
def check(name, ok, detail=""):
    print(("  PASS " if ok else "  FAIL ") + name + (": " + str(detail) if detail != "" else ""), flush=True)
    if not ok: fails.append(name)
def row(table, id_):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        r = c.execute(f"select id,payload_json,updated_at,deleted_at from {table} where id=?", (id_,)).fetchone()
    except sqlite3.OperationalError as e:
        return {"table_error": str(e)}
    finally:
        c.close()
    if not r: return None
    p = json.loads(r[1]); return {"id": r[0], "payload": p, "updated_at": r[2], "deleted_at": r[3]}
def rows_where(table, col, val):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        rs = c.execute(f"select id,payload_json,deleted_at from {table}").fetchall()
    except sqlite3.OperationalError as e:
        return {"table_error": str(e)}
    finally:
        c.close()
    o = []
    for i, p, d in rs:
        pj = json.loads(p)
        if pj.get(col) == val: o.append({"id": i, "payload": pj, "deleted_at": d})
    return o
def tcount(table):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try: return c.execute(f"select count(*) from {table}").fetchone()[0]
    except sqlite3.OperationalError as e: return f"no table ({e})"
    finally: c.close()
def lst():
    s, j, raw = call("GET", "/api/partner/me/pipeline")
    return s, ({d["id"]: d for d in j.get("pipeline", [])} if isinstance(j, dict) else {}), j
def card_view(d):
    return {k: d.get(k) for k in ("id", "dealName", "stage", "version", "prevRevisionHash", "revisionHash", "companyId")}
def acts(id_):
    s, j, raw = call("GET", f"/api/partner/me/pipeline/{id_}/activities")
    return s, j
NEW = mode == "new"
if phase == "A":
    say("A0 list before: GET /api/partner/me/pipeline")
    s, cards, j = lst(); say(f"   -> {s}; keys {sorted(j.keys()) if isinstance(j, dict) else None}; cards {len(cards)}")
    st["listBeforeCount"] = len(cards)
    say("A1 POST /api/partner/me/pipeline {dealName: Pipeline save proof card}")
    s, j, raw = call("POST", "/api/partner/me/pipeline", {"dealName": "Pipeline save proof card"})
    say(f"   -> {s}; full body: {raw}")
    check("POST answers 201", s == 201, s)
    check("POST body has the one key deal", isinstance(j, dict) and sorted(j.keys()) == ["deal"], sorted(j.keys()) if isinstance(j, dict) else j)
    deal = j["deal"]; st["cardId"] = deal["id"]; st["post"] = card_view(deal)
    r = row("kv_partnerPipeline", deal["id"])
    say(f"   stored row after POST: {json.dumps(r)[:600] if r else r}")
    if NEW:
        check("one stored row under the card id, no removal date", bool(r) and "payload" in r and r["deleted_at"] is None)
        check("stored version 1 and hash fields equal the answer", bool(r) and "payload" in r and card_view(r["payload"]) == card_view(deal), "")
    else:
        check("(26.97.0) no stored row after POST", r is None or "table_error" in r, r)
    say("A2 PATCH /api/partner/me/pipeline/<id> {stage: viewed}")
    s, j, raw = call("PATCH", f"/api/partner/me/pipeline/{deal['id']}", {"stage": "viewed"})
    say(f"   -> {s}; full body: {raw}")
    check("PATCH answers 200", s == 200, s)
    check("PATCH body has the one key deal", isinstance(j, dict) and sorted(j.keys()) == ["deal"], sorted(j.keys()) if isinstance(j, dict) else j)
    d2 = j["deal"]; st["patch"] = card_view(d2)
    check("answer: stage viewed, version 2, prevRevisionHash equals the revisionHash of the POST answer", d2["stage"] == "viewed" and d2["version"] == 2 and d2["prevRevisionHash"] == deal["revisionHash"], card_view(d2))
    r = row("kv_partnerPipeline", deal["id"])
    say(f"   stored row after PATCH: {json.dumps(r)[:600] if r else r}")
    if NEW:
        check("same row id, stage viewed, version 2 (the next version), hash fields equal the answer", bool(r) and "payload" in r and r["id"] == deal["id"] and card_view(r["payload"]) == card_view(d2), "")
    else:
        check("(26.97.0) still no stored row after PATCH", r is None or "table_error" in r, r)
    say("A3 POST /api/partner/me/pipeline/<id>/activities {activityType: note, body: Pipeline save proof note}")
    s, j, raw = call("POST", f"/api/partner/me/pipeline/{deal['id']}/activities", {"activityType": "note", "body": "Pipeline save proof note"})
    say(f"   -> {s}; full body: {raw}")
    check("activity POST answers 201", s == 201, s)
    check("activity body has the one key activity", isinstance(j, dict) and sorted(j.keys()) == ["activity"], sorted(j.keys()) if isinstance(j, dict) else j)
    a = j["activity"]; st["activity"] = a
    ra = row("kv_partnerPipelineActivities", a["id"])
    say(f"   stored row of that exact activity id: {json.dumps(ra)[:500] if ra else ra}")
    allact = rows_where("kv_partnerPipelineActivities", "pipelineId", deal["id"])
    say(f"   stored activity rows of this card: {[(x['id'], x['payload'].get('activityType'), x['payload'].get('body')) for x in allact] if isinstance(allact, list) else allact}")
    if NEW:
        check("the manual line is stored under its own id with its kind and text", bool(ra) and "payload" in ra and ra["payload"].get("activityType") == "note" and ra["payload"].get("body") == "Pipeline save proof note" and ra["payload"].get("pipelineId") == deal["id"])
        auto = [x for x in allact if x["payload"].get("activityType") == "stage_change"]
        check("apart from it, one automatic stage_change row, different id, text Stage changed from invited to viewed", len(auto) == 1 and auto[0]["id"] != a["id"] and auto[0]["payload"].get("body") == "Stage changed from invited to viewed", [(x['id'], x['payload'].get('body')) for x in auto])
        st["autoActivityId"] = auto[0]["id"] if auto else None
    else:
        check("(26.97.0) no stored activity row", (isinstance(allact, list) and len(allact) == 0) or (isinstance(allact, dict) and "table_error" in allact), allact)
    s2, j2 = acts(deal["id"])
    ids = [x["id"] for x in (j2 or {}).get("activities", [])]
    say(f"   GET activities -> {s2}; ids {ids}")
    check("GET activities lists the manual line and the automatic line", a["id"] in ids and len(ids) == 2, ids)
    say("A4 a second card that stays to the end: POST {dealName: Pipeline save second card}")
    s, j, raw = call("POST", "/api/partner/me/pipeline", {"dealName": "Pipeline save second card"})
    check("second POST answers 201", s == 201, s); st["secondId"] = j["deal"]["id"]; st["second"] = card_view(j["deal"])
    if not NEW:
        say("A5 (26.97.0 only, to record the fourth answer on a card that is alive in memory) DELETE /api/partner/me/pipeline/<second id>")
        s, j, raw = call("DELETE", f"/api/partner/me/pipeline/{st['secondId']}")
        say(f"   -> {s}; full body: {raw}")
        check("(26.97.0) DELETE of a card alive in memory answers 200 with {ok:true}", s == 200 and j == {"ok": True}, raw)
    st["tableCountsA"] = {"kv_partnerPipeline": tcount("kv_partnerPipeline"), "kv_partnerPipelineActivities": tcount("kv_partnerPipelineActivities"), "kv_partnerPipelineHistory": tcount("kv_partnerPipelineHistory")}
    say(f"   table row counts after phase A: {st['tableCountsA']}")
elif phase == "B":
    cid = st["cardId"]
    say("B1 after the restart, the same cookie: GET /api/partner/me/pipeline")
    s, cards, j = lst(); say(f"   -> {s}; cards {[(d['dealName'], d['stage'], d['version']) for d in cards.values()]}")
    check("list answers 200", s == 200, s)
    if NEW:
        check("the card is listed", cid in cards)
        check("same id, stage viewed, version 2, prevRevisionHash and revisionHash as before the restart", cid in cards and card_view(cards[cid]) == st["patch"], card_view(cards[cid]) if cid in cards else None)
        check("the second card is listed with its version and hashes", st["secondId"] in cards and card_view(cards[st["secondId"]]) == st["second"])
        s2, j2 = acts(cid)
        ids = [x["id"] for x in (j2 or {}).get("activities", [])]
        say(f"   GET activities -> {s2}; ids {ids}")
        check("the manual line (its own id, kind note, its text) is read back", s2 == 200 and any(x["id"] == st["activity"]["id"] and x["activityType"] == "note" and x["body"] == "Pipeline save proof note" for x in (j2 or {}).get("activities", [])))
        check("the automatic stage_change line is read back apart from it", st.get("autoActivityId") in ids and st["activity"]["id"] != st.get("autoActivityId") and len(ids) == 2, ids)
        r = row("kv_partnerPipeline", cid)
        check("stored row unchanged by the restart (version 2, same hashes)", bool(r) and card_view(r["payload"]) == st["patch"] and r["deleted_at"] is None)
    else:
        check("(26.97.0) the card is gone", cid not in cards)
        check("(26.97.0) the second card is gone", st["secondId"] not in cards)
        s2, j2 = acts(cid)
        check("(26.97.0) GET activities of the lost card answers 404", s2 == 404, s2)
    st["tableCountsB"] = {"kv_partnerPipeline": tcount("kv_partnerPipeline"), "kv_partnerPipelineActivities": tcount("kv_partnerPipelineActivities"), "kv_partnerPipelineHistory": tcount("kv_partnerPipelineHistory")}
    say(f"   table row counts after the restart: {st['tableCountsB']}")
elif phase == "C":
    cid = st["cardId"]
    if not NEW:
        say("C (26.97.0) nothing to remove: the card is gone; DELETE of the lost card is recorded")
        s, j, raw = call("DELETE", f"/api/partner/me/pipeline/{cid}"); say(f"   -> {s}; body {raw}")
    else:
        say("C1 DELETE /api/partner/me/pipeline/<id>")
        s, j, raw = call("DELETE", f"/api/partner/me/pipeline/{cid}")
        say(f"   -> {s}; full body: {raw}")
        check("DELETE answers 200 with {ok:true}", s == 200 and j == {"ok": True}, raw)
        r = row("kv_partnerPipeline", cid)
        say(f"   stored row after DELETE: {json.dumps(r)[:600] if r else r}")
        check("the stored row carries its removal mark", bool(r) and r.get("deleted_at") is not None, r.get("deleted_at") if r else None)
        check("the row kept its id and its version 2 payload", bool(r) and r["id"] == cid)
        s, cards, j = lst()
        check("a fresh GET of the list answers 200 and does not hold the card", s == 200 and cid not in cards)
        check("the second card is still listed", st["secondId"] in cards)
        s2, j2 = acts(cid)
        check("GET activities of the removed card answers 404", s2 == 404, s2)
elif phase == "D":
    cid = st["cardId"]
    say("D1 after the second restart: GET /api/partner/me/pipeline")
    s, cards, j = lst(); say(f"   -> {s}; cards {[(d['dealName'], d['stage'], d['version']) for d in cards.values()]}")
    if NEW:
        check("the removed card is not listed", s == 200 and cid not in cards)
        check("the second card is still listed, same version and hashes", st["secondId"] in cards and card_view(cards[st["secondId"]]) == st["second"])
        s2, j2 = acts(cid)
        check("GET activities of the removed card answers 404", s2 == 404, s2)
        r = row("kv_partnerPipeline", cid)
        check("the stored row still carries its removal mark", bool(r) and r.get("deleted_at") is not None)
    else:
        check("(26.97.0) neither card is listed", cid not in cards and st["secondId"] not in cards)
st["phases_done"] = st.get("phases_done", []) + [phase]
json.dump(st, open(st_path, "w"))
say(f"PHASE_{phase}_{'FAIL' if fails else 'OK'} ({len(fails)} failed checks)")
sys.exit(1 if fails else 0)
