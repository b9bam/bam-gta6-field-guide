import { escapeHtml, domainOf, formatChecked, formatCheckedLong } from "../format.js";
import { chapterLabel, chapterOf } from "../gating.js";
import { renderInput } from "../glyphs.js";
import { icon } from "./icons.js";

const BADGES = {
  verified: { text: "VERIFIED", cls: "badge-verified", icon: "check" },
  single_source: { text: "UNVERIFIED: SINGLE SOURCE", cls: "badge-single", icon: "1" },
  rumor: { text: "UNVERIFIED: RUMOR", cls: "badge-rumor", icon: "help" },
  source_missing: { text: "UNVERIFIED: NO SOURCE", cls: "badge-missing", icon: "empty" }
};

export function badge(status) {
  const info = BADGES[status] || BADGES.source_missing;
  const mark = info.icon === "1"
    ? `<span class="badge-num" aria-hidden="true">1</span>`
    : icon(info.icon);
  return `<p class="badge ${info.cls}">${mark}<span>${info.text}</span></p>`;
}

export function sourceLine(record, index = 0) {
  const sources = record.sources || [];
  const source = sources[index];
  if (!source || !source.source_url || record.verification_status === "source_missing") {
    return `<p class="source-line source-missing-line">No source recorded</p>`;
  }
  const domain = domainOf(source.source_url);
  const short = formatChecked(source.checked_date);
  const long = formatCheckedLong(source.checked_date);
  const label = `Source: ${source.source_name}`;
  const hidden = `, ${domain}, checked ${long}, opens in new tab`;
  return `<p class="source-line"><a class="source-link" href="${escapeHtml(source.source_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}<span class="visually-hidden">${escapeHtml(hidden)}</span>${icon("external")}</a><span class="source-meta">${escapeHtml(domain)} · Checked ${escapeHtml(short)}</span></p>`;
}

export function moreSources(record) {
  const extra = (record.sources || []).slice(1).filter((source) => source.source_url);
  if (!extra.length) return "";
  const name = escapeHtml(record.name);
  return `<button type="button" class="btn quiet more-sources" data-action="more-sources" data-id="${escapeHtml(record.id)}" aria-expanded="false" aria-label="Show ${extra.length} more sources for ${name}">+${extra.length} more</button><div class="more-list" hidden></div>`;
}

export function progressBar(done, total, label, options = {}) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const valueText = `${done} of ${total} done, ${pct} percent`;
  const visible = options.hideLabel ? "" : `<p class="progress-label">${escapeHtml(label)}</p>`;
  return `<div class="progress-block">${visible}<div class="track" role="progressbar" aria-label="${escapeHtml(label)}" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="${total}" aria-valuetext="${escapeHtml(valueText)}"><span class="fill" style="width:${pct}%"></span></div></div>`;
}

export function gateCard(record, options = {}) {
  const chapter = chapterOf(record);
  const kind = options.groupLabel || record.category || record.type || record.section || "Item";
  const count = options.count ? `${options.count} in this group. ` : "";
  const label = chapterLabel(chapter);
  const action = options.groupKey
    ? `data-action="reveal-group" data-group="${escapeHtml(options.groupKey)}"`
    : `data-action="reveal" data-id="${escapeHtml(record.id)}"`;
  const buttonText = options.buttonText || (options.groupKey ? `Reveal` : "Reveal");
  const described = options.groupKey
    ? `${escapeHtml(kind)}. Locked until ${escapeHtml(label)}. ${escapeHtml(count)}Spoiler gated.`
    : `${escapeHtml(kind)}. ${escapeHtml(label)}. Spoiler gated.`;
  const idAttr = options.groupKey ? "" : ` id="item-${escapeHtml(record.id)}"`;
  return `<article class="card gate-card"${idAttr}><p class="gate-kicker">${described}</p><button type="button" class="btn" ${action} aria-expanded="false">${escapeHtml(buttonText)}</button></article>`;
}

export function doneControl(record, checked, disabled, prefix) {
  const id = `${prefix || "done"}-${record.id.replace(/[^a-z0-9]+/gi, "-")}`;
  const name = disabled ? "Reveal this item before marking it done" : `Mark ${record.name} done`;
  return `<label class="done-check"><input type="checkbox" id="${id}" data-action="toggle-done" data-id="${escapeHtml(record.id)}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""} aria-label="${escapeHtml(name)}"><span class="box" aria-hidden="true">${checked ? icon("check") : ""}</span>${checked ? `<span class="done-word">Done</span>` : ""}</label>`;
}

