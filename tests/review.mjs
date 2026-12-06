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

const laterNames = records
  .filter((row) => row.unlock_chapter > 1)
  .map((row) => row.name)
  .filter((name) => name && name.length > 3);
const inReach = records.filter((row) => !(row.unlock_chapter > 1));
const routes = ["/", "/cheats", "/guides", "/money", "/cars", "/police", "/leads", "/map", "/checklist", "/sources", "/adopt", "/search"];
const leaks = [];
for (const path of routes) {
  let html = renderPage({ ...state, route: { path, params: new URLSearchParams(), itemId: "" } });
  for (const row of inReach) {
    for (const field of [row.name, row.how, row.body, row.detail, row.unlock]) {
      if (field) html = html.split(field).join("");
    }
  }
  for (const name of laterNames) {
    if (html.includes(name)) leaks.push(`${path} shows ${name}`);
  }
}
assert.deepEqual(leaks, []);
console.log("review tests passed");
