export function createTopbar(title) {
  return `
    <header class="topbar">
      <div class="breadcrumb"><span>Workspace</span><span class="crumb-slash">/</span><strong>${title}</strong></div>
      <div class="topbar-actions">
        <div class="search-trigger"><span>⌕</span><span>Cari apa saja...</span><kbd>⌘ K</kbd></div>
        <button class="icon-button" data-action="notifications" aria-label="Notifikasi"><span>♧</span><i></i></button>
        <button class="topbar-avatar" data-nav="profile" aria-label="Buka profil">FR</button>
      </div>
    </header>
  `;
}
