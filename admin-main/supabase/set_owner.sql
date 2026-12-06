-- ============================================================================
-- Jadikan satu akun sebagai PEMILIK panel admin (akses penuh, termasuk Penjualan Template).
-- Jalankan di Supabase > SQL Editor. Tidak bisa dari panel (disengaja, demi keamanan).
-- Pemilik = baris di public.profiles dengan role = 'admin' (lihat is_owner() di schema_rbac.sql).
-- ============================================================================

-- 1) Lihat dulu siapa yang sekarang pemilik:
select u.id, u.email, p.role
from public.profiles p join auth.users u on u.id = p.id
where p.role = 'admin';

-- 2) Jadikan akun tertentu pemilik. GANTI email di bawah, lalu jalankan:
update public.profiles
set role = 'admin'
where id = (select id from auth.users where lower(email) = lower('GANTI_DENGAN_EMAIL_ANDA@contoh.com'));
-- Harus menampilkan "UPDATE 1". Bila "UPDATE 0": email tidak ada di auth.users, atau profil belum dibuat.
-- Bila profil belum ada, buat dulu barisnya:
-- insert into public.profiles (id, role)
-- select id, 'admin' from auth.users where lower(email) = lower('GANTI_DENGAN_EMAIL_ANDA@contoh.com')
-- on conflict (id) do update set role = 'admin';

-- 3) Pastikan akun itu TIDAK juga tercatat sebagai staff biasa (agar tidak membingungkan):
delete from public.admin_staff
where user_id = (select id from auth.users where lower(email) = lower('GANTI_DENGAN_EMAIL_ANDA@contoh.com'));

-- 4) Verifikasi:
select u.email, p.role,
       exists (select 1 from public.profiles x where x.id = u.id and x.role = 'admin') as is_owner
from auth.users u left join public.profiles p on p.id = u.id
where lower(u.email) = lower('GANTI_DENGAN_EMAIL_ANDA@contoh.com');

-- Setelah itu: keluar dari panel, masuk lagi. Tombol DEBUG harus menampilkan IB_ADMIN.owner = true.
-- Mencabut pemilik (hati-hati): update public.profiles set role = 'user' where id = (select id from auth.users where lower(email) = lower('EMAIL'));
