import { CONFIG } from "./config.js";
import { loadForRoute, pageFor } from "./data.js";
import { parseHash, buildHash } from "./router.js";
import {
  LocalStore, loadPrefs, savePrefs, loadReveals, saveReveals,
  readPremerge, writePremerge, normalize, setDone, setChapter, mergeProgress
} from "./store.js";
import { renderPage, pageTitle } from "./ui/pages.js";
import { activeChapter, chapterChosen, laterChapterCount, isGated, progressFigures, countsShareQuery } from "./gating.js";
import { icon } from "./ui/icons.js";

let lastAnnounce = "";

const state = {
  data: null,
  doc: null,
  revision: null,
  prefs: { showSpoilers: false, showButtonNames: false },
  reveals: new Set(),
  route: parseHash(location.hash),
  store: null
};

const scrolls = new Map();
let navIntent = "load";
let toastTimer = 0;
let searchTimer = 0;
let pending = null;

function announce(message, alert) {
  const status = document.getElementById("status-live");
  const alertEl = document.getElementById("alert-live");
  if (status) status.textContent = "";
  if (alertEl) alertEl.textContent = "";
  const el = alert ? alertEl : status;
  if (!el) return;
  window.setTimeout(() => { el.textContent = message; }, 30);
}

function showToast(message, extra) {
  const toast = document.getElementById("toast");
  const text = document.getElementById("toast-text");
  text.textContent = message;
  toast.querySelector("[data-extra]")?.remove();
  if (extra) toast.insertBefore(extra, document.getElementById("toast-close"));
  toast.hidden = false;
  announce(message);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 6000);
}

function reduceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

async function persist(doc) {
  try {
    const saved = await state.store.save(doc, state.revision);
    state.doc = doc;
    state.revision = saved.revision;
    return true;
  } catch (error) {
    if (error && error.name === "ConflictError") {
      try {
        const loaded = await state.store.load();
        const merged = mergeProgress(doc, loaded ? loaded.doc : doc).doc;
        state.revision = loaded ? loaded.revision : null;
        const saved = await state.store.save(merged, state.revision);
        state.doc = merged;
        state.revision = saved.revision;
        announce("Combined with changes from another device.");
        return true;
      } catch {
        announce("Progress was not saved.", true);
        return false;
      }
    }
    announce("Progress was not saved.", true);
    return false;
  }
}

function pageScroller() {
  const layout = document.querySelector(".layout");
  if (layout && window.matchMedia("(max-width: 899px)").matches) return layout;
  return document.scrollingElement || document.documentElement;
}

function viewPath() {
  const route = state.route;
  if (route.path === "/progress") return "/progress";
  if (route.itemId) {
    const record = state.data.byId.get(route.itemId);
    return record ? pageFor(record) : "/404";
  }
  return route.path || "/";
}

