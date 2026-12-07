-- ============================================================================
-- Kelola XML template (Panel Admin > Penjualan Template > tab "Kelola XML").
-- Versi otomatis naik, riwayat tidak pernah ditimpa, versi lama bisa dikembalikan (jadi versi baru).
-- Aman dijalankan ulang. Hanya MENAMBAH kolom dan fungsi; tidak menghapus apa pun.
-- Syarat: schema_template.sql dan schema_sales.sql sudah dijalankan (tpl_versions, tpl_products, is_admin()).
-- ============================================================================

alter table public.tpl_versions
  add column if not exists size_bytes integer,
  add column if not exists source text not null default 'upload',
  add column if not exists created_by uuid,
  add column if not exists restored_from text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tpl_versions_source_chk') then
    alter table public.tpl_versions
      add constraint tpl_versions_source_chk check (source in ('upload','editor','restore'));
  end if;
end $$;

-- Nomor versi berikutnya = versi tertinggi yang pernah ada + 1 pada angka terakhir (10.3 -> 10.4; 10 -> 10.1; belum ada -> 1.0).
create or replace function public.tpl_next_version(p_slug text) returns text
language plpgsql stable security definer set search_path = public as $$
declare cur int[]; n int;
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_slug is null or p_slug !~ '^[a-z0-9-]+$' then raise exception 'bad_request'; end if;
  select string_to_array(version, '.')::int[] into cur
    from public.tpl_versions
   where slug = p_slug and version ~ '^[0-9]{1,6}(\.[0-9]{1,6}){0,3}$'
   order by string_to_array(version, '.')::int[] desc limit 1;
  if cur is null then return '1.0'; end if;
  n := array_length(cur, 1);
  if n = 1 then return cur[1] || '.1'; end if;
  cur[n] := cur[n] + 1;
  return array_to_string(cur, '.');
end $$;
revoke all on function public.tpl_next_version(text) from public, anon;
grant execute on function public.tpl_next_version(text) to authenticated;

-- Terbitkan versi baru SETELAH berkas diunggah ke storage (slug/v<versi>.xml). Hanya Pemilik.
-- Menolak bila nomor versi bukan versi berikutnya (admin lain baru saja menerbitkan) atau berkas belum ada.
create or replace function public.tpl_admin_publish_version(
  p_slug text, p_version text, p_note text, p_source text, p_restored_from text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pr public.tpl_products; pth text; sz bigint; note text := btrim(coalesce(p_note, ''));
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_source not in ('upload','editor','restore') then raise exception 'bad_request'; end if;
  if char_length(note) < 3 or char_length(note) > 4000 then raise exception 'note_required'; end if;
  if p_version is distinct from public.tpl_next_version(p_slug) then raise exception 'version_stale'; end if;
  if p_restored_from is not null and p_restored_from !~ '^[0-9a-z.-]+$' then raise exception 'bad_request'; end if;
  select * into pr from public.tpl_products where slug = p_slug;
  if not found then raise exception 'product_not_found'; end if;
  pth := p_slug || '/v' || p_version || '.xml';
  select coalesce((metadata->>'size')::bigint, 0) into sz from storage.objects where bucket_id = pr.bucket and name = pth;
  if not found then raise exception 'file_not_found'; end if;
  insert into public.tpl_versions(slug, version, release_date, changelog, file_path, is_latest, size_bytes, source, created_by, restored_from)
  values (p_slug, p_version, (now() at time zone 'Asia/Jakarta')::date, note, pth, true, sz::integer, p_source, auth.uid(), p_restored_from);
  return jsonb_build_object('version', p_version, 'file_path', pth, 'bucket', pr.bucket, 'size', sz);
end $$;
revoke all on function public.tpl_admin_publish_version(text, text, text, text, text) from public, anon;
grant execute on function public.tpl_admin_publish_version(text, text, text, text, text) to authenticated;
