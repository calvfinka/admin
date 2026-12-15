-- Statistik SITUS LAIN (docs, search, artis, template, dea-statis, jurnal-koneksi, smartphone-empire) untuk Panel Admin > Statistik > Situs Lain.
-- Satu tabel bersama: tayangan halaman + klik dari semua situs yang memasang js/track-situs.js. Aman dijalankan ulang.
-- Jalankan di SQL Editor project yang dipakai panel admin (setelah schema_rbac.sql, karena memakai has_perm).
-- Yang disimpan per kejadian: nama situs, jenis (view/click), path, label klik, kode acak browser (vid), kelas perangkat, bahasa, host asal.
-- TIDAK disimpan: IP, cookie, akun, kata pencarian. Anon hanya boleh memanggil site_track() dan tidak bisa membaca apa pun.
-- Browser, Toola, dan Blog punya pencatatan sendiri dan tidak lewat tabel ini.

create table if not exists public.site_events (
  id         bigint      generated always as identity primary key,
  created_at timestamptz not null default now(),
  site       text        not null check (site ~ '^[a-z0-9-]{2,30}$'),
  kind       text        not null check (kind in ('view','click')),
  path       text        not null check (path like '/%' and length(path) <= 200),
  target     text        check (length(target) <= 120),            -- klik: label data-track atau host tujuan
  vid        text        not null check (vid ~ '^[A-Za-z0-9_-]{8,40}$'),
  device     text        not null default 'desktop' check (device in ('mobile','tablet','desktop')),
  lang       text        check (length(lang) <= 12),
  ref        text        check (length(ref) <= 100)
);
create index if not exists site_events_site_time on public.site_events (site, created_at desc);
create index if not exists site_events_time      on public.site_events (created_at desc);

alter table public.site_events enable row level security;
revoke all on public.site_events from anon, authenticated;

-- Pencatat. Daftar situs sengaja dibatasi (tambahkan nama baru di array di bawah) supaya tabel tidak dipenuhi nama sembarangan.
create or replace function public.site_track(
  p_site text, p_kind text, p_path text, p_target text default null, p_vid text default null,
  p_device text default 'desktop', p_lang text default null, p_ref text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_site is null or p_site <> all (array['docs','search','artis','template','dea-statis','jurnal-koneksi','smartphone-empire']) then return; end if;
  if p_kind not in ('view','click') then return; end if;
  if coalesce(p_vid,'') !~ '^[A-Za-z0-9_-]{8,40}$' then return; end if;
  if p_path is null or p_path not like '/%' or length(p_path) > 200 then return; end if;
  -- Batas diam-diam (pelacak tidak boleh memunculkan galat): 60 kejadian/menit per pengunjung, 3000/menit total
  if (select count(*) from public.site_events where vid = p_vid and created_at > now() - interval '1 minute') >= 60 then return; end if;
  if (select count(*) from public.site_events where created_at > now() - interval '1 minute') >= 3000 then return; end if;
  insert into public.site_events (site, kind, path, target, vid, device, lang, ref)
  values (p_site, p_kind, p_path, left(nullif(btrim(p_target),''),120), p_vid,
          case when p_device in ('mobile','tablet','desktop') then p_device else 'desktop' end,
          left(nullif(btrim(p_lang),''),12), left(nullif(btrim(p_ref),''),100));
end $$;
revoke all on function public.site_track(text,text,text,text,text,text,text,text) from public;
grant execute on function public.site_track(text,text,text,text,text,text,text,text) to anon, authenticated;

-- Membaca (panel admin): izin stats.view, sama dengan menu Statistik lain. Tanggal menurut WIB, periode p_days (1-90) dan periode sebelumnya yang sama panjang.
create or replace function public.admin_site_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d     int  := least(greatest(coalesce(p_days,30),1),90);
  today date := (now() at time zone 'Asia/Jakarta')::date;
  t0    timestamptz;
  res   jsonb;
begin
  if not public.has_perm('stats.view') then raise exception 'forbidden' using errcode = '42501'; end if;
  t0 := ((today - (d - 1))::timestamp at time zone 'Asia/Jakarta');
  with cur as (
    select e.*, (e.created_at at time zone 'Asia/Jakarta')::date as day from public.site_events e where e.created_at >= t0
  ), prev as (
    select * from public.site_events where created_at >= t0 - make_interval(days => d) and created_at < t0
  ), cs as (
    select site, count(*) filter (where kind = 'view') views, count(distinct vid) visitors, count(*) filter (where kind = 'click') clicks, max(created_at) last_at from cur group by site
  ), ps as (
    select site, count(*) filter (where kind = 'view') views, count(distinct vid) visitors, count(*) filter (where kind = 'click') clicks from prev group by site
  )
  select jsonb_build_object(
    'days', d,
    'sites', coalesce((select jsonb_agg(jsonb_build_object('site', cs.site, 'views', cs.views, 'visitors', cs.visitors, 'clicks', cs.clicks, 'last_at', cs.last_at,
                'prev_views', coalesce(ps.views,0), 'prev_visitors', coalesce(ps.visitors,0), 'prev_clicks', coalesce(ps.clicks,0)) order by cs.views + cs.clicks desc)
              from cs left join ps on ps.site = cs.site), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('site', x.site, 'd', x.day::text, 'views', x.v, 'clicks', x.c) order by x.site, x.day)
              from (select site, day, count(*) filter (where kind = 'view') v, count(*) filter (where kind = 'click') c from cur group by site, day) x), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('site', y.site, 'k', y.k, 'n', y.n))
              from (select site, path k, count(*) n, row_number() over (partition by site order by count(*) desc) rn from cur where kind = 'view' group by site, path) y where y.rn <= 8), '[]'::jsonb),
    'targets', coalesce((select jsonb_agg(jsonb_build_object('site', y.site, 'k', y.k, 'n', y.n))
              from (select site, coalesce(target,'(tanpa label)') k, count(*) n, row_number() over (partition by site order by count(*) desc) rn from cur where kind = 'click' group by site, coalesce(target,'(tanpa label)')) y where y.rn <= 8), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('site', y.site, 'k', y.k, 'n', y.n))
              from (select site, device k, count(*) n from cur where kind = 'view' group by site, device) y), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_site_stats(int) from public, anon;
grant execute on function public.admin_site_stats(int) to authenticated;

-- Hapus data lama (jalankan manual bila perlu, mis. setiap beberapa bulan):
--   delete from public.site_events where created_at < now() - interval '180 days';
