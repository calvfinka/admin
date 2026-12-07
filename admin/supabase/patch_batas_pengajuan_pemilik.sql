-- Batas pengajuan edit artis: Pemilik 200 per jam (untuk "Isi artis kosong berikutnya"), akun lain tetap 20 per jam.
-- Satu-satunya perubahan dari schema_artis.sql bagian 4.3 ada pada angka batas. Aman dijalankan ulang. Jalankan di Supabase > SQL Editor.
create or replace function public.artist_edit_prepare() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text; arr jsonb; mx int; req text;
begin
  if not exists (select 1 from public.artists where id = new.artist_id) then raise exception 'artist_not_found'; end if;
  new.dibuat_oleh := coalesce(auth.uid(), new.dibuat_oleh);
  new.status := 'pending'; new.catatan_admin := null; new.reviewed_at := null; new.reviewed_by := null; new.created_at := now();
  new.alasan := nullif(btrim(new.alasan), ''); new.bukti_link := nullif(btrim(new.bukti_link), '');
  if new.dibuat_oleh is not null and (select count(*) from public.artist_edits
       where dibuat_oleh = new.dibuat_oleh and created_at > now() - interval '1 hour') >= (case when public.artist_owner_ok() then 200 else 20 end) then
    raise exception 'terlalu_banyak_pengajuan'; end if;

  v := btrim(new.nilai_baru);
  if new.field in ('links','members','alias','songs') then
    begin arr := v::jsonb; exception when others then raise exception 'json_invalid'; end;
    if arr is null or jsonb_typeof(arr) <> 'array' then raise exception 'json_invalid'; end if;
    mx := case new.field when 'links' then 10 when 'members' then 30 when 'alias' then 10 else 5 end;
    if jsonb_array_length(arr) > mx then raise exception 'terlalu_banyak_item'; end if;
    if new.field = 'links' then
      if exists (select 1 from jsonb_array_elements(arr) x
                 where jsonb_typeof(x) <> 'object' or not public.artist_link_ok(coalesce(x->>'platform',''), coalesce(x->>'url',''))) then
        raise exception 'link_tidak_valid'; end if;
    else
      req := case new.field when 'members' then 'nama' when 'alias' then 'nama_lain' else 'judul' end;
      if exists (select 1 from jsonb_array_elements(arr) x
                 where jsonb_typeof(x) <> 'object' or nullif(btrim(x->>req),'') is null) then
        raise exception 'item_tidak_valid'; end if;
    end if;
    new.nilai_baru := arr::text;
  else
    v := nullif(v, '');
    if new.field = 'nama_panggung' and v is null then raise exception 'nama_kosong'; end if;
    if new.field in ('tahun_aktif_mulai','tahun_aktif_selesai') then
      if v is not null then
        if v !~ '^[0-9]{4}$' then raise exception 'tahun_tidak_valid'; end if;
        if v::int not between 1900 and 2100 then raise exception 'tahun_tidak_valid'; end if;
      end if;
    elsif new.field = 'bio_singkat' then
      if char_length(v) > 500 then raise exception 'bio_terlalu_panjang'; end if;
    elsif new.field = 'nama_asli' then
      if char_length(v) > 120 then raise exception 'teks_terlalu_panjang'; end if;
    else
      if char_length(v) > 80 then raise exception 'teks_terlalu_panjang'; end if;
    end if;
    new.nilai_baru := v;
  end if;

  new.nilai_lama := public.artist_current_value(new.artist_id, new.field);
  if new.field not in ('links','members','alias','songs') and new.nilai_baru is not distinct from new.nilai_lama then
    raise exception 'tidak_ada_perubahan'; end if;
  return new;
end $$;
revoke all on function public.artist_edit_prepare() from public, anon, authenticated;
