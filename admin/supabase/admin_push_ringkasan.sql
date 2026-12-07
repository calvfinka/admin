-- Ringkasan pembaruan repo -> notifikasi push ke HP Pemilik (Edge Function push-ringkasan).
-- Aman dijalankan ulang. Butuh: admin_push_kelola.sql (tabel push_activity, push_activity_add), admin_push.sql, tabel profiles(role), push_subscriptions.

-- 1) Sumber log baru 'ringkasan'. Constraint lama menolak sumber asing dan push_activity_add menelan galatnya diam-diam
--    (log hilang tanpa pesan), jadi constraint HARUS diperbarui dan dibuktikan lewat baris uji di bawah.
alter table push_activity drop constraint if exists push_activity_source_check;
alter table push_activity add constraint push_activity_source_check
  check (source in ('test','digest','queue_status','queue_saved','announce','ringkasan'));

-- 2) Penanda anti-ganda: satu ringkasan harian per tanggal WIB, satu kabar per kegagalan (repo + nomor run).
create table if not exists push_ringkasan_seen (
  key        text primary key check (length(key) <= 120),
  created_at timestamptz not null default now()
);
alter table push_ringkasan_seen enable row level security;   -- tanpa policy: hanya service_role (Edge Function)

-- Mengembalikan kunci yang BARU diklaim (belum pernah ada). Catatan lebih dari 60 hari dibuang.
create or replace function push_ringkasan_klaim(p_keys text[]) returns text[]
language plpgsql security definer set search_path = public as $$
declare r text[];
begin
  delete from push_ringkasan_seen where created_at < now() - interval '60 days';
  with ins as (
    insert into push_ringkasan_seen(key)
    select distinct left(k, 120) from unnest(coalesce(p_keys, '{}')) k where k is not null and k <> ''
    on conflict (key) do nothing
    returning key)
  select coalesce(array_agg(key), '{}') into r from ins;
  return r;
end $$;

-- Dipakai bila tak satu pun perangkat menerima, supaya putaran berikutnya mencoba lagi.
create or replace function push_ringkasan_lepas(p_keys text[]) returns void
language sql security definer set search_path = public as $$
  delete from push_ringkasan_seen where key = any (coalesce(p_keys, '{}'))
$$;

-- 3) Penerima: HANYA perangkat milik akun Pemilik (profiles.role = 'admin', sama dengan admin_push_is_owner). Pengguna biasa tidak pernah ikut.
create or replace function push_owner_subs()
returns table(id bigint, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select s.id, s.endpoint, s.p256dh, s.auth
    from push_subscriptions s
   where exists (select 1 from profiles p where p.id = s.user_id and p.role = 'admin')
   order by s.id
$$;

revoke all on function push_ringkasan_klaim(text[]) from public, anon, authenticated;
revoke all on function push_ringkasan_lepas(text[]) from public, anon, authenticated;
revoke all on function push_owner_subs() from public, anon, authenticated;
grant execute on function push_ringkasan_klaim(text[]) to service_role;
grant execute on function push_ringkasan_lepas(text[]) to service_role;
grant execute on function push_owner_subs() to service_role;

-- 4) BUKTI constraint: sisipkan satu baris uji lewat jalur yang sama dengan Edge Function, lalu baca kembali.
--    Hasil harus 1 baris. Bila 0, constraint belum benar (push_activity_add menelan galat). Baris uji dihapus setelahnya.
select push_activity_add('ringkasan', 'uji-pasang', null, 'skip', 0, 0, 0, 0, '{}', 'baris uji pemasangan');
select count(*) as baris_uji_terbaca from push_activity where source = 'ringkasan' and kind = 'uji-pasang';
delete from push_activity where source = 'ringkasan' and kind = 'uji-pasang';
