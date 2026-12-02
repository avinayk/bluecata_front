import { chromium } from "playwright";
const BASE="https://capavate.com";
const browser = await chromium.launch({ executablePath: "/home/user/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport:{width:1440,height:900} }); const page = await ctx.newPage();
const calls=[]; page.on("request",(r)=>{ if(/\/api\//.test(r.url()) && (r.method()!=="GET" || /auth\/me|activate|companies\b/.test(r.url()))) calls.push(`${r.method()} ${r.url().replace(BASE,"").slice(0,90)}`); });
await page.goto(BASE+"/user/login",{waitUntil:"load"}); await page.waitForTimeout(1500);
await page.fill('input[type="email"]', process.env.CW_EMAIL); await page.fill('input[type="password"]', process.env.CW_PASSWORD);
await page.click('button[type="submit"]'); await page.waitForTimeout(3500);
const ws = page.getByText("Founder",{exact:true}).first(); if (await ws.count()) { await ws.click(); await page.waitForTimeout(3000); }
console.log("url after workspace:", page.url().replace(BASE,""));
const me0 = await page.evaluate(async()=>{const r=await fetch("/api/auth/me");const j=await r.json();return j.founder?.activeCompanyId;}); console.log("me.active before click:", me0);
const co = page.getByText("Walkthrough EFC2E0",{exact:false}).first(); console.log("company card count", await co.count()); await co.click(); await page.waitForTimeout(4000);
console.log("url after click:", page.url().replace(BASE,""), "| switcher:", await page.locator('[data-testid="button-company-switcher"]').textContent().catch(()=>null));
const me1 = await page.evaluate(async()=>{const r=await fetch("/api/auth/me");const j=await r.json();return j.founder?.activeCompanyId;}); console.log("me.active after click:", me1);
await page.goto(BASE+"/founder/dashboard",{waitUntil:"load"}); await page.waitForTimeout(4000);
console.log("after hard nav url:", page.url().replace(BASE,""), "| switcher:", await page.locator('[data-testid="button-company-switcher"]').textContent().catch(()=>null));
const me2 = await page.evaluate(async()=>{const r=await fetch("/api/auth/me");const j=await r.json();return j.founder?.activeCompanyId;}); console.log("me.active after hard nav:", me2);
console.log("non-GET and key calls:\n"+calls.join("\n"));
await browser.close();
