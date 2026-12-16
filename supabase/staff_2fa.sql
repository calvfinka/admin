-- Staf wajib langkah kedua (PIN/passkey); izin daftar pertama otomatis 7 hari, sekali pakai.
create or replace function public._staff_grant_2fa() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.active and (tg_op = 'INSERT' or not old.active)
     and not exists (select 1 from admin_pins where user_id = new.user_id)
     and not exists (select 1 from admin_passkeys where user_id = new.user_id) then
    insert into admin_passkey_grants(user_id, expires_at) values (new.user_id, now() + interval '7 days')
    on conflict (user_id) do update set expires_at = excluded.expires_at;
  end if;
  return new;
end $$;
revoke all on function public._staff_grant_2fa() from public, anon, authenticated;
drop trigger if exists admin_staff_grant_2fa on public.admin_staff;
create trigger admin_staff_grant_2fa after insert or update of active on public.admin_staff
for each row execute function public._staff_grant_2fa();

insert into admin_passkey_grants(user_id, expires_at)
select s.user_id, now() + interval '7 days' from admin_staff s
where s.active and not exists (select 1 from admin_pins p where p.user_id = s.user_id)
  and not exists (select 1 from admin_passkeys k where k.user_id = s.user_id)
on conflict (user_id) do update set expires_at = excluded.expires_at;

create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and case when _owner_account() then passkey_ok()
    else coalesce(p = any(_staff_perms(auth.uid())), false) and passkey_ok() end $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and case when _owner_account() then passkey_ok()
    else _staff_perms(auth.uid()) is not null and passkey_ok() end $$;

create or replace function public.admin_gate() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.passkey_ok() or not (public.is_owner() or public._staff_perms(auth.uid()) is not null) $$;
