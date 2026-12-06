/* Backend-neutral progress storage contract and the pure functions every backend shares.
   No provider is chosen here. A backend only implements ProgressStore. (SPEC section 11)

   @typedef {{signedIn:boolean, userId:string, displayName?:string}} Session
   @typedef {{doc:ProgressDoc, revision:string|null}} Loaded

   interface ProgressStore {
     id: string                                   // "local" or the backend name
     isAvailable(): boolean                       // false hides the account UI
     getSession(): Promise<Session|null>          // null when signed out
     signIn(): Promise<Session>                   // backend shows its own sign in UI inside the dialog slot
     signOut(): Promise<void>
     load(): Promise<Loaded|null>                 // null when nothing stored yet
     save(doc, baseRevision): Promise<{revision:string}>   // throws ConflictError if baseRevision is stale
     onChange?(cb): () => void                    // optional push updates, returns unsubscribe
     deleteAll?(): Promise<void>                  // optional but required if the backend keeps any personal data
   }
   Errors a backend must throw by name: AuthError, NetworkError, ConflictError, QuotaError.
   merge is not part of the backend. The app calls mergeProgress(local, remote) then save().
   A backend may offer a faster server side merge, but the result must equal mergeProgress.
*/
export const KEY = "bam-gta6-field-guide-progress";

/** Accepts v1 object, v1 bare array, or v2. Always returns v2. Unknown ids are kept. */
export function normalize(raw, nowIso = new Date().toISOString()) {
  if (!raw) return emptyDoc(nowIso);
  if (Array.isArray(raw)) raw = { version: 1, doneIds: raw, updated: null };
  if (raw.version === 2 && Object.prototype.hasOwnProperty.call(raw, "entries")) {
    const entries = raw.entries && typeof raw.entries === "object" && !Array.isArray(raw.entries) ? raw.entries : {};
    return finish({ ...emptyDoc(nowIso), ...raw, entries });
  }
  const t = raw.updated || "1970-01-01T00:00:00.000Z";           // v1 had one stamp for everything
  const entries = {};
  const ids = Array.isArray(raw.doneIds) ? raw.doneIds : [];
  for (const id of ids) if (typeof id === "string" && id) entries[id] = { done: true, t };
  return finish({ version: 2, site: "bam-gta6-field-guide", updated: t, entries, chapter: null, owner: null });
}
export function emptyDoc(nowIso) { return finish({ version: 2, site: "bam-gta6-field-guide", updated: nowIso, entries: {}, chapter: null, owner: null }); }
function finish(doc) {
  const entries = {};
  const raw = doc.entries;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [id, value] of Object.entries(raw)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      if (typeof value.done !== "boolean") continue;
      entries[id] = { done: value.done, t: typeof value.t === "string" ? value.t : "1970-01-01T00:00:00.000Z" };
    }
  }
  doc.entries = entries;
  doc.doneIds = Object.keys(entries).filter((id) => entries[id].done).sort();
  return doc;
}

export function setDone(doc, id, done, nowIso = new Date().toISOString()) {
  const next = { ...doc, entries: { ...doc.entries, [id]: { done, t: nowIso } }, updated: nowIso };
  return finish(next);
}
export function setChapter(doc, value, nowIso = new Date().toISOString()) {
  return finish({ ...doc, chapter: { value, t: nowIso }, updated: nowIso });
}

/** Pure merge. Rules: union of ids; per id the newer t wins; a tie keeps done=true;
    chapter: newer t wins, tie keeps the higher chapter; nothing is ever dropped. */
export function mergeProgress(local, remote) {
  const a = normalize(local), b = normalize(remote);
  const entries = {}; const report = { onlyLocal: 0, onlyRemote: 0, conflictsResolved: 0, same: 0 };
  for (const id of new Set([...Object.keys(a.entries), ...Object.keys(b.entries)])) {
    const x = a.entries[id], y = b.entries[id];
    if (x && !y) { entries[id] = x; report.onlyLocal++; }
    else if (y && !x) { entries[id] = y; report.onlyRemote++; }
    else if (x.done === y.done) { entries[id] = x.t >= y.t ? x : y; report.same++; }
    else { entries[id] = x.t > y.t ? x : y.t > x.t ? y : (x.done ? x : y); report.conflictsResolved++; }
  }
  let chapter = a.chapter || b.chapter;
  if (a.chapter && b.chapter) chapter = a.chapter.t > b.chapter.t ? a.chapter : b.chapter.t > a.chapter.t ? b.chapter : (a.chapter.value >= b.chapter.value ? a.chapter : b.chapter);
  const updated = [a.updated, b.updated].sort().pop();
  return { doc: finish({ version: 2, site: "bam-gta6-field-guide", updated, entries, chapter: chapter || null, owner: b.owner ?? a.owner ?? null }), report };
}
