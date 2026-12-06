import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalize, setDone, setChapter, mergeProgress } from "../schema/progress-store.js";
import { selectEarlyWins } from "../js/early.js";
import { renderPage } from "../js/ui/pages.js";
import { announce } from "../js/announce.js";
import { laterChapterCount } from "../js/gating.js";

const v1 = {
  version: 1,
  site: "bam-gta6-field-guide",
  updated: "2026-12-05T00:00:00.000Z",
  doneIds: ["quest:get-shirleys-rum", "car:truffade-thrax"]
};
const fromV1 = normalize(v1);
assert.equal(fromV1.version, 2);
assert.equal(fromV1.entries["quest:get-shirleys-rum"].done, true);
assert.equal(fromV1.entries["quest:get-shirleys-rum"].t, v1.updated);
assert.deepEqual(fromV1.doneIds, ["car:truffade-thrax", "quest:get-shirleys-rum"]);

const fromArray = normalize(["npc:mailbox-jasons-house"]);
assert.equal(fromArray.entries["npc:mailbox-jasons-house"].t, "1970-01-01T00:00:00.000Z");
assert.deepEqual(fromArray.doneIds, ["npc:mailbox-jasons-house"]);

const rebuilt = normalize({
  version: 2,
  site: "bam-gta6-field-guide",
  updated: "2026-12-06T00:00:00.000Z",
  entries: { "a:one": { done: true, t: "2026-12-06T00:00:00.000Z" }, "b:two": { done: false, t: "2026-12-06T00:00:00.000Z" } },
  doneIds: "not-an-array",
  chapter: null,
  owner: null
});
assert.deepEqual(rebuilt.doneIds, ["a:one"]);
const guarded = normalize({ version: 1, updated: "2026-12-01T00:00:00.000Z", doneIds: "nope" });
assert.deepEqual(guarded.doneIds, []);
const messy = normalize({
  version: 2,
  updated: "2026-12-06T00:00:00.000Z",
  entries: { "ok:one": { done: true, t: "2026-12-06T00:00:00.000Z" }, "bad:null": null, "bad:text": "done", "bad:list": ["x"] },
  doneIds: [],
  chapter: null,
  owner: null
});
assert.deepEqual(messy.doneIds, ["ok:one"]);
assert.equal(messy.entries["bad:null"], undefined);
assert.equal(messy.entries["bad:text"], undefined);
const fromList = normalize({ version: 2, updated: "2026-12-06T00:00:00.000Z", entries: [null, "done", { done: true }], doneIds: null, chapter: null, owner: null });
assert.deepEqual(fromList.doneIds, []);
assert.deepEqual(fromList.entries, {});

const saved = setDone(fromV1, "house:party-house", true, "2026-12-06T12:00:00.000Z");
assert.equal(saved.version, 2);
assert.ok(saved.doneIds.includes("house:party-house"));
assert.ok(saved.doneIds.includes("quest:get-shirleys-rum"));

const chaptered = setChapter(saved, 3, "2026-12-06T12:05:00.000Z");
assert.equal(chaptered.chapter.value, 3);

const remote = normalize({
  version: 1,
  updated: "2026-12-04T00:00:00.000Z",
  doneIds: ["quest:get-shirleys-rum", "unknown:kept-id"]
});
remote.entries["car:truffade-thrax"] = { done: false, t: "2026-12-07T00:00:00.000Z" };
const merged = mergeProgress(chaptered, remote);
assert.equal(merged.doc.entries["unknown:kept-id"].done, true);
assert.equal(merged.doc.entries["car:truffade-thrax"].done, false);
assert.equal(merged.doc.entries["house:party-house"].done, true);
assert.equal(merged.doc.chapter.value, 3);

const tieLocal = { version: 2, site: "bam-gta6-field-guide", updated: "2026-12-06T00:00:00.000Z", entries: { "a:one": { done: false, t: "2026-12-06T00:00:00.000Z" } }, chapter: { value: 2, t: "2026-12-06T00:00:00.000Z" }, owner: null };
const tieRemote = { version: 2, site: "bam-gta6-field-guide", updated: "2026-12-06T00:00:00.000Z", entries: { "a:one": { done: true, t: "2026-12-06T00:00:00.000Z" } }, chapter: { value: 4, t: "2026-12-06T00:00:00.000Z" }, owner: "acct" };
const tie = mergeProgress(tieLocal, tieRemote);
assert.equal(tie.doc.entries["a:one"].done, true);
assert.equal(tie.doc.chapter.value, 4);
assert.equal(tie.doc.owner, "acct");

