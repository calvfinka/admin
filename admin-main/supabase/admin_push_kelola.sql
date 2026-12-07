-- Panel Admin > Notifikasi: template teks, daftar perangkat dengan pencarian, pengumuman manual, riwayat.
-- SALINAN dari yang sudah terpasang di Supabase (proyek infobarengan, 6 Des 2026). Aman dijalankan ulang.
-- Butuh: admin_push.sql (has_perm, izin push.*), tabel push_subscriptions / push_activity / push_queue, fungsi is_owner().
-- Edge Function push-digest (versi 35 ke atas) membaca push_templates dan memakai push_segment_subs / push_activity_add (hanya service_role).

-- ===== Template teks =====
create table if not exists push_templates (
  key        text not null check (key in ('digest_one','digest_many','status_ok','status_no','saved_start','saved_end','saved_many')),
  lang       text not null check (lang in ('id','en')),
  title      text not null default '' check (length(title) <= 90),
  body       text not null default '' check (length(body) <= 230),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key (key, lang)
);
alter table push_templates enable row level security;   -- tanpa policy: hanya lewat fungsi di bawah dan service_role

-- Log: sumber 'announce' harus diizinkan (tanpa ini log pengumuman gagal tersimpan dan jeda 30 detik antar pengumuman tidak bekerja)
alter table push_activity drop constraint if exists push_activity_source_check;
alter table push_activity add constraint push_activity_source_check check (source in ('test','digest','queue_status','queue_saved','announce','ringkasan'));

create or replace function admin_push_templates() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not has_perm('push.view') then raise exception 'Tidak punya izin push.view.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'lang', lang, 'title', title, 'body', body, 'updated_at', updated_at) order by key, lang) from push_templates), '[]'::jsonb);
end $$;

-- Judul dan isi sama-sama kosong = hapus template (kembali ke teks bawaan)
create or replace function admin_push_template_save(p_key text, p_lang text, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare t text := btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', ' ', 'g')); b text := btrim(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]]', ' ', 'g'));
begin
  if not has_perm('push.manage') then raise exception 'Tidak punya izin push.manage.' using errcode = '42501'; end if;
  if p_key not in ('digest_one','digest_many','status_ok','status_no','saved_start','saved_end','saved_many') then raise exception 'jenis template tidak dikenal'; end if;
  if p_lang not in ('id','en') then raise exception 'bahasa tidak dikenal'; end if;
  if length(t) > 90 then raise exception 'judul maksimal 90 karakter'; end if;
  if length(b) > 230 then raise exception 'isi maksimal 230 karakter'; end if;
  if t = '' and b = '' then delete from push_templates where key = p_key and lang = p_lang; return; end if;
  insert into push_templates(key, lang, title, body, updated_at, updated_by) values (p_key, p_lang, t, b, now(), auth.uid())
  on conflict (key, lang) do update set title = excluded.title, body = excluded.body, updated_at = now(), updated_by = auth.uid();
end $$;

