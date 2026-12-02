/* Read-only live walkthrough of capavate.com (v26.95.0). GET/HEAD only: every other method is aborted and counted. */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "/home/user/workspace/build/capavate/node_modules/playwright/index.mjs";
const B = "https://capavate.com";
const ck = JSON.parse(readFileSync(process.argv[3] || "/tmp/lw95/ck.json", "utf8"))[0];
const pages = JSON.parse(readFileSync(process.argv[2], "utf8"));
const browser = await chromium.launch({ executablePath: "/home/user/.cache/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-linux64/chrome-headless-shell" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([{ name: ck.name, value: ck.value, domain: "capavate.com", path: "/", httpOnly: true, secure: true, sameSite: "Lax" }]);
const blocked = [];
await ctx.route("**/*", (route) => {
  const req = route.request(); const m = req.method();
  const pn = new URL(req.url()).pathname;
  if (pn === "/api/founder/subscription" || pn === "/api/partner/me/checkout/status" || pn === "/api/partner/me/spv-wizard/defaults" || pn.includes("co_a2e5ca95c358")) { blocked.push(`SKIPPED-GET ${pn}`); return route.abort("blockedbyclient"); }
  if (m === "GET" || m === "HEAD") return route.continue();
  blocked.push(`${m} ${new URL(req.url()).pathname}`);
  return route.abort("blockedbyclient");
});
const out = [];
for (const p of pages) {
  const page = await ctx.newPage();
  const errs = []; const bad = [];
  page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200)));
  page.on("response", (r) => { const u = new URL(r.url()); if (u.hostname === "capavate.com" && u.pathname.startsWith("/api/") && r.status() >= 400) bad.push(`${r.status()} ${u.pathname}${u.search.slice(0,60)}`); });
  let rec = { name: p.name, url: p.url };
  try {
    await page.goto(B + p.url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(6000);
    if (p.click) { for (const sel of p.click) { try { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(1200); } catch (e) { rec.clickFail = (rec.clickFail || []).concat(sel); } } }
    rec.finalUrl = page.url().replace(B, "");
    rec.h1 = await page.locator("h1, h2").first().innerText({ timeout: 3000 }).catch(() => null);
    const body = await page.locator("body").innerText();
    rec.len = body.length;
    rec.rawIds = [...new Set((body.match(/\b(u|co|capp|app|cafc|csc|ac_consortium_partner|tenant|chap|int|ieq|srun|gr)_[a-z0-9_]{6,}\b/g) || []))].slice(0, 8);
    rec.tokens = [...new Set((body.match(/\b(past_due|pending_payment|pre_fees_hold|pre_fees|needs_confirmation|not_set|one_time|undefined|NaN|\[object Object\])\b/g) || []))];
    rec.keysShown = [...new Set((body.match(/\b(collective|partner_intake)\.[a-z_]+\.[a-z_.]+\b/g) || []))].slice(0, 6);
    writeFileSync(`/tmp/lw95/shots/${p.name}.txt`, body);
    await page.screenshot({ path: `/tmp/lw95/shots/${p.name}.png`, fullPage: !!p.full });
  } catch (e) { rec.error = String(e.message).slice(0, 200); }
  rec.pageErrors = errs; rec.api4xx = [...new Set(bad)].slice(0, 8);
  out.push(rec); console.log(JSON.stringify(rec));
  await page.close();
}
console.log("BLOCKED non-GET:", JSON.stringify([...new Set(blocked)]));
await browser.close();
