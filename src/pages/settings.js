import { getThemePreference, setThemePreference } from "../utils/theme.js";
import { updateProfile } from "../services/store.js";
import { showToast } from "../components/toast.js";

export function renderSettings(root, { profile, onRefresh } = {}) {
  const current = getThemePreference();
  const cfg = profile?.pengaturan || {};

  root.innerHTML = `
    <div class="page-heading"><div><div class="eyebrow">PERSONAL / PREFERENSI</div><h1>Pengaturan</h1><p class="muted">Atur pengalaman Student TaskMate.</p></div></div>

    <section class="panel settings-panel">
      <div class="settings-heading"><div><h2>Tampilan & Aksesibilitas</h2><p>Sesuaikan tema dan ukuran teks dengan preferensimu.</p></div></div>
      <div class="setting-row">
        <div><strong>Tema aplikasi</strong><small>Pilih tampilan terang, gelap, atau ikuti sistem.</small></div>
        <select id="theme-select" class="theme-select">
          <option value="system" ${current === "system" ? "selected" : ""}>Ikuti sistem</option>
          <option value="light" ${current === "light" ? "selected" : ""}>Terang</option>
          <option value="dark" ${current === "dark" ? "selected" : ""}>Gelap</option>
        </select>
      </div>
      <div class="setting-row">
        <div><strong>Ukuran teks (Aksesibilitas)</strong><small>Perbesar skala antarmuka agar lebih nyaman dibaca.</small></div>
        <select id="font-select" class="theme-select">
          <option value="normal" ${cfg.font_scale !== "large" ? "selected" : ""}>Standar</option>
          <option value="large" ${cfg.font_scale === "large" ? "selected" : ""}>Besar</option>
        </select>
      </div>
    </section>

    <section class="panel settings-panel">
      <div><h2>Belajar, AI & Penilaian</h2><p class="muted">Pengaturan bawaan untuk timer, gaya bahasa AI, dan simulasi IPK.</p></div>
      <div class="setting-row">
        <div><strong>Durasi Timer Fokus (menit)</strong><small>Bawaan 25 menit fokus.</small></div>
        <input id="cfg-fokus" class="tm-input" style="width:90px;" type="number" min="5" max="120" value="${cfg.fokus_menit || 25}" />
      </div>
      <div class="setting-row">
        <div><strong>Gaya bahasa AI</strong><small>Tingkat penjelasan ringkasan dan tanya materi.</small></div>
        <select id="cfg-ai" class="theme-select">
          <option value="sederhana" ${cfg.tingkat_ai === "sederhana" ? "selected" : ""}>Sederhana</option>
          <option value="standar" ${!cfg.tingkat_ai || cfg.tingkat_ai === "standar" ? "selected" : ""}>Standar</option>
          <option value="mendalam" ${cfg.tingkat_ai === "mendalam" ? "selected" : ""}>Mendalam</option>
        </select>
      </div>
      <div class="setting-row">
        <div><strong>Simulasi IPK (skala 4,0)</strong><small>Tampilkan konversi nilai akhir ke IPK di halaman Belajar.</small></div>
        <input id="cfg-ipk" type="checkbox" ${cfg.simulasi_ipk ? "checked" : ""} />
      </div>
      <div class="setting-row">
        <div><strong>Lencana & pencapaian ringan</strong><small>Motivasi progres mingguan (dapat dimatikan).</small></div>
        <input id="cfg-lencana" type="checkbox" ${cfg.lencana !== false ? "checked" : ""} />
      </div>
      <div style="margin-top:14px;"><button class="button button-primary" id="save-cfg-btn">Simpan preferensi</button></div>
    </section>

    <section class="panel settings-panel">
      <div><h2>Notifikasi & Pengingat</h2><p class="muted">Jadwal pengingat bawaan: H-3, H-1, dan 3 jam sebelum deadline.</p></div>
      <div class="setting-row">
        <div><strong>Notifikasi Push Browser (R2)</strong><small>Terima pemberitahuan langsung saat deadline mendekat.</small></div>
        <button class="button button-secondary" id="btn-push-perm">Aktifkan notifikasi</button>
      </div>
    </section>
  `;

  root.querySelector("#theme-select").addEventListener("change", (e) => setThemePreference(e.target.value));
  root.querySelector("#save-cfg-btn").addEventListener("click", async () => {
    const font_scale = root.querySelector("#font-select").value;
    document.documentElement.dataset.fontScale = font_scale;
    await updateProfile({
      pengaturan: {
        ...cfg,
        font_scale,
        fokus_menit: Number(root.querySelector("#cfg-fokus").value) || 25,
        tingkat_ai: root.querySelector("#cfg-ai").value,
        simulasi_ipk: root.querySelector("#cfg-ipk").checked,
        lencana: root.querySelector("#cfg-lencana").checked,
      },
    });
    showToast("Preferensi disimpan.");
    if (onRefresh) onRefresh();
  });

  root.querySelector("#btn-push-perm").addEventListener("click", async () => {
    if (!("Notification" in window)) return showToast("Browser tidak mendukung notifikasi push.");
    const perm = await Notification.requestPermission();
    showToast(perm === "granted" ? "Notifikasi push aktif!" : "Izin notifikasi ditolak; pengingat in-app & email tetap aktif.");
  });
}
