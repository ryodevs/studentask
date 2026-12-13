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
