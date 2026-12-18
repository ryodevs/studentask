import {
  getAllTasks,
  getLocalState,
  updateTaskStatus,
  computeTaskProgress,
  isTaskOverdue,
  computeSmartPriorityScore,
  calculateStudyStreak,
  updateStreak,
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
  updateStreak();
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

  root.innerHTML = `
    <section class="stats-grid">
      <article class="stat-card"><div class="stat-top"><span>Total tugas aktif</span><span class="stat-icon violet">▤</span></div><strong class="stat-number">${pending.length + overdue.length}</strong><div class="stat-foot"><span class="trend positive">${tasks.length} total</span><span>termasuk tugas kelas</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Selesai</span><span class="stat-icon green">${icons.check(14)}</span></div><strong class="stat-number">${completed.length}</strong><div class="stat-foot"><span class="trend positive">${pctDone}%</span><span>dari total tugas</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Perlu perhatian</span><span class="stat-icon amber">◷</span></div><strong class="stat-number">${nearDeadline.length}</strong><div class="stat-foot"><span class="trend warning">Mendekati 48 jam</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Terlambat</span><span class="stat-icon red">!</span></div><strong class="stat-number">${overdue.length}</strong><div class="stat-foot"><span class="trend neutral">${overdue.length ? "Segera selesaikan" : "Aman terkendali"}</span></div></article>
      <article class="stat-card" style="background:var(--accent);color:#fff;"><div class="stat-top"><span>Study Streak</span><span class="stat-icon" style="color:#fff;">🔥</span></div><strong class="stat-number">${getLocalState().streak || 0}</strong><div class="stat-foot"><span class="trend positive">Hari berturut-turut</span><span>semangat terus!</span></div></article>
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
      </div>

      <div class="right-column">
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
