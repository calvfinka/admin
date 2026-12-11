-- Akun resmi GoWithDME + sapaan pengguna baru lewat halaman Pesan + RPC balasan untuk panel admin.
-- SUDAH dijalankan di proyek infobarengan (migration: official_account_welcome_chat). File ini arsip/ulang pakai; aman dijalankan ulang.
-- Akun resmi: nickname GoWithDME, verified=true, tidak bisa login (tanpa kata sandi, email .invalid, banned_until 2999).
-- Rollback ada di bagian paling bawah.

create table if not exists public.app_official(
  singleton boolean primary key default true check (singleton),
  user_id uuid not null
);
alter table public.app_official enable row level security;

create or replace function public.official_uid() returns uuid
language sql stable security definer set search_path=public as $$ select user_id from public.app_official limit 1 $$;
revoke all on function public.official_uid() from public, anon;
grant execute on function public.official_uid() to authenticated;

-- Sapaan pengguna baru: pesan biasa dari akun resmi (menggantikan support_messages 'welcome')
create or replace function public.notice_welcome_trg() returns trigger
language plpgsql security definer set search_path=public as $$
declare o uuid:=official_uid(); a uuid; b uuid; t uuid;
begin
  begin
    if o is null or new.id=o then return new; end if;
    if exists(select 1 from auth.users u where u.id=new.id and u.raw_user_meta_data->>'official'='true') then return new; end if;
    a:=least(new.id,o); b:=greatest(new.id,o);
    insert into chat_threads(user_a,user_b,started_by,status,first_sent) values(a,b,o,'accepted',true)
      on conflict (user_a,user_b) do nothing returning id into t;
    if t is not null then
      insert into chat_messages(thread_id,sender_id,kind,body) values(t,o,'text',
E'Halo, selamat datang di GoWithDME! 👋\nIni akun resmi kami. Tiga langkah awal supaya cepat nyaman:\n1. Pilih kotamu di Profil agar event dan ajakan yang tampil dekat denganmu.\n2. Buka Cari teman bareng untuk gabung ajakan atau buat sendiri.\n3. Coba Alat bantu pendakian sebelum naik gunung.\nAda pertanyaan atau saran? Balas pesan ini, tim kami membaca semuanya.\n\nHi, welcome to GoWithDME! This is our official account. Pick your city in Profile, join or create a meet-up invite, and try the hiking tools. Questions or ideas? Just reply here.');
      update chat_threads set last_at=now() where id=t;
    end if;
  exception when others then null;
  end;
  return new;
end $$;

do $$
declare v uuid:=gen_random_uuid();
begin
  if exists(select 1 from public.app_official) then return; end if;
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,banned_until,is_sso_user,is_anonymous,confirmation_token,recovery_token,email_change_token_new,email_change)
  values('00000000-0000-0000-0000-000000000000',v,'authenticated','authenticated','akun-resmi@gowithdme.invalid','',now(),
         '{"provider":"email","providers":["email"]}','{"nickname":"GoWithDME","official":true}',now(),now(),'2999-12-31',false,false,'','','','');
  alter table public.profiles disable trigger profiles_nick_guard;
  update public.profiles set nickname='GoWithDME', verified=true, avatar_url='https://gowithdme.com/assets/apple-touch-icon.png', created_at='2026-11-16T00:00:00Z' where id=v;
  alter table public.profiles enable trigger profiles_nick_guard;
  insert into public.profile_extra(user_id,bio,is_public,show_visitors,log_visits)
    values(v,'Akun resmi GoWithDME. Balas pesan di sini kalau butuh bantuan atau punya saran.',true,false,false)
    on conflict (user_id) do update set bio=excluded.bio,is_public=true;
  insert into public.app_official(user_id) values(v);
end $$;

create or replace function public.admin_official_threads(p_status text default 'open', p_limit int default 100)
returns table(user_id uuid, nickname text, avatar_url text, last_at timestamptz, last_body text, last_from_official boolean, pending int)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
declare o uuid:=official_uid();
begin
  if not is_admin() then raise exception 'Khusus admin.'; end if;
  return query
  select p.id, p.nickname, p.avatar_url, t.last_at, coalesce(lm.body,'['||lm.kind||']'), coalesce(lm.sender_id=o,false),
         (select count(*)::int from chat_messages m where m.thread_id=t.id and m.sender_id<>o and m.read_at is null)
  from chat_threads t
  join profiles p on p.id=case when t.user_a=o then t.user_b else t.user_a end
  left join lateral (select m2.body,m2.kind,m2.sender_id from chat_messages m2 where m2.thread_id=t.id order by m2.created_at desc limit 1) lm on true
  where o in (t.user_a,t.user_b)
    and (p_status='all' or exists(select 1 from chat_messages m3 where m3.thread_id=t.id and m3.sender_id<>o and m3.read_at is null))
  order by t.last_at desc
  limit greatest(1,least(coalesce(p_limit,100),300));
