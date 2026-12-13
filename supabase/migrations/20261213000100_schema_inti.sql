-- =====================================================================
-- Student TaskMate · Migrasi 1/6 · Skema inti (R1)
-- Ekstensi, tipe enum, profil, kelas, tugas, progres, pengingat
-- Acuan: SKPL v1.0 bagian 3, 4, 7
-- =====================================================================

create extension if not exists pg_trgm  with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tipe enum ----------
create type public.peran_pengguna   as enum ('pengurus', 'anggota');
create type public.peran_kelas      as enum ('pengurus', 'anggota');
create type public.jenjang          as enum ('sd', 'smp', 'sma_smk', 'diploma', 'sarjana', 'pascasarjana', 'lainnya');
create type public.jenis_tugas      as enum ('pr', 'ujian', 'kuis', 'laporan', 'proyek');
create type public.prioritas_tugas  as enum ('rendah', 'sedang', 'tinggi');
create type public.status_tugas     as enum ('belum_selesai', 'sedang_dikerjakan', 'selesai');
create type public.kanal_pengingat  as enum ('in_app', 'email', 'push');
create type public.jenis_ujian      as enum ('uts', 'uas', 'ulangan', 'lainnya');
create type public.jenis_sesi       as enum ('fokus', 'istirahat');
create type public.tingkat_ringkasan as enum ('sederhana', 'standar', 'mendalam');
create type public.jenis_ai_job     as enum ('ringkasan', 'kuis', 'tanya_materi', 'flashcard');
create type public.status_ai_job    as enum ('antre', 'diproses', 'selesai', 'gagal');

-- ---------- Helper umum ----------
create or replace function public.set_diubah_pada()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.diubah_pada := now();
  return new;
end $$;

-- Kode kelas 8 karakter tanpa huruf/angka yang mirip (0/O, 1/I). SECURITY DEFINER
-- agar pengecekan unik melihat semua kelas, bukan hanya yang terlihat oleh RLS.
create or replace function public.buat_kode_kelas()
returns text language plpgsql volatile security definer
set search_path = public, extensions as $$
declare
  abjad constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  hasil text;
  i int;
begin
  loop
    hasil := '';
    for i in 1..8 loop
      hasil := hasil || substr(abjad, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.classes where kode_kelas = hasil);
  end loop;
  return hasil;
end $$;

-- ---------- profiles (FR-AUTH, FR-ONB) ----------
create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  nama              text not null default '' check (char_length(nama) <= 100),
  peran             public.peran_pengguna,                 -- dipilih sekali (FR-AUTH-02)
  jenjang           public.jenjang,                        -- hanya label profil (3.2)
  institusi         text check (char_length(institusi) <= 150),
  kelas_semester    text check (char_length(kelas_semester) <= 50),
  jurusan_prodi     text check (char_length(jurusan_prodi) <= 100),
  tujuan_belajar    text[] not null default '{}'
                    check (tujuan_belajar <@ array['tidak_telat','naik_nilai','persiapan_ujian','belajar_rutin']),
  tanggal_lahir     date,                                  -- untuk cek < 13 tahun (FR-AUTH-05, R2)
  ortu_email        text,
  ortu_disetujui_at timestamptz,                           -- hanya bisa diisi service role
  zona_waktu        text not null default 'Asia/Jakarta',
  pengaturan        jsonb not null default jsonb_build_object(   -- tabel 3.3
                      'pengingat_menit', jsonb_build_array(4320, 1440, 180),  -- H-3, H-1, 3 jam
                      'fokus_menit', 25,
                      'istirahat_menit', 5,
                      'tingkat_ai', 'standar',
                      'tema', 'sistem',
                      'simulasi_ipk', false,
                      'lencana', true
                    ),
  onboarded_at      timestamptz,
  dibuat_pada       timestamptz not null default now(),
  diubah_pada       timestamptz not null default now()
);

