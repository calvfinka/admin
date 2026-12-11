-- ============================================================================
-- Undangan admin ala GitHub (kontributor): Pemilik mengundang lewat email, penerima masuk/daftar lalu klik "Terima".
-- Jalankan di Supabase > SQL Editor SETELAH schema_rbac.sql. Aman dijalankan berulang.
--
-- Alur:
--   1) Pemilik: admin_invite_create(email, peran, izin, masa akses, catatan) -> baris status 'pending' (berlaku 7 hari).
--   2) Panel mengirim email dari info@gowithdme.com (Worker gwm-mail). Bila akun belum ada, Edge Function admin-invite
--      membuatkannya otomatis dan menyertakan tautan "buat kata sandi".
--   3) Penerima masuk ke panel dengan email yang diundang -> my_admin_invites() menampilkan undangan -> admin_invite_accept().
--      Hasilnya baris di admin_staff (sama persis dengan admin_staff_set), jadi semua pagar izin RBAC langsung berlaku.
-- Keamanan: undangan hanya bisa diterima akun dengan email TERVERIFIKASI yang sama dengan email undangan.
--           Tabel tertutup untuk browser; semua lewat fungsi di bawah.
-- ============================================================================

create table if not exists admin_invites(
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) <= 254),
  role_key text not null references admin_roles(key),
  custom_perms text[] not null default '{}',
  access_expires_at timestamptz,
  note text,
  status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  responded_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null);
-- satu undangan tertunda per email
create unique index if not exists admin_invites_pending_email on admin_invites(email) where status='pending';
create index if not exists admin_invites_created on admin_invites(created_at desc);

alter table admin_invites enable row level security;
revoke all on admin_invites from anon, authenticated;

-- Kirim undangan (Pemilik saja). Mengganti undangan tertunda lama untuk email yang sama.
create or replace function admin_invite_create(p_email text,p_role text,p_perms text[] default '{}',
  p_expires timestamptz default null,p_note text default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare em text:=lower(trim(coalesce(p_email,''))); uid uuid; ex text[]; bad text[]; inv admin_invites;
begin
  if not is_owner() then raise exception 'Hanya pemilik yang boleh mengundang admin.' using errcode='42501'; end if;
  if em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(em)>254 then raise exception 'Alamat email tidak valid.'; end if;
  if not exists(select 1 from admin_roles where key=p_role) then raise exception 'Peran tidak dikenal.'; end if;
  select coalesce(array_agg(x),'{}') into bad from unnest(coalesce(p_perms,'{}')) x where x<>all(rbac_all_perms());
  if array_length(bad,1)>0 then raise exception 'Izin tidak dikenal: %',array_to_string(bad,', '); end if;
  ex:=rbac_expand(p_perms);
  if p_role='custom' and coalesce(array_length(ex,1),0)=0 then raise exception 'Peran kustom butuh minimal satu izin.'; end if;
  if p_expires is not null and p_expires<=now() then raise exception 'Tanggal berakhir akses harus di masa depan.'; end if;
  select id into uid from auth.users where lower(email)=em limit 1;
  if uid is not null then
    if exists(select 1 from profiles where id=uid and role='admin') then raise exception 'Akun ini sudah Pemilik.'; end if;
    if exists(select 1 from admin_staff where user_id=uid) then raise exception 'Akun ini sudah admin. Ubah aksesnya lewat Daftar admin di bawah.'; end if;
  end if;
  update admin_invites set status='revoked',responded_at=now() where email=em and status='pending';
  insert into admin_invites(email,role_key,custom_perms,access_expires_at,note,invited_by)
    values (em,p_role,case when p_role='custom' then ex else '{}' end,p_expires,nullif(trim(p_note),''),auth.uid()) returning * into inv;
  perform _rbac_log('invite_create',uid,jsonb_build_object('email',em,'role',p_role,'invite',inv.id,'expires_at',p_expires));
  return jsonb_build_object('id',inv.id,'email',em,'expires_at',inv.expires_at,'user_exists',uid is not null);
end $$;

-- Daftar undangan (Pemilik): 50 terbaru, semua status.
create or replace function admin_invite_list() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not is_owner() then raise exception 'Hanya pemilik yang boleh mengelola admin.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(x order by c desc) from (
    select jsonb_build_object('id',i.id,'email',i.email,'role',i.role_key,'label',r.label,
      'perms',to_jsonb(case when i.role_key='custom' then i.custom_perms else rbac_expand(r.perms) end),
      'access_expires_at',i.access_expires_at,'note',i.note,
      'status',case when i.status='pending' and i.expires_at<=now() then 'expired' else i.status end,
      'created_at',i.created_at,'expires_at',i.expires_at,'responded_at',i.responded_at,
      'invited_by',(select nickname from profiles where id=i.invited_by),
      'registered',exists(select 1 from auth.users u where lower(u.email)=i.email)) x, i.created_at c
    from admin_invites i join admin_roles r on r.key=i.role_key order by i.created_at desc limit 50) t),'[]'::jsonb);
