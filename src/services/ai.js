import {
  getLocalState,
  saveLocalState,
  AI_DAILY_QUOTA,
  aiUsageKey,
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

// ponytail: tanpa kunci Gemini/Edge Function, AI menghasilkan ringkasan/kuis/flashcard
// berbasis teks masukan secara lokal. Sambungkan supabase/functions/ai-summarizer +
// kunci API untuk keluaran model sungguhan (bentuk respons tetap sama).
export async function runAiTask({ jenis, tingkat = "standar", judul = "", teks = "", file = null }) {
  if ((await getRemainingAiQuota()) <= 0) {
    throw new Error("Kuota AI hari ini habis (10/10). Coba lagi besok.");
  }

  let body = String(teks || "").trim();
  if (file && typeof file.text === "function") {
    try {
      const fileText = await file.text();
      if (fileText && fileText.trim()) body = `${body}\n${fileText}`.trim();
    } catch {
      /* file biner/PDF: lewati ekstraksi */
    }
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
      (points.length
        ? points.slice(0, 8).map((p) => `• ${p}`).join("\n")
        : `Belum ada teks materi. Tempel materi pelajaran/kuliah di kolom teks atau unggah file TXT/Word lalu proses ulang.`);
  }

  const used = bumpUsage();
  const state = getLocalState();
  state.ai_jobs = state.ai_jobs || [];
  state.ai_jobs.unshift({
    id: crypto.randomUUID(),
    jenis,
    tingkat,
    judul: topik,
    hasil,
    dibuat_pada: new Date().toISOString(),
  });
  saveLocalState(state);

  return { hasil, flashcards, sisa_kuota: Math.max(0, AI_DAILY_QUOTA - used) };
}
