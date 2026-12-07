-- Obrolan grup antar admin (panel di Beranda /admin).
-- Jalankan di Supabase > SQL Editor SETELAH schema_rbac.sql (butuh is_admin() dan is_owner()). Aman dijalankan ulang.
-- Hanya admin yang bisa membaca dan menulis. Pengguna biasa dan tamu tidak punya akses sama sekali.

create table if not exists public.admin_chat_messages(
  id bigserial primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now());
create index if not exists admin_chat_messages_at on public.admin_chat_messages(created_at desc);

alter table public.admin_chat_messages enable row level security;

drop policy if exists acm_read on public.admin_chat_messages;
create policy acm_read on public.admin_chat_messages for select to authenticated using (is_admin());

drop policy if exists acm_ins on public.admin_chat_messages;
create policy acm_ins on public.admin_chat_messages for insert to authenticated with check (is_admin() and user_id = auth.uid());

-- hapus: pesan sendiri, atau Pemilik (moderasi)
drop policy if exists acm_del on public.admin_chat_messages;
create policy acm_del on public.admin_chat_messages for delete to authenticated using (is_admin() and (user_id = auth.uid() or is_owner()));

-- pesan baru langsung muncul tanpa muat ulang (Realtime); RLS tetap berlaku
do $$ begin
  alter publication supabase_realtime add table public.admin_chat_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
