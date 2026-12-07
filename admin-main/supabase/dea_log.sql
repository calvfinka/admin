-- Log kerja Dea: satu baris per tindakan Dea di panel admin (cari, simpan, draf artis, buat event otomatis).
-- Isinya: waktu, jenis tindakan, status (ok/sebagian/gagal), ringkasan, rincian (jsonb) dan lama proses.
-- Hanya Pemilik (profiles.role = 'admin') yang bisa menulis dan membaca, lewat RPC. Tabel tertutup untuk akses langsung.
-- Jalankan di Supabase > SQL Editor. Aman diulang.
create table if not exists public.dea_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  aksi text not null,
  status text not null check (status in ('ok','sebagian','gagal')),
  ringkas text not null default '',
  detail jsonb,
  ms integer
);
create index if not exists dea_log_waktu on public.dea_log (created_at desc);
create index if not exists dea_log_status on public.dea_log (status, created_at desc);
alter table public.dea_log enable row level security;
revoke all on public.dea_log from public, anon, authenticated;

create or replace function public.dea_log_owner() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
revoke all on function public.dea_log_owner() from public, anon, authenticated;

create or replace function public.dea_log_tulis(p_aksi text, p_status text, p_ringkas text, p_detail jsonb default null, p_ms integer default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.dea_log_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  if p_status not in ('ok','sebagian','gagal') then raise exception 'status tidak valid'; end if;
  -- pengaman: maksimal 300 baris per jam per akun
  if (select count(*) from public.dea_log where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.dea_log(aksi, status, ringkas, detail, ms)
  values (left(coalesce(p_aksi,''), 60), p_status, left(coalesce(p_ringkas,''), 600),
          case when p_detail is not null and length(p_detail::text) <= 20000 then p_detail else null end,
          greatest(0, least(coalesce(p_ms,0), 3600000)));
end $$;

create or replace function public.dea_log_baca(p_status text default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare r jsonb; t integer;
begin
  if not public.dea_log_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  select count(*) into t from public.dea_log where p_status is null or status = p_status;
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) into r from (
    select id, created_at, aksi, status, ringkas, detail, ms from public.dea_log
    where p_status is null or status = p_status
    order by created_at desc limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset)) x;
  return jsonb_build_object('rows', r, 'total', t);
end $$;

create or replace function public.dea_log_bersih(p_hari integer default 30) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.dea_log_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  delete from public.dea_log where created_at < now() - make_interval(days => greatest(1, coalesce(p_hari, 30)));
  get diagnostics n = row_count; return n;
end $$;

revoke all on function public.dea_log_tulis(text, text, text, jsonb, integer), public.dea_log_baca(text, integer, integer), public.dea_log_bersih(integer) from public, anon;
grant execute on function public.dea_log_tulis(text, text, text, jsonb, integer), public.dea_log_baca(text, integer, integer), public.dea_log_bersih(integer) to authenticated;
