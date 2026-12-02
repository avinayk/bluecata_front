import fs from "node:fs";
const BASE="https://capavate.com"; const jar=new Map();
function absorb(res){const l=res.headers.getSetCookie?.()??[];for(const c of l){const f=c.split(";")[0];const i=f.indexOf("=");if(i<1)continue;jar.set(f.slice(0,i).trim(),f.slice(i+1).trim());}}
async function http(m,p,b){const h={accept:"application/json"};if(m!=="GET"){h["content-type"]="application/json";h.origin=BASE;const c=jar.get("cap_csrf");if(c)h["x-csrf-token"]=decodeURIComponent(c);}if(jar.size)h.cookie=[...jar].map(([k,v])=>`${k}=${v}`).join("; ");const r=await fetch(BASE+p,{method:m,headers:h,body:m!=="GET"?JSON.stringify(b??{}):undefined,redirect:"manual"});absorb(r);const tx=await r.text();let j=null;try{j=JSON.parse(tx);}catch{j={_raw:tx.slice(0,200)};}return {status:r.status,body:j};}
console.log("login",(await http("POST","/api/auth/login",{email:process.env.CW_EMAIL,password:process.env.CW_PASSWORD})).status);
const kept=JSON.parse(fs.readFileSync("/tmp/live_walk/kept_companies.json","utf8"));
const leave=new Set(["co_1b3b71fb91a1","co_0d4792de896b","co_383f94047873","co_858daa1c0183","co_a2e5ca95c358","co_fcd01b41dfd3","co_ac2affa51532","co_ee3d29423f3a","co_e60238e18fd2","co_79e2eb85e208","co_6e719b9e8276","co_e383619e5b39","co_07fedcfa8b3a"]);
const out={at:new Date().toISOString(),marked:[],failed:[],leftForOwner:kept.filter(c=>leave.has(c.id))};
for (const c of kept.filter(c=>!leave.has(c.id))) { const r=await http("POST","/api/admin/test-data/mark",{table:"companies",id:c.id,excluded:true,reason:`Owner authorisation 13 Nov 2026: all data on the platform today is test; placeholder or throwaway company name ("${c.name}") with no real organisation named`}); (r.status===200?out.marked:out.failed).push({id:c.id,name:c.name,status:r.status,body:r.status===200?undefined:r.body}); }
console.log("marked",out.marked.length,"failed",out.failed.length,JSON.stringify(out.failed).slice(0,300));
const counts=(await http("GET","/api/admin/test-data/counts")).body; console.log(JSON.stringify(counts.counts)); out.countsAfter=counts;
fs.writeFileSync("/tmp/live_walk/admin_ops7_result.json", JSON.stringify(out,null,2));
