-- Perluasan akses admin: pengguna lengkap, semua log, dan chat sebagai akun resmi GoWithDME (verified).
-- Jalankan di Supabase > SQL Editor (proyek infobarengan), SETELAH schema_rbac.sql dan official_account.sql. Aman dijalankan ulang.
-- Tiga izin baru (Pemilik otomatis punya semuanya; staff hanya bila Pemilik memberi lewat Admin & Akses):
--   users.full    : email lengkap + detail pengguna (profil, login terakhir, aktivitas). Otomatis ikut users.view.
--   logs.view     : semua log operasional (audit, email, Dea, login). Tidak termasuk isi chat antar pengguna dan isi chat Dea.
--   official.chat : membaca dan membalas / memulai chat sebagai akun GoWithDME (verified). Tiap kiriman tercatat di admin_audit.
-- Rollback ada di bagian paling bawah.

-- 1. Pembantu: Pemilik ATAU staff dengan izin tertentu
create or replace function public._can(p text) returns boolean
language sql stable security definer set search_path=public as $$ select is_owner() or has_perm(p) $$;
revoke all on function public._can(text) from public, anon;
grant execute on function public._can(text) to authenticated;

-- 2. Katalog izin (urutan HARUS sama dengan js/rbac-core.js) dan implikasi
create or replace function public.rbac_all_perms() returns text[]
language sql immutable set search_path to 'public','pg_temp' as $$
  select array[
    'events.view','events.create','events.edit','events.publish','events.delete','events.review','events.feature',
    'posters.upload','posters.delete',
    'blog.manage','arsip.manage',
    'forum.moderate','forum.ban','forum.config','invitations.moderate','chat.moderate',
    'words.view','words.manage',
    'sponsor.view','sponsor.manage',
    'stats.view','users.view','users.full','logs.view',
    'push.view','push.test','push.manage',
    'official.chat'
  ]::text[] $$;

create or replace function public.rbac_expand(p text[]) returns text[]
language sql immutable set search_path to 'public','pg_temp' as $$
  with base as (select unnest(coalesce(p,'{}'::text[])) x),
  imp(a,b) as (values
    ('events.create','events.view'),('events.edit','events.view'),('events.publish','events.view'),('events.delete','events.view'),
    ('events.review','events.view'),('events.feature','events.view'),
    ('forum.ban','forum.moderate'),('forum.config','forum.moderate'),
    ('words.manage','words.view'),('sponsor.manage','sponsor.view'),
    ('push.test','push.view'),('push.manage','push.view'),
    ('users.full','users.view')),
  allp as (select x from base union select b from imp join base on base.x=imp.a)
  select coalesce(array(select k from unnest(rbac_all_perms()) with ordinality t(k,o) where k in (select x from allp) order by o),'{}'::text[]) $$;

-- 3. Peran siap pakai "Admin Operasional" (Kustom tetap paling akhir)
update public.admin_roles set sort=8 where key='custom';
insert into public.admin_roles(key,sort,label,descr,perms) values
 ('operasional',7,'Admin Operasional',
  'Melihat semua log, data pengguna lengkap, dan membalas pengguna sebagai akun resmi GoWithDME. Tanpa ubah event/blog.',
  rbac_expand(array['events.view','events.review','forum.moderate','forum.ban','invitations.moderate','chat.moderate','words.view',
                    'stats.view','users.view','users.full','logs.view','official.chat']))
on conflict (key) do update set sort=excluded.sort,label=excluded.label,descr=excluded.descr,perms=excluded.perms;

-- 4. Log: gerbang berpindah dari "hanya Pemilik" ke izin logs.view (Pemilik tetap lolos)
do $$
declare r record; d text;
begin
  for r in select p.oid,p.proname from pg_proc p where p.pronamespace='public'::regnamespace
           and p.proname in ('admin_audit_list','email_log_list','email_log_get','email_log_stats','dea_log_baca') loop
    d:=pg_get_functiondef(r.oid);
    if r.proname='dea_log_baca' then
      d:=replace(d,'public.dea_log_owner()','public._can(''logs.view'')');
    else
      d:=replace(d,'is_owner()','public._can(''logs.view'')');
    end if;
    d:=regexp_replace(d,'''Hanya pemilik[^'']*''','''Tidak punya izin melihat log.''');
    if position('_can(''logs.view'')' in d)=0 then raise exception 'Gerbang % tidak terganti', r.proname; end if;
    execute d;
  end loop;
end $$;

-- isi surel yang dibuka tercatat (isi bisa berisi data pribadi)
do $$
declare d text;
begin
  d:=pg_get_functiondef('public.email_log_get(uuid)'::regprocedure);
  if position('_rbac_log' in d)=0 then
    d:=replace(d,'return (select','perform public._rbac_log(''log.email.view'',null,jsonb_build_object(''id'',p_id)); return (select');
    execute d;
  end if;
end $$;

