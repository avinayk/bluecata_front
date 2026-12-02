#!/usr/bin/env node
/* Read-only live UI crawl: logs in through the real login page, visits routes, records
   console errors, failed requests, suspicious text, and a screenshot. No form is submitted
   except the login form. Credentials from env only. */
import { chromium } from "playwright";
import fs from "node:fs";
const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? "true"] : [a, "true"]; }));
const BASE = "https://capavate.com";
const persona = argv.persona; const loginPath = argv.login; const prefixes = argv.prefixes.split(",");
const EMAIL = process.env.CW_EMAIL, PASSWORD = process.env.CW_PASSWORD;
const excludes = (argv.exclude ?? "").split(",").filter(Boolean); const routes = fs.readFileSync(argv.routes, "utf8").split("\n").filter(Boolean).filter((r) => prefixes.some((p) => r.startsWith(p)) && !excludes.some((x) => r.startsWith(x)));
const outDir = `/tmp/live_walk/${persona}`; fs.mkdirSync(outDir, { recursive: true });
const SUS = [/\bundefined\b/, /\bNaN\b/, /\[object Object\]/, /\{\{/, /Something went wrong/i, /not available right now/i, /unavailable/i, /Internal Server Error/i, /Unexpected token/i, /TODO/, /lorem ipsum/i, /\bnull\b/];
const browser = await chromium.launch({ executablePath: "/home/user/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome", args: ["--no-sandbox"] }); const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
const results = { persona, startedAt: new Date().toISOString(), login: null, pages: [] };
let consoleErrs = [], failed = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrs.push(m.text().slice(0, 300)); });
page.on("response", (r) => { const s = r.status(); if (s >= 400) failed.push({ status: s, url: r.url().replace(BASE, "").slice(0, 160), method: r.request().method() }); });
await page.goto(BASE + loginPath, { waitUntil: "load" }); await page.waitForTimeout(1500);
await page.fill('input[type="email"], input[name="email"]', EMAIL); await page.fill('input[type="password"]', PASSWORD);
await Promise.all([page.waitForLoadState("load"), page.click('button[type="submit"]')]); await page.waitForTimeout(3500);
if (argv.workspace) { const ws = page.getByText(argv.workspace, { exact: true }).first(); if (await ws.count()) { await ws.click(); await page.waitForTimeout(3500); } }
if (argv.company) { const co = page.getByText(argv.company, { exact: false }).first(); if (await co.count()) { await co.click(); await page.waitForTimeout(3500); } }
results.login = { landedOn: page.url().replace(BASE, ""), consoleErrs: consoleErrs.splice(0), failed: failed.splice(0) };
await page.screenshot({ path: `${outDir}/00_after_login.png`, fullPage: false });
if (/login/.test(results.login.landedOn)) { fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2)); console.log("LOGIN FAILED", results.login.landedOn); await browser.close(); process.exit(2); }
let i = 0;
for (const r of routes) {
  i++; consoleErrs = []; failed = [];
  const rec = { route: r, idx: i };
  try {
    const resp = await page.goto(BASE + r, { waitUntil: "load", timeout: 45000 }); await page.waitForTimeout(2500);
    rec.httpStatus = resp?.status() ?? null; rec.finalUrl = page.url().replace(BASE, "");
    rec.h1 = (await page.locator("h1").first().textContent().catch(() => null))?.trim().slice(0, 120) ?? null;
    const body = (await page.locator("body").innerText().catch(() => "")) ?? "";
    rec.textLength = body.length;
    rec.suspicious = SUS.filter((re) => re.test(body)).map((re) => { const m = body.match(new RegExp(`.{0,70}${re.source}.{0,70}`, re.flags.replace("g", ""))); return { pattern: re.source, sample: m ? m[0].replace(/\s+/g, " ").slice(0, 160) : null }; });
    rec.emptyLike = body.replace(/\s+/g, " ").length < 200;
    rec.consoleErrs = [...new Set(consoleErrs)].slice(0, 8); rec.failed = failed.slice(0, 12);
    const file = `${outDir}/${String(i).padStart(3, "0")}_${r.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "")}.png`;
    await page.screenshot({ path: file, fullPage: true }).catch(async () => page.screenshot({ path: file }));
    rec.screenshot = file;
  } catch (e) { rec.error = String(e.message).slice(0, 300); }
  results.pages.push(rec); process.stdout.write(`${i}/${routes.length} ${r} ${rec.httpStatus ?? "-"} ${rec.finalUrl ?? ""} ${rec.failed?.length ? "failed:" + rec.failed.length : ""} ${rec.suspicious?.length ? "sus:" + rec.suspicious.map((s) => s.pattern).join("|") : ""}\n`);
  fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2));
}
await browser.close(); console.log("DONE", persona, results.pages.length);
