-- =====================================================================
-- Student TaskMate · Migrasi 1/6 · Skema inti (R1)
-- Ekstensi, tipe enum, profil, kelas, tugas, progres, pengingat
-- Acuan: SKPL v1.0 bagian 3, 4, 7
-- =====================================================================

create extension if not exists pg_trgm  with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tipe enum ----------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'peran_pengguna') THEN
    CREATE TYPE public.peran_pengguna AS ENUM ('pengurus', 'anggota');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'peran_kelas') THEN
    CREATE TYPE public.peran_kelas AS ENUM ('pengurus', 'anggota');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'jenjang') THEN
    CREATE TYPE public.jenjang AS ENUM ('sd', 'smp', 'sma_smk', 'diploma', 'sarjana', 'pascasarjana', 'lainnya');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'jenis_tugas') THEN
    CREATE TYPE public.jenis_tugas AS ENUM ('pr', 'ujian', 'kuis', 'laporan', 'proyek');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'prioritas_tugas') THEN
    CREATE TYPE public.prioritas_tugas AS ENUM ('rendah', 'sedang', 'tinggi');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_tugas') THEN
    CREATE TYPE public.status_tugas AS ENUM ('belum_selesai', 'sedang_dikerjakan', 'selesai');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'kanal_pengingat') THEN
    CREATE TYPE public.kanal_pengingat AS ENUM ('in_app', 'email', 'push');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'jenis_ujian') THEN
    CREATE TYPE public.jenis_ujian AS ENUM ('uts', 'uas', 'ulangan', 'lainnya');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'jenis_sesi') THEN
    CREATE TYPE public.jenis_sesi AS ENUM ('fokus', 'istirahat');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tingkat_ringkasan') THEN
    CREATE TYPE public.tingkat_ringkasan AS ENUM ('sederhana', 'standar', 'mendalam');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'jenis_ai_job') THEN
    CREATE TYPE public.jenis_ai_job AS ENUM ('ringkasan', 'kuis', 'tanya_materi', 'flashcard');
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_ai_job') THEN
    CREATE TYPE public.status_ai_job AS ENUM ('antre', 'diproses', 'selesai', 'gagal');
  END IF;
END $$;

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
-- =====================================================================
-- Student TaskMate · Migrasi 2/6 · Jadwal, belajar, nilai, AI (R2–R3)
-- Acuan: SKPL v1.0 bagian 4.5 – 4.9, 7
-- =====================================================================

-- ---------- schedules (FR-JDW-01) ----------
create table public.schedules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete cascade,
  hari        smallint not null check (hari between 1 and 7),   -- 1 = Senin ... 7 = Minggu (ISO)
  jam_mulai   time not null,
  jam_selesai time not null,
  ruang       text,
  dibuat_pada timestamptz not null default now(),
  constraint schedules_jam check (jam_selesai > jam_mulai)
);
create index schedules_user_hari_idx on public.schedules (user_id, hari, jam_mulai);

-- ---------- exams (FR-JDW-03) ----------
create table public.exams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  jenis       public.jenis_ujian not null default 'lainnya',
  tanggal     timestamptz not null,
  materi      text,
  ruang       text,
  dibuat_pada timestamptz not null default now()
);
create index exams_user_tanggal_idx on public.exams (user_id, tanggal);

-- ---------- study_sessions: timer fokus (FR-STD-01) ----------
create table public.study_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  task_id     uuid references public.tasks(id)    on delete set null,
  subject_id  uuid references public.subjects(id) on delete set null,
  mulai       timestamptz not null default now(),
  durasi      integer not null default 0 check (durasi >= 0),   -- detik
  jenis       public.jenis_sesi not null default 'fokus',
  dibuat_pada timestamptz not null default now()
);
create index study_sessions_user_mulai_idx on public.study_sessions (user_id, mulai desc);

-- ---------- notes (FR-STD-02) ----------
create table public.notes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  subject_id   uuid references public.subjects(id) on delete set null,
  judul        text not null default '' check (char_length(judul) <= 200),
  isi          text not null default '',
  dibuat_ai    boolean not null default false,       -- label "dibuat AI" (FR-AI-06)
  dibuat_pada  timestamptz not null default now(),
  diubah_pada  timestamptz not null default now(),
  pencarian    tsvector generated always as
               (to_tsvector('simple'::regconfig, coalesce(judul, '') || ' ' || coalesce(isi, ''))) stored
);
create index notes_user_idx       on public.notes (user_id, diubah_pada desc);
create index notes_pencarian_idx  on public.notes using gin (pencarian);

