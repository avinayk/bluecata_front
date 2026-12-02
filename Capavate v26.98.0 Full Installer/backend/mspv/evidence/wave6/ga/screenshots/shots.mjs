import { chromium } from "playwright";
import fs from "node:fs";
const BASE = "http://localhost:5711";
const OUT = process.argv[2];
const plan = JSON.parse(fs.readFileSync("/tmp/demo/plan.json", "utf8")).filter(r => r.name === "founder" || r.name === "investor");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const results = [];
for (const role of plan) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.route("**/*", (route) => {
    const h = { ...route.request().headers() };
    if (route.request().method() !== "GET") h["origin"] = "https://capavate.com";
    return route.continue({ headers: h });
  });
  const page = await ctx.newPage();
  const login = await page.request.post(BASE + "/api/auth/login", {
    data: { email: role.email, password: role.password },
    headers: { origin: "https://capavate.com" },
  });
  results.push({ role: role.name, login: login.status() });
  const path = role.name === "founder" ? "/founder/dashboard" : "/investor/dashboard";
  await page.goto(BASE + path, { waitUntil: "load", timeout: 90000 });
  await page.waitForSelector('[data-testid="sidebar-nav"]', { timeout: 90000 });
  await page.waitForTimeout(6000);
  const file = `${OUT}/${role.name}_sidebar_1440x900.png`;
  await page.screenshot({ path: file, fullPage: false });
  const info = await page.evaluate(() => {
    const nav = document.querySelector('[data-testid="sidebar-nav"]');
    const list = nav?.querySelector('.overflow-y-auto');
    return list ? { cls: list.className, scrollHeight: list.scrollHeight, clientHeight: list.clientHeight, items: list.querySelectorAll("ul a").length } : null;
  });
  results.push({ role: role.name, url: page.url(), file, info });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
