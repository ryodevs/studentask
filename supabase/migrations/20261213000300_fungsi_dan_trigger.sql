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