-- ---------- flashcards (FR-STD-03, R3) — pengulangan berjarak ala SM-2 ----------
create table public.flashcard_decks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  subject_id  uuid references public.subjects(id) on delete set null,
  nama        text not null check (char_length(nama) between 1 and 100),
  dibuat_pada timestamptz not null default now()
);

create table public.flashcards (
  id            uuid primary key default gen_random_uuid(),
  deck_id       uuid not null references public.flashcard_decks(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  depan         text not null,
  belakang      text not null,
  tingkat_hafal smallint not null default 0 check (tingkat_hafal between 0 and 5),
  faktor_mudah  numeric(4,2) not null default 2.50 check (faktor_mudah >= 1.30),
  interval_hari integer not null default 0 check (interval_hari >= 0),
  pengulangan   integer not null default 0 check (pengulangan >= 0),
  jadwal_ulang  timestamptz not null default now(),
  dibuat_ai     boolean not null default false,
  dibuat_pada   timestamptz not null default now(),
  diubah_pada   timestamptz not null default now()
);
create index flashcards_jatuh_tempo_idx on public.flashcards (user_id, jadwal_ulang);
create index flashcards_deck_idx        on public.flashcards (deck_id);

-- ---------- grades (FR-STD-06, R3) ----------
create table public.grades (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  subject_id  uuid not null references public.subjects(id) on delete cascade,
  komponen    text not null check (char_length(komponen) between 1 and 100),   -- UTS, UAS, Tugas, ...
  nilai       numeric(5,2) not null check (nilai between 0 and 100),
  bobot       numeric(5,2) not null default 100 check (bobot > 0 and bobot <= 100),
  semester    text not null default '',
  dibuat_pada timestamptz not null default now()
);
create index grades_user_subject_idx on public.grades (user_id, subject_id);

-- ---------- ai_jobs (FR-AI) — hanya ditulis Edge Function (service role) ----------
create table public.ai_jobs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  jenis          public.jenis_ai_job not null,
  status         public.status_ai_job not null default 'antre',
  tingkat        public.tingkat_ringkasan not null default 'standar',
  judul          text,
  sumber_path    text,            -- path file di bucket 'materi' (jika ada)
  input_hash     text,            -- sha256 input, untuk cache hasil ringkasan
  hasil          text,
  token_terpakai integer not null default 0 check (token_terpakai >= 0),
  galat          text,
  dibuat_pada    timestamptz not null default now(),
  selesai_pada   timestamptz
);
create index ai_jobs_user_hari_idx on public.ai_jobs (user_id, dibuat_pada desc);
create index ai_jobs_cache_idx     on public.ai_jobs (user_id, input_hash, jenis, tingkat)
  where status = 'selesai' and input_hash is not null;

-- ---------- push_subscriptions: Web Push VAPID (6.3, R2) ----------
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  dibuat_pada timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create trigger notes_diubah      before update on public.notes      for each row execute function public.set_diubah_pada();
create trigger flashcards_diubah before update on public.flashcards for each row execute function public.set_diubah_pada();
-- =====================================================================
-- Student TaskMate · Migrasi 3/6 · Fungsi bantu & trigger
-- =====================================================================

-- ---------- Helper untuk RLS (SECURITY DEFINER agar tidak rekursif) ----------
create or replace function public.is_class_member(p_kelas uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members
                 where kelas_id = p_kelas and user_id = auth.uid());
$$;

create or replace function public.is_class_pengurus(p_kelas uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members
                 where kelas_id = p_kelas and user_id = auth.uid() and peran_di_kelas = 'pengurus');
$$;

create or replace function public.adalah_pengurus_akun()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and peran = 'pengurus');
$$;

create or replace function public.can_view_task(p_task uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task
      and (t.user_id = auth.uid()
           or (t.kelas_id is not null and public.is_class_member(t.kelas_id)))
  );
$$;

create or replace function public.can_manage_task(p_task uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task
      and (t.user_id = auth.uid()
           or (t.kelas_id is not null and public.is_class_pengurus(t.kelas_id)))
  );
