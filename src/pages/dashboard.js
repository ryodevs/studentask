import {
  getAllTasks,
  getLocalState,
  updateTaskStatus,
  computeTaskProgress,
  isTaskOverdue,
  computeSmartPriorityScore,
  calculateStudyStreak,
} from "../services/store.js";
import { icons } from "../components/icons.js";
import { showToast } from "../components/toast.js";

function formatDeadline(iso) {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const tmr = new Date(now.getTime() + 86400000);
  const isTmr = d.toDateString() === tmr.toDateString();
  const hhmm = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  if (isToday) return `Hari ini · ${hhmm}`;
  if (isTmr) return `Besok · ${hhmm}`;
  return `${d.toLocaleDateString("id-ID", { day: "numeric", month: "short" })} · ${hhmm}`;
}

export async function renderDashboard(root, { profile, onRefresh } = {}) {
  const tasks = await getAllTasks();
  const st = getLocalState();

  const completed = tasks.filter((t) => t.status === "selesai");
  const overdue = tasks.filter((t) => isTaskOverdue(t));
  const pending = tasks.filter((t) => t.status !== "selesai" && !isTaskOverdue(t));
  const nearDeadline = pending.filter(
    (t) => new Date(t.deadline).getTime() - Date.now() <= 48 * 3600 * 1000
  );

  const smartQueue = [...pending, ...overdue]
    .map((t) => ({ ...t, smartScore: computeSmartPriorityScore(t) }))
    .sort((a, b) => b.smartScore - a.smartScore)
    .slice(0, 4);

  const pctDone = tasks.length ? ((completed.length / tasks.length) * 100).toFixed(1).replace(".", ",") : "0";
  const firstName = (profile?.nama || "Fatah").split(" ")[0];
  const todayLabel = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).toUpperCase();

  const isoDay = new Date().getDay() === 0 ? 7 : new Date().getDay();
  const todaySchedules = (st.schedules || []).filter((s) => Number(s.hari) === isoDay);

  const upcomingExams = (st.exams || [])
    .filter((e) => new Date(e.tanggal).getTime() >= Date.now())
    .sort((a, b) => new Date(a.tanggal) - new Date(b.tanggal));

  const focusSeconds = (st.study_sessions || []).reduce((acc, s) => acc + (s.durasi || 0), 0);
  const focusHours = +(focusSeconds / 3600).toFixed(1);
  const targetHours = profile?.pengaturan?.target_fokus_jam || 10;
  const streak = calculateStudyStreak(st.study_sessions);
  const showBadges = profile?.pengaturan?.lencana !== false;

  root.innerHTML = `
    <section class="welcome-row">
      <div><h1>Selamat datang, ${firstName} <span class="wave">${icons.star(16)}</span></h1><p class="muted">${todayLabel} · Satu langkah kecil hari ini tetap membawa progres.</p></div>
      <button class="button button-primary" data-action="quick-add"><span>＋</span> Tambah tugas</button>
    </section>

    <section class="stats-grid">
      <article class="stat-card"><div class="stat-top"><span>Total tugas aktif</span><span class="stat-icon violet">▤</span></div><strong class="stat-number">${pending.length + overdue.length}</strong><div class="stat-foot"><span class="trend positive">${tasks.length} total</span><span>termasuk tugas kelas</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Selesai</span><span class="stat-icon green">${icons.check(14)}</span></div><strong class="stat-number">${completed.length}</strong><div class="stat-foot"><span class="trend positive">${pctDone}%</span><span>dari total tugas</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Perlu perhatian</span><span class="stat-icon amber">◷</span></div><strong class="stat-number">${nearDeadline.length}</strong><div class="stat-foot"><span class="trend warning">Mendekati 48 jam</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Terlambat</span><span class="stat-icon red">!</span></div><strong class="stat-number">${overdue.length}</strong><div class="stat-foot"><span class="trend neutral">${overdue.length ? "Segera selesaikan" : "Aman terkendali"}</span></div></article>
    </section>

    <section class="dashboard-grid">
      <div style="display:grid;gap:16px;align-content:start;">
        <div class="panel task-panel">
          <div class="panel-heading"><div><h2>Urutan pengerjaan disarankan</h2><p>Diurutkan otomatis dari deadline, bobot, dan estimasi durasi.</p></div><button class="text-button" data-nav="tasks">Lihat semua <span>→</span></button></div>
          <div class="task-list">${
            smartQueue.length
              ? smartQueue
                  .map((task) => {
                    const prog = computeTaskProgress(task);
                    const tone = isTaskOverdue(task) || task.prioritas === "tinggi" ? "red" : task.prioritas === "sedang" ? "amber" : "green";
                    const tag = isTaskOverdue(task) ? "Terlambat" : task.prioritas === "tinggi" ? "Prioritas tinggi" : task.prioritas === "sedang" ? "Sedang" : "Rendah";
                    return `
                    <article class="task-row">
                      <button class="task-check ${task.status === "selesai" ? "checked" : ""}" aria-label="Tandai tugas selesai" data-toggle-task="${task.id}">${task.status === "selesai" ? icons.check(10) : ""}</button>
                      <div class="task-main"><strong>${task.judul}</strong><span>${task.mapel || "Umum"} · Skor prioritas ${task.smartScore}</span><div class="task-progress"><span style="width:${prog}%"></span></div></div>
                      <div class="task-meta"><span class="priority ${tone}">${tag}</span><small>◷ ${formatDeadline(task.deadline)}</small></div>
                    </article>`;
                  })
                  .join("")
              : `<p class="muted" style="font-size:11px;padding-top:12px;">Semua tugas sudah selesai.</p>`
          }
          </div>
          <div class="panel-footer"><span class="muted-small">Ringkasan harian: ${nearDeadline.length} mendekati deadline, ${overdue.length} terlambat</span><button class="text-button" data-nav="tasks">Buka daftar tugas →</button></div>
        </div>

        <div class="panel">
          <div class="panel-heading"><div><h2>Jadwal hari ini & ujian terdekat</h2><p>Agenda akademik dan hitung mundur evaluasi.</p></div><button class="text-button" data-nav="learning">Kelola jadwal →</button></div>
          <div class="task-list">
            ${
              todaySchedules.length
                ? todaySchedules
                    .map(
                      (s) => `<div class="task-row"><div><strong>${s.mapel}</strong><div class="muted-small">${s.jam_mulai} – ${s.jam_selesai} · ${s.ruang || "Ruang belum diisi"}</div></div></div>`
                    )
                    .join("")
                : `<p class="muted-small" style="padding-top:10px;">Tidak ada jadwal pelajaran/kuliah tercatat untuk hari ini.</p>`
            }
            ${upcomingExams
              .slice(0, 2)
              .map((ex) => {
                const daysLeft = Math.max(0, Math.ceil((new Date(ex.tanggal) - Date.now()) / 86400000));
                return `<div class="task-row"><div class="task-main"><strong>Ujian ${ex.jenis.toUpperCase()}: ${ex.mapel}</strong><span>${ex.materi || ""}</span></div><span class="priority amber">H-${daysLeft}</span></div>`;
              })
              .join("")}
          </div>
        </div>
      </div>

      <div class="right-column">
        <div class="panel focus-panel">
          <div class="panel-heading"><div><h2>Fokus & target mingguan</h2><p>${focusHours} / ${targetHours} jam · Streak ${streak} hari</p></div><span class="stat-icon violet">◷</span></div>
          <div class="focus-clock">${profile?.pengaturan?.fokus_menit || 25 < 10 ? '0' + (profile?.pengaturan?.fokus_menit || 25) : profile?.pengaturan?.fokus_menit || 25}<span>:</span>00</div><!-- taste-skill-ignore -->
          <div class="focus-caption">SIAP UNTUK MEMULAI SESI?</div>
          <button class="button button-primary button-full" data-nav="learning">Mulai fokus <span>→</span></button>
          ${
            showBadges
              ? `<div class="focus-note"><span>${icons.star(12)}</span> Lencana aktif: ${completed.length >= 5 ? "Penuntas Handal" : "Langkah Awal"} · ${streak >= 3 ? "Konsisten 3+ Hari" : "Bangun Streak"}</div>`
              : `<div class="focus-note"><span>${icons.star(12)}</span> Fokus singkat lebih baik daripada menunda.</div>`
          }
        </div>

        <div class="panel deadline-panel">
          <div class="panel-heading"><div><h2>Deadline terdekat</h2><p>Jangan sampai terlewat.</p></div><span class="mini-link">7 hari</span></div>
          ${[...overdue, ...pending]
            .slice(0, 3)
            .map((t) => {
              const d = new Date(t.deadline);
              const day = d.getDate();
              const mon = d.toLocaleDateString("id-ID", { month: "short" }).toUpperCase();
              return `<div class="deadline-item"><span class="deadline-date"><strong>${day}</strong><small>${mon}</small></span><div><strong>${t.judul}</strong><small>${t.mapel || "Umum"}</small></div><span class="deadline-time">${isTaskOverdue(t) ? "Terlambat" : formatDeadline(t.deadline).split(" · ")[0]}</span></div>`;
            })
            .join("")}
        </div>
      </div>
    </section>
  `;

  root.querySelectorAll("[data-toggle-task]").forEach((button) =>
    button.addEventListener("click", async () => {
      const id = button.dataset.toggleTask;
      const target = tasks.find((t) => t.id === id);
      const nextStatus = target?.status === "selesai" ? "belum_selesai" : "selesai";
      await updateTaskStatus(id, nextStatus);
      showToast(nextStatus === "selesai" ? "Tugas ditandai selesai." : "Status tugas dikembalikan.");
      if (onRefresh) onRefresh();
    })
  );
}
