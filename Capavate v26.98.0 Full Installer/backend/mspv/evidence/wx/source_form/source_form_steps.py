# Records what the kept 26.96.0 tree does through the same addresses, step by step. It decides nothing: it prints each answer
# and what the database holds, and ends with the line STEPS_<phase>_DONE. usage: source_form_steps.py <phase A|B|C|D> <scratch folder> <port>
import sys, json, http.client, sqlite3, os
phase, out, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
db = os.path.join(out, "wx.db")
jar = json.load(open(os.path.join(out, "cookies.json")))
st_path = os.path.join(out, "state.json")
st = json.load(open(st_path)) if os.path.exists(st_path) else {}
def call(who, method, path, body=None):
    ck = jar[who]
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    h = {"Cookie": ck["cookie"], "X-Forwarded-For": ck["address"], "Content-Type": "application/json"}
    c.request(method, path, json.dumps(body) if body is not None else None, h)
    r = c.getresponse(); raw = r.read().decode("utf-8", "replace"); c.close()
    try: j = json.loads(raw)
    except Exception: j = None
    return r.status, j, raw
def say(s): print(s, flush=True)
def con():
    return sqlite3.connect(f"file:{db}?mode=ro", uri=True)
def kv_tables():
    c = con()
    try: return {t: c.execute(f"select count(*) from {t}").fetchone()[0] for (t,) in c.execute("select name from sqlite_master where type='table' and name like 'kv\\_%' escape '\\' and (name like '%ipeline%' or name like '%eletion%' or name like '%axRequest%')").fetchall()}
    finally: c.close()
def rows(table, like=None):
    c = con()
    try:
        q = f"select id,payload_json,updated_at,deleted_at from {table}"
        out = []
        for i, p, u, d in c.execute(q).fetchall():
            if like is None or like in i or like in p: out.append({"id": i, "payload": json.loads(p), "updated_at": u, "deleted_at": d})
        return out
    except sqlite3.OperationalError as e:
        return f"no table or no read: {e}"
    finally: c.close()
def show_tables(label):
    say(f"   tables whose name holds Pipeline, Deletion or TaxRequest, with row counts, {label}: {json.dumps(kv_tables())}")
def list_cards():
    s, j, raw = call("partner", "GET", "/api/partner/me/pipeline")
    cards = {d["id"]: d for d in j.get("pipeline", [])} if isinstance(j, dict) else {}
    return s, cards, raw
def brief(d): return {k: d.get(k) for k in ("id", "dealName", "stage", "version", "companyId")}
if phase == "A":
    say("A0 before anything: " + json.dumps(kv_tables()))
    s, cards, raw = list_cards(); say(f"A1 GET /api/partner/me/pipeline -> {s}; cards {len(cards)}")
    s, j, raw = call("partner", "POST", "/api/partner/me/pipeline", {"dealName": "Source form card one"})
    say(f"A2 POST /api/partner/me/pipeline {{dealName}} -> {s}; body {raw[:700]}")
    cid = j["deal"]["id"] if isinstance(j, dict) and "deal" in j else None; st["cardId"] = cid
    say(f"   stored rows for the card id in kv_partnerPipeline: {json.dumps(rows('kv_partnerPipeline', cid))[:900]}"); show_tables("after POST")
    s, j, raw = call("partner", "PATCH", f"/api/partner/me/pipeline/{cid}", {"stage": "viewed"})
    say(f"A3 PATCH /api/partner/me/pipeline/<id> {{stage: viewed}} -> {s}; body {raw[:700]}")
    say(f"   stored rows for the card id: {json.dumps(rows('kv_partnerPipeline', cid))[:900]}")
    s, j, raw = call("partner", "POST", f"/api/partner/me/pipeline/{cid}/activities", {"activityType": "note", "body": "Source form note"})
    say(f"A4 POST /api/partner/me/pipeline/<id>/activities -> {s}; body {raw[:500]}")
    say(f"   stored rows in kv_partnerPipelineActivities for the card: {json.dumps(rows('kv_partnerPipelineActivities', cid))[:900]}")
    s, j, raw = call("partner", "POST", "/api/partner/me/pipeline", {"dealName": "Source form card two"})
    say(f"A5 POST second card -> {s}"); st["secondId"] = j["deal"]["id"] if isinstance(j, dict) and "deal" in j else None
    fc = jar["founder"]["companyId"]; st["founderCompany"] = fc
    s, j, raw = call("founder", "POST", "/api/founder/workspace/deletion-request", {"companyId": fc})
    say(f"A6 founder POST /api/founder/workspace/deletion-request {{companyId}} (the body the Settings page sends) -> {s}; body {raw[:600]}")
    say(f"   stored rows in kv_workspaceDeletionRequests: {json.dumps(rows('kv_workspaceDeletionRequests'))[:900]}")
    s, j, raw = call("investor", "POST", "/api/investor/portfolio/tax/request", {"companyId": fc})
    say(f"A7 investor POST /api/investor/portfolio/tax/request {{companyId}} (the body the investor page sends; the made-up investor, any company id is accepted) -> {s}; body {raw[:600]}")
    say(f"   stored rows in kv_investorTaxRequestStore: {json.dumps(rows('kv_investorTaxRequestStore'))[:900]}")
    show_tables("end of phase A")
