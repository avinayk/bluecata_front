// Copy of /tmp/wv/shots_tall.mjs as used on 25 November 2026, with the two lines that handled the session cookie removed and marked REMOVED. Nothing else is changed.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "/home/user/workspace/build/capavate/node_modules/playwright/index.mjs";
const B="https://capavate.com"; /* REMOVED for the repository: the line that read the session cookie from a file outside it */
const PROT="co_a2e5ca"+"95c358";
const pages=process.argv.slice(2);
const browser=await chromium.launch({executablePath:"/home/user/.cache/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-linux64/chrome-headless-shell"});
const log=[];
for (const [vp,tag] of [[{width:1440,height:3200},"d"],[{width:390,height:3400},"m"]]) {
  const ctx=await browser.newContext({viewport:vp, deviceScaleFactor: 1});
  /* REMOVED for the repository: the session cookie was added to the browser context here */
  for (const p of pages) {
    const rec={page:p,vp:tag,blocked:[],gets:[],dialogs:[]};
    await ctx.unroute("**/*").catch(()=>{});
    await ctx.route("**/*",(route)=>{const req=route.request();const m=req.method();const u=new URL(req.url());const pn=u.pathname;
      if (u.hostname!=="capavate.com") return (m==="GET"||m==="HEAD")?route.continue():route.abort("blockedbyclient");
      if (pn==="/api/founder/subscription"||pn==="/api/partner/me/checkout/status"||pn==="/api/partner/me/spv-wizard/defaults"||pn==="/api/admin/partner-pl"||req.url().includes(PROT)) {rec.blocked.push("GET-FORBIDDEN "+pn);return route.abort("blockedbyclient");}
      if (m==="GET"||m==="HEAD") { if (pn.startsWith("/api/")) rec.gets.push(pn); return route.continue(); }
      rec.blocked.push(m+" "+pn); return route.abort("blockedbyclient"); });
    const page=await ctx.newPage(); page.on("dialog",async d=>{rec.dialogs.push(d.message().slice(0,120)); await d.dismiss();});
    try { await page.goto(B+p,{waitUntil:"domcontentloaded",timeout:45000}); } catch(e){ rec.err=String(e.message).slice(0,120); }
    await page.waitForTimeout(7000);
    rec.url=page.url().replace(B,""); rec.title=((await page.locator("h1").first().textContent().catch(()=>""))||"").trim().slice(0,80);
    const name=p.replace(/^\/collective\/partner\/?/,"").replace(/[\/?=&]/g,"_")||"root";
    await page.screenshot({path:`/tmp/wv/shots/${name}_${tag}_tall.png`,fullPage:true}).catch(e=>{rec.shotErr=String(e.message).slice(0,80)});
    if (tag==="d") { const t=await page.locator("main, #root").first().innerText().catch(()=>"" ); writeFileSync(`/tmp/wv/shots/${name}.txt`, t.slice(0,20000)); }
    rec.gets=[...new Set(rec.gets)]; log.push(rec); await page.close();
  }
  await ctx.close();
}
writeFileSync("/tmp/wv/shots/_log_tall.json",JSON.stringify(log,null,1)); await browser.close();
for (const r of log) console.log(r.vp,r.page,"->",r.url,"|",r.title,"| blocked",r.blocked.length,r.blocked.join(","),r.err||"");
