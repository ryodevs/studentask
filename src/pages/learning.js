import {
  getLocalState,
  saveLocalState,
  getAllTasks,
  ensureSubject,
  recordFocusSession,
  reviewFlashcard,
  nilaiKeMutu,
} from "../services/store.js";
import { icons } from "../components/icons.js";
import { runAiTask, getRemainingAiQuota } from "../services/ai.js";
import { showToast } from "../components/toast.js";

let activeTab = "overview";
let timerSeconds = 25 * 60;
let timerInterval = null;
let timerRunning = false;
let selectedTaskId = "";

export async function renderLearning(root, { profile } = {}) {
  const st = getLocalState();
  const tasks = await getAllTasks();
  const focusDefault = (profile?.pengaturan?.fokus_menit || 25) * 60;
  if (!timerRunning && timerSeconds === 25 * 60) timerSeconds = focusDefault;

  const quota = await getRemainingAiQuota();
  const formatClock = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  };

  const renderTabs = () => `
    <div class="tm-tabs">
      ${[
        ["overview", "Timer & Statistik"],
        ["notes", "Catatan Belajar"],
        ["ai", `Asisten AI (${quota}/10)`],
        ["flashcards", "Flashcard SM-2"],
        ["schedule", "Jadwal & Rencana Ujian"],
        ["grades", "Nilai & Simulasi IPK"],
        ["converter", "Konverter File"],
      ]
        .map(
          ([id, lbl]) =>
            `<button class="filter-chip ${activeTab === id ? "selected" : ""}" data-ltab="${id}">${lbl}</button>`
        )
        .join("")}
    </div>
  `;

  let tabBody = "";

  if (activeTab === "overview") {
    const bySubject = tasks.reduce((acc, t) => {
      const k = t.mapel || "Umum";
      acc[k] = acc[k] || { total: 0, done: 0 };
      acc[k].total++;
      if (t.status === "selesai") acc[k].done++;
      return acc;
    }, {});

    const totalMinutes = Math.round((st.study_sessions || []).reduce((a, b) => a + (b.durasi || 0), 0) / 60);

    tabBody = `
      <div class="learning-grid">
        <article class="panel learning-feature">
          <span class="feature-symbol">◷</span>
          <span class="muted-small">POMODORO TIMER (R2)</span>
          <h2>Fokus pada satu hal.</h2>
          <p>Durasi ${profile?.pengaturan?.fokus_menit || 25} menit fokus / ${profile?.pengaturan?.istirahat_menit || 5} menit istirahat.</p>
          <div class="tm-field" style="margin-top:12px;">
            <label>Kaitkan ke tugas (opsional)</label>
            <select class="tm-input" id="timer-task">
              <option value="">Sesi belajar umum</option>
              ${tasks
                .filter((t) => t.status !== "selesai")
                .map((t) => `<option value="${t.id}" ${selectedTaskId === t.id ? "selected" : ""}>${t.judul} (${t.mapel || "Umum"})</option>`)
                .join("")}
            </select>
          </div>
          <div class="large-clock" id="pomodoro-clock">${formatClock(timerSeconds)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="button button-primary" id="btn-timer-toggle">${timerRunning ? "Jeda timer" : "Mulai timer"}</button>
            <button class="button button-secondary" id="btn-timer-reset">Reset</button>
            <button class="button button-secondary" id="btn-timer-complete">Catat sesi selesai</button>
          </div>
        </article>

        <article class="panel learning-card">
          <span class="stat-icon violet">▤</span>
          <h2>Statistik fokus mingguan</h2>
          <p>Total tercatat: <strong>${totalMinutes} menit</strong> dari ${(st.study_sessions || []).length} sesi fokus.</p>
          <div class="tm-bar-chart">
            ${Object.entries(bySubject)
              .map(([mapel, val]) => {
                const pct = val.total ? Math.round((val.done / val.total) * 100) : 0;
                return `<div class="tm-bar-row"><div style="display:flex;justify-content:space-between;"><span>${mapel}</span><strong>${val.done}/${val.total} (${pct}%)</strong></div><div class="tm-bar-track"><div class="tm-bar-fill" style="width:${pct}%"></div></div></div>`;
              })
              .join("")}
          </div>
        </article>

        <article class="panel learning-card">
          <span class="stat-icon amber">${icons.star(16)}</span>
          <h2>Asisten Belajar AI</h2>
          <p>Ringkas materi, buat kuis latihan, tanya materi bertahap, atau buat flashcard otomatis.</p>
          <button class="button button-secondary" style="margin-top:12px;" data-ltab="ai">Buka Asisten AI →</button>
        </article>
      </div>
    `;
  } else if (activeTab === "notes") {
    tabBody = `
      <div class="dashboard-grid">
        <div class="panel">
          <div class="panel-heading"><div><h2>Catatan belajar (${st.notes.length})</h2><p>Rangkuman per mapel/matkul.</p></div></div>
          <div class="task-list">
            ${st.notes
              .map(
                (n) => `
              <div class="task-row" style="align-items:flex-start;">
                <div class="task-main">
                  <strong>${n.judul} ${n.dibuat_ai ? '<span class="tm-badge ai">Dibuat AI</span>' : ""}</strong>
                  <span>${n.mapel || "Umum"} · ${new Date(n.diubah_pada).toLocaleDateString("id-ID")}</span>
                  <p class="muted" style="font-size:11px;white-space:pre-line;">${n.isi}</p>
                </div>
                <button class="text-button" data-del-note="${n.id}" style="color:var(--red);">Hapus</button>
              </div>`
              )
              .join("")}
          </div>
        </div>
        <div class="panel">
          <h2>Tulis catatan baru</h2>
          <form class="tm-form" id="note-form" style="margin-top:12px;">
            <div class="tm-field"><label>Judul catatan</label><input class="tm-input" name="judul" required placeholder="Contoh: Rangkuman Bab 3" /></div>
            <div class="tm-field"><label>Mapel / Matkul</label><input class="tm-input" name="mapel" placeholder="Contoh: Struktur Data" /></div>
            <div class="tm-field"><label>Isi catatan</label><textarea class="tm-textarea" name="isi" required placeholder="Tulis poin-poin penting..."></textarea></div>
            <button class="button button-primary button-full" type="submit">Simpan catatan</button>
          </form>
        </div>
      </div>
    `;
  } else if (activeTab === "ai") {
    const tingkatDefault = profile?.pengaturan?.tingkat_ai || "standar";
    tabBody = `
      <div class="dashboard-grid">
        <div class="panel">
          <div class="panel-heading"><div><h2>Asisten AI (Ringkasan, Kuis, Tanya Materi, Flashcard)</h2><p>Sisa kuota hari ini: <strong>${quota} dari 10</strong> permintaan.</p></div></div>
          <form class="tm-form" id="ai-form" style="margin-top:12px;">
            <div class="tm-row-2">
              <div class="tm-field">
                <label>Mode AI</label>
                <select class="tm-input" name="jenis">
                  <option value="ringkasan">AI Summarizer (Ringkas Materi)</option>
                  <option value="kuis">Kuis Latihan AI + Pembahasan</option>
                  <option value="tanya_materi">Tanya Materi Bertahap</option>
                  <option value="flashcard">Buat Flashcard Otomatis</option>
                </select>
              </div>
              <div class="tm-field">
                <label>Gaya bahasa</label>
                <select class="tm-input" name="tingkat">
                  <option value="sederhana" ${tingkatDefault === "sederhana" ? "selected" : ""}>Sederhana</option>
                  <option value="standar" ${tingkatDefault === "standar" ? "selected" : ""}>Standar</option>
                  <option value="mendalam" ${tingkatDefault === "mendalam" ? "selected" : ""}>Mendalam</option>
                </select>
              </div>
            </div>
            <div class="tm-field"><label>Topik / Pertanyaan</label><input class="tm-input" name="judul" placeholder="Contoh: Perbedaan Stack dan Queue" /></div>
            <div class="tm-field"><label>Tempel materi atau unggah file (PDF / Word / TXT / Audio / Video)</label><textarea class="tm-textarea" name="teks" placeholder="Tempel teks materi kuliah/pelajaran di sini..."></textarea></div>
            <div class="tm-field"><input class="tm-input" type="file" name="file" accept=".pdf,.doc,.docx,.txt,.md,.mp3,.mp4,.wav,.m4a,.webm" /></div>
            <div class="tm-field"><label>Tautan YouTube (opsional)</label><input class="tm-input" name="youtube" placeholder="https://youtu.be/..." /></div>
            <button class="button button-primary button-full" type="submit" id="ai-submit-btn">Proses dengan AI</button>
          </form>
        </div>
        <div class="panel" id="ai-result-panel">
          <div class="panel-heading"><div><h2>Hasil AI</h2><p>Setiap keluaran AI diberi label transparan.</p></div><span class="tm-badge ai">Dibuat AI</span></div>
          <div id="ai-output" style="margin-top:12px;font-size:11px;line-height:1.6;white-space:pre-line;color:var(--text);">
            ${st.ai_jobs[0]?.hasil || "Hasil ringkasan, soal kuis, atau pembahasan materi akan tampil di sini."}
          </div>
          <div class="tm-alert" style="margin-top:14px;">Label: <strong>Dibuat AI</strong> — periksa ulang kebenarannya terhadap buku ajar atau catatan dosen/guru.</div>
          <div style="display:flex;gap:8px;margin-top:12px;" id="ai-save-actions"></div>
        </div>
      </div>
    `;
  } else if (activeTab === "flashcards") {
    const dueCards = st.flashcards.filter((c) => new Date(c.jadwal_ulang).getTime() <= Date.now());
    const currentCard = dueCards[0] || st.flashcards[0];

    tabBody = `
      <div class="dashboard-grid">
        <div class="panel">
          <div class="panel-heading"><div><h2>Latihan Flashcard (Spaced Repetition)</h2><p>${dueCards.length} kartu jatuh tempo hari ini dari total ${st.flashcards.length} kartu.</p></div></div>
          ${
            currentCard
              ? `
            <div class="tm-flashcard" id="fc-box" style="margin-top:14px;">
              <span class="tm-badge">${currentCard.dibuat_ai ? "Dibuat AI · " : ""}Interval ${currentCard.interval_hari} hari</span>
              <strong style="font-size:14px;" id="fc-text">${currentCard.depan}</strong>
              <small class="muted-small" id="fc-hint">Klik kartu untuk melihat jawaban</small>
            </div>
            <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;">
              <button class="button button-secondary" data-fc-rate="1">Ulangi (1 hari)</button>
              <button class="button button-secondary" data-fc-rate="3">Lumayan</button>
              <button class="button button-primary" data-fc-rate="5">Mudah</button>
            </div>
          `
              : `<p class="muted-small" style="padding-top:12px;">Belum ada flashcard.</p>`
          }
        </div>
        <div class="panel">
          <h2>Tambah kartu hafalan</h2>
          <form class="tm-form" id="fc-form" style="margin-top:12px;">
            <div class="tm-field"><label>Sisi depan (Pertanyaan / Istilah)</label><input class="tm-input" name="depan" required placeholder="Contoh: Apa itu Normalisasi 3NF?" /></div>
            <div class="tm-field"><label>Sisi belakang (Jawaban / Definisi)</label><textarea class="tm-textarea" name="belakang" required placeholder="Tulis jawaban ringkas..."></textarea></div>
            <button class="button button-primary button-full" type="submit">Tambah kartu</button>
          </form>
        </div>
      </div>
    `;
  } else if (activeTab === "schedule") {
    const dayNames = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
    tabBody = `
      <div class="dashboard-grid">
        <div class="panel">
          <h2>Jadwal mingguan & Ujian</h2>
          <div class="task-list">
            ${st.schedules
              .map(
                (s) => `<div class="task-row"><div><strong>${dayNames[s.hari]} · ${s.mapel}</strong><div class="muted-small">${s.jam_mulai} – ${s.jam_selesai} · ${s.ruang || "-"}</div></div><button class="text-button" data-del-sch="${s.id}" style="color:var(--red);">Hapus</button></div>`
              )
              .join("")}
          </div>
          <form class="tm-form" id="sch-form" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
            <div class="tm-row-2">
              <div class="tm-field"><label>Hari</label><select class="tm-input" name="hari">${[1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}">${dayNames[d]}</option>`).join("")}</select></div>
              <div class="tm-field"><label>Mapel / Matkul</label><input class="tm-input" name="mapel" required placeholder="Nama mapel" /></div>
            </div>
            <div class="tm-row-2">
              <div class="tm-field"><label>Jam mulai</label><input class="tm-input" type="time" name="jam_mulai" value="08:00" required /></div>
              <div class="tm-field"><label>Jam selesai</label><input class="tm-input" type="time" name="jam_selesai" value="09:40" required /></div>
            </div>
            <div class="tm-field"><label>Ruang / Pengajar</label><input class="tm-input" name="ruang" placeholder="Contoh: Lab 1 / Pak Budi" /></div>
            <button class="button button-secondary button-full" type="submit">＋ Tambah jadwal</button>
          </form>
        </div>

        <div class="panel">
          <h2>Rencana belajar ujian (R3)</h2>
          <p class="muted" style="font-size:10px;margin-bottom:12px;">Catat tanggal ujian dan bab materi untuk membuat jadwal belajar harian otomatis.</p>
          <form class="tm-form" id="exam-form">
            <div class="tm-row-2">
              <div class="tm-field"><label>Mapel / Matkul</label><input class="tm-input" name="mapel" required placeholder="Contoh: Pemrograman Dasar" /></div>
              <div class="tm-field"><label>Tanggal ujian</label><input class="tm-input" type="date" name="tanggal" required /></div>
            </div>
            <div class="tm-field"><label>Daftar bab / topik materi (pisahkan koma)</label><input class="tm-input" name="materi" required placeholder="Array, Linked List, Stack, Queue" /></div>
            <button class="button button-primary button-full" type="submit">Susun rencana belajar harian</button>
          </form>
          <div class="task-list">
            ${(st.study_plans || [])
              .map(
                (p) => `<div class="task-row"><div><strong>${p.tanggal}: ${p.mapel}</strong><div class="muted-small">Fokus topik: ${p.topik}</div></div></div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  } else if (activeTab === "grades") {
    const showIpk = Boolean(profile?.pengaturan?.simulasi_ipk);
    const grouped = st.grades.reduce((acc, g) => {
      acc[g.mapel] = acc[g.mapel] || { sks: g.sks || 2, items: [] };
      acc[g.mapel].items.push(g);
      return acc;
    }, {});

    let totalSks = 0;
    let totalBobotMutu = 0;
    const summaryRows = Object.entries(grouped).map(([mapel, info]) => {
      const sumW = info.items.reduce((a, b) => a + Number(b.bobot), 0);
      const finalScore = sumW ? info.items.reduce((a, b) => a + Number(b.nilai) * Number(b.bobot), 0) / sumW : 0;
      const mutu = nilaiKeMutu(finalScore);
      totalSks += Number(info.sks);
      totalBobotMutu += mutu * Number(info.sks);
      return { mapel, sks: info.sks, finalScore: finalScore.toFixed(2), mutu: mutu.toFixed(2) };
    });
    const ipk = totalSks ? (totalBobotMutu / totalSks).toFixed(2) : "0.00";

    tabBody = `
      <div class="dashboard-grid">
        <div class="panel">
          <div class="panel-heading">
            <div><h2>Pencatat nilai & simulasi IPK (R3)</h2><p>Skala penilaian 0–100 ${showIpk ? `· Simulasi IPK: <strong>${ipk} / 4.00</strong>` : "(Aktifkan simulasi IPK di Pengaturan)"}</p></div>
          </div>
          <table class="tm-table">
            <thead><tr><th>Mapel / Matkul</th><th>SKS</th><th>Nilai Akhir</th><th>Mutu (4.0)</th></tr></thead>
            <tbody>
              ${summaryRows.map((r) => `<tr><td>${r.mapel}</td><td>${r.sks}</td><td>${r.finalScore}</td><td>${r.mutu}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
        <div class="panel">
          <h2>Input komponen nilai</h2>
          <form class="tm-form" id="grade-form" style="margin-top:12px;">
            <div class="tm-field"><label>Mapel / Matkul</label><input class="tm-input" name="mapel" required placeholder="Contoh: Pemrograman Dasar" /></div>
            <div class="tm-row-2">
              <div class="tm-field"><label>Komponen (UTS/UAS/Tugas)</label><input class="tm-input" name="komponen" required placeholder="UTS" /></div>
              <div class="tm-field"><label>SKS (opsional)</label><input class="tm-input" type="number" name="sks" min="1" max="10" value="3" /></div>
            </div>
            <div class="tm-row-2">
              <div class="tm-field"><label>Nilai (0–100)</label><input class="tm-input" type="number" name="nilai" min="0" max="100" step="0.1" required /></div>
              <div class="tm-field"><label>Bobot (%)</label><input class="tm-input" type="number" name="bobot" min="1" max="100" value="30" required /></div>
            </div>
            <button class="button button-primary button-full" type="submit">Simpan nilai</button>
          </form>
        </div>
      </div>
    `;
  } else if (activeTab === "converter") {
    tabBody = `
      <div class="panel" style="max-width:560px;">
        <div class="muted-small">UTILITAS PENGUMPULAN TUGAS (R3)</div>
        <h2 style="margin:6px 0;">Konverter Gambar / Teks ke PDF Siap Kumpul</h2>
        <p class="muted" style="font-size:11px;margin-bottom:14px;">Gabungkan foto catatan atau teks laporan menjadi dokumen siap cetak/simpan sebagai PDF langsung di browser.</p>
        <div class="tm-form">
          <div class="tm-field"><label>Judul dokumen</label><input class="tm-input" id="conv-title" placeholder="Contoh: Tugas_Pemrograman_Fatah" /></div>
          <div class="tm-field"><label>Pilih gambar (JPG/PNG) atau file teks</label><input class="tm-input" type="file" id="conv-files" multiple accept="image/*,.txt,.md" /></div>
          <div class="tm-field"><label>Tambahan teks pengantar (opsional)</label><textarea class="tm-textarea" id="conv-text" placeholder="Nama, NIM/NIS, Kelas..."></textarea></div>
          <button class="button button-primary" id="btn-convert-pdf">Ekspor ke PDF (Print / Save PDF)</button>
        </div>
      </div>
    `;
  }

  root.innerHTML = `
    <div class="page-heading"><div><h1>Ruang belajar</h1><p class="muted">Bangun kebiasaan belajar yang konsisten.</p></div></div>
    ${renderTabs()}
    ${tabBody}
  `;

  root.querySelectorAll("[data-ltab]").forEach((btn) =>
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.ltab;
      renderLearning(root, { profile });
    })
  );

  root.querySelector("#timer-task")?.addEventListener("change", (e) => {
    selectedTaskId = e.target.value;
  });
  root.querySelector("#btn-timer-toggle")?.addEventListener("click", () => {
    if (timerRunning) {
      clearInterval(timerInterval);
      timerRunning = false;
      renderLearning(root, { profile });
    } else {
      timerRunning = true;
      renderLearning(root, { profile });
      timerInterval = setInterval(async () => {
        timerSeconds--;
        const clockEl = document.querySelector("#pomodoro-clock");
        if (clockEl) clockEl.textContent = formatClock(Math.max(0, timerSeconds));
        if (timerSeconds <= 0) {
          clearInterval(timerInterval);
          timerRunning = false;
          timerSeconds = focusDefault;
          await recordFocusSession({ task_id: selectedTaskId || null, durasiDetik: focusDefault });
          showToast("Sesi fokus selesai dan tercatat di statistik!");
          renderLearning(root, { profile });
        }
      }, 1000);
    }
  });
  root.querySelector("#btn-timer-reset")?.addEventListener("click", () => {
    clearInterval(timerInterval);
    timerRunning = false;
    timerSeconds = focusDefault;
    renderLearning(root, { profile });
  });
  root.querySelector("#btn-timer-complete")?.addEventListener("click", async () => {
    const elapsed = Math.max(60, focusDefault - timerSeconds);
    clearInterval(timerInterval);
    timerRunning = false;
    timerSeconds = focusDefault;
    await recordFocusSession({ task_id: selectedTaskId || null, durasiDetik: elapsed });
    showToast("Sesi fokus dicatat ke statistik mingguan.");
    renderLearning(root, { profile });
  });

  root.querySelector("#note-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cur = getLocalState();
    cur.notes.unshift({
      id: crypto.randomUUID(),
      mapel: fd.get("mapel").trim() || "Umum",
      judul: fd.get("judul").trim(),
      isi: fd.get("isi").trim(),
      dibuat_ai: false,
      diubah_pada: new Date().toISOString(),
    });
    saveLocalState(cur);
    showToast("Catatan tersimpan.");
    renderLearning(root, { profile });
  });
  root.querySelectorAll("[data-del-note]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const cur = getLocalState();
      cur.notes = cur.notes.filter((n) => n.id !== btn.dataset.delNote);
      saveLocalState(cur);
      renderLearning(root, { profile });
    })
  );

  root.querySelector("#ai-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const submitBtn = root.querySelector("#ai-submit-btn");
    submitBtn.disabled = true;
    submitBtn.textContent = "Memproses...";
    try {
      const youtube = fd.get("youtube")?.trim() || "";
      const judulWithYt = youtube ? `${fd.get("judul")} ${youtube}` : fd.get("judul");
      const res = await runAiTask({
        jenis: fd.get("jenis"),
        tingkat: fd.get("tingkat"),
        judul: judulWithYt,
        teks: fd.get("teks"),
        file: fd.get("file")?.size ? fd.get("file") : null,
      });
      root.querySelector("#ai-output").textContent = res.hasil;
      const actBox = root.querySelector("#ai-save-actions");
      actBox.innerHTML = `<button class="button button-secondary" id="save-ai-note">Simpan ke Catatan</button>`;
      if (res.flashcards?.length) {
        actBox.innerHTML += `<button class="button button-primary" id="save-ai-cards">Simpan ${res.flashcards.length} Flashcard</button>`;
      }
      actBox.querySelector("#save-ai-note")?.addEventListener("click", () => {
        const cur = getLocalState();
        cur.notes.unshift({
          id: crypto.randomUUID(),
          mapel: "Ringkasan AI",
          judul: fd.get("judul") || "Hasil Ringkasan AI",
          isi: res.hasil,
          dibuat_ai: true,
          diubah_pada: new Date().toISOString(),
        });
        saveLocalState(cur);
        showToast("Disimpan ke catatan dengan label Dibuat AI.");
      });
      actBox.querySelector("#save-ai-cards")?.addEventListener("click", () => {
        const cur = getLocalState();
        res.flashcards.forEach((c) => {
          cur.flashcards.unshift({
            id: crypto.randomUUID(),
            deck_id: cur.flashcard_decks[0]?.id || "deck-1",
            depan: c.depan,
            belakang: c.belakang,
            tingkat_hafal: 0,
            faktor_mudah: 2.5,
            interval_hari: 0,
            pengulangan: 0,
            jadwal_ulang: new Date().toISOString(),
            dibuat_ai: true,
          });
        });
        saveLocalState(cur);
        showToast(`${res.flashcards.length} flashcard ditambahkan.`);
      });
    } catch (err) {
      showToast(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Proses dengan AI";
    }
  });

  let flipped = false;
  const dueCards = st.flashcards.filter((c) => new Date(c.jadwal_ulang).getTime() <= Date.now());
  const currentCard = dueCards[0] || st.flashcards[0];
  root.querySelector("#fc-box")?.addEventListener("click", () => {
    if (!currentCard) return;
    flipped = !flipped;
    root.querySelector("#fc-text").textContent = flipped ? currentCard.belakang : currentCard.depan;
    root.querySelector("#fc-hint").textContent = flipped ? "Jawaban" : "Klik kartu untuk melihat jawaban";
  });
  root.querySelectorAll("[data-fc-rate]").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (!currentCard) return;
      reviewFlashcard(currentCard.id, Number(btn.dataset.fcRate));
      showToast("Jadwal ulang flashcard diperbarui.");
      renderLearning(root, { profile });
    })
  );
  root.querySelector("#fc-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cur = getLocalState();
    cur.flashcards.unshift({
      id: crypto.randomUUID(),
      deck_id: cur.flashcard_decks[0]?.id || "deck-1",
      depan: fd.get("depan").trim(),
      belakang: fd.get("belakang").trim(),
      tingkat_hafal: 0,
      faktor_mudah: 2.5,
      interval_hari: 0,
      pengulangan: 0,
      jadwal_ulang: new Date().toISOString(),
      dibuat_ai: false,
    });
    saveLocalState(cur);
    showToast("Flashcard ditambahkan.");
    renderLearning(root, { profile });
  });

  root.querySelector("#sch-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cur = getLocalState();
    cur.schedules.push({
      id: crypto.randomUUID(),
      hari: Number(fd.get("hari")),
      mapel: fd.get("mapel").trim(),
      jam_mulai: fd.get("jam_mulai"),
      jam_selesai: fd.get("jam_selesai"),
      ruang: fd.get("ruang").trim(),
    });
    saveLocalState(cur);
    showToast("Jadwal ditambahkan.");
    renderLearning(root, { profile });
  });
  root.querySelectorAll("[data-del-sch]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const cur = getLocalState();
      cur.schedules = cur.schedules.filter((s) => s.id !== btn.dataset.delSch);
      saveLocalState(cur);
      renderLearning(root, { profile });
    })
  );
  root.querySelector("#exam-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const mapel = fd.get("mapel").trim();
    const examDate = new Date(fd.get("tanggal"));
    const topics = fd.get("materi").split(",").map((x) => x.trim()).filter(Boolean);
    const cur = getLocalState();
    cur.exams.push({
      id: crypto.randomUUID(),
      mapel,
      jenis: "uts",
      tanggal: examDate.toISOString(),
      materi: topics.join(", "),
    });
    topics.forEach((topik, idx) => {
      const d = new Date(Date.now() + (idx + 1) * 86400000);
      cur.study_plans.push({
        tanggal: d.toLocaleDateString("id-ID", { day: "numeric", month: "short" }),
        mapel,
        topik,
      });
    });
    saveLocalState(cur);
    showToast(`Rencana belajar harian untuk ${topics.length} materi berhasil disusun.`);
    renderLearning(root, { profile });
  });

  root.querySelector("#grade-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const mapel = fd.get("mapel").trim();
    const sks = Number(fd.get("sks")) || 2;
    await ensureSubject(mapel, sks);
    const cur = getLocalState();
    cur.grades.push({
      id: crypto.randomUUID(),
      mapel,
      sks,
      komponen: fd.get("komponen").trim(),
      nilai: Number(fd.get("nilai")),
      bobot: Number(fd.get("bobot")),
      semester: profile?.kelas_semester || "Semester 1",
    });
    saveLocalState(cur);
    showToast("Nilai berhasil dicatat.");
    renderLearning(root, { profile });
  });

  root.querySelector("#btn-convert-pdf")?.addEventListener("click", async () => {
    const title = root.querySelector("#conv-title").value.trim() || "Dokumen_TaskMate";
    const text = root.querySelector("#conv-text").value;
    const files = [...(root.querySelector("#conv-files").files || [])];
    const win = window.open("", "_blank");
    if (!win) return showToast("Izinkan pop-up browser untuk ekspor PDF.");
    let imagesHtml = "";
    for (const f of files) {
      if (f.type.startsWith("image/")) {
        const url = URL.createObjectURL(f);
        imagesHtml += `<div style="margin:14px 0;"><img src="${url}" style="max-width:100%;border:1px solid #ddd;" /></div>`;
      } else {
        const txt = await f.text();
        imagesHtml += `<pre style="white-space:pre-wrap;font-family:sans-serif;">${txt}</pre>`;
      }
    }
    win.document.write(`<html><head><title>${title}</title></head><body style="font-family:sans-serif;padding:24px;"><h2>${title}</h2><p style="white-space:pre-line;">${text}</p>${imagesHtml}<script>setTimeout(()=>window.print(),400)</script></body></html>`);
    win.document.close();
  });
}
