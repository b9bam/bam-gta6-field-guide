import playwright from "/tmp/node_modules/playwright/index.js";
import axePkg from "/tmp/node_modules/@axe-core/playwright/dist/index.js";
import { mkdir } from "node:fs/promises";

const { chromium } = playwright;
const AxeBuilder = axePkg.default || axePkg.AxeBuilder || axePkg;

const base = "http://127.0.0.1:8765";
const out = "/opt/cursor/artifacts";
await mkdir(out, { recursive: true });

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

const browser = await chromium.launch();
const context = await browser.newContext();
const problems = [];

async function axe(page, name) {
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  if (bad.length) problems.push({ name, bad: bad.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.length, help: item.help })) });
}

for (const width of [390, 1280]) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height: 900 });
  await page.goto(base + "/#/", { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  for (const [name, path] of routes) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForSelector("#page-title");
    await page.screenshot({ path: `${out}/${name}-${width}.png`, fullPage: true });
    const h1 = await page.locator("h1").count();
    if (h1 !== 1) problems.push({ name: `${name}-${width}`, h1 });
    if (width === 1280) await axe(page, `${name}-1280`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
    if (overflow && name !== "map") problems.push({ name: `${name}-${width}`, overflow: true });
  }
  if (errors.length) problems.push({ width, errors });
  await page.close();
}

const mobile = await context.newPage();
await mobile.setViewportSize({ width: 390, height: 900 });
await mobile.goto(base + "/#/", { waitUntil: "networkidle" });
await mobile.getByRole("button", { name: /Chapter 1/ }).click();
await mobile.screenshot({ path: `${out}/chapter-dialog-390.png`, fullPage: true });
await mobile.keyboard.press("Escape");
await mobile.getByRole("radio", { name: /Chapter 2/ }).click();
await mobile.waitForTimeout(200);
const title = await mobile.locator("#page-title").innerText();
if (!title.includes("Chapter 2")) problems.push({ chapterSwitch: title });
await mobile.screenshot({ path: `${out}/home-returning-390.png`, fullPage: true });

await mobile.goto(base + "/#/cheats", { waitUntil: "networkidle" });
const gate = mobile.locator(".gate-card").first();
await gate.screenshot({ path: `${out}/gated-card-390.png` });
await mobile.screenshot({ path: `${out}/cheats-gated-390.png`, fullPage: true });

await mobile.goto(base + "/#/leads", { waitUntil: "networkidle" });
const follow = mobile.locator("a.follow-link");
await mobile.goto(base + "/#/", { waitUntil: "networkidle" });
await mobile.evaluate(() => localStorage.clear());
await mobile.reload({ waitUntil: "networkidle" });
const homeFollow = await mobile.locator("a.follow-link").getAttribute("href");
const homeRel = await mobile.locator("a.follow-link").first().getAttribute("rel");
if (homeFollow !== "https://x.com/i/lists/2129624635427729555" || !String(homeRel).includes("noopener")) {
  problems.push({ follow: { homeFollow, homeRel } });
}
await mobile.goto(base + "/#/sources", { waitUntil: "networkidle" });
const sourceFollow = await mobile.locator("a.follow-link").first().innerText();
if (!sourceFollow.includes("Follow the GTA 6 Field Guide list on X")) problems.push({ sourceFollow });

await mobile.setViewportSize({ width: 360, height: 800 });
await mobile.goto(base + "/#/", { waitUntil: "networkidle" });
const wide = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
if (wide > 2) problems.push({ width360: wide });

const desk = await context.newPage();
await desk.setViewportSize({ width: 1280, height: 900 });
await desk.goto(base + "/#/", { waitUntil: "networkidle" });
await desk.keyboard.press("Tab");
const skip = await desk.evaluate(() => {
  const el = document.activeElement;
  const style = getComputedStyle(el);
  return { text: el.textContent.trim(), outline: style.outlineStyle, width: style.outlineWidth };
});
if (!skip.text.includes("Skip") || skip.outline === "none") problems.push({ skip });
await desk.keyboard.press("Enter");
const focusedMain = await desk.evaluate(() => document.activeElement.id);
if (focusedMain !== "main" && focusedMain !== "page-title") problems.push({ afterSkip: focusedMain });

await axe(desk, "home-forced");
await desk.emulateMedia({ forcedColors: "active" });
await desk.goto(base + "/#/cheats", { waitUntil: "networkidle" });
await axe(desk, "cheats-forced-colors");

console.log(JSON.stringify(problems, null, 2));
await browser.close();
if (problems.length) process.exit(1);
