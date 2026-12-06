import playwright from "/tmp/node_modules/playwright/index.js";
import axePkg from "/tmp/node_modules/@axe-core/playwright/dist/index.js";

const { chromium } = playwright;
const AxeBuilder = axePkg.default || axePkg;
const base = "http://127.0.0.1:8765";
const out = "/opt/cursor/artifacts";
const browser = await chromium.launch();
const context = await browser.newContext();
const problems = [];

async function shot(page, name) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
}

const mobile = await context.newPage();
await mobile.setViewportSize({ width: 390, height: 900 });
await mobile.goto(base + "/#/", { waitUntil: "networkidle" });
await shot(mobile, "home-390");
await mobile.getByRole("button", { name: /Chapter 1/ }).click();
await shot(mobile, "chapter-dialog-390");
await mobile.keyboard.press("Escape");
await mobile.goto(base + "/#/cheats", { waitUntil: "networkidle" });
await mobile.locator(".gate-card").first().screenshot({ path: `${out}/gated-card-390.png` });
await mobile.goto(base + "/#/leads", { waitUntil: "networkidle" });
await shot(mobile, "leads-390");

const desk = await context.newPage();
await desk.setViewportSize({ width: 1280, height: 900 });
for (const [name, path] of [["home", "/#/"], ["checklist", "/#/checklist"], ["cheats", "/#/cheats"], ["sources", "/#/sources"], ["leads", "/#/leads"]]) {
  await desk.goto(base + path, { waitUntil: "networkidle" });
  await shot(desk, `${name}-1280`);
  const results = await new AxeBuilder({ page: desk }).analyze();
  const bad = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  if (bad.length) problems.push({ name, bad: bad.map((item) => ({ id: item.id, n: item.nodes.length, help: item.help, sample: item.nodes[0] && item.nodes[0].target })) });
}
await desk.emulateMedia({ forcedColors: "active" });
await desk.goto(base + "/#/cheats", { waitUntil: "networkidle" });
const forced = await new AxeBuilder({ page: desk }).analyze();
const forcedBad = forced.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
if (forcedBad.length) problems.push({ name: "forced", bad: forcedBad.map((item) => ({ id: item.id, n: item.nodes.length, html: item.nodes[0] && item.nodes[0].html.slice(0, 180) })) });

console.log(JSON.stringify(problems, null, 2));
await browser.close();
if (problems.length) process.exit(1);
