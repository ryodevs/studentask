import { updateProfile, exportUserData, deleteUserAccount, signOutUser } from "../services/store.js";
import { openModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";

const jenjangLabel = {
  sd: "SD / Sederajat",
  smp: "SMP / Sederajat",
  sma_smk: "SMA / SMK / MA",
  diploma: "Diploma (D3 / D4)",
  sarjana: "Sarjana (S1)",
  pascasarjana: "Pascasarjana (S2 / S3)",
  lainnya: "Lainnya",
};

export function renderProfile(root, { profile, onRefresh } = {}) {
  const name = profile?.nama || "Fatah Rachmat";
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "FR";

  root.innerHTML = `
    <div class="page-heading"><div><div class="eyebrow">PERSONAL / PROFIL</div><h1>Profil saya</h1><p class="muted">Informasi akun dan pendidikan.</p></div></div>
    <div class="panel profile-card">
      <div class="profile-avatar">${initials}</div>
      <div>
        <h2>${name}</h2>
        <p class="muted">${profile?.jurusan_prodi || "Pelajar"} · ${profile?.kelas_semester || ""}</p>
        <span class="profile-badge">${profile?.peran === "pengurus" ? "Pengurus" : "Anggota"}</span>
      </div>
      <button class="button button-secondary" data-profile-edit>Edit profil</button>
    </div>
    <div class="panel profile-details" style="margin-bottom:16px;">
      <h2>Informasi pendidikan</h2>
      <div class="detail-grid">
        <div><small>Jenjang</small><strong>${jenjangLabel[profile?.jenjang] || "Perguruan Tinggi"}</strong></div>
        <div><small>Program studi / Jurusan</small><strong>${profile?.jurusan_prodi || "Belum diatur"}</strong></div>
        <div><small>Kelas / Semester</small><strong>${profile?.kelas_semester || "Belum diatur"}</strong></div>
        <div><small>Institusi</small><strong>${profile?.institusi || "Belum diatur"}</strong></div>
      </div>
    </div>
  `;

  root.querySelector("[data-profile-edit]")?.addEventListener("click", () => {
    openModal({
      eyebrow: "PROFIL",
      title: "Ubah informasi profil",
      bodyHtml: `
        <form class="tm-form" id="profile-edit-form">
          <div class="tm-field"><label>Nama lengkap</label><input class="tm-input" name="nama" required value="${name}" /></div>
          <div class="tm-row-2">
            <div class="tm-field"><label>Institusi</label><input class="tm-input" name="institusi" value="${profile?.institusi || ""}" /></div>
            <div class="tm-field"><label>Kelas / Semester</label><input class="tm-input" name="kelas_semester" value="${profile?.kelas_semester || ""}" /></div>
          </div>
          <div class="tm-field"><label>Jurusan / Program Studi</label><input class="tm-input" name="jurusan_prodi" value="${profile?.jurusan_prodi || ""}" /></div>
          <button class="button button-primary button-full" type="submit">Simpan profil</button>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector("#profile-edit-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          await updateProfile({
            nama: fd.get("nama").trim(),
            institusi: fd.get("institusi").trim(),
            kelas_semester: fd.get("kelas_semester").trim(),
            jurusan_prodi: fd.get("jurusan_prodi").trim(),
          });
          close();
          showToast("Profil diperbarui.");
          if (onRefresh) onRefresh();
        });
      },
    });
  });
}
