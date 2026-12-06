const ICONS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  external: '<path d="M14 5h5v5"/><path d="M19 5 10 14"/><path d="M17 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="1"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
  share: '<circle cx="6" cy="12" r="2"/><circle cx="16" cy="7" r="2"/><circle cx="16" cy="17" r="2"/><path d="m8 11 6-3M8 13l6 3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  home: '<path d="m4 11 8-7 8 7"/><path d="M6 10v9h12v-9"/>',
  map: '<path d="m9 4 6 2 4-2v14l-4 2-6-2-4 2V6z"/><path d="M9 4v14M15 6v14"/>',
  list: '<path d="M9 7h11M9 12h11M9 17h11"/><path d="M4 7h.01M4 12h.01M4 17h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .8-1 1.7"/><path d="M12 17h.01"/>',
  empty: '<circle cx="12" cy="12" r="8"/><path d="m8 8 8 8"/>',
  cheats: '<rect x="3" y="8" width="18" height="10" rx="2"/><path d="M7 12h.01M12 12h.01M17 12h.01"/>',
  car: '<path d="M4 15h16l-1.5-5H6z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>'
};

export function icon(name) {
  const body = ICONS[name] || ICONS.check;
  return `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
