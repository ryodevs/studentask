export function renderTasks(root) {
  root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">WORKSPACE / TUGAS</div><h1>Semua tugas</h1><p class="muted">Atur pekerjaanmu, satu per satu.</p></div><button class="button button-primary" data-action="quick-add">＋ Tambah tugas</button></div>
  <div class="filter-bar"><button class="filter-chip selected">Semua <span>12</span></button><button class="filter-chip">Belum selesai</button><button class="filter-chip">Sedang dikerjakan</button><button class="filter-chip">Selesai</button><div class="filter-spacer"></div><button class="filter-chip">☷ Filter</button></div>
  <div class="empty-state panel"><div class="empty-icon">▤</div><h2>Daftar tugas akan muncul di sini</h2><p>Di tahap berikutnya, kamu bisa membuat tugas pribadi, mengatur deadline, dan memantau progresnya.</p><button class="button button-primary" data-action="quick-add">＋ Buat tugas pertama</button></div>`;
}
