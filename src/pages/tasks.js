import {
  getAllTasks,
  getSubjects,
  saveTask,
  updateTaskStatus,
  deleteTask,
  toggleSubtask,
  addSubtask,
  addAttachment,
  computeTaskProgress,
  isTaskOverdue,
  checkDeadlineConflict,
  suggestWorkDays,
} from "../services/store.js";
import { icons } from "../components/icons.js";
import { openModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";

let viewMode = "list";
let statusFilter = "all";
let subjectFilter = "all";
let priorityFilter = "all";
let sortBy = "deadline";
let searchQuery = "";

export async function openQuickTaskModal(onSaved) {
  openModal({
    title: "Tambah Tugas Cepat",
    bodyHtml: `
      <form id="quick-task-form" style="display:grid;gap:12px;">
        <input class="tm-input" name="judul" required autofocus placeholder="Apa yang ingin dikerjakan?" />
        <button class="button button-primary" type="submit">Tambah</button>
      </form>
    `,
    onMount: (body, close) => {
      body.querySelector("#quick-task-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = e.currentTarget.judul.value;
        
        // Simple NLP parsing
        let judul = input;
        let prioritas = "sedang";
        let deadline = new Date(Date.now() + 24 * 3600 * 1000); // default 24h

        if (input.toLowerCase().includes("tinggi") || input.toLowerCase().includes("urgent")) prioritas = "tinggi";
        if (input.toLowerCase().includes("rendah")) prioritas = "rendah";
        
        // Basic date parsing for "besok", "lusa"
        if (input.toLowerCase().includes("besok")) deadline = new Date(Date.now() + 24 * 3600 * 1000);
        if (input.toLowerCase().includes("lusa")) deadline = new Date(Date.now() + 48 * 3600 * 1000);
        
        await saveTask({ 
          judul, 
          prioritas, 
          status: "belum_selesai",
          deadline: deadline.toISOString()
        });
        close();
        showToast("Tugas ditambahkan dengan AI parsing.");
        if (onSaved) onSaved();
      });
    },
  });
}