elif phase == "B":
    cid = st["cardId"]
    say("B0 after the first restart: " + json.dumps(kv_tables()))
    s, cards, raw = list_cards(); say(f"B1 GET /api/partner/me/pipeline -> {s}; cards {[brief(d) for d in cards.values()]}")
    say(f"   the first card listed: {cid in cards}; the second card listed: {st['secondId'] in cards}")
    s, j, raw = call("partner", "GET", f"/api/partner/me/pipeline/{cid}/activities"); say(f"B2 GET activities of the first card -> {s}; body {raw[:300]}")
    say(f"B3 rows still stored: deletion requests {json.dumps(rows('kv_workspaceDeletionRequests'))[:400]}")
    say(f"   tax requests {json.dumps(rows('kv_investorTaxRequestStore'))[:400]}")
    s, j, raw = call("founder", "POST", "/api/founder/workspace/deletion-request", {"companyId": st["founderCompany"]})
    say(f"B4 founder sends the same deletion request again -> {s}; body {raw[:300]}")
    say(f"   stored rows in kv_workspaceDeletionRequests after the second send: {len(rows('kv_workspaceDeletionRequests')) if isinstance(rows('kv_workspaceDeletionRequests'), list) else rows('kv_workspaceDeletionRequests')}")
elif phase == "C":
    cid = st["cardId"]
    s, j, raw = call("partner", "DELETE", f"/api/partner/me/pipeline/{cid}"); say(f"C1 DELETE /api/partner/me/pipeline/<first id> -> {s}; body {raw[:300]}")
    say(f"   stored rows for the card id: {json.dumps(rows('kv_partnerPipeline', cid))[:600]}")
    s, cards, raw = list_cards(); say(f"C2 GET list -> {s}; cards {[brief(d) for d in cards.values()]}")
    s, j, raw = call("partner", "PATCH", f"/api/partner/me/pipeline/{cid}", {"stage": "viewed"}); say(f"C3 PATCH the removed card -> {s}; body {raw[:200]}")
elif phase == "D":
    cid = st["cardId"]
    say("D0 after the second restart: " + json.dumps(kv_tables()))
    s, cards, raw = list_cards(); say(f"D1 GET list -> {s}; cards {[brief(d) for d in cards.values()]}")
    say(f"   the removed card listed: {cid in cards}; the second card listed: {st['secondId'] in cards}")
    say(f"D2 stored rows for the removed card id: {json.dumps(rows('kv_partnerPipeline', cid))[:400]}")
json.dump(st, open(st_path, "w"))
say(f"STEPS_{phase}_DONE")
