-- Semua admin aktif menerima push yang sama dengan Pemilik (sudah diterapkan di infobarengan).
create or replace function public.push_penerima_ok(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_uid is not null and (admin_push_is_owner(p_uid) or _staff_perms(p_uid) is not null)
$$;
revoke all on function public.push_penerima_ok(uuid) from public, anon, authenticated;
create or replace function public.push_owner_subs()
returns table(id bigint, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select s.id, s.endpoint, s.p256dh, s.auth from push_admin_subs s where push_penerima_ok(s.user_id) order by s.id
$$;
-- push_admin_save: syarat Pemilik diganti push_penerima_ok(uid); lihat migrasi push_semua_admin.
