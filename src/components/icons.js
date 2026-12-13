// Ikon SVG inline — menggantikan emoji/glyph sebagai ikon UI.
const svg = (body, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const icons = {
  home: (s) => svg('<path d="M3 10.8 12 3l9 7.8"/><path d="M5.5 9.6V21h13V9.6"/>', s),
  tasks: (s) => svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7.5 9.5h9M7.5 13h9M7.5 16.5h5.5"/>', s),
  learning: (s) => svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v13.5H6.5A2.5 2.5 0 0 0 4 19z"/><path d="M4 19V5.5"/>', s),
  classes: (s) => svg('<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.6-3.4"/><path d="M15.5 5.1a3 3 0 0 1 0 5.8"/>', s),
  profile: (s) => svg('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>', s),
  settings: (s) => svg('<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="8" cy="17" r="2" fill="currentColor" stroke="none"/>', s),
  search: (s) => svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.2-4.2"/>', s),
  plus: (s) => svg('<path d="M12 5v14M5 12h14"/>', s),
  check: (s) => svg('<path d="M20 6 9 17l-5-5"/>', s),
  close: (s) => svg('<path d="M18 6 6 18M6 6l12 12"/>', s),
  star: (s) => svg('<path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z"/>', s),
  paperclip: (s) => svg('<path d="M20.5 11.5 12 20a5 5 0 0 1-7-7l8.4-8.4a3.3 3.3 0 0 1 4.7 4.7L9.6 17.8a1.6 1.6 0 0 1-2.3-2.3l7.8-7.8"/>', s),
  bell: (s) => svg('<path d="M6 9a6 6 0 1 1 12 0c0 4 1.8 5.5 1.8 5.5H4.2S6 13 6 9"/><path d="M10 18.5a2 2 0 0 0 4 0"/>', s),
};
