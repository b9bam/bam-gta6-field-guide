import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalize } from "../schema/progress-store.js";
import { renderPage } from "../js/ui/pages.js";

const load = (name) => JSON.parse(readFileSync(new URL("../data/" + name, import.meta.url), "utf8"));
const items = load("items.json");
const cheats = load("cheats.json");
const tips = load("tips.json");
const leads = load("x-leads.json");
const records = [...items.items, ...cheats.cheats, ...tips.tips, ...leads.leads];
const data = {
  items: items.items,
  cheats: cheats.cheats,
  tips: tips.tips,
  leads: leads.leads,
  byId: new Map(records.map((row) => [row.id, row])),
  chapters: load("chapters.json"),
  meta: load("meta.json")
};
const doc = normalize(null);
const state = { data, doc, prefs: { showSpoilers: false, showButtonNames: false }, reveals: new Set(), route: { path: "/", params: new URLSearchParams(), itemId: "" } };

const payload = "<svg/onload=alert(1)>";
const search = renderPage({
  ...state,
  route: { path: "/search", params: new URLSearchParams({ q: payload }), itemId: "" }
});
assert.equal(search.includes(payload), false);
assert.match(search, /&lt;svg\/onload=alert\(1\)&gt;/);

const laterNames = [...new Set(records
  .filter((row) => row.unlock_chapter > 1 && row.name && row.name.length > 3)
  .map((row) => row.name))];
const openTitles = records.filter((row) => !(row.unlock_chapter > 1)).map((row) => row.name).filter(Boolean);

function leakedName(html, name) {
  let from = 0;
  while (from < html.length) {
    const at = html.indexOf(name, from);
    if (at < 0) return false;
    const around = html.slice(Math.max(0, at - 80), at + name.length + 80);
    const insideOpenTitle = openTitles.some((title) => title !== name && title.includes(name) && around.includes(title));
    if (!insideOpenTitle) return true;
    from = at + name.length;
  }
  return false;
}

function duplicateIds(html) {
  const seen = new Map();
  for (const match of html.matchAll(/\sid="([^"]+)"/g)) {
    seen.set(match[1], (seen.get(match[1]) || 0) + 1);
  }
  return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
}

const routes = ["/", "/cheats", "/guides", "/money", "/cars", "/police", "/leads", "/map", "/checklist", "/sources", "/adopt", "/search", "/progress"];
const leaks = [];
const dupes = [];
for (const path of routes) {
  const html = renderPage({ ...state, route: { path, params: new URLSearchParams(), itemId: "" } });
  for (const name of laterNames) {
    if (leakedName(html, name)) leaks.push(`${path} shows ${name}`);
  }
  const ids = duplicateIds(html);
  if (ids.length) dupes.push(`${path}: ${ids.join(", ")}`);
}
const cells = [...new Set(items.items.filter((item) => item.grid && !(item.unlock_chapter > 1)).map((item) => item.grid))];
for (const cell of cells) {
  const html = renderPage({ ...state, route: { path: "/map", params: new URLSearchParams({ view: "map", cell }), itemId: "" } });
  for (const name of laterNames) {
    if (leakedName(html, name)) leaks.push(`/map cell ${cell} shows ${name}`);
  }
  const ids = duplicateIds(html);
  if (ids.length) dupes.push(`/map cell ${cell}: ${ids.join(", ")}`);
}
const chapterOneTip = tips.tips.find((tip) => tip.unlock_chapter === 1);
const laterCheat = cheats.cheats.find((cheat) => cheat.unlock_chapter > 1);
const packed = Buffer.from(JSON.stringify({
  entries: {
    [chapterOneTip.id]: { done: true },
    [laterCheat.id]: { done: true }
  }
})).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
const progress = renderPage({
  ...state,
  route: { path: "/progress", params: new URLSearchParams({ view: "details", d: packed }), itemId: "" }
});
assert.match(progress, new RegExp(chapterOneTip.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
assert.equal(progress.includes(laterCheat.name), false);
assert.match(progress, /Some entries are hidden until later chapters/);
assert.equal(/\d+ checks are hidden/.test(progress), false);
assert.deepEqual(leaks, []);
assert.deepEqual(dupes, []);

const untaggedHits = [];
for (const row of records) {
  if (row.unlock_chapter != null) continue;
  const blob = ["how", "body", "detail", "unlock", "note"].map((key) => row[key] || "").join("\n");
  for (const name of laterNames) {
    if (blob.includes(name)) untaggedHits.push(`${row.id} names ${name}`);
  }
}
assert.deepEqual(untaggedHits, []);
console.log("review tests passed");
