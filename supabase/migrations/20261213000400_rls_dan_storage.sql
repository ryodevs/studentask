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
