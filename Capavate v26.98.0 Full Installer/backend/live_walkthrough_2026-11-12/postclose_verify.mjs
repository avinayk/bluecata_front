#!/usr/bin/env node
/* Read-only post-close verification for a live walkthrough company (GETs only).
   Credentials from env CW_FOUNDER_EMAIL / CW_FOUNDER_PASSWORD; never written. */
import fs from "node:fs";
const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? "true"] : [a, "true"]; }));
const BASE = "https://capavate.com"; const ORIGIN = BASE;
const prev = JSON.parse(fs.readFileSync(argv.receipt, "utf8"));
const CO = prev.figures.company.id;
const out = { tool: "postclose_verify.mjs", company: CO, startedAt: new Date().toISOString(), checks: [], figures: {}, ok: false };
const enc = encodeURIComponent;
class Actor { constructor(l){this.label=l;this.jar=new Map();} cookieHeader(){return [...this.jar].map(([k,v])=>`${k}=${v}`).join("; ");} absorb(res){const list=typeof res.headers.getSetCookie==="function"?res.headers.getSetCookie():[];for(const c of list){const first=c.split(";")[0];const i=first.indexOf("=");if(i<1)continue;const k=first.slice(0,i).trim();const v=first.slice(i+1).trim();if(v===""||/max-age=0|expires=thu, 01 jan 1970/i.test(c))this.jar.delete(k);else this.jar.set(k,v);}} }
async function http(actor, method, p, body){const write=method!=="GET";const headers={accept:"application/json"};if(write){headers["content-type"]="application/json";headers.origin=ORIGIN;}const ck=actor.cookieHeader();if(ck)headers.cookie=ck;const csrf=actor.jar.get("cap_csrf");if(csrf&&write)headers["x-csrf-token"]=decodeURIComponent(csrf);const res=await fetch(BASE+p,{method,headers,body:write?JSON.stringify(body??{}):undefined,redirect:"manual"});actor.absorb(res);const t=await res.text();let j=null;try{j=t?JSON.parse(t):null;}catch{j={_nonJson:t.slice(0,200)};}return {status:res.status,body:j};}
function check(name, actual, expected){const ok=JSON.stringify(actual)===JSON.stringify(expected);out.checks.push(ok?{name,ok}:{name,ok,actual,expected});process.stdout.write(`${ok?"PASS":"FAIL"} ${name}${ok?"":` got ${JSON.stringify(actual)} expected ${JSON.stringify(expected)}`}\n`);}
const sameExact=(v)=>{const s=String(v);if(!/^\d+(\.\d+)?$/.test(s))return s;const [i,f=""]=s.split(".");const t=f.replace(/0+$/,"");return t?`${i}.${t}`:i;};
const parseEvent=(e)=>{try{return typeof e.eventJson==="string"?JSON.parse(e.eventJson):(e.eventJson??{});}catch{return {};}};
const founder = new Actor("founder");
const login = await http(founder, "POST", "/api/auth/login", { email: process.env.CW_FOUNDER_EMAIL, password: process.env.CW_FOUNDER_PASSWORD });
check("founder login", login.status, 200);
const L = (await http(founder, "GET", `/api/founder/captable/ledger?companyId=${enc(CO)}`)).body.entries ?? [];
const kinds={}; for (const e of L){const k=e.kind??"funding_commit";kinds[k]=(kinds[k]??0)+1;} out.figures.ledgerKinds=kinds;
check("founder_formation rows = formation holders", kinds.founder_formation ?? 0, prev.figures.formation.holders);
check("conversion rows (SAFE + note)", kinds.conversion ?? 0, 2);
check("conversion_source_closed rows", kinds.conversion_source_closed ?? 0, 2);
const conv = L.filter((e)=>e.kind==="conversion").map((e)=>({seq:e.seq, from:e.convertedFromSeq, shares:String(e.shares), price:sameExact(parseEvent(e).conversionPrice), lockId: parseEvent(e).lockId ?? e.lockId ?? null}));
out.figures.conversionRows = conv;
const bySeq = Object.fromEntries(conv.map((c)=>[String(c.from), c]));
const safeSrc = String(prev.figures.priceLock.convertibles.find((c)=>c.instrument==="safe_pre").sourceSeq);
const noteSrc = String(prev.figures.priceLock.convertibles.find((c)=>c.instrument==="convertible_note").sourceSeq);
check("SAFE converts at 0.50 → 20,000", {shares:bySeq[safeSrc]?.shares, price:bySeq[safeSrc]?.price}, {shares:"20000", price:"0.5"});
check("note converts at 0.80 → 6,250", {shares:bySeq[noteSrc]?.shares, price:bySeq[noteSrc]?.price}, {shares:"6250", price:"0.8"});
const pref = L.find((e)=>(e.kind??"funding_commit")==="funding_commit" && e.roundId===prev.figures.close?.roundId) ?? L.filter((e)=>(e.kind??"funding_commit")==="funding_commit").slice(-1)[0];
out.figures.preferredRow = pref ? {roundId: pref.roundId, shares: String(pref.shares)} : null;
check("preferred new-money shares = 10,000", String(pref?.shares), "10000");
const total = L.filter((e)=>["founder_formation","funding_commit","conversion",undefined].includes(e.kind) || e.kind==="founder_formation").reduce((a,e)=>a+BigInt(e.shares??0),0n);
out.figures.ledgerSumAllRows = total.toString();
const expectTotal = (6000000n+4000000n+10000n+20000n+6250n).toString();
const sumOpen = L.filter((e)=>e.kind==="founder_formation"||e.kind==="conversion"||((e.kind??"funding_commit")==="funding_commit" && e.roundId===pref?.roundId)).reduce((a,e)=>a+BigInt(e.shares??0),0n).toString();
check("formation + preferred new money + conversions = 10,036,250", sumOpen, expectTotal);
const proved = await http(founder, "GET", `/api/companies/${enc(CO)}/securities?displayTruth=1`);
check("proved Cap Table read answers 200", proved.status, 200);
const rows = Array.isArray(proved.body)?proved.body:[]; out.figures.provedRows = rows.map((r)=>({holder:r.holderName??r.holder??null, shares:String(r.shares), cls:r.securityClass??r.class??null}));
check("proved Cap Table holdings", rows.map((r)=>String(r.shares)).sort((a,b)=>Number(a)-Number(b)), ["6250","10000","20000","4000000","6000000"]);
check("proved Cap Table total = 10,036,250", rows.reduce((a,r)=>a+Number(r.shares),0), 10036250);
const cap = (await http(founder, "GET", `/api/founder/captable?companyId=${enc(CO)}`)).body;
out.figures.capTable = { totalShares: cap?.totalShares ?? null, holders: Array.isArray(cap?.holders)?cap.holders.length:null, keys: Object.keys(cap??{}).slice(0,20) };
if (cap?.totalShares != null) check("cap table total = 10,036,250", String(cap.totalShares), expectTotal);
const rounds = (await http(founder, "GET", `/api/rounds?companyId=${enc(CO)}`)).body;
const list = rounds.rounds ?? rounds.items ?? rounds; out.figures.rounds = list.map((r)=>({id:r.id, instrument:r.instrument, state:r.state}));
check("all four rounds closed", list.map((r)=>String(r.state).startsWith("closed")), [true,true,true,true]);
const pr = list.find((r)=>r.instrument==="preferred");
const pc = (await http(founder, "GET", `/api/founder/rounds/${enc(pr.id)}/conversion`)).body;
out.figures.conversionAfterClose = { roundState: pc.roundState, manifests: (pc.manifests??[]).length, priceLocked: pc.priceLocked ?? null };
check("exactly one manifest after close", (pc.manifests??[]).length, 1);
check("conversion view round state closed", pc.roundState, "closed");
for (const r of list){ const lo = await http(founder, "GET", `/api/founder/rounds/${enc(r.id)}/lifecycle-emails`); (out.figures.lifecycleEmails ??= {})[r.instrument] = { status: lo.status, summary: Array.isArray(lo.body?.outcomes)? lo.body.outcomes.map((o)=>({kind:o.kind??o.template??null, state:o.state??o.status??null})) : (lo.body ? Object.keys(lo.body).slice(0,8) : null) }; }
const h = (await http(new Actor("anon"), "GET", "/api/healthz")).body; out.healthz = { ok: h.ok, version: h.version, degraded: h.degraded, ledger: `${h.migrationLedgerHighestApplied}/${h.migrationLedgerHighestOnDisk}` };
out.ok = out.checks.every((c)=>c.ok);
fs.writeFileSync(argv.out, JSON.stringify(out, null, 2)+"\n");
process.stdout.write(`ok=${out.ok} → ${argv.out}\n`);
