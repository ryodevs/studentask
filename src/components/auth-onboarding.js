import {
  loginWithEmail,
  registerWithEmail,
  loginWithGoogle,
  resetPassword,
  updateProfile,
  isUnder13,
} from "../services/store.js";
import { showToast } from "./toast.js";

export function renderAuthScreen(root, onDone) {
  let mode = "login";
  const draw = () => {
    root.innerHTML = `
      <div style="min-height:100vh;display:grid;place-items:center;padding:20px;">
        <div class="panel" style="width:100%;max-width:420px;padding:26px;">
          <div class="brand" style="padding:0 0 18px;">
            <span class="brand-mark">t.</span>
            <span class="brand-name">taskmate<span class="brand-period">.</span></span>
          </div>
          <div class="muted-small">${mode === "login" ? "MASUK AKUN" : mode === "register" ? "DAFTAR BARU" : "RESET KATA SANDI"}</div>
          <h1 style="font-size:21px;margin:6px 0 8px;">${
            mode === "login" ? "Selamat datang kembali" : mode === "register" ? "Mulai ruang belajarmu" : "Atur ulang kata sandi"
          }</h1>
          <p class="muted" style="font-size:11px;margin-bottom:16px;">Satu ruang untuk tugas, jadwal, dan progres belajar.</p>
          <form class="tm-form" id="auth-form">
            ${
              mode === "register"
                ? `<div class="tm-field"><label>Nama lengkap</label><input class="tm-input" name="nama" required placeholder="Nama panggilan atau lengkap" /></div>`
                : ""
            }
            <div class="tm-field"><label>Email</label><input class="tm-input" type="email" name="email" required placeholder="nama@email.com" /></div>
            ${
              mode !== "reset"
                ? `<div class="tm-field"><label>Kata sandi</label><input class="tm-input" type="password" name="password" required minlength="6" placeholder="Minimal 6 karakter" /></div>`
                : ""
            }
            <button class="button button-primary button-full" type="submit">${
              mode === "login" ? "Masuk" : mode === "register" ? "Daftar" : "Kirim tautan reset"
            }</button>
          </form>
          ${
            mode !== "reset"
              ? `<button class="button button-secondary button-full" id="google-login" style="margin-top:9px;">Masuk dengan Google</button>`
              : ""
          }
          <div style="display:flex;justify-content:space-between;margin-top:14px;">
            <button class="text-button" id="toggle-mode">${mode === "login" ? "Belum punya akun? Daftar" : "Sudah punya akun? Masuk"}</button>
            ${mode === "login" ? `<button class="text-button" id="forgot-btn">Lupa sandi?</button>` : ""}
          </div>
        </div>
      </div>
    `;
    root.querySelector("#toggle-mode")?.addEventListener("click", () => {
      mode = mode === "login" ? "register" : "login";
      draw();
    });
    root.querySelector("#forgot-btn")?.addEventListener("click", () => {
      mode = "reset";
      draw();
    });
    root.querySelector("#google-login")?.addEventListener("click", async () => {
      try {
        await loginWithGoogle();
        onDone();
      } catch (err) {
        showToast(err.message);
      }
    });
    root.querySelector("#auth-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        if (mode === "reset") {
          await resetPassword(fd.get("email"));
          showToast("Tautan reset kata sandi dikirim ke email.");
          mode = "login";
          draw();
          return;
        }
        if (mode === "register") {
          await registerWithEmail(fd.get("email"), fd.get("password"), fd.get("nama"));
        } else {
          await loginWithEmail(fd.get("email"), fd.get("password"));
        }
        onDone();
      } catch (err) {
        showToast(err.message || "Autentikasi gagal.");
      }
    });
  };
  draw();
}

