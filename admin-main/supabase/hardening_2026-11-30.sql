-- hardening_2026-11-30.sql
-- Catatan perapian keamanan Supabase (proyek infobarengan), Langkah A-C.
-- SUDAH diterapkan lewat migrasi (30 Nov 2026):
--   cabut_anon_fungsi_admin_dan_trigger, pagari_search_path_fungsi_biasa,
--   amankan_view_hak_tulis_dan_invoker, langkah_c_rapikan_policy_arsip_retensi.
-- Berkas ini idempotent: aman dijalankan ulang, dan dipakai untuk membuat ulang di proyek lain.
-- JANGAN jalankan schema_rbac.sql utuh; has_perm()/is_staff() di database memakai lapisan passkey
-- Pemilik yang tidak ada di repo.

-- =====================================================================
-- A1. Cabut hak anon dari fungsi admin dan fungsi khusus trigger
-- =====================================================================
-- Fungsi admin memeriksa izin di dalamnya; panel admin memakai authenticated.
revoke execute on function public.admin_set_featured(uuid, boolean, date, text, integer) from public, anon;
revoke execute on function public.admin_stats(integer) from public, anon;
revoke execute on function public.admin_users(text, integer, integer) from public, anon;
grant execute on function public.admin_set_featured(uuid, boolean, date, text, integer) to authenticated, service_role;
grant execute on function public.admin_stats(integer) to authenticated, service_role;
grant execute on function public.admin_users(text, integer, integer) to authenticated, service_role;

-- Fungsi trigger tidak dipanggil lewat API; hak EXECUTE tidak diperiksa saat trigger berjalan.
revoke execute on function public._trg_id_word_guard() from public, anon, authenticated;
revoke execute on function public.profiles_nick_guard() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- SENGAJA tidak dicabut dari anon:
--  - has_perm, is_admin, is_owner, admin_gate, artist_gate_ok: dipakai puluhan policy RLS.
--  - blog_hit, blog_like, blog_comment_add, track_hit, ad_click, submit_sponsor_lead,
--    stat_publik, arsip_daftar_koleksi: dipanggil situs sebagai tamu.
--  - browser_log, browser_report, browser_blocklist_*: belum jelas pemakaiannya (perlu keputusan).

-- =====================================================================
-- A2. search_path tetap pada 22 fungsi biasa (fungsi bawaan pg_trgm tidak disentuh)
-- =====================================================================
do $m$
declare r record; sisa int;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and p.proname in ('_admin_audit_immutable','_bl_int','_bl_txt','_event_batas_hapus','_events_boost_guard',
        '_forum_clean','_id_normalize_text','_inv_niches','_inv_tags','_mod_host','artist_link_ok','blog_touch',
        'events_set_published_at','gwm_norm','nick_compact','nick_issue','nick_make','places_touch',
        'rbac_all_perms','rbac_expand','stat_junk','stat_norm')
  loop
    execute format('alter function %s set search_path = public, pg_temp', r.fn);
  end loop;

  select count(*) into sisa
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
    and p.proname !~ '^(gin_|gtrgm_|similarity|word_sim|strict_word|show_|set_limit)'
    and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%');
  if sisa <> 0 then raise exception 'masih % fungsi tanpa search_path', sisa; end if;
end $m$;

-- =====================================================================
-- B. View hanya-baca; events_featured memakai hak pemanggil
-- =====================================================================
-- Sebelumnya anon/authenticated punya INSERT/UPDATE/DELETE/TRUNCATE pada view di public;
-- view sederhana bisa diubah otomatis dan melewati RLS karena berjalan sebagai pemilik.
do $m$
declare r record;
begin
  for r in
    select c.oid::regclass as v from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
  loop
    execute format('revoke insert, update, delete, truncate, references, trigger on %s from anon, authenticated', r.v);
  end loop;
end $m$;

-- events_featured: events/cities sudah punya policy baca publik, aman memakai hak pemanggil.
alter view public.events_featured set (security_invoker = true);

