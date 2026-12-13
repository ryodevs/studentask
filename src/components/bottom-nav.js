export function createBottomNav(active) {
  const items = [
    ["dashboard", "⌂", "Home"],
    ["tasks", "▤", "Tugas"],
    ["learning", "◫", "Belajar"],
    ["classes", "♧", "Kelas"],
    ["profile", "◉", "Profil"],
  ];
  return `<nav class="bottom-nav" aria-label="Navigasi mobile">${items.map(([id, icon, label]) =>
    `<button class="bottom-nav-item ${active === id ? "active" : ""}" data-nav="${id}"><span>${icon}</span><small>${label}</small></button>`
  ).join("")}</nav>`;
}