$$;

create or replace function public.zona_saya()
returns text language sql stable set search_path = '' as $$
  select coalesce((select zona_waktu from public.profiles where id = auth.uid()), 'Asia/Jakarta');
$$;

-- ---------- Profil otomatis saat user baru mendaftar ----------
create or replace function public.trg_user_baru()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nama)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'full_name', ''),
                   nullif(new.raw_user_meta_data->>'name', ''),
                   split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.trg_user_baru();

-- ---------- Peran dipilih sekali (FR-AUTH-02) & persetujuan ortu hanya server ----------
create or replace function public.trg_profil_lindungi()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then            -- permintaan dari klien (bukan service role / SQL editor)
    if old.peran is not null and new.peran is distinct from old.peran then
      raise exception 'peran_tidak_dapat_diubah' using errcode = '42501';
    end if;
    new.ortu_disetujui_at := old.ortu_disetujui_at;
  end if;
  return new;
end $$;

create trigger profiles_lindungi
  before update on public.profiles
  for each row execute function public.trg_profil_lindungi();

-- ---------- Pembuat kelas otomatis jadi pengurus ----------
create or replace function public.trg_kelas_baru()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.pembuat is not null then
    insert into public.class_members (kelas_id, user_id, peran_di_kelas)
    values (new.id, new.pembuat, 'pengurus')
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger classes_pembuat_jadi_pengurus
  after insert on public.classes
  for each row execute function public.trg_kelas_baru();

