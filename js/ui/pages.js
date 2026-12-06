import { escapeHtml, fold, domainOf, formatChecked, daysBefore, chicagoToday, percent } from "../format.js";
import { chapterOf, chapterLabel, activeChapter, chapterChosen, laterChapterCount, isGated } from "../gating.js";
import { recordText, pageFor } from "../data.js";
import { badge, sourceLine, card, checklistRow, gateCard, progressBar } from "./cards.js";
import { renderInput } from "../glyphs.js";
import { selectEarlyWins } from "../early.js";
import { followLink } from "./follow.js";
import { icon } from "./icons.js";

const CHEAT_TYPES = ["Player", "Combat", "Vehicle", "Environment", "Screen filter"];

function doneSet(state) {
  return new Set(state.doc.doneIds || []);
}

function ctxFor(state, record) {
  const chapter = activeChapter(state.doc);
  const behind = chapterOf(record) != null && chapterOf(record) > chapter && !state.prefs.showSpoilers;
  const revealed = behind && !isGated(record, state.doc, state.prefs, state.reveals);
  return {
    done: doneSet(state),
    showNames: state.prefs.showButtonNames,
    gated: isGated(record, state.doc, state.prefs, state.reveals),
    canHide: revealed
  };
}

function counts(state) {
  const done = doneSet(state);
  const items = state.data.items.filter((item) => !item.retired && !isGated(item, state.doc, state.prefs, state.reveals));
  const have = items.filter((item) => done.has(item.id)).length;
  return { done: have, total: items.length };
}

function chapterCounts(state) {
  const chapter = activeChapter(state.doc);
  const done = doneSet(state);
  const rows = state.data.items.filter((item) => chapterOf(item) === chapter);
  return { done: rows.filter((item) => done.has(item.id)).length, total: rows.length, chapter };
}

function radio(name, value, label, current) {
  const checked = String(current) === String(value);
  return `<label class="choice${checked ? " is-selected" : ""}"><input type="radio" name="${name}" value="${escapeHtml(value)}"${checked ? " checked" : ""}>${checked ? icon("check") : ""}<span>${escapeHtml(label)}</span></label>`;
}

function filterFields(params, fields) {
  const parts = [];
  if (fields.includes("q")) {
    parts.push(`<div class="field"><label for="filter-q">Search</label><input id="filter-q" type="search" name="q" value="${escapeHtml(params.get("q") || "")}"></div>`);
  }
  if (fields.includes("v")) {
    const v = params.get("v") || "";
    parts.push(`<fieldset class="seg"><legend>Verification</legend>${radio("v", "", "All", v)}${radio("v", "verified", "Verified", v)}${radio("v", "unverified", "Unverified", v)}</fieldset>`);
  }
  if (fields.includes("scope")) {
    const scope = params.get("scope") || "";
    parts.push(`<fieldset class="seg"><legend>Chapters</legend>${radio("scope", "", "Up to my chapter", scope)}${radio("scope", "all", "All chapters", scope)}</fieldset>`);
  }
  if (fields.includes("type")) {
    const type = params.get("type") || "";
    parts.push(`<fieldset class="seg"><legend>Type</legend>${radio("type", "", "All", type)}${CHEAT_TYPES.map((name) => radio("type", name, name, type)).join("")}</fieldset>`);
  }
  if (fields.includes("status")) {
    const status = params.get("status") || "";
    parts.push(`<fieldset class="seg"><legend>Status</legend>${radio("status", "", "All", status)}${radio("status", "todo", "To do", status)}${radio("status", "done", "Done", status)}</fieldset>`);
  }
  if (fields.includes("hide")) {
    const on = params.get("hide") === "1";
    parts.push(`<label class="choice${on ? " is-selected" : ""}"><input type="checkbox" name="hide" value="1"${on ? " checked" : ""}> Hide done</label>`);
  }
  parts.push(`<a class="btn secondary" href="#${escapeHtml(locationPath(params))}">Clear filters</a>`);
  return parts.join("");
}

function filtersOpen() {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 900px)").matches;
}

function filters(params, fields) {
  const open = filtersOpen() ? " open" : "";
  return `<details class="filter-drawer"${open}><summary>Filters</summary><form class="filters" data-filters>${filterFields(params, fields)}</form></details>`;
}

function locationPath(params) {
  return params._path || "/";
}

function scopeOf(state, path) {
  const value = state.route.params.get("scope");
  if (value === "all") return "all";
  if (value === "chapter") return "chapter";
  return path === "/cheats" ? "all" : "chapter";
}

function passesQuery(record, params) {
  const q = fold(params.get("q") || "").trim();
  if (q.length >= 2 && !recordText(record).includes(q)) return false;
  const v = params.get("v") || "";
  if (v === "verified" && record.verification_status !== "verified") return false;
  if (v === "unverified" && record.verification_status === "verified") return false;
  const type = params.get("type") || "";
  if (type && record.type !== type) return false;
  const region = params.get("region") || "";
  if (region && (record.region || "") !== region) return false;
  const category = params.get("category") || "";
  if (category && record.category !== category) return false;
  const tag = params.get("tag") || "";
  if (tag && !(record.tags || []).includes(tag)) return false;
  const status = params.get("status") || "";
  const isDone = doneSet({ doc: params._doc }).has(record.id);
  if (status === "done" && !isDone) return false;
  if (status === "todo" && isDone) return false;
  if (params.get("hide") === "1" && isDone) return false;
  return true;
}

function splitVisibility(records, state, path) {
  const scope = scopeOf(state, path);
  const open = [];
  const gates = [];
  let hidden = 0;
  for (const record of records) {
    if (!passesQuery(record, withDoc(state))) continue;
    const gated = isGated(record, state.doc, state.prefs, state.reveals);
    if (gated && scope !== "all" && path !== "/cheats") {
      hidden += 1;
      continue;
    }
    if (gated) gates.push(record);
    else open.push(record);
  }
  return { open, gates, hidden };
}

function withDoc(state) {
  const params = new URLSearchParams(state.route.params);
  params._doc = state.doc;
  params._path = state.route.path.startsWith("/item/") ? pageFor(state.data.byId.get(state.route.itemId) || {}) : state.route.path;
  return params;
}

function resultLine(shown, hidden) {
  const extra = hidden ? " Some entries are hidden until later chapters." : "";
  return `<p id="result-count">${shown} shown.${extra}</p>`;
}

function showWideTable() {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 600px)").matches;
}