end $$;

create or replace function public.admin_official_thread(p_user uuid, p_limit int default 200)
returns table(id uuid, from_official boolean, body text, kind text, created_at timestamptz, read_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
declare o uuid:=official_uid();
begin
  if not is_admin() then raise exception 'Khusus admin.'; end if;
  return query
  select x.id,x.fo,x.b,x.k,x.c,x.r from (
    select m.id, (m.sender_id=o) fo, coalesce(m.body,'['||m.kind||']') b, m.kind k, m.created_at c, m.read_at r
    from chat_messages m join chat_threads t on t.id=m.thread_id
    where t.user_a=least(o,p_user) and t.user_b=greatest(o,p_user)
    order by m.created_at desc limit greatest(1,least(coalesce(p_limit,200),500))
  ) x order by x.c asc;
end $$;

create or replace function public.admin_official_reply(p_user uuid, p_body text)
returns uuid language plpgsql security definer set search_path=public as $$
declare o uuid:=official_uid(); txt text:=trim(coalesce(p_body,'')); t uuid; v uuid;
begin
  if not is_admin() then raise exception 'Khusus admin.'; end if;
  if o is null then raise exception 'Akun resmi belum dibuat.'; end if;
  if txt='' or char_length(txt)>1000 then raise exception 'Balasan kosong atau lebih dari 1000 huruf.'; end if;
  if p_user=o or not exists(select 1 from profiles where id=p_user) then raise exception 'Pengguna tidak ditemukan.'; end if;
  if exists(select 1 from chat_blocks where (blocker=p_user and blocked=o) or (blocker=o and blocked=p_user)) then raise exception 'Pengguna ini memblokir akun resmi.'; end if;
  select id into t from chat_threads where user_a=least(o,p_user) and user_b=greatest(o,p_user);
  if t is null then
    insert into chat_threads(user_a,user_b,started_by,status,first_sent) values(least(o,p_user),greatest(o,p_user),o,'accepted',true) returning id into t;
  end if;
  insert into chat_messages(thread_id,sender_id,kind,body) values(t,o,'text',txt) returning id into v;
  update chat_threads set last_at=now(), status='accepted', first_sent=true where id=t;
  update chat_messages set read_at=coalesce(read_at,now()) where thread_id=t and sender_id<>o and read_at is null;
  return v;
end $$;

create or replace function public.admin_official_done(p_user uuid) returns void
language plpgsql security definer set search_path=public as $$
declare o uuid:=official_uid();
begin
  if not is_admin() then raise exception 'Khusus admin.'; end if;
  update chat_messages m set read_at=now() from chat_threads t
   where t.id=m.thread_id and t.user_a=least(o,p_user) and t.user_b=greatest(o,p_user) and m.sender_id<>o and m.read_at is null;
end $$;

create or replace function public.admin_official_unread() returns int
language plpgsql stable security definer set search_path=public as $$
declare o uuid:=official_uid();
begin
  if not is_admin() then return 0; end if;
  return (select count(*)::int from chat_messages m join chat_threads t on t.id=m.thread_id where o in (t.user_a,t.user_b) and m.sender_id<>o and m.read_at is null);
end $$;

revoke all on function public.admin_official_threads(text,int), public.admin_official_thread(uuid,int), public.admin_official_reply(uuid,text), public.admin_official_done(uuid), public.admin_official_unread() from public, anon;
grant execute on function public.admin_official_threads(text,int), public.admin_official_thread(uuid,int), public.admin_official_reply(uuid,text), public.admin_official_done(uuid), public.admin_official_unread() to authenticated;

/* ROLLBACK (jalankan manual bila perlu; kembalikan sapaan lama lewat support_messages dari migrasi sebelumnya):
   drop function if exists public.admin_official_threads(text,int), public.admin_official_thread(uuid,int), public.admin_official_reply(uuid,text), public.admin_official_done(uuid), public.admin_official_unread();
   delete from auth.users where id=(select user_id from public.app_official);   -- profil + percakapan ikut terhapus
   drop table public.app_official cascade; drop function public.official_uid();
*/
