-- =====================================================================
-- Student TaskMate · REMOVE ALL TABLES · Hapus semua data di database
-- PERINGATAN: Ini akan MENGHAPUS SEMUA TABEL, DATA, DAN ENUM di skema public
-- Jalankan hanya jika Anda benar-benar ingin menghapus semua data
-- =====================================================================

-- Nonaktifkan RLS sementara agar drop table tidak diblokir
DO $$
DECLARE
    r record;
BEGIN
    -- Nonaktifkan RLS pada semua tabel
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
        EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', r.tablename);
    END LOOP;
END $$;

-- Hapus semua foreign key constraints terlebih dahulu
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (
        SELECT conname, conrelid::regclass AS table_name
        FROM pg_constraint
        WHERE contype = 'f' AND connamespace = 'public'::regnamespace
    ) LOOP
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.table_name, r.conname);
    END LOOP;
END $$;

-- Hapus semua tabel di skema public
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
        EXECUTE format('DROP TABLE IF EXISTS public.%I CASCADE', r.tablename);
    END LOOP;
END $$;

-- Hapus semua enum types di skema public
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (SELECT typname FROM pg_type WHERE typnamespace = 'public'::regnamespace AND typtype = 'e') LOOP
        EXECUTE format('DROP TYPE IF EXISTS public.%I CASCADE', r.typname);
    END LOOP;
END $$;

-- Hapus semua fungsi di skema public (kecuali built-in)
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace) LOOP
        EXECUTE format('DROP FUNCTION IF EXISTS public.%I CASCADE', r.proname);
    END LOOP;
END $$;

-- Hapus semua views di skema public
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (SELECT tablename FROM pg_views WHERE schemaname = 'public') LOOP
        EXECUTE format('DROP VIEW IF EXISTS public.%I CASCADE', r.tablename);
    END LOOP;
END $$;

-- Hapus semua indexes di skema public (jika masih ada)
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (SELECT indexname, indexrelid::regclass AS idx FROM pg_indexes WHERE schemaname = 'public') LOOP
        EXECUTE format('DROP INDEX IF EXISTS public.%I CASCADE', r.idx);
    END LOOP;
END $$;

-- Hapus bucket Storage 'lampiran' dan 'materi' (jika ada)
DELETE FROM storage.buckets WHERE id IN ('lampiran', 'materi');

-- Verifikasi: semua tabel harus sudah hilang
SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- =====================================================================
-- SELESAI. Semua tabel di skema public telah dihapus.
-- =====================================================================