function guideNav(current) {
  const links = [["/money", "Money"], ["/cars", "Cars"], ["/police", "Police"], ["/leads", "Leads"]];
  return `<nav class="guide-nav" aria-label="Guides">${links.map(([href, label]) => `<a href="#${href}"${href === current ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;
}

function chapterPrompt(state) {
  const n = activeChapter(state.doc);
  if (!chapterChosen(state.doc)) return `<p class="context">You have not set a chapter yet. This list acts as Chapter 1.</p>`;
  const later = laterChapterCount(n);
  if (!later && n === 6) return `<p class="context">Story complete. Nothing is hidden.</p>`;
  return `<p class="context">Showing chapter ${n}. ${later} later ${later === 1 ? "chapter is" : "chapters are"} hidden.</p>`;
}

function renderRecord(record, state) {
  if (isGated(record, state.doc, state.prefs, state.reveals)) {
    const kind = record.category || record.type || record.section || "Item";
    return gateCard(record, { groupLabel: `${kind}` });
  }
  return card(record, ctxFor(state, record));
}

function progressShare(state, withFollow) {
  const { done, total } = counts(state);
  const chapter = chapterChosen(state.doc) ? chapterLabel(activeChapter(state.doc)) : "not set";
  return `<section class="card share-area" id="progress-share">
    <h2>Share your progress</h2>
    <fieldset class="seg">
      <legend>What the link includes</legend>
      <label class="choice is-selected"><input type="radio" name="progress-mode" value="counts" checked>${icon("check")}<span>Counts only</span></label>
      <label class="choice"><input type="radio" name="progress-mode" value="details"><span>Include checked items</span></label>
    </fieldset>
    <p id="progress-blurb">${done} of ${total} done. Chapter: ${escapeHtml(chapter)}. Counts only is the default, so the link does not list names.</p>
    <div class="row-actions">
      <button type="button" class="btn" data-action="copy-progress">Copy progress link</button>
      <button type="button" class="btn secondary" data-action="share-page">Share</button>
      <button type="button" class="btn secondary" data-action="copy-page">Copy page link</button>
    </div>
    ${withFollow ? `<p>${followLink()}</p>` : ""}
  </section>`;
}

function visitMode(state) {
  const chosen = chapterChosen(state.doc);
  const anyDone = Object.values(state.doc.entries || {}).some((entry) => entry && entry.done);
  if (!chosen && !anyDone) return "first";
  if (!chosen) return "progress";
  return "return";
}

function taskTiles(state) {
  const n = activeChapter(state.doc);
  const done = doneSet(state);
  const inReach = (record) => !isGated(record, state.doc, state.prefs, state.reveals);
  const moneyTips = state.data.tips.filter((tip) => tip.section === "money" && inReach(tip)).length;
  const carItems = state.data.items.filter((item) => item.category === "Rare cars" && inReach(item)).length;
  const pinsLeft = state.data.items.filter((item) => item.grid && inReach(item) && !done.has(item.id)).length;
  const overall = counts(state);
  const cheatLine = n < 6 ? "After the story" : `${state.data.cheats.length} codes`;
  const tiles = [
    ["#/cheats", "Cheats", cheatLine],
    ["#/money", "Money", `${moneyTips} for you`],
    ["#/cars", "Cars", `${carItems} in reach`],
    ["#/police", "Police", "Heat fixes"],
    ["#/map", "Maps and pins", `${pinsLeft} left`],
    ["#/checklist", "Checklist", `${overall.done} done`]
  ];
  return `<h2 class="visually-hidden">Tasks</h2><div class="tiles">${tiles.map(([href, label, metaText]) => `<a class="tile" href="${href}"><span class="tile-title">${label}</span><span class="tile-meta">${escapeHtml(metaText)}</span></a>`).join("")}</div>`;
}

function frontProgress(state) {
  const overall = counts(state);
  const chapter = chapterCounts(state);
  const sentence = `Your progress: ${overall.done} of ${overall.total} done, ${percent(overall.done, overall.total)} percent`;
  const chapterLine = `This chapter: ${chapter.done} of ${chapter.total}`;
  return `<section class="card progress-front"><h2>${escapeHtml(sentence)}</h2>${progressBar(overall.done, overall.total, sentence, { hideLabel: true })}<p class="chapter-line">${escapeHtml(chapterLine)}</p>${progressBar(chapter.done, chapter.total, chapterLine, { hideLabel: true })}</section>`;
}

function supportLine(record) {
  const raw = String(record.body || record.how || "").trim();
  if (!raw) return "";
  const sentence = raw.split(/(?<=\.)\s/)[0];
  const line = sentence.length > 110 ? `${sentence.slice(0, 107).trim()}...` : sentence;
  return `<p class="win-line">${escapeHtml(line)}</p>`;
}

function earlyWinCards(state) {
  const picks = selectEarlyWins(state.data, state.doc, state.prefs, state.reveals, activeChapter(state.doc));
  if (!picks.length) return "";
  const labels = { money: "Money", cars: "Cars", cheats: "Cheats" };
  const cardsHtml = picks.map(({ slot, record }) => {
    return `<article class="card early-card"><p class="win-chip">${labels[slot]}</p><h3><a href="#/item/${escapeHtml(record.id)}">${escapeHtml(record.name)}</a></h3>${supportLine(record)}${badge(record.verification_status)}${sourceLine(record)}<p><a href="#/item/${escapeHtml(record.id)}">Open the full card</a></p></article>`;
  }).join("");
  return `<section class="early-wins"><h2>Best early wins</h2><p>Safe for Chapter ${activeChapter(state.doc)}. Money, a car, and how cheats work.</p><div class="wins">${cardsHtml}</div></section>`;
}

function laterTeaser() {
  return `<aside class="teaser"><h2>What unlocks later</h2><p>The Cheats menu after the story, more money routes, and more cars in later chapters.</p><p>Set your chapter above to reveal what you can do now.</p></aside>`;
}

function renderHome(state) {
  const mode = visitMode(state);
  const n = activeChapter(state.doc);
  const later = laterChapterCount(n);
  const meta = state.data.meta || {};
  const openRecords = [...state.data.items, ...state.data.cheats, ...state.data.tips, ...state.data.leads].filter((row) => !isGated(row, state.doc, state.prefs, state.reveals));
  const verified = openRecords.filter((row) => row.verification_status === "verified").length;
  const all = openRecords.length;
  const freshness = `<p class="freshness">Last refresh ${escapeHtml(meta.last_refresh || "")}. ${verified} verified and ${all - verified} unverified. <a href="#/sources">Sources</a></p>`;
  if (mode === "first") {
    return `<section class="hero"><img src="assets/bam-logo.svg" alt="BAM" width="40" height="40"><h1 id="page-title" tabindex="-1">Your <span class="gold">Xbox</span> field guide to Leonida</h1><p>Starts at Chapter 1. Later story stays hidden until you pick a chapter. Unofficial fan guide. Xbox only.</p></section>
      ${frontProgress(state)}
      ${chapterPicker(1)}
      ${earlyWinCards(state)}
      ${laterTeaser()}
      ${taskTiles(state)}
      ${freshness}
      ${progressShare(state, true)}`;
  }
  if (mode === "progress") {
    return `<h1 id="page-title" tabindex="-1">Your progress so far</h1>
      ${frontProgress(state)}
      ${chapterPicker(1)}
      ${earlyWinCards(state)}
      ${laterTeaser()}
      ${taskTiles(state)}
      ${freshness}
      ${progressShare(state, true)}`;
  }
  const nextIds = (state.data.chapters.chapters.find((chapter) => chapter.number === n) || {}).next_ids || [];
  const done = doneSet(state);
  const next = nextIds.map((id) => state.data.byId.get(id)).filter((item) => item && !done.has(item.id) && !isGated(item, state.doc, state.prefs, state.reveals)).slice(0, 3);
  const title = n === 6 ? "Story complete: your next moves" : `Chapter ${n}: your next moves`;
  return `<h1 id="page-title" tabindex="-1">${escapeHtml(title)}</h1>
    <p class="home-lead">Showing what is open now. ${later ? "Later chapters stay hidden." : "Nothing later is hidden."}</p>
    ${frontProgress(state)}
    <section><h2>Next up</h2>${next.length ? `<ul class="group-list">${next.map((item) => `<li class="check-row">${renderMini(item, state)}</li>`).join("")}</ul><p><a href="#/checklist?scope=chapter">See all</a></p>` : `<p>No next steps are listed for this chapter yet. <a href="#/checklist">Open the checklist</a>.</p>`}</section>
    ${earlyWinCards(state)}
    ${later ? `<section class="card"><p>${later} later ${later === 1 ? "chapter" : "chapters"} hidden.</p><button type="button" class="btn" data-action="spoilers-on">Reveal spoilers</button></section>` : ""}
    ${taskTiles(state)}
    ${freshness}
    ${progressShare(state, true)}`;
}

function chapterPicker(visualDefault) {
  const labels = [[1, "Chapter 1"], [2, "Chapter 2"], [3, "Chapter 3"], [4, "Chapter 4"], [5, "Chapter 5"], [6, "Story complete"]];
  const buttons = labels.map(([value, label]) => {
    const selected = value === visualDefault;
    return `<label class="choice${selected ? " is-selected" : ""}"><input type="radio" name="home-chapter" value="${value}"${selected ? " checked" : ""}><span>${label}</span></label>`;
  }).join("");
  return `<section class="card picker-card"><h2>Where are you in the story?</h2><p class="picker-note">One tap. You can change this any time.</p><fieldset class="chapter-fieldset"><legend class="visually-hidden">Chapter</legend><div class="chapter-pick">${buttons}</div></fieldset></section>`;
}

function renderMini(item, state) {
  const done = doneSet(state).has(item.id);
  return `<label class="done-check"><input type="checkbox" data-action="toggle-done" data-id="${escapeHtml(item.id)}"${done ? " checked" : ""} aria-label="Mark ${escapeHtml(item.name)} done"></label><a href="#/item/${escapeHtml(item.id)}">${escapeHtml(item.name)}</a>`;
}

function renderCheats(state) {
  const params = withDoc(state);
  const callouts = state.data.tips.filter((tip) => tip.section === "cheats-howto" && tip.kind === "callout");
  const steps = state.data.tips.filter((tip) => tip.section === "cheats-howto" && tip.kind === "step");
  const unlocks = steps.filter((tip) => tip.id.includes("unlock"));
  const enters = steps.filter((tip) => tip.id.includes("enter"));
  const view = params.get("view") === "table" ? "table" : "cards";
  let cardsHtml = "";
  const focus = state.route.itemId && state.data.byId.get(state.route.itemId);
  if (focus && String(focus.id).startsWith("cheat:") && isGated(focus, state.doc, state.prefs, state.reveals)) {
    cardsHtml += gateCard(focus, { groupLabel: `${focus.type} cheat`, buttonText: "Reveal" });
  }
  let tableRows = "";
  let shown = 0;
  let hidden = 0;
  for (const type of CHEAT_TYPES) {
    const rows = state.data.cheats.filter((cheat) => cheat.type === type);
    const matched = rows.filter((cheat) => passesQuery(cheat, params));
    if (!matched.length) continue;
    const open = [];
    const closed = [];
    for (const cheat of matched) {
      if (isGated(cheat, state.doc, state.prefs, state.reveals)) closed.push(cheat);
      else open.push(cheat);
    }
    shown += open.length;
    cardsHtml += open.map((cheat) => card(cheat, ctxFor(state, cheat))).join("");
    tableRows += open.map((cheat) => cheatTableRow(cheat)).join("");
    if (closed.length) {
      shown += 1;
      cardsHtml += gateCard(closed[0], {
        groupLabel: `${type} cheats`,
        groupKey: `cheat-type:${type}`,
        buttonText: "Reveal"
      });
    }
  }
  const spoilersOpen = activeChapter(state.doc) >= 6 || state.prefs.showSpoilers || [...state.reveals].some((key) => String(key).startsWith("cheat-type:"));
  const notes = spoilersOpen ? state.data.cheats.filter((cheat) => cheat.note) : [];
  return `<h1 id="page-title" tabindex="-1">Cheats</h1>
    ${chapterPrompt(state)}
    ${callouts.map((tip) => `<aside class="callout"><h2>${escapeHtml(tip.name)}</h2><p>${escapeHtml(tip.body)}</p></aside>`).join("")}
    <h2>How to unlock</h2>
    <ol class="stack">${unlocks.map((tip) => `<li class="card"><strong>${escapeHtml(tip.name)}</strong><p>${escapeHtml(tip.body)}</p>${renderInput(tip.input, state.prefs.showButtonNames)}</li>`).join("")}</ol>
    <h2>How to enter</h2>
    <ol class="stack">${enters.map((tip) => `<li class="card"><strong>${escapeHtml(tip.name)}</strong><p>${escapeHtml(tip.body)}</p>${renderInput(tip.input, state.prefs.showButtonNames)}</li>`).join("")}</ol>
    ${filters(params, ["q", "type", "v"])}
    <div class="wide-only view-toggle"><fieldset class="seg"><legend>View</legend><a class="btn ${view === "cards" ? "" : "secondary"}" href="${hashWith(state, { view: "" })}">Cards</a><a class="btn ${view === "table" ? "" : "secondary"}" href="${hashWith(state, { view: "table" })}">Table</a></fieldset></div>
    ${resultLine(shown, hidden)}
    <div class="cheat-layout" data-view="${view}">
      ${view === "table" ? "" : `<div class="card-list stack">${cardsHtml || `<p class="empty">No cheats match these filters. <a href="#/cheats">Clear filters</a></p>`}</div>`}
      ${view !== "table" ? "" : (tableRows ? `<div class="cheat-table-wrap"><table class="cheat-table"><caption>Cheats</caption><thead><tr><th scope="col">Input</th><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Unlock</th><th scope="col">Verification</th><th scope="col">Source</th></tr></thead><tbody>${tableRows}</tbody></table></div>` : `<p class="empty">No cheats are open to list yet.</p>`)}
    </div>
    ${notes.length ? `<details><summary>Where the outlets disagree</summary><ul>${notes.map((cheat) => `<li><a href="#/item/${escapeHtml(cheat.id)}">${escapeHtml(cheat.name)}</a>: ${escapeHtml(cheat.note)}</li>`).join("")}</ul></details>` : ""}`;
}

function hashWith(state, updates) {
  const params = new URLSearchParams(state.route.params);
  for (const [key, value] of Object.entries(updates)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const path = state.route.path.startsWith("/item/") ? "/cheats" : state.route.path;
  const q = params.toString();
  return `#${path}${q ? `?${q}` : ""}`;
}

function cheatTableRow(cheat) {
  return `<tr id="item-${escapeHtml(cheat.id)}"><td>${renderInput(cheat.input, false)}</td><td><h3 tabindex="-1">${escapeHtml(cheat.name)}</h3></td><td>${escapeHtml(cheat.type)}</td><td>${escapeHtml(cheat.unlock || "")}</td><td>${badge(cheat.verification_status)}</td><td>${sourceLine(cheat)}</td></tr>`;
}

function renderGuide(state, section, title, blurb) {
  const params = withDoc(state);
  const tips = state.data.tips.filter((tip) => tip.section === section);
  const { open, gates, hidden } = splitVisibility(tips, state, `/${section === "money" ? "money" : section}`);
  const path = section === "money" ? "/money" : section === "cars" ? "/cars" : "/police";
  const tableRows = open.filter((tip) => tip.kind === "table-row");
  const cards = open.filter((tip) => tip.kind !== "table-row");
  const extras = section === "police" ? [] : state.data.tips.filter((tip) => tip.section === "beginner" || tip.section === "after-story");
  return `<h1 id="page-title" tabindex="-1">${title}</h1>
    ${guideNav(path)}
    <p class="page-intro">${blurb}</p>
    ${chapterPrompt(state)}
    ${filters(params, ["q", "v", "scope"])}
    ${resultLine(cards.length + tableRows.length + gates.length, hidden)}
    <h2>${title} tips</h2>
    <div class="stack">${cards.map((tip) => card(tip, ctxFor(state, tip))).join("")}</div>
    ${tableRows.length ? heatTable(tableRows) : ""}
    ${gates.map((tip) => gateCard(tip, { groupLabel: tip.section })).join("")}
    ${promotedLeadCards(state, section)}
    ${extras.length ? `<details><summary>Before you start and after the story</summary><div class="stack">${extras.map((tip) => renderRecord(tip, state)).join("")}</div></details>` : ""}`;
}

function heatTable(rows) {
  const body = rows.map((tip) => `<tr><th scope="row">${escapeHtml(tip.name)}</th><td>${escapeHtml(tip.body)}</td><td>${sourceLine(tip)}</td></tr>`).join("");
  const cardsHtml = rows.map((tip) => card(tip, { done: new Set(), showNames: false })).join("");
  const table = `<table><caption>Heat icons and the fix</caption><thead><tr><th scope="col">Icon</th><th scope="col">Fix</th><th scope="col">Source</th></tr></thead><tbody>${body}</tbody></table>`;
  return `<h2>Heat icons and the fix</h2>${showWideTable() ? table : `<div class="stack">${cardsHtml}</div>`}`;
}

function leadStamp(iso) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[month - 1]} ${day}, ${year}`;
}

function leadBadge(status) {
  if (status === "confirmed") return `<p class="badge badge-verified">${icon("check")}<span>CONFIRMED</span></p>`;
  return `<p class="badge badge-rumor">${icon("help")}<span>UNCONFIRMED</span></p>`;
}

function sectionName(section) {
  const names = {
    money: "Money",
    cars: "Cars",
    police: "Police",
    beginner: "Home",
    "after-story": "Money",
    safety: "Cheats",
    "cheats-howto": "Cheats",
    "Collectibles and items": "Collectibles",
    "Rare cars": "Cars",
    "Houses and interiors": "Map",
    "NPC and events": "Map",
    Activities: "Map",
    Quests: "Checklist"
  };
  return names[section] || section;
}

function leadFeedCard(lead) {
  const sources = (lead.sources || []).map((_, index) => sourceLine(lead, index)).join("");
  const promoted = lead.promoted_section
    ? `<p><a class="btn secondary" href="#/item/${escapeHtml(lead.id)}">Also in ${escapeHtml(sectionName(lead.promoted_section))}</a></p>`
    : "";
  const confirmed = lead.status === "confirmed" && lead.confirmed_date ? `<p>Confirmed ${escapeHtml(leadStamp(lead.confirmed_date))}</p>` : "";
  const note = lead.status === "confirmed" ? "" : `<p>Not confirmed. Treat as a lead.</p>`;
  return `<article class="card lead-card" id="item-${escapeHtml(lead.id)}">
    <header class="card-head"><div>${leadBadge(lead.status)}<h3 tabindex="-1">${escapeHtml(lead.name)}</h3><p class="sub">Added ${escapeHtml(leadStamp(lead.added_date || lead.added))}</p>${confirmed}</div>
    <div class="card-tools"><button type="button" class="icon-btn" data-action="copy-link" data-id="${escapeHtml(lead.id)}" aria-label="Copy link to ${escapeHtml(lead.name)}">${icon("copy")}<span class="btn-label">Copy link</span></button><button type="button" class="btn quiet" data-action="share" data-id="${escapeHtml(lead.id)}">Share</button></div></header>
    ${lead.detail ? `<p>${escapeHtml(lead.detail)}</p>` : ""}
    ${sources}
    ${note}
    ${promoted}
  </article>`;
}

function promotedLeadCards(state, section) {
  const leads = state.data.leads.filter((lead) => lead.promoted_section === section);
  if (!leads.length) return "";
  return leads.map((lead) => `<article class="card" id="item-${escapeHtml(lead.id)}">${leadBadge(lead.status)}<h3 tabindex="-1">${escapeHtml(lead.name)}</h3>${(lead.sources || []).map((_, index) => sourceLine(lead, index)).join("")}<p><a href="#/leads">Also in Leads</a></p></article>`).join("");
}

function renderLeads(state) {
  const params = withDoc(state);
  const feed = params.get("feed") || "";
  const sorted = state.data.leads.slice().sort((a, b) => {
    const date = String(b.added_date || "").localeCompare(String(a.added_date || ""));
    if (date) return date;
    return String(a.name).localeCompare(String(b.name));
  });
  const confirmed = sorted.filter((lead) => lead.status === "confirmed").length;
  const rows = sorted.filter((lead) => !feed || lead.status === feed);
  const summary = `${sorted.length} leads, ${confirmed} confirmed, ${sorted.length - confirmed} unconfirmed`;
  return `<h1 id="page-title" tabindex="-1">Leads</h1>
    ${guideNav("/leads")}
    <p class="page-intro">A rolling feed, newest first. Tips from the web. Unconfirmed until a second source is opened.</p>
    <form class="filters" data-filters>
      <fieldset class="seg feed-status"><legend>Status</legend>${radio("feed", "", "All", feed)}${radio("feed", "confirmed", "Confirmed", feed)}${radio("feed", "unconfirmed", "Unconfirmed", feed)}</fieldset>
    </form>
    <p id="result-count">${summary}. Showing ${rows.length}.</p>
    <h2>Newest first</h2>
    <div class="stack">${rows.map((lead) => isGated(lead, state.doc, state.prefs, state.reveals) ? gateCard(lead, { groupLabel: "Lead" }) : leadFeedCard(lead)).join("") || `<p class="empty">No leads in this filter. <a href="#/leads">Show all leads</a></p>`}</div>`;
}

function renderGuides() {
  const links = [
    ["#/money", "Money", "Early cash, what to bank, and what pays later."],
    ["#/cars", "Cars", "Standout cars, luxury spots, and how to keep one."],
    ["#/police", "Police", "Lose the cops, heat icons, and staying quiet."],
    ["#/leads", "Leads", "Posts that are still unconfirmed."]
  ];
  return `<h1 id="page-title" tabindex="-1">Guides</h1><div class="tiles">${links.map(([href, label, text]) => `<a class="tile" href="${href}"><span class="tile-title">${label}</span><span class="tile-meta">${text}</span></a>`).join("")}</div>`;
}

function renderMap(state) {
  const params = withDoc(state);
  const inReach = state.data.items.filter((item) => (item.grid || item.region) && !isGated(item, state.doc, state.prefs, state.reveals));
  const regions = [...new Set(inReach.map((item) => item.region).filter(Boolean))].sort();
  const categories = [...new Set(inReach.map((item) => item.category).filter(Boolean))].sort();
  const view = params.get("view") === "map" ? "map" : "list";
  const open = inReach.filter((item) => passesQuery(item, params));
  const hidden = state.data.items.filter((item) => (item.grid || item.region) && isGated(item, state.doc, state.prefs, state.reveals) && passesQuery(item, params)).length;
  const groups = new Map();
  for (const item of open) {
    const key = item.region || "No region";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const regionField = `<div class="field"><label for="map-region">Region</label><select id="map-region" name="region"><option value="">All regions</option>${regions.map((region) => `<option value="${escapeHtml(region)}"${params.get("region") === region ? " selected" : ""}>${escapeHtml(region)}</option>`).join("")}</select></div>`;
  const categoryField = `<div class="field"><label for="map-category">Category</label><select id="map-category" name="category"><option value="">All categories</option>${categories.map((category) => `<option value="${escapeHtml(category)}"${params.get("category") === category ? " selected" : ""}>${escapeHtml(category)}</option>`).join("")}</select></div>`;
  const list = [...groups.entries()].map(([region, items]) => `<section><h2>${escapeHtml(region)}</h2><ul class="group-list">${items.map((item) => checklistRow(item, { ...ctxFor(state, item), gated: false })).join("")}</ul></section>`).join("");
  const drawer = filtersOpen() ? " open" : "";
  return `<h1 id="page-title" tabindex="-1">Maps and pins</h1>
    <p class="page-intro">List first. The grid is a schematic of sourced places, not a street map.</p>
    ${chapterPrompt(state)}
    <div class="row-actions view-switch"><a class="btn ${view === "list" ? "" : "secondary"}" href="${hashWith({ ...state, route: { ...state.route, path: "/map" } }, { view: "" })}">List</a><a class="btn ${view === "map" ? "" : "secondary"}" href="${hashWith({ ...state, route: { ...state.route, path: "/map" } }, { view: "map" })}">Map</a></div>
    <details class="filter-drawer"${drawer}><summary>Filters</summary><form class="filters" data-filters>${regionField}${categoryField}${filterFields(params, ["q", "v"])}</form></details>
    ${resultLine(open.length, hidden)}
    <div id="map-list">${list || `<p class="empty">No places match. <a href="#/map">Clear filters</a></p>`}</div>
    <div class="map-panel" ${view === "map" ? "" : "hidden"}>
      <a href="#map-list">Skip map</a>
      ${renderGrid(state, open)}
      <div id="map-detail">${renderCellDetail(state, open)}</div>
    </div>`;
}

function renderGrid(state, open) {
  const byCell = new Map();
  for (const item of open.filter((row) => row.grid)) {
    if (!byCell.has(item.grid)) byCell.set(item.grid, []);
    byCell.get(item.grid).push(item);
  }
  const cells = [...byCell.keys()].sort();
  const selected = state.route.params.get("cell") || cells[0] || "";
  const buttons = cells.map((cell) => {
    const items = byCell.get(cell);
    const done = items.filter((item) => doneSet(state).has(item.id)).length;
    const region = items.find((item) => item.region)?.region || cell;
    const allDone = done === items.length;
    const label = `${cell}, ${region}, ${items.length} ${items.length === 1 ? "place" : "places"}, ${done} done${allDone ? ", Done" : ""}`;
    return `<button type="button" class="pin" data-action="select-cell" data-cell="${escapeHtml(cell)}" tabindex="${cell === selected ? "0" : "-1"}" aria-label="${escapeHtml(label)}" style="grid-column:${cell.charCodeAt(0) - 64};grid-row:${Number(cell.slice(1))}"><span class="pin-count">${items.length}</span>${allDone ? `<span class="pin-word">Done</span>` : ""}</button>`;
  }).join("");
  return `<div id="map-grid" role="group" aria-label="Schematic Leonida map" class="map-grid">${buttons}</div>`;
}

function renderCellDetail(state, open) {
  const cell = state.route.params.get("cell");
  if (!cell) return `<p>Choose a marked cell. Arrow keys move between cells. Enter opens the list.</p>`;
  const items = open.filter((item) => item.grid === cell);
  if (!items.length) return `<p>Nothing in this cell is open for your chapter.</p>`;
  return `<h2>Cell ${escapeHtml(cell)}</h2><div class="stack">${items.map((item) => card(item, { ...ctxFor(state, item), withId: false })).join("")}</div>`;
}

function renderChecklist(state) {
  const params = withDoc(state);
  const overall = counts(state);
  const byCategory = new Map();
  for (const item of state.data.items) {
    if (chapterOf(item) == null) continue;
    if (!byCategory.has(item.category)) byCategory.set(item.category, []);
    byCategory.get(item.category).push(item);
  }
  let shown = 0;
  let hidden = 0;
  const groups = [...byCategory.entries()].map(([category, items]) => {
    const reachable = items.filter((item) => !isGated(item, state.doc, state.prefs, state.reveals));
    const hiddenHere = items.length - reachable.length;
    if (hiddenHere) hidden += hiddenHere;
    const open = reachable.filter((item) => passesQuery(item, withDoc(state)));
    if (!open.length && !reachable.length) return "";
    shown += open.length;
    const done = open.filter((item) => doneSet(state).has(item.id)).length;
    const rows = open.map((item) => checklistRow(item, { ...ctxFor(state, item), gated: false })).join("");
    if (!open.length) return "";
    return `<details class="group"><summary><h2>${escapeHtml(category)}, ${done} of ${open.length}</h2></summary><ul class="group-list">${rows}</ul></details>`;
  }).join("");
  const unsorted = state.data.items.filter((item) => chapterOf(item) == null && passesQuery(item, withDoc(state)));
  shown += unsorted.length;
  const chapter = chapterCounts(state);
  return `<h1 id="page-title" tabindex="-1">Checklist</h1>
    ${progressBar(overall.done, overall.total, `Overall: ${overall.done} of ${overall.total} done, ${percent(overall.done, overall.total)} percent`)}
    ${progressBar(chapter.done, chapter.total, `This chapter: ${chapter.done} of ${chapter.total}`)}
    <div class="row-actions">
      <button type="button" class="btn secondary" data-action="export">Export progress</button>
      <button type="button" class="btn secondary" data-action="import">Import progress</button>
      <button type="button" class="btn" data-action="mark-visible">Mark visible as done</button>
    </div>
    ${filters(params, ["q", "status", "v", "hide"])}
    ${resultLine(shown, hidden)}
    ${groups}
    ${unsorted.length ? `<details class="group"><summary><h2>Not yet sorted, ${unsorted.length}</h2></summary><ul class="group-list">${unsorted.map((item) => checklistRow(item, { ...ctxFor(state, item), gated: false })).join("")}</ul></details>` : ""}
    ${progressShare(state, false)}`;
}

function renderSources(state) {
  const params = withDoc(state);
  const today = chicagoToday();
  const catalog = [...state.data.items, ...state.data.cheats, ...state.data.tips, ...state.data.leads];
  const all = catalog.filter((record) => !isGated(record, state.doc, state.prefs, state.reveals));
  const byDomain = new Map();
  for (const record of catalog) {
    const gated = isGated(record, state.doc, state.prefs, state.reveals);
    for (const source of record.sources || []) {
      if (!source.source_url) continue;
      const domain = domainOf(source.source_url);
      if (!byDomain.has(domain)) byDomain.set(domain, { domain, name: source.source_name, rows: [], dates: [], hidden: false });
      const bucket = byDomain.get(domain);
      if (gated) { bucket.hidden = true; continue; }
      bucket.rows.push({ record, source });
      if (source.source_name.length > bucket.name.length) bucket.name = source.source_name;
      bucket.dates.push(source.checked_date);
    }
  }
  let rows = [...byDomain.values()].filter((bucket) => bucket.rows.length).map((bucket) => {
    const newest = bucket.dates.slice().sort().pop();
    const verified = bucket.rows.filter((row) => row.record.verification_status === "verified").length;
    const unverified = bucket.rows.length - verified;
    return { ...bucket, newest, verified, unverified, count: bucket.rows.length };
  });
  const q = fold(params.get("q") || "");
  if (q) rows = rows.filter((row) => fold(row.name).includes(q) || fold(row.domain).includes(q));
  const v = params.get("v") || "";
  if (v === "verified") rows = rows.filter((row) => row.verified > 0);
  if (v === "unverified") rows = rows.filter((row) => row.unverified > 0);
  const sort = params.get("sort") || "az";
  const sorters = {
    az: (a, b) => a.name.localeCompare(b.name),
    items: (a, b) => b.count - a.count,
    new: (a, b) => String(b.newest).localeCompare(String(a.newest)),
    old: (a, b) => String(a.newest).localeCompare(String(b.newest))
  };
  rows.sort(sorters[sort] || sorters.az);
  const openDomain = params.get("open") || "";
  const body = rows.map((row) => sourceRow(row, today, openDomain, state)).join("");
  const cardsHtml = rows.map((row) => sourceCard(row, today, openDomain, state)).join("");
  return `<h1 id="page-title" tabindex="-1">Sources</h1>
    <p class="page-intro">Every source used by an item, cheat, tip, or lead. ${all.length} records in total. Last refresh ${escapeHtml((state.data.meta || {}).last_refresh || "")}.</p>
    <p>${followLink()}</p>
    <form class="filters" data-filters>
      <div class="field"><label for="source-q">Filter by name or domain</label><input id="source-q" name="q" type="search" value="${escapeHtml(params.get("q") || "")}"></div>
      <fieldset class="seg"><legend>Verification</legend>${radio("v", "", "All", v)}${radio("v", "verified", "Verified", v)}${radio("v", "unverified", "Unverified", v)}</fieldset>
      <div class="field"><label for="source-sort">Sort</label><select id="source-sort" name="sort">
        <option value="az"${sort === "az" ? " selected" : ""}>A to Z</option>
        <option value="items"${sort === "items" ? " selected" : ""}>Most items</option>
        <option value="new"${sort === "new" ? " selected" : ""}>Newest checked</option>
        <option value="old"${sort === "old" ? " selected" : ""}>Oldest checked first</option>
      </select></div>
    </form>
    <p id="result-count">${rows.length} sources. ${all.length} records across items, cheats, tips, and leads.</p>
    ${showWideTable() ? `<table><caption>Sources</caption><thead><tr>
        <th scope="col" aria-sort="${sort === "az" ? "ascending" : "none"}"><a href="${hashWith(state, { sort: "az" })}">Source</a></th>
        <th scope="col">Domain</th>
        <th scope="col" aria-sort="${sort === "items" ? "descending" : "none"}"><a href="${hashWith(state, { sort: "items" })}">Items</a></th>
        <th scope="col">Mix</th>
        <th scope="col" aria-sort="${sort === "new" ? "descending" : sort === "old" ? "ascending" : "none"}"><a href="${hashWith(state, { sort: sort === "old" ? "new" : "old" })}">Last checked</a></th>
      </tr></thead><tbody>${body}</tbody></table>` : `<div class="stack">${cardsHtml}</div>`}`;
}

function sourceEntries(row, state) {
  const seen = new Set();
  const open = [];
  let hidden = false;
  for (const entry of row.rows) {
    if (seen.has(entry.record.id)) continue;
    seen.add(entry.record.id);
    if (isGated(entry.record, state.doc, state.prefs, state.reveals)) hidden = true;
    else open.push(entry);
  }
  return { open, hidden };
}

function sourceRow(row, today, openDomain, state) {
  const stale = daysBefore(row.newest, today) > 30;
  const open = openDomain === row.domain;
  const visible = sourceEntries(row, state);
  const list = open ? `<div class="source-items">${itemLinks(visible)}</div>` : "";
  const note = visible.hidden ? " Some entries are hidden until later chapters." : "";
  const verified = visible.open.filter((entry) => entry.record.verification_status === "verified").length;
  return `<tr><th scope="row">${escapeHtml(row.name)}</th><td><a href="https://${escapeHtml(row.domain)}/" target="_blank" rel="noopener noreferrer">${escapeHtml(row.domain)}</a></td><td><button type="button" class="btn secondary" data-action="expand-source" data-domain="${escapeHtml(row.domain)}" aria-expanded="${open ? "true" : "false"}">${visible.open.length}</button></td><td>${verified} verified, ${visible.open.length - verified} unverified</td><td>${escapeHtml(formatChecked(row.newest))} ${stale ? `<span class="stale">Stale: over 30 days</span>` : ""}${note}${list}</td></tr>`;
}

function sourceCard(row, today, openDomain, state) {
  const stale = daysBefore(row.newest, today) > 30;
  const open = openDomain === row.domain;
  const visible = sourceEntries(row, state);
  const note = visible.hidden ? "<p>Some entries are hidden until later chapters.</p>" : "";
  const verified = visible.open.filter((entry) => entry.record.verification_status === "verified").length;
  return `<article class="card"><h2>${escapeHtml(row.name)}</h2><p><a href="https://${escapeHtml(row.domain)}/" target="_blank" rel="noopener noreferrer">${escapeHtml(row.domain)}</a></p><p><button type="button" class="btn secondary" data-action="expand-source" data-domain="${escapeHtml(row.domain)}" aria-expanded="${open ? "true" : "false"}">${visible.open.length} items</button></p><p>${verified} verified, ${visible.open.length - verified} unverified</p><p>Last checked ${escapeHtml(formatChecked(row.newest))} ${stale ? `<span class="stale">Stale: over 30 days</span>` : ""}</p>${note}${open ? `<div class="source-items">${itemLinks(visible)}</div>` : ""}</article>`;
}

function itemLinks(visible) {
  const links = visible.open.map((entry) => `<li><a href="#/item/${escapeHtml(entry.record.id)}">${escapeHtml(entry.record.name)}</a></li>`);
  return `<ul>${links.join("")}</ul>`;
}

function renderSearch(state) {
  const q = state.route.params.get("q") || "";
  const folded = fold(q).trim();
  let hidden = 0;
  let matches = [];
  if (folded.length >= 2) {
    const tokens = folded.split(/\s+/);
    const all = [...state.data.cheats, ...state.data.tips, ...state.data.leads, ...state.data.items];
    for (const record of all) {
      const hay = recordText(record);
      if (!tokens.every((token) => hay.includes(token))) continue;
      if (isGated(record, state.doc, state.prefs, state.reveals)) hidden += 1;
      else matches.push(record);
    }
  }
  const groups = new Map();
  for (const record of matches) {
    const key = record.id.startsWith("cheat:") ? "Cheats" : record.id.startsWith("lead:") ? "Leads" : record.id.startsWith("tip:") ? `Tips: ${record.section}` : "Places and checklist";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  const body = [...groups.entries()].map(([name, rows]) => `<section class="search-group"><h2>${escapeHtml(name)} (${rows.length})</h2><div class="stack">${rows.map((row) => card(row, ctxFor(state, row))).join("")}</div></section>`).join("");
  return `<h1 id="page-title" tabindex="-1">Search</h1>
    <form class="filters" data-filters><div class="field"><label for="search-page-q">Search</label><input id="search-page-q" name="q" type="search" value="${escapeHtml(q)}"></div></form>
    <p id="result-count">${escapeHtml(folded.length < 2 ? "Type at least 2 characters." : `${matches.length} results for ${q}.`)}${hidden ? " Some entries are hidden until later chapters." : ""}</p>
    ${body || (folded.length >= 2 ? `<p class="empty">No open results. <a href="#/">Go home</a></p>` : "")}`;
}

function renderProgress(state) {
  const view = state.route.params.get("view") || "counts";
  const { done, total } = counts(state);
  if (view !== "details") {
    const chapter = state.route.params.get("chapter") || "";
    const linkDone = state.route.params.get("done") || String(done);
    const linkTotal = state.route.params.get("total") || String(total);
    return `<h1 id="page-title" tabindex="-1">Shared progress</h1><p>${escapeHtml(linkDone)} of ${escapeHtml(linkTotal)} done.${chapter ? ` Chapter ${escapeHtml(chapter)}.` : ""} This link does not list which items are checked.</p><p><a href="#/checklist">Open your checklist</a></p>`;
  }
  let payload = null;
  try {
    const raw = state.route.params.get("d") || "";
    const pad = raw.replace(/-/g, "+").replace(/_/g, "/");
    const json = new TextDecoder().decode(Uint8Array.from(atob(pad), (char) => char.charCodeAt(0)));
    payload = JSON.parse(json);
  } catch {
    payload = null;
  }
  if (!payload) return `<h1 id="page-title" tabindex="-1">Shared progress</h1><p class="error-text">This progress link could not be read.</p><p><a href="#/">Go home</a></p>`;
  const ids = Object.entries(payload.entries || {}).filter(([, value]) => value && value.done).map(([id]) => id);
  const visible = [];
  let hidden = 0;
  for (const id of ids) {
    const record = state.data.byId.get(id);
    if (!record || isGated(record, state.doc, state.prefs, state.reveals)) hidden += 1;
    else visible.push(record);
  }
  return `<h1 id="page-title" tabindex="-1">Shared progress</h1>
    <p>${ids.length} ${ids.length === 1 ? "check" : "checks"} in this link.${hidden ? " Some entries are hidden until later chapters." : ""}</p>
    <ul>${visible.map((record) => `<li><a href="#/item/${escapeHtml(record.id)}">${escapeHtml(record.name)}</a></li>`).join("")}</ul>
    <button type="button" class="btn" data-action="import-link">Combine with this device</button>`;
}

function renderAdopt() {
  const steps = [
    ["Make a GitHub account", "Go to github.com and sign up. Skip this if you already have one.", "assets/adopt/step-1-signup.png", "The GitHub sign up page with the email field highlighted", "This picture is still a placeholder. The public sign up page blocked the capture from this environment."],
    ["Fork the repo", "Open b9bam/bam-gta6-field-guide. Select Fork, then Create fork. A free account needs the repo to stay public for Pages.", "assets/adopt/step-2-fork.png", "Public repository page for bam-gta6-field-guide. The Fork button is at the top right, next to Star."],
    ["Turn on GitHub Pages", "In your fork, open Settings, then Pages. Under Build and deployment, set Source to Deploy from a branch. Choose branch main and folder root, then Save.", "assets/adopt/step-3-pages.png", "GitHub docs page, Publishing from a branch. GitHub's own picture points at the Settings tab.", "This picture is the public GitHub docs page. The signed-in Settings then Pages screen was not captured."],
    ["Open your site", "Wait 1 to 2 minutes. Your address is https://YOUR-NAME.github.io/REPO-NAME/. If it does not publish, make a small edit and commit it to main.", "assets/adopt/step-4-url-diagram.svg", "Diagram: your fork leads to GitHub Pages leads to your site address"],
    ["Make it yours", "Edit js/config.js (title, pagesUrl, storageKey, accounts), the head meta tags, the logo, favicon, and og-image, and the README.", "assets/adopt/step-5-config.png", "js/config.js open on GitHub. The highlighted block includes the title line."],
    ["Keep your progress separate", "A fork at your-name.github.io is a different site from the original, so progress is already separate. Two forks under the same username share one site address, so change storageKey in js/config.js to a unique value. Leave accounts off unless you add your own backend.", "assets/adopt/step-6-keys-diagram.svg", "Diagram: two sites, each with its own storage key"]
  ];
  const articles = steps.map((step, index) => `<article><h2>${index + 1}. ${step[0]}</h2><p>${step[1]}</p><figure class="figure-card"><img src="${step[2]}" alt="${escapeHtml(step[3])}" width="640" height="360"><figcaption>${step[1]}</figcaption>${step[4] ? `<p>${escapeHtml(step[4])}</p>` : ""}</figure></article>`).join("");
  return `<h1 id="page-title" tabindex="-1">Adopt this for yourself</h1>
    <p class="page-intro">Make your own copy of this guide on GitHub. About 10 minutes. No code is required to publish it.</p>
    <div class="adopt-steps">${articles}</div>
    <h2>7. Keep your copy current</h2>
    <p>Use Sync fork on GitHub when you want new tips. The weekly refresh runs on the original repo, so a fork gets new data only after Sync fork.</p>
    <h2>Rename checklist</h2>
    <ul class="group-list">
      ${["Site title and short name", "pagesUrl and canonical URL", "og:url, og:image, and twitter:image", "storageKey", "accounts stay off unless you add your own backend", "Logo, favicon, and og-image", "README title"].map((item) => `<li class="check-row"><label class="done-check"><input type="checkbox" data-action="adopt-check"> <span>${item}</span></label></li>`).join("")}
    </ul>
    <p>Leave the unofficial fan disclaimer in the footer. Code in this repo is MIT. Guide text and the data files are CC BY 4.0. See the README for the split.</p>`;
}

function renderMissing() {
  return `<h1 id="page-title" tabindex="-1">Page not found</h1><p>That link does not match a page or an item in this guide.</p><p><a href="#/">Home</a> · <a href="#/cheats">Cheats</a> · <a href="#/search">Search</a> · <a href="#/checklist">Checklist</a></p><form class="filters" action="#/search"><div class="field"><label for="missing-q">Search</label><input id="missing-q" name="q" type="search"></div><button class="btn" type="submit">Search</button></form>`;
}

export function renderPage(state) {
  const route = state.route;
  if (route.path === "/progress") return renderProgress(state);
  if (route.itemId) {
    const record = state.data.byId.get(route.itemId);
    if (!record) return renderMissing();
    const path = pageFor(record);
    return renderPath(path, state);
  }
  return renderPath(route.path, state);
}

function renderPath(path, state) {
  if (path === "/" || path === "") return renderHome(state);
  if (path === "/cheats") return renderCheats(state);
  if (path === "/guides") return renderGuides();
  if (path === "/money") return renderGuide(state, "money", "Money", "Cash you can reach in the current chapter, and what to bank before you lose it.");
  if (path === "/cars") return renderGuide(state, "cars", "Cars", "Standout cars and luxury spots, plus how to take one and keep it.");
  if (path === "/police") return renderGuide(state, "police", "Police", "How to lose the cops, what each heat icon means, and how to stay quiet.");
  if (path === "/leads") return renderLeads(state);
  if (path === "/map") return renderMap(state);
  if (path === "/checklist") return renderChecklist(state);
  if (path === "/sources") return renderSources(state);
  if (path === "/adopt") return renderAdopt();
  if (path === "/search") return renderSearch(state);
  return renderMissing();
}

export function pageTitle(path) {
  const titles = {
    "/": "Home",
    "/cheats": "Cheats",
    "/guides": "Guides",
    "/money": "Money",
    "/cars": "Cars",
    "/police": "Police",
    "/leads": "Leads",
    "/map": "Maps and pins",
    "/checklist": "Checklist",
    "/sources": "Sources",
    "/adopt": "Adopt this",
    "/search": "Search",
    "/progress": "Progress"
  };
  return titles[path] || "Not found";
}
