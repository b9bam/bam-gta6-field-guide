import { chapterOf, isGated } from "./gating.js";

/* Home quick-start cards. Missing early_win is false. Cheat codes are not
   a Chapter 1 fallback. See SPEC v2 section 6.1.4. */
export function selectEarlyWins(data, doc, prefs, reveals, chapter) {
  const done = new Set(doc.doneIds || []);
  const pool = [...(data.tips || []), ...(data.items || []), ...(data.cheats || [])].filter((row) => {
    if (!row || row.retired || String(row.id).startsWith("lead:")) return false;
    if (row.category === "Main story") return false;
    if (row.verification_status === "rumor" || row.verification_status === "source_missing") return false;
    if (isGated(row, doc, prefs, reveals)) return false;
    const unlock = chapterOf(row);
    if (unlock == null || unlock > chapter) return false;
    if (done.has(row.id)) return false;
    return true;
  });
  const rank = (a, b) => {
    const flag = (b.early_win === true) - (a.early_win === true);
    if (flag) return flag;
    const score = (row) => (row.verification_status === "verified" ? 2 : row.verification_status === "single_source" ? 1 : 0);
    const status = score(b) - score(a);
    if (status) return status;
    const updated = String(b.updated || "").localeCompare(String(a.updated || ""));
    if (updated) return updated;
    return String(a.name).localeCompare(String(b.name));
  };
  const fits = (row, slot) => {
    if (slot === "money") {
      if (row.section === "money" || (row.tags || []).includes("early-money")) return true;
      const text = `${row.name || ""} ${row.how || ""} ${row.body || ""}`;
      return (row.category === "Quests" || row.category === "Activities") && /cash|money|\$|pay|bank/i.test(text);
    }
    if (slot === "cars") return row.category === "Rare cars" || row.section === "cars";
    if (row.section === "cheats-howto") return true;
    return String(row.id).startsWith("cheat:") && row.early_win === true && chapterOf(row) <= chapter;
  };
  const picks = [];
  for (const slot of ["money", "cars", "cheats"]) {
    const choice = pool.filter((row) => fits(row, slot) && !picks.some((pick) => pick.record.id === row.id)).sort(rank)[0];
    if (choice) picks.push({ slot, record: choice });
  }
  return picks;
}
