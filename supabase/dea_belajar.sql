-- Dea belajar dari keputusan Pemilik.
-- Sumber pelajaran:
--   1) tabel dea_keputusan: tiap usulan "Lengkapi dengan Dea" yang dicentang (diterima) atau tidak dicentang (dibuang) saat Pemilik menekan Isi.
--   2) tabel artist_edits (bila ada): usulan artis yang disetujui / ditolak oleh Pemilik, dihitung per domain bukti_link.
--      Usulan yang terbit otomatis dari Dea (catatan_admin 'Terbit otomatis...') TIDAK dihitung: itu bukan keputusan Pemilik.
-- Hasil (RPC dea_belajar):
--   blokir  = domain yang >= 3 kali ditolak dan >= 80% keputusannya ditolak. Dea tidak memakai sumber dari domain ini lagi.
--   andalan = domain yang >= 3 kali diterima dan >= 80% diterima. Dea mendahulukan sumbernya.
--   ragu    = kolom yang >= 5 kali dibuang dan >= 70% dibuang. Di panel, usulan kolom itu tidak dicentang otomatis.
-- Pelajaran hanya MENGETATKAN: tidak pernah melonggarkan pemeriksaan bukti. Pemilik bisa melepas domain lewat tab Log Dea (dea_belajar_lepas).
-- Wikipedia, MusicBrainz, dan platform sosial/musik tidak pernah diblokir (penilaian per akun, bukan per situs).
-- Jalankan di Supabase > SQL Editor. Aman diulang. Tidak perlu dea_log.sql lebih dulu.

create table if not exists public.dea_keputusan (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  aksi text not null check (char_length(aksi) between 1 and 40),
  kolom text not null check (char_length(kolom) between 1 and 40),
  domain text not null check (domain ~ '^[a-z0-9.-]{3,80}$'),
  diterima boolean not null,
  ref text check (ref is null or char_length(ref) <= 60)
);
create index if not exists dea_keputusan_waktu on public.dea_keputusan (created_at desc);
create index if not exists dea_keputusan_domain on public.dea_keputusan (domain);

create table if not exists public.dea_belajar_abaikan (
  domain text primary key check (domain ~ '^[a-z0-9.-]{3,80}$'),
  created_at timestamptz not null default now()
);

alter table public.dea_keputusan enable row level security;
alter table public.dea_belajar_abaikan enable row level security;
revoke all on public.dea_keputusan, public.dea_belajar_abaikan from public, anon, authenticated;

create or replace function public.dea_belajar_owner() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
revoke all on function public.dea_belajar_owner() from public, anon, authenticated;

/* Host dari tautan -> domain induk (tanpa www/m; co.id, or.id, dst. tetap tiga bagian). NULL bila bukan tautan. */
create or replace function public.dea_domain_induk(u text) returns text
language sql immutable set search_path = public as $$
  select case
    when h is null or h = '' then null
    when h ~ '\.(co|or|ac|go|web|my|sch|net)\.id$' or h ~ '\.(com|co)\.(au|uk)$' then substring(h from '([^.]+\.[^.]+\.[^.]+)$')
    else substring(h from '([^.]+\.[^.]+)$') end
  from (select lower(regexp_replace(coalesce(substring(u from '^https?://([^/:?#]+)'), u), '^(www|m|mobile)\.', '')) as h) x
$$;

create or replace function public.dea_domain_dilindungi(d text) returns boolean
language sql immutable set search_path = public as $$
  select d = any (array['wikipedia.org','wikidata.org','musicbrainz.org','instagram.com','facebook.com','youtube.com','youtu.be','tiktok.com','x.com','twitter.com','linktr.ee','spotify.com','apple.com'])
$$;