const load = (name) => JSON.parse(readFileSync(new URL("../data/" + name, import.meta.url), "utf8"));
const items = load("items.json");
const cheats = load("cheats.json");
const tips = load("tips.json");
const leads = load("x-leads.json");
const data = {
  items: items.items,
  cheats: cheats.cheats,
  tips: tips.tips,
  leads: leads.leads,
  byId: new Map([...items.items, ...cheats.cheats, ...tips.tips, ...leads.leads].map((row) => [row.id, row])),
  chapters: load("chapters.json"),
  meta: load("meta.json")
};
const doc = normalize(null);
const prefs = { showSpoilers: false, showButtonNames: false };
const wins = selectEarlyWins(data, doc, prefs, new Set(), 1);
assert.equal(wins.length, 3);
assert.deepEqual(wins.map((win) => win.slot), ["money", "cars", "cheats"]);
for (const win of wins) {
  assert.ok(!String(win.record.id).startsWith("cheat:"));
  assert.ok(win.record.unlock_chapter <= 1);
  assert.notEqual(win.record.category, "Main story");
}
const noFlags = {
  ...data,
  tips: data.tips.map((tip) => ({ ...tip, early_win: false })),
  items: data.items.map((item) => ({ ...item, early_win: false })),
  cheats: data.cheats.map((cheat) => ({ ...cheat, early_win: false }))
};
const fallback = selectEarlyWins(noFlags, doc, prefs, new Set(), 1);
assert.equal(fallback.length, 3);
assert.ok(fallback.every((win) => !String(win.record.id).startsWith("cheat:")));

const state = { data, doc, prefs, reveals: new Set(), route: { path: "/", params: new URLSearchParams(), itemId: "" } };
const home = renderPage(state);
assert.match(home, /Your <span class="gold">Xbox<\/span> field guide to Leonida/);
assert.match(home, /0 of 63 done, 0 percent/);
assert.equal(laterChapterCount(3), 3);
assert.equal(laterChapterCount(5), 1);
assert.equal(laterChapterCount(6), 0);
const chapterRoute = { path: "/", params: new URLSearchParams(), itemId: "" };
const homeFive = renderPage({ ...state, doc: setChapter(doc, 5), route: chapterRoute });
assert.match(homeFive, /1 later chapter hidden/);
assert.doesNotMatch(homeFive, /Nothing later is hidden/);
const homeThree = renderPage({ ...state, doc: setChapter(doc, 3), route: chapterRoute });
assert.match(homeThree, /3 later chapters hidden/);
const cheatsFive = renderPage({ ...state, doc: setChapter(doc, 5), route: { path: "/cheats", params: new URLSearchParams(), itemId: "" } });
assert.match(cheatsFive, /1 later chapter is hidden/);
assert.match(home, /What unlocks later/);
assert.match(home, /Follow the GTA 6 Field Guide list on X/);
assert.doesNotMatch(home, /Hellscape|DPAD_|cheat:/);
const leadsPage = renderPage({ ...state, route: { path: "/leads", params: new URLSearchParams(), itemId: "" } });
assert.match(leadsPage, /UNCONFIRMED/);
assert.doesNotMatch(leadsPage, /VERIFIED|UNVERIFIED/);
assert.ok(leadsPage.indexOf("Scuba suit") < leadsPage.indexOf("Five advanced"));
const sources = renderPage({ ...state, route: { path: "/sources", params: new URLSearchParams(), itemId: "" } });
assert.match(sources, /https:\/\/x\.com\/i\/lists\/2129624635427729555/);
assert.match(sources, /rel="noopener noreferrer"/);

const promoted = structuredClone(data);
promoted.leads[0] = { ...promoted.leads[0], status: "confirmed", verification_status: "verified", confirmed_date: "2026-12-06", promoted_section: "cars", sources: [...promoted.leads[0].sources, { source_name: "Example", source_url: "https://example.com/a", checked_date: "2026-12-06" }] };
const feed = renderPage({ ...state, data: promoted, route: { path: "/leads", params: new URLSearchParams(), itemId: "" } });
assert.match(feed, /CONFIRMED/);
assert.match(feed, /Also in Cars/);
assert.match(feed, new RegExp(promoted.leads[0].id));

const regions = {
  "status-live": { textContent: "Previous progress restored." },
  "alert-live": { textContent: "" }
};
const liveDoc = { getElementById: (id) => regions[id] };
const pending = [];
const timers = {
  set(fn) {
    const id = pending.length + 1;
    pending.push({ id, fn });
    return id;
  },
  clear(id) {
    const index = pending.findIndex((item) => item.id === id);
    if (index >= 0) pending.splice(index, 1);
  }
};
announce(liveDoc, "Previous progress restored.", false, timers);
announce(liveDoc, "Progress was not saved.", true, timers);
assert.equal(regions["status-live"].textContent, "");
assert.equal(regions["alert-live"].textContent, "");
assert.equal(pending.length, 1);
pending[0].fn();
assert.equal(regions["status-live"].textContent, "");
assert.equal(regions["alert-live"].textContent, "Progress was not saved.");

console.log("logic tests passed");
