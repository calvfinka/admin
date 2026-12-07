-- Traffic artikel untuk panel admin (tab Blog). Aman dijalankan ulang.
-- Sumber data: blog_stats (total) + blog_view_log (pembaca unik per hari, WIB, disimpan 30 hari) yang diisi blog_hit() dari situs blog.
-- Hanya angka agregat; tidak ada vid/ID pengunjung yang keluar. Hanya untuk pengguna login (authenticated).
create or replace function public.blog_traffic_admin()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  with t as (select (now() at time zone 'Asia/Jakarta')::date d)
  select coalesce(jsonb_agg(jsonb_build_object(
    'k', s.post_key,
    'v', s.views,
    'd', coalesce((
      select jsonb_object_agg(x.day::text, x.n)
      from (select l.day, count(*) n from blog_view_log l
            where l.post_key = s.post_key and l.day >= (select d from t) - 6
            group by l.day) x), '{}'::jsonb)
  )), '[]'::jsonb)
  from blog_stats s
$$;
revoke all on function public.blog_traffic_admin() from public, anon;
grant execute on function public.blog_traffic_admin() to authenticated;
