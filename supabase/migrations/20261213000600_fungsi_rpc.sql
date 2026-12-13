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
