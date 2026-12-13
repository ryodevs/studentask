export function renderClasses(root) {
  root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">WORKSPACE / KELAS</div><h1>Kelas kamu</h1><p class="muted">Kelola tugas bersama dalam satu ruang.</p></div><button class="button button-primary" data-demo="class">＋ Buat kelas</button></div>
  <div class="class-actions"><div class="panel class-action"><div class="empty-icon">＋</div><h2>Buat kelas baru</h2><p>Pengurus dapat membuat ruang kelas dan membagikan kode undangan.</p><button class="button button-secondary" data-demo="class">Buat kelas</button></div><div class="panel class-action"><div class="empty-icon">↗</div><h2>Gabung ke kelas</h2><p>Masukkan kode kelas yang dibagikan oleh pengurus.</p><button class="button button-secondary" data-demo="join">Masukkan kode</button></div></div>
  <div class="demo-notice"><span>ⓘ</span> Fitur kelas akan dihubungkan ke Supabase pada tahap integrasi backend.</div>`;
  root.querySelectorAll("[data-demo]").forEach((button) => button.addEventListener("click", () => {
    button.textContent = "Akan dibuat pada tahap berikutnya";
  }));
}