function renderNav() {
  const view = viewPath();
  const tabs = [["/", "Home", "home"], ["/cheats", "Cheats", "cheats"], ["/guides", "Guides", "list"], ["/map", "Map", "map"], ["/checklist", "Checklist", "list"]];
  const tabOn = (href) => {
    if (href === "/guides") return ["/guides", "/money", "/cars", "/police", "/leads"].includes(view);
    if (href === "/map") return view === "/map";
    return href === view;
  };
  document.getElementById("tab-nav").innerHTML = tabs.map(([href, label]) => {
    const current = tabOn(href) ? ' aria-current="page"' : "";
    return `<a href="#${href}"${current}>${icon(href === "/" ? "home" : href === "/cheats" ? "cheats" : href === "/map" ? "map" : "list")}<span>${label}</span></a>`;
  }).join("");
  const rail = [["/", "Home"], ["/cheats", "Cheats"], ["/money", "Money"], ["/cars", "Cars"], ["/police", "Police"], ["/leads", "Leads"], ["/map", "Maps and pins"], ["/checklist", "Checklist"]];
  const extra = [["/sources", "Sources"], ["/adopt", "Adopt this"]];
  const link = ([href, label]) => `<a href="#${href}"${view === href ? ' aria-current="page"' : ""}>${label}</a>`;
  const figures = progressFigures(state.data.items, state.doc, state.prefs, state.reveals);
  document.getElementById("primary-nav").innerHTML = `${rail.map(link).join("")}<div class="rail-gap">${extra.map(link).join("")}<p class="rail-progress">Progress ${figures.done} of ${figures.total}</p></div>`;
  const chip = document.getElementById("chapter-chip");
  const n = activeChapter(state.doc);
  const label = n === 6 && chapterChosen(state.doc) ? "Story complete" : `Chapter ${n}`;
  chip.innerHTML = `${label} <span aria-hidden="true">▾</span>`;
  const safety = state.data.tips.find((tip) => tip.section === "safety");
  document.getElementById("footer-safety").textContent = safety ? `${safety.name}. ${safety.body}` : "";
  document.querySelectorAll("[data-site-title]").forEach((node) => { node.textContent = CONFIG.title; });
  const skip = document.getElementById("skip-nav");
  if (skip) skip.href = window.matchMedia("(max-width: 899px)").matches ? "#tab-nav" : "#primary-nav";
  document.getElementById("names-pref").checked = !!state.prefs.showButtonNames;
  document.getElementById("spoiler-pref").checked = !!state.prefs.showSpoilers;
  const restore = document.getElementById("menu-restore");
  restore.hidden = !readPremerge(localStorage, CONFIG.premergeKey);
}

function render() {
  const main = document.getElementById("main");
  const activeId = document.activeElement && document.activeElement.id;
  main.innerHTML = state.data ? renderPage(state) : `<h1 id="page-title" tabindex="-1">Something went wrong</h1><p class="error-text">The guide data did not load.</p><p><a href="#/">Try again</a></p>`;
  if (state.data) renderNav();
  const path = viewPath();
  const title = pageTitle(state.route.itemId ? path : state.route.path);
  document.title = `${title} | ${CONFIG.title}`;
  const count = document.getElementById("result-count");
  if (count && navIntent === "query" && count.textContent !== lastAnnounce) {
    lastAnnounce = count.textContent;
    announce(count.textContent);
  }
  focusAfterRender(activeId);
}

function focusAfterRender(activeId) {
  const motion = reduceMotion() ? "auto" : "smooth";
  if (pending && pending.action) {
    const el = [...document.querySelectorAll("[data-action]")].find((node) => node.dataset.action === pending.action && (node.dataset.id === pending.id || node.dataset.group === pending.group));
    pending = null;
    if (el) {
      el.focus();
      return;
    }
  }
  if (state.route.itemId && navIntent !== "query") {
    const root = document.getElementById(`item-${state.route.itemId}`);
    const target = root && (root.querySelector("[data-action='reveal']") || root.querySelector("h3"));
    if (target) {
      target.focus();
      target.scrollIntoView({ block: "center", behavior: motion });
      navIntent = "restore";
      return;
    }
  }
  if (navIntent === "push") {
    const h1 = document.getElementById("page-title");
    if (h1) h1.focus();
    pageScroller().scrollTo({ top: 0, behavior: motion });
  } else if (navIntent === "restore") {
    const y = scrolls.get(location.hash) || 0;
    pageScroller().scrollTo({ top: y, behavior: "auto" });
  } else if (navIntent === "query" && activeId) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (el.setSelectionRange && typeof el.selectionStart === "number") {
        const end = el.value ? el.value.length : 0;
        el.setSelectionRange(end, end);
      }
    }
  }
  navIntent = "restore";
}

function go(path, params, intent) {
  navIntent = intent;
  const next = buildHash(path, params);
  if ((location.hash || "#/") === next) render();
  else location.hash = next;
}

