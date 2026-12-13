import { getThemePreference, setThemePreference } from "../utils/theme.js";
export function renderSettings(root) {
  const current = getThemePreference();
  root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">PERSONAL / PREFERENSI</div><h1>Pengaturan</h1><p class="muted">Atur pengalaman Student TaskMate.</p></div></div>
  <section class="panel settings-panel"><div class="settings-heading"><div><h2>Tampilan</h2><p>Sesuaikan tema dengan preferensimu.</p></div></div><div class="setting-row"><div><strong>Tema aplikasi</strong><small>Pilih tampilan terang, gelap, atau ikuti sistem.</small></div><select id="theme-select" class="theme-select"><option value="system" ${current === "system" ? "selected" : ""}>Ikuti sistem</option><option value="light" ${current === "light" ? "selected" : ""}>Terang</option><option value="dark" ${current === "dark" ? "selected" : ""}>Gelap</option></select></div></section>
  <section class="panel settings-panel"><div><h2>Notifikasi</h2><p class="muted">Pengingat deadline dan aktivitas kelas.</p></div><div class="setting-row"><div><strong>Pengingat tugas</strong><small>Notifikasi akan tersedia setelah backend selesai.</small></div><span class="coming-soon">BELUM AKTIF</span></div></section>`;
  root.querySelector("#theme-select").addEventListener("change", (e) => setThemePreference(e.target.value));
}
