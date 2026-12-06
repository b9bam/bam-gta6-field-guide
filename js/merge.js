/* Re-export the shared progress functions. Backends do not replace these. */
export {
  KEY,
  normalize,
  emptyDoc,
  setDone,
  setChapter,
  mergeProgress
} from "../schema/progress-store.js";
