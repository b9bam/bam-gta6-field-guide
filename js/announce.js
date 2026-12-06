let announceTimer = 0;

const defaultTimers = {
  set: (fn, ms) => globalThis.setTimeout(fn, ms),
  clear: (id) => globalThis.clearTimeout(id)
};

export function announce(doc, message, alert, timers = defaultTimers) {
  const status = doc.getElementById("status-live");
  const alertEl = doc.getElementById("alert-live");
  timers.clear(announceTimer);
  if (status) status.textContent = "";
  if (alertEl) alertEl.textContent = "";
  const el = alert ? alertEl : status;
  if (!el) return;
  announceTimer = timers.set(() => { el.textContent = message; }, 30);
}
