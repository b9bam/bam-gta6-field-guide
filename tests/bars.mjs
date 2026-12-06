import playwright from "/tmp/node_modules/playwright/index.js";
import { mkdir } from "node:fs/promises";

const { chromium } = playwright;
const base = "http://127.0.0.1:8765";
const out = "/opt/cursor/artifacts";
await mkdir(out, { recursive: true });

const routes = ["/#/", "/#/cheats", "/#/guides", "/#/money", "/#/cars", "/#/police", "/#/leads", "/#/map", "/#/checklist", "/#/sources", "/#/adopt", "/#/search?q=car"];
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const problems = [];

function covered(box, headerBottom, tabTop) {
  if (!box || box.height < 2) return false;
  const visibleTop = Math.max(box.y, 0);
  const visibleBottom = Math.min(box.y + box.height, 844);
  if (visibleBottom <= headerBottom + 1) return "under-header";
  if (visibleTop >= tabTop - 1) return "under-tab";
  if (box.y < headerBottom - 1 && box.y + box.height > headerBottom) return "cut-by-header";
  if (box.y < tabTop && box.y + box.height > tabTop + 1) return "cut-by-tab";
  return false;
}

await page.goto(base + "/#/", { waitUntil: "networkidle" });
const bars = await page.evaluate(() => {
  const header = document.querySelector(".site-header").getBoundingClientRect();
  const tab = document.querySelector(".tabbar").getBoundingClientRect();
  return { header: header.height, headerBottom: header.bottom, tabTop: tab.top, tabHeight: tab.height };
});
console.log("bars", bars);

for (const path of routes) {
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.waitForSelector("#page-title");
  const positions = ["top", "middle", "bottom"];
  for (const where of positions) {
    await page.evaluate((where) => {
      const scroller = document.querySelector(".layout");
      const max = scroller.scrollHeight - scroller.clientHeight;
      const y = where === "top" ? 0 : where === "middle" ? max / 2 : max;
      scroller.scrollTo(0, y);
    }, where);
    await page.waitForTimeout(50);
    const hit = await page.evaluate(() => {
      const headerBottom = document.querySelector(".site-header").getBoundingClientRect().bottom;
      const tabTop = document.querySelector(".tabbar").getBoundingClientRect().top;
      const title = document.querySelector("#page-title");
      const titleBox = title.getBoundingClientRect();
      const last = document.querySelector("footer p:last-of-type");
      const lastBox = last.getBoundingClientRect();
      return {
        scroll: Math.round(document.querySelector(".layout").scrollTop),
        max: Math.round(document.querySelector(".layout").scrollHeight - document.querySelector(".layout").clientHeight),
        headerBottom: Math.round(headerBottom),
        tabTop: Math.round(tabTop),
        titleTop: Math.round(titleBox.top),
        lastBottom: Math.round(lastBox.bottom)
      };
    });
    if (where === "top" && hit.titleTop < hit.headerBottom - 1) problems.push({ path, where, hit });
    if (where === "bottom" && hit.lastBottom > hit.tabTop + 1) problems.push({ path, where, hit });
    if (where === "middle") {
      const focused = await page.evaluate(() => {
        const scroller = document.querySelector(".layout");
        const headerBottom = document.querySelector(".site-header").getBoundingClientRect().bottom;
        const tabTop = document.querySelector(".tabbar").getBoundingClientRect().top;
        const nodes = [...document.querySelectorAll("main a[href], main button")].filter((node) => {
          const box = node.getBoundingClientRect();
          return box.height > 8 && box.height < 120 && box.width > 8;
        });
        const center = (headerBottom + tabTop) / 2;
        let best = null;
        let score = Infinity;
        for (const node of nodes) {
          const box = node.getBoundingClientRect();
          const dist = Math.abs(box.top + box.height / 2 - center);
          if (dist < score) { score = dist; best = node; }
        }
        if (!best) return { ok: true, missing: true };
        const box0 = best.getBoundingClientRect();
        if (box0.top < headerBottom || box0.bottom > tabTop) {
          const delta = box0.top < headerBottom ? box0.top - headerBottom - 12 : box0.bottom - tabTop + 12;
          scroller.scrollTop += delta;
        }
        const box = best.getBoundingClientRect();
        return {
          text: (best.getAttribute("aria-label") || best.innerText || "").slice(0, 40),
          top: Math.round(box.top),
          bottom: Math.round(box.bottom),
          headerBottom: Math.round(headerBottom),
          tabTop: Math.round(tabTop),
          ok: box.top >= headerBottom - 1 && box.bottom <= tabTop + 1
        };
      });
      if (!focused.ok) problems.push({ path, where, focused });
    }
    if (path === "/#/" || path === "/#/cheats") {
      const name = (path === "/#/" ? "home" : "cheats") + "-" + where + "-390x844";
      await page.screenshot({ path: `${out}/${name}.png` });
    }
  }
  await page.evaluate(() => {
    const title = document.getElementById("page-title");
    const scroller = document.querySelector(".layout");
    const top = title.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 12;
    scroller.scrollTop = Math.max(0, top);
    title.focus();
  });
  const focusBox = await page.evaluate(() => {
    const el = document.activeElement;
    const box = el.getBoundingClientRect();
    const headerBottom = document.querySelector(".site-header").getBoundingClientRect().bottom;
    const tabTop = document.querySelector(".tabbar").getBoundingClientRect().top;
    return { id: el.id, top: box.top, bottom: box.bottom, headerBottom, tabTop, ok: box.top >= headerBottom - 1 && box.bottom <= tabTop + 1 };
  });
  if (!focusBox.ok) problems.push({ path, focus: focusBox });
}

console.log(JSON.stringify(problems, null, 2) || "clear");
await browser.close();
if (problems.length) process.exit(1);
