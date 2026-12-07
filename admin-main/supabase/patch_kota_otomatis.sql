-- PATCH: kota otomatis + perbaikan "new row violates row-level security policy for table events".
-- Aman dijalankan ulang. Jalankan di Supabase > SQL Editor.

-- 1) Buat kota otomatis. Provinsi boleh kosong (kota tetap dibuat bila kolom province_id boleh null).
create or replace function admin_ensure_city(p_name text, p_province text default null) returns int
language plpgsql security definer set search_path=public as $$
declare nm text:=nullif(trim(regexp_replace(regexp_replace(coalesce(p_name,''),'\s+',' ','g'),'^(kota|kab\.?|kabupaten)\s+','','i')),'');
        sl text; pid int; cid int;
begin
  if not (has_perm('events.create') or has_perm('events.publish') or is_admin()) then
    raise exception 'Tidak punya izin menambah kota.' using errcode='42501'; end if;
  if nm is null or length(nm)>60 then raise exception 'Nama kota wajib diisi (maks 60 huruf).'; end if;
  sl:=trim(both '-' from regexp_replace(lower(nm),'[^a-z0-9]+','-','g'));
  select id into cid from cities where slug=sl or lower(name)=lower(nm) or lower(name)=lower('Kota '||nm) limit 1;
  if cid is not null then return cid; end if;
  if p_province is not null then select id into pid from provinces where lower(name)=lower(p_province) limit 1; end if;
  begin
    insert into cities(province_id,name,slug) values(pid,nm,sl) returning id into cid;
  exception when not_null_violation then
    raise exception 'PROVINSI_DIPERLUKAN';
  end;
  return cid;
end $$;
revoke all on function admin_ensure_city(text,text) from public, anon;
grant execute on function admin_ensure_city(text,text) to authenticated;

-- 2) Pemilik/staf berizin boleh INSERT ke events (kebijakan permisif; menambah, tidak mencabut yang lama).
--    Menerbitkan tetap dijaga trigger events_perm_guard (butuh events.publish).
alter table public.events enable row level security;
drop policy if exists "events: pemilik/staf tambah" on public.events;
create policy "events: pemilik/staf tambah" on public.events
  for insert to authenticated
  with check (has_perm('events.create') or is_admin());

-- 3) Pemilik/staf boleh membaca semua event (agar insert ... returning dan daftar admin tidak ditolak).
drop policy if exists "events: pemilik/staf baca" on public.events;
create policy "events: pemilik/staf baca" on public.events
  for select to authenticated
  using (has_perm('events.view') or is_admin());

-- 4) Kota dapat dibaca publik (situs utama memuat daftar kota dari sini).
alter table public.cities enable row level security;
drop policy if exists "cities: baca publik" on public.cities;
create policy "cities: baca publik" on public.cities for select to anon, authenticated using (true);

-- Diagnosa (opsional): lihat kebijakan events yang aktif
-- select policyname, cmd, roles, with_check from pg_policies where tablename='events';
-- Pastikan akunmu pemilik:  select is_owner();   -- harus true saat login lewat panel
