import { icons } from "./icons.js";

const navItems = [
  { id: "dashboard", icon: icons.home(16), label: "Beranda" },
  { id: "tasks", icon: icons.tasks(16), label: "Tugas" },
  { id: "learning", icon: icons.learning(16), label: "Belajar" },
  { id: "classes", icon: icons.classes(16), label: "Kelas" },
];

export function createSidebar(active, { profile, activeTaskCount = 0 } = {}) {
  const name = profile?.nama || "Fatah Rachmat";
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "FR";
  const subLabel = profile?.jurusan_prodi || profile?.kelas_semester || "Personal workspace";
  const roleLabel = profile?.peran === "pengurus" ? "Pengurus" : "Anggota";

  return `
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="#dashboard" data-nav="dashboard" aria-label="Student TaskMate">
        <span class="brand-mark">t.</span>
        <span class="brand-name">taskmate<span class="brand-period">.</span></span>
      </a>
      <div class="workspace-switcher">
        <span class="workspace-avatar">${initials}</span>
        <span class="workspace-copy"><strong>Ruang belajar</strong><small>${subLabel}</small></span>
        <span class="chevron">⌄</span>
      </div>
      <div class="nav-label">MENU UTAMA</div>
      <nav class="side-nav" aria-label="Navigasi utama">
        ${navItems
          .map(
            (item) => `
          <button class="nav-item ${active === item.id ? "active" : ""}" data-nav="${item.id}">
            <span class="nav-icon">${item.icon}</span><span>${item.label}</span>
            ${item.id === "tasks" ? `<span class="nav-count">${activeTaskCount}</span>` : ""}
          </button>
        `
          )
          .join("")}
      </nav>
      <div class="nav-label nav-label-spaced">PERSONAL</div>
      <nav class="side-nav">
        <button class="nav-item ${active === "profile" ? "active" : ""}" data-nav="profile"><span class="nav-icon">◉</span><span>Profil saya</span></button>
        <button class="nav-item ${active === "settings" ? "active" : ""}" data-nav="settings"><span class="nav-icon">${icons.settings(16)}</span><span>Pengaturan</span></button>
      </nav>
      <div class="sidebar-bottom">
        <div class="upgrade-card">
          <span class="upgrade-icon">${icons.star(16)}</span>
          <strong>Belajar lebih terarah</strong>
          <p>Ruang untuk mengatur tugas dan progres belajarmu.</p>
          <span class="upgrade-link" data-nav="learning" style="cursor:pointer;">Jelajahi TaskMate <span>↗</span></span>
        </div>
        <div class="user-mini">
          <span class="user-avatar">${initials}</span>
          <span class="user-copy"><strong>${name}</strong><small>${roleLabel}</small></span>
          <button class="more-button" aria-label="Menu akun" data-nav="profile">···</button>
        </div>
      </div>
    </aside>
    <div class="sidebar-overlay" id="sidebar-overlay"></div>
  `;
}