-- ---------- Penjadwalan pengingat (FR-REM-01, FR-REM-02) ----------
-- Membuat pengingat in_app + email untuk satu pengguna pada satu tugas,
-- memakai offset dari profiles.pengaturan.pengingat_menit (bawaan H-3, H-1, 3 jam).
create or replace function public.jadwalkan_pengingat(p_task uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_deadline timestamptz;
  v_status   public.status_tugas;
  v_offsets  jsonb;
  v_off      int;
  v_kanal    public.kanal_pengingat;
begin
  select deadline into v_deadline from public.tasks where id = p_task;
  if v_deadline is null then return; end if;

  delete from public.reminders where task_id = p_task and user_id = p_user and not terkirim;

  select status into v_status from public.task_progress where task_id = p_task and user_id = p_user;
  if v_status = 'selesai' then return; end if;

  select coalesce(pengaturan->'pengingat_menit', '[4320,1440,180]'::jsonb)
    into v_offsets from public.profiles where id = p_user;
  if v_offsets is null then return; end if;

  for v_off in select (jsonb_array_elements_text(v_offsets))::int loop
    if v_deadline - make_interval(mins => v_off) > now() then
      foreach v_kanal in array array['in_app', 'email']::public.kanal_pengingat[] loop
        insert into public.reminders (task_id, user_id, kanal, offset_menit, waktu_kirim)
        values (p_task, p_user, v_kanal, v_off, v_deadline - make_interval(mins => v_off))
        on conflict do nothing;
      end loop;
    end if;
  end loop;
end $$;

-- Jadwalkan untuk semua penerima tugas (pemilik, atau seluruh anggota kelas)
create or replace function public.jadwalkan_pengingat_semua(p_task uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  r record;
begin
  select * into t from public.tasks where id = p_task;
  if not found then return; end if;
  if t.user_id is not null then
    perform public.jadwalkan_pengingat(t.id, t.user_id);
  else
    for r in select user_id from public.class_members where kelas_id = t.kelas_id loop
      perform public.jadwalkan_pengingat(t.id, r.user_id);
    end loop;
  end if;
end $$;

create or replace function public.trg_task_setelah_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null then
    insert into public.task_progress (task_id, user_id) values (new.id, new.user_id)
    on conflict do nothing;
  end if;
  perform public.jadwalkan_pengingat_semua(new.id);
  return new;
end $$;

create trigger tasks_setelah_insert
  after insert on public.tasks
  for each row execute function public.trg_task_setelah_insert();

create or replace function public.trg_task_deadline_berubah()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reminders where task_id = new.id;   -- termasuk yang sudah terkirim
  perform public.jadwalkan_pengingat_semua(new.id);
  return new;
end $$;

create trigger tasks_deadline_berubah
  after update of deadline on public.tasks
  for each row when (old.deadline is distinct from new.deadline)
  execute function public.trg_task_deadline_berubah();

-- Status berubah: isi selesai_pada, hentikan / hidupkan lagi pengingat
create or replace function public.trg_progress_sebelum()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'selesai' then
    if tg_op = 'INSERT' or old.status <> 'selesai' then new.selesai_pada := now(); end if;
  else
    new.selesai_pada := null;
  end if;
  return new;
end $$;

create trigger task_progress_sebelum
  before insert or update of status on public.task_progress
  for each row execute function public.trg_progress_sebelum();

create or replace function public.trg_progress_sesudah()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'selesai' then
    delete from public.reminders
    where task_id = new.task_id and user_id = new.user_id and not terkirim;
  elsif tg_op = 'UPDATE' and old.status = 'selesai' then
    perform public.jadwalkan_pengingat(new.task_id, new.user_id);
  end if;
  return new;
end $$;

create trigger task_progress_sesudah
  after insert or update of status on public.task_progress
  for each row execute function public.trg_progress_sesudah();

-- Anggota baru: jadwalkan pengingat untuk tugas kelas yang masih berjalan
create or replace function public.trg_anggota_bergabung()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.tasks where kelas_id = new.kelas_id and deadline > now() loop
    perform public.jadwalkan_pengingat(r.id, new.user_id);
  end loop;
  return new;
end $$;

create trigger class_members_bergabung
  after insert on public.class_members
  for each row execute function public.trg_anggota_bergabung();

-- Anggota keluar / dikeluarkan: bersihkan data pribadinya pada tugas kelas tsb
create or replace function public.trg_anggota_keluar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reminders r using public.tasks t
   where r.task_id = t.id and t.kelas_id = old.kelas_id and r.user_id = old.user_id;
  delete from public.task_progress p using public.tasks t
   where p.task_id = t.id and t.kelas_id = old.kelas_id and p.user_id = old.user_id;
  delete from public.subtasks s using public.tasks t
   where s.task_id = t.id and t.kelas_id = old.kelas_id and s.user_id = old.user_id;
  return old;
end $$;

create trigger class_members_keluar
  after delete on public.class_members
  for each row execute function public.trg_anggota_keluar();
-- =====================================================================
-- Student TaskMate · Migrasi 4/6 · Row Level Security & Storage (NFR-03)
-- =====================================================================

alter table public.profiles           enable row level security;
alter table public.classes            enable row level security;
alter table public.class_members      enable row level security;
alter table public.subjects           enable row level security;
alter table public.tasks              enable row level security;
alter table public.task_progress      enable row level security;
alter table public.subtasks           enable row level security;
alter table public.attachments        enable row level security;
alter table public.reminders          enable row level security;
alter table public.notifications      enable row level security;
alter table public.schedules          enable row level security;
alter table public.exams              enable row level security;
alter table public.study_sessions     enable row level security;
alter table public.notes              enable row level security;
alter table public.flashcard_decks    enable row level security;
alter table public.flashcards         enable row level security;
alter table public.grades             enable row level security;
alter table public.ai_jobs            enable row level security;
alter table public.push_subscriptions enable row level security;

-- ---------- profiles ----------
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and ortu_disetujui_at is null);
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- classes ----------
create policy classes_select on public.classes for select to authenticated
  using (pembuat = (select auth.uid()) or public.is_class_member(id));
create policy classes_insert on public.classes for insert to authenticated
  with check (pembuat = (select auth.uid()) and public.adalah_pengurus_akun());
create policy classes_update on public.classes for update to authenticated
  using (public.is_class_pengurus(id)) with check (public.is_class_pengurus(id));
create policy classes_delete on public.classes for delete to authenticated
  using (pembuat = (select auth.uid()));
revoke update on public.classes from authenticated;
grant  update (nama, deskripsi) on public.classes to authenticated;   -- kode lewat ganti_kode_kelas()

-- ---------- class_members (bergabung hanya lewat gabung_kelas()) ----------
create policy class_members_select on public.class_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_class_pengurus(kelas_id));
create policy class_members_update on public.class_members for update to authenticated
  using (public.is_class_pengurus(kelas_id)) with check (public.is_class_pengurus(kelas_id));
