/* Chapter visibility. Pure functions so tests can call them without a page. */

export function chapterOf(record) {
  const n = record ? record.unlock_chapter : null;
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 || n === 6) return n;
  return null;
}

export function activeChapter(doc) {
  const v = doc && doc.chapter && doc.chapter.value;
  if (v === 1 || v === 2 || v === 3 || v === 4 || v === 5 || v === 6) return v;
  return 1;
}

export function chapterChosen(doc) {
  const v = doc && doc.chapter && doc.chapter.value;
  return v === 1 || v === 2 || v === 3 || v === 4 || v === 5 || v === 6;
}

export function chapterLabel(n) {
  if (n === 6) return "Story complete";
  if (n >= 1 && n <= 5) return `Chapter ${n}`;
  return "Chapter not tagged";
}

export function laterChapterCount(chapter) {
  if (chapter >= 6) return 0;
  return 6 - chapter;
}

export function revealKeys(record) {
  const keys = [record.id];
  if (record.type) keys.push(`cheat-type:${record.type}`);
  const ch = chapterOf(record);
  if (ch) keys.push(`chapter:${ch}`);
  return keys;
}

export function isRevealed(record, reveals) {
  if (!reveals) return false;
  return revealKeys(record).some((key) => reveals.has(key));
}

export function isGated(record, doc, prefs, reveals) {
  const ch = chapterOf(record);
  if (ch == null) return false;
  if (prefs && prefs.showSpoilers) return false;
  if (isRevealed(record, reveals)) return false;
  return ch > activeChapter(doc);
}

export function inReach(record, doc, prefs, reveals) {
  return !isGated(record, doc, prefs, reveals);
}

export function progressFigures(items, doc, prefs, reveals) {
  const visible = (items || []).filter((item) => item && !item.retired && inReach(item, doc, prefs, reveals));
  const doneIds = new Set((doc && doc.doneIds) || []);
  return { done: visible.filter((item) => doneIds.has(item.id)).length, total: visible.length };
}

export function countsShareQuery(figures, chapter) {
  const chapterValue = chapter == null ? "" : String(chapter);
  return `view=counts&done=${figures.done}&total=${figures.total}&chapter=${chapterValue}`;
}
