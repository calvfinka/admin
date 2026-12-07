-- Panel Admin > Notifikasi > "Siapa yang mengaktifkan" (khusus Pemilik). Aman dijalankan ulang.
-- Jalankan di Supabase > SQL Editor SETELAH admin_push.sql. Hanya membaca; tidak mengubah data.
-- Yang ditampilkan: email DISAMARKAN (2 huruf pertama + domain), jumlah perangkat, nama layanan push (host), kota,
-- jenis acara, tanggal aktif. TIDAK ada koordinat (memang tidak disimpan) dan tidak ada alamat endpoint penuh.
-- Ditolak di database untuk non-pemilik (is_owner()), bukan cuma disembunyikan di tampilan.

create or replace function admin_push_people() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  with agg as (
    select user_id, count(*) as devices,
           array_agg(distinct split_part(split_part(endpoint, '://', 2), '/', 1)) as hosts,
           min(created_at) as first_at, max(created_at) as last_at,
           count(*) filter (where fail_count > 0) as failing
      from push_subscriptions group by user_id
  ), lastrow as (
    select distinct on (user_id) user_id, city, radius_km, categories
      from push_subscriptions order by user_id, created_at desc
  ), people as (
    select (a.user_id = auth.uid()) as mine,
           case when u.email is null then null
                else left(u.email, 2) || '***' || substr(u.email, position('@' in u.email)) end as email,
           a.devices, a.hosts, l.city, l.radius_km, l.categories, a.first_at, a.last_at, a.failing
      from agg a join lastrow l using (user_id) left join auth.users u on u.id = a.user_id
     order by a.first_at desc limit 200
  )
  select jsonb_build_object(
    'accounts',    (select count(*) from auth.users),
    'accounts_on', (select count(*) from agg),
    'devices',     (select coalesce(sum(devices), 0) from agg),
    'new_days',    (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'n', d.n) order by d.day desc), '[]'::jsonb) from (
                      select (created_at at time zone 'Asia/Jakarta')::date as day, count(*) as n
                        from push_subscriptions where created_at >= now() - interval '14 days' group by 1) d),
    'cities',      (select coalesce(jsonb_agg(jsonb_build_object('city', c.city, 'n', c.n) order by c.n desc, c.city), '[]'::jsonb) from (
                      select city, count(distinct user_id) as n from push_subscriptions group by city order by 2 desc, 1 limit 10) c),
    'people',      (select coalesce(jsonb_agg(to_jsonb(p) order by p.first_at desc), '[]'::jsonb) from people p)
  ) into r;
  return r;
end $$;

revoke all on function admin_push_people() from public, anon;
grant execute on function admin_push_people() to authenticated;