end $$;

-- Batalkan undangan tertunda (Pemilik).
create or replace function admin_invite_revoke(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare i admin_invites;
begin
  if not is_owner() then raise exception 'Hanya pemilik yang boleh mengelola admin.' using errcode='42501'; end if;
  update admin_invites set status='revoked',responded_at=now() where id=p_id and status='pending' returning * into i;
  if not found then raise exception 'Undangan tidak ditemukan atau sudah diproses.'; end if;
  perform _rbac_log('invite_revoke',null,jsonb_build_object('email',i.email,'invite',i.id));
end $$;

-- Undangan tertunda milik akun yang sedang login (dicocokkan lewat email TERVERIFIKASI akun).
create or replace function my_admin_invites() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare em text;
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  select lower(email) into em from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if em is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'label',r.label,'role',i.role_key,
      'perms',to_jsonb(case when i.role_key='custom' then i.custom_perms else rbac_expand(r.perms) end),
      'access_expires_at',i.access_expires_at,'expires_at',i.expires_at,'created_at',i.created_at,
      'invited_by',(select nickname from profiles where id=i.invited_by)) order by i.created_at desc)
    from admin_invites i join admin_roles r on r.key=i.role_key
    where i.email=em and i.status='pending' and i.expires_at>now()),'[]'::jsonb);
end $$;

-- Terima undangan -> jadi admin (baris admin_staff).
create or replace function admin_invite_accept(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare em text; i admin_invites;
begin
  if auth.uid() is null then raise exception 'Silakan masuk dahulu.' using errcode='42501'; end if;
  select lower(email) into em from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if em is null then raise exception 'Email akun ini belum terverifikasi.' using errcode='42501'; end if;
  select * into i from admin_invites where id=p_id for update;
  if not found or i.status<>'pending' or i.email<>em then raise exception 'Undangan tidak ditemukan atau sudah diproses.'; end if;
  if i.expires_at<=now() then raise exception 'Undangan sudah kedaluwarsa. Minta Pemilik mengirim ulang.'; end if;
  if i.access_expires_at is not null and i.access_expires_at<=now() then raise exception 'Masa akses dalam undangan ini sudah lewat. Minta Pemilik mengirim ulang.'; end if;
  if not is_owner() then
    insert into admin_staff(user_id,role_key,custom_perms,active,expires_at,note,created_by)
      values (auth.uid(),i.role_key,i.custom_perms,true,i.access_expires_at,i.note,i.invited_by)
    on conflict (user_id) do update set role_key=excluded.role_key,custom_perms=excluded.custom_perms,active=true,
      expires_at=excluded.expires_at,note=excluded.note,updated_at=now();
  end if;
  update admin_invites set status='accepted',responded_at=now(),accepted_by=auth.uid() where id=i.id;
  perform _rbac_log('invite_accept',auth.uid(),jsonb_build_object('email',i.email,'role',i.role_key,'invite',i.id,'expires_at',i.access_expires_at));
  return jsonb_build_object('ok',true,'role',i.role_key);
end $$;

-- Tolak undangan.
create or replace function admin_invite_decline(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare em text; i admin_invites;
begin
  if auth.uid() is null then raise exception 'Silakan masuk dahulu.' using errcode='42501'; end if;
  select lower(email) into em from auth.users where id=auth.uid() and email_confirmed_at is not null;
  update admin_invites set status='declined',responded_at=now() where id=p_id and status='pending' and email=em returning * into i;
  if not found then raise exception 'Undangan tidak ditemukan atau sudah diproses.'; end if;
  perform _rbac_log('invite_decline',auth.uid(),jsonb_build_object('email',i.email,'invite',i.id));
end $$;

-- Khusus Edge Function admin-invite (service_role): apakah email sudah punya akun, dan pernah masuk?
create or replace function _invite_user_state(p_email text) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_build_object('exists',true,'id',u.id,'signed_in',u.last_sign_in_at is not null)
    from auth.users u where lower(u.email)=lower(trim(p_email)) limit 1),jsonb_build_object('exists',false)) $$;

revoke all on function admin_invite_create, admin_invite_list, admin_invite_revoke, my_admin_invites, admin_invite_accept, admin_invite_decline from public, anon;
grant execute on function admin_invite_create, admin_invite_list, admin_invite_revoke, my_admin_invites, admin_invite_accept, admin_invite_decline to authenticated;
revoke all on function _invite_user_state from public, anon, authenticated;
grant execute on function _invite_user_state to service_role;
