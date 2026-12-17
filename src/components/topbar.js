import { icons } from "./icons.js";

export function createTopbar(title, { profile, unreadCount = 0 } = {}) {
  const name = profile?.nama || "Fatah Rachmat";
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "FR";

  return `
    <header class="topbar">
      <div class="breadcrumb"><span>Workspace</span><span class="crumb-slash">/</span><strong>${title}</strong></div>
      <div class="topbar-actions">
        <div class="search-trigger" data-action="global-search" role="button" tabindex="0"><span>⌕</span><span>Cari apa saja...</span><kbd>⌘ K</kbd></div>
        <button class="menu-toggle" aria-label="Buka menu" style="position:relative;border:0;background:transparent;padding:4px;color:var(--muted);"><span>☰</span></button>
        <button class="icon-button" data-action="notifications" aria-label="Notifikasi"><span>${icons.bell(16)}</span>${unreadCount > 0 ? "<i></i>" : ""}</button>
        <button class="topbar-avatar" data-nav="profile" aria-label="Buka profil">${initials}</button>
      </div>
    </header>
  `;
}
