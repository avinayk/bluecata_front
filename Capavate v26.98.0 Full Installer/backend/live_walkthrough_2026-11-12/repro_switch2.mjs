import { chromium } from "playwright";
const BASE="https://capavate.com";
const browser = await chromium.launch({ executablePath: "/home/user/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport:{width:1440,height:900} }); const page = await ctx.newPage();
const calls=[]; page.on("request",(r)=>{ if(/\/api\//.test(r.url())) calls.push(`${r.method()} ${r.url().replace(BASE,"").slice(0,100)}`); });
await page.goto(BASE+"/user/login",{waitUntil:"load"}); await page.waitForTimeout(1500);
await page.fill('input[type="email"]', process.env.CW_EMAIL); await page.fill('input[type="password"]', process.env.CW_PASSWORD);
await page.click('button[type="submit"]'); await page.waitForTimeout(3500);
const ws = page.getByText("Founder",{exact:true}).first(); if (await ws.count()) { await ws.click(); await page.waitForTimeout(3000); }
const me = async(l)=>console.log(l, await page.evaluate(async()=>{const r=await fetch("/api/auth/me");const j=await r.json();return j.founder?.activeCompanyId;}), "| switcher:", await page.locator('[data-testid="button-company-switcher"]').textContent().catch(()=>null));
await me("after login/workspace, url="+page.url().replace(BASE,""));
// make sure ACME is active first, then switch to EFC2E0 through the real switcher flow (select-company)
await page.evaluate(async()=>{const csrf=decodeURIComponent(document.cookie.split("; ").find(c=>c.startsWith("cap_csrf="))?.slice(9)??"");await fetch("/api/founder/companies/co_07fedcfa8b3a/activate",{method:"POST",headers:{"content-type":"application/json","x-csrf-token":csrf},body:"{}"});});
await page.goto(BASE+"/select-company",{waitUntil:"load"}); await page.waitForTimeout(3000); await me("on select-company");
const co = page.getByText("Walkthrough EFC2E0",{exact:false}).first(); await co.click(); await page.waitForTimeout(4000); await me("after click EFC2E0, url="+page.url().replace(BASE,""));
calls.length=0;
await page.goto(BASE+"/founder/activity",{waitUntil:"load"}); await page.waitForTimeout(4000); await me("after hard nav /founder/activity");
console.log(calls.join("\n"));
await page.goto(BASE+"/founder/dashboard",{waitUntil:"load"}); await page.waitForTimeout(4000); await me("after hard nav /founder/dashboard, url="+page.url().replace(BASE,""));
await browser.close();