/* Perhitungan murni (tanpa cek peran). Dipakai RPC Pemilik dan cron Worker. */
create or replace function public.dea_belajar_hitung(p_hari integer default 180) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hasil jsonb; hr integer := greatest(7, least(coalesce(p_hari, 180), 730));
begin
  create temporary table if not exists _kej (aksi text, kolom text, domain text, diterima boolean) on commit drop;
  truncate _kej;
  insert into _kej select aksi, kolom, public.dea_domain_induk(domain), diterima
    from public.dea_keputusan where created_at > now() - make_interval(days => hr);
  if to_regclass('public.artist_edits') is not null then
    execute format($q$insert into _kej select 'artis', field::text, public.dea_domain_induk(bukti_link::text), status::text = 'approved'
      from public.artist_edits where status::text in ('approved','rejected') and bukti_link::text ~ '^https?://' and coalesce(catatan_admin, '') not ilike 'Terbit otomatis%%' and created_at > now() - make_interval(days => %s)$q$, hr);
  end if;
  delete from _kej where domain is null or domain !~ '^[a-z0-9.-]{3,80}$';

  with dom as (
    select domain, count(*) filter (where diterima) t, count(*) filter (where not diterima) b
    from _kej where not public.dea_domain_dilindungi(domain) and domain not in (select domain from public.dea_belajar_abaikan)
    group by domain),
  dom2 as (
    select domain, t, b, case when b >= 3 and b >= 0.8 * (t + b) then 'blokir' when t >= 3 and t >= 0.8 * (t + b) then 'andalan' else 'biasa' end as st from dom),
  kol as (
    select aksi, kolom, count(*) filter (where diterima) t, count(*) filter (where not diterima) b
    from _kej where aksi = 'event_lengkapi' group by aksi, kolom)
  select jsonb_build_object(
    'hari', hr,
    'total', (select count(*) from _kej),
    'blokir', coalesce((select jsonb_agg(domain order by b desc, domain) from dom2 where st = 'blokir'), '[]'::jsonb),
    'andalan', coalesce((select jsonb_agg(domain order by t desc, domain) from dom2 where st = 'andalan'), '[]'::jsonb),
    'ragu', coalesce((select jsonb_agg(kolom order by kolom) from kol where b >= 5 and b >= 0.7 * (t + b)), '[]'::jsonb),
    'domain', coalesce((select jsonb_agg(jsonb_build_object('domain', domain, 'diterima', t, 'dibuang', b, 'status', st) order by (t + b) desc, domain)
                        from (select * from dom2 where t + b >= 2 order by (t + b) desc, domain limit 30) z), '[]'::jsonb),
    'kolom', coalesce((select jsonb_agg(jsonb_build_object('kolom', kolom, 'diterima', t, 'dibuang', b) order by (t + b) desc, kolom) from kol), '[]'::jsonb),
    'diabaikan', coalesce((select jsonb_agg(domain order by domain) from public.dea_belajar_abaikan), '[]'::jsonb)
  ) into hasil;
  return hasil;
end $$;

create or replace function public.dea_belajar(p_hari integer default 180) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.dea_belajar_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  return public.dea_belajar_hitung(p_hari);
end $$;

/* Catat keputusan: p_rows = [{aksi, kolom, domain (atau url), diterima, ref}]. Maksimal 60 baris per panggilan, 600 per jam per akun. */
create or replace function public.dea_keputusan_catat(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare r jsonb; n integer := 0; d text; a text; k text;
begin
  if not public.dea_belajar_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then return 0; end if;
  if (select count(*) from public.dea_keputusan where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 600 then return 0; end if;
  for r in select * from jsonb_array_elements(p_rows) limit 60 loop
    a := left(coalesce(r->>'aksi', ''), 40); k := left(coalesce(r->>'kolom', ''), 40);
    d := public.dea_domain_induk(coalesce(r->>'domain', r->>'url'));
    continue when a = '' or k = '' or d is null or d !~ '^[a-z0-9.-]{3,80}$' or jsonb_typeof(r->'diterima') <> 'boolean';
    insert into public.dea_keputusan(aksi, kolom, domain, diterima, ref) values (a, k, d, (r->>'diterima')::boolean, left(r->>'ref', 60));
    n := n + 1;
  end loop;
  return n;
end $$;

/* Lepas (atau pasang kembali) satu domain dari pelajaran otomatis. */
create or replace function public.dea_belajar_lepas(p_domain text, p_lepas boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare d text := public.dea_domain_induk(p_domain);
begin
  if not public.dea_belajar_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  if d is null or d !~ '^[a-z0-9.-]{3,80}$' then raise exception 'domain tidak valid'; end if;
  if coalesce(p_lepas, true) then insert into public.dea_belajar_abaikan(domain) values (d) on conflict do nothing;
  else delete from public.dea_belajar_abaikan where domain = d; end if;
end $$;

create or replace function public.dea_keputusan_bersih(p_hari integer default 365) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.dea_belajar_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  delete from public.dea_keputusan where created_at < now() - make_interval(days => greatest(30, coalesce(p_hari, 365)));
  get diagnostics n = row_count; return n;
end $$;

revoke all on function public.dea_domain_induk(text), public.dea_domain_dilindungi(text), public.dea_belajar_hitung(integer) from public, anon, authenticated;
revoke all on function public.dea_belajar(integer), public.dea_keputusan_catat(jsonb), public.dea_belajar_lepas(text, boolean), public.dea_keputusan_bersih(integer) from public, anon;
grant execute on function public.dea_belajar(integer), public.dea_keputusan_catat(jsonb), public.dea_belajar_lepas(text, boolean), public.dea_keputusan_bersih(integer) to authenticated;
-- Cron Worker (kunci service_role) membaca pelajaran lewat dea_belajar_hitung; pengguna biasa tidak punya akses.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.dea_belajar_hitung(integer) to service_role;
  end if;
end $$;
