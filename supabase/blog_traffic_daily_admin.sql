-- Grafik traffic blog 7 hari di Beranda admin. Aman dijalankan ulang.
-- Menjumlahkan blog_view_log (pembaca unik per hari, WIB) semua artikel; hanya angka agregat.
-- Jalankan juga supabase/blog_traffic_admin.sql (untuk angka per artikel) bila belum.
create or replace function public.blog_traffic_daily_admin()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(x.day::text, x.n), '{}'::jsonb)
  from (select l.day, count(*) n from blog_view_log l
        where l.day >= (now() at time zone 'Asia/Jakarta')::date - 6
        group by l.day) x
$$;
revoke all on function public.blog_traffic_daily_admin() from public, anon;
grant execute on function public.blog_traffic_daily_admin() to authenticated;
