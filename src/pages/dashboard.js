const tasks = [
  { title: "Menyelesaikan laporan praktikum", subject: "Pemrograman Dasar", date: "Hari ini · 23.59", tag: "Prioritas tinggi", tone: "red", progress: 70 },
  { title: "Membaca materi struktur data", subject: "Struktur Data", date: "Besok · 10.00", tag: "Sedang", tone: "amber", progress: 35 },
  { title: "Membuat rangkuman Pancasila", subject: "Pendidikan Pancasila", date: "16 Des · 13.00", tag: "Rendah", tone: "green", progress: 0 },
];

export function renderDashboard(root) {
  root.innerHTML = `
    <section class="welcome-row">
      <div><div class="eyebrow"><span class="status-pulse"></span> MINGGU, 13 DESEMBER 2026</div><h1>Selamat sore, Fatah <span class="wave">✳</span></h1><p class="muted">Satu langkah kecil hari ini tetap membawa progres.</p></div>
      <button class="button button-primary" data-action="quick-add"><span>＋</span> Tambah tugas</button>
    </section>

    <section class="stats-grid">
      <article class="stat-card"><div class="stat-top"><span>Total tugas aktif</span><span class="stat-icon violet">▤</span></div><strong class="stat-number">12</strong><div class="stat-foot"><span class="trend positive">↗ 2 tugas</span><span>dari minggu lalu</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Selesai</span><span class="stat-icon green">✓</span></div><strong class="stat-number">8</strong><div class="stat-foot"><span class="trend positive">66,7%</span><span>dari total tugas</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Perlu perhatian</span><span class="stat-icon amber">◷</span></div><strong class="stat-number">3</strong><div class="stat-foot"><span class="trend warning">2 mendekati deadline</span></div></article>
      <article class="stat-card"><div class="stat-top"><span>Terlambat</span><span class="stat-icon red">!</span></div><strong class="stat-number">1</strong><div class="stat-foot"><span class="trend neutral">Perlu ditinjau</span></div></article>
    </section>

    <section class="dashboard-grid">
      <div class="panel task-panel">
        <div class="panel-heading"><div><h2>Tugas mendatang</h2><p>Hal yang perlu kamu selesaikan.</p></div><button class="text-button" data-nav="tasks">Lihat semua <span>→</span></button></div>
        <div class="task-list">${tasks.map((task) => `
          <article class="task-row">
            <button class="task-check" aria-label="Tandai tugas selesai" data-check></button>
            <div class="task-main"><strong>${task.title}</strong><span>${task.subject}</span><div class="task-progress"><span style="width:${task.progress}%"></span></div></div>
            <div class="task-meta"><span class="priority ${task.tone}">${task.tag}</span><small>◷ ${task.date}</small></div>
          </article>`).join("")}
        </div>
        <div class="panel-footer"><span class="muted-small">Menampilkan 3 dari 12 tugas aktif</span><button class="text-button" data-nav="tasks">Buka daftar tugas →</button></div>
      </div>
      <div class="right-column">
        <div class="panel focus-panel"><div class="panel-heading"><div><h2>Fokus hari ini</h2><p>Atur waktu belajarmu.</p></div><span class="stat-icon violet">◷</span></div><div class="focus-clock">25<span>:</span>00</div><div class="focus-caption">SIAP UNTUK MEMULAI SESI?</div><button class="button button-primary button-full" data-nav="learning">Mulai fokus <span>→</span></button><div class="focus-note"><span>✦</span> Fokus singkat lebih baik daripada menunda.</div></div>
        <div class="panel deadline-panel"><div class="panel-heading"><div><h2>Deadline terdekat</h2><p>Jangan sampai terlewat.</p></div><span class="mini-link">7 hari</span></div><div class="deadline-item"><span class="deadline-date"><strong>13</strong><small>DES</small></span><div><strong>Laporan praktikum</strong><small>Pemrograman Dasar</small></div><span class="deadline-time">Hari ini</span></div><div class="deadline-item"><span class="deadline-date"><strong>14</strong><small>DES</small></span><div><strong>Materi struktur data</strong><small>Struktur Data</small></div><span class="deadline-time">Besok</span></div></div>
      </div>
    </section>
    <div class="demo-notice"><span>ⓘ</span> Ini adalah tampilan demo tahap 1. Data masih contoh dan belum tersimpan ke database.</div>
  `;
  root.querySelectorAll("[data-check]").forEach((button) => button.addEventListener("click", () => {
    button.classList.toggle("checked");
    button.innerHTML = button.classList.contains("checked") ? "✓" : "";
  }));
}
