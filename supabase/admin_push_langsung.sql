-- Notifikasi push LANGSUNG ke aplikasi admin (PWA panel admin) milik Pemilik, tiap ada push ke repo atau alur kerja gagal.
-- Aman dijalankan ulang. Butuh: admin_push_ringkasan.sql, admin_push.sql (fungsi admin_push_is_owner), tabel profiles(role).
-- Langganan aplikasi admin disimpan di tabel TERPISAH dari push_subscriptions (milik situs utama), jadi kiriman ringkasan event,
-- pengumuman, dan statistik situs utama tidak berubah sedikit pun.

create table if not exists push_admin_subs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh     text not null check (length(p256dh) between 20 and 200),
  auth       text not null check (length(auth) between 8 and 100),
  created_at timestamptz not null default now(),
  fail_count integer not null default 0
);
alter table push_admin_subs enable row level security;   -- tanpa policy: hanya lewat fungsi di bawah dan service_role (Edge Function)
revoke all on push_admin_subs from public, anon, authenticated;

-- Simpan langganan aplikasi admin. Khusus Pemilik. Maksimal 5 perangkat (yang terlama dibuang).
create or replace function push_admin_save(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if admin_push_is_owner(uid) is not true then raise exception 'khusus Pemilik' using errcode = '42501'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'endpoint tidak valid'; end if;
  if coalesce(length(p_p256dh), 0) not between 20 and 200 or coalesce(length(p_auth), 0) not between 8 and 100 then raise exception 'kunci tidak valid'; end if;
  insert into push_admin_subs(user_id, endpoint, p256dh, auth) values (uid, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, fail_count = 0;
  delete from push_admin_subs where user_id = uid
     and id not in (select id from push_admin_subs where user_id = uid order by created_at desc, id desc limit 5);
end $$;

-- Matikan langganan perangkat ini (hanya milik sendiri).
create or replace function push_admin_hapus(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_admin_subs where user_id = auth.uid() and endpoint = p_endpoint
$$;

-- Status untuk panel: jumlah perangkat admin milik akun ini dan apakah perangkat ini (endpoint) sudah terdaftar. Tanpa endpoint, itu null.
create or replace function push_admin_saya(p_endpoint text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'devices', (select count(*) from push_admin_subs where user_id = auth.uid()),
    'this',    case when p_endpoint is null then null
                    else exists (select 1 from push_admin_subs where user_id = auth.uid() and endpoint = p_endpoint) end)
$$;

-- Penerima ringkasan/kabar push: HANYA aplikasi admin milik akun Pemilik (profiles.role = 'admin'). Menggantikan versi lama yang memakai langganan situs utama.
create or replace function push_owner_subs()
returns table(id bigint, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select s.id, s.endpoint, s.p256dh, s.auth
    from push_admin_subs s
   where exists (select 1 from profiles p where p.id = s.user_id and p.role = 'admin')
   order by s.id
$$;

revoke all on function push_admin_save(text, text, text) from public, anon;
revoke all on function push_admin_hapus(text) from public, anon;
revoke all on function push_admin_saya(text) from public, anon;
revoke all on function push_owner_subs() from public, anon, authenticated;
grant execute on function push_admin_save(text, text, text) to authenticated;
grant execute on function push_admin_hapus(text) to authenticated;
grant execute on function push_admin_saya(text) to authenticated;
grant execute on function push_owner_subs() to service_role;
