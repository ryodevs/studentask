export function renderProfile(root) {
  root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">PERSONAL / PROFIL</div><h1>Profil saya</h1><p class="muted">Informasi akun dan pendidikan.</p></div></div>
  <div class="panel profile-card"><div class="profile-avatar">FR</div><div><h2>Fatah Rachmat</h2><p class="muted">Mahasiswa · TRPL</p><span class="profile-badge">Anggota</span></div><button class="button button-secondary" data-profile-edit>Edit profil</button></div>
  <div class="panel profile-details"><h2>Informasi pendidikan</h2><div class="detail-grid"><div><small>Jenjang</small><strong>Perguruan Tinggi</strong></div><div><small>Program studi</small><strong>Teknologi Rekayasa Perangkat Lunak</strong></div><div><small>Semester</small><strong>Semester 1</strong></div><div><small>Institusi</small><strong>Belum diatur</strong></div></div><div class="demo-notice"><span>ⓘ</span> Informasi ini hanya data contoh tampilan, belum terhubung dengan akun.</div></div>`;
  root.querySelector("[data-profile-edit]")?.addEventListener("click", (e) => { e.currentTarget.textContent = "Edit tersedia pada tahap 2"; });
}
