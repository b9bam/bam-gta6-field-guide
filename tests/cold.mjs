import assert from "node:assert/strict";
import playwright from "playwright";

const { chromium } = playwright;
const base = process.env.GUIDE_URL || "http://127.0.0.1:8765";
const routes = ["/#/", "/#/cheats", "/#/guides", "/#/money", "/#/cars", "/#/police", "/#/leads", "/#/map", "/#/checklist", "/#/sources", "/#/adopt", "/#/search"];
const browser = await chromium.launch(process.env.CI ? {} : { channel: "chrome" });

for (const route of routes) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + route, { waitUntil: "networkidle" });
  await page.waitForSelector("#page-title");
  const rail = await page.locator(".rail-progress").innerText();
  const footer = await page.locator("#footer-safety").innerText();
  assert.equal(/\b0 of 0\b/.test(rail), false, `${route} rail: ${rail}`);
  assert.match(rail, /Progress \d+ of \d+/, route);
  assert.ok(footer.trim().length > 20, `${route} footer empty`);
  const ids = await page.evaluate(() => {
    const seen = new Map();
    for (const node of document.querySelectorAll("[id]")) {
      seen.set(node.id, (seen.get(node.id) || 0) + 1);
    }
    return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
  });
  assert.deepEqual(ids, [], `${route} duplicate ids`);
  await page.close();
}

const map = await browser.newPage();
await map.goto(base + "/#/map?view=map", { waitUntil: "networkidle" });
await map.waitForSelector(".pin");
const cells = await map.locator(".pin").evaluateAll((nodes) => nodes.map((node) => node.dataset.cell));
for (const cell of cells) {
  await map.goto(base + `/#/map?view=map&cell=${cell}`, { waitUntil: "networkidle" });
  const ids = await map.evaluate(() => {
    const seen = new Map();
    for (const node of document.querySelectorAll("[id]")) seen.set(node.id, (seen.get(node.id) || 0) + 1);
    return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
  });
  assert.deepEqual(ids, [], `cell ${cell}`);
}
await map.close();
await browser.close();
console.log("cold route tests passed");
