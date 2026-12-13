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