export async function openTaskFormModal(existingTask = null, onSaved = null, defaultClassId = null) {
  const subjects = await getSubjects();
  const defaultDl = existingTask?.deadline
    ? new Date(existingTask.deadline).toISOString().slice(0, 16)
    : new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16);

  openModal({
    eyebrow: defaultClassId ? "TUGAS KELAS" : "MANAJEMEN TUGAS",
    title: existingTask ? "Ubah tugas" : "Tambah tugas baru",
    bodyHtml: `
      <form class="tm-form" id="task-form">
        <div class="tm-field">
          <label>Judul tugas</label>
          <input class="tm-input" name="judul" required value="${existingTask?.judul || ""}" placeholder="Contoh: Laporan praktikum struktur data" />
        </div>
        <div class="tm-row-2">
          <div class="tm-field">
            <label>Mapel / Matkul</label>
            <input class="tm-input" name="mapel" list="mapel-options" value="${existingTask?.mapel || ""}" placeholder="Pilih atau ketik mapel" />
            <datalist id="mapel-options">${subjects.map((s) => `<option value="${s.nama}">`).join("")}</datalist>
          </div>
          <div class="tm-field">
            <label>Jenis tugas</label>
            <select class="tm-input" name="jenis">
              ${["pr", "ujian", "kuis", "laporan", "proyek"]
                .map((j) => `<option value="${j}" ${existingTask?.jenis === j ? "selected" : ""}>${j.toUpperCase()}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="tm-row-2">
          <div class="tm-field">
            <label>Deadline</label>
            <input class="tm-input" type="datetime-local" name="deadline" id="tf-deadline" required value="${defaultDl}" />
          </div>
          <div class="tm-field">
            <label>Prioritas</label>
            <select class="tm-input" name="prioritas">
              <option value="rendah" ${existingTask?.prioritas === "rendah" ? "selected" : ""}>Rendah</option>
              <option value="sedang" ${!existingTask || existingTask?.prioritas === "sedang" ? "selected" : ""}>Sedang</option>
              <option value="tinggi" ${existingTask?.prioritas === "tinggi" ? "selected" : ""}>Tinggi</option>
            </select>
          </div>
        </div>
        <div id="conflict-box"></div>
        <div class="tm-row-2">
          <div class="tm-field">
            <label>Estimasi durasi (menit)</label>
            <input class="tm-input" type="number" name="estimasi_durasi_menit" min="5" value="${existingTask?.estimasi_durasi_menit || 45}" />
          </div>
          <div class="tm-field">
            <label>Bobot nilai (1–10) & Pengulangan</label>
            <div style="display:flex;gap:6px;">
              <input class="tm-input" type="number" name="bobot" min="1" max="10" value="${existingTask?.bobot || 5}" />
              <select class="tm-input" name="ulang">
                <option value="">Sekali</option>
                <option value="harian" ${existingTask?.ulang === "harian" ? "selected" : ""}>Harian</option>
                <option value="mingguan" ${existingTask?.ulang === "mingguan" ? "selected" : ""}>Mingguan</option>
              </select>
            </div>
          </div>
        </div>
        <div class="tm-field">
          <label>Deskripsi / catatan</label>
          <textarea class="tm-textarea" name="deskripsi" placeholder="Detail instruksi atau materi...">${existingTask?.deskripsi || ""}</textarea>
        </div>
        <button class="button button-primary button-full" type="submit">${existingTask ? "Simpan perubahan" : "Simpan tugas"}</button>
      </form>
    `,
    onMount: (body, close) => {
      const dlInput = body.querySelector("#tf-deadline");
      const conflictBox = body.querySelector("#conflict-box");

      const runConflictCheck = async () => {
        if (!dlInput.value) return;
        const iso = new Date(dlInput.value).toISOString();
        const conflicts = await checkDeadlineConflict(iso, existingTask?.id || null);
        if (conflicts.length) {
          const suggestions = await suggestWorkDays(iso);
          const bestDay = suggestions[0]?.hari || "";
          conflictBox.innerHTML = `<div class="tm-alert"><strong>Peringatan bentrok deadline:</strong> Ada ${conflicts.length} tugas lain dalam ±24 jam (${conflicts.map((c) => c.judul).join(", ")}). ${
            bestDay ? `Saran mulai kerjakan pada <strong>${bestDay}</strong>.` : ""
          }</div>`;
        } else {
          conflictBox.innerHTML = "";
        }
      };
      runConflictCheck();
      dlInput.addEventListener("change", runConflictCheck);

      body.querySelector("#task-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        try {
          await saveTask({
            id: existingTask?.id,
            kelas_id: existingTask?.kelas_id || defaultClassId || null,
            judul: fd.get("judul").trim(),
            mapel: fd.get("mapel").trim(),
            jenis: fd.get("jenis"),
            deadline: new Date(fd.get("deadline")).toISOString(),
            prioritas: fd.get("prioritas"),
            estimasi_durasi_menit: fd.get("estimasi_durasi_menit"),
            bobot: fd.get("bobot"),
            ulang: fd.get("ulang") || null,
            deskripsi: fd.get("deskripsi").trim(),
            status: existingTask?.status || "belum_selesai",
            subtasks: existingTask?.subtasks || [],
            attachments: existingTask?.attachments || [],
            group_roles: existingTask?.group_roles || [],
          });
          close();
          showToast(existingTask ? "Tugas diperbarui." : "Tugas disimpan & pengingat terjadwal.");
          if (onSaved) onSaved();
        } catch (err) {
          showToast(err.message);
        }
      });
    },
  });
}

function openTaskDetailModal(task, onChanged) {
  openModal({
    eyebrow: `${(task.mapel || "UMUM").toUpperCase()} · ${task.jenis.toUpperCase()}`,
    title: task.judul,
    bodyHtml: `
      <p class="muted" style="font-size:11px;margin-bottom:12px;">${task.deskripsi || "Tidak ada deskripsi tambahan."}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <span class="tm-badge">Deadline: ${new Date(task.deadline).toLocaleString("id-ID")}</span>
        <span class="tm-badge">Progres: ${computeTaskProgress(task)}%</span>
        ${task.ulang ? `<span class="tm-badge">Berulang: ${task.ulang}</span>` : ""}
      </div>

      <div class="tm-field" style="margin-bottom:14px;">
        <label>Status pengerjaan</label>
        <select class="tm-input" id="td-status">
          <option value="belum_selesai" ${task.status === "belum_selesai" ? "selected" : ""}>Belum Selesai</option>
          <option value="sedang_dikerjakan" ${task.status === "sedang_dikerjakan" ? "selected" : ""}>Sedang Dikerjakan</option>
          <option value="selesai" ${task.status === "selesai" ? "selected" : ""}>Selesai</option>
        </select>
      </div>

      <div class="tm-field" style="margin-bottom:14px;">
        <label>Subtugas / Checklist (${(task.subtasks || []).filter((s) => s.selesai).length}/${(task.subtasks || []).length})</label>
        <div class="tm-subtask-list">
          ${(task.subtasks || [])
            .map(
              (s) => `
            <label class="tm-subtask-item ${s.selesai ? "done" : ""}">
              <input type="checkbox" ${s.selesai ? "checked" : ""} data-sub-toggle="${s.id}" />
              <span>${s.judul}</span>
            </label>`
            )
            .join("")}
        </div>
        <div style="display:flex;gap:6px;margin-top:8px;">
          <input class="tm-input" id="new-sub-input" placeholder="Tambah langkah subtugas..." />
          <button class="button button-secondary" type="button" id="add-sub-btn">Tambah</button>
        </div>
      </div>

      <div class="tm-field" style="margin-bottom:16px;">
        <label>Lampiran file atau tautan</label>
        <div style="display:grid;gap:5px;margin-bottom:8px;">
          ${
            (task.attachments || []).length
              ? task.attachments
                  .map((a) => `<a class="tm-badge" href="${a.url || "#"}" target="_blank" rel="noopener">${icons.paperclip(12)} ${a.nama}</a>`)
                  .join("")
              : `<span class="muted-small">Belum ada lampiran.</span>`
          }
        </div>
        <div style="display:flex;gap:6px;">
          <input class="tm-input" id="att-link-input" placeholder="Tempel tautan (URL)..." />
          <button class="button button-secondary" type="button" id="add-att-btn">Simpan tautan</button>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;gap:8px;">
        <button class="button button-secondary" type="button" id="edit-task-btn">Edit tugas</button>
        <button class="button button-secondary" type="button" id="del-task-btn" style="color:var(--red);">Hapus</button>
      </div>
    `,
    onMount: (body, close) => {
      body.querySelector("#td-status").addEventListener("change", async (e) => {
        await updateTaskStatus(task.id, e.target.value);
        showToast("Status diperbarui.");
        close();
        onChanged();
      });
      body.querySelectorAll("[data-sub-toggle]").forEach((cb) =>
        cb.addEventListener("change", async () => {
          await toggleSubtask(task.id, cb.dataset.subToggle);
          close();
          onChanged();
        })
      );
      body.querySelector("#add-sub-btn").addEventListener("click", async () => {
        const val = body.querySelector("#new-sub-input").value;
        if (!val.trim()) return;
        await addSubtask(task.id, val);
        close();
        onChanged();
      });
      body.querySelector("#add-att-btn").addEventListener("click", async () => {
        const url = body.querySelector("#att-link-input").value.trim();
        if (!url) return;
        await addAttachment(task.id, { jenis: "tautan", nama: url.replace(/^https?:\/\//, "").slice(0, 40), url });
        showToast("Tautan dilampirkan.");
        close();
        onChanged();
      });
      body.querySelector("#edit-task-btn").addEventListener("click", () => {
        close();
        openTaskFormModal(task, onChanged);
      });
      body.querySelector("#del-task-btn").addEventListener("click", async () => {
        await deleteTask(task.id);
        showToast("Tugas dihapus.");
        close();
        onChanged();
      });
    },
  });
}

export async function renderTasks(root, { onRefresh } = {}) {
  const allTasks = await getAllTasks();
  const subjects = await getSubjects();
  const refresh = () => {
    renderTasks(root, { onRefresh });
    if (onRefresh) onRefresh();
  };

  let filtered = allTasks.filter((t) => {
    if (statusFilter === "belum_selesai" && t.status !== "belum_selesai") return false;
    if (statusFilter === "sedang_dikerjakan" && t.status !== "sedang_dikerjakan") return false;
    if (statusFilter === "selesai" && t.status !== "selesai") return false;
    if (subjectFilter !== "all" && (t.mapel || "Umum") !== subjectFilter) return false;
    if (priorityFilter !== "all" && t.prioritas !== priorityFilter) return false;
    if (searchQuery && !`${t.judul} ${t.mapel || ""}`.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  if (sortBy === "prioritas") {
    const rank = { tinggi: 3, sedang: 2, rendah: 1 };
    filtered.sort((a, b) => (rank[b.prioritas] || 0) - (rank[a.prioritas] || 0));
  } else if (sortBy === "judul") {
    filtered.sort((a, b) => a.judul.localeCompare(b.judul));
  }

  const overdueTasks = filtered.filter((t) => isTaskOverdue(t));
  const regularTasks = filtered.filter((t) => !isTaskOverdue(t));

  const renderTaskRow = (task) => {
    const prog = computeTaskProgress(task);
    const over = isTaskOverdue(task);
    const tone = over || task.prioritas === "tinggi" ? "red" : task.prioritas === "sedang" ? "amber" : "green";
    return `
      <article class="task-row">
        <button class="task-check ${task.status === "selesai" ? "checked" : ""}" data-check-id="${task.id}" aria-label="Tandai selesai">${task.status === "selesai" ? icons.check(10) : ""}</button>
        <div class="task-main" style="cursor:pointer;" data-open-id="${task.id}">
          <strong>${task.judul} ${task.kelas_id ? '<span class="tm-badge">Kelas</span>' : ""} ${task.ulang ? `<span class="tm-badge">↻ ${task.ulang}</span>` : ""}</strong>
          <span>${task.mapel || "Umum"} · ${task.jenis.toUpperCase()} · Progres ${prog}%</span>
          <div class="task-progress"><span style="width:${prog}%"></span></div>
        </div>
        <div class="task-meta">
          <span class="priority ${tone}">${over ? "Terlambat" : task.prioritas}</span>
          <small>◷ ${new Date(task.deadline).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
        </div>
      </article>
    `;
  };

  root.innerHTML = `
    <div class="page-heading">
      <div><h1>Semua tugas</h1></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="filter-chip ${viewMode === "list" ? "selected" : ""}" data-view="list">Daftar</button>
        <button class="filter-chip ${viewMode === "kanban" ? "selected" : ""}" data-view="kanban">Papan</button>
        <button class="filter-chip ${viewMode === "calendar" ? "selected" : ""}" data-view="calendar">Kalender</button>
        <button class="button button-primary" id="btn-new-task">＋ Tambah</button>
      </div>
    </div>

    <div class="filter-bar">
      <div class="status-row">
        <button class="filter-chip ${statusFilter === "all" ? "selected" : ""}" data-st="all">Semua <span>${allTasks.length}</span></button>
        <button class="filter-chip ${statusFilter === "belum_selesai" ? "selected" : ""}" data-st="belum_selesai">Belum selesai</button>
        <button class="filter-chip ${statusFilter === "sedang_dikerjakan" ? "selected" : ""}" data-st="sedang_dikerjakan">Sedang dikerjakan</button>
        <button class="filter-chip ${statusFilter === "selesai" ? "selected" : ""}" data-st="selesai">Selesai</button>
      </div>
      <input class="tm-input" id="task-search" value="${searchQuery}" placeholder="Cari tugas..." />
      <div class="filter-bar-selects">
        <select class="theme-select" id="filter-subject">
          <option value="all">Semua mapel</option>
          ${subjects.map((s) => `<option value="${s.nama}" ${subjectFilter === s.nama ? "selected" : ""}>${s.nama}</option>`).join("")}
        </select>
        <select class="theme-select" id="filter-prio">
          <option value="all">Semua prioritas</option>
          <option value="tinggi" ${priorityFilter === "tinggi" ? "selected" : ""}>Tinggi</option>
          <option value="sedang" ${priorityFilter === "sedang" ? "selected" : ""}>Sedang</option>
          <option value="rendah" ${priorityFilter === "rendah" ? "selected" : ""}>Rendah</option>
        </select>
        <select class="theme-select" id="sort-tasks">
          <option value="deadline" ${sortBy === "deadline" ? "selected" : ""}>Urut: Deadline</option>
          <option value="prioritas" ${sortBy === "prioritas" ? "selected" : ""}>Urut: Prioritas</option>
          <option value="judul" ${sortBy === "judul" ? "selected" : ""}>Urut: Judul</option>
        </select>
      </div>
    </div>

    ${
      viewMode === "kanban"
        ? `
      <div class="tm-kanban">
        ${[
          ["belum_selesai", "Belum Selesai"],
          ["sedang_dikerjakan", "Sedang Dikerjakan"],
          ["selesai", "Selesai"],
        ]
          .map(([stKey, label]) => {
            const colItems = filtered.filter((t) => t.status === stKey);
            return `
              <div class="tm-kanban-col">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong>${label}</strong>
                  <span class="tm-badge">${colItems.length}</span>
                </div>
                ${
                  colItems.length
                    ? colItems
                        .map(
                          (t) => `
                        <div class="tm-kanban-card" data-open-id="${t.id}" style="cursor:pointer;">
                          <strong style="font-size:11px;">${t.judul}</strong>
                          <small class="muted-small">${t.mapel || "Umum"} · ${computeTaskProgress(t)}%</small>
                          <div style="display:flex;justify-content:space-between;align-items:center;">
                            <span class="priority ${isTaskOverdue(t) ? "red" : "amber"}">${new Date(t.deadline).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span>
                            <button class="text-button" data-move-next="${t.id}" data-cur="${stKey}">Geser →</button>
                          </div>
                        </div>`
                        )
                        .join("")
                    : `<p class="muted-small">Kosong</p>`
                }
              </div>`;
          })
          .join("")}
      </div>
    `
        : viewMode === "calendar"
        ? `
      <div class="panel">
        <div class="panel-heading"><div><h2>Agenda deadline per tanggal</h2><p>Pengelompokan kronologis untuk perencanaan mingguan.</p></div></div>
        <div class="task-list">
          ${
            filtered.length
              ? Object.entries(
                  filtered.reduce((acc, t) => {
                    const key = new Date(t.deadline).toLocaleDateString("id-ID", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    });
                    (acc[key] = acc[key] || []).push(t);
                    return acc;
                  }, {})
                )
                  .map(
                    ([dateStr, items]) => `
                  <div style="padding-top:14px;margin-top:14px;border-top:1px solid var(--border-light);">
                    <div class="muted-small" style="margin-bottom:8px;">${dateStr.toUpperCase()}</div>
                    ${items.map(renderTaskRow).join("")}
                  </div>`
                  )
                  .join("")
              : `<p class="muted-small" style="padding-top:12px;">Tidak ada jadwal tugas sesuai filter.</p>`
          }
        </div>
      </div>
    `
        : `
      ${
        overdueTasks.length
          ? `<div class="panel" style="margin-bottom:16px;border-color:var(--red);">
              <div class="panel-heading"><div><h2 style="color:var(--red);">Terlambat (${overdueTasks.length})</h2><p>Tugas yang melewati tenggat waktu.</p></div></div>
              <div class="task-list">${overdueTasks.map(renderTaskRow).join("")}</div>
            </div>`
          : ""
      }
      <div class="panel">
        <div class="panel-heading"><div><h2>Daftar tugas (${regularTasks.length})</h2><p>Klik judul tugas untuk subtugas, lampiran, dan detail.</p></div></div>
        ${
          regularTasks.length
            ? `<div class="task-list">${regularTasks.map(renderTaskRow).join("")}</div>`
            : `<div class="empty-state"><div class="empty-icon">▤</div><h2>Belum ada tugas pada filter ini</h2><p>Buat tugas baru atau ubah filter pencarian di atas.</p><button class="button button-primary" id="btn-empty-add">＋ Buat tugas</button></div>`
        }
      </div>
    `
    }
  `;

  root.querySelector("#btn-new-task")?.addEventListener("click", () => openTaskFormModal(null, refresh));
  root.querySelector("#btn-empty-add")?.addEventListener("click", () => openTaskFormModal(null, refresh));

  root.querySelectorAll("[data-view]").forEach((btn) =>
    btn.addEventListener("click", () => {
      viewMode = btn.dataset.view;
      refresh();
    })
  );
  root.querySelectorAll("[data-st]").forEach((btn) =>
    btn.addEventListener("click", () => {
      statusFilter = btn.dataset.st;
      refresh();
    })
  );
  root.querySelector("#task-search")?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    refresh();
  });
  root.querySelector("#filter-subject")?.addEventListener("change", (e) => {
    subjectFilter = e.target.value;
    refresh();
  });
  root.querySelector("#filter-prio")?.addEventListener("change", (e) => {
    priorityFilter = e.target.value;
    refresh();
  });
  root.querySelector("#sort-tasks")?.addEventListener("change", (e) => {
    sortBy = e.target.value;
    refresh();
  });

  root.querySelectorAll("[data-check-id]").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.dataset.checkId;
      const t = allTasks.find((x) => x.id === id);
      const next = t?.status === "selesai" ? "belum_selesai" : "selesai";
      await updateTaskStatus(id, next);
      showToast(next === "selesai" ? "Tugas selesai!" : "Status diperbarui.");
      refresh();
    })
  );

  root.querySelectorAll("[data-move-next]").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const order = ["belum_selesai", "sedang_dikerjakan", "selesai"];
      const next = order[(order.indexOf(btn.dataset.cur) + 1) % order.length];
      await updateTaskStatus(btn.dataset.moveNext, next);
      refresh();
    })
  );

  root.querySelectorAll("[data-open-id]").forEach((el) =>
    el.addEventListener("click", () => {
      const t = allTasks.find((x) => x.id === el.dataset.openId);
      if (t) openTaskDetailModal(t, refresh);
    })
  );
}