create policy class_members_delete on public.class_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_class_pengurus(kelas_id));
revoke insert, update on public.class_members from authenticated;
grant  update (peran_di_kelas) on public.class_members to authenticated;

-- ---------- tasks ----------
create policy tasks_select on public.tasks for select to authenticated
  using (user_id = (select auth.uid())
         or (kelas_id is not null and public.is_class_member(kelas_id)));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    pembuat = (select auth.uid()) and (
      (user_id = (select auth.uid()) and kelas_id is null)
      or (user_id is null and kelas_id is not null and public.is_class_pengurus(kelas_id))
    ));
create policy tasks_update on public.tasks for update to authenticated
  using (user_id = (select auth.uid())
         or (kelas_id is not null and public.is_class_pengurus(kelas_id)))
  with check (
    (user_id = (select auth.uid()) and kelas_id is null)
    or (user_id is null and kelas_id is not null and public.is_class_pengurus(kelas_id)));
create policy tasks_delete on public.tasks for delete to authenticated
  using (user_id = (select auth.uid())
         or (kelas_id is not null and public.is_class_pengurus(kelas_id)));

-- ---------- task_progress & subtasks (pribadi per pengguna) ----------
create policy task_progress_kelola on public.task_progress for all to authenticated
  using (user_id = (select auth.uid()) and public.can_view_task(task_id))
  with check (user_id = (select auth.uid()) and public.can_view_task(task_id));

create policy subtasks_kelola on public.subtasks for all to authenticated
  using (user_id = (select auth.uid()) and public.can_view_task(task_id))
  with check (user_id = (select auth.uid()) and public.can_view_task(task_id));

-- ---------- attachments ----------
create policy attachments_select on public.attachments for select to authenticated
  using (public.can_view_task(task_id));
create policy attachments_insert on public.attachments for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_manage_task(task_id));
create policy attachments_delete on public.attachments for delete to authenticated
  using (public.can_manage_task(task_id));

-- ---------- reminders (dibuat sistem; pengguna hanya melihat & menunda) ----------
create policy reminders_select on public.reminders for select to authenticated
  using (user_id = (select auth.uid()));
create policy reminders_update on public.reminders for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.reminders from authenticated;
grant  update (ditunda_sampai) on public.reminders to authenticated;

-- ---------- notifications ----------
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update on public.notifications from authenticated;
grant  update (dibaca_pada) on public.notifications to authenticated;

-- ---------- ai_jobs (ditulis Edge Function dengan service role) ----------
create policy ai_jobs_select on public.ai_jobs for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_jobs_delete on public.ai_jobs for delete to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update on public.ai_jobs from authenticated;

-- ---------- Tabel milik pribadi: satu kebijakan "pemilik" ----------
do $$
declare t text;
begin
  foreach t in array array['subjects','schedules','exams','study_sessions','notes',
                           'flashcard_decks','flashcards','grades','push_subscriptions']
  loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_pemilik', t);
  end loop;
