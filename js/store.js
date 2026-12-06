import { normalize, setDone, setChapter, mergeProgress, emptyDoc } from "./merge.js";

export class AuthError extends Error {
  constructor(message) {
    super(message);
    this.name = "AuthError";
  }
}
export class NetworkError extends Error {
  constructor(message) {
    super(message);
    this.name = "NetworkError";
  }
}
export class ConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConflictError";
  }
}
export class QuotaError extends Error {
  constructor(message) {
    super(message);
    this.name = "QuotaError";
  }
}

function readJson(storage, key) {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/* localStorage store. Always present. Signed out visitors never call an account service. */
export class LocalStore {
  constructor(storage, key) {
    this.id = "local";
    this.storage = storage;
    this.key = key;
    this.revision = null;
    this.listeners = new Set();
  }

  isAvailable() {
    return true;
  }

  async getSession() {
    return null;
  }

  async signIn() {
    throw new AuthError("Sign in is not turned on.");
  }

  async signOut() {}

  async load() {
    const raw = readJson(this.storage, this.key);
    if (!raw) return null;
    const doc = normalize(raw);
    this.revision = doc.updated || "0";
    return { doc, revision: this.revision };
  }

  async save(doc, baseRevision) {
    if (baseRevision != null && this.revision != null && baseRevision !== this.revision) {
      throw new ConflictError("Stale revision");
    }
    try {
      this.storage.setItem(this.key, JSON.stringify(doc));
    } catch (error) {
      const quota = error && (error.name === "QuotaExceededError" || error.code === 22);
      if (quota) throw new QuotaError("This browser cannot store more progress.");
      throw error;
    }
    this.revision = doc.updated || "0";
    this.listeners.forEach((cb) => cb(doc));
    return { revision: this.revision };
  }

  onChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

/* In memory store with the same contract, used to prove a backend can be swapped in. */
export class MemoryStore {
  constructor(seed = null) {
    this.id = "memory";
    this.doc = seed ? normalize(seed) : null;
    this.revision = this.doc ? this.doc.updated : null;
    this.session = null;
    this.listeners = new Set();
    this.failNext = null;
  }

  isAvailable() {
    return true;
  }

  async getSession() {
    return this.session;
  }

  async signIn() {
    this.session = { signedIn: true, userId: "memory-user", displayName: "Memory" };
    return this.session;
  }

  async signOut() {
    this.session = null;
  }

  async load() {
    if (!this.doc) return null;
    return { doc: normalize(this.doc), revision: this.revision };
  }

  async save(doc, baseRevision) {
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
    if (baseRevision != null && this.revision != null && baseRevision !== this.revision) {
      throw new ConflictError("Stale revision");
    }
    this.doc = doc;
    this.revision = doc.updated || "0";
    this.listeners.forEach((cb) => cb(doc));
    return { revision: this.revision };
  }

  onChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  async deleteAll() {
    this.doc = null;
    this.revision = null;
    this.session = null;
  }
}

export function loadPrefs(storage, key) {
  const raw = readJson(storage, key);
  return {
    showSpoilers: !!(raw && raw.showSpoilers),
    showButtonNames: !!(raw && raw.showButtonNames)
  };
}

export function savePrefs(storage, key, prefs) {
  storage.setItem(key, JSON.stringify({
    showSpoilers: !!prefs.showSpoilers,
    showButtonNames: !!prefs.showButtonNames
  }));
}

export function loadReveals(storage, key) {
  const raw = readJson(storage, key);
  return new Set(Array.isArray(raw) ? raw : []);
}

export function saveReveals(storage, key, reveals) {
  storage.setItem(key, JSON.stringify([...reveals]));
}

export function readPremerge(storage, key, now = Date.now()) {
  const raw = readJson(storage, key);
  if (!raw || !raw.doc || !raw.savedAt) return null;
  const age = now - Date.parse(raw.savedAt);
  if (Number.isNaN(age) || age > 30 * 24 * 60 * 60 * 1000) return null;
  return raw;
}

export function writePremerge(storage, key, doc) {
  storage.setItem(key, JSON.stringify({ doc, savedAt: new Date().toISOString() }));
}

export { normalize, setDone, setChapter, mergeProgress, emptyDoc };
