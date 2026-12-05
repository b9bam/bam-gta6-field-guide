(function () {
  "use strict";

  var CONFIG = window.SITE_CONFIG || {};
  var STORAGE_KEY = CONFIG.storageKey || "bam-gta6-field-guide-progress";
  var MAP_CATEGORIES = ["All", "Quests", "NPC and events", "Collectibles and items", "Rare cars", "Houses and interiors", "Activities"];
  var TRACK_CATEGORIES = MAP_CATEGORIES.concat(["Main story"]);
  var MAP_REGIONS = ["All", "Vice City", "Leonida Keys", "Leonard County", "Grassrivers", "Port Gellhorn", "Ambrosia", "Kelly County", "Vice-Dale County", "Mount Kalaga", "Statewide"];
  var TRACK_REGIONS = MAP_REGIONS.concat(["Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4", "Chapter 5"]);
  var CHEAT_TYPES = ["All", "Player", "Combat", "Vehicle", "Environment", "Screen filter"];
  var CAT_COLOR = {
    "Quests": "#FFC94A",
    "NPC and events": "#19D3C5",
    "Collectibles and items": "#FF3E9A",
    "Rare cars": "#FFC94A",
    "Houses and interiors": "#19D3C5",
    "Activities": "#FF8A3D"
  };

  var state = {
    items: [],
    cheats: [],
    leads: [],
    nextIds: [],
    regionLabels: [],
    done: new Set(),
    cheatType: "All",
    cheatCheck: "all",
    cheatSort: "game",
    cheatQuery: "",
    mapRegion: "All",
    mapCategory: "All",
    confirmedOnly: false,
    selectedId: "",
    trackRegion: "All",
    trackCategory: "All",
    hideDone: false,
    trackQuery: ""
  };

  function $(id) { return document.getElementById(id); }

  function applyTitle() {
    var title = CONFIG.title || "GTA 6 Field Guide";
    document.title = title;
    var heading = $("site-title");
    if (heading) heading.textContent = title;
    document.querySelectorAll("[data-site-title]").forEach(function (el) {
      el.textContent = title;
    });
    var checked = $("last-checked");
    if (checked) checked.textContent = CONFIG.lastChecked || "";
  }

  function setupLogo() {
    var img = $("brand-logo");
    var badge = $("brand-badge");
    if (!img || !badge) return;
    var path = CONFIG.logoPath || "assets/bam-logo.svg";
    img.addEventListener("error", function () {
      img.hidden = true;
      badge.hidden = false;
    });
    img.addEventListener("load", function () {
      img.hidden = false;
      img.alt = "BAM";
      badge.hidden = true;
    });
    img.src = path;
  }

  function loadDone() {
    var done = new Set();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return done;
      var data = JSON.parse(raw);
      var ids = Array.isArray(data) ? data : (data && data.doneIds) || [];
      ids.forEach(function (id) {
        if (typeof id === "string" && id) done.add(id);
      });
    } catch (err) {
      console.warn("Could not read saved progress.", err);
    }
    return done;
  }

  function saveDone() {
    var payload = {
      version: 1,
      site: "bam-gta6-field-guide",
      updated: new Date().toISOString(),
      doneIds: Array.from(state.done)
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function isDone(id) { return state.done.has(id); }

  function setDone(id, on) {
    if (on) state.done.add(id);
    else state.done.delete(id);
    saveDone();
    renderTracker();
    renderMap();
  }

  function fetchJson(path) {
    return fetch(path).then(function (res) {
      if (!res.ok) throw new Error("Could not load " + path + " (" + res.status + ")");
      return res.json();
    });
  }

  function fillSelect(el, values, current) {
    el.innerHTML = "";
    values.forEach(function (v) {
      var opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      if (v === current) opt.selected = true;
      el.appendChild(opt);
    });
  }

  function itemById(id) {
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i].id === id) return state.items[i];
    }
    return null;
  }

  function visibleCheats() {
    var q = state.cheatQuery.trim().toLowerCase();
    var list = state.cheats.filter(function (c) {
      if (state.cheatType !== "All" && c.type !== state.cheatType) return false;
      if (state.cheatCheck === "multi" && !(c.outlets > 1)) return false;
      if (state.cheatCheck === "single" && c.outlets !== 1) return false;
      if (q && c.name.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (state.cheatSort === "az") {
      list = list.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    } else if (state.cheatSort === "checked") {
      list = list.slice().sort(function (a, b) { return b.outlets - a.outlets; });
    }
    return list;
  }

  function mapItems() {
    return state.items.filter(function (item) {
      if (item.category === "Main story") return false;
      if (state.mapRegion !== "All" && item.region !== state.mapRegion) return false;
      if (state.mapCategory !== "All" && item.category !== state.mapCategory) return false;
      if (state.confirmedOnly && item.confidence !== "confirmed") return false;
      return true;
    });
  }

  function trackItems() {
    var q = state.trackQuery.trim().toLowerCase();
    return state.items.filter(function (item) {
      if (state.trackRegion !== "All" && item.region !== state.trackRegion) return false;
      if (state.trackCategory !== "All" && item.category !== state.trackCategory) return false;
      if (state.hideDone && isDone(item.id)) return false;
      if (q && item.name.toLowerCase().indexOf(q) === -1 && item.id.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  function checkLabel(n) {
    if (n === 3) return "3 outlets";
    if (n === 2) return "2 outlets";
    return "Single source";
  }

  function renderCheatFilters() {
    var typeBar = $("cheat-types");
    typeBar.innerHTML = "";
    CHEAT_TYPES.forEach(function (t) {
      var count = t === "All" ? state.cheats.length : state.cheats.filter(function (c) { return c.type === t; }).length;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.cheatType === t));
      btn.textContent = t + " (" + count + ")";
      btn.addEventListener("click", function () {
        state.cheatType = t;
        renderCheats();
        renderCheatFilters();
      });
      typeBar.appendChild(btn);
    });

    var multi = state.cheats.filter(function (c) { return c.outlets > 1; }).length;
    var single = state.cheats.length - multi;
    var checkBar = $("cheat-checks");
    checkBar.innerHTML = "";
    [
      ["all", "All codes", state.cheats.length],
      ["multi", "2 or 3 outlets", multi],
      ["single", "Single source", single]
    ].forEach(function (row) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.cheatCheck === row[0]));
      btn.textContent = row[1] + " (" + row[2] + ")";
      btn.addEventListener("click", function () {
        state.cheatCheck = row[0];
        renderCheats();
        renderCheatFilters();
      });
      checkBar.appendChild(btn);
    });
  }

  function renderCheats() {
    var rows = visibleCheats();
    var tb = $("cheats-body");
    tb.innerHTML = "";
    rows.forEach(function (c) {
      var tr = document.createElement("tr");
      var checkCell = c.outlets === 1
        ? '<span class="tag-warn">Single source</span>'
        : checkLabel(c.outlets);
      tr.innerHTML =
        "<td>" + escapeHtml(c.name) + "</td>" +
        "<td>" + escapeHtml(c.type) + "</td>" +
        '<td class="mono">' + escapeHtml(c.dpad) + "</td>" +
        "<td>" + escapeHtml(c.unlock) + "</td>" +
        "<td>" + checkCell + "</td>";
      tb.appendChild(tr);
    });
    $("cheats-count").textContent = rows.length + " of " + state.cheats.length + " shown.";
  }

  function gridPoint(grid) {
    var col = parseInt(grid.slice(1), 10);
    var row = grid.charCodeAt(0) - 65;
    return { x: 40 + ((col - 0.5) / 9) * 620, y: 36 + ((row + 0.5) / 13) * 800 };
  }

  function renderMap() {
    var items = mapItems();
    var svg = $("leonida-map-svg");
    var labels = state.regionLabels || [];
    var land = "M 290 70 L 390 80 L 460 150 L 510 260 L 560 390 L 620 470 L 640 560 L 600 640 L 520 700 L 470 760 L 420 820 L 330 850 L 260 820 L 210 740 L 160 640 L 130 520 L 140 400 L 170 300 L 200 200 L 240 120 Z";
    var keys = "M 330 850 L 300 880 L 240 890 L 190 870 L 170 840";

    var groups = {};
    items.forEach(function (item) {
      if (!item.grid) return;
      if (!groups[item.grid]) groups[item.grid] = [];
      groups[item.grid].push(item);
    });
    var pins = [];
    Object.keys(groups).forEach(function (key) {
      var list = groups[key];
      var base = gridPoint(key);
      list.forEach(function (item, i) {
        if (list.length === 1) pins.push({ item: item, x: base.x, y: base.y });
        else {
          var angle = (i / list.length) * Math.PI * 2;
          pins.push({ item: item, x: base.x + Math.cos(angle) * 9, y: base.y + Math.sin(angle) * 9 });
        }
      });
    });

    var html = "";
    html += '<rect x="0" y="0" width="700" height="920" fill="#140a2a"></rect>';
    html += '<path d="' + land + '" fill="#2B1450" stroke="#19D3C5" stroke-width="1.6"></path>';
    html += '<path d="' + keys + '" fill="none" stroke="#19D3C5" stroke-width="1.6"></path>';
    labels.forEach(function (label) {
      var p = gridPoint(label.grid);
      html += '<text x="' + p.x + '" y="' + (p.y - 16) + '" text-anchor="middle" fill="#F3E9FF" font-size="11" font-family="Segoe UI, system-ui, sans-serif">' + escapeHtml(label.name) + "</text>";
    });
    pins.forEach(function (pin) {
      var fill = CAT_COLOR[pin.item.category] || "#FFC94A";
      var selected = pin.item.id === state.selectedId;
      var r = selected ? 8 : (isDone(pin.item.id) ? 6 : 5);
      html += '<g role="button" tabindex="0" data-id="' + escapeAttr(pin.item.id) + '" aria-label="' + escapeAttr(pin.item.name) + '">';
      html += '<circle cx="' + pin.x + '" cy="' + pin.y + '" r="' + r + '" fill="' + fill + '" stroke="' + (selected ? "#FFFFFF" : "#1A1033") + '" stroke-width="' + (selected ? 2.5 : 1) + '"></circle>';
      html += "</g>";
    });
    html += '<text x="40" y="900" fill="#F3E9FF" font-size="12" font-family="Segoe UI, system-ui, sans-serif">Official map grid, A to M down, 1 to 9 across. Pins are town squares, not street points.</text>';
    svg.innerHTML = html;
    svg.setAttribute("viewBox", "0 0 700 920");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Stylized Leonida region grid with location pins");

    svg.querySelectorAll("g[data-id]").forEach(function (g) {
      function pick() {
        state.selectedId = g.getAttribute("data-id");
        renderMap();
      }
      g.addEventListener("click", pick);
      g.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          pick();
        }
      });
    });

    renderSelected(items);
    renderMapList(items);
  }

  function renderSelected(items) {
    var box = $("map-selected");
    var selected = itemById(state.selectedId);
    if (!selected || items.indexOf(selected) === -1 && !items.some(function (i) { return i.id === state.selectedId; })) {
      // If the selected pin is filtered out, still show it if it exists, otherwise prompt.
      if (!selected) {
        box.innerHTML = "<p>Tap a pin to see directions and the source. The list under the map has the same spots.</p>";
        return;
      }
    }
    if (!selected) {
      box.innerHTML = "<p>Tap a pin to see directions and the source. The list under the map has the same spots.</p>";
      return;
    }
    var status = selected.confidence === "confirmed" ? "Confirmed by two or more sources" : "Single source";
    var recorded = isDone(selected.id) ? "Done" : "Not yet recorded as done";
    box.innerHTML =
      "<dl class='props'>" +
      "<dt>Name</dt><dd>" + escapeHtml(selected.name) + "</dd>" +
      "<dt>Region</dt><dd>" + escapeHtml(selected.region) + "</dd>" +
      "<dt>Category</dt><dd>" + escapeHtml(selected.category) + "</dd>" +
      "<dt>How to find it</dt><dd>" + escapeHtml(selected.how) + "</dd>" +
      "<dt>Unlock</dt><dd>" + escapeHtml(selected.unlock) + "</dd>" +
      "<dt>Source</dt><dd>" + escapeHtml(selected.source) + ' <a href="' + escapeAttr(selected.href) + '" target="_blank" rel="noopener noreferrer">Open source</a></dd>' +
      "<dt>Status</dt><dd>" + escapeHtml(status) + "</dd>" +
      "<dt>Recorded</dt><dd>" + escapeHtml(recorded) + "</dd>" +
      "</dl>";
  }

  function renderMapList(items) {
    var list = $("map-list");
    if (!items.length) {
      list.innerHTML = "<p class='muted'>No spots match these filters. Mount Kalaga has no sourced pins yet.</p>";
      return;
    }
    list.innerHTML = items.map(function (item) {
      var lead = item.confidence === "confirmed" ? "Confirmed" : "Single";
      var status = isDone(item.id) ? "Done" : item.category;
      return '<article class="card" data-map-id="' + escapeAttr(item.id) + '">' +
        '<div class="lead">' + escapeHtml(lead) + "</div>" +
        "<h3>" + escapeHtml(item.name) + "</h3>" +
        "<p>" + escapeHtml(item.how) + "</p>" +
        '<p class="meta">' + escapeHtml(item.region + " · " + item.unlock) + " · " + escapeHtml(status) + "</p>" +
        "</article>";
    }).join("");
    list.querySelectorAll("[data-map-id]").forEach(function (card) {
      card.style.cursor = "pointer";
      card.addEventListener("click", function () {
        state.selectedId = card.getAttribute("data-map-id");
        renderMap();
        $("leonida-map-svg").scrollIntoView({ block: "nearest" });
      });
    });
  }

  function categoryStats() {
    var cats = TRACK_CATEGORIES.filter(function (c) { return c !== "All"; });
    return cats.map(function (c) {
      var list = state.items.filter(function (item) { return item.category === c; });
      var done = list.filter(function (item) { return isDone(item.id); }).length;
      return { label: c, done: done, total: list.length };
    });
  }

  function renderTracker() {
    var total = state.items.length;
    var doneCount = state.items.filter(function (item) { return isDone(item.id); }).length;
    var percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);
    $("metric-done").textContent = String(doneCount);
    $("metric-total").textContent = String(total);
    $("metric-percent").textContent = percent + "%";
    $("metric-left").textContent = String(total - doneCount);

    var body = $("cat-stats-body");
    body.innerHTML = "";
    categoryStats().forEach(function (row) {
      var pct = row.total === 0 ? "0%" : Math.round((row.done / row.total) * 100) + "%";
      var tr = document.createElement("tr");
      tr.innerHTML = "<td>" + escapeHtml(row.label) + "</td><td>" + row.done + "</td><td>" + row.total + "</td><td>" + pct + "</td>";
      body.appendChild(tr);
    });

    renderNext();
    var visible = trackItems();
    var wrap = $("tracker-groups");
    wrap.innerHTML = "";
    TRACK_CATEGORIES.filter(function (c) { return c !== "All"; }).forEach(function (c) {
      var group = visible.filter(function (item) { return item.category === c; });
      if (!group.length) return;
      var section = document.createElement("section");
      var h = document.createElement("h3");
      h.textContent = c;
      section.appendChild(h);
      section.appendChild(checklist(group, true, "track"));
      wrap.appendChild(section);
    });
  }

  function renderNext() {
    var box = $("next-box");
    var remaining = state.nextIds
      .map(function (id) { return itemById(id); })
      .filter(function (item) { return item && !isDone(item.id); });
    if (!remaining.length) {
      box.hidden = true;
      box.querySelector("#next-list").innerHTML = "";
      return;
    }
    box.hidden = false;
    var host = $("next-list");
    host.innerHTML = "";
    host.appendChild(checklist(remaining, false, "next"));
  }

  function checklist(items, showId, prefix) {
    prefix = prefix || "chk";
    var ul = document.createElement("ul");
    ul.className = "check-list";
    items.forEach(function (item) {
      var li = document.createElement("li");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.id = prefix + "-" + item.id;
      input.checked = isDone(item.id);
      input.addEventListener("change", function () {
        setDone(item.id, input.checked);
      });
      var label = document.createElement("label");
      label.setAttribute("for", prefix + "-" + item.id);
      var name = document.createElement("span");
      name.className = "item-name";
      name.textContent = item.name;
      var meta = document.createElement("span");
      meta.className = "item-meta";
      var bits = [item.region, item.confidence === "confirmed" ? "Confirmed" : "Single source"];
      if (showId) bits.push(item.id);
      meta.textContent = bits.join(" · ");
      label.appendChild(name);
      label.appendChild(meta);
      li.appendChild(input);
      li.appendChild(label);
      ul.appendChild(li);
    });
    return ul;
  }

  function renderLeads() {
    var host = $("x-leads");
    host.innerHTML = state.leads.map(function (lead) {
      return '<article class="card">' +
        '<div class="lead">' + escapeHtml(lead.date) + "</div>" +
        "<h3>" + escapeHtml(lead.title) + "</h3>" +
        "<p>" + escapeHtml(lead.detail) + "</p>" +
        '<p class="meta">' + escapeHtml(lead.status) + "</p>" +
        "</article>";
    }).join("");
    var links = $("x-lead-links");
    links.innerHTML = state.leads.map(function (lead) {
      return "<li><a href='" + escapeAttr(lead.href) + "' target='_blank' rel='noopener noreferrer'>" + escapeHtml(lead.title) + "</a></li>";
    }).join("");
  }

  function exportProgress() {
    var payload = {
      version: 1,
      site: "bam-gta6-field-guide",
      title: CONFIG.title,
      updated: new Date().toISOString(),
      doneIds: Array.from(state.done)
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "bam-gta6-field-guide-progress.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flash("Progress file downloaded.");
  }

  function importProgress(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        var ids = Array.isArray(data) ? data : (data && data.doneIds);
        if (!Array.isArray(ids)) throw new Error("No doneIds list in this file.");
        var clean = ids.filter(function (id) { return typeof id === "string" && id; });
        var ok = window.confirm("Replace progress on this device with the " + clean.length + " checked items in this file?");
        if (!ok) return;
        state.done = new Set(clean);
        saveDone();
        renderTracker();
        renderMap();
        flash("Imported " + clean.length + " checked items.");
      } catch (err) {
        flash("Could not import that file. Use a progress JSON exported from this guide.", true);
        console.warn(err);
      }
    };
    reader.readAsText(file);
  }

  function flash(msg, isError) {
    var el = $("progress-status");
    el.textContent = msg;
    el.style.color = isError ? "#FF8A3D" : "#19D3C5";
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(value) { return escapeHtml(value); }

  function bindControls() {
    $("cheat-search").addEventListener("input", function (ev) {
      state.cheatQuery = ev.target.value;
      renderCheats();
    });
    $("cheat-sort").addEventListener("change", function (ev) {
      state.cheatSort = ev.target.value;
      renderCheats();
    });
    $("map-region").addEventListener("change", function (ev) {
      state.mapRegion = ev.target.value;
      renderMap();
    });
    $("map-category").addEventListener("change", function (ev) {
      state.mapCategory = ev.target.value;
      renderMap();
    });
    $("map-confirmed").addEventListener("change", function (ev) {
      state.confirmedOnly = ev.target.checked;
      renderMap();
    });
    $("track-region").addEventListener("change", function (ev) {
      state.trackRegion = ev.target.value;
      renderTracker();
    });
    $("track-category").addEventListener("change", function (ev) {
      state.trackCategory = ev.target.value;
      renderTracker();
    });
    $("track-hide-done").addEventListener("change", function (ev) {
      state.hideDone = ev.target.checked;
      renderTracker();
    });
    $("track-search").addEventListener("input", function (ev) {
      state.trackQuery = ev.target.value;
      renderTracker();
    });
    $("export-progress").addEventListener("click", exportProgress);
    $("import-progress").addEventListener("click", function () {
      $("import-file").click();
    });
    $("import-file").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (file) importProgress(file);
      ev.target.value = "";
    });
  }

  function boot() {
    applyTitle();
    setupLogo();
    state.done = loadDone();
    var paths = CONFIG.data || {};
    Promise.all([
      fetchJson(paths.items || "data/items.json"),
      fetchJson(paths.cheats || "data/cheats.json"),
      fetchJson(paths.leads || "data/x-leads.json")
    ]).then(function (pack) {
      var itemsDoc = pack[0];
      var cheatsDoc = pack[1];
      var leadsDoc = pack[2];
      state.items = itemsDoc.items || [];
      state.nextIds = itemsDoc.nextIds || [];
      state.regionLabels = itemsDoc.regionLabels || [];
      state.cheats = cheatsDoc.cheats || [];
      state.leads = leadsDoc.leads || [];

      fillSelect($("map-region"), MAP_REGIONS, "All");
      fillSelect($("map-category"), MAP_CATEGORIES, "All");
      fillSelect($("track-region"), TRACK_REGIONS, "All");
      fillSelect($("track-category"), TRACK_CATEGORIES, "All");

      bindControls();
      renderCheatFilters();
      renderCheats();
      renderMap();
      renderTracker();
      renderLeads();
      $("app-loading").hidden = true;
      $("app-ready").hidden = false;
    }).catch(function (err) {
      $("app-loading").hidden = true;
      var box = $("app-error");
      box.hidden = false;
      box.textContent = "The guide data could not be loaded. Serve this folder over http (for example: python3 -m http.server) rather than opening the file directly. " + err.message;
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
