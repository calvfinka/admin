-- Notifikasi pesanan baru di PWA admin. Aman dijalankan ulang. Tidak membuat tabel baru dan tidak mengubah data.
-- Pesanan sudah disimpan oleh sistem yang ada: tpl_orders (schema_sales.sql) dan tpl_transactions (schema_transaksi.sql),
-- ditulis HANYA lewat fungsi database milik pembeli. PWA admin hanya MEMBACA dan mendengarkan INSERT lewat Realtime.

-- 1) Pastikan RLS menyala (sudah, ini hanya penjaga). Tanpa RLS, Realtime akan membocorkan baris ke semua orang.
alter table public.tpl_orders       enable row level security;
alter table public.tpl_transactions enable row level security;

-- 2) Kebijakan baca: pemilik pesanan atau admin. Realtime memakai kebijakan ini, jadi hanya admin yang menerima event.
drop policy if exists tpl_o_read   on public.tpl_orders;
create policy tpl_o_read   on public.tpl_orders       for select to authenticated using (user_id = auth.uid() or is_admin());
drop policy if exists tpl_trx_read on public.tpl_transactions;
create policy tpl_trx_read on public.tpl_transactions for select to authenticated using (user_id = auth.uid() or is_admin());

-- 3) Aktifkan Realtime untuk kedua tabel (dilewati bila sudah terdaftar).
do $$
declare t text;
begin
  foreach t in array array['tpl_orders','tpl_transactions'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Cek cepat (jalankan manual): harus mengembalikan 2 baris dengan rowsecurity = true
-- select c.relname, c.relrowsecurity as rowsecurity from pg_class c where c.relname in ('tpl_orders','tpl_transactions');
-- select tablename from pg_publication_tables where pubname='supabase_realtime' and tablename in ('tpl_orders','tpl_transactions');

-- CATATAN: notifikasi saat PWA benar-benar ditutup butuh server Web Push (VAPID + Edge Function). Itu di luar berkas ini;
-- sw.js sudah punya handler 'push' dan 'notificationclick' sehingga siap dipasangi nanti.