-- ---------- classes & class_members (FR-KLS) ----------
create table public.classes (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null check (char_length(nama) between 1 and 100),
  deskripsi   text check (char_length(deskripsi) <= 500),
  kode_kelas  text not null unique default public.buat_kode_kelas(),
  pembuat     uuid references public.profiles(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);

create table public.class_members (
  kelas_id      uuid not null references public.classes(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  peran_di_kelas public.peran_kelas not null default 'anggota',
  bergabung_pada timestamptz not null default now(),
  primary key (kelas_id, user_id)
);
create index class_members_user_idx on public.class_members (user_id);

-- ---------- subjects ----------
create table public.subjects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  nama        text not null check (char_length(nama) between 1 and 100),
  warna       text not null default '#6366f1' check (warna ~ '^#[0-9a-fA-F]{6}$'),
  pengajar    text,
  sks         smallint check (sks between 0 and 20),
  dibuat_pada timestamptz not null default now()
);
create unique index subjects_user_nama_uq on public.subjects (user_id, lower(nama));

-- ---------- tasks (FR-TGS, FR-KLS) ----------
-- Tugas pribadi : user_id terisi, kelas_id NULL
-- Tugas kelas   : kelas_id terisi, user_id NULL (mapel dicatat sebagai teks di mapel_nama
--                 karena subjects bersifat pribadi per pengguna)
create table public.tasks (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid references public.profiles(id) on delete cascade,
  kelas_id              uuid references public.classes(id)  on delete cascade,
  pembuat               uuid references public.profiles(id) on delete set null,
  judul                 text not null check (char_length(judul) between 1 and 200),
  deskripsi             text,
  subject_id            uuid references public.subjects(id) on delete set null,
  mapel_nama            text check (char_length(mapel_nama) <= 100),
  jenis                 public.jenis_tugas not null default 'pr',
  deadline              timestamptz not null,
  prioritas             public.prioritas_tugas not null default 'sedang',
  estimasi_durasi_menit integer check (estimasi_durasi_menit > 0),
  bobot                 smallint not null default 1 check (bobot between 1 and 10),   -- FR-TGS-08 (R3)
  ulang                 text check (ulang in ('harian', 'mingguan')),                 -- FR-TGS-07 (R3)
  dibuat_pada           timestamptz not null default now(),
  diubah_pada           timestamptz not null default now(),
  constraint tasks_pemilik_xor_kelas check (
    (user_id is not null and kelas_id is null) or (user_id is null and kelas_id is not null)
  )
);
create index tasks_user_deadline_idx  on public.tasks (user_id, deadline) where user_id is not null;
create index tasks_kelas_deadline_idx on public.tasks (kelas_id, deadline) where kelas_id is not null;
create index tasks_judul_trgm_idx     on public.tasks using gin (judul extensions.gin_trgm_ops);   -- FR-TGS-06

-- ---------- task_progress: status pribadi per anggota (catatan bab 7) ----------
create table public.task_progress (
  task_id     uuid not null references public.tasks(id)    on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  status      public.status_tugas not null default 'belum_selesai',
  selesai_pada timestamptz,
  diubah_pada timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_progress_user_status_idx on public.task_progress (user_id, status);

-- ---------- subtasks: checklist pribadi per pengguna (FR-TGS-03) ----------
create table public.subtasks (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id)    on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  judul       text not null check (char_length(judul) between 1 and 200),
  selesai     boolean not null default false,
  urutan      integer not null default 0,
  dibuat_pada timestamptz not null default now()
);
create index subtasks_task_user_idx on public.subtasks (task_id, user_id);

-- ---------- attachments (FR-TGS-04, R2) ----------
create table public.attachments (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id)    on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,  -- pengunggah
  jenis       text not null check (jenis in ('file', 'tautan')),
  nama        text not null check (char_length(nama) <= 255),
  path_file   text,            -- path di bucket 'lampiran': {user_id}/{task_id}/{nama_file}
  url         text,            -- untuk jenis 'tautan'
  tipe        text,            -- MIME type
  ukuran      bigint check (ukuran between 0 and 10485760),   -- maks 10 MB
  dibuat_pada timestamptz not null default now(),
  constraint attachments_isi check (
    (jenis = 'file' and path_file is not null) or (jenis = 'tautan' and url is not null)
  )
);
create index attachments_task_idx on public.attachments (task_id);

-- ---------- reminders (FR-REM) ----------
create table public.reminders (
  id             uuid primary key default gen_random_uuid(),
  task_id        uuid not null references public.tasks(id)    on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  kanal          public.kanal_pengingat not null,
  offset_menit   integer not null,                  -- berapa menit sebelum deadline
  waktu_kirim    timestamptz not null,
  ditunda_sampai timestamptz,                       -- snooze (FR-REM-05)
  terkirim       boolean not null default false,
  terkirim_pada  timestamptz,
  dibuat_pada    timestamptz not null default now(),
  unique (task_id, user_id, kanal, offset_menit)
);
-- Dipakai Edge Function send-reminders untuk menarik pengingat yang jatuh tempo
create index reminders_antrean_idx on public.reminders (waktu_kirim) where not terkirim;

-- ---------- notifications: notifikasi dalam aplikasi (FR-REM-02) ----------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  tipe        text not null default 'pengingat' check (tipe in ('pengingat', 'kelas', 'sistem')),
  judul       text not null,
  isi         text,
  task_id     uuid references public.tasks(id) on delete cascade,
  dibaca_pada timestamptz,
  dibuat_pada timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, dibuat_pada desc);

-- ---------- Trigger updated-at ----------
create trigger profiles_diubah     before update on public.profiles      for each row execute function public.set_diubah_pada();
create trigger classes_diubah      before update on public.classes       for each row execute function public.set_diubah_pada();
create trigger tasks_diubah        before update on public.tasks         for each row execute function public.set_diubah_pada();
create trigger task_progress_diubah before update on public.task_progress for each row execute function public.set_diubah_pada();
