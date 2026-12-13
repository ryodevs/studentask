export function renderLearning(root) {
  root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">WORKSPACE / BELAJAR</div><h1>Ruang belajar</h1><p class="muted">Bangun kebiasaan belajar yang konsisten.</p></div></div>
  <div class="learning-grid"><article class="panel learning-feature"><span class="feature-symbol">◷</span><span class="eyebrow">POMODORO TIMER</span><h2>Fokus pada satu hal.</h2><p>Gunakan sesi fokus singkat untuk menjaga ritme belajarmu.</p><div class="large-clock">25:00</div><button class="button button-primary" data-demo="timer">Mulai timer</button></article>
  <article class="panel learning-card"><span class="stat-icon violet">▧</span><h2>Catatan belajar</h2><p>Simpan rangkuman dan ide penting per mata kuliah.</p><span class="coming-soon">DIRANCANG UNTUK R2</span></article>
  <article class="panel learning-card"><span class="stat-icon amber">✦</span><h2>AI Summarizer</h2><p>Ringkas materi PDF, dokumen, atau artikel.</p><span class="coming-soon">DIRANCANG UNTUK R2</span></article>
  <article class="panel learning-card"><span class="stat-icon green">▤</span><h2>Flashcard & kuis</h2><p>Uji pemahaman dan ulangi materi secara berkala.</p><span class="coming-soon">DIRANCANG UNTUK R3</span></article></div>`;
  root.querySelector("[data-demo='timer']")?.addEventListener("click", () => {
    const button = root.querySelector("[data-demo='timer']");
    button.textContent = "Timer tersedia pada tahap 2";
  });
}