export function renderOnboardingScreen(root, profile, onComplete) {
  let step = 1;
  const draft = {
    peran: profile.peran || "anggota",
    jenjang: profile.jenjang || "sarjana",
    institusi: profile.institusi || "",
    kelas_semester: profile.kelas_semester || "",
    jurusan_prodi: profile.jurusan_prodi || "",
    tujuan_belajar: [...(profile.tujuan_belajar || [])],
    tanggal_lahir: profile.tanggal_lahir || "",
    ortu_email: profile.ortu_email || "",
  };

  const draw = () => {
    const needParent = isUnder13(draft.tanggal_lahir);
    root.innerHTML = `
      <div style="min-height:100vh;display:grid;place-items:center;padding:20px;">
        <div class="panel" style="width:100%;max-width:480px;padding:26px;">
          <div class="muted-small">LANGKAH ${step} DARI 3 · ONBOARDING</div>
          ${
            step === 1
              ? `
            <h1 style="font-size:21px;margin:6px 0 8px;">Pilih peran & jenjang</h1>
            <p class="muted" style="font-size:11px;margin-bottom:14px;">Peran dipilih sekali per akun. Semua pengguna tetap mendapat tampilan dan fitur yang sama.</p>
            <div class="tm-form">
              <div class="tm-field">
                <label>Peran di kelas</label>
                <select class="tm-input" id="ob-peran">
                  <option value="anggota" ${draft.peran === "anggota" ? "selected" : ""}>Anggota (Melihat & menandai tugas kelas)</option>
                  <option value="pengurus" ${draft.peran === "pengurus" ? "selected" : ""}>Pengurus (Membuat kelas & membagikan tugas)</option>
                </select>
              </div>
              <div class="tm-field">
                <label>Jenjang pendidikan (wajib, satu kali di profil)</label>
                <select class="tm-input" id="ob-jenjang">
                  <option value="sd" ${draft.jenjang === "sd" ? "selected" : ""}>SD / Sederajat</option>
                  <option value="smp" ${draft.jenjang === "smp" ? "selected" : ""}>SMP / Sederajat</option>
                  <option value="sma_smk" ${draft.jenjang === "sma_smk" ? "selected" : ""}>SMA / SMK / MA</option>
                  <option value="diploma" ${draft.jenjang === "diploma" ? "selected" : ""}>Diploma (D3 / D4)</option>
                  <option value="sarjana" ${draft.jenjang === "sarjana" ? "selected" : ""}>Sarjana (S1)</option>
                  <option value="pascasarjana" ${draft.jenjang === "pascasarjana" ? "selected" : ""}>Pascasarjana (S2 / S3)</option>
                  <option value="lainnya" ${draft.jenjang === "lainnya" ? "selected" : ""}>Lainnya</option>
                </select>
              </div>
              <div class="tm-field">
                <label>Tanggal lahir (untuk verifikasi usia &lt; 13 tahun)</label>
                <input class="tm-input" type="date" id="ob-dob" value="${draft.tanggal_lahir}" />
              </div>
              ${
                needParent
                  ? `<div class="tm-alert">Pengguna di bawah 13 tahun memerlukan persetujuan orang tua/wali (FR-AUTH-05).</div>
                     <div class="tm-field"><label>Email orang tua / wali</label><input class="tm-input" type="email" id="ob-ortu" value="${draft.ortu_email}" required placeholder="ortu@email.com" /></div>`
                  : ""
              }
              <button class="button button-primary button-full" id="ob-next-1">Lanjut →</button>
            </div>
          `
              : step === 2
              ? `
            <h1 style="font-size:21px;margin:6px 0 8px;">Data profil singkat</h1>
            <p class="muted" style="font-size:11px;margin-bottom:14px;">Opsional — bisa dilewati dan dilengkapi kapan saja di Profil.</p>
            <div class="tm-form">
              <div class="tm-field"><label>Nama instansi (sekolah / kampus)</label><input class="tm-input" id="ob-inst" value="${draft.institusi}" placeholder="Contoh: Politeknik Negeri Cilacap" /></div>
              <div class="tm-row-2">
                <div class="tm-field"><label>Kelas / Semester</label><input class="tm-input" id="ob-kls" value="${draft.kelas_semester}" placeholder="Contoh: Semester 1" /></div>
                <div class="tm-field"><label>Jurusan / Prodi</label><input class="tm-input" id="ob-jur" value="${draft.jurusan_prodi}" placeholder="Contoh: TRPL" /></div>
              </div>
              <div class="tm-field">
                <label>Tujuan belajar (opsional)</label>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${[
                    ["tidak_telat", "Tidak telat tugas"],
                    ["naik_nilai", "Naik nilai"],
                    ["persiapan_ujian", "Persiapan ujian"],
                    ["belajar_rutin", "Belajar rutin"],
                  ]
                    .map(
                      ([id, lbl]) =>
                        `<button type="button" class="filter-chip ${draft.tujuan_belajar.includes(id) ? "selected" : ""}" data-goal="${id}">${lbl}</button>`
                    )
                    .join("")}
                </div>
              </div>
              <div class="tm-row-2">
                <button class="button button-secondary" id="ob-skip-2">Lewati</button>
                <button class="button button-primary" id="ob-next-2">Lanjut →</button>
              </div>
            </div>
          `
              : `
            <h1 style="font-size:21px;margin:6px 0 8px;">Tur singkat fitur (R2)</h1>
            <p class="muted" style="font-size:11px;margin-bottom:14px;">Kenali 4 area utama ruang kerjamu sebelum mulai:</p>
            <div class="tm-form" style="margin-bottom:16px;">
              <div class="panel" style="padding:11px;"><strong>1. Beranda & Prioritas Pintar</strong><p class="muted" style="font-size:10px;">Pantau tugas terlambat, jadwal hari ini, dan urutan pengerjaan otomatis.</p></div>
              <div class="panel" style="padding:11px;"><strong>2. Tugas (Daftar, Kanban, Kalender)</strong><p class="muted" style="font-size:10px;">Kelola subtugas, lampiran file, tugas berulang, dan deteksi bentrok deadline.</p></div>
              <div class="panel" style="padding:11px;"><strong>3. Ruang Belajar & AI</strong><p class="muted" style="font-size:10px;">Pomodoro, catatan, flashcard SM-2, rencana ujian, simulasi IPK, dan ringkasan AI.</p></div>
              <div class="panel" style="padding:11px;"><strong>4. Kelas & Tugas Kelompok</strong><p class="muted" style="font-size:10px;">Bagikan tugas kelas lewat kode undangan dan pantau progres tiap anggota.</p></div>
            </div>
            <button class="button button-primary button-full" id="ob-finish">Masuk ke Beranda →</button>
          `
          }
        </div>
      </div>
    `;

    root.querySelector("#ob-dob")?.addEventListener("change", (e) => {
      draft.tanggal_lahir = e.target.value;
      draw();
    });
    root.querySelector("#ob-next-1")?.addEventListener("click", () => {
      draft.peran = root.querySelector("#ob-peran").value;
      draft.jenjang = root.querySelector("#ob-jenjang").value;
      draft.tanggal_lahir = root.querySelector("#ob-dob").value;
      if (isUnder13(draft.tanggal_lahir)) {
        const ortu = root.querySelector("#ob-ortu")?.value?.trim();
        if (!ortu) return showToast("Isi email orang tua/wali terlebih dahulu.");
        draft.ortu_email = ortu;
      }
      step = 2;
      draw();
    });
    root.querySelectorAll("[data-goal]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const g = btn.dataset.goal;
        draft.tujuan_belajar = draft.tujuan_belajar.includes(g)
          ? draft.tujuan_belajar.filter((x) => x !== g)
          : [...draft.tujuan_belajar, g];
        draw();
      })
    );
    const saveStep2 = () => {
      draft.institusi = root.querySelector("#ob-inst").value.trim();
      draft.kelas_semester = root.querySelector("#ob-kls").value.trim();
      draft.jurusan_prodi = root.querySelector("#ob-jur").value.trim();
      step = 3;
      draw();
    };
    root.querySelector("#ob-skip-2")?.addEventListener("click", () => {
      step = 3;
      draw();
    });
    root.querySelector("#ob-next-2")?.addEventListener("click", saveStep2);
    root.querySelector("#ob-finish")?.addEventListener("click", async () => {
      try {
        await updateProfile({
          ...draft,
          tanggal_lahir: draft.tanggal_lahir || null,
          onboarded_at: new Date().toISOString(),
        });
        onComplete();
      } catch (err) {
        showToast(err.message);
      }
    });
  };
  draw();
}
