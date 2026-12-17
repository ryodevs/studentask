import { icons } from "./icons.js";

export function createBottomNav(active) {
  const isDashboard = active === 'dashboard';
  const items = [
    ["dashboard", "⌂", "Home"],
    ["tasks", "▤", "Tugas"],
    ["quick-add", "+", ""],
    ["learning", "◫", "Belajar"],
    ["profile", "◉", "Profil"],
  ];
  return `
    <nav class="bottom-nav" aria-label="Navigasi mobile">
      ${items.map(([id, icon, label]) => {
        if (id === 'quick-add') {
            return `<button class="bottom-nav-add ${isDashboard ? 'hidden' : ''}" data-action="quick-add"><span>${icon}</span></button>`;
        }
        return `<button class="bottom-nav-item ${active === id ? "active" : ""}" data-nav="${id}"><span>${icon}</span><small>${label}</small></button>`;
      }).join("")}
    </nav>`;
}