async function chooseChapter(value) {
  const doc = setChapter(state.doc, value);
  const saved = await persist(doc);
  if (!saved) return;
  const later = laterChapterCount(value);
  const label = value === 6 ? "6" : String(value);
  announce(later ? `Chapter set to ${label}. ${later} later chapters hidden.` : `Chapter set to ${label}.`);
  render();
}

function fillChapterDialog() {
  const current = chapterChosen(state.doc) ? state.doc.chapter.value : 1;
  const labels = ["Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4", "Chapter 5", "Story complete"];
  document.getElementById("chapter-options").innerHTML = labels.map((label, index) => {
    const value = index + 1;
    const checked = value === current;
    return `<label class="choice${checked ? " is-selected" : ""}"><input type="radio" name="dialog-chapter" value="${value}"${checked ? " checked" : ""}><span>${label}</span></label>`;
  }).join("");
}

function ask(title, text, ok, alt) {
  const dialog = document.getElementById("confirm-dialog");
  document.getElementById("confirm-title").textContent = title;
  document.getElementById("confirm-text").textContent = text;
  document.getElementById("confirm-ok").textContent = ok || "Continue";
  const altBtn = document.getElementById("confirm-alt");
  if (altBtn) {
    altBtn.hidden = !alt;
    if (alt) altBtn.textContent = alt;
  }
  dialog.showModal();
  return new Promise((resolve) => {
    const done = (value) => {
      dialog.close();
      resolve(value);
    };
    document.getElementById("confirm-ok").onclick = () => done("ok");
    document.getElementById("confirm-cancel").onclick = () => done("cancel");
    if (altBtn) altBtn.onclick = () => done("alt");
    dialog.addEventListener("close", () => resolve("cancel"), { once: true });
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    return ok;
  }
}

function pageUrl() {
  const hash = location.hash || "#/";
  return `${CONFIG.pagesUrl.replace(/\/$/, "/")}`.replace(/\/$/, "/") + hash.replace(/^#/, "#");
}

function fullHashUrl(hash) {
  const base = CONFIG.pagesUrl.endsWith("/") ? CONFIG.pagesUrl : `${CONFIG.pagesUrl}/`;
  return `${base}${hash.startsWith("#") ? hash : `#${hash}`}`;
}

function progressUrl(mode) {
  const figures = progressFigures(state.data.items, state.doc, state.prefs, state.reveals);
  const chapter = chapterChosen(state.doc) ? state.doc.chapter.value : "";
  if (mode !== "details") {
    return fullHashUrl(`#/progress?${countsShareQuery(figures, chapter)}`);
  }
  const payload = { version: 2, entries: state.doc.entries, chapter: state.doc.chapter, updated: state.doc.updated };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  bytes.forEach((value) => { binary += String.fromCharCode(value); });
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return fullHashUrl(`#/progress?view=details&d=${encoded}`);
}

function sharePayload(record) {
  const gated = record && isGated(record, state.doc, state.prefs, state.reveals);
  const url = record ? fullHashUrl(`#/item/${record.id}`) : fullHashUrl(location.hash || "#/");
  const text = !record || gated ? CONFIG.title : record.name;
  return { title: CONFIG.title, text, url };
}

function openShareMenu(button, payload) {
  const menu = document.getElementById("share-menu");
  const canShare = typeof navigator.share === "function";
  const x = new URL("https://x.com/intent/post");
  x.searchParams.set("text", payload.text);
  x.searchParams.set("url", payload.url);
  menu.innerHTML = `${canShare ? `<button type="button" role="menuitem" data-share="native">Share</button>` : ""}<a role="menuitem" href="${x.toString()}" target="_blank" rel="noopener noreferrer">Post on X</a><button type="button" role="menuitem" data-share="copy">Copy link</button>`;
  const rect = button.getBoundingClientRect();
  menu.style.top = `${rect.bottom + 8}px`;
  menu.style.left = `${Math.max(8, rect.left)}px`;
  menu.hidden = false;
  menu.dataset.return = button.id || "";
  menu._payload = payload;
  menu._return = button;
  const first = menu.querySelector("[role='menuitem']");
  if (first) first.focus();
}

async function onCopy(button, url) {
  const ok = await copyText(url);
  if (!ok) {
    const dialog = document.getElementById("copy-fallback");
    const input = document.getElementById("copy-fallback-input");
    input.value = url;
    dialog.showModal();
    input.focus();
    input.select();
    announce("Copy this link");
    return;
  }
  const label = button.querySelector(".btn-label");
  const previous = button.getAttribute("aria-label") || button.textContent;
  if (label) label.textContent = "Copied";
  else button.textContent = "Copied";
  button.setAttribute("aria-label", "Copied");
  showToast("Link copied");
  window.setTimeout(() => {
    if (label) label.textContent = "Copy link";
    button.setAttribute("aria-label", previous);
    if (!label && button.dataset.action === "copy-page") button.textContent = "Copy page link";
    if (!label && button.dataset.action === "copy-progress") button.textContent = "Copy progress link";
  }, 2000);
}

function readFilters(form) {
  const params = new URLSearchParams(state.route.params);
  const path = state.route.path.startsWith("/item/") ? viewPath() : (state.route.path || "/");
  for (const el of form.querySelectorAll("input, select")) {
    if (!el.name || el.name === "progress-mode" || el.name === "home-chapter" || el.name === "dialog-chapter") continue;
    if (el.type === "radio" && !el.checked) continue;
    if (el.type === "checkbox") {
      if (el.checked) params.set(el.name, el.value || "1");
      else params.delete(el.name);
      continue;
    }
    if (el.value) params.set(el.name, el.value);
    else params.delete(el.name);
  }
  return { path, params };
}

async function importRaw(raw, mode) {
  const incoming = normalize(raw);
  if (mode === "replace") {
    const answer = await ask("Replace progress", "Replace the progress stored on this device? This keeps a backup for 30 days.", "Replace");
    if (answer !== "ok") return;
    writePremerge(localStorage, CONFIG.premergeKey, state.doc);
    const saved = await persist(incoming);
    if (saved) announce("Progress replaced.");
  } else {
    const merged = mergeProgress(state.doc, incoming).doc;
    const saved = await persist(merged);
    if (saved) announce("Progress merged.");
  }
  render();
}

function bind() {
  document.getElementById("chapter-chip").addEventListener("click", () => {
    fillChapterDialog();
    document.getElementById("chapter-dialog").showModal();
  });
  document.getElementById("chapter-done").addEventListener("click", () => document.getElementById("chapter-dialog").close());
  document.getElementById("chapter-dialog").addEventListener("close", () => document.getElementById("chapter-chip").focus());
  document.getElementById("chapter-dialog").addEventListener("change", (event) => {
    if (event.target.name === "dialog-chapter") chooseChapter(Number(event.target.value));
    if (event.target.id === "spoiler-pref") {
      state.prefs.showSpoilers = event.target.checked;
      savePrefs(localStorage, CONFIG.prefsKey, state.prefs);
      announce(state.prefs.showSpoilers ? "Later chapters are visible." : "Later chapters are hidden.");
      render();
    }
  });
  document.getElementById("menu-open").addEventListener("click", () => document.getElementById("menu-dialog").showModal());
  document.getElementById("menu-close").addEventListener("click", () => document.getElementById("menu-dialog").close());
  document.getElementById("menu-dialog").addEventListener("click", (event) => {
    if (event.target.closest("a")) document.getElementById("menu-dialog").close();
  });
  document.getElementById("names-pref").addEventListener("change", (event) => {
    state.prefs.showButtonNames = event.target.checked;
    savePrefs(localStorage, CONFIG.prefsKey, state.prefs);
    announce(state.prefs.showButtonNames ? "Button names are on." : "Button names are off.");
    render();
  });
  document.getElementById("menu-export").addEventListener("click", () => exportProgress());
  document.getElementById("menu-import").addEventListener("click", () => document.getElementById("import-file").click());
  document.getElementById("menu-share").addEventListener("click", () => {
    document.getElementById("menu-dialog").close();
    openShareMenu(document.getElementById("menu-open"), sharePayload(null));
  });
  document.getElementById("menu-restore").addEventListener("click", async () => {
    const saved = readPremerge(localStorage, CONFIG.premergeKey);
    if (!saved) return;
    const restored = await persist(normalize(saved.doc));
    if (restored) announce("Previous progress restored.");
    document.getElementById("menu-dialog").close();
    render();
  });
  document.getElementById("share-open").addEventListener("click", (event) => openShareMenu(event.currentTarget, sharePayload(null)));
  document.getElementById("search-open").addEventListener("click", () => {
    document.getElementById("search-dialog").showModal();
    document.getElementById("search-dialog-input").focus();
  });
  document.getElementById("search-close").addEventListener("click", () => document.getElementById("search-dialog").close());
  document.getElementById("search-dialog-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const q = document.getElementById("search-dialog-input").value.trim();
    document.getElementById("search-dialog").close();
    go("/search", new URLSearchParams(q ? { q } : {}), "push");
  });
  document.getElementById("site-search").addEventListener("submit", (event) => {
    event.preventDefault();
    const q = document.getElementById("search-input").value.trim();
    go("/search", new URLSearchParams(q ? { q } : {}), "push");
  });
  document.getElementById("search-input").addEventListener("input", (event) => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      const q = event.target.value.trim();
      if (q.length >= 2) go("/search", new URLSearchParams({ q }), "query");
    }, 400);
  });
  document.getElementById("toast-close").addEventListener("click", () => { document.getElementById("toast").hidden = true; });
  document.getElementById("copy-fallback-close").addEventListener("click", () => document.getElementById("copy-fallback").close());
  document.getElementById("import-file").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const answer = await ask("Import progress", "Merge is the default. Replace asks you to confirm because it overwrites this device.", "Merge", "Replace");
      if (answer === "cancel") return;
      await importRaw(raw, answer === "alt" ? "replace" : "merge");
    } catch {
      announce("That file could not be read.", true);
    }
  });
  document.getElementById("share-menu").addEventListener("click", async (event) => {
    const item = event.target.closest("[data-share]");
    if (!item) return;
    const payload = document.getElementById("share-menu")._payload;
    if (item.dataset.share === "native") {
      try { await navigator.share(payload); } catch { /* user dismissed */ }
    }
    if (item.dataset.share === "copy") await onCopy(item, payload.url);
    closeShare();
  });
  document.getElementById("share-menu").addEventListener("keydown", (event) => {
    const items = [...document.querySelectorAll("#share-menu [role='menuitem']")];
    const index = items.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); closeShare(); }
    if (event.key === "Tab") {
      const leaving = index === -1 || (!event.shiftKey && index >= items.length - 1) || (event.shiftKey && index <= 0);
      if (leaving) closeShare();
    }
    if (event.key === "ArrowDown") { event.preventDefault(); items[(index + 1) % items.length].focus(); }
    if (event.key === "ArrowUp") { event.preventDefault(); items[(index - 1 + items.length) % items.length].focus(); }
  });
  document.getElementById("main").addEventListener("click", onMainClick);
  document.getElementById("main").addEventListener("change", onMainChange);
  document.getElementById("main").addEventListener("input", (event) => {
    if (event.target.name !== "q") return;
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      const form = event.target.closest("form");
      if (!form) return;
      const { path, params } = readFilters(form);
      go(path, params, "query");
    }, 200);
  });
  document.getElementById("main").addEventListener("keydown", onMainKey);
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (!link) return;
    const next = parseHash(link.getAttribute("href"));
    const same = next.path === (state.route.path || "/") && next.itemId === state.route.itemId;
    navIntent = same ? "query" : "push";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !event.metaKey && !event.ctrlKey && !isTyping(event.target)) {
      event.preventDefault();
      if (window.matchMedia("(max-width: 899px)").matches) document.getElementById("search-open").click();
      else document.getElementById("search-input").focus();
    }
    if (event.key === "Escape" && !document.getElementById("share-menu").hidden) closeShare();
  });
  window.addEventListener("hashchange", async () => {
    state.route = parseHash(location.hash);
    try {
      state.data = await loadForRoute(CONFIG, state.route.path || "/", state.route.itemId, state.data);
    } catch {
      document.getElementById("main").innerHTML = `<h1 id="page-title" tabindex="-1">The guide did not load</h1><p class="error-text">Check your connection and reload.</p><p><a href="#/">Home</a></p>`;
      announce("The guide did not load.", true);
      return;
    }
    render();
  });
  const rememberScroll = () => {
    scrolls.set(location.hash || "#/", pageScroller().scrollTop || 0);
    document.querySelector(".site-header").classList.toggle("is-scrolled", (pageScroller().scrollTop || 0) > 4);
  };
  window.addEventListener("scroll", rememberScroll, { passive: true });
  document.querySelector(".layout").addEventListener("scroll", rememberScroll, { passive: true });
  window.addEventListener("storage", (event) => {
    if (event.key !== CONFIG.storageKey || !event.newValue) return;
    state.store.load().then((loaded) => {
      if (!loaded) return;
      state.doc = loaded.doc;
      state.revision = loaded.revision;
      render();
    }).catch(() => announce("Progress from the other tab could not be read.", true));
  });
  let wideTables = window.matchMedia("(min-width: 600px)").matches;
  window.addEventListener("resize", () => {
    const skip = document.getElementById("skip-nav");
    if (skip) skip.href = window.matchMedia("(max-width: 899px)").matches ? "#tab-nav" : "#primary-nav";
    const nextWide = window.matchMedia("(min-width: 600px)").matches;
    if (nextWide !== wideTables) {
      wideTables = nextWide;
      render();
    }
  });
  document.querySelectorAll("a.skip").forEach((link) => {
    link.addEventListener("click", (event) => {
      const id = (link.getAttribute("href") || "").replace(/^#/, "");
      if (!id) return;
      if (id === "search-input" && window.matchMedia("(max-width: 899px)").matches) {
        event.preventDefault();
        document.getElementById("search-open").click();
        return;
      }
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus();
    });
  });
}

