import { fold } from "./format.js";
import { chapterOf } from "./gating.js";

const fileCache = new Map();

async function fetchJson(path) {
  if (fileCache.has(path)) return fileCache.get(path);
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path}`);
  const data = await response.json();
  fileCache.set(path, data);
  return data;
}

const ROUTE_FILES = {
  "/": ["items", "cheats", "tips", "leads"],
  "/cheats": ["cheats", "tips"],
  "/money": ["tips", "leads"],
  "/cars": ["tips", "leads"],
  "/police": ["tips", "leads"],
  "/leads": ["leads"],
  "/map": ["items"],
  "/checklist": ["items"],
  "/sources": ["items", "cheats", "tips", "leads"],
  "/search": ["items", "cheats", "tips", "leads"],
  "/progress": ["items"]
};

export async function loadForRoute(config, path, itemId, previous) {
  const keys = new Set(ROUTE_FILES[path] || ["items", "cheats", "tips", "leads"]);
  if (itemId) ["items", "cheats", "tips", "leads"].forEach((key) => keys.add(key));
  keys.add("chapters");
  keys.add("meta");
  const loaded = {};
  await Promise.all([...keys].map(async (key) => {
    loaded[key] = await fetchJson(config.data[key]);
  }));
  return assemble({ ...(previous && previous.files), ...loaded });
}

export async function loadAll(config) {
  return loadForRoute(config, "/sources");
}

function assemble(files) {
  const items = ((files.items && files.items.items) || []).map(prepare);
  const cheats = ((files.cheats && files.cheats.cheats) || []).map(prepare);
  const tips = ((files.tips && files.tips.tips) || []).map(prepare);
  const leads = ((files.leads && files.leads.leads) || []).map(prepare);
  const byId = new Map();
  for (const record of [...items, ...cheats, ...tips, ...leads]) {
    if (byId.has(record.id)) console.warn("Duplicate id", record.id);
    byId.set(record.id, record);
  }
  return {
    items,
    cheats,
    tips,
    leads,
    byId,
    chapters: files.chapters,
    meta: files.meta,
    regionLabels: (files.items && files.items.regionLabels) || [],
    files
  };
}

function prepare(record) {
  const chapter = chapterOf(record);
  if (record.unlock_chapter !== chapter) {
    console.warn("unlock_chapter is not 1 to 6 or null", record.id, record.unlock_chapter);
  }
  return { ...record, unlock_chapter: chapter };
}

export function recordText(record) {
  const bits = [
    record.name,
    record.body,
    record.how,
    record.unlock,
    record.detail,
    record.note,
    ...(record.tags || []),
    ...(record.sources || []).map((source) => source.source_name)
  ];
  return fold(bits.filter(Boolean).join(" "));
}

export function searchRecords(data, query) {
  const q = fold(query).trim();
  if (q.length < 2) return [];
  const tokens = q.split(/\s+/).filter((token) => token.length >= 1);
  const all = [...data.cheats, ...data.tips, ...data.leads, ...data.items];
  return all.filter((record) => {
    const hay = recordText(record);
    return tokens.every((token) => hay.includes(token));
  });
}

export function sectionOf(record) {
  if (record.id.startsWith("cheat:")) return "cheats";
  if (record.id.startsWith("lead:")) return "leads";
  if (record.id.startsWith("tip:")) return record.section || "tips";
  if (record.category === "Rare cars") return "cars";
  if (record.category === "Main story") return "checklist";
  return "map";
}

export function sectionPath(section) {
  const paths = {
    money: "/money",
    cars: "/cars",
    police: "/police",
    beginner: "/",
    "after-story": "/money",
    safety: "/cheats",
    "cheats-howto": "/cheats",
    Quests: "/checklist",
    "NPC and events": "/map",
    "Collectibles and items": "/map",
    "Rare cars": "/cars",
    "Houses and interiors": "/map",
    Activities: "/map"
  };
  return paths[section] || "/leads";
}

export function pageFor(record) {
  if (!record) return "/";
  if (record.id.startsWith("cheat:")) return "/cheats";
  if (record.id.startsWith("lead:")) return record.promoted_section ? sectionPath(record.promoted_section) : "/leads";
  if (record.id.startsWith("tip:")) {
    if (record.section === "money" || record.section === "after-story") return "/money";
    if (record.section === "cars") return "/cars";
    if (record.section === "police") return "/police";
    if (record.section === "safety" || record.section === "cheats-howto") return "/cheats";
    if (record.section === "beginner") return "/";
  }
  if (record.region) return "/map";
  return "/checklist";
}