-- ===== Daftar perangkat: cari / saring / halaman (email disamarkan) =====
create or replace function admin_push_subs(p_q text default '', p_city text default '', p_status text default 'all', p_limit int default 25, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; q text := lower(btrim(coalesce(p_q, ''))); lim int := greatest(1, least(coalesce(p_limit, 25), 100)); off int := greatest(0, coalesce(p_offset, 0));
begin
  if not has_perm('push.view') then raise exception 'Tidak punya izin push.view.' using errcode = '42501'; end if;
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  with base as (
    select s.id, s.city, s.radius_km, s.categories, s.lang, s.created_at, s.last_sent_at, s.fail_count,
           split_part(split_part(s.endpoint, '://', 2), '/', 1) as host,
           (s.user_id = auth.uid()) as mine,
           case when u.email is null then null else left(u.email, 2) || '***' || substr(u.email, position('@' in u.email)) end as email
      from push_subscriptions s left join auth.users u on u.id = s.user_id
  ), f as (
    select * from base
     where (q = '' or lower(coalesce(email, '')) like '%' || q || '%' or lower(city) like '%' || q || '%' or ('#' || id) = q or id::text = q)
       and (coalesce(p_city, '') = '' or lower(city) = lower(p_city))
       and (coalesce(p_status, 'all') = 'all'
            or (p_status = 'failing' and fail_count > 0)
            or (p_status = 'ok' and fail_count = 0)
            or (p_status = 'mine' and mine))
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'rows',  (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (select * from f order by created_at desc limit lim offset off) x),
    'cities',(select coalesce(jsonb_agg(jsonb_build_object('city', c.city, 'n', c.n) order by c.n desc, c.city), '[]'::jsonb) from (select city, count(*) n from push_subscriptions group by city order by 2 desc, 1 limit 40) c)
  ) into r;
  return r;
end $$;

-- ===== Pengumuman (khusus Pemilik) =====
-- Penerima dipilih push_segment_subs (dipakai Edge Function; tidak bisa dipanggil dari browser). Kota cocok ke kota utama atau salah satu kota tambahan.
create or replace function push_segment_subs(p_city text, p_cats text[], p_lang text, p_limit int default 2000)
returns table(id bigint, user_id uuid, endpoint text, p256dh text, auth text, lang text, city text)
language sql stable security definer set search_path = public as $$
  select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.lang, s.city
    from push_subscriptions s
   where (coalesce(p_city, '') = '' or lower(s.city) = lower(p_city) or lower(p_city) = any (select lower(x) from unnest(s.cities) x))
     and (p_cats is null or cardinality(p_cats) = 0 or s.categories && p_cats)
     and (coalesce(p_lang, '') = '' or s.lang = p_lang)
   order by s.id
   limit greatest(1, least(coalesce(p_limit, 2000), 2000))
$$;
revoke all on function push_segment_subs(text, text[], text, int) from public, anon, authenticated;
grant execute on function push_segment_subs(text, text[], text, int) to service_role;

create or replace function admin_push_segment_count(p_city text default '', p_cats text[] default '{}', p_lang text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  return (select jsonb_build_object('devices', count(*), 'accounts', count(distinct user_id)) from push_segment_subs(p_city, p_cats, p_lang, 2000));
end $$;

revoke all on function admin_push_templates() from public, anon;
revoke all on function admin_push_template_save(text, text, text, text) from public, anon;
revoke all on function admin_push_subs(text, text, text, int, int) from public, anon;
revoke all on function admin_push_segment_count(text, text[], text) from public, anon;
grant execute on function admin_push_templates() to authenticated;
grant execute on function admin_push_template_save(text, text, text, text) to authenticated;
grant execute on function admin_push_subs(text, text, text, int, int) to authenticated;
grant execute on function admin_push_segment_count(text, text[], text) to authenticated;

-- ===== Riwayat tes/kiriman dan antrean (tab Riwayat) =====
create table if not exists push_activity (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source     text not null,
  kind       text,
  actor      uuid references auth.users(id) on delete set null,
  status     text not null default 'ok' check (status in ('ok','error','skip')),
  subs int not null default 0, sent int not null default 0, dead int not null default 0, failed int not null default 0,
  codes      int[] not null default '{}',
  note       text
);
alter table push_activity enable row level security;   -- tanpa policy: hanya lewat fungsi
alter table push_activity drop constraint if exists push_activity_source_check;
alter table push_activity add constraint push_activity_source_check check (source in ('test','digest','queue_status','queue_saved','announce','ringkasan'));

-- Dipanggil Edge Function (service_role). Mencatat log tidak boleh menggagalkan pengiriman; catatan lebih dari 30 hari dibuang.
create or replace function push_activity_add(p_source text, p_kind text default null, p_actor uuid default null, p_status text default 'ok',
  p_subs int default 0, p_sent int default 0, p_dead int default 0, p_failed int default 0, p_codes int[] default '{}', p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into push_activity(source, kind, actor, status, subs, sent, dead, failed, codes, note)
  values (p_source, left(p_kind, 40), p_actor, coalesce(p_status, 'ok'),
          greatest(coalesce(p_subs, 0), 0), greatest(coalesce(p_sent, 0), 0), greatest(coalesce(p_dead, 0), 0), greatest(coalesce(p_failed, 0), 0),
          coalesce(p_codes, '{}'), left(p_note, 300));
  delete from push_activity where created_at < now() - interval '30 days';
exception when others then
  return;
end $$;
revoke all on function push_activity_add(text, text, uuid, text, int, int, int, int, int[], text) from public, anon, authenticated;
grant execute on function push_activity_add(text, text, uuid, text, int, int, int, int, int[], text) to service_role;

create or replace function admin_push_activity(p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; n int := greatest(1, least(coalesce(p_limit, 50), 200));
begin
  if not has_perm('push.view') then raise exception 'Tidak punya izin push.view.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into r from (
    select a.id, a.created_at, a.source, a.kind, a.status, a.subs, a.sent, a.dead, a.failed, a.codes, a.note,
           (a.actor is not null and a.actor = auth.uid()) as mine,
           case when u.email is null then null else left(u.email, 2) || '***' || substr(u.email, position('@' in u.email)) end as email
      from push_activity a left join auth.users u on u.id = a.actor
     order by a.created_at desc limit n) x;
  return r;
end $$;

-- Antrean notifikasi lanjutan + status jadwal pg_cron (pekerjaan berawalan push_). Bila pg_cron tidak terbaca, daftar jadwal kosong.
create or replace function admin_push_queue() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; jobs jsonb := '[]'::jsonb;
begin
  if not has_perm('push.view') then raise exception 'Tidak punya izin push.view.' using errcode = '42501'; end if;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active,
             'last_at', lr.start_time, 'last_status', lr.status, 'last_msg', left(lr.return_message, 200)) order by j.jobname), '[]'::jsonb)
      into jobs
      from cron.job j
      left join lateral (select d.start_time, d.status, d.return_message from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) lr on true
     where j.jobname like 'push\_%' escape '\';
  exception when others then jobs := '[]'::jsonb;
  end;
  select jsonb_build_object(
    'pending',     (select count(*) from push_queue where sent_at is null),
    'sent_24h',    (select count(*) from push_queue where sent_at > now() - interval '24 hours'),
    'saved_total', (select count(*) from event_saved),
    'jobs',        jobs,
    'rows',        (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
                      select q.id, q.kind, q.created_at, q.sent_at, e.title, e.event_date,
                             case when u.email is null then null else left(u.email, 2) || '***' || substr(u.email, position('@' in u.email)) end as email
                        from push_queue q left join events e on e.id = q.event_id left join auth.users u on u.id = q.user_id
                       order by q.created_at desc limit 30) x)
  ) into r;
  return r;
end $$;

revoke all on function admin_push_activity(int) from public, anon;
revoke all on function admin_push_queue() from public, anon;
grant execute on function admin_push_activity(int) to authenticated;
grant execute on function admin_push_queue() to authenticated;
