-- Panel Admin > Notifikasi (Pemilik, atau staf dengan izin push.*). Aman dijalankan ulang.
-- Jalankan di Supabase > SQL Editor. Butuh schema_rbac.sql TERBARU (izin push.view / push.test / push.manage) dan schema_push.sql (situs utama).
-- Semua fungsi menolak akun tanpa izin di database (has_perm), bukan cuma disembunyikan di tampilan. Pemilik selalu lolos.
--   push.view   : lihat ringkasan, langganan (email disamarkan), statistik
--   push.test   : kirim tes ke perangkat akun sendiri (diperiksa Edge Function lewat admin_push_can)
--   push.manage : hapus langganan, hapus event uji, kunci kiriman ulang

-- Dipakai Edge Function (service role) untuk memeriksa pemilik dari token login. Tidak bisa dipanggil dari browser.
create or replace function admin_push_is_owner(p_uid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = p_uid and role = 'admin')
$$;
revoke all on function admin_push_is_owner(uuid) from public, anon, authenticated;
grant execute on function admin_push_is_owner(uuid) to service_role;

-- Dipakai Edge Function (service role): apakah akun ini Pemilik, atau staf aktif (belum kedaluwarsa) dengan izin tersebut.
create or replace function admin_push_can(p_uid uuid, p_perm text) returns boolean
language sql security definer stable set search_path = public as $$
  select p_uid is not null and (
    exists (select 1 from profiles where id = p_uid and role = 'admin')
    or coalesce(p_perm = any(_staff_perms(p_uid)), false))
$$;
revoke all on function admin_push_can(uuid, text) from public, anon, authenticated;
grant execute on function admin_push_can(uuid, text) to service_role;

-- Ringkasan + daftar langganan (email disamarkan, endpoint hanya nama host) + event bertanda uji
create or replace function admin_push_overview() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not has_perm('push.view') then raise exception 'Tidak punya izin push.view.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total',   (select count(*) from push_subscriptions),
    'failing', (select count(*) from push_subscriptions where fail_count > 0),
    'mine',    (select count(*) from push_subscriptions where user_id = auth.uid()),
    'due',     (select count(*) from push_digest_due(2000)),
    'subs',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
                  select s.id, s.city, s.radius_km, s.categories, s.lang, s.created_at, s.last_sent_at, s.fail_count,
                         split_part(split_part(s.endpoint, '://', 2), '/', 1) as host,
                         (s.user_id = auth.uid()) as mine,
                         case when u.email is null then null
                              else left(u.email, 2) || '***' || substr(u.email, position('@' in u.email)) end as email
                    from push_subscriptions s left join auth.users u on u.id = s.user_id
                   order by s.created_at desc limit 200) x),
    'tests',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from (
                  select e.slug, e.title, e.status, e.event_date, e.created_at
                    from events e
                   where e.slug ilike 'test-%' or e.title ilike '[TEST]%'
                   order by e.created_at desc limit 50) t)
  ) into r;
  return r;
end $$;

-- Hapus langganan terpilih (mis. yang gagal / sudah mati)
create or replace function admin_push_delete_subs(p_ids bigint[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_perm('push.manage') then raise exception 'Tidak punya izin push.manage.' using errcode = '42501'; end if;
  delete from push_subscriptions where id = any(coalesce(p_ids, '{}'));
  get diagnostics n = row_count;
  return n;
end $$;

-- Hapus event uji terpilih. Hanya event bertanda uji (slug test-... atau judul [TEST]...) yang bisa terhapus lewat sini.
create or replace function admin_push_delete_tests(p_slugs text[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_perm('push.manage') then raise exception 'Tidak punya izin push.manage.' using errcode = '42501'; end if;
  delete from events
   where slug = any(coalesce(p_slugs, '{}'))
     and (slug ilike 'test-%' or title ilike '[TEST]%');
  get diagnostics n = row_count;
  return n;
end $$;

-- Cegah kirim ulang: tandai semua langganan "sudah menerima sampai sekarang"
create or replace function admin_push_lock() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_perm('push.manage') then raise exception 'Tidak punya izin push.manage.' using errcode = '42501'; end if;
  update push_subscriptions set last_sent_at = now() where true;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function admin_push_overview() from public, anon;
revoke all on function admin_push_delete_subs(bigint[]) from public, anon;
revoke all on function admin_push_delete_tests(text[]) from public, anon;
revoke all on function admin_push_lock() from public, anon;
grant execute on function admin_push_overview() to authenticated;
grant execute on function admin_push_delete_subs(bigint[]) to authenticated;
grant execute on function admin_push_delete_tests(text[]) to authenticated;
grant execute on function admin_push_lock() to authenticated;
