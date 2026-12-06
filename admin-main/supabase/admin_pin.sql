-- PIN sebagai langkah kedua login panel admin (alternatif passkey).
-- Jalankan di Supabase > SQL Editor SEBELUM men-deploy ulang Edge Function admin-passkey. Aman dijalankan ulang.
-- Syarat: tabel admin_mfa_sessions dan admin_passkey_grants dari pemasangan passkey sudah ada.
--
-- Desain:
--  * PIN 6-8 angka, disimpan sebagai hash PBKDF2-SHA256 (salt acak per PIN, +pepper opsional di Edge Function). PIN asli tak pernah disimpan.
--  * Tabel hanya bisa diakses service_role (RLS menyala tanpa policy; hak anon/authenticated dicabut).
--  * Batas tebakan: 5 salah berturut-turut = terkunci 15 menit. Hitungan ditambah SEBELUM PIN dicek (baris dikunci),
--    jadi serangan paralel pun tak bisa lebih dari 5 tebakan per jendela kunci.
--  * Lolos PIN menulis baris admin_mfa_sessions (method='pin', passkey_id kosong) sehingga passkey_ok() tetap berlaku tanpa diubah.

create table if not exists public.admin_pins (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  pin_hash      text not null,
  salt          text not null,
  iter          int  not null default 210000,
  attempts      int  not null default 0,
  locked_until  timestamptz,
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.admin_pins enable row level security;   -- tanpa policy = hanya service_role
revoke all on public.admin_pins from anon, authenticated;

-- Sesi 2FA boleh berasal dari PIN (tanpa passkey).
alter table public.admin_mfa_sessions alter column passkey_id drop not null;
alter table public.admin_mfa_sessions add column if not exists method text not null default 'passkey';

create or replace function public.admin_pin_begin(p_user uuid)
returns table(pin_hash text, salt text, iter int, was_locked boolean, locked_until timestamptz, attempts int)
language plpgsql security definer set search_path = public as $$
declare r public.admin_pins%rowtype;
begin
  select * into r from public.admin_pins where user_id = p_user for update;
  if not found then return; end if;
  if r.locked_until is not null and r.locked_until > now() then
    return query select r.pin_hash, r.salt, r.iter, true, r.locked_until, r.attempts; return;
  end if;
  if r.locked_until is not null then r.attempts := 0; r.locked_until := null; end if;  -- kunci sudah lewat: mulai hitung baru
  r.attempts := r.attempts + 1;
  if r.attempts >= 5 then r.locked_until := now() + interval '15 minutes'; end if;
  update public.admin_pins set attempts = r.attempts, locked_until = r.locked_until where user_id = p_user;
  return query select r.pin_hash, r.salt, r.iter, false, r.locked_until, r.attempts;
end $$;

create or replace function public.admin_pin_ok(p_user uuid) returns void
language sql security definer set search_path = public as $$
  update public.admin_pins set attempts = 0, locked_until = null, last_used_at = now() where user_id = p_user;
$$;

create or replace function public.admin_pin_save(p_user uuid, p_hash text, p_salt text, p_iter int) returns void
language sql security definer set search_path = public as $$
  insert into public.admin_pins(user_id, pin_hash, salt, iter, attempts, locked_until, updated_at)
  values (p_user, p_hash, p_salt, p_iter, 0, null, now())
  on conflict (user_id) do update
    set pin_hash = excluded.pin_hash, salt = excluded.salt, iter = excluded.iter,
        attempts = 0, locked_until = null, updated_at = now();
$$;

revoke all on function public.admin_pin_begin(uuid), public.admin_pin_ok(uuid), public.admin_pin_save(uuid, text, text, int) from public, anon, authenticated;
grant execute on function public.admin_pin_begin(uuid), public.admin_pin_ok(uuid), public.admin_pin_save(uuid, text, text, int) to service_role;

-- Cek cepat: passkey_ok() tidak boleh bergantung pada kolom passkey_id. Hasilnya harus berupa kondisi session_id/user_id/expires_at saja.
-- select pg_get_functiondef('public.passkey_ok'::regproc);
