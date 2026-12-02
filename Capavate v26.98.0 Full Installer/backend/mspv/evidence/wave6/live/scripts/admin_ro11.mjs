import fs from "node:fs";
const BASE="https://capavate.com"; const jar=new Map();
function absorb(res){const l=res.headers.getSetCookie?.()??[];for(const c of l){const f=c.split(";")[0];const i=f.indexOf("=");if(i<1)continue;jar.set(f.slice(0,i).trim(),f.slice(i+1).trim());}}
async function http(m,p,b){const h={accept:"application/json"};if(m!=="GET"){h["content-type"]="application/json";h.origin=BASE;const c=jar.get("cap_csrf");if(c)h["x-csrf-token"]=decodeURIComponent(c);}if(jar.size)h.cookie=[...jar].map(([k,v])=>`${k}=${v}`).join("; ");const r=await fetch(BASE+p,{method:m,headers:h,body:m!=="GET"?JSON.stringify(b??{}):undefined,redirect:"manual"});absorb(r);const tx=await r.text();let j=null;try{j=JSON.parse(tx);}catch{j={_raw:tx.slice(0,200)};}return {status:r.status,body:j};}
console.log("login",(await http("POST","/api/auth/login",{email:process.env.CW_EMAIL,password:process.env.CW_PASSWORD})).status);
const ids=["co_1b3b71fb91a1","co_0d4792de896b","co_383f94047873","co_858daa1c0183","co_a2e5ca95c358","co_fcd01b41dfd3","co_ac2affa51532","co_ee3d29423f3a","co_e60238e18fd2","co_79e2eb85e208","co_6e719b9e8276","co_e383619e5b39","co_07fedcfa8b3a"];
const compsR=await http("GET","/api/admin/companies"); console.log("status",compsR.status,Object.keys(compsR.body).join(","),JSON.stringify(compsR.body).slice(0,300)); const comps=compsR.body; const list=comps.companies??comps.items??comps.rows??comps.data??[];
console.log("fields", Object.keys(list[0]??{}).join(","));
const out={at:new Date().toISOString(),readOnly:true,rows:[]};
for (const id of ids){ const c=list.find(x=>x.id===id); out.rows.push(c?{...c}:{id,missing:true}); }
// try detail endpoints for richer fields
const d=await http("GET",`/api/admin/companies/${ids[12]}`); console.log("detail",d.status,JSON.stringify(d.body).slice(0,500));
fs.writeFileSync("/tmp/live_walk/admin_ro11_result.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out.rows.map(r=>({id:r.id,name:r.name,founder:r.founderName??r.founderEmail??r.ownerName??r.founder,rounds:r.roundCount??r.rounds??r.roundsCount,archive:r.archiveStatus??r.archived,plan:r.plan??r.subscriptionStatus??r.standing,created:r.createdAt}))));