export function card(record, ctx) {
  const checked = !!(ctx.done && ctx.done.has(record.id));
  const chapter = chapterLabel(chapterOf(record));
  const sub = [record.type, record.category, record.section, record.region, chapter].filter(Boolean);
  const uniqueSub = [...new Set(sub)];
  const body = record.body || record.how || record.detail || "";
  const details = record.details || record.unlock || "";
  const note = record.note ? `<p class="note">${escapeHtml(record.note)}</p>` : "";
  const tested = Object.prototype.hasOwnProperty.call(record, "xbox_input_tested") && record.xbox_input_tested !== true
    ? `<p class="tested">Input not typed on an Xbox yet</p>` : "";
  const rumorLine = record.verification_status === "rumor" ? `<p class="rumor-line">Not confirmed. Treat as a lead.</p>` : "";
  const missingLine = record.verification_status === "source_missing" ? `<p class="rumor-line">Not a fact until it has a source.</p>` : "";
  const shareName = escapeHtml(record.name);
  const idAttr = ctx.withId === false ? "" : ` id="item-${escapeHtml(record.id)}"`;
  return `<article class="card ${checked ? "is-done" : ""}"${idAttr}>
    <header class="card-head">
      <div>
        <h3 tabindex="-1">${escapeHtml(record.name)}</h3>
        <p class="sub">${uniqueSub.map(escapeHtml).join(" · ")}</p>
      </div>
      <div class="card-tools">
        <button type="button" class="icon-btn" data-action="copy-link" data-id="${escapeHtml(record.id)}" aria-label="Copy link to ${shareName}">${icon("copy")}<span class="btn-label">Copy link</span></button>
        ${record.id.startsWith("tip:") ? "" : doneControl(record, checked, false, ctx.withId === false ? "done-detail" : "done")}
      </div>
    </header>
    ${renderInput(record.input, ctx.showNames)}
    ${record.id.startsWith("cheat:") ? `<p class="hint">Enter while holding LB + RB, see <a href="#/cheats">How to enter</a></p>` : ""}
    ${body ? `<p class="card-body">${escapeHtml(body)}</p>` : ""}
    ${note}
    ${tested}
    ${details ? `<details class="fold"><summary>Details</summary><p>${escapeHtml(details)}</p></details>` : ""}
    <footer class="card-foot">
      ${badge(record.verification_status)}
      ${sourceLine(record)}
      ${rumorLine}
      ${missingLine}
      <div class="foot-actions">${moreSources(record)}${ctx.canHide ? `<button type="button" class="btn quiet" data-action="hide" data-id="${escapeHtml(record.id)}" aria-expanded="true">Hide again</button>` : ""}<button type="button" class="btn quiet" data-action="share" data-id="${escapeHtml(record.id)}">Share</button></div>
    </footer>
  </article>`;
}

export function checklistRow(record, ctx) {
  const checked = ctx.done.has(record.id);
  const gated = ctx.gated;
  if (gated) {
    const kind = record.category || record.type || "Item";
    return `<li class="check-row is-gated" id="item-${escapeHtml(record.id)}"><span>${escapeHtml(kind)}</span><span>${escapeHtml(chapterLabel(chapterOf(record)))}</span><button type="button" class="btn" data-action="reveal" data-id="${escapeHtml(record.id)}" aria-expanded="false">Reveal</button></li>`;
  }
  return `<li class="check-row ${checked ? "is-done" : ""}" id="item-${escapeHtml(record.id)}">
    ${doneControl(record, checked, false)}
    <div class="check-main">
      <h3 tabindex="-1"><a href="#/item/${escapeHtml(record.id)}">${escapeHtml(record.name)}</a></h3>
      <p class="sub">${escapeHtml(chapterLabel(chapterOf(record)))}</p>
      ${badge(record.verification_status)}
      ${sourceLine(record)}
    </div>
    <button type="button" class="icon-btn" data-action="copy-link" data-id="${escapeHtml(record.id)}" aria-label="Copy link to ${escapeHtml(record.name)}">${icon("copy")}<span class="btn-label">Copy link</span></button>
    ${ctx.canHide ? `<button type="button" class="btn quiet" data-action="hide" data-id="${escapeHtml(record.id)}" aria-expanded="true">Hide again</button>` : ""}
  </li>`;
}