end $$;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('lampiran', 'lampiran', false, 10485760,
   array['application/pdf','image/png','image/jpeg','image/webp',
         'application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('materi', 'materi', false, 10485760,
   array['application/pdf','text/plain',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

-- lampiran: path {user_id}/{task_id}/{file}; anggota kelas boleh membaca lampiran tugas kelas
create policy lampiran_select on storage.objects for select to authenticated
  using (bucket_id = 'lampiran' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.attachments a where a.path_file = name)   -- difilter RLS attachments
  ));
create policy lampiran_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'lampiran' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy lampiran_update on storage.objects for update to authenticated
  using (bucket_id = 'lampiran' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy lampiran_delete on storage.objects for delete to authenticated
  using (bucket_id = 'lampiran' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- materi (unggahan untuk AI Summarizer): hanya pemilik
create policy materi_pemilik on storage.objects for all to authenticated
  using (bucket_id = 'materi' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'materi' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- =====================================================================
-- Student TaskMate · Migrasi 5/6 · View untuk frontend (security_invoker → RLS tetap berlaku)
-- =====================================================================

-- Satu daftar tugas untuk pengguna: tugas pribadi + tugas kelas, lengkap dengan
-- status pribadi, flag terlambat (FR-TGS-09), dan persentase subtugas (FR-TGS-03).
create view public.v_tugas_saya with (security_invoker = true) as
select
  t.id, t.user_id, t.kelas_id, t.pembuat, t.judul, t.deskripsi, t.subject_id,
  coalesce(s.nama, t.mapel_nama) as mapel,
  s.warna as mapel_warna,
  t.jenis, t.deadline, t.prioritas, t.estimasi_durasi_menit, t.bobot, t.ulang,
  coalesce(p.status, 'belum_selesai'::public.status_tugas) as status,
  p.selesai_pada,
  (coalesce(p.status, 'belum_selesai'::public.status_tugas) <> 'selesai' and t.deadline < now()) as terlambat,
  coalesce(st.total, 0)   as subtugas_total,
  coalesce(st.selesai, 0) as subtugas_selesai,
  case
    when coalesce(p.status, 'belum_selesai'::public.status_tugas) = 'selesai' then 100
    when coalesce(st.total, 0) = 0 then 0
    else round(100.0 * st.selesai / st.total)::int
  end as progres_persen,
  t.dibuat_pada, t.diubah_pada
from public.tasks t
left join public.subjects s       on s.id = t.subject_id
left join public.task_progress p  on p.task_id = t.id and p.user_id = auth.uid()
left join lateral (
  select count(*) as total, count(*) filter (where x.selesai) as selesai
  from public.subtasks x where x.task_id = t.id and x.user_id = auth.uid()
) st on true;

-- Kartu ringkasan beranda (FR-PRG-01)
create view public.v_ringkasan_progres with (security_invoker = true) as
select
  count(*) filter (where status = 'selesai')                       as selesai,
  count(*) filter (where status <> 'selesai' and not terlambat)    as tertunda,
  count(*) filter (where terlambat)                                as terlambat
from public.v_tugas_saya;

-- Statistik (FR-PRG-02)
create view public.v_fokus_mingguan with (security_invoker = true) as
select date_trunc('week', mulai at time zone public.zona_saya())::date as minggu,
       round(sum(durasi) / 3600.0, 2) as jam_fokus,
       count(*)                       as jumlah_sesi
from public.study_sessions
where user_id = auth.uid() and jenis = 'fokus'
group by 1;

create view public.v_selesai_per_mapel with (security_invoker = true) as
select coalesce(mapel, 'Tanpa mapel') as mapel,
       count(*) filter (where status = 'selesai') as selesai,
       count(*)                                   as total
from public.v_tugas_saya
group by 1;

-- Nilai (FR-STD-06). Skala konversi bawaan; sesuaikan dengan kebijakan kampus.
create or replace function public.nilai_ke_mutu(p_nilai numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_nilai >= 85 then 4.00
    when p_nilai >= 80 then 3.70
    when p_nilai >= 75 then 3.30
    when p_nilai >= 70 then 3.00
    when p_nilai >= 65 then 2.70
    when p_nilai >= 60 then 2.30
    when p_nilai >= 55 then 2.00
    when p_nilai >= 40 then 1.00
    else 0.00 end;
$$;

create view public.v_nilai_mapel with (security_invoker = true) as
select g.subject_id, s.nama as mapel, g.semester, s.sks,
       round(sum(g.nilai * g.bobot) / nullif(sum(g.bobot), 0), 2) as nilai_akhir,
       sum(g.bobot) as total_bobot
from public.grades g
join public.subjects s on s.id = g.subject_id
where g.user_id = auth.uid()
group by g.subject_id, s.nama, g.semester, s.sks;

create view public.v_ipk_semester with (security_invoker = true) as
select semester,
       round(sum(public.nilai_ke_mutu(nilai_akhir) * sks) / nullif(sum(sks), 0), 2) as ips,
       sum(sks) as total_sks
from public.v_nilai_mapel
where sks is not null and sks > 0
group by semester;
-- =====================================================================
-- Student TaskMate · Migrasi 6/6 · Fungsi RPC (dipanggil via supabase.rpc)
-- =====================================================================

-- Gabung kelas lewat kode / tautan undangan (FR-KLS-02)
create or replace function public.gabung_kelas(p_kode text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_kelas uuid;
begin
  if auth.uid() is null then raise exception 'belum_login' using errcode = '28000'; end if;
  select id into v_kelas from public.classes where kode_kelas = upper(trim(p_kode));
  if v_kelas is null then raise exception 'kode_kelas_tidak_valid' using errcode = 'P0002'; end if;
  insert into public.class_members (kelas_id, user_id) values (v_kelas, auth.uid())
  on conflict do nothing;
  return v_kelas;
end $$;

-- Ganti kode kelas (FR-KLS-06)
create or replace function public.ganti_kode_kelas(p_kelas uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_kode text;
begin
  if not public.is_class_pengurus(p_kelas) then
    raise exception 'akses_ditolak' using errcode = '42501';
  end if;
  v_kode := public.buat_kode_kelas();
  update public.classes set kode_kelas = v_kode where id = p_kelas;
  return v_kode;
end $$;

-- Daftar anggota kelas (nama saja; profil lengkap tetap privat)
create or replace function public.anggota_kelas(p_kelas uuid)
returns table (user_id uuid, nama text, peran_di_kelas public.peran_kelas, bergabung_pada timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_member(p_kelas) then
    raise exception 'akses_ditolak' using errcode = '42501';
  end if;
  return query
    select m.user_id, p.nama, m.peran_di_kelas, m.bergabung_pada
    from public.class_members m join public.profiles p on p.id = m.user_id
    where m.kelas_id = p_kelas
    order by m.peran_di_kelas, p.nama;
end $$;

-- Rekap penyelesaian tugas kelas untuk pengurus (FR-KLS-05)
create or replace function public.rekap_tugas_kelas(p_kelas uuid)
returns table (task_id uuid, judul text, deadline timestamptz,
               total_anggota int, selesai int, sedang_dikerjakan int, belum int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_pengurus(p_kelas) then
    raise exception 'akses_ditolak' using errcode = '42501';
  end if;
  return query
    select t.id, t.judul, t.deadline,
           count(m.user_id)::int,
           (count(*) filter (where p.status = 'selesai'))::int,
           (count(*) filter (where p.status = 'sedang_dikerjakan'))::int,
           (count(m.user_id) - count(*) filter (where p.status in ('selesai', 'sedang_dikerjakan')))::int
    from public.tasks t
    join public.class_members m on m.kelas_id = t.kelas_id
    left join public.task_progress p on p.task_id = t.id and p.user_id = m.user_id
    where t.kelas_id = p_kelas
    group by t.id
    order by t.deadline;
end $$;

-- Deteksi bentrok deadline (FR-REM-03).
-- Mengembalikan tugas belum selesai milik pengguna dalam ±p_jendela_jam dari p_deadline,
-- hanya jika jumlahnya >= p_ambang (bawaan: 2 tugas lain → dengan tugas baru jadi 3).
create or replace function public.deteksi_bentrok(
  p_deadline timestamptz, p_jendela_jam int default 24,
  p_abaikan uuid default null, p_ambang int default 2)
returns table (task_id uuid, judul text, jenis public.jenis_tugas, deadline timestamptz,
               mapel text, prioritas public.prioritas_tugas)
language sql stable set search_path = '' as $$
  select x.id, x.judul, x.jenis, x.deadline, x.mapel, x.prioritas
  from (
    select v.id, v.judul, v.jenis, v.deadline, v.mapel, v.prioritas, count(*) over () as total
    from public.v_tugas_saya v
    where v.status <> 'selesai'
      and v.deadline between p_deadline - make_interval(hours => p_jendela_jam)
                         and p_deadline + make_interval(hours => p_jendela_jam)
      and (p_abaikan is null or v.id <> p_abaikan)
  ) x
  where x.total >= p_ambang
  order by x.deadline;
$$;

-- Saran hari pengerjaan: hari sebelum deadline dengan beban tugas paling ringan (UC-02)
create or replace function public.saran_hari_pengerjaan(p_deadline timestamptz, p_hari_mundur int default 7)
returns table (hari date, jumlah_tugas int)
language sql stable set search_path = '' as $$
  with z as (select public.zona_saya() as zona),
  kandidat as (
    select ((p_deadline at time zone z.zona)::date - n) as hari
    from z, generate_series(1, p_hari_mundur) n
  )
  select k.hari,
         (select count(*)::int from public.v_tugas_saya v, z
          where v.status <> 'selesai' and (v.deadline at time zone z.zona)::date = k.hari) as jumlah_tugas
  from kandidat k, z
  where k.hari >= (now() at time zone z.zona)::date
  order by 2 asc, k.hari desc;
$$;

-- Sisa kuota AI harian (FR-AI-05). Ubah konstanta batas sesuai kebutuhan.
create or replace function public.ai_sisa_kuota(p_user uuid default auth.uid())
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  batas constant int := 10;
  v_zona text;
  v_pakai int;
begin
  if p_user is distinct from auth.uid() and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'akses_ditolak' using errcode = '42501';
  end if;
  select zona_waktu into v_zona from public.profiles where id = p_user;
  v_zona := coalesce(v_zona, 'Asia/Jakarta');
  select count(*) into v_pakai from public.ai_jobs
   where user_id = p_user and status <> 'gagal'
     and dibuat_pada >= (date_trunc('day', now() at time zone v_zona) at time zone v_zona);
  return greatest(batas - v_pakai, 0);
end $$;

-- Ekspor seluruh data pengguna (NFR-04). RLS tetap berlaku (security invoker).
create or replace function public.ekspor_data_saya()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'diekspor_pada',   now(),
    'profil',          (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'subjects',        coalesce((select jsonb_agg(to_jsonb(x)) from public.subjects x        where x.user_id = auth.uid()), '[]'),
    'tasks',           coalesce((select jsonb_agg(to_jsonb(x)) from public.tasks x           where x.user_id = auth.uid()), '[]'),
    'task_progress',   coalesce((select jsonb_agg(to_jsonb(x)) from public.task_progress x  where x.user_id = auth.uid()), '[]'),
    'subtasks',        coalesce((select jsonb_agg(to_jsonb(x)) from public.subtasks x        where x.user_id = auth.uid()), '[]'),
    'schedules',       coalesce((select jsonb_agg(to_jsonb(x)) from public.schedules x       where x.user_id = auth.uid()), '[]'),
    'exams',           coalesce((select jsonb_agg(to_jsonb(x)) from public.exams x           where x.user_id = auth.uid()), '[]'),
    'study_sessions',  coalesce((select jsonb_agg(to_jsonb(x)) from public.study_sessions x  where x.user_id = auth.uid()), '[]'),
    'notes',           coalesce((select jsonb_agg(to_jsonb(x) - 'pencarian') from public.notes x where x.user_id = auth.uid()), '[]'),
    'flashcard_decks', coalesce((select jsonb_agg(to_jsonb(x)) from public.flashcard_decks x where x.user_id = auth.uid()), '[]'),
    'flashcards',      coalesce((select jsonb_agg(to_jsonb(x)) from public.flashcards x      where x.user_id = auth.uid()), '[]'),
    'grades',          coalesce((select jsonb_agg(to_jsonb(x)) from public.grades x          where x.user_id = auth.uid()), '[]'),
    'keanggotaan_kelas', coalesce((select jsonb_agg(to_jsonb(x)) from public.class_members x where x.user_id = auth.uid()), '[]')
  );
$$;

-- Hapus akun beserta seluruh datanya (FR-AUTH-04) — cascade dari auth.users.
-- CATATAN: hapus dulu file di Storage lewat Storage API dari klien/Edge Function;
-- menghapus baris storage.objects lewat SQL tidak menghapus file aslinya.
create or replace function public.hapus_akun()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'belum_login' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- Hak eksekusi: RPC hanya untuk pengguna login ----------
revoke execute on function
  public.gabung_kelas(text), public.ganti_kode_kelas(uuid), public.anggota_kelas(uuid),
  public.rekap_tugas_kelas(uuid), public.deteksi_bentrok(timestamptz, int, uuid, int),
  public.saran_hari_pengerjaan(timestamptz, int), public.ai_sisa_kuota(uuid),
  public.ekspor_data_saya(), public.hapus_akun()
from public, anon;
grant execute on function
  public.gabung_kelas(text), public.ganti_kode_kelas(uuid), public.anggota_kelas(uuid),
  public.rekap_tugas_kelas(uuid), public.deteksi_bentrok(timestamptz, int, uuid, int),
  public.saran_hari_pengerjaan(timestamptz, int), public.ai_sisa_kuota(uuid),
  public.ekspor_data_saya(), public.hapus_akun()
to authenticated, service_role;
