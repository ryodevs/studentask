import {
  getLocalState,
  saveLocalState,
  AI_DAILY_QUOTA,
  aiUsageKey,
  uploadMateri,
  createAiJob,
  getAiJobs,
} from "./store.js";

function readUsage() {
  try {
    return Number(localStorage.getItem(aiUsageKey()) || 0) || 0;
  } catch {
    return 0;
  }
}

function bumpUsage() {
  const used = readUsage() + 1;
  try {
    localStorage.setItem(aiUsageKey(), String(used));
  } catch {
    /* abaikan */
  }
  return used;
}

export async function getRemainingAiQuota() {
  return Math.max(0, AI_DAILY_QUOTA - readUsage());
}

function splitPoints(text) {
  return String(text || "")
    .split(/\n|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[-*•\d.\s]+/, "").trim())
    .filter((s) => s.length > 18);
}

function stylePrefix(tingkat) {
  if (tingkat === "sederhana") return "Dijelaskan dengan bahasa sederhana:";
  if (tingkat === "mendalam") return "Penjelasan mendalam:";
  return "Ringkasan:";
}

function isTextFile(file) {
  const ext = (file.name || "").split(".").pop()?.toLowerCase() || "";
  return ["txt", "md", "csv", "json", "html", "htm"].includes(ext);
}

function isVideoFile(file) {
  const ext = (file.name || "").split(".").pop()?.toLowerCase() || "";
  return ["mp4", "mov", "m4a", "mp3", "wav", "webm"].includes(ext);
}

function extractYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/embed\/)([\w-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

async function extractTextFromFile(file) {
  const ext = (file.name || "").split(".").pop()?.toLowerCase() || "";
  if (isTextFile(file)) {
    return await file.text();
  }
  // Binary file (PDF, DOCX, image, video) - cannot extract text client-side
  // Upload to Storage for Edge Function processing later
  return null;
}

// ponytail: AI lokal sebagai fallback. Sambungkan Edge Function ai-summarizer + kunci API
// untuk model sungguhan. File binary diunggah ke Storage 'materi' dan ai_job ditandai 'antre'.
export async function runAiTask({ jenis, tingkat = "standar", judul = "", teks = "", file = null }) {
  if ((await getRemainingAiQuota()) <= 0) {
    throw new Error("Kuota AI hari ini habis (10/10). Coba lagi besok.");
  }

  let body = String(teks || "").trim();
  let sumberPath = null;
  let fileInfo = "";

  if (file) {
    if (isVideoFile(file)) {
      // Video/audio: upload ke Storage, ai_job ditandai antre untuk Edge Function
      try {
        const uploaded = await uploadMateri(file);
        sumberPath = uploaded.path;
        fileInfo = `\n[File audio/video diunggah: ${file.name} — menunggu proses AI]`;
      } catch (e) {
        throw new Error("Gagal unggah file audio/video: " + e.message);
      }
    } else if (isTextFile(file)) {
      try {
        const fileText = await file.text();
        if (fileText && fileText.trim()) {
          body = `${body}\n${fileText}`.trim();
          fileInfo = `\n[Dari file: ${file.name}]`;
        }
      } catch {
        /* abaikan */
      }
    } else {
      // PDF, DOCX, gambar, dll — upload ke Storage untuk diproses Edge Function
      try {
        const uploaded = await uploadMateri(file);
        sumberPath = uploaded.path;
        fileInfo = `\n[File diunggah: ${file.name} — menunggu proses AI]`;
      } catch (e) {
        throw new Error("Gagal unggah file: " + e.message);
      }
    }
  }

  // YouTube link di teks/judul
  const ytId = extractYouTubeId(judul) || extractYouTubeId(body);
  if (ytId && !body.includes("YouTube")) {
    body += `\n[YouTube video ID: ${ytId} — transcript menunggu proses AI]`;
    fileInfo += `\n[YouTube: ${ytId}]`;
  }

  const topik = String(judul || "").trim() || "materi yang diminta";
  const points = splitPoints(body);
  let hasil = "";
  let flashcards = null;

  if (jenis === "kuis") {
    const q = points.slice(0, 5);
    hasil =
      `Kuis latihan: ${topik} (${tingkat})\n\n` +
      (q.length
        ? q
            .map(
              (p, i) =>
                `${i + 1}. Soal: Berdasarkan materi — "${p.slice(0, 80)}${p.length > 80 ? "..." : ""}"\n   Jawaban: ulangi & jelaskan poin ini dengan kata sendiri.\n`
            )
            .join("\n")
        : `1. Buat 3 pertanyaan esai tentang ${topik} lalu jawab tanpa melihat catatan.\n`);
  } else if (jenis === "flashcard") {
    const base = points.length ? points : [`Apa itu ${topik}?`, `Mengapa ${topik} penting?`, `Contoh ${topik}?`];
    flashcards = base.slice(0, 6).map((p) => ({
      depan: p.length > 90 ? `Jelaskan: ${topik}` : p,
      belakang: `Poin kunci: ${p}`,
    }));
    hasil = `Dibuat ${flashcards.length} kartu untuk ${topik}. Klik "Simpan Flashcard" untuk menambahkannya.`;
  } else if (jenis === "tanya_materi") {
    hasil =
      `Tanya materi: ${topik} (${tingkat})\n\n` +
      (points.length ? points.slice(0, 6).map((p) => `• ${p}`).join("\n") : `Belum ada materi yang ditempel. Tempel catatan/bab lalu proses ulang untuk pembahasan bertahap tentang ${topik}.`);
  } else {
    hasil =
      `${stylePrefix(tingkat)} ${topik}\n\n` +
      (points.length ? points.slice(0, 8).map((p) => `• ${p}`).join("\n") : `Belum ada teks materi. Tempel materi pelajaran/kuliah di kolom teks atau unggah file TXT/Word lalu proses ulang.`);
  }

  hasil += fileInfo;

  const used = bumpUsage();
  const state = getLocalState();
  state.ai_jobs = state.ai_jobs || [];
  const jobId = crypto.randomUUID();
  state.ai_jobs.unshift({
    id: jobId,
    jenis,
    tingkat,
    judul: topik,
    hasil,
    sumber_path: sumberPath,
    dibuat_pada: new Date().toISOString(),
    status: sumberPath ? "antre" : "selesai",
  });
  saveLocalState(state);

  // Simpan ke Supabase ai_jobs jika tersedia
  try {
    await createAiJob({
      jenis,
      tingkat,
      judul: topik,
      hasil: sumberPath ? null : hasil,
      sumberPath,
      status: sumberPath ? "antre" : "selesai",
    });
  } catch {
    /* Supabase tidak tersedia, tetep simpan lokal */
  }

  return { hasil, flashcards, sisa_kuota: Math.max(0, AI_DAILY_QUOTA - used), jobId };
}

export { getAiJobs };