-- Tujuh view lain sengaja tetap SECURITY DEFINER karena tabel dasarnya tertutup untuk publik.
comment on view public.ads_live is 'Sengaja SECURITY DEFINER: ad_badges hanya bisa dibaca admin; view ini membuka kolom publik iklan aktif saja. Hanya-baca.';
comment on view public.blog_comments_public is 'Sengaja SECURITY DEFINER: blog_comments hanya untuk admin; view membuka komentar berstatus published. Hanya-baca.';
comment on view public.event_social is 'Sengaja SECURITY DEFINER: agregat jumlah minat/ajakan tanpa membuka baris event_interests. Hanya-baca.';
comment on view public.forum_city_stats is 'Sengaja SECURITY DEFINER: hanya hitungan; forum_waitlist dan forum_posts tertutup untuk publik. Hanya-baca.';
comment on view public.forum_posts_public is 'Sengaja SECURITY DEFINER: membuka nickname/verified dari profiles tanpa membuka tabel. Hanya-baca.';
comment on view public.forum_replies_public is 'Sengaja SECURITY DEFINER: membuka nickname/verified dari profiles tanpa membuka tabel. Hanya-baca.';
comment on view public.invitations_public is 'Sengaja SECURITY DEFINER: ajakan terbuka untuk publik tanpa membuka tabel invitations/profiles. Hanya-baca.';
comment on view public.events_featured is 'security_invoker: mengikuti RLS events/cities (baca publik untuk event terbit).';

-- =====================================================================
-- C1. View admin tidak untuk tamu
-- =====================================================================
revoke select on public.events_belum_lengkap from anon;

-- =====================================================================
-- C2. Tabel cadangan keluar dari schema public
-- =====================================================================
create schema if not exists arsip;
revoke all on schema arsip from public, anon, authenticated;
do $m$
begin
  if to_regclass('public.events_backup_1126') is not null then
    alter table public.events_backup_1126 set schema arsip;
  end if;
  if to_regclass('arsip.events_backup_1126') is not null then
    revoke all on table arsip.events_backup_1126 from public, anon, authenticated;
    alter table arsip.events_backup_1126 enable row level security;
  end if;
end $m$;

-- =====================================================================
-- C3. Retensi log: hapus baris lama tiap hari 03:23 WIB (20:23 UTC)
-- =====================================================================
-- site_hits & blog_view_log 180 hari; browser_events & sinkron_log 90 hari.
create or replace function public.log_purge() returns void
language plpgsql security definer set search_path = public as $f$
begin
  delete from public.site_hits      where at  < now() - interval '180 days';
  delete from public.blog_view_log  where day < current_date - 180;
  delete from public.browser_events where at  < now() - interval '90 days';
  delete from public.sinkron_log    where at  < now() - interval '90 days';
end $f$;
revoke execute on function public.log_purge() from public, anon, authenticated;
grant execute on function public.log_purge() to service_role;
select cron.unschedule(jobid) from cron.job where jobname = 'log_purge';
select cron.schedule('log_purge', '23 20 * * *', 'select public.log_purge()');

-- =====================================================================
-- C4. Bungkus auth.uid() menjadi (select auth.uid()) pada policy RLS
-- =====================================================================
-- Nilai sama, tetapi dihitung sekali per query (bukan per baris).
do $m$
declare r record; stmt text; w constant text := '( SELECT auth.uid() AS uid)'; sisa int;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public'
      and replace(coalesce(qual,'')||' '||coalesce(with_check,''), w, '') like '%auth.uid()%'
  loop
    stmt := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if r.qual is not null then
      stmt := stmt || ' using (' || replace(replace(replace(r.qual, w, '@@W@@'), 'auth.uid()', '(select auth.uid())'), '@@W@@', w) || ')';
    end if;
    if r.with_check is not null then
      stmt := stmt || ' with check (' || replace(replace(replace(r.with_check, w, '@@W@@'), 'auth.uid()', '(select auth.uid())'), '@@W@@', w) || ')';
    end if;
    execute stmt;
  end loop;

  select count(*) into sisa from pg_policies
  where schemaname = 'public'
    and replace(coalesce(qual,'')||' '||coalesce(with_check,''), w, '') like '%auth.uid()%';
  if sisa <> 0 then raise exception 'masih % policy dengan auth.uid() belum dibungkus', sisa; end if;
end $m$;

-- Belum dikerjakan (sengaja): policy ganda events & invitations (SELECT, authenticated) berisi aturan
-- berbeda; digabung dengan OR secara teori setara tetapi manfaatnya kecil.