function closeShare() {
  const menu = document.getElementById("share-menu");
  menu.hidden = true;
  if (menu._return) menu._return.focus();
}

function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function exportProgress() {
  const blob = new Blob([JSON.stringify(state.doc, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "bam-gta6-progress.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
  announce("Progress exported.");
}

function onMainChange(event) {
  if (event.target.name === "home-chapter") {
    chooseChapter(Number(event.target.value));
    return;
  }
  if (event.target.dataset.action === "toggle-done") {
    toggleDone(event.target);
    return;
  }
  if (event.target.name === "q") return;
  const form = event.target.closest("[data-filters]");
  if (!form) return;
  const { path, params } = readFilters(form);
  go(path, params, "query");
}

async function toggleDone(input) {
  const id = input.dataset.id;
  const record = state.data.byId.get(id);
  if (record && isGated(record, state.doc, state.prefs, state.reveals)) {
    input.checked = false;
    return;
  }
  const doc = setDone(state.doc, id, input.checked);
  const saved = await persist(doc);
  if (!saved) { render(); return; }
  announce(input.checked ? "Marked done. Progress saved." : "Marked not done. Progress saved.");
  const chapter = record && record.unlock_chapter;
  if (input.checked && chapter && chapter > activeChapter(state.doc)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = `Move my chapter to ${chapter}?`;
    button.addEventListener("click", () => chooseChapter(chapter));
    showToast(`Move my chapter to ${chapter}?`, button);
  }
  render();
}

async function onMainClick(event) {
  const chapterInput = event.target.closest("input[name='home-chapter']") || event.target.closest("label")?.querySelector("input[name='home-chapter']");
  if (chapterInput && !chapterChosen(state.doc) && Number(chapterInput.value) === activeChapter(state.doc)) {
    chooseChapter(Number(chapterInput.value));
  }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "reveal") {
    state.reveals.add(button.dataset.id);
    saveReveals(sessionStorage, CONFIG.revealsKey, state.reveals);
    pending = { action: "hide", id: button.dataset.id };
    render();
  }
  if (action === "hide") {
    state.reveals.delete(button.dataset.id);
    saveReveals(sessionStorage, CONFIG.revealsKey, state.reveals);
    pending = { action: "reveal", id: button.dataset.id };
    render();
  }
  if (action === "reveal-group") {
    const group = button.dataset.group;
    if (state.reveals.has(group)) state.reveals.delete(group);
    else state.reveals.add(group);
    saveReveals(sessionStorage, CONFIG.revealsKey, state.reveals);
    pending = { action: state.reveals.has(group) ? "reveal-group" : "reveal-group", group };
    render();
  }
  if (action === "copy-link") {
    const record = state.data.byId.get(button.dataset.id);
    const url = fullHashUrl(`#/item/${button.dataset.id}`);
    await onCopy(button, record && isGated(record, state.doc, state.prefs, state.reveals) ? fullHashUrl("#/") : url);
  }
  if (action === "share") {
    openShareMenu(button, sharePayload(state.data.byId.get(button.dataset.id)));
  }
  if (action === "share-page") openShareMenu(button, sharePayload(null));
  if (action === "copy-page") await onCopy(button, fullHashUrl(location.hash || "#/"));
  if (action === "copy-progress") {
    const picked = button.closest("section")?.querySelector("input[name='progress-mode']:checked");
    const mode = picked ? picked.value : "counts";
    await onCopy(button, progressUrl(mode));
  }
  if (action === "more-sources") {
    const list = button.nextElementSibling;
    const open = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", open ? "false" : "true");
    if (list) {
      list.hidden = open;
      if (!open) {
        const record = state.data.byId.get(button.dataset.id);
        const { sourceLine } = await import("./ui/cards.js");
        list.innerHTML = record.sources.slice(1).map((_, index) => sourceLine(record, index + 1)).join("");
      }
    }
  }
  if (action === "expand-source") {
    const params = new URLSearchParams(state.route.params);
    const domain = button.dataset.domain;
    if (params.get("open") === domain) params.delete("open");
    else params.set("open", domain);
    go("/sources", params, "query");
  }
  if (action === "select-cell") {
    const params = new URLSearchParams(state.route.params);
    params.set("view", "map");
    params.set("cell", button.dataset.cell);
    go("/map", params, "query");
  }
  if (action === "spoilers-on") {
    state.prefs.showSpoilers = true;
    savePrefs(localStorage, CONFIG.prefsKey, state.prefs);
    announce("Later chapters are visible.");
    render();
  }
  if (action === "export") exportProgress();
  if (action === "import") document.getElementById("import-file").click();
  if (action === "mark-visible") {
    const ids = [...document.querySelectorAll("[data-action='toggle-done']")].map((input) => input.dataset.id).filter((id) => {
      const record = state.data.byId.get(id);
      return record && !isGated(record, state.doc, state.prefs, state.reveals) && !(state.doc.doneIds || []).includes(id);
    });
    if (!ids.length) { announce("Nothing visible to mark."); return; }
    const answer = await ask("Mark visible as done", `Mark ${ids.length} visible items as done?`, "Mark done");
    if (answer !== "ok") return;
    const previous = state.doc;
    let doc = state.doc;
    ids.forEach((id) => { doc = setDone(doc, id, true); });
    const saved = await persist(doc);
    if (!saved) return;
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "btn";
    undo.textContent = "Undo";
    undo.addEventListener("click", async () => { await persist(previous); announce("Undo complete."); render(); });
    showToast(`Marked ${ids.length} items done.`, undo);
    render();
  }
  if (action === "import-link") {
    const raw = state.route.params.get("d") || "";
    try {
      const pad = raw.replace(/-/g, "+").replace(/_/g, "/");
      const json = new TextDecoder().decode(Uint8Array.from(atob(pad), (char) => char.charCodeAt(0)));
      await importRaw(JSON.parse(json), "merge");
    } catch {
      announce("That progress link could not be read.", true);
    }
  }
}

function onMainKey(event) {
  const grid = event.target.closest && event.target.closest("#map-grid");
  if (grid && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
    movePin(event.target, event.key);
  }
  if (event.key === "Escape" && state.route.params.get("cell") && event.target.closest("#map-grid, #map-detail")) {
    const cell = state.route.params.get("cell");
    const params = new URLSearchParams(state.route.params);
    params.delete("cell");
    pending = { action: "select-cell", id: "", group: "" };
    go("/map", params, "query");
    window.setTimeout(() => {
      const pin = document.querySelector(`[data-cell="${CSS.escape(cell)}"]`);
      if (pin) pin.focus();
    }, 0);
  }
}

function movePin(current, key) {
  const pins = [...document.querySelectorAll("#map-grid .pin")];
  const place = (pin) => ({ c: Number(pin.style.gridColumn), r: Number(pin.style.gridRow), pin });
  const here = place(current);
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  let best = null;
  let bestScore = Infinity;
  for (const pin of pins) {
    if (pin === current) continue;
    const spot = place(pin);
    const dc = spot.c - here.c;
    const dr = spot.r - here.r;
    const forward = step[0] ? dc * step[0] : dr * step[1];
    if (forward <= 0) continue;
    const side = Math.abs(step[0] ? dr : dc);
    const score = forward * 10 + side;
    if (score < bestScore) { bestScore = score; best = pin; }
  }
  if (!best) return;
  pins.forEach((pin) => pin.setAttribute("tabindex", pin === best ? "0" : "-1"));
  best.focus();
}

async function boot() {
  try {
  state.store = new LocalStore(localStorage, CONFIG.storageKey);
  state.prefs = loadPrefs(localStorage, CONFIG.prefsKey);
  state.reveals = loadReveals(sessionStorage, CONFIG.revealsKey);
  state.route = parseHash(location.hash);
  state.data = await loadForRoute(CONFIG, state.route.path || "/", state.route.itemId);
  const rawText = localStorage.getItem(CONFIG.storageKey);
  let raw = null;
  try { raw = rawText ? JSON.parse(rawText) : null; } catch { raw = null; }
  const loaded = await state.store.load();
  if (loaded) {
    state.doc = loaded.doc;
    state.revision = loaded.revision;
    const needsWrite = !raw || raw.version !== 2 || !raw.entries || !Array.isArray(raw.doneIds);
    if (needsWrite) {
      const saved = await state.store.save(state.doc, null);
      state.revision = saved.revision;
    }
  } else {
    state.doc = normalize(null);
    state.revision = null;
  }
  if (!document.getElementById("confirm-alt")) {
    const alt = document.createElement("button");
    alt.type = "button";
    alt.className = "btn secondary";
    alt.id = "confirm-alt";
    alt.hidden = true;
    document.querySelector("#confirm-dialog .row-actions").insertBefore(alt, document.getElementById("confirm-ok"));
  }
  bind();
  navIntent = "load";
  render();
  } catch (error) {
    const main = document.getElementById("main");
    if (main) main.innerHTML = `<h1 id="page-title" tabindex="-1">The guide did not load</h1><p class="error-text">Check your connection and reload.</p><p><a href="#/">Home</a></p>`;
    announce("The guide did not load.", true);
  }
}

boot();
