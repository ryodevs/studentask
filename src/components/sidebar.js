const navItems = [
  { id: "dashboard", icon: "⌂", label: "Beranda" },
  { id: "tasks", icon: "▤", label: "Tugas" },
  { id: "learning", icon: "◫", label: "Belajar" },
  { id: "classes", icon: "♧", label: "Kelas" },
];

export function createSidebar(active) {
  return `
    <aside class="sidebar">
      <a class="brand" href="#dashboard" data-nav="dashboard" aria-label="Student TaskMate">
        <span class="brand-mark">t.</span>
        <span class="brand-name">taskmate<span class="brand-period">.</span></span>
      </a>
      <div class="workspace-switcher">
        <span class="workspace-avatar">FR</span>
        <span class="workspace-copy"><strong>Ruang belajar</strong><small>Personal workspace</small></span>
        <span class="chevron">⌄</span>
      </div>
      <div class="nav-label">MENU UTAMA</div>
      <nav class="side-nav" aria-label="Navigasi utama">
        ${navItems.map((item) => `
          <button class="nav-item ${active === item.id ? "active" : ""}" data-nav="${item.id}">
            <span class="nav-icon">${item.icon}</span><span>${item.label}</span>
            ${item.id === "tasks" ? '<span class="nav-count">4</span>' : ""}
          </button>
        `).join("")}
      </nav>
      <div class="nav-label nav-label-spaced">PERSONAL</div>
      <nav class="side-nav">
        <button class="nav-item ${active === "profile" ? "active" : ""}" data-nav="profile"><span class="nav-icon">◉</span><span>Profil saya</span></button>
        <button class="nav-item ${active === "settings" ? "active" : ""}" data-nav="settings"><span class="nav-icon">⚙</span><span>Pengaturan</span></button>
      </nav>
      <div class="sidebar-bottom">
        <div class="upgrade-card">
          <span class="upgrade-icon">✦</span>
          <strong>Belajar lebih terarah</strong>
          <p>Ruang untuk mengatur tugas dan progres belajarmu.</p>
          <span class="upgrade-link">Jelajahi TaskMate <span>↗</span></span>
        </div>
        <div class="user-mini">
          <span class="user-avatar">FR</span>
          <span class="user-copy"><strong>Fatah Rachmat</strong><small>Mahasiswa</small></span>
          <button class="more-button" aria-label="Menu akun" data-nav="profile">···</button>
        </div>
      </div>
    </aside>
  `;
}