-- 5. Pengguna: email lengkap hanya untuk users.full; selain itu tetap disamarkan
do $$
declare d text;
begin
  d:=pg_get_functiondef('public.admin_users(text,integer,integer)'::regprocedure);
  if position('users.full' in d)=0 then
    d:=replace(d,'''email'',case when u.email is null then null else','''email'',case when u.email is null then null when public._can(''users.full'') then u.email else');
    if position('users.full' in d)=0 then raise exception 'admin_users: pola email tidak ditemukan'; end if;
    execute d;
  end if;
end $$;

-- admin_user_detail sudah ada (memakai has_perm('logs.view') yang belum ada di katalog): email/telepon/IP lengkap untuk Pemilik atau users.full
do $$
declare d text;
begin
  d:=pg_get_functiondef('public.admin_user_detail(uuid)'::regprocedure);
  if position('users.full' in d)=0 then
    d:=replace(d,'o boolean := is_owner();','o boolean := is_owner(); f boolean := is_owner() or has_perm(''users.full'');');
    d:=replace(d,'lg boolean := has_perm(''logs.view'');','lg boolean := public._can(''logs.view'');');
    d:=replace(d,'case when o then','case when f then');
    if position('users.full' in d)=0 or position('case when f then' in d)=0 then raise exception 'admin_user_detail: pola tidak ditemukan'; end if;
    execute d;
  end if;
end $$;

-- 6. Log masuk semua pengguna (koordinat GPS dibulatkan ke 2 desimal = tingkat kota, bukan titik rumah)
create or replace function public.admin_login_logs(p_user uuid default null, p_flagged boolean default null, p_limit int default 50, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public._can('logs.view') then raise exception 'Tidak punya izin melihat log.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (
    select l.id,l.created_at as at,l.user_id,p.nickname,host(l.ip) as ip,l.ip_city,l.device,coalesce(l.flagged,false) as flagged,
           round(l.gps_lat::numeric,2) as lat,round(l.gps_lng::numeric,2) as lng
    from login_logs l left join profiles p on p.id=l.user_id
    where (p_user is null or l.user_id=p_user) and (p_flagged is null or coalesce(l.flagged,false)=p_flagged)
      and (p_before is null or l.created_at<p_before)
    order by l.created_at desc limit greatest(1,least(coalesce(p_limit,50),200))) x),'[]'::jsonb);
end $$;
revoke all on function public.admin_login_logs(uuid,boolean,int,timestamptz) from public, anon;
grant execute on function public.admin_login_logs(uuid,boolean,int,timestamptz) to authenticated;

-- 7. Chat sebagai akun resmi GoWithDME: gerbang is_admin() -> izin official.chat; kiriman dicatat
do $$
declare r record; d text;
begin
  for r in select p.oid,p.proname from pg_proc p where p.pronamespace='public'::regnamespace
           and p.proname in ('admin_official_threads','admin_official_thread','admin_official_reply','admin_official_done','admin_official_unread') loop
    d:=pg_get_functiondef(r.oid);
    d:=replace(d,'is_admin()','public._can(''official.chat'')');
    d:=replace(d,'''Khusus admin.''','''Tidak punya izin memakai akun resmi.''');
    if r.proname='admin_official_reply' and position('official.reply' in d)=0 then
      d:=replace(d,'return v;','perform public._rbac_log(''official.reply'',p_user,jsonb_build_object(''chars'',char_length(txt))); return v;');
    end if;
    if position('_can(''official.chat'')' in d)=0 then raise exception 'Gerbang % tidak terganti', r.proname; end if;
    execute d;
  end loop;
end $$;

-- cari pengguna untuk memulai chat baru (hanya nama panggilan, tanpa email)
create or replace function public.admin_official_find(p_q text) returns table(id uuid, nickname text, avatar_url text)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
declare q text:=trim(coalesce(p_q,''));
begin
  if not public._can('official.chat') then raise exception 'Tidak punya izin memakai akun resmi.' using errcode='42501'; end if;
  if length(q)<2 or length(q)>60 then return; end if;
  return query select p.id,p.nickname,p.avatar_url from profiles p
    where p.nickname ilike '%'||replace(replace(q,'%','\%'),'_','\_')||'%' and p.id<>coalesce(official_uid(),'00000000-0000-0000-0000-000000000000'::uuid)
    order by (p.nickname ilike q||'%') desc, p.created_at desc limit 10;
end $$;
revoke all on function public.admin_official_find(text) from public, anon;
grant execute on function public.admin_official_find(text) to authenticated;

/* ROLLBACK (manual):
   drop function if exists public.admin_official_find(text), public.admin_login_logs(uuid,boolean,int,timestamptz);
   delete from public.admin_roles where key='operasional'; update public.admin_roles set sort=7 where key='custom';
   -- kembalikan gerbang: jalankan ulang official_account.sql (is_admin), email_log / dea_log / admin_audit dari berkas aslinya,
   -- lalu kembalikan rbac_all_perms() & rbac_expand() tanpa 'users.full','logs.view','official.chat'.
   -- (hapus dulu izin baru dari admin_staff.custom_perms bila sudah dipakai)
*/
