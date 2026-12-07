-- Antrean draf artis yang dikerjakan Worker di latar belakang. Hanya menambah objek baru.
create table if not exists public.artist_draft_queue (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  created_by uuid not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed','skipped')),
  pesan text,
  percobaan int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create unique index if not exists artist_draft_queue_aktif on public.artist_draft_queue(artist_id) where status in ('queued','running');
create index if not exists artist_draft_queue_status on public.artist_draft_queue(status, created_at);
alter table public.artist_draft_queue enable row level security;
revoke all on public.artist_draft_queue from anon;
revoke insert, update, delete on public.artist_draft_queue from authenticated;
drop policy if exists adq_baca on public.artist_draft_queue;
create policy adq_baca on public.artist_draft_queue for select to authenticated using (public.artist_owner_ok());

-- Pemilik memasukkan N artis kosong. Artis yang punya usulan menunggu (mis. dari publik) dilewati.
create or replace function public.artist_draft_enqueue(p_jumlah int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  insert into artist_draft_queue (artist_id, created_by)
  select a.id, auth.uid() from artists a
  where (coalesce(a.bio_singkat,'')='' or coalesce(a.genre,'')='' or coalesce(a.kota_asal,'')='')
    and not exists (select 1 from artist_edits e where e.artist_id=a.id and e.status='pending')
    and not exists (select 1 from artist_draft_queue q where q.artist_id=a.id
                    and (q.status in ('queued','running') or q.created_at > now() - interval '7 days'))
  order by a.name
  limit least(greatest(coalesce(p_jumlah,1),1),10)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.artist_draft_enqueue(int) from public, anon;
grant execute on function public.artist_draft_enqueue(int) to authenticated;

-- Worker (service_role) mengambil satu antrean, dengan batas harian menurut tanggal WIB.
create or replace function public.artist_draft_claim(p_batas int)
returns table (id uuid, nama text) language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('artist_draft_claim'));
  -- Proses yang macet lebih dari 15 menit dikembalikan ke antrean (maks 2 percobaan).
  update artist_draft_queue q set status = case when q.percobaan >= 2 then 'failed' else 'queued' end, pesan = 'Proses terputus.'
    where q.status='running' and q.started_at < now() - interval '15 minutes';
  update artist_draft_queue q set status='skipped', pesan='Ada usulan menunggu.', finished_at=now()
    where q.status='queued' and exists (select 1 from artist_edits e where e.artist_id=q.artist_id and e.status='pending');
  if (select count(*) from artist_draft_queue q where q.started_at >= (date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')) >= p_batas then return; end if;
  -- Pemicu artist_edits membatasi 20 usulan per jam per akun: tunggu bila sisa jatah tidak cukup.
  if (select count(*) from artist_edits e where e.created_at > now() - interval '1 hour'
      and e.dibuat_oleh in (select q.created_by from artist_draft_queue q where q.status='queued')) > 8 then return; end if;
  select q.id into v_id from artist_draft_queue q where q.status='queued' order by q.created_at, q.id limit 1 for update skip locked;
  if v_id is null then return; end if;
  update artist_draft_queue q set status='running', started_at=now(), percobaan=q.percobaan+1 where q.id=v_id;
  return query select q.id, coalesce(nullif(a.nama_panggung,''), a.name) from artist_draft_queue q join artists a on a.id=q.artist_id where q.id=v_id;
end $$;
revoke all on function public.artist_draft_claim(int) from public, anon, authenticated;
grant execute on function public.artist_draft_claim(int) to service_role;

create or replace function public.artist_draft_cancel()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  delete from artist_draft_queue where status='queued';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.artist_draft_cancel() from public, anon;
grant execute on function public.artist_draft_cancel() to authenticated;

-- Salinan artist_review_edit TANPA cek passkey. Tidak bisa dipanggil peran API mana pun; hanya oleh artist_draft_submit.
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.artist_review_edit(uuid,boolean,text)'::regprocedure);
  if d !~ 'if not public\.artist_gate_ok\(\) then[^;]*;\s*end if;' then raise exception 'bentuk artist_review_edit berubah'; end if;
  d := regexp_replace(d, 'if not public\.artist_gate_ok\(\) then[^;]*;\s*end if;', '');
  d := replace(d, 'FUNCTION public.artist_review_edit(', 'FUNCTION public.artist_draft_apply(');
  execute d;
end $do$;
revoke all on function public.artist_draft_apply(uuid,boolean,text) from public, anon, authenticated, service_role;

-- Satu-satunya jalur tayang dari server: hanya untuk antrean yang sedang diproses, dan tidak menimpa isian yang sudah ada.
create or replace function public.artist_draft_submit(p_queue uuid, p_field text, p_nilai text, p_alasan text, p_bukti text, p_tayang boolean)
returns text language plpgsql security definer set search_path = public as $$
declare q artist_draft_queue; v_id uuid; cur text; boleh boolean := coalesce(p_tayang,false);
begin
  select * into q from artist_draft_queue where id = p_queue and status = 'running' for update;
  if not found then raise exception 'antrean_tidak_aktif'; end if;
  if not exists (select 1 from profiles where id = q.created_by and role = 'admin') then raise exception 'bukan_pemilik'; end if;
  if p_field not in ('nama_panggung','nama_asli','genre','kota_asal','label','tahun_aktif_mulai','tahun_aktif_selesai','bio_singkat','links','members','alias','songs') then raise exception 'field_tidak_dikenal'; end if;
  perform 1 from artists where id = q.artist_id for update;
  -- Ada usulan menunggu (mis. dari publik): jangan tayang, biar admin membandingkan.
  if exists (select 1 from artist_edits where artist_id = q.artist_id and field = p_field and status = 'pending') then
    if exists (select 1 from artist_edits where artist_id = q.artist_id and field = p_field and status = 'pending' and dibuat_oleh = q.created_by) then return 'dilewati'; end if;
    boleh := false;
  end if;
  if boleh then
    cur := coalesce(artist_current_value(q.artist_id, p_field), '');
    if p_field = 'links' then
      if exists (select 1 from artist_links l where l.artist_id = q.artist_id
                 and not exists (select 1 from jsonb_array_elements(p_nilai::jsonb) x where x->>'url' = l.url)) then boleh := false; end if;
    elsif cur not in ('', '[]') then boleh := false;
    end if;
  end if;
  insert into artist_edits (artist_id, field, nilai_baru, alasan, bukti_link, dibuat_oleh)
  values (q.artist_id, p_field, p_nilai, left(p_alasan, 500), p_bukti, q.created_by) returning id into v_id;
  if not boleh then return 'antre'; end if;
  perform artist_draft_apply(v_id, true, 'Terbit otomatis dari draf Dea (latar belakang)');
  return 'tayang';
end $$;
revoke all on function public.artist_draft_submit(uuid,text,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.artist_draft_submit(uuid,text,text,text,text,boolean) to service_role;
