// Copy of /tmp/wv/shots2.mjs as used on 25 November 2026, with the two lines that handled the session cookie removed and marked REMOVED. Nothing else is changed.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "/home/user/workspace/build/capavate/node_modules/playwright/index.mjs";
const B="https://capavate.com"; /* REMOVED for the repository: the line that read the session cookie from a file outside it */ const PROT="co_a2e5ca"+"95c358";
const browser=await chromium.launch({executablePath:"/home/user/.cache/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-linux64/chrome-headless-shell"});
const log=[];
async function mk(vp){ const ctx=await browser.newContext({viewport:vp}); /* REMOVED for the repository: the session cookie was added to the browser context here */
  await ctx.route("**/*",(route)=>{const req=route.request();const m=req.method();const u=new URL(req.url());const pn=u.pathname;
    if (u.hostname!=="capavate.com") return (m==="GET"||m==="HEAD")?route.continue():route.abort("blockedbyclient");
    if (pn==="/api/founder/subscription"||pn==="/api/partner/me/checkout/status"||pn==="/api/partner/me/spv-wizard/defaults"||pn==="/api/admin/partner-pl"||req.url().includes(PROT)) {log.push("FORBIDDEN "+pn);return route.abort("blockedbyclient");}
    if (m==="GET"||m==="HEAD") return route.continue(); log.push("BLOCKED "+m+" "+pn); return route.abort("blockedbyclient"); }); return ctx; }
const d=await mk({width:1440,height:2600}); const m=await mk({width:390,height:2600});
async function shot(ctx,url,name,after){ const page=await ctx.newPage(); page.on("dialog",x=>x.dismiss());
  try{ await page.goto(B+url,{waitUntil:"domcontentloaded",timeout:45000}); await page.waitForTimeout(6000); if(after) await after(page); await page.screenshot({path:`/tmp/wv/shots/${name}.png`,fullPage:true}); const t=await page.locator("#root").first().innerText().catch(()=>"" ); writeFileSync(`/tmp/wv/shots/${name}.txt`,t.slice(0,20000)); log.push("OK "+name+" "+page.url().replace(B,"")); }catch(e){ log.push("ERR "+name+" "+String(e.message).slice(0,100)); } await page.close(); }
const P="/collective/partner";
await shot(d,P+"/clients/patr_88c82be5e86964ea","x_client_detail_d"); await shot(m,P+"/clients/patr_88c82be5e86964ea","x_client_detail_m");
for (const [u,n] of [["/privacy","x_privacy_settings"],["/terms-of-service","x_terms"],["/privacy-policy","x_privacy_policy"],["/learning/first-managed-vehicle","x_skip"]]) { if(n!=="x_skip") await shot(d,P+u,n+"_d"); }
// tabs on settings and billing
for (const pg of ["settings","billing"]) { const page=await d.newPage(); page.on("dialog",x=>x.dismiss());
  try{ await page.goto(B+P+"/"+pg,{waitUntil:"domcontentloaded",timeout:45000}); await page.waitForTimeout(6000);
    const tabs=page.locator('[role="tab"]'); const n=await tabs.count(); log.push(pg+" tabs "+n);
    for (let i=0;i<n;i++){ const label=((await tabs.nth(i).textContent())||"").trim().slice(0,30); try{ await tabs.nth(i).click({timeout:5000}); await page.waitForTimeout(2500); const nm=`x_${pg}_tab${i}_${label.replace(/[^A-Za-z0-9]+/g,"_")}_d`; await page.screenshot({path:`/tmp/wv/shots/${nm}.png`,fullPage:true}); const t=await page.locator("#root").first().innerText().catch(()=>"" ); writeFileSync(`/tmp/wv/shots/${nm}.txt`,t.slice(0,20000)); log.push("OK "+nm);}catch(e){log.push("ERR tab "+label+" "+String(e.message).slice(0,80));} }
  }catch(e){log.push("ERR "+pg+" "+String(e.message).slice(0,100));} await page.close(); }
// pipeline dialogs: History and Profile on the NOVA card (open only; nothing is submitted), phone menu
{ const page=await d.newPage(); page.on("dialog",x=>x.dismiss()); try{ await page.goto(B+P+"/pipeline",{waitUntil:"domcontentloaded",timeout:45000}); await page.waitForTimeout(7000);
  for (const lbl of ["History","Profile","Publish to Collective","Refer"]) { try{ const b=page.getByRole("button",{name:lbl,exact:true}).nth(lbl==="Refer"?1:1); await b.click({timeout:5000}); await page.waitForTimeout(2500); await page.screenshot({path:`/tmp/wv/shots/x_pipeline_dialog_${lbl.replace(/ /g,"_")}_d.png`}); const t=await page.locator('[role="dialog"]').first().innerText().catch(()=>"" ); writeFileSync(`/tmp/wv/shots/x_pipeline_dialog_${lbl.replace(/ /g,"_")}.txt`,t.slice(0,8000)); log.push("OK dialog "+lbl); await page.keyboard.press("Escape"); await page.waitForTimeout(800);}catch(e){log.push("ERR dialog "+lbl+" "+String(e.message).slice(0,80));} }
 }catch(e){log.push("ERR pipeline "+String(e.message).slice(0,100));} await page.close(); }
{ const ctx2=await mk({width:390,height:844}); const page=await ctx2.newPage(); try{ await page.goto(B+P+"/dashboard",{waitUntil:"domcontentloaded",timeout:45000}); await page.waitForTimeout(6000); await page.screenshot({path:"/tmp/wv/shots/x_phone_first_screen_m.png"}); const btn=page.locator('button[aria-label*="enu" i], button[aria-label*="navigation" i]').first(); if(await btn.count()){ await btn.click({timeout:5000}); await page.waitForTimeout(1500); await page.screenshot({path:"/tmp/wv/shots/x_phone_menu_open_m.png"}); log.push("OK phone menu"); } else log.push("no phone menu button found"); }catch(e){log.push("ERR phone "+String(e.message).slice(0,100));} await page.close(); await ctx2.close(); }
writeFileSync("/tmp/wv/shots/_log_extra.json",JSON.stringify(log,null,1)); await browser.close(); console.log(log.join("\n"));
