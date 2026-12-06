import playwright from "/tmp/node_modules/playwright/index.js";
import { writeFileSync, mkdirSync } from "node:fs";

const { chromium } = playwright;
const base = "http://127.0.0.1:8765";
mkdirSync("/tmp/a11y", { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const findings = [];

const routes = [
  ["home", "/#/"],
  ["cheats", "/#/cheats"],
  ["guides", "/#/guides"],
  ["money", "/#/money"],
  ["cars", "/#/cars"],
  ["police", "/#/police"],
  ["leads", "/#/leads"],
  ["map", "/#/map"],
  ["checklist", "/#/checklist"],
  ["sources", "/#/sources"],
  ["adopt", "/#/adopt"],
  ["search", "/#/search?q=car"]
];

function headingOrder(snapshot) {
  const levels = [...snapshot.matchAll(/heading ".*?" \[level=(\d+)\]/g)].map((match) => Number(match[1]));
  const skips = [];
  let prev = 0;
  for (const level of levels) {
    if (prev && level > prev + 1) skips.push(`${prev} to ${level}`);
    prev = level;
  }
  return { count: levels.length, first: levels[0], skips };
}

for (const [name, path] of routes) {
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.waitForSelector("#page-title");
  const snapshot = await page.locator("body").ariaSnapshot();
  writeFileSync(`/tmp/a11y/${name}.txt`, snapshot);
  const landmarks = {
    banner: /banner/.test(snapshot),
    navigation: /navigation/.test(snapshot),
    main: /- main/.test(snapshot) || /main:/.test(snapshot),
    contentinfo: /contentinfo/.test(snapshot)
  };
  const headings = headingOrder(snapshot);
  const unnamed = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll("a, button, input, select, textarea")) {
      if (el.closest("details:not([open])")) continue;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const name = (el.getAttribute("aria-label") || el.innerText || el.getAttribute("alt") || el.labels && [...el.labels].map((label) => label.innerText).join(" ") || "").trim();
      if (!name) bad.push(el.outerHTML.slice(0, 120));
    }
    return bad;
  });
  if (!landmarks.banner || !landmarks.navigation || !landmarks.main || !landmarks.contentinfo) findings.push({ name, landmarks });
  if (headings.first !== 1 || headings.skips.length) findings.push({ name, headings });
  if (unnamed.length) findings.push({ name, unnamed: unnamed.slice(0, 5) });
}

await page.goto(base + "/#/cheats", { waitUntil: "networkidle" });
const filterSummary = page.locator("details.filter-drawer summary");
if (await filterSummary.count()) await filterSummary.click();
await page.locator("input[name='v'][value='verified']").check();
await page.waitForTimeout(100);
const filterMessage = await page.locator("#status-live").innerText();
if (!/shown/.test(filterMessage)) findings.push({ filterMessage });

await page.goto(base + "/#/", { waitUntil: "networkidle" });
const chip = page.getByRole("button", { name: /Chapter 1/ });
await chip.click();
const dialog = page.locator("#chapter-dialog");
await dialog.waitFor({ state: "visible" });
const before = await page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName));
await page.keyboard.press("Tab");
const inside = await page.evaluate(() => {
  const dialog = document.getElementById("chapter-dialog");
  return dialog.contains(document.activeElement);
});
await page.keyboard.press("Escape");
await page.waitForTimeout(100);
const returned = await page.evaluate(() => document.activeElement && document.activeElement.id);
if (!inside) findings.push({ dialogTrap: false, before });
if (returned !== "chapter-chip") findings.push({ dialogReturn: returned });

await page.goto(base + "/#/", { waitUntil: "networkidle" });
await page.getByRole("radio", { name: /Chapter 3/ }).click();
await page.waitForTimeout(80);
const chapterMessage = await page.locator("#status-live").innerText();
if (!/Chapter set to 3/.test(chapterMessage)) findings.push({ chapterMessage });

console.log(findings.length ? JSON.stringify(findings, null, 2) : "a11y checks passed");
await browser.close();
if (findings.length) process.exit(1);
