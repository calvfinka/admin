-- Izin push untuk staf. Aman dijalankan ulang. JANGAN jalankan ulang schema_rbac.sql utuh di database ini:
-- has_perm()/is_staff() di database sudah memakai lapisan passkey Pemilik (passkey_ok, _owner_account) yang TIDAK ada di schema_rbac.sql repo,
-- jadi menjalankannya akan menimpa dan mematikan perlindungan itu. Berkas ini hanya menambah izin push, tanpa menyentuh has_perm/is_staff/is_owner.
-- Urutan: (1) berkas ini, (2) admin_push.sql, (3) admin_push_stats.sql, (4) deploy ulang Edge Function push-digest.

create or replace function rbac_all_perms() returns text[] language sql immutable as $$
  select array[
    'events.view','events.create','events.edit','events.publish','events.delete','events.review','events.feature',
    'posters.upload','posters.delete',
    'blog.manage','arsip.manage',
    'forum.moderate','forum.ban','forum.config','invitations.moderate','chat.moderate',
    'words.view','words.manage',
    'sponsor.view','sponsor.manage',
    'stats.view','users.view',
    'push.view','push.test','push.manage'
  ]::text[] $$;

create or replace function rbac_expand(p text[]) returns text[] language sql immutable as $$
  with base as (select unnest(coalesce(p,'{}'::text[])) x),
  imp(a,b) as (values
    ('events.create','events.view'),('events.edit','events.view'),('events.publish','events.view'),('events.delete','events.view'),
    ('events.review','events.view'),('events.feature','events.view'),
    ('forum.ban','forum.moderate'),('forum.config','forum.moderate'),
    ('words.manage','words.view'),('sponsor.manage','sponsor.view'),
    ('push.test','push.view'),('push.manage','push.view')),
  allp as (select x from base union select b from imp join base on base.x=imp.a)
  select coalesce(array(select k from unnest(rbac_all_perms()) with ordinality t(k,o) where k in (select x from allp) order by o),'{}'::text[]) $$;

insert into admin_roles(key,label,descr,perms,sort) values
 ('notifikasi','Pengelola Notifikasi','Melihat statistik push, mengirim tes ke perangkat sendiri, dan membersihkan langganan mati.',
   rbac_expand(array['push.view','push.test','push.manage']),6),
 ('custom','Kustom','Pilih sendiri izin satu per satu.','{}',7)
on conflict (key) do update set label=excluded.label, descr=excluded.descr, perms=excluded.perms, sort=excluded.sort;
