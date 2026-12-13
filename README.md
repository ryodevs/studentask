# Student TaskMate

Tahap 1 — fondasi proyek dan antarmuka awal.

## Teknologi
- Vite
- HTML, CSS, JavaScript (ES Modules)
- Tema mengikuti preferensi sistem operasi (dengan toggle manual)

## Menjalankan proyek
Pastikan Node.js versi LTS sudah terpasang.

```bash
npm install
npm run dev
```

Buka URL lokal yang ditampilkan Vite (biasanya http://localhost:5173).

## Build produksi
```bash
npm run build
npm run preview
```

## Struktur
- `src/components/` — komponen antarmuka reusable
- `src/pages/` — konten tiap halaman
- `src/styles/` — token desain dan styling
- `src/utils/` — helper umum
- `src/services/` — disiapkan untuk integrasi backend
- `supabase/` — disiapkan untuk migrasi dan Edge Functions

## Catatan tahap 1
Data pada dashboard masih berupa data contoh (mock data). Belum ada autentikasi, database, penyimpanan permanen, notifikasi sungguhan, atau integrasi AI. Fitur-fitur tersebut dikerjakan pada tahap berikutnya.

## Tahap 2 — Database (Supabase / PostgreSQL)
Migrasi ada di `supabase/migrations/` (urutan wajib):

| File | Isi |
| --- | --- |
| `...000100_schema_inti.sql` | Enum, profiles, classes, class_members, subjects, tasks, task_progress, subtasks, attachments, reminders, notifications |
| `...000200_schema_belajar.sql` | schedules, exams, study_sessions, notes, flashcards, grades, ai_jobs, push_subscriptions |
| `...000300_fungsi_dan_trigger.sql` | Helper RLS, profil otomatis, penjadwalan pengingat, trigger status/kelas |
| `...000400_rls_dan_storage.sql` | RLS semua tabel + bucket `lampiran` & `materi` |
| `...000500_views.sql` | `v_tugas_saya`, `v_ringkasan_progres`, statistik, nilai/IPK |
| `...000600_fungsi_rpc.sql` | `gabung_kelas`, `deteksi_bentrok`, `rekap_tugas_kelas`, `ai_sisa_kuota`, `ekspor_data_saya`, `hapus_akun`, dll. |

Cara pakai: `supabase db push`, atau tempel `supabase/schema_lengkap.sql` ke Supabase Dashboard → SQL Editor lalu Run.
Setelah itu isi `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
