-- Antrean "Lengkapi event dengan Dea" yang dikerjakan Worker di latar belakang (cron 10 menit).
-- Pemilik menyerahkan sekian event, boleh menutup halaman; hasil tersimpan di sini sampai Pemilik menyetujui.
-- Hanya menambah objek baru; aman dijalankan ulang. Butuh: schema_rbac.sql (is_owner, admin_gate, artist_owner_ok), tabel events, admin_audit.

create table if not exists public.event_lengkapi_queue (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  created_by uuid not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed','skipped')),
  review text check (review is null or review in ('menunggu','diterapkan','ditolak','kosong')),
  pesan text,
  percobaan int not null default 0,
  hasil jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create unique index if not exists event_lengkapi_queue_aktif on public.event_lengkapi_queue(event_id) where status in ('queued','running');
create index if not exists event_lengkapi_queue_status on public.event_lengkapi_queue(status, created_at);
alter table public.event_lengkapi_queue enable row level security;
revoke all on public.event_lengkapi_queue from anon;
revoke insert, update, delete on public.event_lengkapi_queue from authenticated;
drop policy if exists elq_baca on public.event_lengkapi_queue;
create policy elq_baca on public.event_lengkapi_queue for select to authenticated using (public.is_owner());

-- Kolom event yang masih kosong (event lari tidak butuh lineup; tanggal selesai kosong dianggap sama dengan tanggal mulai). HARUS sama dengan kolomKosong() di worker/event-lengkapi.js dan kosong() di js/admin-event-lengkapi.js.
create or replace function public.event_lengkapi_kosong(e public.events)
returns text[] language plpgsql stable set search_path = public as $$
declare o text[] := '{}'; skip boolean := e.category in ('pameran','naikgunung','lari');
begin
  if coalesce(trim(e.organizer),'') = '' then o := array_append(o, 'organizer'::text); end if;
  if coalesce(trim(e.price_label),'') = '' or e.price_label ~* 'menyusul' then o := array_append(o, 'price_label'::text); end if;
  if not skip and (coalesce(trim(e.lineup),'') = '' or e.lineup ~* 'menyusul') then o := array_append(o, 'lineup'::text); end if;
  if e.category = 'konser' and coalesce(trim(e.genre),'') = '' then o := array_append(o, 'genre'::text); end if;
  if length(trim(coalesce(e.description,''))) < 50 then o := array_append(o, 'description'::text); end if;
  if coalesce(trim(e.ticket_url),'') = '' then o := array_append(o, 'ticket_url'::text); end if;
  if coalesce(trim(e.source_ig),'') = '' then o := array_append(o, 'source_ig'::text); end if;
  if coalesce(trim(e.poster_url),'') = '' then o := array_append(o, 'poster_url'::text); end if;
  return o;
end $$;
revoke all on function public.event_lengkapi_kosong(public.events) from public, anon;
grant execute on function public.event_lengkapi_kosong(public.events) to authenticated, service_role;

-- Pemilik menyerahkan event. p_ids kosong = Dea memilih sendiri (event mendatang yang kolomnya paling kosong, terbit dulu, paling dekat dulu).
-- Dilewati: event yang sedang antre/dikerjakan, yang sudah dicoba 3 hari terakhir, dan yang punya hasil menunggu persetujuan.
create or replace function public.event_lengkapi_enqueue(p_ids uuid[] default null, p_jumlah int default 10)
returns int language plpgsql security definer set search_path = public as $$
declare n int; today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  insert into event_lengkapi_queue (event_id, created_by)
  select ev.id, auth.uid() from events ev
  where ev.event_date >= today and ev.category <> 'naikgunung'
    and (p_ids is null or ev.id = any(p_ids))
    and coalesce(array_length(event_lengkapi_kosong(ev), 1), 0) > 0
    and not exists (select 1 from event_lengkapi_queue q where q.event_id = ev.id
                    and (q.status in ('queued','running') or q.review = 'menunggu' or q.created_at > now() - interval '3 days'))
  order by (ev.status = 'published') desc, ev.event_date, ev.id
  limit least(greatest(coalesce(p_jumlah, 10), 1), 50)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.event_lengkapi_enqueue(uuid[], int) from public, anon;
grant execute on function public.event_lengkapi_enqueue(uuid[], int) to authenticated;

-- Worker (service_role) mengambil satu pekerjaan. Batas harian menurut tanggal WIB. Pekerjaan macet > 15 menit dikembalikan (maks 2 percobaan).
create or replace function public.event_lengkapi_claim(p_batas int)
returns table (job_id uuid, evt jsonb) language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ev events; v_ada boolean; today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform pg_advisory_xact_lock(hashtext('event_lengkapi_claim'));
  update event_lengkapi_queue q set status = case when q.percobaan >= 2 then 'failed' else 'queued' end, pesan = 'Proses terputus.',
    finished_at = case when q.percobaan >= 2 then now() else null end
    where q.status = 'running' and q.started_at < now() - interval '15 minutes';
  if (select count(*) from event_lengkapi_queue q where q.started_at >= (today::timestamp at time zone 'Asia/Jakarta')) >= coalesce(p_batas, 40) then return; end if;
  loop
    select q.id into v_id from event_lengkapi_queue q where q.status = 'queued' order by q.created_at, q.id limit 1 for update skip locked;
    exit when v_id is null;
    select ev.* into v_ev from events ev join event_lengkapi_queue q on q.event_id = ev.id where q.id = v_id;
    v_ada := found;
    if not v_ada or v_ev.event_date < today or coalesce(array_length(event_lengkapi_kosong(v_ev), 1), 0) = 0 then
      update event_lengkapi_queue q set status = 'skipped', review = null, finished_at = now(),
        pesan = case when not v_ada then 'Event sudah tidak ada.' when v_ev.event_date < today then 'Event sudah lewat.' else 'Sudah lengkap.' end where q.id = v_id;
      continue;
    end if;
    if not exists (select 1 from profiles p join event_lengkapi_queue q on q.created_by = p.id where q.id = v_id and p.role = 'admin') then
      update event_lengkapi_queue q set status = 'skipped', finished_at = now(), pesan = 'Pemohon bukan Pemilik.' where q.id = v_id; continue;
    end if;
    update event_lengkapi_queue q set status = 'running', started_at = now(), percobaan = q.percobaan + 1 where q.id = v_id;
    return query select v_id, jsonb_build_object('id', v_ev.id, 'title', v_ev.title,
      'city', coalesce((select c.name from cities c where c.id = v_ev.city_id), ''), 'category', v_ev.category,
      'event_date', v_ev.event_date, 'end_date', v_ev.end_date, 'organizer', v_ev.organizer, 'price_label', v_ev.price_label,
      'lineup', v_ev.lineup, 'genre', v_ev.genre, 'description', v_ev.description, 'ticket_url', v_ev.ticket_url, 'source_ig', v_ev.source_ig);
    return;
  end loop;
end $$;
revoke all on function public.event_lengkapi_claim(int) from public, anon, authenticated;
grant execute on function public.event_lengkapi_claim(int) to service_role;

-- Worker melaporkan hasil. Gagal sementara (p_ulang) dikembalikan ke antrean sampai 2 percobaan.
create or replace function public.event_lengkapi_selesai(p_id uuid, p_status text, p_pesan text, p_hasil jsonb default null, p_ulang boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare q event_lengkapi_queue; s text; r text;
begin
  select * into q from event_lengkapi_queue where id = p_id and status = 'running' for update;
  if not found then return 'tidak_aktif'; end if;
  if p_status not in ('done','failed') then raise exception 'status_tidak_valid'; end if;
  s := p_status;
  if s = 'failed' and coalesce(p_ulang, false) and q.percobaan < 2 then
    update event_lengkapi_queue set status = 'queued', started_at = null, pesan = left('Dicoba ulang: ' || coalesce(p_pesan, ''), 300) where id = p_id;
    return 'ulang';
  end if;
  r := case when s = 'done' then (case when coalesce(p_hasil->'fields', '{}'::jsonb) = '{}'::jsonb then 'kosong' else 'menunggu' end) else null end;
  update event_lengkapi_queue set status = s, review = r, pesan = left(coalesce(p_pesan, ''), 300), finished_at = now(),
    hasil = case when p_hasil is not null and length(p_hasil::text) <= 60000 then p_hasil else null end where id = p_id;
  return s;
end $$;
revoke all on function public.event_lengkapi_selesai(uuid, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.event_lengkapi_selesai(uuid, text, text, jsonb, boolean) to service_role;

-- Ringkasan untuk panel.
create or replace function public.event_lengkapi_ringkas(p_batas int default 40)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Jakarta')::date; j jsonb;
begin
  if not public.is_owner() then raise exception 'Hanya Pemilik.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'queued', count(*) filter (where status = 'queued'),
    'running', count(*) filter (where status = 'running'),
    'menunggu', count(*) filter (where review = 'menunggu'),
    'gagal', count(*) filter (where status = 'failed' and finished_at > now() - interval '3 days'),
    'dipakai_hari_ini', count(*) filter (where started_at >= (today::timestamp at time zone 'Asia/Jakarta')),
    'selesai_hari_ini', count(*) filter (where finished_at >= (today::timestamp at time zone 'Asia/Jakarta') and status = 'done'),
    'batas', p_batas,
    'terakhir', max(finished_at)) into j from event_lengkapi_queue;
  return j || jsonb_build_object('kandidat', (select count(*) from events ev where ev.event_date >= today and ev.category <> 'naikgunung'
    and coalesce(array_length(event_lengkapi_kosong(ev), 1), 0) > 0
    and not exists (select 1 from event_lengkapi_queue q where q.event_id = ev.id and (q.status in ('queued','running') or q.review = 'menunggu' or q.created_at > now() - interval '3 days'))));
end $$;
revoke all on function public.event_lengkapi_ringkas(int) from public, anon;
grant execute on function public.event_lengkapi_ringkas(int) to authenticated;

-- Daftar pekerjaan: yang menunggu persetujuan dan yang sedang jalan dulu, lalu riwayat 7 hari.
create or replace function public.event_lengkapi_daftar(p_limit int default 60)
returns table (id uuid, event_id uuid, title text, city text, event_date date, event_status text, status text, review text, pesan text, hasil jsonb, kosong text[], created_at timestamptz, finished_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Hanya Pemilik.' using errcode = '42501'; end if;
  return query
  select q.id, q.event_id, ev.title, coalesce(c.name, ''), ev.event_date, ev.status, q.status, q.review, q.pesan, q.hasil, event_lengkapi_kosong(ev), q.created_at, q.finished_at
  from event_lengkapi_queue q join events ev on ev.id = q.event_id left join cities c on c.id = ev.city_id
  where q.status in ('queued','running') or q.review = 'menunggu' or q.created_at > now() - interval '7 days'
  order by (q.review = 'menunggu') desc, (q.status = 'running') desc, (q.status = 'queued') desc, coalesce(q.finished_at, q.created_at) desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200);
end $$;
revoke all on function public.event_lengkapi_daftar(int) from public, anon;
grant execute on function public.event_lengkapi_daftar(int) to authenticated;

-- Pemilik menyetujui kolom yang dicentang. Dibaca ulang dari database: hanya kolom yang MASIH kosong yang diisi, tidak pernah menimpa.
create or replace function public.event_lengkapi_terapkan(p_id uuid, p_kolom text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare q event_lengkapi_queue; e events; k text; v text; ks text[] := '{}'; kosongnya text[]; ok text[] := '{}'; lewat text[] := '{}'; tolak text[] := '{}'; vals jsonb := '{}'::jsonb; d date;
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  select * into q from event_lengkapi_queue where id = p_id and status = 'done' and review = 'menunggu' for update;
  if not found then raise exception 'Hasil ini sudah diproses atau tidak ada.'; end if;
  select * into e from events where id = q.event_id for update;
  if not found then raise exception 'Event sudah dihapus.'; end if;
  kosongnya := event_lengkapi_kosong(e);
  foreach k in array coalesce(p_kolom, '{}') loop
    v := btrim(coalesce(q.hasil->'fields'->k->>'value', ''));
    if k not in ('organizer','price_label','lineup','genre','description','ticket_url','source_ig','end_date') then tolak := array_append(tolak, (k || ': kolom tidak dikenal')::text); continue; end if;
    if v = '' then tolak := array_append(tolak, (k || ': tidak ada usulan')::text); continue; end if;
    if not (k = any(kosongnya)) then lewat := array_append(lewat, k); continue; end if;
    if k = 'organizer' and length(v) > 100 then tolak := array_append(tolak, 'organizer: terlalu panjang'::text); continue; end if;
    if k = 'price_label' and length(v) > 100 then tolak := array_append(tolak, 'price_label: terlalu panjang'::text); continue; end if;
    if k = 'lineup' and length(v) > 400 then tolak := array_append(tolak, 'lineup: terlalu panjang'::text); continue; end if;
    if k = 'genre' and length(v) > 60 then tolak := array_append(tolak, 'genre: terlalu panjang'::text); continue; end if;
    if k = 'description' and (length(v) < 50 or length(v) > 1200) then tolak := array_append(tolak, 'description: panjang tidak wajar'::text); continue; end if;
    if k = 'ticket_url' and (v !~ '^https://[^ ]+$' or length(v) > 500) then tolak := array_append(tolak, 'ticket_url: harus https://'::text); continue; end if;
    if k = 'source_ig' then v := regexp_replace(v, '^@', ''); if v !~ '^[A-Za-z0-9._]{2,30}$' then tolak := array_append(tolak, 'source_ig: format salah'::text); continue; end if; end if;
    if k = 'end_date' then
      begin d := v::date; exception when others then tolak := array_append(tolak, 'end_date: format salah'::text); continue; end;
      if d <= e.event_date or d > e.event_date + 45 then tolak := array_append(tolak, 'end_date: di luar batas wajar'::text); continue; end if;
    end if;
    ok := array_append(ok, k); vals := vals || jsonb_build_object(k, v);
  end loop;
  if array_length(ok, 1) > 0 then
    update events set
      organizer = case when 'organizer' = any(ok) then vals->>'organizer' else organizer end,
      price_label = case when 'price_label' = any(ok) then vals->>'price_label' else price_label end,
      lineup = case when 'lineup' = any(ok) then vals->>'lineup' else lineup end,
      genre = case when 'genre' = any(ok) then vals->>'genre' else genre end,
      description = case when 'description' = any(ok) then vals->>'description' else description end,
      ticket_url = case when 'ticket_url' = any(ok) then vals->>'ticket_url' else ticket_url end,
      source_ig = case when 'source_ig' = any(ok) then vals->>'source_ig' else source_ig end,
      end_date = case when 'end_date' = any(ok) then (vals->>'end_date')::date else end_date end
    where id = e.id;
    insert into admin_audit (actor, action, target, detail) values (auth.uid(), 'event.lengkapi.apply', e.id, jsonb_build_object('kolom', ok, 'antrean', p_id));
  end if;
  update event_lengkapi_queue set review = case when array_length(ok, 1) > 0 then 'diterapkan' else 'ditolak' end where id = p_id;
  return jsonb_build_object('diisi', ok, 'dilewati', lewat, 'ditolak', tolak, 'judul', e.title);
end $$;
revoke all on function public.event_lengkapi_terapkan(uuid, text[]) from public, anon;
grant execute on function public.event_lengkapi_terapkan(uuid, text[]) to authenticated;

create or replace function public.event_lengkapi_tolak(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  update event_lengkapi_queue set review = 'ditolak' where id = p_id and status = 'done' and review = 'menunggu';
end $$;
revoke all on function public.event_lengkapi_tolak(uuid) from public, anon;
grant execute on function public.event_lengkapi_tolak(uuid) to authenticated;

-- Batalkan antrean yang belum dikerjakan.
create or replace function public.event_lengkapi_batal()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  delete from event_lengkapi_queue where status = 'queued';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.event_lengkapi_batal() from public, anon;
grant execute on function public.event_lengkapi_batal() to authenticated;

-- Bersihkan riwayat lama (> 30 hari) yang sudah selesai. Jadwalkan lewat pg_cron bila mau; aman dipanggil kapan saja.
create or replace function public.event_lengkapi_purge()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from event_lengkapi_queue where status in ('done','failed','skipped') and coalesce(review,'x') <> 'menunggu' and coalesce(finished_at, created_at) < now() - interval '30 days';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.event_lengkapi_purge() from public, anon, authenticated;
grant execute on function public.event_lengkapi_purge() to service_role;
